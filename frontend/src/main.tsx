import { useState, useEffect, useMemo, useRef, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  Monitor,
  Settings as Cog,
  Sparkles,
  Search,
  CircleAlert,
  Workflow,
  Layers,
  ArrowUpRight,
  PanelLeft,
  ChevronRight,
  FlaskConical,
  ChartNoAxesCombined,
  Bell,
  Building2,
  Pause,
  Play,
  RotateCcw,
  X,
  Menu,
  BookOpen,
  UserRound,
  Ban,
  type LucideIcon,
} from "lucide-react";
import {
  AppContext,
  useApp,
  go,
  Glyph,
  Filter,
  Confirm,
  Cases,
  type Execute,
  type State,
} from "./model";
import { request, signIn } from "./transport";
import { Overview, Topology } from "./overview";
import { Fleet, Profile, IncidentPage, Incidents } from "./fleet";
import {
  Technician,
  Settings,
  Deployments,
  Impact,
  Workflows,
} from "./operations";
import "./style.css";
import "./instrument.css";
const nav: [string, LucideIcon][] = [
  ["Overview", LayoutDashboard],
  ["Devices", Monitor],
  ["Incidents", CircleAlert],
  ["AI technician", Sparkles],
  ["Workflows", Workflow],
  ["Deployments", Layers],
  ["Knowledge base", BookOpen],
  ["Business impact", ChartNoAxesCombined],
  ["Settings", Cog],
  ["Employee view", UserRound],
];
function path() {
  try {
    return decodeURIComponent(location.hash.slice(1)) || "Overview";
  } catch {
    return "Overview";
  }
}
function Dialog({
  children,
  close,
  title,
  wide = false,
}: {
  children: ReactNode;
  close: () => void;
  title: string;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={wide ? "wide" : ""}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      onCancel={close}
    >
      <div className="dialogBody">
        <header>
          <h2>{title}</h2>
          <button className="icon bare" aria-label="Close" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
function Overlay({
  name,
  messageInLab,
}: {
  name: string;
  messageInLab: string;
}) {
  const { s, open, devices, modal, act, busy } = useApp();
  const [cursor, point] = useState(0),
    [query, set] = useState(""),
    [code, display] = useState("");
  const close = () => modal("");
  const items = [
    ...nav.map(([label, icon]) => ({ label, icon, location: label })),
    ...devices.map((d) => ({
      label: d.name + " · " + d.department,
      icon: Monitor,
      location: "Devices/" + d.id,
    })),
    ...s.cases.map((c) => ({
      label: "PH-" + c.number + " · " + s.catalog[c.kind].title,
      icon: CircleAlert,
      location: "Incidents/" + c.id,
    })),
  ];
  const found = items
    .filter((i) => i.label.toLowerCase().includes(query.toLowerCase()))
    .slice(0, 24);
  const linked = name.startsWith("locate/")
    ? s.cases.find((c) => c.id === name.slice(7))
    : undefined;
  if (name === "map" || name.startsWith("locate/"))
    return (
      <Dialog
        title={
          linked
            ? "PH-" + linked.number + " · Current device health"
            : "Infrastructure by location"
        }
        wide
        close={close}
      >
        <Topology large trace={linked?.targets} />
        {linked && (
          <div className="mapped">
            {linked.targets.map((id) => (
              <button key={id} onClick={() => go("Devices/" + id)}>
                {s.devices[id].name}
                <ChevronRight />
              </button>
            ))}
          </div>
        )}
      </Dialog>
    );
  if (name === "search")
    return (
      <Dialog title="Search workspace" close={close}>
        <div
          className="inside"
          onKeyDown={(e) => {
            if (!(e.target instanceof HTMLInputElement) || !found.length)
              return;
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              const row =
                (cursor + (e.key === "ArrowUp" ? -1 : 1) + found.length) %
                found.length;
              point(row);
              document
                .getElementById("match-" + row)
                ?.scrollIntoView({ block: "nearest" });
            }
            if (e.key === "Enter" && found[cursor]) {
              close();
              go(found[cursor].location);
            }
          }}
        >
          <Filter
            value={query}
            set={(v) => {
              set(v);
              point(0);
            }}
            placeholder="Search devices, incidents or pages"
          />
          {found.map(({ label, icon: Icon, location }, i) => (
            <button
              className={"target match " + (cursor === i ? "selected" : "")}
              id={"match-" + i}
              key={location}
              onClick={() => {
                close();
                go(location);
              }}
            >
              <Icon />
              {label}
              <ChevronRight />
            </button>
          ))}
          {!found.length && <p>No matches</p>}
        </div>
      </Dialog>
    );
  if (name === "alerts")
    return (
      <Dialog title="Open incidents" close={close}>
        <Cases items={open} compact />
      </Dialog>
    );
  if (name === "enroll")
    return (
      <Dialog title="Enroll a Windows observer" close={close}>
        <div className="inside">
          <p>
            Run the observer on an authorized test computer. Paste the code into
            its private prompt within 10 minutes.
          </p>
          <code>
            pulsehunter-observer --server {location.origin} --name TEST-PC
          </code>
          {code ? (
            <pre>{code}</pre>
          ) : (
            <button
              className="primary"
              disabled={busy}
              onClick={async () => {
                const res = await act("invite");
                display(res?.code || "");
              }}
            >
              Generate single-use code
            </button>
          )}
        </div>
      </Dialog>
    );
  return (
    <Dialog title="Simulation lab" close={close}>
      <div className="inside">
        {messageInLab && (
          <p className="banner" role="alert">
            {messageInLab}
          </p>
        )}
        <p>
          Inject a fault and follow the evidence. Only simulated devices are
          connected.
        </p>
        <div className="labState">
          <span>{devices.length} devices</span>
          <span>{open.length} open</span>
          <span>
            {s.policy.stop
              ? "Stop active"
              : s.paused
                ? "Paused"
                : s.policy.level >= 3
                  ? "Automation enabled"
                  : "Manual control"}
          </span>
        </div>
        <div className="labGrid">
          {Object.entries(s.scenarios).map(([key, [label, desc]]) => (
            <button
              className="target scenario"
              key={key}
              disabled={busy || s.paused}
              onClick={async () => {
                const r = await act("scenario", { option: key });
                if (r?.case) {
                  close();
                  go("Incidents/" + r.case);
                }
              }}
            >
              <Glyph kind={key} />
              <span>
                <b>{label}</b>
                <small>{desc}</small>
              </span>
              <Play />
            </button>
          ))}
        </div>
        <div className="spread labButtons">
          <button
            disabled={busy}
            onClick={() => act("pause", { option: s.paused ? "off" : "on" })}
          >
            {s.paused ? <Play /> : <Pause />}
            {s.paused ? "Resume" : "Pause"}
          </button>
          <Confirm
            disabled={busy}
            label="Reset all demo data"
            onClick={async () => {
              if (await act("reset", { option: "confirm" }, "Demo restored")) {
                close();
                go("Overview");
              }
            }}
          >
            <RotateCcw />
            Reset demo
          </Confirm>
        </div>
      </div>
    </Dialog>
  );
}

function App() {
  const [s, update] = useState<State>(),
    [route, navigate] = useState(path),
    [overlay, modal] = useState(""),
    [busy, lock] = useState(false),
    [message, tell] = useState(""),
    [error, fail] = useState(""),
    [login, auth] = useState(false),
    [token, type] = useState(""),
    [mobile, show] = useState(false),
    [small, shrink] = useState(localStorage.getItem("small") === "yes"),
    [range, setRange] = useState(24);
  const revision = useRef(-1),
    inFlight = useRef(new Set<string>()),
    session = useRef(0);
  async function refresh(force = false) {
    const version = session.current;
    try {
      const data = await request<State>(
        "state?revision=" + (force ? -1 : revision.current),
      );
      if (version !== session.current) return;
      if (data && data.revision >= revision.current) {
        revision.current = data.revision;
        update(data);
      }
      auth(false);
      fail("");
    } catch (e) {
      if (version !== session.current) return;
      if ((e as Error).message === "Sign in") {
        revision.current = -1;
        modal("");
        auth(true);
        update(undefined);
      } else fail("Connection lost. Retrying…");
    }
  }
  useEffect(() => {
    refresh();
    const timer = setInterval(() => {
      if (!document.hidden) refresh();
    }, 2000);
    const changed = () => {
      navigate(path());
      tell("");
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>(".body main")
          ?.focus({ preventScroll: true }),
      );
      modal("");
      show(false);
      window.scrollTo({ top: 0 });
    };
    const keys = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        modal("search");
      }
      if (e.key === "Escape") show(false);
    };
    window.addEventListener("hashchange", changed);
    window.addEventListener("keydown", keys);
    return () => {
      clearInterval(timer);
      window.removeEventListener("hashchange", changed);
      window.removeEventListener("keydown", keys);
    };
  }, []);
  useEffect(() => {
    if (message) {
      const t = setTimeout(() => tell(""), 4200);
      return () => clearTimeout(t);
    }
  }, [message]);
  useEffect(() => {
    if (overlay === "search")
      document.querySelector<HTMLInputElement>("dialog input")?.focus();
  }, [overlay]);
  const [page, ...parts] = route.split("/");
  const id = parts.join("/");
  useEffect(() => {
    document.title = page + " · PulseHunter";
  }, [page]);
  const act: Execute = async (op, params = {}, msg = "") => {
    const version = session.current;
    const signature = JSON.stringify([op, params]);
    if (inFlight.current.has(signature)) return;
    lock(true);
    inFlight.current.add(signature);
    try {
      const r = await request<{ case?: string; run?: string; code?: string }>(
        "action",
        { op, key: crypto.randomUUID(), ...params },
      );
      if (version !== session.current) return;
      await refresh(true);
      if (version !== session.current) return;
      if (msg) tell(msg);
      return r;
    } catch (e) {
      if (version === session.current) tell((e as Error).message);
    } finally {
      inFlight.current.delete(signature);
      lock(inFlight.current.size > 0);
    }
  };
  const devices = useMemo(() => Object.values(s?.devices ?? {}), [s]);
  if (login)
    return (
      <main className="center">
        <form
          className="panel pad"
          onSubmit={async (e) => {
            e.preventDefault();
            session.current++;
            signIn(token);
            type("");
            await refresh(true);
            if (revision.current < 0) tell("Check your role key");
          }}
        >
          <img src="/console/mark.svg" width="36" />
          <h1>PulseHunter</h1>
          <p>Sign in to the observer console</p>
          <label>
            Role key
            <input
              type="password"
              autoComplete="off"
              value={token}
              onChange={(e) => type(e.target.value)}
            />
          </label>
          <button className="primary">Sign in</button>
          <p role="alert">{message || error}</p>
        </form>
      </main>
    );
  if (!s)
    return (
      <main className="center">
        <div className="skeleton" role="status">
          <img width="46" alt="" src="/console/mark.svg" />
          {error || "Connecting to PulseHunter…"}
        </div>
      </main>
    );
  const open = s.cases.filter((c) => !c.closed),
    verified = s.cases
      .filter(
        (c) =>
          c.status === "Verified" &&
          c.closed &&
          c.closed >= Date.now() / 1000 - 3600 * range,
      )
      .sort((a, b) => b.closed! - a.closed!);
  const incident = s.cases.find((c) => c.id === id);
  const admin = s.role === "Administrator",
    operate = s.role !== "Viewer";
  function logout() {
    session.current++;
    signIn("");
    modal("");
    tell("");
    revision.current = -1;
    update(undefined);
    auth(true);
    go("Overview");
  }
  function navLink([name, Icon]: [string, LucideIcon]) {
    return (
      <a
        key={name}
        className={page === name ? "nav active" : "nav"}
        aria-current={page === name ? "page" : undefined}
        href={"#" + name}
        title={name}
        onClick={() => show(false)}
      >
        <Icon />
        <span>{name}</span>
        {name === "Incidents" && open.length > 0 && <em>{open.length}</em>}
      </a>
    );
  }
  const employee = page === "Employee view";
  return (
    <AppContext.Provider
      value={{
        s,
        open,
        devices,
        verified,
        act,
        modal,
        admin,
        operate,
        busy,
        range,
        setRange,
      }}
    >
      <div
        className={
          "shell " +
          (small ? "small " : "") +
          (mobile ? "mobile " : "") +
          (employee ? "solo" : "")
        }
      >
        {!employee && (
          <>
            <aside>
              <a
                href="#Overview"
                className="brand"
                aria-label="PulseHunter home"
              >
                <img src="/console/mark.svg" />
                <span>PulseHunter</span>
              </a>
              <nav>
                {nav.slice(0, 4).map(navLink)}
                <h4>Operations</h4>
                {nav.slice(4, 6).map(navLink)}
                <h4>Insights</h4>
                {nav.slice(6, 8).map(navLink)}
              </nav>
              <div className="lower">
                {s.demo && (
                  <button
                    className="lab"
                    title="Simulation lab"
                    onClick={() => {
                      show(false);
                      modal("demo");
                    }}
                  >
                    <FlaskConical />
                    <span>Simulation lab</span>
                    <ArrowUpRight />
                  </button>
                )}
                {nav.slice(8).reverse().map(navLink)}
              </div>
            </aside>
            {mobile && (
              <button
                className="scrim"
                aria-label="Dismiss menu"
                onClick={() => show(false)}
              />
            )}
          </>
        )}
        <div className="body">
          <div className="topbar">
            {employee ? (
              <>
                <img width="28" src="/console/mark.svg" />
                <b>PulseHunter</b>
                <button className="right" onClick={() => go("Overview")}>
                  Exit employee view
                </button>
              </>
            ) : (
              <>
                <button
                  className="icon bare desktop"
                  aria-label="Toggle sidebar"
                  onClick={() => {
                    shrink(!small);
                    localStorage.setItem("small", small ? "no" : "yes");
                  }}
                >
                  <PanelLeft />
                </button>
                <button
                  className="icon bare hamburger"
                  title="Menu"
                  onClick={() => show(true)}
                >
                  <Menu />
                </button>
                <span className="divider" />
                <Building2 className="orgIcon" />
                <b className="orgName">{s.org}</b>
                {s.demo && <span className="demoTag">Demo</span>}
                <div className="right row">
                  <button
                    className="search"
                    onClick={() => modal("search")}
                    aria-label="Search"
                  >
                    <Search />
                    <span>Search</span>
                    <kbd>Ctrl K</kbd>
                  </button>
                  <button
                    className="icon bare bell"
                    aria-label="Notifications"
                    onClick={() => modal("alerts")}
                  >
                    <Bell />
                    {!!open.length && <i />}
                  </button>
                  {operate && (
                    <button
                      className={
                        "stopIcon icon bare " + (s.policy.stop ? "red" : "")
                      }
                      title={
                        s.policy.stop
                          ? "Emergency stop active"
                          : "Emergency stop"
                      }
                      onClick={() =>
                        s.policy.stop
                          ? go("Settings")
                          : act(
                              "stop",
                              { option: "on" },
                              "Emergency stop active",
                            )
                      }
                    >
                      <Ban />
                    </button>
                  )}
                  <span className="divider" />
                  <button
                    title={s.role + " · Settings"}
                    className="avatar"
                    onClick={() => go("Settings")}
                  >
                    {s.demo ? "AD" : s.role.slice(0, 2).toUpperCase()}
                  </button>
                </div>
              </>
            )}
          </div>
          <main key={route} tabIndex={-1}>
            {(s.paused || s.policy.stop || error) && (
              <div className="banner" role="alert">
                {error ||
                  (s.policy.stop
                    ? "Emergency stop active · queued approvals cancelled"
                    : "Simulation paused")}
                {!employee && (
                  <button
                    onClick={() =>
                      s.policy.stop ? go("Settings") : modal("demo")
                    }
                  >
                    Controls
                  </button>
                )}
              </div>
            )}
            {page === "Devices" ? (
              s.devices[id] ? (
                <Profile key={id} d={s.devices[id]} />
              ) : (
                <Fleet scope={id} key={id} />
              )
            ) : page === "Incidents" ? (
              incident ? (
                <IncidentPage key={id} c={incident} />
              ) : (
                <Incidents scope={id} key={id} />
              )
            ) : page === "Knowledge base" ? (
              <Incidents scope="" knowledge />
            ) : page === "AI technician" || employee ? (
              <Technician key={route} target={id} employee={employee} />
            ) : page === "Deployments" ? (
              <Deployments />
            ) : page === "Business impact" ? (
              <Impact />
            ) : page === "Settings" ? (
              <Settings logout={logout} />
            ) : page === "Workflows" ? (
              <Workflows initial={id} />
            ) : (
              <Overview />
            )}
          </main>
        </div>
      </div>
      {overlay && (
        <Overlay key={overlay} name={overlay} messageInLab={message} />
      )}
      {message && !overlay && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </AppContext.Provider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
