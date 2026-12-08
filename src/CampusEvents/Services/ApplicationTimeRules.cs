namespace CampusEvents.Services;

public static class ApplicationTimeRules
{
    public static bool IsValidLocalScheduleTime(DateTime value, TimeZoneInfo timeZone)
    {
        return !timeZone.IsInvalidTime(value) && !timeZone.IsAmbiguousTime(value);
    }
}
