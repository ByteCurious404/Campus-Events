# CEMS Project 1 Traceability and Acceptance Record

## Status legend

- **Implemented** — application behavior is present in the repository.
- **Verified locally** — a listed automated check passed in the current environment.
- **Blocked** — external policy, database, or host evidence is still required.

Do not treat an implementation or SQLite test as proof of production or SQL Server behavior.

## Requirements and current evidence

| Requirement area | Implementation | Evidence / status |
|---|---|---|
| Public published/upcoming catalog, search, category filter, bounded pagination, details | `EventsController`, `EventSearchViewModel`, Events views | Implemented; browser and SQL Server query checks pending |
| Account registration, login, logout, Identity roles, protected access | `AccountController`, Identity configuration, role seeding | Implemented; account/role HTTP verification pending |
| Organizer-owned Draft creation and eligible editing | `EventsController`, `EventInputModel` | Implemented; automated HTTP ownership and validation coverage pending |
| Event publish/cancel/delete lifecycle | `EventsController`, `EventWriteLock` | Implemented; SQL Server concurrent-writer verification pending |
| Participant registration, capacity, duplicate prevention, cancellation | `RegistrationService`, `RegistrationsController`, relational unique index | Implemented; SQLite sequential service tests verified; SQL Server final-seat interleaving blocked |
| Organizer registration rosters and dual-role exception | `EventsController.Registrations` | Implemented; authorization HTTP verification pending |
| Administrator oversight, Organizer role management, categories | `AdminController`, `AdminUsersController`, `AdminCategoriesController` | Implemented; HTTP acceptance tests pending |
| Unexpected error response, rate limiting, minimal request logging | `Program.cs`, `HomeController` | Implemented; production-host behavior pending |
| Relational schema and SQL Server migrations | `ApplicationDbContext`, `Migrations/` | Migration generation included; apply only to an authorized Development database |
| Application time-zone and daylight-saving schedule checks | `ConfiguredTimeProvider`, `ApplicationTimeRules` | DST gap/repeated-time unit test included; institutional policy approval blocked |
| Cloud deployment, database network, runtime/migration identities, recovery | docs and CI artifact | Blocked: no approved environment or credentials provided |

## Automated evidence

Run from the solution root:

```powershell
dotnet test tests\CampusEvents.Tests\CampusEvents.Tests.csproj
dotnet build CampusEvents.slnx --configuration Release
dotnet package list --project src\CampusEvents --vulnerable --include-transitive
```

The test database uses an in-memory SQLite connection per test. It exercises relational constraints and service decisions but not SQL Server-specific `UPDLOCK, HOLDLOCK` behavior. Before claiming final-seat reliability, test two independent SQL Server sessions against the same Event and confirm that no more than `Capacity` registrations commit.

## Selected Netlify/PostgreSQL deployment path

`netlify-app/` provides a separate React/TypeScript client, Netlify Functions API, and PostgreSQL schema for deployment to Netlify. It preserves the catalog, account, organizer, participant, and administrator workflows. The PostgreSQL `try_register_for_event` function locks the event row before checking capacity and inserting a registration. Automated local tests cover time-zone edge cases and API request protections; live PostgreSQL concurrency verification is still required. This adaptation does not replace the original ASP.NET Core lesson implementation.

## Acceptance and release decision

The original .NET implementation remains available for lesson work. The selected Netlify/PostgreSQL release is live at `campus-events-dsj7.netlify.app`; the production configuration and public catalog endpoints were smoke-tested. Production acceptance is still **BLOCKED** pending first-Administrator provisioning, privacy/retention and backup/recovery approvals, final region/cost approval, account-flow tests, and live PostgreSQL capacity-concurrency verification.
