using System.Security.Claims;
using System.Text.Json;
using FinTrack.Domain.Entities;
using FinTrack.Infrastructure.Persistence;

namespace FinTrack.Api.Security;

public interface ICurrentUserAccessor
{
    Guid StaffId { get; }
    string FullName { get; }
    string Role { get; }
    string IpAddress { get; }
    bool HasPermission(string permissionCode);
}

public class CurrentUserAccessor : ICurrentUserAccessor
{
    private readonly IHttpContextAccessor _http;

    public CurrentUserAccessor(IHttpContextAccessor http)
    {
        _http = http;
    }

    private ClaimsPrincipal? User => _http.HttpContext?.User;

    public Guid StaffId
    {
        get
        {
            var raw = User?.FindFirstValue(ClaimTypes.NameIdentifier);
            return Guid.TryParse(raw, out var id) ? id : Guid.Empty;
        }
    }

    public string FullName => User?.FindFirstValue(ClaimTypes.Name) ?? "Unknown Staff";
    public string Role => User?.FindFirstValue(ClaimTypes.Role) ?? "Unknown";
    public string IpAddress => _http.HttpContext?.Connection.RemoteIpAddress?.ToString() ?? "unknown";

    public bool HasPermission(string permissionCode) =>
        User?.Claims.Any(c => c.Type == "perm" && c.Value == permissionCode) ?? false;
}

public static class AuditHelper
{
    public static void AddLog(
        FinTrackDbContext db,
        ICurrentUserAccessor actor,
        string action,
        string module,
        string recordReference,
        string description,
        Guid? customerId = null,
        object? previousValue = null,
        object? newValue = null)
    {
        db.AuditLogs.Add(new AuditLog
        {
            StaffId = actor.StaffId == Guid.Empty ? null : actor.StaffId,
            StaffName = actor.FullName,
            StaffRole = actor.Role,
            Action = action,
            Module = module,
            RecordReference = recordReference,
            CustomerId = customerId,
            PreviousValueJson = previousValue == null ? null : JsonSerializer.Serialize(previousValue),
            NewValueJson = newValue == null ? null : JsonSerializer.Serialize(newValue),
            Description = description,
            IpAddress = actor.IpAddress,
            Timestamp = DateTime.UtcNow,
        });
    }
}
