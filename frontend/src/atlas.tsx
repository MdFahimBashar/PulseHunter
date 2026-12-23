import { useId, useState, useMemo, useEffect, useRef } from "react";
import {
  Expand,
  Shrink,
  List,
  ArrowLeft,
  Scan,
  ArrowRight,
} from "lucide-react";
import { useApp, go, Empty, status, tone, type Device } from "./model";

const iris = "#b69bff";
function color(d: Device) {
  const state = status(d);
  if (state === "Waiting") return "var(--gray)";
  return state === "Online" ? iris : "var(--" + tone(state) + ")";
}
function summarize(items: Device[]) {
  return (
    items.find((d) => status(d) === "At risk") ??
    items.find((d) => status(d) === "Review") ??
    items.find((d) => !d.online) ??
    items[0]
  );
}
function Lens({ id }: { id: string }) {
  return (
    <g aria-hidden="true" pointerEvents="none">
      <defs>
        <radialGradient id={id}>
          <stop stopColor="#f0dbff" />
          <stop offset=".17" stopColor="#a374ff" stopOpacity=".86" />
          <stop offset=".38" stopColor="#703afa" stopOpacity=".36" />
          <stop offset=".75" stopColor="#461eac" stopOpacity=".09" />
          <stop offset="1" stopColor="#361388" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id + "rim"} x1="0" y1="0" x2=".6" y2="1">
          <stop stopColor="#fff" />
          <stop offset=".26" stopColor="#dcc4ff" />
          <stop offset=".62" stopColor="#7640f5" />
          <stop offset="1" stopColor="#ddcaff" />
        </linearGradient>
      </defs>
      <circle r="155" fill={"url(#" + id + ")"} />
      {[58, 68, 89, 117, 150].map((r, i) => (
        <circle
          key={r}
          r={r}
          stroke="#ccaeff"
          strokeOpacity={0.34 - i * 0.065}
          fill="none"
          strokeDasharray={i === 1 ? "1 5" : i === 3 ? "2 6" : ""}
        />
      ))}
      <g stroke="#dbcaff" strokeWidth=".9" opacity=".55">
        {Array.from({ length: 64 }, (_, i) => (
          <path
            key={i}
            d={i % 8 ? "M0 -75v2" : "M0 -78v8"}
            transform={"rotate(" + i * 5.625 + ")"}
          />
        ))}
      </g>
      <g className="aperture">
        {Array.from({ length: 24 }, (_, i) => (
          <ellipse
            key={i}
            rx={32 + i * 0.43}
            ry={51 - i * 0.55}
            transform={"rotate(" + i * 7.5 + ")"}
            fill="none"
            stroke={"url(#" + id + "rim)"}
            strokeWidth=".96"
            opacity={0.36 + i * 0.012}
          />
        ))}
      </g>
      <circle r="31" fill="#251459" stroke="#ede4ff" strokeWidth="1.2" />
      <circle r="29" fill={"url(#" + id + ")"} opacity=".5" />
      <path
        d="M-20 2h8l8-17 8 29 6-12h10"
        stroke="white"
        strokeWidth="3.7"
        strokeLinejoin="round"
        strokeLinecap="round"
        fill="none"
      />
    </g>
  );
}
type Layer = "health" | "cpu" | "ram";
function paint(d: Device, layer: Layer) {
  if (layer === "health" || !d.online || !d.history.length) return color(d);
  return d[layer] >= 90
    ? "#ff817e"
    : d[layer] >= 70
      ? "#ffc26e"
      : d[layer] >= 40
        ? "#c294ff"
        : "#7ecaff";
}
const size = 24;
function PointCloud({
  items,
  layer,
  quadrant,
  trace,
  hover,
  select,
  count,
  site,
  zoom,
  changed,
}: {
  items: Device[];
  layer: Layer;
  quadrant: number;
  trace: string[];
  hover?: Device;
  select: (d?: Device) => void;
  count: number;
  site: string;
  zoom: () => void;
  changed: Map<string, string>;
}) {
  const side = quadrant % 2 ? 1 : -1,
    top = quadrant < 2 ? -1 : 1;
  const anchor = side * 246;
  const points = items.map((d, i) => {
    const radius = Math.sqrt((i + 0.65) / Math.max(items.length, 8)),
      a = i * 2.4 + quadrant * 0.92;
    const x = anchor + side * radius * 126 * Math.cos(a),
      y = top * (85 + radius * 49 * Math.sin(a) + 0.14 * (Math.abs(x) - 246));
    const path =
      "M0 0 C" +
      [
        side * 167,
        top * (-61 + 94 * (i / Math.max(items.length, 1))),
        side * 82,
        top * (109 + 40 * Math.cos(a)),
        x,
        y,
      ].join(" ");
    return {
      d,
      x,
      y,
      path,
      ink: paint(d, layer),
      state: status(d),
      lit: hover?.id === d.id || trace.includes(d.id),
      event: changed.get(d.id),
    };
  });
  const link = () => go("Devices/" + encodeURIComponent(site));
  const sample = summarize(items);
  const tracing = Boolean(hover || trace.length);
  const total = items.reduce((n, d) => n + (status(d) !== "Online" ? 1 : 0), 0);
  return (
    <g className="branch">
      {points.map(({ d, path, ink, lit, state, event }) => (
        <g key={d.id} pointerEvents="none" fill="none">
          {(lit || state !== "Online") && (
            <path
              d={path}
              stroke={ink}
              strokeWidth="9"
              opacity={lit ? 0.2 : 0.07}
            />
          )}
          <path
            d={path}
            className="fiber"
            stroke={ink}
            strokeWidth={lit ? 2.6 : state === "Online" ? 1.12 : 1.75}
            strokeDasharray={d.online ? "" : "4 4"}
            opacity={
              lit ? 1 : tracing ? 0.14 : state === "Online" ? 0.55 : 0.88
            }
          />
          {(lit || event) && (
            <path
              key={event}
              d={path}
              className={event === "#f0dbff" ? "trace samplePulse" : "trace"}
              stroke={event || "#fff"}
              strokeWidth="3"
              pathLength={100}
              strokeLinecap="round"
            />
          )}
        </g>
      ))}
      {points.map(({ d, x, y, state, ink, lit, event }) => (
        <g
          key={d.id}
          opacity={tracing && !lit ? 0.5 : 1}
          className="endpoint"
          transform={"translate(" + x + " " + y + ")"}
          onMouseEnter={() => select(d)}
          onMouseLeave={() => select(undefined)}
          onClick={() => go("Devices/" + d.id)}
        >
          <circle
            r={lit ? 21 : state === "Online" ? 11 : 18}
            fill={ink}
            opacity={lit ? 0.23 : 0.09}
          />
          <circle r={lit ? 14 : 7} fill={ink} opacity=".18" />
          {state !== "Online" && (
            <circle
              r="10"
              stroke={ink}
              fill="none"
              opacity=".7"
              strokeDasharray={d.online ? "" : "2 3"}
            />
          )}
          {event && (
            <circle
              key={event}
              className="wave"
              r="10"
              fill="none"
              stroke={event}
            />
          )}
          <circle
            r={lit ? 7 : state === "Online" ? 3.9 : 5.8}
            fill={ink}
            stroke={lit ? "white" : "none"}
            strokeWidth="2"
          />
          <circle r={lit ? 3 : 1.7} fill="white" opacity=".9" />
          <circle r="11" fill="transparent">
            <title>
              {d.name} · {state}
            </title>
          </circle>
        </g>
      ))}
      {sample && (
        <g
          transform={
            "translate(" + (anchor - 97) + " " + (top * 166 - 17) + ")"
          }
        >
          <g
            className="location"
            role="link"
            aria-label={site + " · " + count + " devices"}
            tabIndex={0}
            onClick={link}
            onKeyDown={(e) => {
              if (e.key === "Enter") link();
            }}
          >
            <rect
              width="154"
              height="34"
              rx="9"
              fill="#181623"
              stroke="#39334e"
            />
            <circle
              cx="16"
              cy="17"
              r="4"
              fill={total ? color(sample) : "var(--green)"}
            />
            <text x="28" y="22.6" fill="#f6f4ff" fontSize="16" fontWeight="550">
              {site.length > 10 ? site.slice(0, 9) + "…" : site}
            </text>
            <text
              x="143"
              textAnchor="end"
              y="22.6"
              fontSize="15"
              fill="#c1bbd6"
            >
              {count}
            </text>
          </g>
          <g
            className="zoomSite"
            role="button"
            aria-label={"Zoom into " + site}
            tabIndex={0}
            onClick={zoom}
            onKeyDown={(e) => {
              if (["Enter", " "].includes(e.key)) {
                e.preventDefault();
                zoom();
              }
            }}
          >
            <rect
              x="160"
              width="34"
              height="34"
              rx="9"
              fill="#1e1834"
              stroke="#473762"
            />
            <path d="M170 17h14m-7-7v14" stroke="#c9b8ff" strokeWidth="1.8" />
          </g>
        </g>
      )}
    </g>
  );
}
function useTransitions(devices: Device[]) {
  const previous = useRef<Map<string, string>>(new Map());
  const last = useRef(new Map<string, number>());
  const [changes, set] = useState(new Map<string, string>());
  const timer = useRef<number>(0);
  useEffect(() => {
    const next = new Map<string, string>(),
      diff = new Map<string, string>();
    for (const d of devices) {
      const state = status(d),
        old = previous.current.get(d.id);
      next.set(d.id, state);
      if (old && old !== state)
        diff.set(d.id, state === "Online" ? "var(--green)" : color(d));
      else if (old && d.online && d.last > (last.current.get(d.id) ?? 0))
        diff.set(d.id, "#f0dbff");
    }
    previous.current = next;
    last.current = new Map(devices.map((d) => [d.id, d.last]));
    if (diff.size) {
      clearTimeout(timer.current);
      set(diff);
      timer.current = window.setTimeout(() => set(new Map()), 1300);
    }
  }, [devices]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return changes;
}
export function Topology({
  large = false,
  trace = [],
}: {
  large?: boolean;
  trace?: string[];
}) {
  const { devices, modal, s } = useApp();
  const [hover, select] = useState<Device>(),
    [site, zoom] = useState(""),
    [offset, move] = useState(0),
    [start, setStart] = useState(0);
  const id = useId();
  const [layer, view] = useState<Layer>("health");
  const changed = useTransitions(devices);
  const groups = useMemo(() => {
    const g = new Map<string, Device[]>();
    for (const d of devices) {
      if (!g.has(d.location)) g.set(d.location, []);
      g.get(d.location)!.push(d);
    }
    return g;
  }, [devices]);
  const all = [...groups.keys()];
  if (large && trace.length) {
    const affected = new Set(trace.map((id) => s.devices[id]?.location));
    all.sort((a, b) => Number(affected.has(b)) - Number(affected.has(a)));
  }
  const focus = groups.get(site);
  const origin = offset >= all.length ? 0 : offset;
  const shown = all.slice(origin, origin + 4);
  const active = hover && s.devices[hover.id];
  const page = focus && start < focus.length ? start : 0;
  const quadrant = useRef(0);
  const inspect = (key: string) => {
    if (key) quadrant.current = shown.indexOf(key);
    select(undefined);
    setStart(0);
    zoom(key);
  };
  return (
    <section
      className={"panel topology " + (large ? "large" : "")}
      aria-label="Infrastructure by location"
    >
      <header>
        <div className="row">
          {focus && (
            <button
              autoFocus
              className="icon bare"
              aria-label="Back to fleet"
              onClick={() => inspect("")}
            >
              <ArrowLeft />
            </button>
          )}
          <h2>{focus ? site : "Live infrastructure"}</h2>
        </div>
        <div className="row">
          {!focus && all.length > 4 && (
            <button
              className="link"
              onClick={() => move(origin + 4 >= all.length ? 0 : origin + 4)}
            >
              Sites {origin + 1}–{origin + shown.length}/{all.length}
            </button>
          )}
          {!focus && devices.length > 0 && (
            <select
              className="layer"
              aria-label="Map layer"
              value={layer}
              onChange={(e) => view(e.target.value as Layer)}
            >
              <option value="health">Health</option>
              <option value="cpu">CPU</option>
              <option value="ram">Memory</option>
            </select>
          )}
          <button
            className="icon bare"
            title="Open device list"
            onClick={() => {
              modal("");
              go(focus ? "Devices/" + encodeURIComponent(site) : "Devices");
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
      {!devices.length ? (
        <Empty>Enroll an observer to see your fleet</Empty>
      ) : focus ? (
        <div
          className="focusView"
          key={site}
          style={{
            transformOrigin:
              (quadrant.current % 2 ? "80%" : "20%") +
              " " +
              (quadrant.current < 2 ? "18%" : "82%"),
          }}
        >
          <div className="spread">
            <span>
              {focus.filter((d) => d.online).length} online · {focus.length}{" "}
              devices
            </span>
            {focus.length > size && (
              <button
                onClick={() =>
                  setStart(page + size >= focus.length ? 0 : page + size)
                }
              >
                {page + 1}–{Math.min(focus.length, page + size)}
                <ArrowRight />
              </button>
            )}
          </div>
          <div className="deviceGrid">
            {focus.slice(page, page + size).map((d) => (
              <button
                key={d.id}
                onClick={() => go("Devices/" + d.id)}
                onMouseEnter={() => select(d)}
                onMouseLeave={() => select(undefined)}
                onFocus={() => select(d)}
                onBlur={() => select(undefined)}
              >
                <i style={{ color: color(d) }} />
                <span>
                  {d.name}
                  <small>{status(d)}</small>
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="universe">
            <svg
              className="map"
              viewBox="-420 -195 840 390"
              role="group"
              aria-label="Location membership. Select a site or zoom into its devices."
            >
              <g className="branches">
                {shown.map((key, i) => {
                  const group = groups.get(key)!;
                  const capped = group.length > 48;
                  const points = capped
                    ? [...group]
                        .sort((a, b) => {
                          const rank = (d: Device) =>
                            trace.includes(d.id)
                              ? 0
                              : status(d) === "At risk"
                                ? 1
                                : status(d) === "Review"
                                  ? 2
                                  : d.online
                                    ? 4
                                    : 3;
                          return rank(a) - rank(b);
                        })
                        .slice(0, 48)
                    : group;
                  return (
                    <PointCloud
                      layer={layer}
                      key={key}
                      quadrant={i}
                      site={key}
                      items={points}
                      trace={trace}
                      hover={active}
                      select={select}
                      count={group.length}
                      zoom={() => inspect(key)}
                      changed={changed}
                    />
                  );
                })}
              </g>
              <Lens id={id} />
            </svg>
          </div>
          <div className="sites">
            {shown.map((key) => (
              <button key={key} onClick={() => inspect(key)}>
                <Scan />
                {key} · {groups.get(key)?.length}
              </button>
            ))}
          </div>
          {shown.some((key) => groups.get(key)!.length > 48) && (
            <small className="cap">
              Up to 48 endpoints per site · Zoom for all devices
            </small>
          )}
        </>
      )}
      <footer>
        {active ? (
          <span>
            <i style={{ color: paint(active, layer) }} />
            {active.name} · {active.department} · {status(active)}
            {active.online &&
            layer !== "health" &&
            !focus &&
            active.history.length
              ? " · " + active[layer] + "%"
              : ""}
          </span>
        ) : layer !== "health" && !focus ? (
          <>
            <span className="blue">0–39%</span>
            <span className="violet">40–69%</span>
            <span className="amber">70–89%</span>
            <span className="red">90–100%</span>
            <span>Offline / no data</span>
          </>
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
