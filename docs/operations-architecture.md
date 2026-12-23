# Recovery architecture

## Why the console has its own boundary

The original API admits agent-provided HTTP callback URLs and trusts its local network. Attaching administrator credentials or repair capabilities to that API would join two different trust models. The operations console is a separate FastAPI process with no route to the old registration, execution or arbitrary callback interfaces. Both environments share Python job orchestration code. Their databases and device identities never mix.

```mermaid
flowchart LR
  UI["React console"] -->|"Same-origin actions and revision reads"| API["Operations API"]
  O["Windows observer"] -->|"One-time invite then outbound telemetry"| API
  API -->|"Question only if enabled"| M["Optional intent classifier"]
  M -->|"Allowlisted label"| API
  API --> DB[("One local workspace per database")]
  DB --> W["Operations worker"]
  W --> P["Policy and hardware checks"]
  P --> V["Virtual action catalog"]
  V --> Q["Independent functional probe"]
  Q --> DB
  W --> J["Existing run and job services"]
  J --> S["Snapshot client"]
  S --> DB
```

- `operations/api.py` validates typed requests, trusted hosts, same-origin writes, roles, identity and idempotency keys. Credentials are separated by path. The console defaults to locked observation unless explicitly launched with `--demo`.
- `operations/store.py` owns SQLite schema versions, a single workspace aggregate, an audit table, operation receipts and a maintenance loop. The workspace holds profiles, up to 48 performance samples per device, incidents, policies, hashed invitations and device token digests. The API removes credentials before serialization. Snapshot reads return up to 100 recent audit entries and 50 recent workflow summaries plus outstanding runs.
- The local store uses WAL and `BEGIN IMMEDIATE` to serialize mutations. The same transaction writes the operation fingerprint, result, audit and state revision. A repeated identical key returns its earlier response, except that the enrollment secret is shown only once. A changed payload or role is rejected. The console polls revisions every two seconds while visible. Unchanged reads return 204. The technician streams newline-delimited evidence from a single snapshot and returns a final structured report.
- `operations/engine.py` owns fault detection, case state, operator consent, policy checks and verification. `procedures.py` declares required evidence, action, fallback, scope, risk, rollback, retry limit and validation. All changes affect in-memory virtual device state. The authorization expires after 30 seconds. There is no command string, script upload or privileged execution route.
- `operations/readiness.py` converts an ordered workflow to a TestSuite and uses the existing `create_run`, JobExecutor, claim, retry, reconciliation, aggregation and release paths. The snapshot adapter takes an opaque local key. It cannot call an endpoint. Offline targets are reported separately. Downstream steps after failure are marked skipped. The local worker dispatches sequentially, with no Redis dependency. Recurring work is claimed in the workspace transaction, coalescing missed intervals into one due run after a restart. A reserved target defers its pending recovery.
- `operations/deployment.py` evaluates two explicit test builds on copies of the group. The simulated compatibility and timing assumptions are deliberately visible in source. The checks use real raster probes against those copies. Reports are advisory.
- `operations/observer.py` collects only typed readings. An enrollment token is redeemed under the writer lock. Only the new random device credential can write subsequent readings for that identity. Revocation removes the credential and records the event. Workflow evaluation on observers uses reported heartbeat, storage headroom and spooler state only.
- `operations/technician.py` has a provider-independent classifier protocol. Local rules correlate case history, comparisons, performance, prior actions and fleet evidence. Provider output cannot supply an action, target, URL, source code or policy change.

## Job consistency and historical evidence

The original dispatcher selected jobs independently of an earlier workspace snapshot. A submission could therefore run against telemetry from before submission. It also checked suspension only once per batch. The console now supplies a pre-claim callback to `JobExecutor`. Under the same SQLite writer lock as the lease, the callback reads the current revision and reloads evidence on a revision change. It rejects a claim when paused or stopped. The check then runs outside that lock. An in-flight check may complete. Unclaimed jobs retain reservations and attempts for resumption. The PostgreSQL lab supplies no callback.

SQLite schema v2 adds `readiness_archive`. When a completed run falls outside the 50 recent entries, the same transaction moves it to the archive. Pending runs remain in state. Authenticated `GET /api/runs/{run_id}` reads the archive and state in one transaction. The UI accepts only the requested ID. Missing evidence yields an unavailable state with retry. A v1 upgrade can reconstruct an evicted linked demo report only with a matching identifier, dispatch suite, target, terminal job evidence and original critical queue event. Demo reset clears the archive. No automatic retention limit applies to the archive.

## Incident lifecycle

```mermaid
stateDiagram-v2
  [*] --> Detected
  Detected --> Escalated: missing authority or hardware risk
  Detected --> Approval: supported virtual fault
  Approval --> Queued: current approval or reviewed policy
  Approval --> Escalated: operator declines
  Queued --> Approval: expired or cancelled permission
  Queued --> Executing: target and policy rechecked
  Executing --> Checking: action returned
  Checking --> Verified: fresh probe and symptom cleared
  Checking --> RolledBack: failed probe
  RolledBack --> Approval: one reviewed alternative
  RolledBack --> Escalated: no safe alternatives
```

Executing, checking and rollback are events inside one local transaction. The worker rechecks device kind, current evidence, liveness, procedure version, exclusivity, stop status and policy level. It snapshots the cohort, exercises a bounded function and runs a separate probe. A failed target restores all affected fixture states. The print probe reads all eight rows of a new binary test raster. The scanner check also replays the dependency chain after reconnection. Physical observers have no action adapter. For observers, `reconciliation.py` distinguishes active symptoms, missing evidence and positive clearance on every reading. It also reconciles older open cases when a workspace opens. A recurrence invalidates the prior clearance token. A fresh positive reading and human confirmation close an observed case as Resolved. Neither that closure nor a healthy reading is a verified repair. Cases missing the original hardware signal provenance may need both battery and WHEA evidence to clear.

## Operating policy

| Level | Activation |
|---|---|
| 0 | Observe readings and incident records. Technician queries and repairs are disabled. |
| 1 | Diagnose and recommend. This is the observer default and its maximum level. |
| 2 | Require explicit consent on every virtual repair. This is the demo default. |
| 3 | On newly injected faults, automatically queue a matching reviewed low-risk primary version. Alternatives always need approval. |
| 4 | Keep level 3 eligibility. On an approved cohort action verify the first device before proceeding and roll the group back on failure. |

The local transaction is deliberately narrow in scope. SQLite lacks the PostgreSQL row-lock behavior of the distributed system. Use one console process, one organization and one database per installation. This design rewrites a JSON aggregate and is intended for local evaluation. An external side effect cannot be rolled back with a SQL transaction. Production work needs durable per-device dispatch, fencing tokens, compensating operations, normalized per-tenant evidence, retention enforcement, and isolated runners before real repairs can be considered.

## Legacy validation plane

The existing Celery system keeps its PostgreSQL SKIP LOCKED reservations, foreign-key-compatible NO KEY UPDATE aggregation lock, worker task ownership, bounded retry, stale-heartbeat handling and lease recovery. The old agent's process-local job cache does not survive restart. See [the original architecture](architecture.md), [deadlock investigation](concurrency-deadlocks.md) and [benchmark evidence](benchmarks.md).
