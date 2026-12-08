# Campus Events on Netlify

This is the Netlify-compatible adaptation of CEMS. It preserves the project's event, registration, organizer, and administrator workflows using a React/TypeScript frontend, Netlify Functions, and PostgreSQL. It does not host or run the original ASP.NET Core MVC application in `src/CampusEvents/`.

## Provision PostgreSQL

Create a managed PostgreSQL database (for example, a Neon PostgreSQL project). Use its pooled connection string for the Netlify Functions runtime. Do not put database credentials in this repository.

1. As the database migration owner, open the provider's SQL editor and apply [`netlify/schema.sql`](./netlify/schema.sql).
2. Create a separate runtime login and grant it only the access needed by the app. Run the following as the database owner, replacing the database name and generating a unique password in the provider's secure console:

```sql
CREATE ROLE cems_runtime LOGIN PASSWORD '<generated-secret>';
GRANT CONNECT ON DATABASE <database_name> TO cems_runtime;
GRANT USAGE ON SCHEMA public TO cems_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON app_users, categories, events, registrations, auth_rate_limits
  TO cems_runtime;
GRANT USAGE, SELECT
  ON ALL SEQUENCES IN SCHEMA public
  TO cems_runtime;
GRANT EXECUTE
  ON FUNCTION try_register_for_event(uuid, integer)
  TO cems_runtime;
```

Use the runtime role—not the migration owner—in the connection string configured for Netlify. When changing the schema later, apply reviewed changes with the migration identity, then update the runtime grants as needed.

## Configure and deploy

Connect the repository to Netlify. The root [`netlify.toml`](../netlify.toml) sets `netlify-app` as the build base, so the build command, publish directory, and Functions directory are configured automatically.

Set these protected environment variables in the Netlify site settings for every deploy context that should be able to access the API:

| Variable | Value |
|---|---|
| `DATABASE_URL` | PostgreSQL pooled connection string for `cems_runtime` |
| `CAMPUS_TIME_ZONE` | Institution-approved IANA time-zone identifier |
| `CEMS_SESSION_SECRET` | Random secret of at least 32 characters |

Generate a session secret locally with Node.js; keep the output private and enter it directly in Netlify:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Do not use a developer-machine time zone by assumption. The app rejects invalid, ambiguous, and nonexistent local schedule times. HTTPS is required in production; the session cookie is HttpOnly, SameSite=Lax, and Secure over HTTPS.

After the first deploy:

1. Register the institution-approved first Administrator account through the app.
2. As the authorized database operator, grant that account its initial role:

```sql
UPDATE app_users
   SET roles = array_append(roles, 'Administrator')
 WHERE normalized_email = lower('<administrator-email>')
   AND NOT ('Administrator' = ANY(roles));
```

3. Sign in as the Administrator and grant Organizer access only to approved accounts.
4. Verify public browsing, authentication, Organizer ownership, event cancellation, registration capacity, participant cancellation, Administrator access, backups, and restoration.

## Local checks and development

Requires Node.js 22.18 or newer:

```powershell
cd netlify-app
npm ci
npm test
npm run build
```

`npm run dev` starts only the static Vite frontend. To exercise Functions locally, install the Netlify CLI, copy `.env.example` to `.env`, replace every placeholder, and run `netlify dev` from the repository root. Keep `.env` private and never commit it.

The local test suite checks schedule-time edge cases and same-origin API protections. The capacity function's row-locking behavior still needs verification against a live PostgreSQL database using concurrent registration requests; SQLite or frontend tests are not proof of that production behavior.
