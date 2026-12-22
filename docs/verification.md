# Release evidence and feature inventory

Local development branch, 22 December 2026. The original main revision is `59c78ef`. No remote workflow or hosting service was invoked.

## Inventory

| Area | Working in this branch | Boundary |
|---|---|---|
| Overview | Live revision checks, keyboard search, fleet map, site drilldown, time windows, attention queue and verified history | Logical grouping. Demo samples are simulated. |
| Devices | Status, location, department, pilot membership, inventory, history, configuration comparison, healthy reference, filters and sorting | Observer readings depend on platform support. Peripheral details and driver tests are virtual. |
| Incidents | Detection, event trail, affected targets, captured environment, versioned proposals, approval, stop, rollback, retry alternative, escalation, verification and before/after view | Physical incidents stay escalated. No external ticket integration. |
| Technician | Local language rules, streamed checks, device context, prior results, fleet correlation, employee layout, explicit optional provider classification | External model integration is experimental. The user interface changes in employee view do not establish a new permission boundary. |
| Hardware | Storage hold, battery degradation signal, recurring hardware-event flag, memory-test fixture, inconclusive readings, human guidance | No physical damage inference or confirmed-fault certification. Raw SMART, thermal telemetry, manufacturer tools and real memory-test ingestion remain future work. |
| Windows | Foreground outbound observer, one-time invitation, bearer identity, revocation, optional inventory and hardware queries | Experimental. Integration tested with payloads. No persistent agent or physical repair. Previous host suite remains in the separate trusted lab. |
| Readiness | Ordered prerequisites, business criticality labels in reports, scopes, schedules, failure and skip detail, persistent jobs and ownership | Criticality labels business impact without changing dispatch order. Console uses a local snapshot adapter, legacy lab uses Celery. |
| Updates | Baseline, test groups, launch comparisons and per-device results with an explicit proceed/hold rule | Two simulated label-driver builds. No installer, firmware, driver distribution, actual rollout or OS rollback. |
| Learning | Search verified incidents by evidence or outcome, inspect environment, review successful low-risk primary procedure versions for reuse | No model-generated executable procedures. Review records are local and role-based. |
| Intelligence | Rolling CPU median and median absolute deviation, consecutive pressure samples, repeated hardware indicators, configuration differences and common resolver fault | Descriptive signals only. No prediction model, crash-rate history or predictive accuracy claims. |
| Business impact | Incident counts, verified share, elapsed recovery time, approval and escalation counts, department totals, configurable time and cost estimates | No measured downtime, avoided losses or independently established savings. |
| Security | Local workspace isolation, roles, credential digests, trusted hosts, origin checks, action allowlist, procedure versions, audit, emergency stop | Requires a private test environment. See [security](../SECURITY.md). |
| Distributed validation | Original APIs, simulators, agent protocol, CI gate, scheduling, leases, retries, PostgreSQL regression and fault evidence | Original unauthenticated service remains isolated on port 8000. |

The CPU flag requires at least eight prior observations. It compares the newest percentage with the previous median plus the greater of ten percentage points or three scaled median absolute deviations. This is an investigation hint. Separate sustained-load detection requires three readings of at least 90% CPU or memory use. Storage headroom flags below 10% free. These thresholds are policy choices, not calibrated hardware failure forecasts.

## Automated verification

| Check | Observed locally |
|---|---|
| Unmodified baseline | 69 passed, 7 service cases skipped |
| Final Python suite with warnings as errors | 96 passed, 7 service cases skipped, including the 69 original offline cases and 27 new cases |
| Separate disposable PostgreSQL 18 run | All 6 concurrency tests passed. Alembic upgrade, schema check and suite seed passed. The temporary server was stopped. |
| Unique Python tests exercised | 102 of 103. The remaining case requires both Redis and PostgreSQL. |
| Ruff | Lint and format check passed |
| mypy | Windows and Linux platform checks passed for src |
| Browser | 9 Playwright journeys passed in headless Microsoft Edge. The final run took 32.5 seconds. |
| Frontend | TypeScript strict checking and production build passed. Inter Latin font and UI assets are local. |
| Packaging | Python wheel built and installed in an isolated target. Its HTML, logo, CSS, JavaScript and 96-device state endpoint responded. |
| Compose | Both configuration files parsed. Docker Desktop was stopped. Container startup and live Celery/Redis tests were not run. |

The separate PostgreSQL run covers synchronized parallel claims, completions and retries, duplicate deliveries, competing reservations and parent writer serialization. It uses the unchanged original database code. A first run reached six passing cases but failed when Windows denied the pytest cache write. Repeating with the cache plugin disabled completed cleanly. The original archived benchmark hashes and summaries remain covered. No new distributed throughput claim was derived from them.

The operations tests exercise role denial, origin restrictions, invitation reuse, revocation, stale readings, workspace identity mismatch, concurrency, retry limits, rollback on corrupt output, timeouts, policy changes, automatic review eligibility, failed first-device gates, interrupted ownership, dependent steps, scheduler recurrence, risk holds, provider fallback, streamed evidence and both deployment recommendations. They do not launch the Windows observer or contact an external provider.

The browser suite uses two disposable loopback servers with ephemeral databases. It covers sign-in, simulated observer reports, enrollment, assignment, revocation, map and list navigation, search, approvals and persistence, failure recovery, pause/reset, a disconnected target, hardware escalation, correlated DNS, employee mode, scheduled readiness, pilot evaluation, procedure review, manual escalation, cost settings, automatic approval and emergency stop. Page-width assertions covered 390, 768, 1060, 1366 and 1920 pixels. This is not an exhaustive accessibility, multi-browser, device-speed or load certification.

## Reproduction

From a Python 3.14 development environment at repository root, run

```sh
python -m pip install -e ".[dev]"
python -m ruff check .
python -m ruff format --check .
python -m mypy src
python -m pytest -W error
python -m benchmarks.console
```

For the existing distributed service tests, follow [the isolated database setup](development.md). Run the frontend in a Node 22.12+ environment. The local Windows run used Node 25.2.1. Browser dependencies are development-only.

```sh
cd frontend
npm ci
npm run build
npx playwright install chromium
npm test
```

To use installed Microsoft Edge instead of Playwright Chromium, set `$env:PH_BROWSER = "msedge"` in PowerShell before testing. Set `PH_SHOTS` to an absolute directory to capture the browser evidence. Set `PH_PYTHON` to override the Python executable. The default Windows test interpreter is the checkout's virtual environment. The test fixture uses random ports and never reuses a running dashboard.

## Local measurements

On this Windows development machine, `python -m benchmarks.console` used a fresh 96-device SQLite workspace and in-process HTTPX ASGI transport. Each endpoint had one warm-up followed by 30 sequential reads.

| Operation | Median | Maximum | Payload |
|---|---:|---:|---:|
| Full snapshot | 43.92 ms | 75.58 ms | 296,231 bytes |
| Unchanged revision | 1.57 ms | 1.98 ms | 0 bytes |

One 12-device pilot run took 171.34 ms from submission through one directly invoked worker tick. Three devices were blocked by the seeded print, storage and compatibility incidents. This excludes scheduler wait, network latency, rendering and real hardware work. Single-machine values are illustrative. This is not an SLA or a distributed capacity result.

## Screenshots

These are Edge captures of the application running against isolated fixtures. The screenshots include simulated data.

[Desktop overview](images/console/overview.png) · [Laptop overview](images/console/overview-laptop.png) · [Mobile](images/console/mobile.png) · [Device](images/console/device.png) · [Investigation](images/console/investigation.png) · [Alternative](images/console/alternative.png) · [Verified](images/console/verified.png) · [Hardware](images/console/hardware.png) · [Technician](images/console/technician.png) · [Workflow](images/console/workflow.png) · [Deployment](images/console/deployment.png) · [Impact](images/console/impact.png) · [Scenario picker](images/console/scenarios.png)
