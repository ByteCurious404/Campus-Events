using CampusEvents.Data;
using CampusEvents.Models;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace CampusEvents.Services;

public enum RegistrationAttemptStatus
{
    Success,
    EventNotFound,
    Unavailable,
    Duplicate,
    Full
}

public class RegistrationService
{
    private readonly ApplicationDbContext _context;
    private readonly TimeProvider _timeProvider;

    public RegistrationService(ApplicationDbContext context, TimeProvider timeProvider)
    {
        _context = context;
        _timeProvider = timeProvider;
    }

    public async Task<RegistrationAttemptStatus> TryRegisterAsync(string userId, int eventId)
    {
        await using var transaction = await _context.Database.BeginTransactionAsync();
        var eventItem = await EventWriteLock.LoadAsync(_context, eventId);
        if (eventItem is null)
        {
            await transaction.RollbackAsync();
            return RegistrationAttemptStatus.EventNotFound;
        }

        if (eventItem.Status != EventStatus.Published ||
            eventItem.StartDateTime <= _timeProvider.GetLocalNow().DateTime)
        {
            await transaction.RollbackAsync();
            return RegistrationAttemptStatus.Unavailable;
        }

        var alreadyRegistered = await _context.Registrations
            .AnyAsync(item => item.UserId == userId && item.EventId == eventId);
        if (alreadyRegistered)
        {
            await transaction.RollbackAsync();
            return RegistrationAttemptStatus.Duplicate;
        }

        var currentCount = await _context.Registrations.CountAsync(item => item.EventId == eventId);
        if (currentCount >= eventItem.Capacity)
        {
            await transaction.RollbackAsync();
            return RegistrationAttemptStatus.Full;
        }

        _context.Registrations.Add(new Registration
        {
            UserId = userId,
            EventId = eventId,
            CreatedAt = _timeProvider.GetLocalNow().DateTime
        });

        try
        {
            await _context.SaveChangesAsync();
            await transaction.CommitAsync();
            return RegistrationAttemptStatus.Success;
        }
        catch (DbUpdateException exception) when (IsUniqueRegistrationViolation(exception))
        {
            await transaction.RollbackAsync();
            _context.ChangeTracker.Clear();
            return RegistrationAttemptStatus.Duplicate;
        }
    }

    private static bool IsUniqueRegistrationViolation(DbUpdateException exception)
    {
        return exception.InnerException is SqlException sqlException &&
               (sqlException.Number == 2601 || sqlException.Number == 2627);
    }
}
