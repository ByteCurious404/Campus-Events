using CampusEvents.Data;
using CampusEvents.Models;
using CampusEvents.Security;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using System.Text.RegularExpressions;

namespace CampusEvents.Tests;

public class EventsHttpTests
{
    [Fact]
    public async Task Public_catalog_shows_only_published_upcoming_events()
    {
        using var factory = new CemsWebApplicationFactory();
        using var client = factory.CreateClient();
        var (categoryId, _) = await factory.InitializeDatabaseAsync();

        using var response = await client.GetAsync("/Events?categoryId=" + categoryId);
        var html = await response.Content.ReadAsStringAsync();

        Assert.Equal(System.Net.HttpStatusCode.OK, response.StatusCode);
        Assert.Contains("Research Showcase", html);
        Assert.DoesNotContain("Private Draft Event", html);
        Assert.DoesNotContain("Cancelled Showcase", html);
    }

    [Fact]
    public async Task Explicit_invalid_page_size_returns_http_400()
    {
        using var factory = new CemsWebApplicationFactory();
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/Events?pageSize=7");
        var html = await response.Content.ReadAsStringAsync();

        Assert.Equal(System.Net.HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("Invalid Page Size", html);
    }

    [Fact]
    public async Task Public_pagination_preserves_active_search_and_category()
    {
        using var factory = new CemsWebApplicationFactory();
        using var client = factory.CreateClient();
        var (categoryId, _) = await factory.InitializeDatabaseAsync();

        using var response = await client.GetAsync(
            $"/Events?search=Catalog&categoryId={categoryId}&pageSize=10&page=2");
        var html = await response.Content.ReadAsStringAsync();

        Assert.Equal(System.Net.HttpStatusCode.OK, response.StatusCode);
        Assert.Contains("Page 2 of 2", html);
        Assert.Contains("Catalog Sample 11", html);
        Assert.Contains(">First</a>", html);
        Assert.Contains("search=Catalog", html);
        Assert.Contains($"categoryId={categoryId}", html);
    }

    [Fact]
    public async Task Anonymous_users_are_challenged_for_organizer_and_administrator_routes()
    {
        using var factory = new CemsWebApplicationFactory();
        using var client = factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            AllowAutoRedirect = false
        });

        using var organizerResponse = await client.GetAsync("/Events/Manage");
        using var administratorResponse = await client.GetAsync("/Admin/Events");

        Assert.Equal(System.Net.HttpStatusCode.Redirect, organizerResponse.StatusCode);
        Assert.StartsWith("/Account/Login", organizerResponse.Headers.Location!.AbsolutePath);
        Assert.Equal(System.Net.HttpStatusCode.Redirect, administratorResponse.StatusCode);
        Assert.StartsWith("/Account/Login", administratorResponse.Headers.Location!.AbsolutePath);
    }

    [Fact]
    public async Task Identity_login_grants_access_to_the_seeded_organizer_workflow()
    {
        using var factory = new CemsWebApplicationFactory();
        using var client = factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            AllowAutoRedirect = false
        });
        await factory.InitializeDatabaseAsync();

        using var loginResponse = await SignInAsync(
            client, "organizer@example.test", "TestPassword123", "https://example.invalid");
        using var manageResponse = await client.GetAsync("/Events/Manage");
        var manageHtml = await manageResponse.Content.ReadAsStringAsync();

        Assert.Equal(System.Net.HttpStatusCode.Redirect, loginResponse.StatusCode);
        Assert.DoesNotContain("example.invalid", loginResponse.Headers.Location!.OriginalString);
        Assert.Equal(System.Net.HttpStatusCode.OK, manageResponse.StatusCode);
        Assert.Contains("Research Showcase", manageHtml);
    }

    [Fact]
    public async Task Organizer_create_form_saves_a_server_owned_draft()
    {
        using var factory = new CemsWebApplicationFactory();
        using var client = factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            AllowAutoRedirect = false
        });
        var (categoryId, _) = await factory.InitializeDatabaseAsync();
        using var loginResponse = await SignInAsync(client, "organizer@example.test", "TestPassword123");
        using var createPage = await client.GetAsync("/Events/Create");
        var createHtml = await createPage.Content.ReadAsStringAsync();
        var token = ExtractAntiForgeryToken(createHtml);

        using var createResponse = await client.PostAsync("/Events/Create", new FormUrlEncodedContent(
            new Dictionary<string, string>
            {
                ["Title"] = "Organizer Created Draft",
                ["Description"] = "A valid draft event description.",
                ["Location"] = "Campus Auditorium",
                ["CategoryId"] = categoryId.ToString(),
                ["StartDateTime"] = "2026-12-30T10:00",
                ["EndDateTime"] = "2026-12-30T11:00",
                ["Capacity"] = "15",
                ["__RequestVerificationToken"] = token
            }));

        using var scope = factory.Services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var createdEvent = await context.Events.SingleAsync(item => item.Title == "Organizer Created Draft");

        Assert.Equal(System.Net.HttpStatusCode.OK, createPage.StatusCode);
        Assert.Contains("Academic", createHtml);
        Assert.Equal(System.Net.HttpStatusCode.Redirect, createResponse.StatusCode);
        Assert.Equal("http-organizer", createdEvent.OrganizerId);
        Assert.Equal(EventStatus.Draft, createdEvent.Status);
    }

    [Fact]
    public async Task Administrator_can_cancel_an_event_but_cannot_read_its_roster_without_organizer_role()
    {
        using var factory = new CemsWebApplicationFactory();
        using var client = factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            AllowAutoRedirect = false
        });
        await factory.InitializeDatabaseAsync();
        await factory.CreateAdministratorAsync();
        using var loginResponse = await SignInAsync(
            client, "administrator@example.test", "AdminPassword123");
        var eventId = await factory.GetEventIdAsync("Research Showcase");

        using var oversightPage = await client.GetAsync("/Admin/Events?pageSize=25");
        var oversightHtml = await oversightPage.Content.ReadAsStringAsync();
        var token = ExtractAntiForgeryToken(oversightHtml);
        using var cancelResponse = await client.PostAsync(
            $"/Admin/CancelEvent?id={eventId}&page=1&pageSize=25",
            new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["__RequestVerificationToken"] = token
            }));
        using var rosterResponse = await client.GetAsync($"/Events/Registrations/{eventId}");
        using var categoryPage = await client.GetAsync("/AdminCategories/Index");
        var categoryHtml = await categoryPage.Content.ReadAsStringAsync();
        using var createCategoryPage = await client.GetAsync("/AdminCategories/Create");
        var categoryFormHtml = await createCategoryPage.Content.ReadAsStringAsync();
        var categoryToken = ExtractAntiForgeryToken(categoryFormHtml);
        using var duplicateCategoryResponse = await client.PostAsync(
            "/AdminCategories/Create",
            new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["Name"] = "aCADEMIC",
                ["__RequestVerificationToken"] = categoryToken
            }));
        var duplicateCategoryHtml = await duplicateCategoryResponse.Content.ReadAsStringAsync();

        using var scope = factory.Services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var eventItem = await context.Events.SingleAsync(item => item.Id == eventId);

        Assert.Equal(System.Net.HttpStatusCode.Redirect, loginResponse.StatusCode);
        Assert.Equal(System.Net.HttpStatusCode.OK, oversightPage.StatusCode);
        Assert.Contains("Cancelled Showcase", oversightHtml);
        Assert.Contains("Private Draft Event", oversightHtml);
        Assert.Equal(EventStatus.Cancelled, eventItem.Status);
        Assert.Equal(System.Net.HttpStatusCode.Redirect, cancelResponse.StatusCode);
        Assert.Equal(System.Net.HttpStatusCode.Redirect, rosterResponse.StatusCode);
        Assert.StartsWith("/Account/AccessDenied", rosterResponse.Headers.Location!.AbsolutePath);
        Assert.Equal(System.Net.HttpStatusCode.OK, categoryPage.StatusCode);
        Assert.Contains("Academic", categoryHtml);
        Assert.Equal(System.Net.HttpStatusCode.OK, duplicateCategoryResponse.StatusCode);
        Assert.Contains("already exists", duplicateCategoryHtml);
    }

    [Fact]
    public async Task Account_registration_creates_a_participant_without_elevated_roles()
    {
        using var factory = new CemsWebApplicationFactory();
        using var client = factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            AllowAutoRedirect = false
        });
        await factory.InitializeDatabaseAsync();

        using var registerPage = await client.GetAsync("/Account/Register");
        var registerHtml = await registerPage.Content.ReadAsStringAsync();
        var token = ExtractAntiForgeryToken(registerHtml);
        using var registerResponse = await client.PostAsync("/Account/Register", new FormUrlEncodedContent(
            new Dictionary<string, string>
            {
                ["DisplayName"] = "New Participant",
                ["Email"] = "participant@example.test",
                ["Password"] = "ParticipantPass123",
                ["ConfirmPassword"] = "ParticipantPass123",
                ["__RequestVerificationToken"] = token
            }));

        using var scope = factory.Services.CreateScope();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var participant = await userManager.FindByEmailAsync("participant@example.test");

        Assert.Equal(System.Net.HttpStatusCode.Redirect, registerResponse.StatusCode);
        Assert.NotNull(participant);
        Assert.False(await userManager.IsInRoleAsync(participant, RoleNames.Organizer));
        Assert.False(await userManager.IsInRoleAsync(participant, RoleNames.Administrator));
    }

    [Fact]
    public async Task Cancelled_event_remains_directly_viewable_and_unavailable_for_registration()
    {
        using var factory = new CemsWebApplicationFactory();
        using var client = factory.CreateClient();
        var (_, cancelledEventId) = await factory.InitializeDatabaseAsync();

        using var response = await client.GetAsync($"/Events/Details/{cancelledEventId}");
        var html = await response.Content.ReadAsStringAsync();

        Assert.Equal(System.Net.HttpStatusCode.OK, response.StatusCode);
        Assert.Contains("This event has been cancelled.", html);
        Assert.DoesNotContain("Register for event", html);
    }

    private static string ExtractAntiForgeryToken(string html)
    {
        var input = Regex.Match(
            html, "<input[^>]*name=\"__RequestVerificationToken\"[^>]*>", RegexOptions.IgnoreCase);
        Assert.True(input.Success, "The sign-in form must include an anti-forgery token.");
        var value = Regex.Match(input.Value, "value=\"([^\"]+)\"", RegexOptions.IgnoreCase);
        Assert.True(value.Success, "The anti-forgery field must include a value.");
        return value.Groups[1].Value;
    }

    private static async Task<HttpResponseMessage> SignInAsync(
        HttpClient client,
        string email,
        string password,
        string? returnUrl = null)
    {
        using var loginPage = await client.GetAsync("/Account/Login");
        var loginHtml = await loginPage.Content.ReadAsStringAsync();
        var form = new Dictionary<string, string>
        {
            ["Email"] = email,
            ["Password"] = password,
            ["RememberMe"] = "false",
            ["__RequestVerificationToken"] = ExtractAntiForgeryToken(loginHtml)
        };
        if (returnUrl is not null)
        {
            form["ReturnUrl"] = returnUrl;
        }

        return await client.PostAsync("/Account/Login", new FormUrlEncodedContent(form));
    }

    private sealed class CemsWebApplicationFactory : WebApplicationFactory<Program>
    {
        private readonly SqliteConnection _connection = new("Data Source=:memory:");
        private bool _initialized;
        private (int CategoryId, int CancelledEventId) _seededIds;

        static CemsWebApplicationFactory()
        {
            Environment.SetEnvironmentVariable("CampusEvents__TimeZoneId", "UTC");
        }

        public CemsWebApplicationFactory()
        {
            _connection.Open();
        }

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment("Production");
            builder.ConfigureAppConfiguration((_, configuration) =>
                configuration.AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["CampusEvents:TimeZoneId"] = "UTC"
                }));
            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<DbContextOptions<ApplicationDbContext>>();
                services.RemoveAll<IDbContextOptionsConfiguration<ApplicationDbContext>>();
                services.RemoveAll<ApplicationDbContext>();
                services.AddDbContext<ApplicationDbContext>(options => options.UseSqlite(_connection));
                services.RemoveAll<TimeProvider>();
                services.AddSingleton<TimeProvider>(new TestTimeProvider());
            });
        }

        public async Task<(int CategoryId, int CancelledEventId)> InitializeDatabaseAsync()
        {
            if (_initialized)
            {
                return _seededIds;
            }

            using var scope = Services.CreateScope();
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            await context.Database.EnsureCreatedAsync();
            var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
            var organizer = new ApplicationUser
            {
                Id = "http-organizer",
                UserName = "organizer@example.test",
                Email = "organizer@example.test",
                DisplayName = "Event Organizer"
            };
            var createUserResult = await userManager.CreateAsync(organizer, "TestPassword123");
            Assert.True(createUserResult.Succeeded);
            var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>();
            var createRoleResult = await roleManager.CreateAsync(new IdentityRole(RoleNames.Organizer));
            Assert.True(createRoleResult.Succeeded);
            var addRoleResult = await userManager.AddToRoleAsync(organizer, RoleNames.Organizer);
            Assert.True(addRoleResult.Succeeded);
            var category = new Category { Name = "Academic", NormalizedName = "ACADEMIC" };
            context.Categories.Add(category);
            var upcoming = new DateTime(2026, 12, 18, 12, 0, 0);
            var cancelled = new Event
            {
                Title = "Cancelled Showcase",
                Description = "Cancelled events remain available by direct link.",
                Location = "Science Center",
                StartDateTime = upcoming.AddDays(2),
                EndDateTime = upcoming.AddDays(2).AddHours(1),
                Capacity = 10,
                Status = EventStatus.Cancelled,
                CreatedAt = upcoming.AddDays(-1),
                Category = category,
                Organizer = organizer
            };
            context.Events.AddRange(
                new Event
                {
                    Title = "Research Showcase",
                    Description = "A public research event.",
                    Location = "Science Center",
                    StartDateTime = upcoming,
                    EndDateTime = upcoming.AddHours(1),
                    Capacity = 25,
                    Status = EventStatus.Published,
                    CreatedAt = upcoming.AddDays(-1),
                    Category = category,
                    Organizer = organizer
                },
                new Event
                {
                    Title = "Private Draft Event",
                    Description = "This draft is not public.",
                    Location = "Office",
                    StartDateTime = upcoming.AddDays(1),
                    EndDateTime = upcoming.AddDays(1).AddHours(1),
                    Capacity = 10,
                    Status = EventStatus.Draft,
                    CreatedAt = upcoming.AddDays(-1),
                    Category = category,
                    Organizer = organizer
                },
                cancelled);
            for (var index = 1; index <= 11; index++)
            {
                var start = upcoming.AddDays(index + 2);
                context.Events.Add(new Event
                {
                    Title = $"Catalog Sample {index:00}",
                    Description = "A public catalog pagination sample.",
                    Location = "Campus Hall",
                    StartDateTime = start,
                    EndDateTime = start.AddHours(1),
                    Capacity = 25,
                    Status = EventStatus.Published,
                    CreatedAt = upcoming.AddDays(-1),
                    Category = category,
                    Organizer = organizer
                });
            }
            await context.SaveChangesAsync();
            _initialized = true;
            _seededIds = (category.Id, cancelled.Id);
            return _seededIds;
        }

        public async Task CreateAdministratorAsync()
        {
            using var scope = Services.CreateScope();
            var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
            var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>();
            var adminRoleResult = await roleManager.CreateAsync(new IdentityRole(RoleNames.Administrator));
            Assert.True(adminRoleResult.Succeeded);
            var administrator = new ApplicationUser
            {
                Id = "http-administrator",
                UserName = "administrator@example.test",
                Email = "administrator@example.test",
                DisplayName = "Event Administrator"
            };
            var createResult = await userManager.CreateAsync(administrator, "AdminPassword123");
            Assert.True(createResult.Succeeded);
            var addRoleResult = await userManager.AddToRoleAsync(administrator, RoleNames.Administrator);
            Assert.True(addRoleResult.Succeeded);
        }

        public async Task<int> GetEventIdAsync(string title)
        {
            using var scope = Services.CreateScope();
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            return await context.Events.Where(item => item.Title == title)
                .Select(item => item.Id)
                .SingleAsync();
        }

        protected override void Dispose(bool disposing)
        {
            base.Dispose(disposing);
            if (disposing)
            {
                _connection.Dispose();
            }
        }

        private sealed class TestTimeProvider : TimeProvider
        {
            public override DateTimeOffset GetUtcNow() =>
                new(2026, 12, 8, 16, 0, 0, TimeSpan.Zero);

            public override TimeZoneInfo LocalTimeZone => TimeZoneInfo.Utc;
        }

    }
}
