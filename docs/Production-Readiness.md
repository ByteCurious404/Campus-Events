# Production Readiness and Data Inventory

This register records decisions that require the institution or deployment operator. An unknown value is not a verified control.

## Data inventory

| Data or association | Purpose | Ordinary authorized audience | Exposure and retention decision |
|---|---|---|---|
| `ApplicationUser.DisplayName`, `Email` | Account identity and organizer roster | Account holder; permitted Organizer roster; Administrator account management | Stored in Identity; export and screenshot handling not approved; retention owner/period pending |
| Identity role membership and login state | Access control and account governance | Application authorization; Administrator for Organizer grants | Privileged changes log action and IDs; review and retention policy pending |
| `Event.OrganizerId` | Event ownership and authorization | Application and authorized management views | Stable internal user ID; protect operational logs and exports |
| Registration user/Event association and timestamp | Current reservation, capacity, and My Registrations | Participant for own records; authorized Organizer roster | No history model; deletion/retention period requires institutional approval |
| SQL backups, release artifacts, diagnostics, test evidence | Recovery and verification | Approved operators/reviewers | Storage, encryption, access, and disposal owner must be identified |

## Required approvals before production

- **Application time zone and daylight-saving policy: BLOCKED.** Approve the campus zone and daylight-saving behavior. For the selected Netlify adaptation, set `CAMPUS_TIME_ZONE` to the approved IANA identifier; for the original ASP.NET Core app, use `CampusEvents:TimeZoneId`. Both reject ambiguous and nonexistent local schedule times.
- **Selected database/host: BLOCKED.** The selected release path is Netlify with a managed PostgreSQL database. Approve the hosting/database region and data residency, cost, TLS, and supported database network access. Netlify does not run the original MVC server.
- **Database identities: BLOCKED.** Use a least-privilege PostgreSQL runtime role and a separate migration owner. Never configure the migration owner's credentials in Netlify or apply production schema changes as the application runtime role.
- **Secrets and sessions: BLOCKED.** Configure `DATABASE_URL`, `CAMPUS_TIME_ZONE`, and `CEMS_SESSION_SECRET` as protected Netlify environment variables. Require HTTPS and retain the Netlify adaptation's HttpOnly, SameSite=Lax session cookie behavior. ASP.NET Core Data Protection key custody applies only if the original .NET app is separately hosted. Do not store credentials in GitHub files or source.
- **Backups and recovery: BLOCKED.** Confirm the recovery point, backup owner, restore test, and incident contact before migration or release.
- **Retention/privacy: BLOCKED.** Obtain the data/privacy owner's approved account and registration retention, roster disclosure, backup, and export policies.
- **Release operator: BLOCKED.** Record approver, change owner, deployment window, source commit, artifact SHA-256, migration review, and live verification.

## Selected Netlify deployment

The selected implementation is under `netlify-app/` and uses Netlify Functions with managed PostgreSQL; it does not run the original ASP.NET Core application. Apply `netlify-app/netlify/schema.sql` as a migration owner, then give the function runtime a separate least-privilege database role, including only the required `EXECUTE` permission on the registration function. Promote the initial Administrator only through an authorized database operation after that account registers. Do not deploy until the institution's time-zone, privacy, retention, backup, hosting, and release approvals are satisfied.

## Logging and exposure controls

The Netlify Functions log request method, path, and response status without request bodies or headers. Do not log passwords, cookies, connection strings, SQL statements, participant lists, or raw request bodies. Restrict diagnostic log access and apply the approved retention policy.

The Netlify API returns a neutral error response; production exception details belong only in access-controlled diagnostics. Review the selected host's HTTPS and cookie settings before release.

The Netlify API applies a fixed-window Login/Register request limit per client and action. This lab control is not a complete production abuse policy; review shared campus NAT, provider proxy behavior, and distributed enforcement before release.
