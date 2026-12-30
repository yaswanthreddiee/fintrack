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
[Route("api/dashboard")]
[Authorize]
public class DashboardController : ControllerBase
{
    private readonly FinTrackDbContext _db;

    public DashboardController(FinTrackDbContext db) => _db = db;

    [HttpGet("metrics")]
    public async Task<ActionResult<DashboardMetricsDto>> GetMetrics(CancellationToken ct)
    {
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var monthStart = new DateOnly(today.Year, today.Month, 1);

        var totalCustomers = await _db.Customers.CountAsync(ct);
        var activeCustomers = await _db.Customers.CountAsync(c => c.Status == CustomerStatuses.Active, ct);
        var totalCards = await _db.Cards.CountAsync(ct);
        var activeCards = await _db.Cards.CountAsync(c => c.Status == CardStatuses.Active, ct);
        var totalBanks = await _db.BankAccounts.CountAsync(ct);
        var txnsToday = await _db.Transactions.CountAsync(t => t.TransactionDate == today, ct);

        var monthlyTxns = await _db.Transactions
            .Where(t => t.TransactionDate >= monthStart && t.TransactionDate <= today)
            .ToListAsync(ct);

        var pendingKyc = await _db.CustomerKycs
            .CountAsync(k => k.Status == KycStatuses.Pending || k.Status == KycStatuses.NotSubmitted, ct);

        var openDues = await _db.CustomerDues
            .Where(d => d.OutstandingBalance > 0 && d.Status != DueStatuses.Waived)
            .ToListAsync(ct);

        return Ok(new DashboardMetricsDto(
            totalCustomers,
            activeCustomers,
            totalCards,
            activeCards,
            totalBanks,
            txnsToday,
            monthlyTxns.Count,
            pendingKyc,
            openDues.Sum(d => d.OutstandingBalance),
            openDues.Count,
            monthlyTxns.Sum(t => t.OriginalAmount),
            monthlyTxns.Sum(t => t.CalculatedCharges)
        ));
    }
}

[ApiController]
[Route("api/bank-accounts")]
[Authorize]
public class BankAccountsController : ControllerBase
{
    private readonly FinTrackDbContext _db;
    private readonly ICurrentUserAccessor _actor;
    private readonly IValidator<CreateBankAccountRequest> _validator;

    public BankAccountsController(
        FinTrackDbContext db,
        ICurrentUserAccessor actor,
        IValidator<CreateBankAccountRequest> validator)
    {
        _db = db;
        _actor = actor;
        _validator = validator;
    }

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<BankAccountDto>>> List(
        [FromQuery] Guid? customerId,
        [FromQuery] string? search,
        [FromQuery] string? status,
        CancellationToken ct)
    {
        var query = _db.BankAccounts.Include(b => b.Customer).AsQueryable();
        if (customerId.HasValue) query = query.Where(b => b.CustomerId == customerId.Value);
        if (!string.IsNullOrWhiteSpace(status) && status != "All") query = query.Where(b => b.Status == status);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var q = search.Trim().ToLower();
            query = query.Where(b =>
                b.Customer.FullName.ToLower().Contains(q) ||
                b.Customer.CustomerCode.ToLower().Contains(q) ||
                b.BankName.ToLower().Contains(q) ||
                b.IfscCode.ToLower().Contains(q) ||
                b.MaskedAccountNumber.ToLower().Contains(q));
        }

        var rows = await query.OrderByDescending(b => b.CreatedAt)
            .Select(b => new BankAccountDto(
                b.Id.ToString(), b.AccountCode, b.CustomerId.ToString(), b.Customer.CustomerCode,
                b.Customer.FullName, b.BankName, b.AccountHolderName, b.MaskedAccountNumber,
                b.AccountType, b.IfscCode, b.Branch, b.Status, b.IsPrimary, b.CreatedAt.ToString("O")))
            .ToListAsync(ct);

        return Ok(rows);
    }

    [HttpPost]
    [Authorize(Roles = $"{StaffRoles.SuperAdmin},{StaffRoles.Admin},{StaffRoles.Staff}")]
    public async Task<ActionResult<BankAccountDto>> Create([FromBody] CreateBankAccountRequest req, CancellationToken ct)
    {
        await _validator.ValidateAndThrowAsync(req, ct);
        if (!Guid.TryParse(req.CustomerId, out var cid)) throw new AppException("Invalid customer ID.");

        var customer = await _db.Customers.FirstOrDefaultAsync(c => c.Id == cid, ct)
            ?? throw new NotFoundException("Customer not found.");

        var seq = await _db.BankAccounts.CountAsync(ct) + 3001;
        var account = new BankAccount
        {
            AccountCode = $"BNK-{seq}",
            CustomerId = customer.Id,
            BankName = req.BankName.Trim(),
            AccountHolderName = req.AccountHolderName.Trim(),
            MaskedAccountNumber = FinancialMath.MaskAccountLastFour(req.LastFourDigits),
            AccountType = req.AccountType,
            IfscCode = req.IfscCode.Trim().ToUpperInvariant(),
            Branch = req.Branch.Trim(),
            Status = string.IsNullOrWhiteSpace(req.Status) ? BankAccountStatuses.Active : req.Status,
            IsPrimary = req.IsPrimary,
            CreatedByStaffId = _actor.StaffId,
        };

        _db.BankAccounts.Add(account);
        AuditHelper.AddLog(_db, _actor, "Created", "Bank Accounts", account.AccountCode,
            $"Added {account.BankName} {account.AccountType} ({account.MaskedAccountNumber}) for {customer.FullName}",
            customer.Id, null, new { account.AccountCode, account.BankName, account.MaskedAccountNumber });

        await _db.SaveChangesAsync(ct);

        return Ok(new BankAccountDto(
            account.Id.ToString(), account.AccountCode, customer.Id.ToString(), customer.CustomerCode,
            customer.FullName, account.BankName, account.AccountHolderName, account.MaskedAccountNumber,
            account.AccountType, account.IfscCode, account.Branch, account.Status, account.IsPrimary,
            account.CreatedAt.ToString("O")));
    }

    [HttpPut("{id:guid}")]
    [Authorize(Roles = $"{StaffRoles.SuperAdmin},{StaffRoles.Admin},{StaffRoles.Staff}")]
    public async Task<ActionResult<BankAccountDto>> Update(Guid id, [FromBody] UpdateBankAccountRequest req, CancellationToken ct)
    {
        var acc = await _db.BankAccounts.Include(b => b.Customer).FirstOrDefaultAsync(b => b.Id == id, ct)
            ?? throw new NotFoundException("Bank account not found.");

        var prev = new { acc.BankName, acc.AccountHolderName, acc.AccountType, acc.IfscCode, acc.Branch, acc.Status };
        if (!string.IsNullOrWhiteSpace(req.BankName)) acc.BankName = req.BankName.Trim();
        if (!string.IsNullOrWhiteSpace(req.AccountHolderName)) acc.AccountHolderName = req.AccountHolderName.Trim();
        if (!string.IsNullOrWhiteSpace(req.AccountType)) acc.AccountType = req.AccountType.Trim();
        if (!string.IsNullOrWhiteSpace(req.IfscCode)) acc.IfscCode = req.IfscCode.Trim().ToUpperInvariant();
        if (!string.IsNullOrWhiteSpace(req.Branch)) acc.Branch = req.Branch.Trim();
        if (!string.IsNullOrWhiteSpace(req.Status)) acc.Status = req.Status.Trim();
        if (req.IsPrimary.HasValue) acc.IsPrimary = req.IsPrimary.Value;
        acc.UpdatedAt = DateTime.UtcNow;

        AuditHelper.AddLog(_db, _actor, "Updated", "Bank Accounts", acc.AccountCode,
            $"Updated bank account {acc.AccountCode} ({acc.MaskedAccountNumber})", acc.CustomerId, prev,
            new { acc.BankName, acc.AccountHolderName, acc.AccountType, acc.IfscCode, acc.Branch, acc.Status });

        await _db.SaveChangesAsync(ct);

        return Ok(new BankAccountDto(
            acc.Id.ToString(), acc.AccountCode, acc.CustomerId.ToString(), acc.Customer.CustomerCode,
            acc.Customer.FullName, acc.BankName, acc.AccountHolderName, acc.MaskedAccountNumber,
            acc.AccountType, acc.IfscCode, acc.Branch, acc.Status, acc.IsPrimary, acc.CreatedAt.ToString("O")));
    }

    [HttpPatch("{id:guid}/status")]
    [Authorize(Roles = $"{StaffRoles.SuperAdmin},{StaffRoles.Admin},{StaffRoles.Staff}")]
    public async Task<IActionResult> UpdateStatus(Guid id, [FromBody] UpdateCardStatusRequest req, CancellationToken ct)
    {
        var acc = await _db.BankAccounts.FirstOrDefaultAsync(b => b.Id == id, ct)
            ?? throw new NotFoundException("Bank account not found.");
        var prev = acc.Status;
        acc.Status = req.Status;
        acc.UpdatedAt = DateTime.UtcNow;
        AuditHelper.AddLog(_db, _actor, "Status Changed", "Bank Accounts", acc.AccountCode,
            $"Changed bank account status from {prev} to {req.Status}", acc.CustomerId);
        await _db.SaveChangesAsync(ct);
        return NoContent();
    }
}
