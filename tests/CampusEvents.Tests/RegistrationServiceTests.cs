using CampusEvents.Data;
using CampusEvents.Models;
using CampusEvents.Services;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace CampusEvents.Tests;

public class RegistrationServiceTests
{
    [Fact]
    public async Task TryRegisterAsync_enforces_duplicate_and_capacity_limits()
    {
        await using var connection = await OpenDatabaseAsync();
        var options = CreateOptions(connection);
        await using var context = new ApplicationDbContext(options);
        await context.Database.EnsureCreatedAsync();
        var clock = new FixedTimeProvider();
        var eventItem = await SeedAsync(context, clock, capacity: 1);
        var service = new RegistrationService(context, clock);

        var first = await service.TryRegisterAsync("participant-1", eventItem.Id);
        var duplicate = await service.TryRegisterAsync("participant-1", eventItem.Id);
        var full = await service.TryRegisterAsync("participant-2", eventItem.Id);

        Assert.Equal(RegistrationAttemptStatus.Success, first);
        Assert.Equal(RegistrationAttemptStatus.Duplicate, duplicate);
        Assert.Equal(RegistrationAttemptStatus.Full, full);
        Assert.Equal(1, await context.Registrations.CountAsync(item => item.EventId == eventItem.Id));
    }

    [Fact]
    public async Task TryRegisterAsync_rejects_missing_draft_and_started_events()
    {
        await using var connection = await OpenDatabaseAsync();
        var options = CreateOptions(connection);
        await using var context = new ApplicationDbContext(options);
        await context.Database.EnsureCreatedAsync();
        var clock = new FixedTimeProvider();
        var future = clock.GetLocalNow().DateTime.AddHours(2);
        var organizer = new ApplicationUser
        {
            Id = "organizer",
            UserName = "organizer@example.test",
            NormalizedUserName = "ORGANIZER@EXAMPLE.TEST",
            Email = "organizer@example.test",
            NormalizedEmail = "ORGANIZER@EXAMPLE.TEST",
            DisplayName = "Organizer"
        };
        var participant = NewUser("participant-1");
        var category = new Category { Name = "Academic", NormalizedName = "ACADEMIC" };
        context.Users.AddRange(organizer, participant);
        context.Categories.Add(category);
        var draft = NewEvent("Draft Event", EventStatus.Draft, future, category, organizer, 5);
        var started = NewEvent("Started Event", EventStatus.Published,
            clock.GetLocalNow().DateTime, category, organizer, 5);
        context.Events.AddRange(draft, started);
        await context.SaveChangesAsync();
        var service = new RegistrationService(context, clock);

        var missing = await service.TryRegisterAsync(participant.Id, int.MaxValue);
        var draftResult = await service.TryRegisterAsync(participant.Id, draft.Id);
        var startedResult = await service.TryRegisterAsync(participant.Id, started.Id);

        Assert.Equal(RegistrationAttemptStatus.EventNotFound, missing);
        Assert.Equal(RegistrationAttemptStatus.Unavailable, draftResult);
        Assert.Equal(RegistrationAttemptStatus.Unavailable, startedResult);
        Assert.Empty(await context.Registrations.ToListAsync());
    }

    [Fact]
    public async Task Database_rejects_case_insensitive_duplicate_category_names()
    {
        await using var connection = await OpenDatabaseAsync();
        var options = CreateOptions(connection);
        await using var context = new ApplicationDbContext(options);
        await context.Database.EnsureCreatedAsync();
        context.Categories.Add(new Category { Name = "Academic", NormalizedName = "ACADEMIC" });
        await context.SaveChangesAsync();

        context.Categories.Add(new Category { Name = "ACADEMIC", NormalizedName = "ACADEMIC" });

        await Assert.ThrowsAsync<DbUpdateException>(() => context.SaveChangesAsync());
    }

    [Fact]
    public void Schedule_times_reject_daylight_saving_gaps_and_repeated_times()
    {
        var timeZone = TimeZoneInfo.FindSystemTimeZoneById("America/New_York");

        Assert.False(ApplicationTimeRules.IsValidLocalScheduleTime(
            new DateTime(2026, 3, 8, 2, 30, 0), timeZone));
        Assert.False(ApplicationTimeRules.IsValidLocalScheduleTime(
            new DateTime(2026, 11, 1, 1, 30, 0), timeZone));
        Assert.True(ApplicationTimeRules.IsValidLocalScheduleTime(
            new DateTime(2026, 5, 1, 10, 0, 0), timeZone));
    }

    private static async Task<SqliteConnection> OpenDatabaseAsync()
    {
        var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        return connection;
    }

    private static DbContextOptions<ApplicationDbContext> CreateOptions(SqliteConnection connection) =>
        new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseSqlite(connection)
            .Options;

    private static async Task<Event> SeedAsync(
        ApplicationDbContext context,
        TimeProvider clock,
        int capacity)
    {
        var organizer = new ApplicationUser
        {
            Id = "organizer",
            UserName = "organizer@example.test",
            NormalizedUserName = "ORGANIZER@EXAMPLE.TEST",
            Email = "organizer@example.test",
            NormalizedEmail = "ORGANIZER@EXAMPLE.TEST",
            DisplayName = "Organizer"
        };
        context.Users.AddRange(organizer, NewUser("participant-1"), NewUser("participant-2"));
        var category = new Category { Name = "Academic", NormalizedName = "ACADEMIC" };
        context.Categories.Add(category);
        var eventItem = NewEvent(
            "Capacity Test",
            EventStatus.Published,
            clock.GetLocalNow().DateTime.AddHours(2),
            category,
            organizer,
            capacity);
        context.Events.Add(eventItem);
        await context.SaveChangesAsync();
        return eventItem;
    }

    private static ApplicationUser NewUser(string id) => new()
    {
        Id = id,
        UserName = $"{id}@example.test",
        NormalizedUserName = $"{id.ToUpperInvariant()}@EXAMPLE.TEST",
        Email = $"{id}@example.test",
        NormalizedEmail = $"{id.ToUpperInvariant()}@EXAMPLE.TEST",
        DisplayName = id
    };

    private static Event NewEvent(
        string title,
        EventStatus status,
        DateTime start,
        Category category,
        ApplicationUser organizer,
        int capacity) => new()
        {
            Title = title,
            Description = "A description for this event.",
            Location = "Campus Hall",
            StartDateTime = start,
            EndDateTime = start.AddHours(1),
            Capacity = capacity,
            Status = status,
            CreatedAt = start.AddDays(-1),
            Category = category,
            Organizer = organizer
        };

    private sealed class FixedTimeProvider : TimeProvider
    {
        private readonly DateTimeOffset _now = new(2026, 12, 8, 16, 0, 0, TimeSpan.Zero);

        public override DateTimeOffset GetUtcNow() => _now;

        public override TimeZoneInfo LocalTimeZone => TimeZoneInfo.Utc;
    }
}
