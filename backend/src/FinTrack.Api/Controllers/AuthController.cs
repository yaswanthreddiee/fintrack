using FinTrack.Api.Security;
using FinTrack.Application.Common;
using FinTrack.Application.DTOs;
using FinTrack.Domain.Entities;
using FinTrack.Domain.Enums;
using FinTrack.Infrastructure.Persistence;
using FinTrack.Infrastructure.Security;
using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace FinTrack.Api.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    private readonly FinTrackDbContext _db;
    private readonly IPasswordHasher<Staff> _hasher;
    private readonly IJwtTokenService _jwt;
    private readonly ICurrentUserAccessor _actor;
    private readonly IValidator<LoginRequest> _loginValidator;

    public AuthController(
        FinTrackDbContext db,
        IPasswordHasher<Staff> hasher,
        IJwtTokenService jwt,
        ICurrentUserAccessor actor,
        IValidator<LoginRequest> loginValidator)
    {
        _db = db;
        _hasher = hasher;
        _jwt = jwt;
        _actor = actor;
        _loginValidator = loginValidator;
    }

    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting("AuthRateLimit")]
    public async Task<ActionResult<AuthResponse>> Login([FromBody] LoginRequest req, CancellationToken ct)
    {
        await _loginValidator.ValidateAndThrowAsync(req, ct);
        var identifier = req.Identifier.Trim().ToLowerInvariant();

        var staff = await _db.Staff
            .Include(s => s.Role)
                .ThenInclude(r => r.RolePermissions)
                    .ThenInclude(rp => rp.Permission)
            .FirstOrDefaultAsync(s => s.Email == identifier || s.Username == identifier, ct);

        if (staff == null)
            throw new UnauthorizedAppException("Invalid staff credentials.");

        if (staff.Status != StaffStatuses.Active)
            throw new ForbiddenException("This staff account is deactivated. Contact a Super Admin.");

        var verify = _hasher.VerifyHashedPassword(staff, staff.PasswordHash, req.Password);
        if (verify == PasswordVerificationResult.Failed)
            throw new UnauthorizedAppException("Invalid staff credentials.");

        if (verify == PasswordVerificationResult.SuccessRehashNeeded)
            staff.PasswordHash = _hasher.HashPassword(staff, req.Password);

        var perms = staff.Role.RolePermissions.Select(rp => rp.Permission.Code).ToList();
        var (accessToken, expiresAt) = _jwt.GenerateAccessToken(staff, perms);
        var rawRefresh = _jwt.GenerateRefreshToken();

        _db.RefreshTokens.Add(new RefreshToken
        {
            StaffId = staff.Id,
            TokenHash = _jwt.HashToken(rawRefresh),
            ExpiresAt = DateTime.UtcNow.AddDays(_jwt.RefreshTokenDays),
            CreatedByIp = HttpContext.Connection.RemoteIpAddress?.ToString(),
        });

        staff.LastLoginAt = DateTime.UtcNow;
        staff.UpdatedAt = DateTime.UtcNow;

        _db.AuditLogs.Add(new AuditLog
        {
            StaffId = staff.Id,
            StaffName = staff.FullName,
            StaffRole = staff.Role.Name,
            Action = "Logged In",
            Module = "Auth",
            RecordReference = staff.StaffCode,
            Description = $"Staff {staff.Username} signed in successfully.",
            IpAddress = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        });

        await _db.SaveChangesAsync(ct);

        return Ok(new AuthResponse(MapStaff(staff), accessToken, rawRefresh, expiresAt));
    }

    [HttpPost("refresh")]
    [AllowAnonymous]
    [EnableRateLimiting("AuthRateLimit")]
    public async Task<ActionResult<AuthResponse>> Refresh([FromBody] RefreshTokenRequest req, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.RefreshToken))
            throw new UnauthorizedAppException("Refresh token is required.");

        var hash = _jwt.HashToken(req.RefreshToken);
        var stored = await _db.RefreshTokens
            .Include(t => t.Staff)
                .ThenInclude(s => s.Role)
                    .ThenInclude(r => r.RolePermissions)
                        .ThenInclude(rp => rp.Permission)
            .FirstOrDefaultAsync(t => t.TokenHash == hash, ct);

        if (stored == null || !stored.IsActive || stored.Staff.Status != StaffStatuses.Active)
            throw new UnauthorizedAppException("Refresh token is invalid or expired.");

        // Rotate refresh token
        var newRawRefresh = _jwt.GenerateRefreshToken();
        var newHash = _jwt.HashToken(newRawRefresh);
        stored.RevokedAt = DateTime.UtcNow;
        stored.ReplacedByTokenHash = newHash;

        _db.RefreshTokens.Add(new RefreshToken
        {
            StaffId = stored.StaffId,
            TokenHash = newHash,
            ExpiresAt = DateTime.UtcNow.AddDays(_jwt.RefreshTokenDays),
            CreatedByIp = HttpContext.Connection.RemoteIpAddress?.ToString(),
        });

        var perms = stored.Staff.Role.RolePermissions.Select(rp => rp.Permission.Code).ToList();
        var (accessToken, expiresAt) = _jwt.GenerateAccessToken(stored.Staff, perms);
        await _db.SaveChangesAsync(ct);

        return Ok(new AuthResponse(MapStaff(stored.Staff), accessToken, newRawRefresh, expiresAt));
    }

    [HttpPost("logout")]
    [Authorize]
    public async Task<IActionResult> Logout([FromBody] RefreshTokenRequest? req, CancellationToken ct)
    {
        if (!string.IsNullOrWhiteSpace(req?.RefreshToken))
        {
            var hash = _jwt.HashToken(req.RefreshToken);
            var stored = await _db.RefreshTokens.FirstOrDefaultAsync(t => t.TokenHash == hash && t.StaffId == _actor.StaffId, ct);
            if (stored != null && stored.RevokedAt == null)
            {
                stored.RevokedAt = DateTime.UtcNow;
            }
        }
        AuditHelper.AddLog(_db, _actor, "Logged Out", "Auth", _actor.StaffId.ToString(), "Staff signed out.");
        await _db.SaveChangesAsync(ct);
        return NoContent();
    }

    [HttpGet("me")]
    [Authorize]
    public async Task<ActionResult<StaffDto>> Me(CancellationToken ct)
    {
        var staff = await _db.Staff.Include(s => s.Role).FirstOrDefaultAsync(s => s.Id == _actor.StaffId, ct);
        if (staff == null) throw new UnauthorizedAppException("Staff session not found.");
        return Ok(MapStaff(staff));
    }

    private static StaffDto MapStaff(Staff s) => new(
        s.Id.ToString(), s.StaffCode, s.FullName, s.Email, s.Username, s.MobileNumber,
        s.Role.Name, s.Department, s.Status,
        s.LastLoginAt?.ToString("O") ?? string.Empty,
        s.CreatedAt.ToString("O")
    );
}
