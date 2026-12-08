using CampusEvents.Models;

namespace CampusEvents.ViewModels;

public class EventDetailsViewModel
{
    public Event Event { get; set; } = null!;

    public int CurrentRegistrationCount { get; set; }

    public int RemainingCapacity => Math.Max(0, Event.Capacity - CurrentRegistrationCount);

    public bool IsRegistered { get; set; }

    public bool CanRegister { get; set; }
}
