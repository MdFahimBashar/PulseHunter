import "./record.css";
import { useState } from "react";
import {
  Monitor,
  Laptop,
  ChevronRight,
  Bot,
  ShieldCheck,
  HardDrive,
  Power,
  Plus,
  ScanLine,
  LocateFixed,
  ArrowRight,
} from "lucide-react";
import {
  go,
  useApp,
  Select,
  Filter,
  Facts,
  Cases,
  Heading,
  Empty,
  Confirm,
  Pill,
  Toggle,
  Glyph,
  Spark,
  stamp,
  age,
  tone,
  status,
  type Device,
  type Incident,
} from "./model";

export function Fleet({ scope }: { scope: string }) {
  const { s, devices, admin, modal } = useApp();
  const [query, set] = useState(""),
    [group, pick] = useState(scope || "All devices"),
    [state, change] = useState("All states"),
    [sort, by] = useState("Name");
  const groups = [
    ...new Set(devices.flatMap((d) => [d.location, d.department, d.group])),
  ];
  const filtered = devices
    .filter(
      (d) =>
        (!query ||
          [
            d.name,
            d.location,
            d.department,
            d.processor,
            d.kind,
            d.model,
            d.os,
            ...(d.apps || []),
          ]
            .join(" ")
            .toLowerCase()
            .includes(query.toLowerCase())) &&
        (group === "All devices" ||
          [d.location, d.department, d.group].includes(group)) &&
        (state === "All states" || status(d) === state),
    )
    .sort((a, b) =>
      sort === "CPU usage"
        ? b.cpu - a.cpu
        : sort === "Free space"
          ? a.free - b.free
          : a.name.localeCompare(b.name),
    );
  return (
    <>
      <Heading
        title="Devices"
        sub={
          filtered.length +
          " of " +
          devices.length +
          " devices · " +
          (s.demo ? "Simulated fleet" : "Windows observers")
        }
      >
        {!s.demo && admin && (
          <button className="primary" onClick={() => modal("enroll")}>
            <Plus />
            Enroll device
          </button>
        )}
      </Heading>
      <div className="row wrap toolbar">
        <Filter
          value={query}
          set={set}
          placeholder="Search devices or software"
        />
        <Select
          label="Location, team or group"
          value={group}
          set={pick}
          options={["All devices", ...groups]}
        />
        <Select
          label="Device health"
          value={state}
          set={change}
          options={[
            "All states",
            "Online",
            "At risk",
            "Review",
            "Offline",
            "Revoked",
          ]}
        />
        <Select
          label="Sort by"
          value={sort}
          set={by}
          options={["Name", "CPU usage", "Free space"]}
        />
      </div>
      <section className="panel table">
        <div className="deviceRow labels">
          <span>Device</span>
          <span>Department</span>
          <span>Group</span>
          <span>CPU</span>
          <span>Free space</span>
          <span>Status</span>
        </div>
        {filtered.map((d) => (
          <button
            className="deviceRow"
            key={d.id}
            onClick={() => go("Devices/" + d.id)}
          >
            <span className="row">
              <Glyph
                kind={d.kind === "Laptop" ? Laptop : Monitor}
                color="gray"
              />
              <span>
                <b>{d.name}</b>
                <small>
                  {d.location} · {d.kind}
                </small>
              </span>
            </span>
            <span>{d.department}</span>
            <span>{d.group}</span>
            <span>{d.history.length ? d.cpu + "%" : "—"}</span>
            <span>{d.history.length ? d.free + "%" : "—"}</span>
            <Pill value={status(d)} />
            <ChevronRight className="arrow" />
          </button>
        ))}
        {!filtered.length && (
          <Empty>
            {devices.length
              ? "No devices match these filters"
              : "No enrolled devices"}
          </Empty>
        )}
      </section>
    </>
  );
}
function Computer({ d }: { d: Device }) {
  return (
    <svg
      viewBox="0 0 300 174"
      className="computer"
      aria-label={d.model}
      role="img"
    >
      <defs>
        <linearGradient id="frame">
          <stop stopColor="#8d90a4" />
          <stop offset=".6" stopColor="#333647" />
          <stop offset="1" stopColor="#9899a8" />
        </linearGradient>
        <linearGradient id="film" x2=".6" y2="1">
          <stop stopColor="#14102c" />
          <stop offset="1" stopColor="#483492" />
        </linearGradient>
      </defs>
      <path d="M123 124h54l3 30h-60z" fill="url(#frame)" />
      <rect
        x="42"
        y="8"
        width="216"
        height="137"
        rx="9"
        stroke="url(#frame)"
        strokeWidth="2"
        fill="#07070b"
      />
      <rect x="49" y="15" width="202" height="121" rx="4" fill="url(#film)" />
      {Array.from({ length: 44 }, (_, i) => (
        <path
          key={i}
          d={
            "M49 " +
            (52 + i * 1.8) +
            " C133 " +
            (178 - i * 1.4) +
            " 147 " +
            (12 + i * 2) +
            " 251 " +
            (41 + i * 1.8)
          }
          fill="none"
          stroke={i % 3 ? "#aa92ff" : "#e0d4ff"}
          opacity={0.3 + Math.sin(i / 6) * 0.21}
        />
      ))}
      <path
        d={
          d.kind === "Laptop"
            ? "M42 144h216l31 14v4H11v-4z"
            : "M109 153h82l12 5v3H97v-3z"
        }
        fill="url(#frame)"
      />
      <path d="M67 141h165" stroke="#454452" />
    </svg>
  );
}
export function Profile({ d }: { d: Device }) {
  const { s, admin, act, busy } = useApp();
  const [tab, set] = useState("Health");
  const [site, location] = useState(d.location),
    [team, department] = useState(d.department);
  const [sample, seek] = useState<number>();
  const reading = d.history.find((x) => x.at === sample) ?? d.history.at(-1);
  const related = s.cases.filter((c) => c.targets.includes(d.id));
  return (
    <>
      <Heading
        back="Devices"
        title={d.name}
        sub={[
          d.location,
          d.department,
          d.sim ? "Simulated device" : "Physical observer",
        ].join(" · ")}
      >
        {s.demo ? (
          <button
            disabled={s.paused}
            onClick={() =>
              act("connect", { target: d.id, option: d.online ? "off" : "on" })
            }
          >
            <Power />
            {d.online ? "Disconnect" : "Reconnect"}
          </button>
        ) : (
          admin &&
          !d.revoked && (
            <Confirm
              label="Revoke now"
              onClick={() => act("revoke", { target: d.id })}
            >
              Revoke
            </Confirm>
          )
        )}
        <button className="primary" onClick={() => go("AI technician/" + d.id)}>
          <Bot />
          Investigate
        </button>
      </Heading>
      <div className="split profile">
        <section className="panel pad">
          <Pill value={status(d)} />
          <div className={"deviceScene " + tone(status(d))}>
            <Computer d={d} />
            <span className="deviceCaption">
              {d.kind} / {d.name}
            </span>
          </div>
          <h2>{d.model}</h2>
          <p>{d.os}</p>
          <Facts
            rows={[
              ["Processor", d.processor],
              ["Memory", d.memory && d.memory + " GB"],
              ["Last sample", d.history.length ? age(d.last) : "Pending"],
              ["Last healthy", d.healthy ? stamp(d.healthy) : "Unknown"],
              ["Group", d.group],
            ]}
          />
          {admin && !d.revoked && (
            <button
              disabled={busy}
              onClick={() =>
                act(
                  "group",
                  {
                    target: d.id,
                    option: d.group === "Pilot" ? "Standard" : "Pilot",
                  },
                  "Group updated",
                )
              }
            >
              Move to {d.group === "Pilot" ? "Standard" : "Pilot"}
            </button>
          )}
          {admin && !d.sim && !d.revoked && (
            <details>
              <summary>Location & department</summary>
              <label>
                Location
                <input
                  value={site}
                  maxLength={32}
                  onChange={(e) => location(e.target.value)}
                />
              </label>
              <label>
                Department
                <input
                  value={team}
                  maxLength={32}
                  onChange={(e) => department(e.target.value)}
                />
              </label>
              <button
                onClick={() =>
                  act(
                    "assign",
                    { target: d.id, option: site + "|" + team },
                    "Device assigned",
                  )
                }
              >
                Save assignment
              </button>
            </details>
          )}
        </section>
        <div className="stack">
          <Toggle
            items={["Health", "Inventory", "Changes", "Incidents"]}
            value={tab}
            set={set}
          />
          {tab === "Health" && (
            <>
              <section className="panel pad">
                <h2>Performance</h2>
                <p>{d.trend}</p>
                {d.history.length > 0 && (
                  <div className="trends">
                    {(["cpu", "ram", "free"] as const).map((k, i) => (
                      <div key={k}>
                        {["CPU", "Memory", "Free space"][i]}
                        <strong>{reading?.[k]}%</strong>
                        <Spark
                          data={d.history.map((x) => x[k])}
                          label={k + " by sample"}
                          color={["#a78bff", "#79adff", "#4ed5b3"][i]}
                        />
                      </div>
                    ))}
                  </div>
                )}
                <small>
                  {d.history.length} samples · chronological, independently
                  scaled
                </small>
                {reading && d.history.length > 1 && (
                  <div className="scrub">
                    <div className="spread">
                      <time>{stamp(reading.at)}</time>
                      {sample === reading.at ? (
                        <button
                          className="link"
                          onClick={() => seek(undefined)}
                        >
                          Return to latest
                        </button>
                      ) : (
                        <span className="micro">Latest sample</span>
                      )}
                    </div>
                    <input
                      aria-label="Inspect telemetry sample"
                      type="range"
                      min="0"
                      max={d.history.length - 1}
                      value={d.history.indexOf(reading)}
                      aria-valuetext={stamp(reading.at)}
                      onChange={(e) => seek(d.history[+e.target.value].at)}
                    />
                  </div>
                )}
              </section>
              <section className="panel pad">
                <h2>Hardware evidence</h2>
                <div className="notice">
                  <HardDrive />
                  <div>
                    <b>{d.hardware[0]}</b>
                    <p>{d.hardware[1]}</p>
                  </div>
                </div>
                <Facts
                  rows={[
                    ["Drive", d.disk],
                    ["Media warnings", d.media],
                    ["Hardware events", d.whea],
                    [
                      "Battery capacity",
                      d.battery_health != null
                        ? d.battery_health + "%"
                        : "Unavailable",
                    ],
                    [
                      "Spooler",
                      d.spooler == null
                        ? "Unknown"
                        : d.spooler
                          ? "Running"
                          : "Stopped",
                    ],
                  ]}
                />
              </section>
              <section className="panel">
                <header>
                  <h2>Active incidents</h2>
                </header>
                <Cases items={related.filter((c) => !c.closed)} compact />
              </section>
            </>
          )}
          {tab === "Inventory" && (
            <section className="panel pad">
              <h2>Inventory & capabilities</h2>
              <Facts
                rows={[
                  ["Peripherals", d.peripherals?.join(", ")],
                  [
                    "Scanner",
                    d.scanner == null
                      ? "Unknown"
                      : d.scanner
                        ? "Connected"
                        : "Disconnected",
                  ],
                  ["Driver", d.driver],
                  ["DNS profile", d.resolver],
                  [
                    "Capabilities",
                    d.sim
                      ? "Readiness checks, isolated repairs"
                      : "Read-only telemetry",
                  ],
                ]}
              />
              <h3>Reported software</h3>
              {d.apps?.length ? (
                d.apps.map((a) => <p key={a}>{a}</p>)
              ) : (
                <p>Inventory unavailable or not authorized.</p>
              )}
            </section>
          )}
          {tab === "Changes" && (
            <section className="panel pad">
              <h2>Configuration history</h2>
              <p>
                {d.baseline.time
                  ? "Compared with " + stamp(d.baseline.time)
                  : "No healthy reference"}
              </p>
              {d.delta.map((t) => (
                <p key={t}>{t}</p>
              ))}
              {!d.delta.length && d.baseline.time && (
                <p>No tracked configuration changes.</p>
              )}
              <div className="timeline">
                {d.changes.map((c, i) => (
                  <div key={i}>
                    <small>{stamp(c.at)}</small>
                    <b>{c.text}</b>
                  </div>
                ))}
              </div>
              {admin && (
                <button
                  disabled={!d.online || !!d.faults.length}
                  onClick={() =>
                    act("baseline", { target: d.id }, "Baseline saved")
                  }
                >
                  Capture healthy baseline
                </button>
              )}
            </section>
          )}
          {tab === "Incidents" && (
            <section className="panel">
              <Cases items={related} compact />
            </section>
          )}
        </div>
      </div>
    </>
  );
}

export function Incidents({
  scope,
  knowledge = false,
}: {
  scope: string;
  knowledge?: boolean;
}) {
  const { s } = useApp();
  const [query, set] = useState(""),
    [filter, select] = useState(scope || "All");
  const cases = s.cases.filter(
    (c) =>
      (knowledge
        ? c.status === "Verified"
        : filter === "All" ||
          (filter === "Open" && !c.closed) ||
          c.status === filter) &&
      [
        s.catalog[c.kind].title,
        c.number,
        c.action,
        ...c.targets.map((i) => s.devices[i].name),
        ...c.events.map((e) => e.detail),
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <>
      <Heading
        title={knowledge ? "Knowledge base" : "Incidents"}
        sub={
          knowledge
            ? "Search verified procedures, evidence and outcomes."
            : cases.length + " records · all time"
        }
      />
      <div className="row wrap toolbar">
        <Filter
          placeholder="Find a device, incident or repair"
          value={query}
          set={set}
        />
        {!knowledge && (
          <Toggle
            items={
              s.demo
                ? ["All", "Open", "Approval", "Escalated", "Verified"]
                : [
                    "All",
                    "Open",
                    "Escalated",
                    "Unconfirmed",
                    "Awaiting verification",
                    "Resolved",
                  ]
            }
            value={filter}
            set={select}
          />
        )}
      </div>
      {knowledge && (
        <div className="library">
          {Object.entries(s.catalog)
            .filter(([k]) => cases.some((c) => c.kind === k))
            .map(([k, p]) => (
              <button
                key={k}
                className="panel pad"
                onClick={() => set(p.title)}
              >
                <span className="spread full">
                  <Glyph kind={k} />
                  <span className="micro">
                    {String(cases.filter((c) => c.kind === k).length).padStart(
                      2,
                      "0",
                    )}{" "}
                    / {cases.length}
                  </span>
                </span>
                <b>
                  {p.action} · v{p.version}
                </b>
                <small>
                  {cases.filter((c) => c.kind === k).length} verified ·{" "}
                  {s.approved[k] ? "Reviewed for automation" : "Manual review"}
                </small>
              </button>
            ))}
        </div>
      )}
      <section className="panel">
        <Cases items={cases} />
      </section>
    </>
  );
}

function formatValue(key: string, v: unknown) {
  if (typeof v === "boolean")
    return key === "spooler" ? (v ? "Running" : "Stopped") : v ? "Yes" : "No";
  return (
    String(v) +
    (key === "startup" ? " ms" : ["cpu", "ram"].includes(key) ? "%" : "")
  );
}
// Every stop is an event in the durable record. Repeated attempts remain visible.
function IncidentTrace({ c }: { c: Incident }) {
  const [selected, inspect] = useState<number>();
  const i = selected ?? c.events.length - 1;
  const current = c.events[i];
  if (!current) return null;
  return (
    <section
      className={"panel caseTrace " + tone(c.status)}
      aria-label="Incident evidence"
    >
      <div className="spread">
        <span className="micro">
          PH-{c.number} &nbsp; / &nbsp; {c.events.length} events
        </span>
        <button
          className="link"
          onClick={() =>
            inspect(selected === undefined ? c.events.length - 1 : undefined)
          }
        >
          {selected === undefined ? "Inspect latest event" : "Event summary"}
        </button>
      </div>
      <div className="track">
        {c.events.map((e, n) => {
          const kind = /failed|rolled back|limit reached/i.test(e.title)
            ? "bad"
            : /verified|passed|confirmed resolution/i.test(e.title)
              ? "ok"
              : "";
          return (
            <button
              type="button"
              aria-label={"Event " + (n + 1) + " · " + e.title}
              title={stamp(e.at) + " · " + e.title}
              className={kind}
              key={n}
              aria-pressed={i === n}
              onClick={() => inspect(n)}
            >
              <i />
            </button>
          );
        })}
      </div>
      <div className="traceRead" key={i}>
        <time>{stamp(current.at).split(", ").at(-1)}</time>
        {selected !== undefined ? (
          <>
            <b>{current.title}</b>
            <span>{current.detail}</span>
          </>
        ) : (
          <>
            <b>
              {c.targets.length === 1
                ? "1 affected device"
                : c.targets.length + " affected devices"}
            </b>
            <span>
              {c.attempts} repair {c.attempts === 1 ? "attempt" : "attempts"} ·{" "}
              {c.events.filter((e) => e.title === "Rolled back").length}{" "}
              rollbacks
            </span>
          </>
        )}
      </div>
    </section>
  );
}
export function IncidentPage({ c }: { c: Incident }) {
  const { s, act, operate, admin, busy, modal } = useApp();
  const p = s.catalog[c.kind];
  const first = s.devices[c.targets[0]];
  const verified = c.status === "Verified";
  const human = c.status === "Resolved";
  const waiting = c.status === "Awaiting verification";
  const missing = c.status === "Unconfirmed";
  const eligible =
    !s.paused &&
    !s.policy.stop &&
    s.policy.level >= 2 &&
    c.targets.every((id) => s.devices[id].online) &&
    operate;
  return (
    <>
      <Heading
        back="Incidents"
        title={p.title}
        sub={"PH-" + c.number + " · Detected " + stamp(c.opened)}
      >
        <Pill value={c.status} />
        <button onClick={() => modal("locate/" + c.id)}>
          <LocateFixed />
          Locate
        </button>
        <button onClick={() => go("AI technician/" + first.id)}>
          <Bot />
          Investigate
        </button>
      </Heading>
      <IncidentTrace key={c.events.length} c={c} />
      <div className="split detail">
        <div className="stack">
          <section className="panel pad">
            <h2>Investigation timeline</h2>
            <p>
              Recorded events ·{" "}
              {first.sim ? "Virtual device" : "Windows observer"}
            </p>
            <div className="timeline caseLog">
              {c.events.map((item, i) => (
                <div
                  key={i}
                  className={
                    item.title.includes("failed")
                      ? "bad"
                      : item.title.includes("verified") ||
                          item.title.includes("passed")
                        ? "good"
                        : ""
                  }
                >
                  <small>{stamp(item.at).split(", ").at(-1)}</small>
                  <b>{item.title}</b>
                  <p>{item.detail}</p>
                </div>
              ))}
            </div>
          </section>
          <section className="panel pad">
            <h2>Changes at detection</h2>
            <small>{first.name} · compared with healthy baseline</small>
            {c.changes.length ? (
              c.changes.map((x) => <p key={x}>{x}</p>)
            ) : (
              <p>No tracked configuration difference.</p>
            )}
          </section>
        </div>
        <div className="stack">
          <section
            className={"panel pad actionBox " + (verified ? "confirmed" : "")}
          >
            {verified && (
              <div aria-hidden className="seal" key={c.closed}>
                <ShieldCheck />
              </div>
            )}
            <Glyph kind={c.kind} color={tone(c.status)} />
            <h2>
              {human
                ? "Confirmed by " + c.confirmedBy
                : waiting
                  ? "Verify the device"
                  : missing
                    ? "Evidence incomplete"
                    : c.status === "Queued"
                      ? "Recovery queued"
                      : verified
                        ? "Recovery verified"
                        : c.status === "Escalated"
                          ? "Human review required"
                          : c.attempts
                            ? "Alternative procedure"
                            : "Proposed recovery"}
            </h2>
            {c.action && <h3>{c.action}</h3>}
            <p>
              {human
                ? "A person confirmed the symptom has cleared. PulseHunter made no changes."
                : waiting
                  ? "The latest reading cleared this symptom. Check the device independently before confirming resolution."
                  : missing
                    ? "Waiting for sufficient telemetry to determine whether the original symptom persists."
                    : verified
                      ? p.verify
                      : p.guidance}
            </p>
            {waiting && operate && (
              <Confirm
                key={c.clearance}
                disabled={!first.online || busy || !c.clearance}
                label="Confirm resolution"
                onClick={() =>
                  act(
                    "confirm",
                    { target: c.id, option: c.clearance },
                    "Human verification recorded",
                  )
                }
              >
                I verified the device
              </Confirm>
            )}
            {!first.sim && (
              <p>
                Observation only ·{" "}
                {first.online
                  ? "Last reading " + age(first.last)
                  : "Observer offline"}
              </p>
            )}
            {c.status === "Approval" && (
              <>
                <div className="notice">
                  <ScanLine />
                  <div>
                    <b>Verification</b>
                    <p>{p.verify}</p>
                  </div>
                </div>
                <p>
                  {p.risk} risk · {c.targets.length} simulated{" "}
                  {c.targets.length === 1 ? "device" : "devices"} · {p.rollback}
                </p>
                <button
                  className="primary full"
                  disabled={!eligible || busy}
                  onClick={() =>
                    act(
                      "approve",
                      { target: c.id, option: c.action },
                      "Authorization recorded",
                    )
                  }
                >
                  <ShieldCheck />
                  Approve repair
                </button>
                {!eligible && (
                  <p>
                    Check policy, permissions and connectivity before approval.
                  </p>
                )}
                {operate && (
                  <button
                    className="bare full"
                    onClick={() => act("escalate", { target: c.id })}
                  >
                    Escalate for review
                  </button>
                )}
              </>
            )}
            {c.status === "Queued" && (
              <p role="status">Approved · Waiting for an available worker</p>
            )}
            {verified &&
              admin &&
              p.risk === "Low" &&
              !s.approved[c.kind] &&
              c.attempts === 1 && (
                <Confirm
                  label="Confirm review"
                  onClick={() =>
                    act(
                      "review",
                      { target: c.id },
                      "Procedure approved for reuse",
                    )
                  }
                >
                  Review for automation
                </Confirm>
              )}
            {verified && s.approved[c.kind] && (
              <p>Primary procedure v{p.version} reviewed for automation.</p>
            )}
            <details>
              <summary>
                Procedure v{p.version} · {p.risk} risk
              </summary>
              <Facts
                rows={[
                  ["Scope", p.scope],
                  ["Required", p.evidence],
                  ["Access", p.permissions],
                  ["Conditions", p.prerequisites],
                  ["Attempt limit", p.action ? p.limit : 0],
                  ["Rollback", p.rollback],
                  ["Verification", p.verify],
                ]}
              />
            </details>
          </section>
          {c.run && (
            <button onClick={() => go("Workflows/" + c.run)}>
              View readiness check <ArrowRight />
            </button>
          )}
          <section className="panel">
            <header>
              <h2>Affected devices</h2>
            </header>
            {c.targets.map((id) => (
              <button
                className="target"
                key={id}
                onClick={() => go("Devices/" + id)}
              >
                <Monitor />
                {s.devices[id].name}
                <ChevronRight />
              </button>
            ))}
          </section>
          {c.after && (
            <section className="panel pad">
              <h2>Before & after</h2>
              <Facts
                rows={Object.entries(c.before[0])
                  .filter(
                    ([k, v]) =>
                      JSON.stringify(v) !==
                      JSON.stringify(c.after![0][k as keyof Device]),
                  )
                  .map(([k, v]) => [
                    k,
                    formatValue(k, v) +
                      " → " +
                      formatValue(k, c.after![0][k as keyof Device]),
                  ])}
              />
              <small>
                {first.name} ·{" "}
                {human
                  ? "Observed change"
                  : (c.auto ? "Automatic" : "Approved") + " recovery"}
              </small>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
