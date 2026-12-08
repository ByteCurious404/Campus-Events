using CampusEvents.Models;
using Microsoft.EntityFrameworkCore;

namespace CampusEvents.Data;

public static class DevelopmentDataInitializer
{
    public static async Task InitializeAsync(
        ApplicationDbContext context,
        IConfiguration configuration,
        TimeProvider timeProvider)
    {
        if (!await context.Categories.AnyAsync())
        {
            context.Categories.AddRange(
                new Category { Name = "Academic", NormalizedName = "ACADEMIC" },
                new Category { Name = "Arts & Culture", NormalizedName = "ARTS & CULTURE" },
                new Category { Name = "Career", NormalizedName = "CAREER" },
                new Category { Name = "Wellness", NormalizedName = "WELLNESS" });
            await context.SaveChangesAsync();
        }

        if (await context.Events.AnyAsync())
        {
            return;
        }

        var organizerEmail = configuration["SeedAccounts:Organizer:Email"];
        if (string.IsNullOrWhiteSpace(organizerEmail))
        {
            return;
        }

        var organizer = await context.Users.SingleOrDefaultAsync(user => user.Email == organizerEmail);
        if (organizer is null)
        {
            return;
        }

        var categories = await context.Categories.OrderBy(item => item.Id).ToListAsync();
        var start = timeProvider.GetLocalNow().DateTime.Date.AddDays(2).AddHours(10);
        var samples = new[]
        {
            ("Research Showcase", "Student and faculty research presentations.", "Science Center"),
            ("Campus Arts Evening", "An evening of student performances and exhibits.", "Performing Arts Hall"),
            ("Career Conversation", "Meet alumni working across local industries.", "Student Union"),
            ("Wellness Walk", "A guided walk with campus wellness staff.", "Main Quad"),
            ("Study Skills Workshop", "Practical strategies for planning a successful semester.", "Library Room 204")
        };

        for (var index = 0; index < samples.Length; index++)
        {
            var sample = samples[index];
            var eventStart = start.AddDays(index);
            context.Events.Add(new Event
            {
                Title = sample.Item1,
                Description = sample.Item2,
                Location = sample.Item3,
                StartDateTime = eventStart,
                EndDateTime = eventStart.AddHours(1),
                Capacity = 40,
                Status = EventStatus.Published,
                CreatedAt = timeProvider.GetLocalNow().DateTime,
                CategoryId = categories[index % categories.Count].Id,
                OrganizerId = organizer.Id
            });
        }

        await context.SaveChangesAsync();
    }
}
