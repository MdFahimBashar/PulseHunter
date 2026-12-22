import { useState } from "react";
import {
  Monitor,
  CircleAlert,
  ShieldCheck,
  Clock3,
  Play,
  ArrowUpRight,
  ArrowRight,
  Expand,
  Shrink,
  List,
  type LucideIcon,
} from "lucide-react";
import {
  go,
  useApp,
  Cases,
  WindowSelect,
  Empty,
  Spark,
  status,
  tone,
  type Device,
} from "./model";

function Metric({
  icon: Icon,
  title,
  value,
  suffix,
  color,
  children,
  onClick,
}: {
  icon: LucideIcon;
  title: string;
  value: number | string;
  suffix?: string;
  color: string;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button className={"metric " + color} onClick={onClick}>
      <span className="label">
        <Icon size={17} />
        {title}
      </span>
      <span className="reading">
        {value}
        {suffix && <small>{suffix}</small>}
      </span>
      {children}
    </button>
  );
}
function Metrics() {
  const { devices, open, verified, s, range } = useApp();
  const count = devices.filter((d) => d.online).length;
  const times = Array.from(
    { length: 16 },
    (_, i) => Date.now() / 1000 - ((15 - i) * range * 3600) / 16,
  );
  const interval = (range * 3600) / 16;
  const trend = times.map(
    (t) =>
      s.cases.filter((c) => c.opened <= t && c.opened > t - interval).length,
  );
  const done = times.map(
    (t) =>
      verified.filter((c) => c.closed! <= t && c.closed! > t - interval).length,
  );
  return (
    <div className="metrics">
      <Metric
        icon={Monitor}
        value={count}
        suffix={"/ " + devices.length}
        color="violet"
        title="Devices online"
        onClick={() => go("Devices")}
      >
        <span
          className="bars"
          title={count + " of " + devices.length + " online"}
        >
          {Array.from({ length: 24 }, (_, i) => (
            <i
              key={i}
              style={{
                opacity:
                  devices.length &&
                  i < Math.floor((24 * count) / devices.length)
                    ? 1
                    : 0.18,
              }}
            />
          ))}
        </span>
      </Metric>
      <Metric
        icon={CircleAlert}
        value={open.length}
        color="amber"
        title="Open incidents"
        onClick={() => go("Incidents/Open")}
      >
        <Spark
          data={trend}
          label="Incidents detected per interval"
          color="currentColor"
        />
      </Metric>
      <Metric
        icon={ShieldCheck}
        value={verified.length}
        color="green"
        title="Verified recoveries"
        onClick={() => go("Incidents/Verified")}
      >
        <Spark
          data={done}
          label="Verified recoveries per interval"
          color="currentColor"
        />
      </Metric>
      <Metric
        icon={Clock3}
        value={+((verified.length * s.policy.minutes) / 60).toFixed(1)}
        suffix="hours"
        color="blue"
        title="Est. time saved"
        onClick={() => go("Business impact")}
      >
        <span
          className="steps"
          title={
            "Estimated hours by interval · " +
            done.map((n) => ((n * s.policy.minutes) / 60).toFixed(1)).join(", ")
          }
        >
          {done.map((v, i) => (
            <i
              key={i}
              style={{
                height:
                  (s.policy.minutes ? (100 * v) / Math.max(...done, 1) : 0) +
                  "%",
              }}
            />
          ))}
        </span>
      </Metric>
    </div>
  );
}
const coords = [
  [139, 94],
  [620, 94],
  [161, 240],
  [597, 240],
];
function Cluster({
  x,
  y,
  devices,
  site,
  index,
  highlight,
}: {
  x: number;
  y: number;
  devices: Device[];
  site: string;
  index: number;
  highlight: (d?: Device) => void;
}) {
  const dots = devices.map((d, i) => {
    const angle = i * 2.399 + index * 4;
    const r = Math.sqrt((i + 1) / devices.length);
    return { d, x: Math.cos(angle) * 124 * r, y: Math.sin(angle) * 51 * r };
  });
  return (
    <g transform={"translate(" + x + " " + y + ")"}>
      <ellipse rx="150" ry="114" fill="url(#mist)" opacity=".65" />
      {dots.map((a, i) =>
        dots
          .slice(i + 1)
          .map((b) =>
            Math.hypot(a.x - b.x, (a.y - b.y) * 1.5) < 59 ? (
              <line
                key={a.d.id + b.d.id}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke="#9483ec"
                strokeWidth=".8"
                opacity=".33"
              />
            ) : null,
          ),
      )}
      {dots.map(({ x, y, d }) => {
        const state = status(d);
        const color =
          state === "Online" ? "#b5a3ff" : "var(--" + tone(state) + ")";
        return (
          <g
            key={d.id}
            transform={"translate(" + x + " " + y + ")"}
            className="point"
            onMouseEnter={() => highlight(d)}
            onMouseLeave={() => highlight()}
            onClick={() => go("Devices/" + d.id)}
          >
            <circle
              r={state === "Online" ? 10 : 16}
              fill={color}
              opacity=".1"
            />
            <circle r={state === "Online" ? 5 : 8} fill={color} opacity=".2" />
            <circle r={state === "Online" ? 2.9 : 4} fill={color} />
            <circle r="1.2" fill="#fff" opacity=".85" />
            <circle r="11" fill="transparent">
              <title>
                {d.name} · {state}
              </title>
            </circle>
          </g>
        );
      })}
      <g
        aria-label={site + " · " + devices.length + " devices"}
        className="location"
        transform={"translate(-76 " + (index < 2 ? -90 : 55) + ")"}
        onClick={() => go("Devices/" + encodeURIComponent(site))}
        role="link"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter") go("Devices/" + encodeURIComponent(site));
        }}
      >
        <rect width="152" height="34" rx="8" fill="#191925" stroke="#39364d" />
        <circle
          cx="14"
          cy="16"
          r="3.5"
          fill={
            devices.some((d) => status(d) === "At risk")
              ? "var(--red)"
              : devices.some((d) => d.faults.length)
                ? "var(--amber)"
                : "var(--green)"
          }
        />
        <text x="25" y="21" fontSize="15" fill="#f7f7fb" fontWeight="550">
          {site.length > 11 ? site.slice(0, 10) + "…" : site}
        </text>
        <text x="138" y="21" textAnchor="end" fontSize="14" fill="#aca8c4">
          {devices.length}
        </text>
      </g>
    </g>
  );
}
export function Topology({ large = false }: { large?: boolean }) {
  const { devices, modal } = useApp();
  const [hover, set] = useState<Device>();
  const all = [...new Set(devices.map((d) => d.location))];
  const [offset, rotate] = useState(0);
  const groups = all.slice(offset, offset + 4);
  return (
    <section className={"panel topology " + (large ? "large" : "")}>
      <header>
        <h2>Live infrastructure</h2>
        <div className="row">
          {all.length > 4 && (
            <button
              className="link"
              onClick={() => rotate(offset + 4 >= all.length ? 0 : offset + 4)}
            >
              Sites {offset + 1}–{Math.min(offset + 4, all.length)} of{" "}
              {all.length}
            </button>
          )}
          <button
            className="icon bare"
            title="Open device list"
            onClick={() => {
              modal("");
              go("Devices");
            }}
          >
            <List />
          </button>
          <button
            className="icon bare"
            title={large ? "Exit expanded view" : "Expand infrastructure"}
            onClick={() => modal(large ? "" : "map")}
          >
            {large ? <Shrink /> : <Expand />}
          </button>
        </div>
      </header>
      {devices.length ? (
        <div className="universe">
          <svg
            className="map"
            viewBox="0 0 760 334"
            role="group"
            aria-label="Fleet grouped by location. Select a site to list its devices."
          >
            <defs>
              <radialGradient id="mist">
                <stop stopColor="#7750ed" stopOpacity=".32" />
                <stop offset="1" stopColor="#573eaf" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="line">
                <stop stopColor="#6d58df" stopOpacity=".18" />
                <stop offset=".5" stopColor="#9f86ff" />
                <stop offset="1" stopColor="#6d58df" stopOpacity=".38" />
              </linearGradient>
              <linearGradient id="core" x2=".8" y2="1">
                <stop stopColor="#ab90ff" />
                <stop offset="1" stopColor="#5330cc" />
              </linearGradient>
            </defs>
            {Array.from({ length: 17 }, (_, i) => (
              <path
                key={i}
                d={
                  "M-5 " +
                  (180 + i * 7) +
                  " Q147 " +
                  (9 + i * 9) +
                  " 377 " +
                  (160 + i * 3) +
                  " T770 " +
                  (60 + i * 8)
                }
                stroke="#7660d1"
                strokeWidth=".65"
                fill="none"
                opacity=".12"
              />
            ))}
            <circle cx="380" cy="167" r="149" fill="url(#mist)" />
            {groups.map((site, i) => {
              const [x, y] = coords[i];
              const path =
                "M380 167 C" +
                (380 + (x - 380) * 0.49) +
                " 167 " +
                (x + (380 - x) * 0.52) +
                " " +
                y +
                " " +
                x +
                " " +
                y;
              return (
                <g key={i}>
                  <path
                    d={path}
                    stroke="url(#line)"
                    fill="none"
                    strokeWidth="6"
                    opacity=".15"
                  />
                  <path
                    d={path}
                    stroke="url(#line)"
                    fill="none"
                    strokeWidth="1.5"
                  />
                  <path
                    d={path}
                    pathLength="100"
                    className="pulse"
                    stroke="#ded5ff"
                    fill="none"
                    strokeWidth="2"
                    strokeLinecap="round"
                    style={{ animationDelay: -i * 1.4 + "s" }}
                  />
                  <Cluster
                    x={x}
                    y={y}
                    index={i}
                    site={site}
                    devices={devices.filter((d) => d.location === site)}
                    highlight={set}
                  />
                </g>
              );
            })}
            <g transform="translate(380 167)">
              {[39, 51, 68].map((r, i) => (
                <circle
                  key={r}
                  r={r}
                  fill="none"
                  stroke="#ad94ff"
                  opacity={0.52 - i * 0.17}
                  strokeWidth="1"
                  strokeDasharray={i === 1 ? "2 4" : "none"}
                />
              ))}
              <rect
                x="-26"
                y="-26"
                rx="15"
                width="52"
                height="52"
                fill="url(#core)"
                stroke="#c6b4ff"
                strokeWidth="1.4"
              />
              <path
                d="M-16 2h6l6-13 7 22 5-11h8"
                stroke="white"
                fill="none"
                strokeWidth="3.6"
                strokeLinejoin="round"
              />
            </g>
          </svg>
        </div>
      ) : (
        <Empty>Enroll an observer to see your fleet</Empty>
      )}
      <div className="sites">
        {groups.map((site) => (
          <button
            key={site}
            onClick={() => go("Devices/" + encodeURIComponent(site))}
          >
            {site} · {devices.filter((d) => d.location === site).length}
          </button>
        ))}
      </div>
      <footer>
        {hover ? (
          <span>
            {hover.name} · {hover.department} · {status(hover)}
          </span>
        ) : (
          <>
            <span>
              <i className="violet" />
              Online
            </span>
            <span>
              <i className="amber" />
              Review
            </span>
            <span>
              <i className="red" />
              At risk
            </span>
            <span>
              <i className="gray" />
              Offline
            </span>
          </>
        )}
      </footer>
    </section>
  );
}
export function Overview() {
  const { s, open, verified, modal, admin } = useApp();
  return (
    <>
      <div className="heading">
        <div className="row">
          <h1>Fleet overview</h1>
          {!s.paused && (
            <span className="live">
              <i />
              Live
            </span>
          )}
        </div>
        <div className="row wrap">
          <WindowSelect />
          {s.demo ? (
            <button className="primary" onClick={() => modal("demo")}>
              <Play fill="currentColor" size={14} />
              Run scenario
            </button>
          ) : (
            admin && (
              <button className="primary" onClick={() => modal("enroll")}>
                Enroll device
              </button>
            )
          )}
        </div>
      </div>
      <Metrics />
      <div className="overview">
        <Topology />
        <section className="panel attention">
          <header>
            <h2>
              Needs attention <span className="count">{open.length}</span>
            </h2>
            <button
              className="icon bare"
              title="All open incidents"
              onClick={() => go("Incidents/Open")}
            >
              <ArrowUpRight />
            </button>
          </header>
          <Cases items={open.slice(0, 3)} compact />
          {open.length > 3 && (
            <button className="link more" onClick={() => go("Incidents/Open")}>
              All {open.length} open incidents <ArrowRight />
            </button>
          )}
        </section>
      </div>
      <section className="panel recoveries">
        <header>
          <h2>Recent recoveries</h2>
          <button className="link" onClick={() => go("Incidents/Verified")}>
            View all <ArrowRight />
          </button>
        </header>
        <Cases items={verified.slice(0, 4)} />
      </section>
    </>
  );
}
