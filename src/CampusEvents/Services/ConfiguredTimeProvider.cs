namespace CampusEvents.Services;

public sealed class ConfiguredTimeProvider : TimeProvider
{
    private readonly TimeProvider _source;

    public ConfiguredTimeProvider(TimeProvider source, TimeZoneInfo timeZone)
    {
        _source = source;
        LocalTimeZone = timeZone;
    }

    public override TimeZoneInfo LocalTimeZone { get; }

    public override DateTimeOffset GetUtcNow() => _source.GetUtcNow();
}
