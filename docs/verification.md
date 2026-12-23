# Release evidence and feature inventory

Local measurements from 22 December 2026 cover the console at `09c5771`. The first recovery build is preserved at `724eb7d` and the original lab at `59c78ef`. For current Linux, service and browser results, see [GitHub Actions](https://github.com/MdFahimBashar/PulseHunter/actions).

## Inventory

| Area | Working in this branch | Boundary |
|---|---|---|
| Overview | Live revision checks, keyboard search, fleet map, site drilldown, time windows, attention queue and verified history | Logical grouping. Demo samples are simulated. |
| Devices | Status, location, department, pilot membership, inventory, history, configuration comparison, healthy reference, filters and sorting | Observer readings depend on platform support. Peripheral details and driver tests are virtual. |
| Incidents | Detection, event trail, affected targets, captured environment, versioned proposals, approval, stop, rollback, retry alternative, escalation, verification and before/after view | Observed symptoms require human confirmation to close. No external ticket integration. |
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

## Hosted verification

[GitHub Actions on the integrated console](https://github.com/MdFahimBashar/PulseHunter/actions/runs/51275458004) passed 120 Python tests on Linux with PostgreSQL and Redis, including the service test unavailable locally. The Docker job also passed its end-to-end agent and CI gate checks. The separate [browser workflow](https://github.com/MdFahimBashar/PulseHunter/actions/workflows/console.yml) builds the frontend and runs the Playwright journeys in Chromium.

## Local verification

| Check | Observed locally |
|---|---|
| Unmodified baseline | 69 passed, 7 service cases skipped |
| Final Python suite with warnings as errors | 113 passed, 7 service cases skipped. The second draft added 17 Python cases. |
| Separate disposable PostgreSQL 18 run | All 6 concurrency tests passed. Alembic upgrade, schema check and suite seed passed. The temporary server was stopped. |
| Unique Python tests exercised | 119 of 120. The remaining case requires both Redis and PostgreSQL. |
| Ruff | Lint and format check passed |
| mypy | Windows and Linux platform checks passed for src |
| Browser | 16 Playwright journeys passed in headless Microsoft Edge in 48.3 seconds. |
| Frontend | TypeScript strict checking and production build passed. Inter Latin font and UI assets are local. |
| Packaging | Python wheel built and installed in an isolated target. Its HTML, logo, CSS, JavaScript and 96-device state endpoint responded. |
| Compose | Both configuration files parsed. Docker Desktop was stopped. Container startup and live Celery/Redis tests were not run. |

The separate PostgreSQL run covers synchronized parallel claims, completions and retries, duplicate deliveries, competing reservations and parent writer serialization. The lab still uses the standard claim path. Only the console opts into the pre-claim guard. A first run reached six passing cases but failed when Windows denied the pytest cache write. Repeating with the cache plugin disabled completed cleanly. The original archived benchmark hashes and summaries remain covered. No new distributed throughput claim was derived from them.

The operations tests exercise role denial, origin restrictions, invitation reuse, revocation, stale readings, workspace identity mismatch, concurrency, retry limits, rollback on corrupt output, timeouts, policy changes, automatic review eligibility, failed first-device gates, interrupted ownership, dependent steps, scheduler recurrence, risk holds, provider fallback, streamed evidence and both deployment recommendations. They do not launch the Windows observer or contact an external provider.

The browser suite uses two disposable loopback servers with ephemeral databases. It covers sign-in, simulated observer reports, enrollment, assignment, revocation, map and list navigation, search, approvals and persistence, failure recovery, pause/reset, a disconnected target, hardware escalation, correlated DNS, employee mode, scheduled readiness, pilot evaluation, procedure review, manual escalation, cost settings, automatic approval and emergency stop. Page-width assertions covered 390, 768, 1060, 1366 and 1920 pixels. This is not an exhaustive accessibility, multi-browser, device-speed or load certification.

## Second draft regressions

| Defect | Reproduced on the first draft | Evidence after correction |
|---|---|---|
| Stale readiness | A job submitted between tick and dispatch incorrectly passed after a failure. A later disconnect was also missed. | Per-claim revision checks see both changes. |
| Stop or pause during dispatch | All 12 checks ran despite suspension during the first. | One finishes, 11 wait. The tests check reservations, safe resume, concurrent dispatch and retry accounting. |
| Observer reconciliation | A running spooler was diagnosed as stopped. Five initial observer cases failed. | Six observer cases now cover missing evidence, clearance, recurrence, human review, upgrade and sustained pressure. Browser tests keep confirmed resolutions out of verified totals and knowledge. |
| Historical run | Two browser tests reproduced the unrelated recent report. The old API had no durable lookup. | A backend test submits 50 newer reports, restarts and retrieves the exact one. Browser tests separately simulate eviction, missing and mismatched IDs and retry. |

See [readiness tests](../tests/test_readiness_consistency.py), [observer tests](../tests/test_observer_reconciliation.py), [report navigation tests](../frontend/tests/evidence.spec.ts) and [atlas tests](../frontend/tests/atlas.spec.ts).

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
| Full snapshot | 45.54 ms | 75.51 ms | 296,231 bytes |
| Unchanged revision | 1.48 ms | 1.80 ms | 0 bytes |

One 12-device pilot run took 175.44 ms from submission through one directly invoked worker tick. Three devices were blocked by the seeded print, storage and compatibility incidents. This excludes scheduler wait, network latency, rendering and real hardware work. Single-machine values are illustrative. This is not an SLA or a distributed capacity result.

## Motion observations

On this Windows host, three 1.25-second headless Edge requestAnimationFrame samples at 1366 × 768 during an incident highlight averaged 125.5, 143.9 and 143.9 callbacks per second. The first recorded one 90.3 ms gap. Browser callbacks do not measure presented frames on a physical display. Sustained 60 FPS on ordinary consumer systems remains unverified. Tests check reduced motion and the end of active animations. The walkthrough recording was reviewed at sampled frames through the lens change, Locate, rollback, second approval, verification and impact view.

## Screenshots

These are Edge captures of the application running against isolated fixtures. The screenshots include simulated data.

[Six-device incident](images/console/cohort.png) · [Desktop overview](images/console/overview.png) · [Laptop overview](images/console/overview-laptop.png) · [Mobile](images/console/mobile.png) · [Device](images/console/device.png) · [Investigation](images/console/investigation.png) · [Alternative](images/console/alternative.png) · [Verified](images/console/verified.png) · [Hardware](images/console/hardware.png) · [Technician](images/console/technician.png) · [Workflow](images/console/workflow.png) · [Deployment](images/console/deployment.png) · [Impact](images/console/impact.png) · [Scenario picker](images/console/scenarios.png)
