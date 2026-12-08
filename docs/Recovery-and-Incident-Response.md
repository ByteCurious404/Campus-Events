# CEMS Recovery and Incident Response

Use the approved deployment operator and institutional incident process. This document does not replace the institution's privacy, security, or disaster-recovery policy.

## Application unavailable

1. Record the UTC time, release commit, host, and trace/reference ID. Do not copy passwords, cookies, connection strings, or participant lists into a ticket.
2. Check host health, HTTPS configuration, and restricted application diagnostics.
3. Verify the configured SQL target and connectivity using the approved operator identity.
4. Compare the deployed version with migration history. Do not apply a migration or restart loops without an approved change.
5. Restore service only after the owner approves the recovery action; record the result.

## Failed migration or release

1. Stop further deployments and retain the failing release artifact and sanitized logs.
2. Verify the actual database and completed migration history before any retry.
3. Consult the recovery owner and confirm the restore point and compatibility of the previous application version.
4. Restore or roll forward only with explicit approval. Preserve current data; never drop or recreate the database as a shortcut.
5. Re-run the approved smoke checks and record the recovery outcome.

## Suspected credential or participant-data exposure

1. Notify the institution's designated security/privacy contact immediately and follow its incident process.
2. Restrict access to affected logs, artifacts, backups, and accounts; preserve relevant evidence.
3. Rotate compromised credentials through the approved identity owner. Do not paste credentials into source control, chat, or issue comments.
4. Determine which account/event records and disclosures may be affected with authorized personnel. Do not export participant rosters for convenience.
5. Record containment, access review, approved notifications, remediation, and data-disposal decisions.

## Recovery readiness

Production recovery remains **BLOCKED** until a backup owner, recovery objective, restore procedure, protected Data Protection key custody, and a successful restore rehearsal are documented.
