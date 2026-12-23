"""Single-organization local database. SQLite serializes transitions, including approvals."""

import json
import time
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from pulsehunter.db.base import Base
from pulsehunter.db.session import build_engine

from .engine import execute, require, sample, seed
from .procedures import Record, faults
from .readiness import aggregate, dispatch, recover_v1_reports, submit
from .reconciliation import HEARTBEAT, reconcile

# The local database has an independent schema version. Never point it at the lab.
MIGRATIONS = [
    (
        "CREATE TABLE workspace (id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL,revision INTEGER NOT NULL)",
        "CREATE TABLE audit (id INTEGER PRIMARY KEY, at REAL NOT NULL,actor TEXT NOT NULL,activity TEXT NOT NULL,ref TEXT NOT NULL)",
        "CREATE TABLE receipts (key TEXT PRIMARY KEY, actor TEXT NOT NULL, fingerprint TEXT NOT NULL, result TEXT NOT NULL)",
    ),
    ("CREATE TABLE readiness_archive (id TEXT PRIMARY KEY, body TEXT NOT NULL)",),
]


def log(db: Session, actor: str, activity: str, ref: str = "") -> None:
    db.execute(
        text("INSERT INTO audit(at,actor,activity,ref) VALUES(:at,:actor,:activity,:ref)"),
        dict(at=time.time(), actor=actor, activity=activity, ref=ref),
    )


def save(db: Session, s: Record) -> None:
    s["revision"] += 1
    db.execute(
        text("UPDATE workspace SET body=:body,revision=:revision WHERE id=1"),
        dict(body=json.dumps(s, separators=(",", ":")), revision=s["revision"]),
    )


class Store:
    def __init__(self, path: Path, demo: bool, org: str):
        path.parent.mkdir(parents=True, exist_ok=True)
        self.engine = build_engine("sqlite+pysqlite:///" + path.resolve().as_posix())
        self.factory = sessionmaker(self.engine, expire_on_commit=False)
        self.demo = demo
        try:
            self._initialize(demo, org)
            if not demo:
                # First-draft observer databases may contain stale escalations.
                with self.transaction() as (db, s):
                    dirty = False
                    for case in s["cases"]:
                        if case["closed"] is None:
                            dirty |= reconcile(case, s["devices"][case["targets"][0]])
                    if dirty:
                        save(db, s)
        except Exception:
            self.engine.dispose()
            raise

    def _initialize(self, demo: bool, org: str) -> None:
        with self.engine.begin() as db:
            db.exec_driver_sql("PRAGMA journal_mode=WAL")
            db.exec_driver_sql("BEGIN IMMEDIATE")
            version = db.exec_driver_sql("PRAGMA user_version").scalar_one()
            require(version <= len(MIGRATIONS), "Upgrade PulseHunter first")
            if not version:
                require(
                    not db.exec_driver_sql(
                        "SELECT name FROM sqlite_master WHERE type='table'"
                    ).first(),
                    "Choose an empty operations database",
                )
                Base.metadata.create_all(db)
            for i in range(version, len(MIGRATIONS)):
                for sql in MIGRATIONS[i]:
                    db.exec_driver_sql(sql)
                db.exec_driver_sql(f"PRAGMA user_version={i + 1}")
            body = db.execute(text("SELECT body FROM workspace")).scalar()
            if body:
                s = json.loads(body)
                require(s["demo"] == demo and s["org"] == org, "Workspace identity mismatch")
                if version == 1 and demo:
                    with Session(bind=db) as migration:
                        recover_v1_reports(migration, s)
            else:
                db.execute(
                    text("INSERT INTO workspace VALUES (1,:state,0)"),
                    dict(state=json.dumps(seed(demo, org))),
                )

    @contextmanager
    def transaction(self) -> Iterator[tuple[Session, Record]]:
        with self.factory.begin() as db:
            db.execute(text("BEGIN IMMEDIATE"))
            yield db, json.loads(db.execute(text("SELECT body FROM workspace")).scalar_one())

    def read(self) -> Record:
        with self.factory() as db:
            db.execute(text("BEGIN"))
            s: Record = json.loads(db.execute(text("SELECT body FROM workspace")).scalar_one())
            s["audit"] = [
                dict(r)
                for r in db.execute(
                    text("SELECT * FROM audit ORDER BY id DESC LIMIT 100")
                ).mappings()
            ]
            return s

    def report(self, run_id: str) -> Record | None:
        # One read transaction covers both sides of a simultaneous archive move.
        with self.factory() as db:
            db.execute(text("BEGIN"))
            archived = db.execute(
                text("SELECT body FROM readiness_archive WHERE id=:id"), dict(id=run_id)
            ).scalar_one_or_none()
            if archived is not None:
                return dict(json.loads(archived))
            state: Record = json.loads(db.execute(text("SELECT body FROM workspace")).scalar_one())
            return next((r for r in state["runs"] if r["id"] == run_id), None)

    def revision(self) -> int:
        with self.factory() as db:
            return int(db.execute(text("SELECT revision FROM workspace")).scalar_one())

    def tick(self) -> None:
        now = time.time()
        with self.transaction() as (db, s):
            dirty = False
            for d in s["devices"].values():
                if not d["sim"] and d["online"] and now - d["last"] >= HEARTBEAT:
                    d["online"] = False
                    log(db, "Monitor", "Heartbeat expired", d["id"])
                    dirty = True
            if s["demo"] and not s["paused"] and now - s.get("sampled", 0) >= 60:
                import random

                rng = random.Random(int(now // 60))
                for d in s["devices"].values():
                    if d["online"] and not faults(d):
                        d.update(cpu=rng.randrange(8, 53), ram=rng.randrange(32, 67), healthy=now)
                        sample(d, now)
                dirty = True
                s["sampled"] = now
            reserved = {
                target
                for run in s["runs"]
                if run["status"] == "Queued"
                for target in run.get("targets", [])
            }
            for c in s["cases"]:
                if c["status"] == "Queued" and not reserved.intersection(c["targets"]):
                    execute(s, c, now)
                    log(db, "Recovery", c["events"][-1]["title"], c["id"])
                    dirty = True
            enabled = not s["paused"] and not s["policy"]["stop"]
            if enabled:
                for p in s["schedules"]:
                    if p["next"] <= now:
                        try:
                            with db.begin_nested():
                                rec = submit(db, s, p["plan"], now)
                                log(db, "Scheduler", "Readiness run", rec["id"])
                        except ValueError as exc:
                            log(db, "Scheduler", str(exc), p["id"])
                        p["next"] = now + 60 * p["minutes"]
                        dirty = True
            pending = enabled and any(r["status"] == "Queued" for r in s["runs"])
            if dirty:
                save(db, s)
        if pending:
            dispatch(self.factory)
            with self.transaction() as (db, s):
                if aggregate(db, s):
                    log(db, "Worker", "Readiness results recorded")
                    save(db, s)
