<p align="center"><img src="frontend/public/mark.svg" width="64" alt=""></p>
<h1 align="center">PulseHunter</h1>
<p align="center"><strong>Find the failing device. Test the repair. Keep the evidence.</strong></p>
<p align="center">
  <a href="https://github.com/MdFahimBashar/PulseHunter/actions/workflows/console.yml"><img alt="Recovery console checks" src="https://github.com/MdFahimBashar/PulseHunter/actions/workflows/console.yml/badge.svg?branch=main"></a>
  <a href="https://github.com/MdFahimBashar/PulseHunter/actions/workflows/ci.yml"><img alt="Distributed validation checks" src="https://github.com/MdFahimBashar/PulseHunter/actions/workflows/ci.yml/badge.svg?branch=main"></a>
</p>
<p align="center">
  <a href="#run-the-demo">Quick start</a> ·
  <a href="docs/images/console/walkthrough.webm">23-second walkthrough</a> ·
  <a href="docs/operations-architecture.md">Architecture</a> ·
  <a href="VALIDATION.md">Distributed validation</a>
</p>

[![PulseHunter fleet atlas showing 96 simulated devices across four sites and three incidents awaiting attention](docs/images/console/overview-laptop.png)](docs/images/console/overview.png)

A shipping station can be online while every label sits in a broken print queue. PulseHunter checks each step of the workflow, identifies the failure and records what happened after intervention. A service restart alone cannot close the incident. A fresh test label has to pass.

The **recovery console** includes 96 simulated devices, four sites and eight fault scenarios. Repairs run only in simulation. A separate **Windows observer** reports real telemetry without accepting repair commands. The **distributed validation lab** runs jobs on networked agents and can gate CI builds.

## Run the demo

Install Python 3.14 and clone the repository. On Windows, double-click [Start Demo.cmd](Start%20Demo.cmd) in the checkout. On macOS or Linux, run the following commands from the repository root.

```sh
python3.14 -m venv .venv
source .venv/bin/activate
python -m pip install -e .
python -m pulsehunter.operations.api --demo
```

Open **[localhost:8765](http://127.0.0.1:8765/)**. The console bundles its frontend and runs locally without an AI key, Docker or physical devices. For a container setup, see the [operations manual](docs/operations.md).

### Can you get a label through the queue?

1. Choose **Run scenario → Failed first repair**. Inspect the stopped spooler and disconnected queue.
2. Select **Approve repair**. The spooler starts, the label fails and PulseHunter restores the previous state. Select the rollback event to inspect the evidence.
3. Approve **Reconnect virtual queue**. The incident reaches **Verified** only when a fresh label matches all eight expected raster rows.
4. Open **Business impact**. Compare the verified count with the time and cost estimates, then adjust the assumptions in Settings.

| First attempt · rollback | Second attempt · verified output |
| --- | --- |
| [![Failed probe and proposed alternative](docs/images/console/alternative.png)](docs/images/console/alternative.png) | [![Recovery timeline with passing verification](docs/images/console/verified.png)](docs/images/console/verified.png) |

## Trace a shared failure

Choose **Run scenario → Shared resolver drift → Locate**. Six machines share a DNS configuration change. Follow their highlighted paths across the fleet, then ask the technician what those devices have in common. Each strand connects a device to its site. The diagram shows logical membership, not packet traffic.

[![Six affected endpoints highlighted across the four-site fleet](docs/images/console/cohort.png)](docs/images/console/cohort.png)

| Question | Where to look |
| --- | --- |
| Which dependency stopped dispatch? | [Workflows](docs/images/console/workflow.png) shows the first failed check and which downstream steps were skipped. |
| What changed on this machine? | [Device history](docs/images/console/device.png) pairs sampled performance with inventory and a healthy baseline. |
| What evidence supports the diagnosis? | [AI technician](docs/images/console/technician.png) streams observations and compares prior cases. Local rules work offline. Optional model use is limited to classifying a question. |
| Should we roll out this driver? | [Deployment checks](docs/images/console/deployment.png) compare two simulated candidates with baseline startup times on isolated device copies. |
| How much work could recovery save? | [Business impact](docs/images/console/impact.png) separates recorded outcomes from estimates based on minutes per case and hourly rates. |

## How it works

The console and lab share job reservations, leases, retries and result aggregation. They run independently so the console never needs access to a lab agent’s callback address.

| | Recovery console | Distributed validation lab |
| --- | --- | --- |
| Interface | React, TypeScript, FastAPI · port 8765 | FastAPI, dashboard and CI client · port 8000 |
| Execution | Local worker evaluates device snapshots | Celery workers dispatch over Redis to lab agents |
| Storage | SQLite workspace, audit log and archived readiness reports | PostgreSQL jobs, reservations and run results |
| Trust boundary | Virtual repairs or a separate read-only observer workspace | Isolated, trusted test network |
| Guide | [Run scenarios and enroll observers](docs/operations.md) | [Launch the lab and gate a build](VALIDATION.md) |

### Engineering notes

- **Stopping a workflow.** The console reads current policy and device state under the same lock it uses to claim a job. An active check can finish safely. Remaining devices wait for resume. [Claim and recovery design](docs/operations-architecture.md)
- **Preserving evidence.** An incident links to its exact readiness report even after it leaves recent history. A healthy observer reading awaits human confirmation and never earns automated repair credit. [Regression tests and local measurements](docs/verification.md)
- **Concurrent validation.** The lab uses PostgreSQL row locks to protect device ownership and aggregate parallel completions. [Deadlock investigation](docs/concurrency-deadlocks.md) · [Reproducible benchmarks](docs/benchmarks.md)

[Design studies](docs/design.md) · [Development setup](docs/development.md) · [Security boundaries](SECURITY.md) · [MIT license](LICENSE)

Built by **Md Fahim Bashar**
