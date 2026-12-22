import { useState } from "react";
import {
  go,
  useApp,
  Facts,
  Empty,
  Glyph,
  Pill,
  Heading,
  Select,
  Cases,
  WindowSelect,
  DeviceSelect,
  stamp,
  type Run,
  type Answer,
  type Device,
} from "./model";
import {
  ArrowRight,
  ArrowUp,
  Clock3,
  Play,
  Trash2,
  Sparkles,
  Plus,
  Monitor,
  ListChecks,
  ArrowUpRight,
  Ban,
} from "lucide-react";
import { request } from "./transport";

export function Technician({
  target,
  employee = false,
}: {
  target: string;
  employee?: boolean;
}) {
  const { s, devices, open } = useApp();
  const [device, choose] = useState(
    target ||
      open.find((c) => c.status === "Approval")?.targets[0] ||
      devices[0]?.id ||
      "",
  );
  const [text, set] = useState(""),
    [busy, pending] = useState(false),
    [error, fail] = useState(""),
    [ai, toggle] = useState(false);
  const [progress, track] = useState<string[][]>([]);
  const [replies, put] = useState<{ q: string; reply: Answer; at: number }[]>(
    [],
  );
  const d = s.devices[device];
  async function ask(question: string) {
    if (!question.trim() || busy) return;
    pending(true);
    fail("");
    track([]);
    try {
      const reply = await request<Answer>(
        "ask?stream=true",
        { device, question, ai },
        (line) => track((history) => [...history, line]),
      );
      if (reply) {
        put([{ q: question, reply, at: Date.now() / 1000 }, ...replies]);
        set("");
      }
    } catch (e) {
      fail(String(e));
    } finally {
      pending(false);
    }
  }
  return (
    <>
      <Heading
        title={employee ? "Get help" : "AI technician"}
        sub={
          employee
            ? "Select your computer and describe the problem."
            : "Evidence from your fleet, with a record of every check."
        }
      >
        {d && (
          <Pill value={ai ? "AI intent" : "Rules"}>
            {ai ? "AI intent + rules" : "Rule-based diagnostics"}
          </Pill>
        )}
      </Heading>
      {!d ? (
        <Empty>Enroll a device to start an investigation</Empty>
      ) : (
        <div className={"split detail " + (employee ? "employee" : "")}>
          <div className="stack">
            <section className="panel pad ask">
              <div className="row">
                <Glyph kind={Sparkles} />
                <h2>What’s happening?</h2>
              </div>
              <DeviceSelect
                value={device}
                set={(v) => {
                  if (!busy) {
                    choose(v);
                    put([]);
                  }
                }}
              />
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  ask(text);
                }}
              >
                <textarea
                  maxLength={500}
                  disabled={busy}
                  value={text}
                  placeholder="Describe a symptom or ask about recent changes…"
                  aria-label="Problem"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      ask(text);
                    }
                  }}
                  onChange={(e) => set(e.target.value)}
                />
                <button
                  className="primary"
                  disabled={!s.policy.level || busy || !text.trim()}
                >
                  {busy ? "Checking…" : "Investigate"}
                  <ArrowUp />
                </button>
              </form>
              {s.provider && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={ai}
                    onChange={(e) => toggle(e.target.checked)}
                  />
                  Send question text to the configured AI provider for intent
                  classification
                </label>
              )}
              <div className="suggestions">
                {[
                  "Why is my computer slow?",
                  "My printer stopped working",
                  "What changed?",
                  "Are other computers affected?",
                ].map((q) => (
                  <button
                    key={q}
                    disabled={busy || !s.policy.level}
                    onClick={() => ask(q)}
                  >
                    {q}
                  </button>
                ))}
              </div>
              {!s.policy.level && <p>Observe only · diagnosis disabled</p>}
              {error && <p role="alert">{error}</p>}
            </section>
            <div aria-live="polite" className="stack results">
              {busy && progress.length > 0 && (
                <section className="panel pad">
                  <h2>Investigation in progress</h2>
                  <div className="timeline">
                    {progress.map(([a, b]) => (
                      <div key={a}>
                        <b>{a}</b>
                        <p>{b}</p>
                      </div>
                    ))}
                  </div>
                </section>
              )}
              {replies.map(({ q, reply, at }) => (
                <section className="panel pad" key={at}>
                  <small>
                    {reply.source} · {stamp(at)}
                  </small>
                  <h2>{q}</h2>
                  <p className="answer">{reply.message}</p>
                  <div className="timeline">
                    {reply.lines.map(([a, b]) => (
                      <div key={a}>
                        <b>{a}</b>
                        <p>{b}</p>
                      </div>
                    ))}
                  </div>
                  {reply.case && !employee && (
                    <button
                      className="primary"
                      onClick={() => go("Incidents/" + reply.case)}
                    >
                      Review incident <ArrowRight />
                    </button>
                  )}
                </section>
              ))}
            </div>
          </div>
          {!employee && (
            <div className="stack">
              <section className="panel pad">
                <h2>Device context</h2>
                <Facts
                  rows={[
                    ["Name", d.name],
                    ["Location", d.location],
                    ["System", d.os],
                    ["Source", d.sim ? "Simulator" : "Physical observer"],
                    ["Connection", d.online ? "Online" : "Offline"],
                  ]}
                />
                <button className="link" onClick={() => go("Devices/" + d.id)}>
                  Device profile <ArrowUpRight />
                </button>
              </section>
              <section className="panel">
                <header>
                  <h2>Open incidents</h2>
                </header>
                <Cases
                  compact
                  items={open.filter((c) => c.targets.includes(device))}
                />
              </section>
            </div>
          )}
        </div>
      )}
    </>
  );
}
function Report({ run: r }: { run: Run }) {
  const { s } = useApp();
  const failed = r.results.filter((i) =>
    i.steps.some((z) => z.state === "Failed"),
  );
  return (
    <section className="panel pad">
      <div className="spread">
        <h2>{r.plan.name}</h2>
        <Pill value={r.status} />
      </div>
      <p>
        {stamp(r.at)} · {r.plan.scope} ·{" "}
        {r.plan.critical ? "Business critical" : "Standard"}
      </p>
      <p>
        {r.status === "Queued"
          ? "Waiting for results"
          : failed.length + " of " + r.results.length + " devices blocked"}
      </p>
      {[...r.results]
        .sort((a, b) => +failed.includes(b) - +failed.includes(a))
        .map((i, n) => (
          <details key={i.device} open={n === 0}>
            <summary>
              {s.devices[i.device]?.name} ·{" "}
              {i.steps.find((j) => j.state === "Failed")?.name || "Passed"}
            </summary>
            {i.steps.map((j) => (
              <div className="step" key={j.name}>
                <span>
                  <b>{j.name}</b>
                  <small>{j.detail}</small>
                </span>
                <Pill value={j.state} />
              </div>
            ))}
          </details>
        ))}
    </section>
  );
}
export function Workflows({ initial }: { initial: string }) {
  const { s, devices, act, admin, operate, busy } = useApp();
  const [scope, set] = useState(s.demo ? "Pilot" : "All"),
    [name, title] = useState(s.demo ? "Warehouse dispatch" : "Host readiness"),
    [period, interval] = useState("Run once"),
    [critical, toggle] = useState(true);
  const [steps, update] = useState(
    s.demo
      ? ["online", "dns", "app", "workflow", "print"]
      : ["online", "capacity", "service"],
  );
  const [active, pick] = useState(initial);
  const options = [
    "All",
    ...new Set(devices.flatMap((d) => [d.group, d.department, d.location])),
  ];
  const run = s.runs.find((r) => r.id === active) || s.runs[0];
  return (
    <>
      <Heading
        title="Workflows"
        sub="Ordered checks stop at the first failed dependency."
      />
      <div className="split">
        <div className="stack">
          <section className="panel pad">
            <h2>Readiness check</h2>
            <label>
              Workflow name
              <input
                value={name}
                maxLength={80}
                onChange={(e) => title(e.target.value)}
              />
            </label>
            <label>
              Target
              <select
                aria-label="Target"
                value={scope}
                onChange={(e) => set(e.target.value)}
              >
                {options.map((k) => (
                  <option key={k}>{k}</option>
                ))}
                <optgroup label="Devices">
                  {devices
                    .filter((d) => !d.revoked)
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                </optgroup>
              </select>
            </label>
            <h3>Steps · in execution order</h3>
            {steps.map((k, i) => (
              <div className="step" key={k}>
                <span className="row">
                  <span className="number">{i + 1}</span>
                  {s.checks[k]}
                </span>
                <div className="row">
                  {i > 1 && (
                    <button
                      className="icon bare"
                      title={"Move up " + s.checks[k]}
                      onClick={() => {
                        const a = [...steps];
                        a.splice(i, 1);
                        a.splice(i - 1, 0, k);
                        update(a);
                      }}
                    >
                      <ArrowUp />
                    </button>
                  )}
                  {i > 0 && (
                    <button
                      className="icon bare"
                      title={"Remove " + s.checks[k]}
                      onClick={() => update(steps.filter((x) => x !== k))}
                    >
                      <Trash2 />
                    </button>
                  )}
                </div>
              </div>
            ))}
            <div className="suggestions">
              {Object.keys(s.checks)
                .filter(
                  (k) =>
                    !steps.includes(k) &&
                    (s.demo || ["capacity", "service"].includes(k)),
                )
                .map((k) => (
                  <button key={k} onClick={() => update([...steps, k])}>
                    <Plus />
                    {s.checks[k]}
                  </button>
                ))}
            </div>
            {admin && (
              <label>
                Schedule
                <Select
                  label="Schedule"
                  value={period}
                  set={interval}
                  options={[
                    "Run once",
                    "5 minutes",
                    "15 minutes",
                    "60 minutes",
                    "1440 minutes",
                  ]}
                />
              </label>
            )}
            <label className="check">
              <input
                type="checkbox"
                checked={critical}
                onChange={(e) => toggle(e.target.checked)}
              />
              Business critical
            </label>
            <button
              className="primary full"
              disabled={
                busy ||
                !name.trim() ||
                !operate ||
                s.paused ||
                s.policy.stop ||
                !devices.length
              }
              onClick={async () => {
                const res = await act(
                  "run",
                  {
                    target: scope,
                    option: name,
                    minutes: parseInt(period) || 0,
                    steps,
                    critical,
                  },
                  "Readiness run submitted",
                );
                if (res?.run) pick(res.run);
              }}
            >
              <Play />
              {period === "Run once" ? "Run workflow" : "Run & schedule"}
            </button>
          </section>
          {s.schedules.length > 0 && (
            <section className="panel pad">
              <h2>Recurring workflows</h2>
              {s.schedules.map((p) => (
                <div className="step" key={p.id}>
                  <span>
                    {p.plan.name} · {p.plan.scope}
                    <small>
                      Every {p.minutes} min · {stamp(p.next)}
                    </small>
                  </span>
                  {admin && (
                    <button
                      className="icon"
                      title="Cancel schedule"
                      onClick={() => act("unschedule", { target: p.id })}
                    >
                      <Trash2 />
                    </button>
                  )}
                </div>
              ))}
            </section>
          )}
        </div>
        <div className="stack">
          {run ? (
            <Report run={run} />
          ) : (
            <section className="panel pad">
              <Glyph kind={ListChecks} />
              <h2>Run your first check</h2>
              <p>
                {s.demo
                  ? "Validate the shipping workflow against virtual warehouse devices."
                  : "Checks evaluate the most recent observer sample."}
              </p>
              <div className="timeline">
                {steps.map((k) => (
                  <div key={k}>
                    <b>{s.checks[k]}</b>
                  </div>
                ))}
              </div>
            </section>
          )}
          {!!s.runs.length && (
            <section className="panel">
              <header>
                <h2>Run history</h2>
              </header>
              {s.runs.map((r) => (
                <button
                  className="target"
                  key={r.id}
                  onClick={() => pick(r.id)}
                >
                  <span>
                    {r.plan.name}
                    <small>{stamp(r.at)}</small>
                  </span>
                  <Pill value={r.status} />
                </button>
              ))}
            </section>
          )}
        </div>
      </div>
    </>
  );
}
export function Deployments() {
  const { s, devices, act, admin } = useApp();
  const [scope, set] = useState("Pilot");
  const rows = devices.filter((d) => d.group === scope && !d.revoked);
  const [selected, pick] = useState("");
  const blocked = (d: Device) =>
    !d.online ||
    d.faults.length ||
    !d.baseline.startup ||
    !d.startup ||
    !d.compatible ||
    d.startup > d.baseline.startup * 1.25;
  const failures = rows.filter(blocked);
  const d =
    rows.find((x) => x.id === selected) ||
    rows.find((x) => x.driver !== x.baseline.driver) ||
    failures[0] ||
    rows[0];
  const [candidate, build] = useState("5.4.1"),
    report = s.reports?.[scope];
  const changed = rows.some((x) => x.driver !== x.baseline.driver);
  const ok = rows.length > 0 && !failures.length && changed;
  return (
    <>
      <Heading
        title="Deployment checks"
        sub="Compare pilot telemetry with each device’s healthy baseline."
      >
        <Select
          label="Test group"
          value={scope}
          set={set}
          options={["Pilot", "Standard"]}
        />
      </Heading>
      {s.demo && (
        <section className="panel pad labCompare">
          <div className="spread wrap">
            <div>
              <h2>Test a candidate</h2>
              <p>
                Compare a virtual label driver on isolated copies of the{" "}
                {scope.toLowerCase()} group.
              </p>
            </div>
            <div className="row">
              <Select
                label="Candidate build"
                value={candidate}
                set={build}
                options={["5.4.1", "5.4.2"]}
              />
              <button
                className="primary"
                disabled={!admin || s.paused || s.policy.stop || !rows.length}
                onClick={() =>
                  act(
                    "candidate",
                    { target: scope, option: candidate },
                    "Compatibility report ready",
                  )
                }
              >
                Validate build
              </button>
            </div>
          </div>
          {report && (
            <details open>
              <summary>
                <Pill value={report.decision} /> Build {report.candidate} ·{" "}
                {report.results.filter((x) => x.passed).length} of{" "}
                {report.results.length} passed · {stamp(report.at)}
              </summary>
              <p>Simulated report at test time. No software installed.</p>
              <div className="reportRows">
                {report.results.map((x) => (
                  <div className="step" key={x.device}>
                    <span>
                      {s.devices[x.device].name} ·{" "}
                      {x.after
                        ? x.baseline + " → " + x.after + " ms"
                        : "No test"}
                      <small>{x.reason}</small>
                    </span>
                    <Pill value={x.passed ? "Passed" : "Hold"} />
                  </div>
                ))}
              </div>
            </details>
          )}
        </section>
      )}
      <div className="split">
        <section className="panel pad">
          <h2>Current fleet</h2>
          <Pill value={ok ? "Proceed" : "Hold"} />
          <h2>
            {failures.length
              ? failures.length + " devices need review"
              : changed
                ? "No regression detected"
                : "No candidate change"}
          </h2>
          <p>
            {rows.length} devices · Proceed requires an observed driver change,
            compatible labels, online devices and startup within 25% of
            baseline. Missing evidence blocks release.
          </p>
          {d && (
            <>
              <h3>{d.name} · startup time</h3>
              {!!blocked(d) && (
                <p className="amber">
                  {!d.online
                    ? "Device offline"
                    : d.faults.length
                      ? d.faults.map((k) => s.catalog[k].title).join(" · ")
                      : "Missing or regressed startup evidence"}
                </p>
              )}
              {[d.baseline.startup, d.startup].map((v, i) => (
                <div className="compare" key={i}>
                  <div className="spread">
                    <span>
                      {i ? "Current" : "Baseline"} ·{" "}
                      {(i ? d.driver : d.baseline.driver) || "No build"}
                    </span>
                    <b>{v ? v + " ms" : "Unknown"}</b>
                  </div>
                  <div>
                    <i
                      className={
                        i &&
                        v &&
                        d.baseline.startup &&
                        v > d.baseline.startup * 1.25
                          ? "red"
                          : "violet"
                      }
                      style={{
                        width:
                          (100 * (v || 0)) /
                            Math.max(
                              1,
                              d.startup || 0,
                              d.baseline.startup || 0,
                            ) +
                          "%",
                      }}
                    />
                  </div>
                </div>
              ))}
              <Facts
                rows={[
                  [
                    "Compatibility",
                    d.compatible == null
                      ? "Unknown"
                      : d.compatible
                        ? "Passed"
                        : "Failed",
                  ],
                  [
                    "Same model",
                    devices.filter((x) => x.model === d.model && x.id !== d.id)
                      .length + " peers",
                  ],
                  [
                    "Reference",
                    d.baseline.time ? stamp(d.baseline.time) : "Missing",
                  ],
                ]}
              />
              <div className="row wrap">
                <button onClick={() => go("Devices/" + d.id)}>
                  Inspect device
                </button>
                {admin && (
                  <button
                    disabled={!!blocked(d)}
                    onClick={() =>
                      act("baseline", { target: d.id }, "Reference updated")
                    }
                  >
                    Save baseline
                  </button>
                )}
              </div>
            </>
          )}
        </section>
        <section className="panel">
          <header>
            <h2>{scope} group</h2>
          </header>
          {!rows.length && (
            <Empty>Add a device to this group from its profile</Empty>
          )}
          {[...rows]
            .sort((a, b) => +!!blocked(b) - +!!blocked(a))
            .map((x) => (
              <button
                key={x.id}
                className={"target " + (d === x ? "selected" : "")}
                onClick={() => pick(x.id)}
              >
                <Monitor />
                <span>
                  {x.name}
                  <small>
                    {x.faults.map((k) => s.catalog[k].component).join(", ") ||
                      x.driver ||
                      "No driver reading"}
                  </small>
                </span>
                <Pill value={blocked(x) ? "Hold" : "Passed"} />
              </button>
            ))}
        </section>
      </div>
    </>
  );
}
export function Impact() {
  const { s, verified, open, range } = useApp();
  const { minutes, rate } = s.policy;
  const n = verified.length,
    auto = verified.filter((c) => c.auto).length;
  const hrs = (n * minutes) / 60;
  const recent = s.cases.filter(
    (c) => c.opened >= Date.now() / 1000 - range * 3600,
  );
  const departments = [
    ...new Set(
      recent.flatMap((c) => c.targets.map((id) => s.devices[id].department)),
    ),
  ];
  const max = Math.max(
    ...departments.map(
      (k) =>
        recent.filter((c) =>
          c.targets.some((i) => s.devices[i].department === k),
        ).length,
    ),
  );
  return (
    <>
      <Heading
        title="Business impact"
        sub={
          s.demo
            ? "Simulated operational outcomes · illustrative estimates"
            : "Observed outcomes and modeled costs"
        }
      >
        <WindowSelect />
      </Heading>
      <div className="split">
        <section className="panel pad estimate">
          <Glyph kind={Clock3} />
          <h2>Estimated support time</h2>
          <strong>{+hrs.toFixed(2)} hours</strong>
          <p>
            {n} verified recoveries × {minutes} minutes ÷ 60
          </p>
          <h3>Potential support cost equivalent</h3>
          <strong>
            {(hrs * rate).toLocaleString("en-US", {
              style: "currency",
              currency: "USD",
            })}
          </strong>
          <p>
            Estimated hours × USD {rate}/hour. Assumes each verified case
            replaces a support session. Actual savings are unknown.
          </p>
          <button onClick={() => go("Settings")}>
            Cost assumptions <ArrowRight />
          </button>
        </section>
        <div className="stack">
          <section className="panel pad">
            <h2>Operational outcomes</h2>
            <Facts
              rows={[
                ["Detected in period", recent.length],
                [
                  "Currently awaiting approval",
                  open.filter((c) => c.status === "Approval").length,
                ],
                [
                  "Currently escalated",
                  open.filter((c) => c.status === "Escalated").length,
                ],
                ["Verified in period", n],
                ["Automatic recoveries", auto],
                [
                  "Mean recovery time",
                  n
                    ? Math.round(
                        verified.reduce((x, c) => x + c.closed! - c.opened, 0) /
                          n,
                      ) + " seconds"
                    : "—",
                ],
                [
                  "Verified share of new cases",
                  recent.length
                    ? Math.round(
                        (100 * recent.filter((c) => c.closed).length) /
                          recent.length,
                      ) + "%"
                    : "—",
                ],
              ]}
            />
          </section>
          <section className="panel pad">
            <h2>Incidents by department</h2>
            {departments.map((k) => {
              const v = recent.filter((c) =>
                c.targets.some((i) => s.devices[i].department === k),
              ).length;
              return (
                <div key={k} className="compare">
                  <div className="spread">
                    {k}
                    <b>{v}</b>
                  </div>
                  <div>
                    <i
                      className="violet"
                      style={{ width: (v / max) * 100 + "%" }}
                    />
                  </div>
                </div>
              );
            })}
            {!departments.length && <Empty>No incidents in this period</Empty>}
          </section>
        </div>
      </div>
    </>
  );
}
export function Settings({ logout }: { logout: () => void }) {
  const { s, admin, operate, act, modal } = useApp();
  const [level, choose] = useState(s.policy.level),
    [rate, cost] = useState(String(s.policy.rate)),
    [minutes, duration] = useState(String(s.policy.minutes));
  return (
    <>
      <Heading title="Settings" sub={s.org + " · " + s.role}>
        {!s.demo && <button onClick={logout}>Sign out</button>}
      </Heading>
      <div className="split">
        <section className="panel pad">
          <h2>Autonomy policy</h2>
          <p>
            {s.demo
              ? "Changes apply only to the virtual fleet."
              : "Physical devices are observation only."}
          </p>
          {[
            "Observe only",
            "Diagnose and recommend",
            "Require approval for repairs",
            "Automate reviewed low-risk repairs",
            "Verify the first device before continuing",
          ].map((v, i) => (
            <label key={v} className="check">
              <input
                type="radio"
                checked={level === i}
                onChange={() => choose(i)}
                disabled={!admin || (!s.demo && i > 1)}
              />
              {i} · {v}
            </label>
          ))}
          <h3>Cost assumptions</h3>
          <label>
            USD per technician hour
            <input
              type="number"
              min={0}
              max={10000}
              value={rate}
              disabled={!admin}
              onChange={(e) => cost(e.target.value)}
            />
          </label>
          <label>
            Minutes per support session
            <input
              type="number"
              min={0}
              max={1440}
              value={minutes}
              disabled={!admin}
              onChange={(e) => duration(e.target.value)}
            />
          </label>
          {admin && (
            <button
              className="primary full"
              disabled={!minutes || !rate}
              onClick={() =>
                act(
                  "policy",
                  { level, rate: +rate, minutes: +minutes },
                  "Policy saved",
                )
              }
            >
              Save settings
            </button>
          )}
        </section>
        <div className="stack">
          <section className="panel pad">
            <h2>Emergency controls</h2>
            <p>
              Stop new workflows and cancel queued approvals. Completed
              transactions stay recorded.
            </p>
            {operate && (!s.policy.stop || admin) && (
              <button
                className="danger"
                onClick={() =>
                  act("stop", { option: s.policy.stop ? "off" : "on" })
                }
              >
                <Ban />
                {s.policy.stop ? "Resume operations" : "Emergency stop"}
              </button>
            )}
            {!s.demo && admin && (
              <button onClick={() => modal("enroll")}>Enroll device</button>
            )}
          </section>
          <section className="panel pad">
            <h2>Reviewed procedures</h2>
            {Object.entries(s.approved).map(([k, a]) => (
              <p key={k}>
                {s.catalog[k].action} · v{a.version} · {a.by}
              </p>
            ))}
            {!Object.keys(s.approved).length && <p>No approved procedures.</p>}
            <button className="link" onClick={() => go("Knowledge base")}>
              Review verified cases <ArrowRight />
            </button>
          </section>
          <section className="panel pad">
            <h2>Audit log</h2>
            {s.audit.slice(0, 100).map((a) => (
              <div className="audit" key={a.id}>
                <b>
                  {a.actor} · {a.activity}
                </b>
                <small>
                  {stamp(a.at)} · {a.ref}
                </small>
              </div>
            ))}
            {!s.audit.length && <p>New actions will appear here.</p>}
          </section>
        </div>
      </div>
    </>
  );
}
