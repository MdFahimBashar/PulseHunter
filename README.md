<img src="frontend/public/mark.svg" alt="PulseHunter" width="48" height="48">

# PulseHunter

**Autonomous IT recovery, with evidence for every decision.**

A warehouse computer can stay online while its scanner stops responding. PulseHunter tests the workflow, identifies the step that failed, checks the device against a healthy baseline and asks for permission to repair it. Recovery requires a fresh functional test. If verification fails, the platform restores the previous virtual state and asks for a new decision.

![PulseHunter fleet overview with a simulated organization, four sites and verified incidents](docs/images/console/overview.png)

**Local evaluation release.** Repairs run on simulated devices. The Windows observer is experimental and read-only. The original distributed validation platform, CI gate and published engineering evidence remain available.

[Visual studies and controls](docs/design.md) · [Demo walkthrough](docs/operations.md) · [Architecture](docs/operations-architecture.md) · [Feature inventory and test evidence](docs/verification.md) · [Security](SECURITY.md) · [Original validation lab](VALIDATION.md)

## Run the console

On Windows with Python 3.14, open [Start Demo.cmd](Start%20Demo.cmd) and visit [127.0.0.1:8765](http://127.0.0.1:8765/). The launcher prepares a local virtual environment if necessary. No AI key, Windows service, Redis or physical fleet is required.

With an activated Python 3.14 environment, run

```sh
python -m pip install -e .
python -m pulsehunter.operations.api --demo
```

Alternatively use `docker compose -f compose.console.yaml up --build --wait`. The original lab runs separately on [port 8000](http://127.0.0.1:8000/) with the original Compose file.

To run the second draft alongside another local instance, use a separate checkout and `python -m pulsehunter.operations.api --demo --port 8766`. Open [127.0.0.1:8766](http://127.0.0.1:8766/). Keep their SQLite files separate.

## Follow an incident through the fleet

Switch the atlas between health, CPU and memory. Zoom into a site with **+** or open a device directly. Choose **Run scenario → Shared resolver drift → Locate** to see six affected machines across the four sites. The map groups devices by location. It shows no measured packet traffic.

![Six endpoints linked to a resolver incident](docs/images/console/cohort.png)

## Try the hardest case first

1. Select **Run scenario → Failed first repair**. A virtual spooler stops and the queue disconnects.
2. Approve the proposed start. The service runs, but the queue cannot deliver a new label. Inspect the failed check and restored state.
3. Approve the alternative. A new label must match all eight raster rows before the incident is marked verified.
4. Find the evidence in **Knowledge base**. Open **Business impact** to examine the assumptions behind the time estimate.

| Investigation | Business readiness |
|---|---|
| [![Recorded timeline](docs/images/console/investigation.png)](docs/images/console/investigation.png) | [![Dispatch check with a failed scan](docs/images/console/workflow.png)](docs/images/console/workflow.png) |

## Explore

- **Fleet operations.** Search 96 simulated Windows devices at four sites, inspect performance history, compare configurations and separate connectivity from readiness.
- **Gated recovery.** Try eight repeatable faults including shared resolver drift, a driver regression and hardware warnings. Require approval or allow reviewed low-risk automation.
- **AI technician.** Ask about a device, stream diagnostic observations and compare prior cases. Local rules work offline. An optional compatible model classifies a question with explicit consent.
- **Change protection.** Test two simulated label-driver candidates on group copies and inspect startup deltas before deciding whether to proceed.
- **Windows observation.** [Enroll a test computer](docs/operations.md#enroll-a-windows-test-device) in a separate authenticated workspace. The observer has no remote command channel.
- **Distributed validation.** Keep the original PostgreSQL, Redis and Celery workflow available for CI. [Read the deadlock investigation](docs/concurrency-deadlocks.md) and [historical benchmark methodology](docs/benchmarks.md).

## Architecture

```mermaid
flowchart LR
  UI[React console] --> A[FastAPI operations]
  O[Windows observer] -->|Readings only| A
  A --> S[(Local workspace)]
  S --> W[Policy and worker]
  W --> V[Virtual repair]
  V --> P[Functional probe]
  P --> S
  W --> J[Shared validation services]
  L[Original lab API] --> J
  L --> D[(PostgreSQL)]
  L --> R[Redis]
  R --> C[Celery workers]
  C --> D
  C --> G[Lab agents]
```

The console and distributed lab run as independent services. They share reservation, retry, lease and aggregation logic. Only the lab dispatches jobs across the network. The console cannot contact legacy agent callback URLs.

**Local results** include 113 passing Python cases, six additional PostgreSQL concurrency cases and 16 Edge journeys. The combined Redis/PostgreSQL test remains unverified on this branch. [Reproduce the checks and browse screenshots](docs/verification.md).

Built by **Md Fahim Bashar** · [MIT](LICENSE) · [Development handoff](PROGRESS.md)
