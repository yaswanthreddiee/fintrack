using FinTrack.Api.Security;
using FinTrack.Application.Common;
using FinTrack.Application.DTOs;
using FinTrack.Domain.Entities;
using FinTrack.Domain.Enums;
using FinTrack.Infrastructure.Persistence;
using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FinTrack.Api.Controllers;

[ApiController]
[Route("api/staff")]
[Authorize]
public class StaffController : ControllerBase
{
    private readonly FinTrackDbContext _db;
    private readonly IPasswordHasher<Staff> _hasher;
    private readonly ICurrentUserAccessor _actor;
    private readonly IValidator<CreateStaffRequest> _validator;

    public StaffController(
        FinTrackDbContext db,
        IPasswordHasher<Staff> hasher,
        ICurrentUserAccessor actor,
        IValidator<CreateStaffRequest> validator)
    {
        _db = db;
        _hasher = hasher;
        _actor = actor;
        _validator = validator;
    }

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<StaffDto>>> List(CancellationToken ct)
    {
        var staff = await _db.Staff.Include(s => s.Role).OrderBy(s => s.StaffCode).ToListAsync(ct);
        return Ok(staff.Select(MapStaff).ToList());
    }

    [HttpPost]
    [Authorize(Roles = StaffRoles.SuperAdmin)]
    public async Task<ActionResult<StaffDto>> Create([FromBody] CreateStaffRequest req, CancellationToken ct)
    {
        await _validator.ValidateAndThrowAsync(req, ct);
        var email = req.Email.Trim().ToLowerInvariant();
        var username = req.Username.Trim().ToLowerInvariant();

        if (await _db.Staff.AnyAsync(s => s.Email == email || s.Username == username, ct))
            throw new ConflictException("Staff email or username already exists.");

        var role = await _db.Roles.FirstOrDefaultAsync(r => r.Name == req.Role, ct)
            ?? throw new AppException($"Role '{req.Role}' does not exist.");

        var seq = await _db.Staff.CountAsync(ct) + 1;
        var member = new Staff
        {
            StaffCode = $"STF-{seq:D3}",
            FullName = req.FullName.Trim(),
            Email = email,
            Username = username,
            MobileNumber = req.MobileNumber.Trim(),
            Department = req.Department.Trim(),
            RoleId = role.Id,
            Status = StaffStatuses.Active,
        };
        member.PasswordHash = _hasher.HashPassword(member, req.Password);

        _db.Staff.Add(member);
        AuditHelper.AddLog(_db, _actor, "Created", "Staff", member.StaffCode,
            $"Created staff account {member.Username} ({role.Name})");
        await _db.SaveChangesAsync(ct);

        member.Role = role;
        return Ok(MapStaff(member));
    }

    [HttpPatch("{id:guid}/status")]
    [Authorize(Roles = StaffRoles.SuperAdmin)]
    public async Task<ActionResult<StaffDto>> UpdateStatus(Guid id, [FromBody] UpdateStaffStatusRequest req, CancellationToken ct)
    {
        if (id == _actor.StaffId && req.Status != StaffStatuses.Active)
            throw new ForbiddenException("You cannot deactivate your own active Super Admin account.");

        var member = await _db.Staff.Include(s => s.Role).FirstOrDefaultAsync(s => s.Id == id, ct)
            ?? throw new NotFoundException("Staff member not found.");
        var prev = member.Status;
        member.Status = req.Status;
        member.UpdatedAt = DateTime.UtcNow;
        AuditHelper.AddLog(_db, _actor, "Status Changed", "Staff", member.StaffCode,
            $"Changed staff {member.Username} status from {prev} to {req.Status}");
        await _db.SaveChangesAsync(ct);
        return Ok(MapStaff(member));
    }

    [HttpPatch("{id:guid}/role")]
    [Authorize(Roles = StaffRoles.SuperAdmin)]
    public async Task<ActionResult<StaffDto>> UpdateRole(Guid id, [FromBody] UpdateStaffRoleRequest req, CancellationToken ct)
    {
        if (id == _actor.StaffId)
            throw new ForbiddenException("You cannot modify your own role.");

        var member = await _db.Staff.Include(s => s.Role).FirstOrDefaultAsync(s => s.Id == id, ct)
            ?? throw new NotFoundException("Staff member not found.");
        var role = await _db.Roles.FirstOrDefaultAsync(r => r.Name == req.Role, ct)
            ?? throw new AppException($"Role '{req.Role}' does not exist.");

        var prev = member.Role.Name;
        member.RoleId = role.Id;
        member.UpdatedAt = DateTime.UtcNow;
        AuditHelper.AddLog(_db, _actor, "Updated", "Staff", member.StaffCode,
            $"Changed staff {member.Username} role from {prev} to {role.Name}");
        await _db.SaveChangesAsync(ct);
        member.Role = role;
        return Ok(MapStaff(member));
    }

    private static StaffDto MapStaff(Staff s) => new(
        s.Id.ToString(), s.StaffCode, s.FullName, s.Email, s.Username, s.MobileNumber,
        s.Role.Name, s.Department, s.Status,
        s.LastLoginAt?.ToString("O") ?? "", s.CreatedAt.ToString("O")
    );
}

// Read-only immutable Audit Logs endpoint. No edit/delete endpoints exist by design.
[ApiController]
[Route("api/audit-logs")]
[Authorize(Roles = $"{StaffRoles.SuperAdmin},{StaffRoles.Admin},{StaffRoles.Auditor}")]
public class AuditLogsController : ControllerBase
{
    private readonly FinTrackDbContext _db;

    public AuditLogsController(FinTrackDbContext db) => _db = db;

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<AuditLogDto>>> List(
        [FromQuery] Guid? customerId,
        [FromQuery] string? module,
        [FromQuery] string? action,
        [FromQuery] string? search,
        [FromQuery] int limit = 200,
        CancellationToken ct = default)
    {
        var query = _db.AuditLogs.AsQueryable();
        if (customerId.HasValue) query = query.Where(a => a.CustomerId == customerId.Value);
        if (!string.IsNullOrWhiteSpace(module) && module != "All") query = query.Where(a => a.Module == module);
        if (!string.IsNullOrWhiteSpace(action) && action != "All") query = query.Where(a => a.Action == action);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var q = search.Trim().ToLower();
            query = query.Where(a =>
                a.StaffName.ToLower().Contains(q) ||
                a.RecordReference.ToLower().Contains(q) ||
                a.Description.ToLower().Contains(q) ||
                a.Module.ToLower().Contains(q));
        }

        limit = Math.Clamp(limit, 1, 500);
        var rows = await query.OrderByDescending(a => a.Timestamp).Take(limit)
            .Select(a => new AuditLogDto(
                a.Id.ToString(), a.StaffId.HasValue ? a.StaffId.Value.ToString() : "",
                a.StaffName, a.StaffRole, a.Action, a.Module, a.RecordReference,
                a.CustomerId.HasValue ? a.CustomerId.Value.ToString() : null,
                a.Description, a.IpAddress, a.Timestamp.ToString("O")))
            .ToListAsync(ct);

        return Ok(rows);
    }
}
