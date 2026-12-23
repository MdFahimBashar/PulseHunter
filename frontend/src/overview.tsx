import { useState } from "react";
import {
  Monitor,
  CircleAlert,
  ShieldCheck,
  Clock3,
  Play,
  ArrowUpRight,
  ArrowRight,
  type LucideIcon,
} from "lucide-react";
import { go, useApp, Cases, WindowSelect, Spark, CaseRow } from "./model";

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
        <span className="numberFlip" key={value}>
          {value}
        </span>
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
import { Topology } from "./atlas";
export { Topology };
export function Overview() {
  const [trace, highlight] = useState<string[]>([]);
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
        <Topology trace={trace} />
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
          {open.length ? (
            <div className="cases">
              {open.slice(0, 3).map((c) => (
                <CaseRow key={c.id} item={c} compact highlight={highlight} />
              ))}
            </div>
          ) : (
            <Cases items={[]} />
          )}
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
