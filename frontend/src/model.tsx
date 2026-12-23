import { createContext, useContext, useState, type ReactNode } from "react";
import {
  Printer,
  HardDrive,
  AppWindow,
  Network,
  ScanBarcode,
  Cpu,
  PackageOpen,
  AlarmClock,
  ChevronRight,
  Radar,
  TriangleAlert,
  ArrowLeft,
  Search,
  type LucideIcon,
} from "lucide-react";

export type Device = {
  id: string;
  name: string;
  location: string;
  department: string;
  group: string;
  sim: boolean;
  online: boolean;
  kind: string;
  model: string;
  os: string;
  processor?: string;
  memory?: number;
  peripherals?: string[];
  apps?: string[];
  free: number;
  disk: string;
  media?: number;
  whea?: number;
  battery_health?: number;
  spooler?: boolean;
  queue?: boolean;
  driver?: string;
  scanner?: boolean;
  compatible?: boolean;
  resolver?: string;
  responding?: boolean;
  startup?: number;
  history: { at: number; cpu: number; ram: number; free: number }[];
  changes: { at: number; text: string }[];
  cpu: number;
  ram: number;
  healthy?: number;
  last: number;
  baseline: { time?: number; startup?: number; driver?: string };
  faults: string[];
  hardware: string[];
  delta: string[];
  trend: string;
  revoked?: boolean;
};
export type Incident = {
  clearance?: string;
  confirmedBy?: string;
  run?: string;
  id: string;
  number: number;
  kind: string;
  targets: string[];
  opened: number;
  closed?: number;
  status: string;
  events: { title: string; detail: string; at: number }[];
  attempts: number;
  version: number;
  auto: boolean;
  changes: string[];
  action?: string;
  before: Partial<Device>[];
  after?: Partial<Device>[];
};
export type Plan = {
  scope: string;
  name: string;
  steps: string[];
  critical: boolean;
};
export type Run = {
  id: string;
  at: number;
  plan: Plan;
  status: string;
  results: {
    device: string;
    steps: { name: string; state: string; detail: string }[];
  }[];
};
export type State = {
  reports?: Record<
    string,
    {
      at: number;
      candidate: string;
      decision: string;
      results: {
        device: string;
        baseline: number;
        after: number;
        passed: boolean;
        reason: string;
      }[];
    }
  >;
  revision: number;
  org: string;
  demo: boolean;
  paused: boolean;
  role: string;
  provider: boolean;
  devices: Record<string, Device>;
  cases: Incident[];
  approved: Record<
    string,
    { version: number; by: string; source: string; at: number }
  >;
  policy: { level: number; stop: boolean; minutes: number; rate: number };
  runs: Run[];
  schedules: { id: string; plan: Plan; minutes: number; next: number }[];
  audit: {
    id: number;
    at: number;
    actor: string;
    activity: string;
    ref: string;
  }[];
  scenarios: Record<string, string[]>;
  checks: Record<string, string>;
  catalog: Record<
    string,
    {
      title: string;
      component: string;
      evidence: string;
      action?: string;
      alternative?: string;
      verify: string;
      guidance: string;
      risk: string;
      version: number;
      limit: number;
      scope: string;
      permissions: string;
      prerequisites: string;
      rollback: string;
    }
  >;
};
export type Answer = {
  source: string;
  lines: string[][];
  message: string;
  case?: string;
};
export type Execute = (
  op: string,
  params?: Record<string, unknown>,
  message?: string,
) => Promise<{ case?: string; run?: string; code?: string } | undefined>;
export type Context = {
  s: State;
  devices: Device[];
  open: Incident[];
  verified: Incident[];
  act: Execute;
  modal: (name: string) => void;
  admin: boolean;
  operate: boolean;
  busy: boolean;
  range: number;
  setRange: (v: number) => void;
};
export const AppContext = createContext<Context>(null!);
export const useApp = () => useContext(AppContext);
export function go(path: string) {
  window.location.hash = path;
}
export const age = (at: number) => {
  const n = Math.max(0, Date.now() / 1000 - at);
  return n < 60
    ? "Just now"
    : n < 3600
      ? Math.floor(n / 60) + "m ago"
      : n < 86400
        ? Math.floor(n / 3600) + "h ago"
        : Math.floor(n / 86400) + "d ago";
};
export const stamp = (time: number) =>
  new Date(time * 1000).toLocaleString("en-CA", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
export function tone(state: string) {
  return [
    "Resolved",
    "Verified",
    "Healthy",
    "Passed",
    "Online",
    "Proceed",
  ].includes(state)
    ? "green"
    : ["Escalated", "Failed", "Critical", "Hold", "At risk"].includes(state)
      ? "red"
      : [
            "Unconfirmed",
            "Awaiting verification",
            "Approval",
            "Review",
            "Moderate",
            "High",
            "Degraded",
          ].includes(state)
        ? "amber"
        : ["Offline", "Skipped", "Revoked"].includes(state)
          ? "gray"
          : "violet";
}
export const icons: Record<string, LucideIcon> = {
  print: Printer,
  retry: Printer,
  app: AppWindow,
  dns: Network,
  storage: HardDrive,
  space: HardDrive,
  workflow: ScanBarcode,
  hardware: Cpu,
  load: AlarmClock,
  update: PackageOpen,
};
export const status = (d: Device) =>
  d.revoked
    ? "Revoked"
    : !d.online
      ? "Offline"
      : !d.history.length
        ? "Waiting"
        : d.faults.some((f) => ["storage", "hardware"].includes(f))
          ? "At risk"
          : d.faults.length
            ? "Review"
            : "Online";
export function Pill({
  value,
  children,
}: {
  value: string;
  children?: ReactNode;
}) {
  return (
    <span className={"pill " + tone(value)}>
      <i />
      {children ||
        (
          {
            Approval: "Needs approval",
            Verified: "Verified",
            Escalated: "Escalated",
          } as Record<string, string>
        )[value] ||
        value}
    </span>
  );
}
export function Glyph({
  kind,
  color = "violet",
}: {
  kind: string | LucideIcon;
  color?: string;
}) {
  const Icon = typeof kind === "string" ? icons[kind] || TriangleAlert : kind;
  return (
    <span className={"glyph " + color}>
      <Icon size={18} />
    </span>
  );
}
export function Heading({
  title,
  sub,
  children,
  back,
}: {
  title: string;
  sub?: string;
  children?: ReactNode;
  back?: string;
}) {
  return (
    <>
      <div className="heading">
        <div>
          {back && (
            <button className="link back" onClick={() => go(back)}>
              <ArrowLeft />
              {back.split("/")[0]}
            </button>
          )}
          <h1>{title}</h1>
          {sub && <p>{sub}</p>}
        </div>
        <div className="row wrap">{children}</div>
      </div>
    </>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <Radar />
      {children}
    </div>
  );
}
export function Filter({
  value,
  set,
  placeholder,
}: {
  value: string;
  set: (x: string) => void;
  placeholder: string;
}) {
  return (
    <label className="filter">
      <Search />
      <input
        type="search"
        value={value}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
export function Select({
  label,
  value,
  set,
  options,
}: {
  label: string;
  value: string;
  set: (x: string) => void;
  options: string[];
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => set(e.target.value)}
    >
      {options.map((i) => (
        <option key={i}>{i}</option>
      ))}
    </select>
  );
}
export function DeviceSelect({
  value,
  set,
}: {
  value: string;
  set: (x: string) => void;
}) {
  const { devices } = useApp();
  return (
    <select
      aria-label="Device"
      value={value}
      onChange={(e) => set(e.target.value)}
    >
      {devices.map((d) => (
        <option value={d.id} key={d.id}>
          {d.name} · {d.department}
        </option>
      ))}
    </select>
  );
}
export function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl>
      {rows.map(([key, v]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{v ?? "Unavailable"}</dd>
        </div>
      ))}
    </dl>
  );
}
export function CaseRow({
  item: c,
  compact = false,
  highlight,
}: {
  item: Incident;
  compact?: boolean;
  highlight?: (ids: string[]) => void;
}) {
  const { s } = useApp();
  const p = s.catalog[c.kind];
  const resolved = c.status === "Verified";
  return (
    <button
      onMouseEnter={() => highlight?.(c.targets)}
      onMouseLeave={() => highlight?.([])}
      onFocus={() => highlight?.(c.targets)}
      onBlur={() => highlight?.([])}
      className={"caseRow " + (compact ? "compact" : "")}
      onClick={() => go("Incidents/" + c.id)}
    >
      <Glyph
        kind={c.kind}
        color={
          resolved ? "green" : c.kind === "update" ? "violet" : tone(c.status)
        }
      />
      <span className="grow">
        <b>{p.title}</b>
        <small>
          {c.targets.length > 1
            ? c.targets.length + " devices"
            : s.devices[c.targets[0]].name}{" "}
          · {age(c.closed || c.opened)}
        </small>
        {compact && <Pill value={c.status} />}
      </span>
      {!compact && (
        <>
          <span className="secondary">PH-{c.number}</span>
          <span className="secondary">
            {resolved ? (c.auto ? "Automatic" : "Approved") : p.component}
          </span>
          <Pill value={c.status} />
        </>
      )}
      <ChevronRight className="arrow" />
    </button>
  );
}
export function Cases({
  items,
  compact = false,
}: {
  items: Incident[];
  compact?: boolean;
}) {
  return items.length ? (
    <div className="cases">
      {items.map((c) => (
        <CaseRow key={c.id} item={c} compact={compact} />
      ))}
    </div>
  ) : (
    <Empty>No incidents in this view</Empty>
  );
}
export function WindowSelect() {
  const { range, setRange } = useApp();
  return (
    <select
      className="date"
      aria-label="Reporting period"
      value={range}
      onChange={(e) => setRange(+e.target.value)}
    >
      {[24, 168, 720].map((x) => (
        <option value={x} key={x}>
          Last {x === 24 ? "24 hours" : x / 24 + " days"}
        </option>
      ))}
    </select>
  );
}
export function Spark({
  data,
  color = "var(--violet)",
  label,
}: {
  data: number[];
  color?: string;
  label: string;
}) {
  const max = Math.max(1, ...data);
  const pts = data.map((v, i) => [
    (i * 100) / Math.max(1, data.length - 1),
    28 - (24 * v) / max,
  ]);
  const line = pts
    .map(([x, y], i) => (i ? "L" + x + "," + y : "M" + x + "," + y))
    .join(" ");
  return (
    <svg
      key={line}
      viewBox="0 0 100 32"
      className="spark"
      role="img"
      aria-label={label}
      preserveAspectRatio="none"
    >
      <title>
        {label} · {data.join(", ")}
      </title>
      <path d={line + " L100 32H0Z"} fill={color} opacity=".08" />
      <path
        d={line}
        pathLength="1"
        className="ink"
        stroke={color}
        strokeWidth="1.6"
        fill="none"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
export function Toggle({
  items,
  value,
  set,
}: {
  items: string[];
  value: string;
  set: (s: string) => void;
}) {
  return (
    <div className="toggle">
      {items.map((i) => (
        <button
          key={i}
          className={i === value ? "active" : ""}
          onClick={() => set(i)}
        >
          {i}
        </button>
      ))}
    </div>
  );
}
export function Confirm({
  onClick,
  label,
  children,
  disabled = false,
}: {
  onClick: () => void;
  label: string;
  children: ReactNode;
  disabled?: boolean;
}) {
  const [ask, set] = useState(false);
  return ask ? (
    <span className="row">
      <button
        className="danger"
        disabled={disabled}
        onClick={() => {
          set(false);
          onClick();
        }}
      >
        {label}
      </button>
      <button onClick={() => set(false)}>Cancel</button>
    </span>
  ) : (
    <button disabled={disabled} onClick={() => set(true)}>
      {children}
    </button>
  );
}
