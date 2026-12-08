using CampusEvents.Models;
using CampusEvents.Security;
using Microsoft.AspNetCore.Identity;

namespace CampusEvents.Data;

public static class IdentitySeedData
{
    public static async Task InitializeAsync(IServiceProvider services, IConfiguration configuration)
    {
        using var scope = services.CreateScope();
        var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();

        foreach (var roleName in new[] { RoleNames.Organizer, RoleNames.Administrator })
        {
            if (!await roleManager.RoleExistsAsync(roleName))
            {
                var result = await roleManager.CreateAsync(new IdentityRole(roleName));
                EnsureSucceeded(result, $"creating the {roleName} role");
            }
        }

        await SeedAccountAsync(userManager, configuration, "Organizer", RoleNames.Organizer);
        await SeedAccountAsync(userManager, configuration, "Administrator", RoleNames.Administrator);
    }

    private static async Task SeedAccountAsync(
        UserManager<ApplicationUser> userManager,
        IConfiguration configuration,
        string accountName,
        string roleName)
    {
        var email = configuration[$"SeedAccounts:{accountName}:Email"];
        var password = configuration[$"SeedAccounts:{accountName}:Password"];
        if (string.IsNullOrWhiteSpace(email) && string.IsNullOrWhiteSpace(password))
        {
            return;
        }

        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password))
        {
            throw new InvalidOperationException(
                $"Both SeedAccounts:{accountName}:Email and SeedAccounts:{accountName}:Password must be configured together.");
        }

        var user = await userManager.FindByEmailAsync(email);
        if (user is null)
        {
            user = new ApplicationUser
            {
                UserName = email,
                Email = email,
                EmailConfirmed = true,
                DisplayName = accountName
            };
            var createResult = await userManager.CreateAsync(user, password);
            EnsureSucceeded(createResult, $"creating the configured {accountName} account");
        }

        if (!await userManager.IsInRoleAsync(user, roleName))
        {
            var roleResult = await userManager.AddToRoleAsync(user, roleName);
            EnsureSucceeded(roleResult, $"assigning the {roleName} role");
        }
    }

    private static void EnsureSucceeded(IdentityResult result, string operation)
    {
        if (!result.Succeeded)
        {
            throw new InvalidOperationException(
                $"Identity failed while {operation}: {string.Join("; ", result.Errors.Select(error => error.Code))}");
        }
    }
}
