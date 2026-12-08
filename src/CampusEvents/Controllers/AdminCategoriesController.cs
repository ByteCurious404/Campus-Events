using CampusEvents.Data;
using CampusEvents.Models;
using CampusEvents.Security;
using CampusEvents.ViewModels;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CampusEvents.Controllers;

[Authorize(Roles = RoleNames.Administrator)]
public class AdminCategoriesController : Controller
{
    private readonly ApplicationDbContext _context;

    public AdminCategoriesController(ApplicationDbContext context)
    {
        _context = context;
    }

    [HttpGet]
    public async Task<IActionResult> Index()
    {
        var categories = await _context.Categories.AsNoTracking()
            .OrderBy(category => category.Name)
            .ToListAsync();
        return View(categories);
    }

    [HttpGet]
    public IActionResult Create() => View(new CategoryInputModel());

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Create(CategoryInputModel model)
    {
        var normalizedName = Normalize(model.Name);
        if (await _context.Categories.AnyAsync(category => category.NormalizedName == normalizedName))
        {
            ModelState.AddModelError(nameof(model.Name), "A category with this name already exists.");
        }

        if (!ModelState.IsValid)
        {
            return View(model);
        }

        _context.Categories.Add(new Category { Name = model.Name.Trim(), NormalizedName = normalizedName });
        await _context.SaveChangesAsync();
        TempData["StatusMessage"] = "Category created.";
        return RedirectToAction(nameof(Index));
    }

    [HttpGet]
    public async Task<IActionResult> Edit(int id)
    {
        var category = await _context.Categories.AsNoTracking()
            .SingleOrDefaultAsync(item => item.Id == id);
        return category is null
            ? NotFound()
            : View(new CategoryInputModel { Id = category.Id, Name = category.Name });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Edit(int id, CategoryInputModel model)
    {
        if (id != model.Id)
        {
            return NotFound();
        }

        var category = await _context.Categories.SingleOrDefaultAsync(item => item.Id == id);
        if (category is null)
        {
            return NotFound();
        }

        var normalizedName = Normalize(model.Name);
        if (await _context.Categories.AnyAsync(item =>
                item.Id != id && item.NormalizedName == normalizedName))
        {
            ModelState.AddModelError(nameof(model.Name), "A category with this name already exists.");
        }

        if (!ModelState.IsValid)
        {
            return View(model);
        }

        category.Name = model.Name.Trim();
        category.NormalizedName = normalizedName;
        await _context.SaveChangesAsync();
        TempData["StatusMessage"] = "Category updated.";
        return RedirectToAction(nameof(Index));
    }

    [HttpGet]
    public async Task<IActionResult> Delete(int id)
    {
        var category = await _context.Categories.AsNoTracking()
            .SingleOrDefaultAsync(item => item.Id == id);
        if (category is null)
        {
            return NotFound();
        }

        return View(new CategoryDeleteViewModel
        {
            Id = category.Id,
            Name = category.Name,
            HasEvents = await _context.Events.AnyAsync(item => item.CategoryId == id)
        });
    }

    [HttpPost, ActionName("Delete")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> DeleteConfirmed(int id)
    {
        var category = await _context.Categories.SingleOrDefaultAsync(item => item.Id == id);
        if (category is null)
        {
            return NotFound();
        }

        if (await _context.Events.AnyAsync(item => item.CategoryId == id))
        {
            TempData["ErrorMessage"] = "A category used by an Event cannot be deleted.";
            return RedirectToAction(nameof(Index));
        }

        _context.Categories.Remove(category);
        await _context.SaveChangesAsync();
        TempData["StatusMessage"] = "Category deleted.";
        return RedirectToAction(nameof(Index));
    }

    private static string Normalize(string? value) => (value ?? string.Empty).Trim().ToUpperInvariant();
}
