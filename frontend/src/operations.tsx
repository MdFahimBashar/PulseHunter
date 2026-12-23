import { useEffect, useState, type KeyboardEvent } from "react";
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
  tone,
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
  Radio,
  Activity,
  HardDrive,
  GitCompareArrows,
  SearchCheck,
  Network,
  ClipboardCheck,
  Plus,
  Monitor,
  ListChecks,
  ArrowUpRight,
  Ban,
} from "lucide-react";
import { request } from "./transport";
import "./experiences.css";

function ReadingTrace({ device }: { device: Device }) {
  const samples = device.history.slice(-60);
  if (samples.length < 2) return null;
  const point = (i: number, v: number) =>
    (300 * i) / (samples.length - 1) +
    "," +
    (70 - Math.min(100, Math.max(0, v)) * 0.65);
  const cpu = samples.map((r, i) => point(i, r.cpu)).join(" ");
  const ram = samples.map((r, i) => point(i, r.ram)).join(" ");
  return (
    <figure className="readingTrace">
      <svg
        viewBox="0 0 300 75"
        preserveAspectRatio="none"
        aria-label="CPU and memory usage from zero to 100 percent"
        role="img"
      >
        {samples.map((r, i) => (
          <line
            key={i}
            x1={(300 * i) / (samples.length - 1)}
            x2={(300 * i) / (samples.length - 1)}
            y1={70 - r.cpu * 0.65}
            y2={70 - r.ram * 0.65}
            stroke="currentColor"
            opacity=".24"
          />
        ))}
        <polyline points={cpu} stroke="var(--violet)" />
        <polyline points={ram} stroke="var(--green)" />
      </svg>
      <figcaption className="spread wrap">
        <span className="violet">CPU {samples.at(-1)!.cpu}%</span>
        <span className="green">Memory {samples.at(-1)!.ram}%</span>
        <span>{samples.length} samples</span>
      </figcaption>
    </figure>
  );
}
const evidenceMarks: Record<string, typeof Radio> = {
  "Device snapshot": Monitor,
  "Hardware assessment": HardDrive,
  "Configuration comparison": GitCompareArrows,
  "Performance history": Activity,
  "Incident evidence": SearchCheck,
  "Fleet comparison": Network,
  "Last verified procedure": ClipboardCheck,
};
function Evidence({ lines }: { lines: string[][] }) {
  return (
    <ol className="diagnosticEvidence">
      {lines.map(([name, detail], i) => {
        const Mark = evidenceMarks[name] || Radio;
        return (
          <li key={name + i}>
            <Mark aria-hidden />
            <div>
              <b>{name}</b>
              <p>{detail}</p>
            </div>
            <span className="opsLabel">{String(i + 1).padStart(2, "0")}</span>
          </li>
        );
      })}
    </ol>
  );
}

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
  const d = s.devices[device] || devices[0];
  async function ask(question: string) {
    if (!question.trim() || busy || !s.policy.level || !d) return;
    pending(true);
    fail("");
    track([]);
    try {
      const reply = await request<Answer>(
        "ask?stream=true",
        { device: d.id, question, ai },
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
        <div
          className={"split detail diagnostic " + (employee ? "employee" : "")}
        >
          <div className="stack">
            <section className="panel pad ask">
              <div className="spread wrap">
                <div className="row">
                  <Glyph kind={Radio} />
                  <h2>What’s happening?</h2>
                </div>
                <span className="opsLabel">
                  {employee
                    ? "Guided help"
                    : d.online
                      ? "Connected"
                      : "Last reading"}
                </span>
              </div>
              <DeviceSelect
                value={d.id}
                set={(v) => {
                  if (!busy) {
                    choose(v);
                    put([]);
                    fail("");
                    set("");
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
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      ask(text);
                    }
                  }}
                  onChange={(e) => set(e.target.value)}
                />
                <div className="spread wrap">
                  <small>{text.length} / 500</small>
                  <button
                    className="primary"
                    disabled={!s.policy.level || busy || !text.trim()}
                  >
                    {busy ? "Checking…" : "Investigate"}
                    <ArrowUp />
                  </button>
                </div>
              </form>
              {s.provider && (
                <label className="check">
                  <input
                    type="checkbox"
                    disabled={busy}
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
                  <Evidence lines={progress} />
                </section>
              )}
              {replies.map(({ q, reply, at }) => (
                <section className="panel pad findings" key={at}>
                  <small className="opsLabel">
                    {reply.source} · {stamp(at)}
                  </small>
                  <h2>{q}</h2>
                  <p className="answer">{reply.message}</p>
                  <details open={!employee}>
                    <summary>
                      Evidence · {reply.lines.length} observations
                    </summary>
                    <Evidence lines={reply.lines} />
                  </details>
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
                <ReadingTrace device={d} />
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
                  items={open.filter((c) => c.targets.includes(d.id))}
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
  const [focus, choose] = useState("");
  const failed = new Set(
    r.results.filter((i) => i.steps.some((z) => z.state === "Failed")),
  );
  const showing = focus
    ? r.results.filter((row) =>
        row.steps.some((j) => j.name === focus && j.state === "Failed"),
      )
    : r.results;
  return (
    <section className="panel pad runReport">
      <small className="opsLabel">Report · {r.id}</small>
      <div className="spread wrap">
        <h2>{r.plan.name}</h2>
        <Pill value={r.status} />
      </div>
      <p>
        {stamp(r.at)} · {r.plan.scope} ·{" "}
        {r.plan.critical ? "Business critical" : "Standard"}
      </p>
      <p>
        {r.status === "Queued"
          ? s.policy.stop || s.paused
            ? "Further checks suspended"
            : "Waiting for results"
          : failed.size + " of " + r.results.length + " devices blocked"}
      </p>
      <div
        className="gateSequence"
        role="group"
        aria-label="Ordered dependencies. Select a failed step to isolate affected devices."
      >
        {r.plan.steps.map((step, i) => {
          const name = s.checks[step] ?? step;
          const states = r.results.map(
            (row) => row.steps.find((j) => j.name === name)?.state,
          );
          const lost = states.filter((k) => k === "Failed").length;
          const passed = states.filter((k) => k === "Passed").length;
          const held = states.filter((k) => k === "Skipped").length;
          const state = lost
            ? "Failed"
            : held
              ? "Skipped"
              : passed
                ? "Passed"
                : "Queued";
          return (
            <button
              key={step}
              className={tone(state)}
              aria-label={
                name +
                " · " +
                passed +
                " passed, " +
                lost +
                " failed, " +
                held +
                " skipped"
              }
              title={name}
              disabled={!lost}
              aria-pressed={focus === name}
              onClick={() => choose(focus === name ? "" : name)}
            >
              <span>{String(i + 1).padStart(2, "0")}</span>
              <b>{name}</b>
              <small>
                {lost
                  ? lost + " failed"
                  : held
                    ? held + " skipped"
                    : passed
                      ? passed + " passed"
                      : r.status === "Queued"
                        ? "Pending"
                        : "No result"}
              </small>
            </button>
          );
        })}
      </div>
      {r.results.length > 1 && failed.size > 0 && (
        <button className="link" onClick={() => choose("")} disabled={!focus}>
          {focus
            ? "Clear filter · " + focus
            : "Select a failed step to isolate affected devices"}
        </button>
      )}
      {[...showing]
        .sort((a, b) => +failed.has(b) - +failed.has(a))
        .map((i, n) => (
          <details key={focus + i.device} open={n === 0}>
            <summary>
              {s.devices[i.device]?.name || i.device} ·{" "}
              {i.steps.find((j) => j.state === "Failed")?.name || "Passed"}
            </summary>
            {i.steps.map((j) => (
              <div className={"step gateDetail " + tone(j.state)} key={j.name}>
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
// The state feed only includes recent and queued reports. Key this component
// by run ID so that an old, slower response cannot replace the selection.
function ArchivedReport({ id }: { id: string }) {
  const [report, load] = useState<Run | null>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    request<Run>("runs/" + encodeURIComponent(id))
      .then((r) => {
        if (active) load(r?.id === id ? r : null);
      })
      .catch(() => {
        if (active) load(null);
      });
    return () => {
      active = false;
    };
  }, [id, attempt]);
  if (report) return <Report run={report} />;
  return (
    <section className="panel pad" role="status">
      <h2>
        {report === null
          ? "Readiness evidence unavailable"
          : "Retrieving readiness evidence…"}
      </h2>
      <p className="opsLabel">Run {id}</p>
      {report === null && (
        <button
          onClick={() => {
            load(undefined);
            retry(attempt + 1);
          }}
        >
          Retry
        </button>
      )}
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
  const pick = (id: string) => go("Workflows/" + encodeURIComponent(id));
  const options = [
    "All",
    ...new Set(devices.flatMap((d) => [d.group, d.department, d.location])),
  ];
  const run = initial ? s.runs.find((r) => r.id === initial) : s.runs[0];
  return (
    <>
      <Heading
        title="Workflows"
        sub="Ordered checks stop at the first failed dependency."
      />
      <div className={"split " + (initial ? "evidenceFirst" : "")}>
        <div className="stack">
          <section className="panel pad runEditor">
            <div className="spread">
              <h2>Readiness check</h2>
              <span className="opsLabel">Builder</span>
            </div>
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
            <div className="linkedSteps">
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
            </div>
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
                const startedAt = location.hash;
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
                if (res?.run && startedAt === location.hash) pick(res.run);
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
            <Report key={run.id} run={run} />
          ) : initial ? (
            <ArchivedReport key={initial} id={initial} />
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
                  className={"target " + (run?.id === r.id ? "selected" : "")}
                  aria-current={run?.id === r.id || undefined}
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
function moveSelection(event: KeyboardEvent<HTMLDivElement>) {
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
  const i = buttons.indexOf(event.target as HTMLButtonElement);
  if (i < 0) return;
  event.preventDefault();
  const next =
    event.key === "Home"
      ? 0
      : event.key === "End"
        ? buttons.length - 1
        : i + (event.key === "ArrowRight" ? 1 : -1);
  const button = buttons[Math.min(buttons.length - 1, Math.max(0, next))];
  if (button !== buttons[i]) {
    button.focus();
    if (button.ariaPressed !== "true") button.click();
  }
}
export function Deployments() {
  const { s, devices, act, admin, busy } = useApp();
  const [scope, set] = useState("Pilot");
  const rows = devices.filter((d) => d.group === scope && !d.revoked);
  const [selected, pick] = useState("");
  const [holdsOnly, filter] = useState(false);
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
          set={(v) => {
            set(v);
            pick("");
            filter(false);
          }}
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
                disabled={
                  busy || !admin || s.paused || s.policy.stop || !rows.length
                }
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
          <div className="spread">
            <h2>Current fleet</h2>
            <Pill value={ok ? "Proceed" : "Hold"} />
          </div>
          {rows.length > 0 && (
            <div
              className="rolloutGrid"
              onKeyDown={moveSelection}
              role="group"
              aria-label="Inspect devices with left and right arrow keys"
            >
              {rows.map((x) => {
                const text = x.name + " · " + (blocked(x) ? "Hold" : "Passed");
                return (
                  <button
                    key={x.id}
                    type="button"
                    tabIndex={x === d ? 0 : -1}
                    className={blocked(x) ? "red" : "green"}
                    onClick={() => {
                      pick(x.id);
                      filter(false);
                    }}
                    aria-pressed={x === d}
                    aria-label={text}
                    title={text}
                  >
                    <span />
                  </button>
                );
              })}
            </div>
          )}
          <h2>
            {failures.length
              ? failures.length +
                (failures.length === 1
                  ? " device needs review"
                  : " devices need review")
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
              <div className="spread wrap">
                <h3>{d.name} · startup time</h3>
                {d.startup && d.baseline.startup ? (
                  <span
                    className={
                      "opsLabel " +
                      (d.startup > d.baseline.startup * 1.25 ? "red" : "gray")
                    }
                  >
                    {d.startup > d.baseline.startup ? "+" : ""}
                    {((100 * d.startup) / d.baseline.startup - 100).toFixed(1)}%
                  </span>
                ) : null}
              </div>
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
            {rows.length > 0 && (
              <button
                className="link"
                aria-pressed={holdsOnly}
                onClick={() => filter(!holdsOnly)}
              >
                {holdsOnly ? "Show all" : "Holds only · " + failures.length}
              </button>
            )}
          </header>
          {!rows.length && (
            <Empty>Add a device to this group from its profile</Empty>
          )}
          {holdsOnly && !failures.length && <Empty>No devices on hold</Empty>}
          {[...(holdsOnly ? failures : rows)]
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
function RecoveryChart() {
  const { verified, range } = useApp();
  const [selected, pick] = useState<number>();
  const bins = range === 24 ? 24 : range / 24;
  const duration = (range * 3600) / bins;
  const now = Date.now() / 1000;
  const series = Array.from({ length: bins }, () => ({ auto: 0, approved: 0 }));
  for (const c of verified) {
    const index = Math.min(
      bins - 1,
      bins - 1 - Math.floor((now - c.closed!) / duration),
    );
    if (index >= 0) series[index][c.auto ? "auto" : "approved"]++;
  }
  const max = Math.max(1, ...series.map((d) => d.auto + d.approved));
  const auto = verified.filter((c) => c.auto).length;
  const share = verified.length ? auto / verified.length : 0;
  const formatter = new Intl.DateTimeFormat(
    "en-CA",
    range === 24
      ? { hour: "2-digit", minute: "2-digit", hour12: false }
      : {
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        },
  );
  const interval = (i: number) => {
    const from = now - (bins - i) * duration;
    return (
      formatter.format(from * 1000) +
      " – " +
      formatter.format((from + duration) * 1000)
    );
  };
  const point = selected !== undefined ? series[selected] : undefined;
  return (
    <section className="panel pad recoveryChart">
      <div className="recoveryDial">
        <svg viewBox="0 0 180 180" aria-hidden>
          <circle
            cx="90"
            cy="90"
            r="84"
            pathLength="240"
            strokeDasharray="1 2"
            strokeWidth="5"
            stroke="var(--quiet)"
            opacity=".45"
          />
          <circle
            cx="90"
            cy="90"
            r="70"
            pathLength="100"
            strokeWidth="13"
            stroke={verified.length ? "var(--violet)" : "var(--line)"}
          />
          <circle
            className="autoShare"
            cx="90"
            cy="90"
            r="70"
            pathLength="100"
            strokeDasharray={share * 100 + " 100"}
            strokeWidth="13"
            transform="rotate(-90 90 90)"
            stroke="var(--green)"
          />
        </svg>
        <div>
          <strong>{verified.length}</strong>
          <span>Verified</span>
        </div>
      </div>
      <div className="recoverySeries">
        <div className="spread wrap">
          <h2>Verified recoveries</h2>
          <span className="opsLabel">
            {range === 24 ? "Hourly" : "Daily"} · peak{" "}
            {max === 1 && !verified.length ? 0 : max}
          </span>
        </div>
        <div
          className="ridgeBars"
          role="group"
          onKeyDown={moveSelection}
          aria-label="Recovery intervals. Use the left and right arrow keys to inspect totals."
        >
          {series.map((d, i) => (
            <button
              key={i}
              tabIndex={i === (selected ?? 0) ? 0 : -1}
              onClick={() => pick(selected === i ? undefined : i)}
              aria-pressed={selected === i}
              aria-label={
                interval(i) +
                " · " +
                d.auto +
                " automatic, " +
                d.approved +
                " approved"
              }
              title={
                interval(i) + " · " + (d.auto + d.approved) + " recoveries"
              }
            >
              <i
                className="green"
                style={{ height: (100 * d.auto) / max + "%" }}
              />
              <i
                className="violet"
                style={{ height: (100 * d.approved) / max + "%" }}
              />
            </button>
          ))}
        </div>
        <div className="spread wrap chartLegend" aria-live="polite">
          <span className="green">{point ? point.auto : auto} automatic</span>
          <span className="violet">
            {point ? point.approved : verified.length - auto} approved
          </span>
          {selected === undefined ? (
            <small>Last {range === 24 ? "24 hours" : bins + " days"}</small>
          ) : (
            <button className="link" onClick={() => pick(undefined)}>
              {interval(selected)} ×
            </button>
          )}
        </div>
      </div>
    </section>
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
  const counts = new Map<string, number>();
  for (const c of recent) {
    for (const dep of new Set(
      c.targets.map((id) => s.devices[id].department),
    )) {
      counts.set(dep, (counts.get(dep) || 0) + 1);
    }
  }
  const departments = [...counts].sort((a, b) => b[1] - a[1]);
  const max = departments[0]?.[1] || 1;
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
      <RecoveryChart key={range} />
      <div className="split">
        <section className="panel pad estimate">
          <div className="spread">
            <Glyph kind={Clock3} />
            <span className="opsLabel">Estimate · USD</span>
          </div>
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
                  "Human confirmations in period",
                  s.cases.filter(
                    (c) =>
                      c.status === "Resolved" &&
                      c.closed &&
                      c.closed >= Date.now() / 1000 - range * 3600,
                  ).length,
                ],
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
                        (100 *
                          recent.filter((c) => c.status === "Verified")
                            .length) /
                          recent.length,
                      ) + "%"
                    : "—",
                ],
              ]}
            />
          </section>
          <section className="panel pad">
            <h2>Incidents by department</h2>
            {departments.length > 0 && (
              <small>Each incident counts once per affected department.</small>
            )}
            {departments.map(([k, v]) => {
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
  const [filter, search] = useState("");
  const events = s.audit
    .slice(0, 100)
    .filter((item) =>
      [item.activity, item.ref, item.actor]
        .join(" ")
        .toLowerCase()
        .includes(filter.trim().toLowerCase()),
    );
  return (
    <>
      <Heading title="Settings" sub={s.org + " · " + s.role}>
        {!s.demo && <button onClick={logout}>Sign out</button>}
      </Heading>
      <div className="split">
        <section className="panel pad policyPanel">
          <div className="spread wrap">
            <h2>Autonomy policy</h2>
            <span className="opsLabel">Current · {s.policy.level}</span>
          </div>
          <p>
            {s.demo
              ? "Changes apply only to the virtual fleet."
              : "Physical devices are observation only."}
          </p>
          <div role="radiogroup" aria-label="Autonomy level">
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
                  name="level"
                  checked={level === i}
                  onChange={() => choose(i)}
                  disabled={!admin || (!s.demo && i > 1)}
                />
                <span className="opsLabel">0{i}</span>
                {v}
              </label>
            ))}
          </div>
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
          <section className="panel pad safetyPanel">
            <h2>Emergency controls</h2>
            <p>
              Stop new checks and cancel queued repair approvals. Running checks
              may finish. Remaining checks wait until operations resume.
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
            <div className="spread wrap">
              <h2>Audit log</h2>
              <span className="opsLabel">
                {events.length} of {Math.min(s.audit.length, 100)} recent
              </span>
            </div>
            <input
              className="auditSearch"
              type="search"
              aria-label="Filter audit entries"
              placeholder="Filter by actor, action or reference"
              value={filter}
              onChange={(e) => search(e.target.value)}
            />
            {events.map((a) => (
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
            {!!s.audit.length && !events.length && <p>No matching entries.</p>}
          </section>
        </div>
      </div>
    </>
  );
}
