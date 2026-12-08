using CampusEvents.Data;
using CampusEvents.Models;
using CampusEvents.Security;
using CampusEvents.Services;
using CampusEvents.ViewModels;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CampusEvents.Controllers;

[Authorize(Roles = RoleNames.Administrator)]
public class AdminController : Controller
{
    private const int DefaultPageSize = 10;
    private static readonly int[] AllowedPageSizes = { 10, 25, 50 };
    private readonly ApplicationDbContext _context;
    private readonly TimeProvider _timeProvider;
    private readonly ILogger<AdminController> _logger;

    public AdminController(
        ApplicationDbContext context,
        TimeProvider timeProvider,
        ILogger<AdminController> logger)
    {
        _context = context;
        _timeProvider = timeProvider;
        _logger = logger;
    }

    [HttpGet]
    public IActionResult Index() => View();

    [HttpGet]
    public async Task<IActionResult> Events(int? page, int? pageSize)
    {
        if (Request.Query.ContainsKey(nameof(pageSize)) &&
            (!pageSize.HasValue || !AllowedPageSizes.Contains(pageSize.Value)))
        {
            return BadRequestPage(
                "Invalid Page Size",
                "Choose a page size of 10, 25, or 50.",
                Url.Action(nameof(Events), "Admin"),
                "Return to Administrator Event Oversight");
        }

        var selectedPageSize = pageSize.GetValueOrDefault(DefaultPageSize);
        var query = _context.Events.AsNoTracking();
        var totalCount = await query.CountAsync();
        var totalPages = (int)Math.Ceiling(totalCount / (double)selectedPageSize);
        var currentPage = Math.Max(1, page.GetValueOrDefault(1));
        currentPage = totalPages == 0 ? 1 : Math.Min(currentPage, totalPages);
        var offset = ((long)currentPage - 1) * selectedPageSize;
        if (offset > int.MaxValue)
        {
            return BadRequestPage(
                "Page Range Unavailable",
                "Choose an earlier page in Administrator Event Oversight.",
                Url.Action(nameof(Events), "Admin"),
                "Return to Administrator Event Oversight");
        }

        var events = await query
            .Include(item => item.Category)
            .Include(item => item.Organizer)
            .OrderBy(item => item.StartDateTime)
            .ThenBy(item => item.Id)
            .Skip((int)offset)
            .Take(selectedPageSize)
            .ToListAsync();

        return View(new AdminEventsViewModel
        {
            Events = events,
            TotalCount = totalCount,
            CurrentPage = currentPage,
            PageSize = selectedPageSize,
            TotalPages = totalPages,
            PageSizeOptions = AllowedPageSizes
        });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> CancelEvent(int id, int? page, int? pageSize)
    {
        var returnPage = Math.Max(1, page.GetValueOrDefault(1));
        var returnPageSize = pageSize.HasValue && AllowedPageSizes.Contains(pageSize.Value)
            ? pageSize.Value
            : DefaultPageSize;
        var returnRoute = new { page = returnPage, pageSize = returnPageSize };

        await using var transaction = await _context.Database.BeginTransactionAsync();
        var eventItem = await EventWriteLock.LoadAsync(_context, id);
        if (eventItem is null)
        {
            await transaction.RollbackAsync();
            return NotFound();
        }

        if (eventItem.Status != EventStatus.Published)
        {
            await transaction.RollbackAsync();
            TempData["ErrorMessage"] = "Only a Published Event can be cancelled.";
            return RedirectToAction(nameof(Events), returnRoute);
        }

        if (eventItem.StartDateTime <= _timeProvider.GetLocalNow().DateTime)
        {
            await transaction.RollbackAsync();
            TempData["ErrorMessage"] = "A Published Event can be cancelled only before it starts.";
            return RedirectToAction(nameof(Events), returnRoute);
        }

        eventItem.Status = EventStatus.Cancelled;
        await _context.SaveChangesAsync();
        await transaction.CommitAsync();
        _logger.LogInformation(
            "Security action {Action} by {ActorId} on Event/{TargetId}: {Outcome}; trace {TraceId}",
            "AdministratorEventCancellation",
            User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value,
            eventItem.Id,
            "Succeeded",
            HttpContext.TraceIdentifier);
        TempData["StatusMessage"] = $"{eventItem.Title} was cancelled by an Administrator.";
        return RedirectToAction(nameof(Events), returnRoute);
    }

    private IActionResult BadRequestPage(string title, string message, string? returnUrl, string returnLabel)
    {
        Response.StatusCode = StatusCodes.Status400BadRequest;
        return View("BadRequest", new ErrorPageViewModel
        {
            Title = title,
            Message = message,
            ReturnUrl = returnUrl,
            ReturnLabel = returnLabel
        });
    }
}
