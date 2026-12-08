using CampusEvents.Models;

namespace CampusEvents.ViewModels;

public class EventSearchViewModel
{
    public IReadOnlyList<Event> Events { get; set; } = Array.Empty<Event>();

    public IReadOnlyList<Category> Categories { get; set; } = Array.Empty<Category>();

    public string? SearchTerm { get; set; }

    public int? CategoryId { get; set; }

    public int CurrentPage { get; set; } = 1;

    public int PageSize { get; set; } = 10;

    public int TotalCount { get; set; }

    public int TotalPages { get; set; }

    public IReadOnlyList<int> PageSizeOptions { get; set; } = new[] { 10, 25, 50 };
}
