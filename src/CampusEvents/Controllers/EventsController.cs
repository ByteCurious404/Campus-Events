using CampusEvents.Data;
using CampusEvents.Models;
using CampusEvents.Security;
using CampusEvents.Services;
using CampusEvents.ViewModels;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CampusEvents.Controllers;

public class EventsController : Controller
{
    private const int DefaultPageSize = 10;
    private static readonly int[] AllowedPageSizes = { 10, 25, 50 };
    private readonly ApplicationDbContext _context;
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly TimeProvider _timeProvider;
    private readonly ILogger<EventsController> _logger;

    public EventsController(
        ApplicationDbContext context,
        UserManager<ApplicationUser> userManager,
        TimeProvider timeProvider,
        ILogger<EventsController> logger)
    {
        _context = context;
        _userManager = userManager;
        _timeProvider = timeProvider;
        _logger = logger;
    }

    [HttpGet]
    public async Task<IActionResult> Index(string? search, int? categoryId, int? page, int? pageSize)
    {
        if (Request.Query.ContainsKey(nameof(pageSize)) &&
            (!pageSize.HasValue || !AllowedPageSizes.Contains(pageSize.Value)))
        {
            return BadRequestPage(
                "Invalid Page Size",
                "Choose a page size of 10, 25, or 50.",
                Url.Action(nameof(Index), "Events"),
                "Return to Events");
        }

        var normalizedSearch = search?.Trim();
        if (normalizedSearch?.Length > 100)
        {
            return BadRequestPage(
                "Search Is Too Long",
                "Search text must be 100 characters or fewer.",
                Url.Action(nameof(Index), "Events"),
                "Return to Events");
        }

        var selectedPageSize = pageSize.GetValueOrDefault(DefaultPageSize);
        var now = _timeProvider.GetLocalNow().DateTime;
        var query = _context.Events.AsNoTracking()
            .Where(item => item.Status == EventStatus.Published && item.StartDateTime > now);
        if (!string.IsNullOrWhiteSpace(normalizedSearch))
        {
            query = query.Where(item =>
                item.Title.Contains(normalizedSearch) || item.Location.Contains(normalizedSearch));
        }

        if (categoryId.HasValue)
        {
            query = query.Where(item => item.CategoryId == categoryId.Value);
        }

        var totalCount = await query.CountAsync();
        var totalPages = (int)Math.Ceiling(totalCount / (double)selectedPageSize);
        var currentPage = Math.Max(1, page.GetValueOrDefault(1));
        currentPage = totalPages == 0 ? 1 : Math.Min(currentPage, totalPages);
        var offset = ((long)currentPage - 1) * selectedPageSize;
        if (offset > int.MaxValue)
        {
            return BadRequestPage(
                "Page Range Unavailable",
                "Choose an earlier page in the event results.",
                Url.Action(nameof(Index), "Events"),
                "Return to Events");
        }

        var events = await query
            .Include(item => item.Category)
            .Include(item => item.Organizer)
            .OrderBy(item => item.StartDateTime)
            .ThenBy(item => item.Id)
            .Skip((int)offset)
            .Take(selectedPageSize)
            .ToListAsync();

        return View(new EventSearchViewModel
        {
            Events = events,
            Categories = await _context.Categories.AsNoTracking().OrderBy(item => item.Name).ToListAsync(),
            SearchTerm = normalizedSearch,
            CategoryId = categoryId,
            CurrentPage = currentPage,
            PageSize = selectedPageSize,
            TotalCount = totalCount,
            TotalPages = totalPages,
            PageSizeOptions = AllowedPageSizes
        });
    }

    [HttpGet]
    public async Task<IActionResult> Details(int id)
    {
        var eventItem = await _context.Events.AsNoTracking()
            .Include(item => item.Category)
            .Include(item => item.Organizer)
            .SingleOrDefaultAsync(item => item.Id == id);
        if (eventItem is null || eventItem.Status == EventStatus.Draft)
        {
            return NotFound();
        }

        var registrationCount = await _context.Registrations.CountAsync(item => item.EventId == id);
        var currentUserId = _userManager.GetUserId(User);
        var isRegistered = currentUserId is not null &&
            await _context.Registrations.AnyAsync(item => item.EventId == id && item.UserId == currentUserId);
        var canRegister = eventItem.Status == EventStatus.Published &&
            eventItem.StartDateTime > _timeProvider.GetLocalNow().DateTime &&
            registrationCount < eventItem.Capacity &&
            !isRegistered;

        return View(new EventDetailsViewModel
        {
            Event = eventItem,
            CurrentRegistrationCount = registrationCount,
            IsRegistered = isRegistered,
            CanRegister = canRegister
        });
    }

    [Authorize(Roles = RoleNames.Organizer)]
    [HttpGet]
    public async Task<IActionResult> Manage()
    {
        var organizer = await _userManager.GetUserAsync(User);
        if (organizer is null)
        {
            return Challenge();
        }

        var events = await _context.Events.AsNoTracking()
            .Where(item => item.OrganizerId == organizer.Id)
            .Include(item => item.Category)
            .Include(item => item.Registrations)
            .OrderBy(item => item.StartDateTime)
            .ThenBy(item => item.Id)
            .ToListAsync();
        return View(events);
    }

    [Authorize(Roles = RoleNames.Organizer)]
    [HttpGet]
    public async Task<IActionResult> Create()
    {
        await PopulateCategoriesAsync();
        return View(new EventInputModel());
    }

    [Authorize(Roles = RoleNames.Organizer)]
    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Create(EventInputModel model)
    {
        var organizer = await _userManager.GetUserAsync(User);
        if (organizer is null)
        {
            return Challenge();
        }

        if (!await _context.Categories.AnyAsync(category => category.Id == model.CategoryId))
        {
            ModelState.AddModelError(nameof(model.CategoryId), "Select an existing category.");
        }
        ValidateScheduleTime(model.StartDateTime, nameof(model.StartDateTime));
        ValidateScheduleTime(model.EndDateTime, nameof(model.EndDateTime));

        if (!ModelState.IsValid)
        {
            await PopulateCategoriesAsync();
            return View(model);
        }

        var eventItem = new Event
        {
            Title = model.Title.Trim(),
            Description = model.Description.Trim(),
            Location = model.Location.Trim(),
            StartDateTime = model.StartDateTime!.Value,
            EndDateTime = model.EndDateTime!.Value,
            Capacity = model.Capacity,
            CategoryId = model.CategoryId,
            OrganizerId = organizer.Id,
            CreatedAt = _timeProvider.GetLocalNow().DateTime,
            Status = EventStatus.Draft
        };
        _context.Events.Add(eventItem);
        await _context.SaveChangesAsync();
        TempData["StatusMessage"] = "Draft Event created.";
        return RedirectToAction(nameof(Manage));
    }

    [Authorize(Roles = RoleNames.Organizer)]
    [HttpGet]
    public async Task<IActionResult> Edit(int id)
    {
        var eventItem = await LoadOwnedEventAsync(id);
        if (eventItem is null)
        {
            return EventNotFound();
        }

        if (eventItem.Status == EventStatus.Cancelled)
        {
            return EventNotEditable();
        }

        await PopulateCategoriesAsync();
        return View(new EventInputModel
        {
            Title = eventItem.Title,
            Description = eventItem.Description,
            Location = eventItem.Location,
            StartDateTime = eventItem.StartDateTime,
            EndDateTime = eventItem.EndDateTime,
            Capacity = eventItem.Capacity,
            CategoryId = eventItem.CategoryId
        });
    }

    [Authorize(Roles = RoleNames.Organizer)]
    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Edit(int id, EventInputModel model)
    {
        var organizer = await _userManager.GetUserAsync(User);
        if (organizer is null)
        {
            return Challenge();
        }

        await using var transaction = await _context.Database.BeginTransactionAsync();
        var eventItem = await LoadOwnedEventForUpdateAsync(id, organizer.Id);
        if (eventItem is null)
        {
            await transaction.RollbackAsync();
            return EventNotFound();
        }

        if (eventItem.Status == EventStatus.Cancelled)
        {
            await transaction.RollbackAsync();
            return EventNotEditable();
        }

        if (!await _context.Categories.AnyAsync(category => category.Id == model.CategoryId))
        {
            ModelState.AddModelError(nameof(model.CategoryId), "Select an existing category.");
        }
        ValidateScheduleTime(model.StartDateTime, nameof(model.StartDateTime));
        ValidateScheduleTime(model.EndDateTime, nameof(model.EndDateTime));

        var registrationCount = await _context.Registrations.CountAsync(item => item.EventId == id);
        if (model.Capacity < registrationCount)
        {
            ModelState.AddModelError(nameof(model.Capacity),
                $"Capacity cannot be lower than the {registrationCount} current registrations.");
        }

        if (!ModelState.IsValid)
        {
            await transaction.RollbackAsync();
            await PopulateCategoriesAsync();
            return View(model);
        }

        eventItem.Title = model.Title.Trim();
        eventItem.Description = model.Description.Trim();
        eventItem.Location = model.Location.Trim();
        eventItem.StartDateTime = model.StartDateTime!.Value;
        eventItem.EndDateTime = model.EndDateTime!.Value;
        eventItem.Capacity = model.Capacity;
        eventItem.CategoryId = model.CategoryId;
        await _context.SaveChangesAsync();
        await transaction.CommitAsync();
        TempData["StatusMessage"] = "Event changes saved.";
        return RedirectToAction(nameof(Manage));
    }

    [Authorize(Roles = RoleNames.Organizer)]
    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Publish(int id)
    {
        var organizer = await _userManager.GetUserAsync(User);
        if (organizer is null)
        {
            return Challenge();
        }

        await using var transaction = await _context.Database.BeginTransactionAsync();
        var eventItem = await EventWriteLock.LoadAsync(_context, id);
        if (eventItem is null || eventItem.OrganizerId != organizer.Id)
        {
            await transaction.RollbackAsync();
            return EventNotFound();
        }

        if (eventItem.Status != EventStatus.Draft)
        {
            await transaction.RollbackAsync();
            TempData["ErrorMessage"] = "Only a Draft Event can be published.";
            return RedirectToAction(nameof(Manage));
        }

        if (eventItem.StartDateTime <= _timeProvider.GetLocalNow().DateTime)
        {
            await transaction.RollbackAsync();
            TempData["ErrorMessage"] = "A Draft Event can be published only before its start date and time.";
            return RedirectToAction(nameof(Manage));
        }

        eventItem.Status = EventStatus.Published;
        await _context.SaveChangesAsync();
        await transaction.CommitAsync();
        TempData["StatusMessage"] = $"{eventItem.Title} was published.";
        return RedirectToAction(nameof(Manage));
    }

    [Authorize(Roles = RoleNames.Organizer)]
    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Cancel(int id)
    {
        var organizer = await _userManager.GetUserAsync(User);
        if (organizer is null)
        {
            return Challenge();
        }

        await using var transaction = await _context.Database.BeginTransactionAsync();
        var eventItem = await EventWriteLock.LoadAsync(_context, id);
        if (eventItem is null || eventItem.OrganizerId != organizer.Id)
        {
            await transaction.RollbackAsync();
            return EventNotFound();
        }

        if (eventItem.Status != EventStatus.Published ||
            eventItem.StartDateTime <= _timeProvider.GetLocalNow().DateTime)
        {
            await transaction.RollbackAsync();
            TempData["ErrorMessage"] = "Only a Published Event that has not started can be cancelled.";
            return RedirectToAction(nameof(Manage));
        }

        eventItem.Status = EventStatus.Cancelled;
        await _context.SaveChangesAsync();
        await transaction.CommitAsync();
        TempData["StatusMessage"] = $"{eventItem.Title} was cancelled.";
        return RedirectToAction(nameof(Manage));
    }

    [Authorize(Roles = RoleNames.Organizer)]
    [HttpGet]
    public async Task<IActionResult> Delete(int id)
    {
        var eventItem = await LoadOwnedEventAsync(id);
        if (eventItem is null)
        {
            return EventNotFound();
        }

        if (eventItem.Status != EventStatus.Draft ||
            await _context.Registrations.AnyAsync(item => item.EventId == id))
        {
            return EventNotEditable();
        }

        return View(eventItem);
    }

    [Authorize(Roles = RoleNames.Organizer)]
    [HttpPost, ActionName("Delete")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> DeleteConfirmed(int id)
    {
        var organizer = await _userManager.GetUserAsync(User);
        if (organizer is null)
        {
            return Challenge();
        }

        await using var transaction = await _context.Database.BeginTransactionAsync();
        var eventItem = await LoadOwnedEventForUpdateAsync(id, organizer.Id);
        if (eventItem is null)
        {
            await transaction.RollbackAsync();
            return EventNotFound();
        }

        if (eventItem.Status != EventStatus.Draft ||
            await _context.Registrations.AnyAsync(item => item.EventId == id))
        {
            await transaction.RollbackAsync();
            return EventNotEditable();
        }

        _context.Events.Remove(eventItem);
        await _context.SaveChangesAsync();
        await transaction.CommitAsync();
        TempData["StatusMessage"] = "Draft Event deleted.";
        return RedirectToAction(nameof(Manage));
    }

    [Authorize(Roles = RoleNames.Organizer)]
    [HttpGet]
    public async Task<IActionResult> Registrations(int id)
    {
        var organizer = await _userManager.GetUserAsync(User);
        if (organizer is null)
        {
            return Challenge();
        }

        var eventItem = await _context.Events.AsNoTracking()
            .SingleOrDefaultAsync(item => item.Id == id);
        if (eventItem is null)
        {
            return NotFound();
        }

        var isOwner = eventItem.OrganizerId == organizer.Id;
        if (!isOwner && !User.IsInRole(RoleNames.Administrator))
        {
            return NotFound();
        }
        if (!isOwner)
        {
            _logger.LogInformation(
                "Security action {Action} by {ActorId} on Event/{TargetId}: {Outcome}; trace {TraceId}",
                "ForeignEventRosterRead",
                organizer.Id,
                eventItem.Id,
                "Succeeded",
                HttpContext.TraceIdentifier);
        }

        var participants = await _context.Registrations.AsNoTracking()
            .Where(item => item.EventId == id)
            .OrderBy(item => item.CreatedAt)
            .ThenBy(item => item.Id)
            .Select(item => new ParticipantRegistrationViewModel
            {
                DisplayName = item.User.DisplayName,
                Email = item.User.Email!,
                RegisteredAt = item.CreatedAt
            })
            .ToListAsync();
        return View(new OrganizerRegistrationViewModel
        {
            EventId = eventItem.Id,
            EventTitle = eventItem.Title,
            Capacity = eventItem.Capacity,
            Participants = participants
        });
    }

    private async Task<Event?> LoadOwnedEventAsync(int id)
    {
        var organizerId = _userManager.GetUserId(User);
        if (organizerId is null)
        {
            return null;
        }

        return await _context.Events.Include(item => item.Category)
            .SingleOrDefaultAsync(item => item.Id == id && item.OrganizerId == organizerId);
    }

    private async Task<Event?> LoadOwnedEventForUpdateAsync(int id, string organizerId)
    {
        var eventItem = await EventWriteLock.LoadAsync(_context, id);
        return eventItem?.OrganizerId == organizerId ? eventItem : null;
    }

    private async Task PopulateCategoriesAsync()
    {
        ViewBag.Categories = await _context.Categories.AsNoTracking()
            .OrderBy(category => category.Name)
            .ToListAsync();
    }

    private void ValidateScheduleTime(DateTime? value, string propertyName)
    {
        if (value.HasValue && !ApplicationTimeRules.IsValidLocalScheduleTime(
                value.Value, _timeProvider.LocalTimeZone))
        {
            ModelState.AddModelError(propertyName,
                "Choose a local time that occurs exactly once in the configured application time zone.");
        }
    }

    private IActionResult EventNotFound() => NotFound();

    private IActionResult EventNotEditable()
    {
        TempData["ErrorMessage"] = "This Event is no longer eligible for that action.";
        return RedirectToAction(nameof(Manage));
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
