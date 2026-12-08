using CampusEvents.Models;
using CampusEvents.Security;
using CampusEvents.ViewModels;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CampusEvents.Controllers;

[Authorize(Roles = RoleNames.Administrator)]
public class AdminUsersController : Controller
{
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly ILogger<AdminUsersController> _logger;

    public AdminUsersController(
        UserManager<ApplicationUser> userManager,
        ILogger<AdminUsersController> logger)
    {
        _userManager = userManager;
        _logger = logger;
    }

    [HttpGet]
    public async Task<IActionResult> Index()
    {
        var users = await _userManager.Users.AsNoTracking()
            .OrderBy(user => user.DisplayName)
            .ToListAsync();
        var viewModels = new List<ManagedUserViewModel>();
        foreach (var user in users)
        {
            viewModels.Add(new ManagedUserViewModel
            {
                Id = user.Id,
                DisplayName = user.DisplayName,
                Email = user.Email ?? string.Empty,
                IsOrganizer = await _userManager.IsInRoleAsync(user, RoleNames.Organizer)
            });
        }

        return View(new AdminUserViewModel { Users = viewModels });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> SetOrganizer(string id, bool enabled)
    {
        var user = await _userManager.FindByIdAsync(id);
        if (user is null)
        {
            return NotFound();
        }

        var isOrganizer = await _userManager.IsInRoleAsync(user, RoleNames.Organizer);
        if (enabled && !isOrganizer)
        {
            var result = await _userManager.AddToRoleAsync(user, RoleNames.Organizer);
            if (!result.Succeeded)
            {
                return IdentityFailure(result);
            }

            LogRoleAction("OrganizerGrant", user.Id);
        }
        else if (!enabled && isOrganizer)
        {
            var result = await _userManager.RemoveFromRoleAsync(user, RoleNames.Organizer);
            if (!result.Succeeded)
            {
                return IdentityFailure(result);
            }

            LogRoleAction("OrganizerRemoval", user.Id);
        }

        TempData["StatusMessage"] = "Organizer access updated.";
        return RedirectToAction(nameof(Index));
    }

    private void LogRoleAction(string action, string targetId)
    {
        _logger.LogInformation(
            "Security action {Action} by {ActorId} on User/{TargetId}: {Outcome}; trace {TraceId}",
            action,
            _userManager.GetUserId(User),
            targetId,
            "Succeeded",
            HttpContext.TraceIdentifier);
    }

    private IActionResult IdentityFailure(IdentityResult result)
    {
        _logger.LogError("Organizer role update failed with codes {ErrorCodes}; trace {TraceId}",
            string.Join(",", result.Errors.Select(error => error.Code)),
            HttpContext.TraceIdentifier);
        TempData["ErrorMessage"] = "Organizer access could not be updated.";
        return RedirectToAction(nameof(Index));
    }
}
