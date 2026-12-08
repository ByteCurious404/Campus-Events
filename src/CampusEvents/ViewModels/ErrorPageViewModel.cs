namespace CampusEvents.ViewModels;

public class ErrorPageViewModel
{
    public string Title { get; set; } = "Invalid Request";

    public string Message { get; set; } = "The request could not be processed.";

    public string? ReturnUrl { get; set; }

    public string ReturnLabel { get; set; } = "Return to Events";
}
