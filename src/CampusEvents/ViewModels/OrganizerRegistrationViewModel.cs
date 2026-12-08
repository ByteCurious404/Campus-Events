namespace CampusEvents.ViewModels;

public class OrganizerRegistrationViewModel
{
    public int EventId { get; set; }

    public string EventTitle { get; set; } = string.Empty;

    public int Capacity { get; set; }

    public IReadOnlyList<ParticipantRegistrationViewModel> Participants { get; set; } =
        Array.Empty<ParticipantRegistrationViewModel>();
}

public class ParticipantRegistrationViewModel
{
    public string DisplayName { get; set; } = string.Empty;

    public string Email { get; set; } = string.Empty;

    public DateTime RegisteredAt { get; set; }
}
