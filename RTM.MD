# CEMS Software Requirements Traceability Matrix

**Source:** Campus Events Management System SRS v1.4.0, Sections 5–13.
**Selected implementation:** React/TypeScript, Netlify Functions, and PostgreSQL in [`netlify-app/`](netlify-app/). The instructor has accepted this deployment adaptation. The repository also retains the original ASP.NET Core/SQL Server lesson implementation; it is not the application hosted at the Netlify URL.
**Local verification (2026-12-08):** Netlify app tests 10/10 passed; Netlify app production build/type-check passed; `npm audit` reported 0 vulnerabilities; .NET tests 13/13 passed. These local checks do not replace the GitHub Actions run or deployed-site acceptance evidence.

## Status definitions

- **Implemented** — the selected Netlify implementation contains the behavior.
- **Automated evidence** — a focused automated test exists; the latest test run must still be checked in GitHub Actions before submission.
- **Manual evidence pending** — demonstrate the behavior on the deployed site and record the result.
- **Partial / gap** — the requirement is not fully met; do not claim completion until it is addressed or explicitly waived.
- **Adapted** — the instructor-approved Netlify/PostgreSQL implementation differs from the original ASP.NET/SQL Server architecture.

This matrix is complete as a traceability map, but rows marked pending or partial are not acceptance evidence. The demo must use the deployed site, not localhost.

## Use cases

| SRS ID | Requirement | Implementation | Verification evidence / status |
|---|---|---|---|
| UC-001 | Browse, search, filter, paginate, and view events | [`main.tsx`](netlify-app/src/main.tsx), [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; verify search, category, page boundaries, and detail on deployed URL. |
| UC-002 | Register account, log in, protected access, and log out | [`main.tsx`](netlify-app/src/main.tsx), [`api.ts`](netlify-app/netlify/functions/api.ts), [`schema.sql`](netlify-app/netlify/schema.sql) | Implemented; login return path is same-origin restricted. Live account-flow evidence pending. |
| UC-003 | Register for an eligible event | [`api.ts`](netlify-app/netlify/functions/api.ts), [`schema.sql`](netlify-app/netlify/schema.sql) | Implemented; PGlite tests cover success, duplicate, full, missing, and unavailable outcomes. Verify live confirmation and count. |
| UC-004 | View and cancel own registrations; release capacity | [`api.ts`](netlify-app/netlify/functions/api.ts), [`main.tsx`](netlify-app/src/main.tsx) | Implemented; live participant cancellation and released-place evidence pending. |
| UC-005 | Create and manage owned events through lifecycle | [`api.ts`](netlify-app/netlify/functions/api.ts), [`main.tsx`](netlify-app/src/main.tsx) | Implemented; verify Draft creation/edit/publish/cancel/delete and foreign-owner refusal on deployed URL. |
| UC-006 | Review event roster, count, and remaining capacity | [`api.ts`](netlify-app/netlify/functions/api.ts), [`main.tsx`](netlify-app/src/main.tsx) | Implemented and build-verified; roster now displays registered count and remaining capacity. Live role/owner verification pending. |
| UC-007 | Manage Organizer access and categories | [`api.ts`](netlify-app/netlify/functions/api.ts), [`main.tsx`](netlify-app/src/main.tsx) | Implemented; verify Administrator grant/remove and category CRUD on deployed URL. |
| UC-008 | Cross-owner administrative oversight, paging, and cancellation | [`api.ts`](netlify-app/netlify/functions/api.ts), [`main.tsx`](netlify-app/src/main.tsx) | Implemented; list uses bounded pages, selectable 10/25/50 sizes, First/Previous/Next/Last, total/range, and start-time ordering. Live evidence pending. |

## Functional requirements

| SRS ID | Trace to implementation | Verification / status |
|---|---|---|
| FR-ACC-001 | Account `POST /register` in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; live registration evidence pending. |
| FR-ACC-002 | `normalized_email` unique constraint in [`schema.sql`](netlify-app/netlify/schema.sql) | Implemented; live duplicate-account check pending. |
| FR-ACC-003 | Account `POST /login` in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; live login evidence pending. |
| FR-ACC-004 | Generic credential failure from `POST /login` in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; verify response does not distinguish unknown account from wrong password. |
| FR-ACC-005 | `POST /logout` and cookie expiration in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; live logout evidence pending. |
| FR-ACC-006 | `requireUser` / `requireRole` and protected route handlers in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; verify each role boundary on deployed URL. |
| FR-ACC-007 | 401 redirect and same-origin return path in [`main.tsx`](netlify-app/src/main.tsx), [`redirect.ts`](netlify-app/src/redirect.ts) | Implemented; same-origin redirect tests pass. Verify protected-page return on the deployed site. |
| FR-SRH-001 | Published/upcoming filter in `GET /events`, [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; deployed catalog verification pending. |
| FR-SRH-002 | `ORDER BY starts_at, id` in `GET /events`, [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; verify chronological ordering with demo data. |
| FR-SRH-003 | Event detail route and view in [`api.ts`](netlify-app/netlify/functions/api.ts), [`main.tsx`](netlify-app/src/main.tsx) | Implemented; verify published event detail. |
| FR-SRH-004 | `eventDto` and `EventDetails` in [`api.ts`](netlify-app/netlify/functions/api.ts), [`main.tsx`](netlify-app/src/main.tsx) | Implemented; verify all required fields and capacity are visible. |
| FR-SRH-005 | Title/location `ILIKE` search in `GET /events`, [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; deployed search verification pending. |
| FR-SRH-006 | Category filter in `GET /events`, [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; deployed filter verification pending. |
| FR-SRH-007 | No-results state in [`main.tsx`](netlify-app/src/main.tsx) | Implemented; verify an empty result set. |
| FR-SRH-008 | Cancelled event detail remains available; registration disabled in [`api.ts`](netlify-app/netlify/functions/api.ts), [`main.tsx`](netlify-app/src/main.tsx) | Implemented; verify direct link and disabled registration. |
| FR-SRH-009 | Server-side count, bounded `LIMIT/OFFSET`, retained criteria in [`api.ts`](netlify-app/netlify/functions/api.ts); controls in [`main.tsx`](netlify-app/src/main.tsx) | Implemented; verify page boundaries and preserved search/category on deployed URL. |
| FR-EVT-001 | Event input validation and database check in [`api.ts`](netlify-app/netlify/functions/api.ts), [`schema.sql`](netlify-app/netlify/schema.sql) | Implemented; automated coverage is partial; manual invalid-date validation pending. |
| FR-EVT-002 | `status DEFAULT 'Draft'` in [`schema.sql`](netlify-app/netlify/schema.sql); creation handler in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; verify a new event starts as Draft. |
| FR-EVT-003 | Event schema and validation in [`schema.sql`](netlify-app/netlify/schema.sql), [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; verify form feedback for invalid values. |
| FR-EVT-004 | Zod event schemas and database checks in [`api.ts`](netlify-app/netlify/functions/api.ts), [`schema.sql`](netlify-app/netlify/schema.sql) | Implemented; automated and manual invalid-input evidence pending. |
| FR-EVT-005 | Owner-scoped `GET /manage/events` in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; verify all statuses and owner scope. |
| FR-EVT-006 | Owner-checked event update route in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; verify eligible edit and foreign-owner denial. |
| FR-EVT-007 | Publish route and state check in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; verify future Draft publication and rejection of ineligible events. |
| FR-EVT-008 | Public catalog selects upcoming Published events in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; verify a newly published future event appears. |
| FR-EVT-009 | Owner-checked cancellation route in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; verify cancellation only before the start time. |
| FR-EVT-010 | Event status constraint and cancellation behavior in [`schema.sql`](netlify-app/netlify/schema.sql), [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; verify event remains viewable as Cancelled and cannot be republished. |
| FR-EVT-011 | Draft deletion checks for status and registrations in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; verify eligible Draft delete and rejection when ineligible. |
| FR-REG-001 | Authenticated registration route in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; live Participant registration pending. |
| FR-REG-002 | Success response and confirmation in [`api.ts`](netlify-app/netlify/functions/api.ts), [`main.tsx`](netlify-app/src/main.tsx) | Implemented; verify live confirmation. |
| FR-REG-003 | Duplicate check, unique constraint, and `try_register_for_event` in [`schema.sql`](netlify-app/netlify/schema.sql) | Automated evidence in [`schema.test.mjs`](netlify-app/test/schema.test.mjs); live duplicate/count evidence pending. |
| FR-REG-004 | Event row lock and capacity check in `try_register_for_event`, [`schema.sql`](netlify-app/netlify/schema.sql) | Sequential PGlite test exists; concurrent production PostgreSQL verification pending. |
| FR-REG-005 | Published/future eligibility checks in `try_register_for_event`, [`schema.sql`](netlify-app/netlify/schema.sql) | Automated PGlite checks cover cancelled, full, and missing events; live verification pending. |
| FR-REG-006 | `GET /my/registrations` and Participant page in [`api.ts`](netlify-app/netlify/functions/api.ts), [`main.tsx`](netlify-app/src/main.tsx) | Implemented; verify signed-in Participant sees own current registrations. |
| FR-REG-007 | Owner-scoped cancellation route in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; verify own cancellation and refusal of another account's registration. |
| FR-REG-008 | Registration row deletion and fresh event count in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; live released-capacity evidence pending. |
| FR-REG-009 | Organizer role and owner/Admin check for roster in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; verify owner access and unauthorized denial. |
| FR-REG-010 | Roster count/capacity response and remaining-capacity display in [`api.ts`](netlify-app/netlify/functions/api.ts), [`main.tsx`](netlify-app/src/main.tsx) | Implemented and build-verified; deployed roster verification pending. |
| FR-ADM-001 | `requireRole(user, "Administrator")` in administrative routes, [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; verify server-side denial without Administrator role. |
| FR-ADM-002 | Organizer-role update route in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; verify Administrator grant and removal. |
| FR-ADM-003 | Count and bounded page query in [`api.ts`](netlify-app/netlify/functions/api.ts); page-size and navigation controls in [`main.tsx`](netlify-app/src/main.tsx) | Implemented; pagination unit tests pass. Deployed 0/10/11/50+ cases pending. |
| FR-ADM-004 | Eligible event cancellation route in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; verify eligible and ineligible cancellation. |
| FR-ADM-005 | Category create route in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; live Administrator workflow pending. |
| FR-ADM-006 | Category update and normalized uniqueness in [`api.ts`](netlify-app/netlify/functions/api.ts), [`schema.sql`](netlify-app/netlify/schema.sql) | Implemented; verify valid edit and duplicate-name rejection. |
| FR-ADM-007 | Category reference check and foreign-key restriction in [`api.ts`](netlify-app/netlify/functions/api.ts), [`schema.sql`](netlify-app/netlify/schema.sql) | Implemented; verify unused-category delete and in-use refusal. |

## Business rules

| SRS ID | Implementation trace | Status / verification |
|---|---|---|
| BR-AUT-001 | `requireUser` on registration, organizer, and administrator handlers in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; deployed authorization checks pending. |
| BR-AUT-002 | Owner-specific mutation checks in [`api.ts`](netlify-app/netlify/functions/api.ts); Draft detail access in [`authorization.ts`](netlify-app/netlify/functions/authorization.ts) | Implemented; automated owner/foreign/admin decision tests added; deployed direct-URL demonstration pending. |
| BR-AUT-003 | `requireRole(user, "Administrator")` in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; deployed access-denial evidence pending. |
| BR-AUT-004 | Server-side `requireUser`, `requireRole`, and owner checks in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; role/owner HTTP verification pending. |
| BR-EVT-001 | Start/end validation in [`api.ts`](netlify-app/netlify/functions/api.ts), database check in [`schema.sql`](netlify-app/netlify/schema.sql) | Implemented; invalid-event test evidence pending. |
| BR-EVT-002 | Future-start check on publish in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; manual verification pending. |
| BR-EVT-003 | Capacity validation in [`api.ts`](netlify-app/netlify/functions/api.ts), schema check in [`schema.sql`](netlify-app/netlify/schema.sql) | Implemented; schema and invalid-input verification pending. |
| BR-EVT-004 | Category foreign key in [`schema.sql`](netlify-app/netlify/schema.sql) | Implemented. |
| BR-EVT-005 | Public query restricts results to upcoming Published events in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; verify catalog. |
| BR-EVT-006 | Event cancellation eligibility check in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; live verification pending. |
| BR-EVT-007 | State-transition guards in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; verify cancelled event cannot be republished. |
| BR-EVT-008 | Draft-only/no-registration deletion checks in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; manual verification pending. |
| BR-EVT-009 | Capacity update validation in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; manual lower-capacity rejection pending. |
| BR-EVT-010 | Cancelled-event update/publish guards in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; manual verification pending. |
| BR-REG-001 | Authenticated user required by registration handler in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; live auth test pending. |
| BR-REG-002 | Duplicate query and `UNIQUE(user_id, event_id)` in [`schema.sql`](netlify-app/netlify/schema.sql) | Automated PGlite evidence in [`schema.test.mjs`](netlify-app/test/schema.test.mjs). |
| BR-REG-003 | Event-row lock and capacity count in `try_register_for_event`, [`schema.sql`](netlify-app/netlify/schema.sql) | Sequential PGlite evidence exists; production concurrency test pending. |
| BR-REG-004 | Published/future check in `try_register_for_event`, [`schema.sql`](netlify-app/netlify/schema.sql) | Automated PGlite evidence exists; deployed verification pending. |
| BR-REG-005 | User-scoped cancellation query in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; cross-user refusal test pending. |
| BR-REG-006 | Deleting only the current registration in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; verify released count on deployed site. |
| BR-CAT-001 | Unique normalized category name in [`schema.sql`](netlify-app/netlify/schema.sql) | Implemented; duplicate normalized-name rejection covered by the passing PostgreSQL schema test. |
| BR-CAT-002 | In-use deletion guard and foreign key in [`api.ts`](netlify-app/netlify/functions/api.ts), [`schema.sql`](netlify-app/netlify/schema.sql) | Database rejection for deleting an in-use category is covered by the passing schema test; verify the Administrator-facing response on the deployed site. |

## Non-functional requirements

| SRS ID | Implementation trace | Status / evidence |
|---|---|---|
| NFR-SEC-001 | Authorization enforced in API handlers in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; HTTP authorization regression coverage is incomplete. |
| NFR-SEC-002 | `bcryptjs` password hashing and verification in [`api.ts`](netlify-app/netlify/functions/api.ts) | Adapted; verify signup/login on deployed site. |
| NFR-SEC-003 | Same-origin and Fetch Metadata checks in [`api.ts`](netlify-app/netlify/functions/api.ts) | Adapted from ASP.NET antiforgery to same-origin mutation protection; cross-origin unit tests exist in [`api.test.mjs`](netlify-app/test/api.test.mjs). |
| NFR-SEC-004 | Secret configuration and ignore patterns in [`.gitignore`](.gitignore), [`netlify-app/README.md`](netlify-app/README.md) | No production values belong in Git; verify repository and Actions logs before submission. |
| NFR-SEC-005 | Neutral API error responses and minimal request logging in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; safe unexpected-failure behavior still needs a controlled host test. |
| NFR-PER-001 | No representative production-sized benchmark is recorded | **Pending:** measure with the SRS dataset and approved environment. |
| NFR-PER-002 | Database-side filtering and bounded `LIMIT/OFFSET` queries in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; query/performance evidence pending. |
| NFR-USA-001 | Role-aware navigation in [`main.tsx`](netlify-app/src/main.tsx) | Implemented; manual role-by-role review pending. |
| NFR-USA-002 | Client/server validation in [`main.tsx`](netlify-app/src/main.tsx), [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; verify invalid form values remain understandable. |
| NFR-USA-003 | Confirmation prompts for destructive actions in [`main.tsx`](netlify-app/src/main.tsx) | Implemented; manual review pending. |
| NFR-USA-004 | Success and error messages in [`main.tsx`](netlify-app/src/main.tsx), [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; manual verification pending. |
| NFR-ACC-001 | Labeled form controls in [`main.tsx`](netlify-app/src/main.tsx) | Implemented; accessibility audit pending. |
| NFR-ACC-002 | Semantic controls and keyboard-operable actions in [`main.tsx`](netlify-app/src/main.tsx) | Manual keyboard verification pending. |
| NFR-ACC-003 | Semantic headings and pagination navigation labels in [`main.tsx`](netlify-app/src/main.tsx) | Implemented; screen-reader/accessibility audit pending. |
| NFR-REL-001 | PostgreSQL persistence and API-backed refreshes in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; verify live refresh and redeploy persistence. |
| NFR-REL-002 | Transactional event/registration mutations in [`api.ts`](netlify-app/netlify/functions/api.ts), [`schema.sql`](netlify-app/netlify/schema.sql) | Implemented; failure-path regression coverage incomplete. |
| NFR-REL-003 | Event row lock, capacity check, and duplicate constraint in [`schema.sql`](netlify-app/netlify/schema.sql) | Sequential test exists; independent concurrent production requests still need verification. |
| NFR-COM-001 | Vite/React application in [`netlify-app/`](netlify-app/) | Test in at least two current desktop browsers before submission. |
| NFR-COM-002 | Responsive project CSS in [`style.css`](netlify-app/src/style.css) | Test laptop and mobile-width viewport; evidence pending. |

## Data, interface, error handling, and acceptance criteria

| SRS section / criterion | Implementation trace | Status / evidence |
|---|---|---|
| §8.1 Event data | `events` table, checks, category/organizer foreign keys in [`schema.sql`](netlify-app/netlify/schema.sql) | Implemented. |
| §8.2 Registration data | `registrations` table, user/event foreign keys, creation timestamp in [`schema.sql`](netlify-app/netlify/schema.sql) | Implemented. |
| §8.3 Data integrity | Unique identities/categories/registrations, foreign keys, capacity and time checks in [`schema.sql`](netlify-app/netlify/schema.sql) | Implemented; production PostgreSQL verification pending. |
| §9.1 User interface | React pages and role-aware navigation in [`main.tsx`](netlify-app/src/main.tsx) | Adapted from the SRS server-rendered MVC requirement; instructor-approved Netlify adaptation. Manual UI evidence pending. |
| §9.2 Browser interface | HTTPS SPA and same-origin Netlify Functions API | Adapted; deployed workflow checks pending. |
| §9.3 Authentication interface | bcrypt password hashing and signed session cookie in [`api.ts`](netlify-app/netlify/functions/api.ts) | Adapted from the course ASP.NET authentication mechanism; instructor-approved. |
| §9.4 External services | Netlify hosting and managed PostgreSQL are required by the accepted deployment adaptation | Adapted from the original no-third-party-service assumption; do not describe the original assumption as unchanged. |
| §11 Error handling | Validation, generic auth errors, 404/409 outcomes, and neutral unexpected-error responses in [`api.ts`](netlify-app/netlify/functions/api.ts) | Implemented; deployed failure-path verification pending. |
| AC-001 | Public browse/search/filter/pagination/details | Implemented; deployed demo evidence pending. |
| AC-002 | Account creation, login/logout, protected operations | Implemented; same-origin return-to behavior has unit-test evidence; live account-flow demo pending. |
| AC-003 | Organizer-owned event lifecycle | Implemented; deployed demo evidence pending. |
| AC-004 | Participant registration/list/cancellation | Implemented; deployed demo evidence pending. |
| AC-005 | Capacity, duplicate, status, ownership, category rules | Automated registration and category-integrity evidence passes; complete live lifecycle and authorization verification. |
| AC-006 | Organizer roster access is owner-scoped; Administrator exception | Implemented; deployed authorization evidence pending. |
| AC-007 | Administrator role/category/event oversight | Implemented; deployed demo evidence pending. |
| AC-008 | Relational persistence | Implemented on managed PostgreSQL; verify changes survive refresh and release. |
| AC-009 | Controlled user feedback | Implemented; manual failure-path evidence pending. |
| AC-010 | Automated tests for critical behaviors | Local .NET tests pass 13/13 and Netlify tests pass 10/10; GitHub Actions CI run #3 for commit `0b834c2` succeeded. |
| AC-011 | Security, usability, accessibility, reliability, compatibility | Partial evidence; complete the manual checks listed above. |
| AC-012 | Instructor-approved deployment and end-to-end workflows | Commit `0b834c2` is live through the Netlify Git integration; `/api/config`, `/api/categories`, and `/api/events` smoke checks returned 200. GitHub Actions CD run #1 stopped at its secret precheck because `NETLIFY_AUTH_TOKEN` and `NETLIFY_SITE_ID` are not configured in the `production` environment. |
| AC-013 | Setup, database, test, and deployment documentation | [`README.md`](README.md), [`netlify-app/README.md`](netlify-app/README.md), and [`docs/Operations-SOP.md`](docs/Operations-SOP.md); validate commands from a fresh clone. |

## Release evidence checklist

- [x] Local verification on 2026-12-08: .NET restore/build and tests 13/13; Netlify dependency install, tests 10/10, build/type-check, and audit (0 vulnerabilities).
- [ ] Re-run verification from a fresh clone to validate documented setup commands.
- [x] `CEMS CI` GitHub Actions run #3 succeeded for release commit `0b834c2` (https://github.com/ByteCurious404/Campus-Events/actions/runs/48204828862).
- [x] Netlify Git integration published commit `0b834c2`; the live bundle matches the local production build and all three public API smoke checks returned 200.
- [ ] Configure `NETLIFY_AUTH_TOKEN` and `NETLIFY_SITE_ID` as protected GitHub Actions production-environment secrets, then rerun the `CEMS CD - Netlify Production` workflow; run #1 failed before deploying because both values were absent.
- [ ] Demonstrate UC-001–UC-008 on the deployed Netlify URL using synthetic accounts/events only.
- [ ] Verify owner-only Draft detail behavior, Admin pagination boundaries/page sizes, remaining-capacity display, and no secret/participant data in logs or source.
- [ ] Record unresolved partial items honestly; do not claim performance, accessibility, concurrency, or deployed return-to-login behavior without evidence.
