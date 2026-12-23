# Security and trust boundaries

PulseHunter is an evaluation build. Keep it in a private test environment. Report issues through the repository's private vulnerability reporting channel where available. Otherwise request a private channel without including vulnerability details, secrets or customer data.

| Surface | Access | Limits |
|---|---|---|
| Demo console | Explicit demo flag, loopback and fictional workspace | Any local client can act as administrator. The browser header is not authentication. Physical enrollment is disabled. |
| Observer console | Distinct operator-supplied bearer keys. Single-use ten-minute invitations and revocable device token digests | Read-only foreground telemetry. No inbound device server. |
| Original lab | Legacy development network and HTTP callbacks | No authentication or TLS. Registered callback URLs are trusted. Keep it isolated from untrusted registrants and the observer service. |

Administrators issue invitations, revoke devices, edit policies and manage schedules. Operators can run one-time workflows and stop operations. An Operator or Administrator may confirm that an observed symptom has cleared. Confirmation requires fresh telemetry and the current clearance identifier. It records a human decision without sending a command to the device. Viewers can read the workspace and query the technician within policy. The employee layout simplifies the current session. It has no separate identity or device authorization boundary.

## Data and transport

- The CLI binds to loopback. Compose publishes the demo only on host loopback. Local HTTP is unencrypted. The observer refuses non-loopback HTTP. Remote testing requires a trusted private HTTPS proxy, preserved Host, correctly configured forwarding and an expected hostname. TLS provisioning, certificate lifecycle, network controls and mTLS are outside the package.
- Use process secrets. Browser role keys are memory-only. Reloading signs out. Use separate processes and databases per organization. Evidence, WAL and backups are unencrypted on disk. Protect them with OS access controls. This build lacks audited multi-tenancy, retention enforcement and an encryption-at-rest service.
- Keys identify roles or devices. There is no individual attribution, SSO, MFA, device attestation, automatic rotation, protected persistent agent credential store or comprehensive request throttling. Readings are self-reported.
- The local audit captures committed commands and worker events. It is mutable by the database owner and does not log every denied request. A demo reset preserves the audit, receipts and underlying job history.
- The observer reads volume status, CPU, memory and spooler data. Optional inventory reports up to 100 application names. Optional diagnostic queries are fixed and read-only. Obtain permission before enrollment. Revoke the device to block future uploads. Stop the foreground collector separately.

## Policy

Enum actions exist only on virtual devices. The management service has no shell, script upload, installer or firmware route. Automation requires a reviewed low-risk version. Alternatives require fresh consent. The stop control cannot undo committed changes or interrupt already executing read-only checks. An offline target or hardware hold blocks recovery.

When explicitly enabled, a compatible provider receives the question text. The question may itself contain sensitive information. Use only approved endpoints and accounts. Outputs are untrusted labels. There is no model-generated execution path.

Before a production pilot, independently assess the threat model, scoped credentials, tenant storage, signed artifacts, audit integrity, backup recovery, rate limits, data minimization, deployment gates and stop mechanisms. Keep physical remediation disabled until those controls are verified.
