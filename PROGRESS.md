# PulseHunter development log

## Second draft handoff · 22 December 2026

- Local branch `design/pulse-atlas` descends from `feature/autonomous-recovery` at `724eb7d`. Main stays at `59c78ef`. No remote publication. While the first draft uses port 8765, run this checkout with `.venv\Scripts\python.exe -m pulsehunter.operations.api --demo --port 8766`. Use the matching port and a separate SQLite file.
- See [visual experiments](docs/design.md), [operator walkthrough](docs/operations.md), [claim guard and archive](docs/operations-architecture.md) and [test evidence](docs/verification.md). Back up older workspaces before opening them. The console upgrades to schema v2. Use a v1 copy if returning to the earlier code.
- Frontend entry points are `atlas.tsx`, `fleet.tsx`, `operations.tsx` and `main.tsx`. Run the production build before Playwright, which reads packaged assets. Keep generated output under `src/pulsehunter/static/console` in sync. No new runtime dependencies were added.
- Remaining checks include a live Redis and Docker run, real observer collection in an authorized VM, cross-browser rendering, physical hardware frame pacing and long-running archive growth. Real repairs remain disabled. No external provider was called.


## 22 December 2026 · Starting point

Branch feature/autonomous-recovery starts at 59c78ef (merged engineering showcase, identical tree to e1b1000). Existing checkout and main untouched. The existing 76-test suite ran before changes with 69 passes and 7 service skips. Docker Compose configuration parsed. The Docker engine is stopped.

### Review and implementation plan

1. Keep FastAPI, PostgreSQL's SKIP LOCKED reservation, NO KEY UPDATE run aggregation, Celery publication after commit, retry leases, heartbeat expiry, host suite, CI gate, benchmark archives and deterministic agents. The existing dashboard, tests and HTTP clients still need the old API.
2. Isolate management from the legacy unauthenticated agent registration and callback URLs. Use a separate loopback service, per-installation storage and a capability-limited outbound Windows observer. Keep physical repairs disabled. Persist evidence, policies, approvals, events and verification. Prove a virtual print recovery end to end.
3. Build a typed, responsive console with live inventory, evidence-led investigations, incident timeline, searchable history and a simulation lab. Use the existing job engine for readiness checks against local snapshots.
4. Add hardware stops, change comparisons, group scheduling, controlled automation, optional language assistance and transparent impact calculations.
5. Validate state boundaries and failure paths, run browsers at desktop and mobile sizes, review screenshots, refine and document the release limits. No external publication or machine changes.

## Implementation checkpoint

- Re-ran the six PostgreSQL lock and ownership regressions using a disposable local PostgreSQL 18 cluster. All six passed after disabling a Windows pytest cache that had prevented process exit. Stopped the instance. Alembic upgrade and check succeeded.
- Added operations API, local transactional store, fixed action catalog, isolated raster verification, rollback, group policy, streamed diagnostic observations, deployment checks and observer contract. No legacy callback URLs in operations. No service installed.
- Built React, TypeScript and SVG console. Two Edge screenshot passes identified and corrected map label size, chart overflow, wrong regression focus, fast consecutive actions and a workflow navigation race. All eight initial browser journeys passed on repeat.
- The distributed stack remains separate. Docker Desktop was stopped. Real external model calls and physical collection are intentionally outside the fixture suite.

## Release checkpoint

- Implemented isolated build compatibility reports, full post-repair dispatch validation, preserved job reservations during pending repairs, opt-in question-only classification, and a two-server fixture for administrator and observer browser checks.
- Final result was 96 offline Python passes, 6 separate PostgreSQL concurrency passes and 9 Edge browser passes. Redis-dependent service readiness, Docker builds, physical telemetry and external provider integration remain unverified. See [the release evidence](docs/verification.md) for exact coverage.
- Installed the wheel into an isolated target and read its packaged assets and fleet. The console source is in frontend/src, compiled output in src/pulsehunter/static/console and backend in src/pulsehunter/operations. Rebuild and include the bundle after any frontend edits. Use the Windows launcher or [operator guide](docs/operations.md). The demo and observer identity must never share a file.
- Keep the original lab network isolated. No changes were published. Never treat the demo as a privileged-agent deployment or attribute financial results to it.

## Next commercial milestones

1. Validate the observer in a private Windows VM matrix with representative hardware, tested revocation, signed packaging, constrained collection budgets and permission-aware redaction. Validate incident follow-up after human intervention. Keep storage warnings on a data-protection hold.
2. Add per-person identity, least-privilege device scoping, short-lived credentials, managed TLS, external audit storage, tenant isolation tests and retention enforcement before any customer data. Perform independent threat modeling.
3. Move aggregate documents to tenant-scoped PostgreSQL tables and a transactional outbox. Load-test leases, per-device ordering, crash replay, offline recovery, database growth and scheduled work. Keep the historic benchmark inputs immutable.
4. Develop a narrowly scoped, isolated Windows print test harness. Require capability attestation, an independent functional probe, bounded execution, staged rollout and tested rollback. Gate higher autonomy on measured recovery reliability. No model-generated code should run on endpoints.
5. Pilot in observation mode. Compare incident outcomes against reviewed human tickets, measure false positives and support minutes, and validate willingness to pay before making savings or availability claims.
