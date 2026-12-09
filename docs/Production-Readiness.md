# Production Readiness and Data Inventory

This register records decisions that require the institution or deployment operator. An unknown value is not a verified control.

## Data inventory

| Data or association | Purpose | Ordinary authorized audience | Exposure and retention decision |
|---|---|---|---|
| `ApplicationUser.DisplayName`, `Email` | Account identity and organizer roster | Account holder; permitted Organizer roster; Administrator account management | Stored in Identity; export and screenshot handling not approved; retention owner/period pending |
| Identity role membership and login state | Access control and account governance | Application authorization; Administrator for Organizer grants | Privileged changes log action and IDs; review and retention policy pending |
| `Event.OrganizerId` | Event ownership and authorization | Application and authorized management views | Stable internal user ID; protect operational logs and exports |
| Registration user/Event association and timestamp | Current reservation, capacity, and My Registrations | Participant for own records; authorized Organizer roster | No history model; deletion/retention period requires institutional approval |
| PostgreSQL backups, release artifacts, diagnostics, test evidence | Recovery and verification | Approved operators/reviewers | Storage, encryption, access, and disposal owner must be identified |

## Required approvals before production

- **Application time zone and daylight-saving policy: CONFIGURED.** The selected Netlify adaptation uses `America/Puerto_Rico`; it rejects ambiguous and nonexistent local schedule times. The original ASP.NET Core implementation retains its separate `CampusEvents:TimeZoneId` setting.
- **Selected database/host: DEPLOYED; approval follow-up pending.** The production site is on Netlify with managed PostgreSQL on Neon. Confirm institutional data-residency and resource-cost approval. Netlify does not run the original MVC server.
- **Database identities: CONFIGURED.** The database schema was applied by the owner; a separate `cems_runtime` role has the required runtime table, sequence, and registration-function access. Its connection was verified. Keep the owner identity out of Netlify.
- **Secrets and sessions: CONFIGURED.** `DATABASE_URL`, `CAMPUS_TIME_ZONE`, and `CEMS_SESSION_SECRET` are protected Netlify production variables. Require HTTPS and retain the Netlify adaptation's HttpOnly, SameSite=Lax session cookie behavior. Do not store credentials in GitHub files or source.
- **Backups and recovery: BLOCKED.** Confirm the recovery point, backup owner, restore test, and incident contact before migration or release.
- **Retention/privacy: BLOCKED.** Obtain the data/privacy owner's approved account and registration retention, roster disclosure, backup, and export policies.
- **Release operator: BLOCKED.** Record approver, change owner, deployment window, source commit, artifact SHA-256, migration review, and live verification.

## Selected Netlify deployment

The selected implementation is under `netlify-app/` and uses Netlify Functions with managed PostgreSQL; it does not run the original ASP.NET Core application. The production site is live and public, and an Administrator account was previously registered/promoted and verified. If the database is reset, bootstrap the first Administrator only through an authorized database operation after registration. Production acceptance remains blocked on privacy/retention decisions, backup/restore ownership and testing, final hosting cost/region approval, account-flow tests, and live PostgreSQL capacity-concurrency verification. The live catalog has no demonstration events; use synthetic data for capstone recording.

## Logging and exposure controls

The Netlify Functions log request method, path, and response status without request bodies or headers. Do not log passwords, cookies, connection strings, SQL statements, participant lists, or raw request bodies. Restrict diagnostic log access and apply the approved retention policy.

The Netlify API returns a neutral error response; production exception details belong only in access-controlled diagnostics. Review the selected host's HTTPS and cookie settings before release.

The Netlify API applies a fixed-window Login/Register request limit per client and action. This lab control is not a complete production abuse policy; review shared campus NAT, provider proxy behavior, and distributed enforcement before release.
