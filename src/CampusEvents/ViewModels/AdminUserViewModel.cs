namespace CampusEvents.ViewModels;

public class AdminUserViewModel
{
    public IReadOnlyList<ManagedUserViewModel> Users { get; set; } = Array.Empty<ManagedUserViewModel>();
}

public class ManagedUserViewModel
{
    public string Id { get; set; } = string.Empty;

    public string DisplayName { get; set; } = string.Empty;

    public string Email { get; set; } = string.Empty;

    public bool IsOrganizer { get; set; }
}
