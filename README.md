# Campus Events Management System (CEMS)

CEMS includes the original ASP.NET Core MVC/Razor implementation and a Netlify-compatible React/TypeScript adaptation. **The selected deployment path is Netlify with PostgreSQL**, using `netlify-app/`; Netlify does not run the ASP.NET Core server.

## Repository layout

- `CampusEvents.slnx`: solution file
- `src/CampusEvents/`: MVC application, Identity, EF Core data model, and SQL Server migrations
- `tests/CampusEvents.Tests/`: focused xUnit tests using isolated SQLite databases
- `docs/Project1-Traceability.md`: requirements and verification record
- `docs/Production-Readiness.md`: deployment and data-protection decisions
- `docs/Operations-SOP.md`: release procedure
- `docs/Recovery-and-Incident-Response.md`: recovery guidance

The original .NET UI uses Razor and project-owned CSS; the Netlify version uses React and project-owned CSS. Neither requires Bootstrap or jQuery.

## Selected deployment stack: Netlify + PostgreSQL

The selected deployable version is `netlify-app/`, a React/TypeScript frontend and Netlify Functions API backed by managed PostgreSQL. It requires Node.js 22.18 or newer. Follow [`netlify-app/README.md`](./netlify-app/README.md) to provision the database, apply its schema, configure protected Netlify variables, and deploy. To run its local checks:

```powershell
cd netlify-app
npm ci
npm test
npm run build
```

The Netlify production site is live at [campus-events-dsj7.netlify.app](https://campus-events-dsj7.netlify.app). It uses the Neon PostgreSQL project `morning-truth-97691410`; the schema and least-privilege runtime role are configured, and the production Functions variables are protected in Netlify. Deploy Previews remain private. The live catalog currently has no events. Register the first Administrator account and follow the database role-promotion step in `netlify-app/README.md` before using administrator or organizer workflows.

## Original ASP.NET Core lesson implementation

This implementation remains available in `src/CampusEvents/` and is a separate .NET/SQL Server deployment path; it is not hosted by Netlify.

- .NET 10 SDK
- SQL Server Express LocalDB on Windows, or an instructor-approved SQL Server endpoint
- EF Core SQL Server/Identity/Design packages 10.0.13 and the repository-pinned `dotnet-ef` 10.0.13 tool (`dotnet tool restore`)

LocalDB is the default Development connection. This environment requires the approved application time zone to be configured; do not infer it from the developer machine. Initialize user secrets (already initialized for this project) and set:

```powershell
dotnet user-secrets set "CampusEvents:TimeZoneId" "<institution-approved time-zone ID>" --project src\CampusEvents
dotnet user-secrets set "SeedAccounts:Organizer:Email" "<development-organizer-email>" --project src\CampusEvents
dotnet user-secrets set "SeedAccounts:Organizer:Password" "<development-only-password>" --project src\CampusEvents
dotnet user-secrets set "SeedAccounts:Administrator:Email" "<development-administrator-email>" --project src\CampusEvents
dotnet user-secrets set "SeedAccounts:Administrator:Password" "<different-development-only-password>" --project src\CampusEvents
```

For a remote Development SQL Server, also set `ConnectionStrings:DefaultConnection` in user secrets. Never commit passwords or connection strings. The configured zone is used for event eligibility and schedule validation; local times that are ambiguous or do not exist during daylight-saving transitions are rejected.

## Database and application

Apply the reviewed SQL Server migration before first startup. From the solution root:

```powershell
dotnet tool restore
dotnet ef migrations list --project src\CampusEvents --startup-project src\CampusEvents
dotnet ef database update --project src\CampusEvents --startup-project src\CampusEvents
dotnet run --project src\CampusEvents
```

Open the HTTPS URL printed by the application. In Development, the application creates Organizer and Administrator roles, provisions accounts only when their user-secret settings are present, adds sample categories, and creates five sample events for the configured Organizer. It does not create or migrate the database automatically.

## Automated tests

```powershell
dotnet test tests\CampusEvents.Tests\CampusEvents.Tests.csproj
dotnet build CampusEvents.slnx --configuration Release
dotnet package list --project src\CampusEvents --vulnerable --include-transitive
```

SQLite-backed tests provide portable verification of relational constraints and sequential registration outcomes. They do not prove SQL Server lock behavior; final-seat interleaving and production SQL checks remain deployment verification tasks.

## Roles, error handling, and quality checks

Participants can register for eligible events and manage their own current registrations. Organizer actions are owner-scoped. Administrator-only workflows manage organizer access, categories, and event oversight. A dual-role Organizer/Administrator can read other organizers' rosters; an Administrator without Organizer access cannot. All mutations require authenticated server authorization and anti-forgery validation.

Unexpected production failures return neutral responses. Request diagnostics record method, path, and response status without request/response bodies or headers. Login and registration requests are rate limited. Review the traceability and readiness documents before a real release.

## Release and deployment

The GitHub Actions CI workflow tests and builds both implementations. The selected Netlify/PostgreSQL route is deployed; see [`netlify-app/README.md`](./netlify-app/README.md) and [`docs/Operations-SOP.md`](./docs/Operations-SOP.md) for administration and operational checks. The first Administrator role must be granted by an authorized database operator after registration.

Production acceptance still requires approved privacy/retention and backup/recovery ownership, confirmation of region/cost, first-Administrator provisioning, and live account and concurrent-capacity verification. The original .NET application remains available in `src/CampusEvents/` for the lesson-based SQL Server implementation.
