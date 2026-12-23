# Operations manual

[Overview](../README.md) · [Architecture](operations-architecture.md) · [Verification](verification.md) · [Limitations](../SECURITY.md)

## Start the demonstration

Use Python 3.14. The React build and Inter font are packaged with Python. No model, Docker service or physical device is required. On Windows, double-click **Start Demo.cmd** from the repository. It uses a local virtual environment, creates it if missing and installs project dependencies if needed. Keep that window open and visit [127.0.0.1:8765](http://127.0.0.1:8765/). Ctrl+C stops the server. An existing running instance can be opened directly.

From the root of the checkout, the equivalent PowerShell commands are

```powershell
py -3.14 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e ".[dev]"
.\.venv\Scripts\python.exe -m pulsehunter.operations.api --demo
```

With an activated Python 3.14 environment on Linux or macOS, use `python -m pip install -e .` followed by `python -m pulsehunter.operations.api --demo`. Override the port with `--port 8770`. State persists in `.console/demo.sqlite3`. Choose a new file with `--db` for a clean second demo. Use one server process per file.

An independent Docker Compose definition includes only the demo. The volume persists across shutdowns. Compose syntax was validated locally. Container startup still needs verification on a running Docker engine.

```sh
docker compose -f compose.console.yaml up --build --wait
docker compose -f compose.console.yaml down
```

The original distributed lab still uses `docker compose up --build --wait` on port 8000. See [the validation guide](../VALIDATION.md) for the three agents, PostgreSQL, Redis, workers, Beat, health checks, CI client and historical benchmarks. The two installations have separate stores and trust models.

## Demo walkthrough

Northstar Logistics is fictional. A fresh workspace has 96 simulated endpoints across Montréal, Toronto, New York and Vancouver. Two are offline. The first 24 historical recoveries are generated from fixtures, using the real approval and verification code. All timestamps, inventory and costs in this environment are illustrative. Each new action changes state in the local database.

1. **Show the fleet.** On Overview, focus the map, expand it and select a location. Use the list to search, filter and sort. The map groups endpoints by site. Its lines show logical membership, not measured traffic or physical network links. Choose a layer to see health, CPU or memory. Click a site name for its filtered list, or **+** to zoom into the site directory. On phones, use the site buttons beneath the map. Ctrl+K opens workspace search. Use the arrow keys and Enter to choose a result. Press Escape to dismiss a dialog.
2. **Show a routine recovery.** Open *Print service stopped* on MTL-WS-001. Select *Investigate* and ask “My printer stopped working.” Follow *Review incident*. Inspect the required permissions and rollback plan. Approve the proposed virtual procedure. Look for the unique label ID and eight matching raster rows in the timeline. Reload to check persistence. The test proves a virtual print path only.
3. **Show a repair that fails.** From *Simulation lab*, choose *Failed first repair*. Approve the spooler start. The queue remains unreachable, so the probe fails. The transaction restores the old fixture and proposes *Reconnect virtual queue*. A second approval runs a new probe. If that probe also fails, the engine escalates. Failed repairs never count as savings.
4. **Show the difference between availability and readiness.** Run *Online, unable to ship*. Select *View readiness check*. Heartbeat, DNS and lookup pass, barcode scan fails, printing is skipped. Return to the incident, authorize reconnection and inspect the full sequence in the verification event. Workflows can target an endpoint, team, location, pilot group or the whole organization. Remove, append and reorder dependent checks. The heartbeat always runs first. Scheduling runs once immediately, then every 5, 15, 60 or 1,440 minutes while the server runs. The trash control cancels future runs.
5. **Show a correlated incident.** Inject *Shared resolver drift*. Choose *Locate* to see current health and the six linked targets. Escape returns to the incident. Inspect the recorded events individually in the strip. Investigate and ask “Why are six computers experiencing the same problem?” Compare a common profile change with the previous baseline. Approval applies to the listed six devices. At autonomy level 4 the first target must pass before the next target is touched. A failure restores the entire group.
6. **Show restraint.** Open *Storage health warning* on TOR-LT-006. There is a data-protection hold and no repair button. *Hardware inspection* models a failed memory test with recurring hardware events. Neither result establishes physical damage. Look at Health, Changes and Inventory on the individual device.
7. **Test a change.** Deployments opens on NYC-LT-003. Review baseline and current launch times, then validate build 5.4.1 on isolated copies. For a small clean comparison, move healthy devices into Pilot and affected devices into Standard from their profiles. Compare 5.4.1 with 5.4.2 on that group. Unresolved faults, missing evidence or offline devices block a proceed recommendation. Only the latest report per group is retained. This does not install software.
8. **Demonstrate learning.** Inject *Frozen application*, approve it and review the verified primary procedure for automation. Enable level 3 in Settings, save, and repeat that scenario. Only reviewed low-risk versions qualify. The pre-reviewed demo procedure is the primary spooler start. Find the new record in Knowledge base, then review Business impact and edit the cost assumptions. Return to level 2 for a manual demonstration.

*Pause* freezes new scenario injection, scheduled dispatch, simulation samples and queued approvals. *Emergency stop* suspends workflow dispatch and cancels queued repair permissions. Already running checks may finish. Completed changes remain recorded. Resume in Settings. *Reset demo* requires a second click and replaces the demo fixture, incident list, schedules, reviews, cost assumptions and policy. It also clears archived console reports. It preserves the emergency stop, audit records, idempotency receipts and historical underlying job rows. Finish pending readiness runs before resetting. It cannot reset an observer database.

## Enroll a Windows test device

Use a separate process without `--demo`. The Windows observer is experimental. It was tested with fixture HTTP messages. No physical collector was run for this release. Use a disposable Windows test VM. The simplest setup runs the console and observer inside the same VM. Do not reuse the old host-agent HTTP endpoint.

In a first terminal in the checkout inside that VM, install Python 3.14 and prepare the local environment as above. Generate a random administrative role key in process memory and launch the console on a distinct port. The example displays the key in your private terminal once so you can sign in. Do not share the terminal or capture it in a recording.

```powershell
$env:PH_ORG = "Test organization"
$env:PH_ADMIN_KEY = & .\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(32))"
Write-Host $env:PH_ADMIN_KEY
.\.venv\Scripts\python.exe -m pulsehunter.operations.api --port 8770
```

1. Visit [127.0.0.1:8770](http://127.0.0.1:8770/). Enter the role key. For other roles supply independently generated `PH_OPERATOR_KEY` or `PH_VIEWER_KEY` when starting the server. Keys must be distinct and at least 32 characters. Use a secret manager outside disposable testing.
2. Choose *Enroll device*, then *Generate single-use code*. Copy it directly into the observer's private prompt within ten minutes. The code is not a command-line argument.
3. In a second terminal in the same test VM, run the commands below as a standard user. The optional host-agent dependency supplies psutil.

```powershell
.\.venv\Scripts\python.exe -m pip install -e ".[host-agent]"
.\.venv\Scripts\python.exe -m pulsehunter.operations.observer --server http://127.0.0.1:8770 --name TEST-01
```

The default reading includes OS, CPU, memory, system-volume free space and spooler status. With authorization, add `--apps` for up to 100 uninstall registry names or `--hardware` for fixed read-only storage, hardware-event and battery queries. The latter uses the system PowerShell executable with a 12-second timeout. Collection can be incomplete. Results vary by permissions and hardware. No repair, inbound device listener or persistence is available.

A stopped spooler followed by a running reading moves from *Escalated* to *Awaiting verification*. Missing readings can produce *Unconfirmed*. After checking the device independently, an Operator or Administrator can select *I verified the device* and *Confirm resolution*. Fresh online evidence is required. The case then shows *Resolved*. Only a successful simulation probe produces *Verified* and contributes to the recovery estimates.

Allow one reporting interval for the first reading. Subsequent reports are approximately 30 seconds apart plus collection time. Open Devices to set location, department or group. Stop the observer with Ctrl+C. The server marks it offline after 90 seconds without a reading. Its credential exists only in process memory. Revoke the old identity from the device profile before re-enrolling under the same name.

Remote observation requires a separately provisioned, trusted HTTPS reverse proxy with a valid certificate, the expected host in `PH_HOST`, preserved Host and trusted forwarded scheme, private access controls and a review of the [security limitations](../SECURITY.md). Keep Uvicorn on loopback. No proxy, credentials, endpoint installation or network changes are provisioned here.

## Optional language classification

Without configuration the technician uses a keyword classifier and local evidence rules. For a compatible chat-completions service set `PH_AI_URL` to a full HTTPS chat endpoint, `PH_AI_MODEL` to the deployment name and `PH_AI_KEY` to a service credential in the server environment. Never put keys in source, browser configuration, screenshots or sample files.

A checkbox allows the operator to explicitly send the question text. Leave it off to keep the question local. Do not include identifying or sensitive data in prompts. The adapter sends a fixed classification instruction and that question only. The model can return one allowlisted label. A bad label, malformed response or connection error falls back to the local classifier. The selected device, evidence, action selection, approval and verification remain local. An external provider may charge for use. No external model was called during development.

## Financial interpretation

The reporting period controls detected incidents and cases verified during the interval. Current connection, approval and escalation counts are point-in-time totals. Mean recovery time averages closure time minus detection time for verified cases in the window. The verified share uses incidents opened in the window as its denominator. A multi-device incident counts once per affected department in the department chart.

Estimated hours equal verified cases multiplied by assumed minutes per support session divided by 60. The cost equivalent multiplies those hours by the configured USD hourly rate. Defaults of 25 minutes and USD 60 are editable examples. The estimate assumes every verified case replaced one session. It does not measure actual labor, avoided downtime or net return on investment.
