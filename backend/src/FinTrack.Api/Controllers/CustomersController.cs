using FinTrack.Api.Security;
using FinTrack.Application.Common;
using FinTrack.Application.DTOs;
using FinTrack.Domain.Entities;
using FinTrack.Domain.Enums;
using FinTrack.Infrastructure.Persistence;
using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FinTrack.Api.Controllers;

[ApiController]
[Route("api/customers")]
[Authorize]
public class CustomersController : ControllerBase
{
    private readonly FinTrackDbContext _db;
    private readonly ICurrentUserAccessor _actor;
    private readonly IValidator<CreateCustomerRequest> _createValidator;

    public CustomersController(
        FinTrackDbContext db,
        ICurrentUserAccessor actor,
        IValidator<CreateCustomerRequest> createValidator)
    {
        _db = db;
        _actor = actor;
        _createValidator = createValidator;
    }

    [HttpGet]
    public async Task<ActionResult<PaginatedResult<CustomerListItemDto>>> List(
        [FromQuery] string? search,
        [FromQuery] string? kycStatus,
        [FromQuery] string? status,
        [FromQuery] string sortBy = "createdAt",
        [FromQuery] string sortDir = "desc",
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        CancellationToken ct = default)
    {
        var query = _db.Customers.Include(c => c.AssignedStaff).AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var q = search.Trim().ToLower();
            query = query.Where(c =>
                c.CustomerCode.ToLower().Contains(q) ||
                c.FullName.ToLower().Contains(q) ||
                c.MobileNumber.Contains(q) ||
                (c.AlternateMobileNumber != null && c.AlternateMobileNumber.Contains(q)) ||
                c.City.ToLower().Contains(q));
        }

        if (!string.IsNullOrWhiteSpace(status) && status != "All")
            query = query.Where(c => c.Status == status);

        if (!string.IsNullOrWhiteSpace(kycStatus) && kycStatus != "All")
        {
            query = kycStatus == "Fully Verified"
                ? query.Where(c => c.AadhaarStatus == KycStatuses.Verified && c.PanStatus == KycStatuses.Verified)
                : query.Where(c => c.AadhaarStatus == kycStatus || c.PanStatus == kycStatus);
        }

        var desc = sortDir.Equals("desc", StringComparison.OrdinalIgnoreCase);
        query = sortBy.ToLower() switch
        {
            "name" => desc ? query.OrderByDescending(c => c.FullName) : query.OrderBy(c => c.FullName),
            "customerid" => desc ? query.OrderByDescending(c => c.CustomerCode) : query.OrderBy(c => c.CustomerCode),
            _ => desc ? query.OrderByDescending(c => c.CreatedAt) : query.OrderBy(c => c.CreatedAt),
        };

        var total = await query.CountAsync(ct);
        pageSize = Math.Clamp(pageSize, 1, 100);
        var totalPages = Math.Max(1, (int)Math.Ceiling(total / (double)pageSize));
        page = Math.Clamp(page, 1, totalPages);

        var rows = await query
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(c => new CustomerListItemDto(
                c.Id.ToString(), c.CustomerCode, c.FullName, c.MobileNumber, c.AlternateMobileNumber,
                c.Email, c.Address, c.City, c.State, c.Pincode, c.AadhaarRef, c.PanRef,
                c.AadhaarStatus, c.PanStatus, c.Status,
                c.AssignedStaffId.HasValue ? c.AssignedStaffId.Value.ToString() : "",
                c.AssignedStaff != null ? c.AssignedStaff.FullName : "Unassigned",
                c.Notes, c.CreatedAt.ToString("O"), c.UpdatedAt.ToString("O"),
                c.Cards.Count, c.BankAccounts.Count))
            .ToListAsync(ct);

        return Ok(new PaginatedResult<CustomerListItemDto>(rows, total, page, pageSize, totalPages));
    }

    [HttpGet("all")]
    public async Task<ActionResult<IReadOnlyList<CustomerDto>>> ListAll(CancellationToken ct)
    {
        var items = await _db.Customers.Include(c => c.AssignedStaff)
            .OrderBy(c => c.FullName)
            .Select(c => MapCustomer(c))
            .ToListAsync(ct);
        return Ok(items);
    }

    [HttpGet("check-mobile")]
    public async Task<ActionResult<CustomerDto?>> CheckDuplicateMobile(
        [FromQuery] string mobile,
        [FromQuery] Guid? excludeId,
        CancellationToken ct)
    {
        var digits = new string((mobile ?? "").Where(char.IsDigit).ToArray());
        if (digits.Length < 10) return Ok(null);

        var existing = await _db.Customers.Include(c => c.AssignedStaff)
            .FirstOrDefaultAsync(c => c.MobileNumber == digits && (!excludeId.HasValue || c.Id != excludeId.Value), ct);

        return Ok(existing == null ? null : MapCustomer(existing));
    }

    [HttpGet("{id}")]
    public async Task<ActionResult<CustomerDto>> GetById(string id, CancellationToken ct)
    {
        Customer? customer = Guid.TryParse(id, out var guid)
            ? await _db.Customers.Include(c => c.AssignedStaff).FirstOrDefaultAsync(c => c.Id == guid, ct)
            : await _db.Customers.Include(c => c.AssignedStaff).FirstOrDefaultAsync(c => c.CustomerCode == id, ct);

        if (customer == null) throw new NotFoundException("Customer not found.");
        return Ok(MapCustomer(customer));
    }

    [HttpPost]
    [Authorize(Roles = $"{StaffRoles.SuperAdmin},{StaffRoles.Admin},{StaffRoles.Staff}")]
    public async Task<ActionResult<CustomerDto>> Create([FromBody] CreateCustomerRequest req, CancellationToken ct)
    {
        await _createValidator.ValidateAndThrowAsync(req, ct);

        var mobile = new string(req.MobileNumber.Where(char.IsDigit).ToArray());
        var dup = await _db.Customers.FirstOrDefaultAsync(c => c.MobileNumber == mobile, ct);
        if (dup != null)
            throw new ConflictException($"Duplicate mobile number detected: already assigned to {dup.FullName} ({dup.CustomerCode}).", "DUPLICATE_MOBILE");

        var nextSeq = await _db.Customers.CountAsync(ct) + 1001;
        var code = $"FT-{nextSeq}";
        while (await _db.Customers.AnyAsync(c => c.CustomerCode == code, ct))
        {
            nextSeq++;
            code = $"FT-{nextSeq}";
        }

        Guid? assignedId = Guid.TryParse(req.AssignedStaffId, out var aId) ? aId : _actor.StaffId;
        var customer = new Customer
        {
            CustomerCode = code,
            FullName = req.FullName.Trim(),
            MobileNumber = mobile,
            AlternateMobileNumber = string.IsNullOrWhiteSpace(req.AlternateMobileNumber) ? null : req.AlternateMobileNumber.Trim(),
            Email = string.IsNullOrWhiteSpace(req.Email) ? null : req.Email.Trim(),
            Address = req.Address.Trim(),
            City = req.City.Trim(),
            State = req.State.Trim(),
            Pincode = req.Pincode.Trim(),
            AadhaarRef = req.AadhaarRef.Trim(),
            PanRef = req.PanRef.Trim(),
            AadhaarStatus = req.AadhaarStatus,
            PanStatus = req.PanStatus,
            Status = CustomerStatuses.Active,
            AssignedStaffId = assignedId,
            Notes = req.Notes?.Trim(),
        };

        _db.Customers.Add(customer);

        var kycSeq = nextSeq.ToString();
        _db.CustomerKycs.AddRange(
            new CustomerKyc
            {
                KycCode = $"KYC-A-{kycSeq}",
                CustomerId = customer.Id,
                DocumentType = KycDocumentTypes.Aadhaar,
                MaskedReference = customer.AadhaarRef,
                Status = customer.AadhaarStatus,
                VerificationMethod = customer.AadhaarStatus == KycStatuses.Verified ? "Manual Document Check" : "Not Verified",
                VerificationDate = customer.AadhaarStatus == KycStatuses.Verified ? DateOnly.FromDateTime(DateTime.UtcNow) : null,
                VerifiedByStaffId = customer.AadhaarStatus == KycStatuses.Verified ? _actor.StaffId : null,
            },
            new CustomerKyc
            {
                KycCode = $"KYC-P-{kycSeq}",
                CustomerId = customer.Id,
                DocumentType = KycDocumentTypes.Pan,
                MaskedReference = customer.PanRef,
                Status = customer.PanStatus,
                VerificationMethod = customer.PanStatus == KycStatuses.Verified ? "Manual Document Check" : "Not Verified",
                VerificationDate = customer.PanStatus == KycStatuses.Verified ? DateOnly.FromDateTime(DateTime.UtcNow) : null,
                VerifiedByStaffId = customer.PanStatus == KycStatuses.Verified ? _actor.StaffId : null,
            }
        );

        AuditHelper.AddLog(_db, _actor, "Created", "Customers", code,
            $"Registered customer {customer.FullName} ({code})", customer.Id, null,
            new { customer.CustomerCode, customer.FullName, customer.MobileNumber });

        await _db.SaveChangesAsync(ct);

        var loaded = await _db.Customers.Include(c => c.AssignedStaff).FirstAsync(c => c.Id == customer.Id, ct);
        return CreatedAtAction(nameof(GetById), new { id = loaded.Id }, MapCustomer(loaded));
    }

    [HttpPut("{id:guid}")]
    [Authorize(Roles = $"{StaffRoles.SuperAdmin},{StaffRoles.Admin},{StaffRoles.Staff}")]
    public async Task<ActionResult<CustomerDto>> Update(Guid id, [FromBody] UpdateCustomerRequest req, CancellationToken ct)
    {
        var customer = await _db.Customers.Include(c => c.AssignedStaff).FirstOrDefaultAsync(c => c.Id == id, ct);
        if (customer == null) throw new NotFoundException("Customer not found.");

        var prev = new { customer.FullName, customer.MobileNumber, customer.City, customer.Status };

        if (!string.IsNullOrWhiteSpace(req.MobileNumber))
        {
            var digits = new string(req.MobileNumber.Where(char.IsDigit).ToArray());
            var dup = await _db.Customers.FirstOrDefaultAsync(c => c.Id != id && c.MobileNumber == digits, ct);
            if (dup != null)
                throw new ConflictException($"Mobile number already belongs to {dup.FullName} ({dup.CustomerCode}).", "DUPLICATE_MOBILE");
            customer.MobileNumber = digits;
        }

        if (!string.IsNullOrWhiteSpace(req.FullName)) customer.FullName = req.FullName.Trim();
        if (req.AlternateMobileNumber != null) customer.AlternateMobileNumber = req.AlternateMobileNumber.Trim();
        if (req.Email != null) customer.Email = req.Email.Trim();
        if (!string.IsNullOrWhiteSpace(req.Address)) customer.Address = req.Address.Trim();
        if (!string.IsNullOrWhiteSpace(req.City)) customer.City = req.City.Trim();
        if (!string.IsNullOrWhiteSpace(req.State)) customer.State = req.State.Trim();
        if (!string.IsNullOrWhiteSpace(req.Pincode)) customer.Pincode = req.Pincode.Trim();
        if (!string.IsNullOrWhiteSpace(req.Status)) customer.Status = req.Status;
        if (req.Notes != null) customer.Notes = req.Notes.Trim();
        customer.UpdatedAt = DateTime.UtcNow;

        AuditHelper.AddLog(_db, _actor, "Updated", "Customers", customer.CustomerCode,
            $"Updated customer profile for {customer.FullName}", customer.Id, prev,
            new { customer.FullName, customer.MobileNumber, customer.City, customer.Status });

        await _db.SaveChangesAsync(ct);
        return Ok(MapCustomer(customer));
    }

    private static CustomerDto MapCustomer(Customer c) => new(
        c.Id.ToString(), c.CustomerCode, c.FullName, c.MobileNumber, c.AlternateMobileNumber,
        c.Email, c.Address, c.City, c.State, c.Pincode, c.AadhaarRef, c.PanRef,
        c.AadhaarStatus, c.PanStatus, c.Status,
        c.AssignedStaffId?.ToString() ?? "",
        c.AssignedStaff?.FullName ?? "Unassigned",
        c.Notes, c.CreatedAt.ToString("O"), c.UpdatedAt.ToString("O")
    );
}
