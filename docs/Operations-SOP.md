# CEMS Netlify and PostgreSQL Deployment SOP

This is a release checklist, not authorization to provision or deploy. Netlify hosts the React frontend and serverless functions; a separate managed PostgreSQL service stores application data. Netlify does not run `src/CampusEvents/`, the ASP.NET Core application.

## Approve

1. Record the change owner, reviewer, approved Netlify site and PostgreSQL provider/region, and deployment window.
2. Confirm the institution-approved time zone and daylight-saving policy, privacy/retention rules, resource costs, backup owner, and recovery procedure.
3. Identify the source commit and passing GitHub Actions run. Stop if any required approval is missing.

## Preflight

1. Create the PostgreSQL database. As the authorized migration owner, review and apply `netlify-app/netlify/schema.sql`; verify all tables, indexes, the `try_register_for_event` function, and seed categories.
2. Create a separate runtime database role. Grant only the required table/sequence access and `EXECUTE` on `try_register_for_event`; do not use the database owner credentials in Netlify.
3. Confirm database TLS and restrict network access to the provider's supported Netlify connectivity method. Verify backups and an identified restore operator.
4. Configure protected Netlify environment variables for the site and deploy contexts: `DATABASE_URL` (runtime role only), `CAMPUS_TIME_ZONE` (institution-approved IANA identifier), and `CEMS_SESSION_SECRET` (random secret of at least 32 characters). Never put secrets in Git or logs.
5. Verify the Netlify build settings match the repository's `netlify.toml`: base `netlify-app`, build command `npm run build`, publish directory `dist`, and functions directory `netlify/functions`.

## Release

1. Confirm CI passes the .NET tests/build and the Netlify app tests, dependency audit, and TypeScript/Vite build.
2. Connect the approved Git repository and branch to the Netlify site; trigger the reviewed commit's deploy. Do not copy secrets into build logs or source files.
3. Register the institution-approved first Administrator account. As the authorized database operator, grant that account `Administrator`; then use the app to assign Organizer access only to approved accounts.
4. Smoke-test HTTPS, public event search/filter/details, account registration and login, Organizer ownership and event lifecycle, participant registration/cancellation and capacity, and Administrator category/role/oversight workflows.
5. Verify expected data persists in PostgreSQL, capacity cannot be exceeded under concurrent requests, and logs contain no credentials, session tokens, or participant roster data.

## Closeout and rollback

1. Record operator, timestamps, commit, Netlify deploy URL/ID, migration/schema state, smoke-check evidence, and outcome.
2. If a check fails, stop promotion and follow `Recovery-and-Incident-Response.md`. Do not reapply schema SQL blindly or roll back data without the named restore operator.
3. Roll back the Netlify deploy to a prior tested frontend/functions version only if it is compatible with the current database schema. Escalate data loss or privacy concerns to the incident owner.

## Current handoff state

The public production site is https://campus-events-dsj7.netlify.app, connected to the `main` branch of `ByteCurious404/Campus-Events` at commit `267f348`. Deploy Previews remain private. The Neon project `morning-truth-97691410` has the application schema and seeded categories; the dedicated `cems_runtime` role's table, sequence, and registration-function permissions were verified. Netlify production variables `DATABASE_URL`, `CAMPUS_TIME_ZONE`, and `CEMS_SESSION_SECRET` are configured as protected values; never copy their values into source or logs.

Live smoke checks succeeded for `/api/config` (`America/Puerto_Rico`), `/api/categories` (four seeded categories), and `/api/events` (empty catalog, as expected for a new database). The first Administrator account is not yet registered/promoted, and no events exist. Still required before production acceptance: privacy/retention approval, documented database backup/restore ownership and test, final region/cost approval, first-Administrator provisioning, account-flow testing, and live concurrent-capacity verification.
