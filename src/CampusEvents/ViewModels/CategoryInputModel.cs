using System.ComponentModel.DataAnnotations;

namespace CampusEvents.ViewModels;

public class CategoryInputModel
{
    public int Id { get; set; }

    [Required]
    [StringLength(80, MinimumLength = 2)]
    [RegularExpression(@"^[\p{L}\p{N}][\p{L}\p{N} &'-]*$",
        ErrorMessage = "Use letters, numbers, spaces, ampersands, apostrophes, or hyphens.")]
    public string Name { get; set; } = string.Empty;
}

public class CategoryDeleteViewModel
{
    public int Id { get; set; }

    public string Name { get; set; } = string.Empty;

    public bool HasEvents { get; set; }
}
