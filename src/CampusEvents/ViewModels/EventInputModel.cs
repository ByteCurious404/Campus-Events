using System.ComponentModel.DataAnnotations;

namespace CampusEvents.ViewModels;

public class EventInputModel : IValidatableObject
{
    [Required]
    [StringLength(120, MinimumLength = 3)]
    public string Title { get; set; } = string.Empty;

    [Required]
    [StringLength(4000, MinimumLength = 10)]
    public string Description { get; set; } = string.Empty;

    [Required]
    [StringLength(200, MinimumLength = 2)]
    public string Location { get; set; } = string.Empty;

    [Required]
    [Display(Name = "Start date and time")]
    public DateTime? StartDateTime { get; set; }

    [Required]
    [Display(Name = "End date and time")]
    public DateTime? EndDateTime { get; set; }

    [Range(1, 100000)]
    public int Capacity { get; set; } = 1;

    [Range(1, int.MaxValue)]
    [Display(Name = "Category")]
    public int CategoryId { get; set; }

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (StartDateTime.HasValue && EndDateTime.HasValue &&
            StartDateTime.Value >= EndDateTime.Value)
        {
            yield return new ValidationResult(
                "The end date and time must be after the start date and time.",
                new[] { nameof(EndDateTime) });
        }
    }
}
