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

// Records externally executed transactions only. Never transfers money.
[ApiController]
[Route("api/transactions")]
[Authorize]
public class TransactionsController : ControllerBase
{
    private readonly FinTrackDbContext _db;
    private readonly ICurrentUserAccessor _actor;
    private readonly IValidator<CreateTransactionRequest> _validator;

    public TransactionsController(
        FinTrackDbContext db,
        ICurrentUserAccessor actor,
        IValidator<CreateTransactionRequest> validator)
    {
        _db = db;
        _actor = actor;
        _validator = validator;
    }

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<TransactionDto>>> List(
        [FromQuery] Guid? customerId,
        [FromQuery] Guid? cardId,
        [FromQuery] string? search,
        [FromQuery] string? status,
        [FromQuery] string? dateFrom,
        [FromQuery] string? dateTo,
        CancellationToken ct)
    {
        var query = _db.Transactions
            .Include(t => t.Customer)
            .Include(t => t.Card)
            .Include(t => t.RecordedByStaff)
            .AsQueryable();

        if (customerId.HasValue) query = query.Where(t => t.CustomerId == customerId.Value);
        if (cardId.HasValue) query = query.Where(t => t.CardId == cardId.Value);
        if (!string.IsNullOrWhiteSpace(status) && status != "All") query = query.Where(t => t.Status == status);
        if (DateOnly.TryParse(dateFrom, out var from)) query = query.Where(t => t.TransactionDate >= from);
        if (DateOnly.TryParse(dateTo, out var to)) query = query.Where(t => t.TransactionDate <= to);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var q = search.Trim().ToLower();
            query = query.Where(t =>
                t.TransactionCode.ToLower().Contains(q) ||
                t.Customer.FullName.ToLower().Contains(q) ||
                t.Customer.CustomerCode.ToLower().Contains(q) ||
                t.ExternalReference.ToLower().Contains(q) ||
                t.Card.LastFourDigits.Contains(q));
        }

        var rows = await query.OrderByDescending(t => t.CreatedAt).ToListAsync(ct);
        return Ok(rows.Select(MapTxn).ToList());
    }

    [HttpPost]
    [Authorize(Roles = $"{StaffRoles.SuperAdmin},{StaffRoles.Admin},{StaffRoles.Staff},{StaffRoles.AccountsStaff}")]
    public async Task<ActionResult<TransactionDto>> Create([FromBody] CreateTransactionRequest req, CancellationToken ct)
    {
        await _validator.ValidateAndThrowAsync(req, ct);
        if (!Guid.TryParse(req.CustomerId, out var cid) || !Guid.TryParse(req.CardId, out var cardId))
            throw new AppException("Invalid customer or card identifier.");

        var extRef = req.ExternalReference.Trim();
        var idempotencyKey = Request.Headers["Idempotency-Key"].FirstOrDefault() ?? req.IdempotencyKey;

        // Idempotency / duplicate external reference prevention
        if (!string.IsNullOrWhiteSpace(idempotencyKey))
        {
            var existingByKey = await _db.Transactions
                .Include(t => t.Customer).Include(t => t.Card).Include(t => t.RecordedByStaff)
                .FirstOrDefaultAsync(t => t.IdempotencyKey == idempotencyKey, ct);
            if (existingByKey != null) return Ok(MapTxn(existingByKey));
        }

        if (await _db.Transactions.AnyAsync(t => t.ExternalReference == extRef, ct))
            throw new ConflictException($"A transaction with external reference '{extRef}' is already recorded.", "DUPLICATE_TRANSACTION");

        var customer = await _db.Customers.FirstOrDefaultAsync(c => c.Id == cid, ct)
            ?? throw new NotFoundException("Customer not found.");
        var card = await _db.Cards.FirstOrDefaultAsync(c => c.Id == cardId && c.CustomerId == cid, ct)
            ?? throw new NotFoundException("Registered card not found for this customer.");

        // Server-side calculation using decimal math; snapshot applied percentage immutably.
        var appliedPct = Math.Round(req.AppliedPercentage, 2);
        var calculatedCharges = FinancialMath.CalculateCharge(req.OriginalAmount, appliedPct);
        var seq = await _db.Transactions.CountAsync(ct) + 1;
        var txnCode = $"TXN-{DateTime.UtcNow.Year}-{seq:D4}";

        var record = new TransactionRecord
        {
            TransactionCode = txnCode,
            CustomerId = customer.Id,
            CardId = card.Id,
            BankAccountId = Guid.TryParse(req.BankAccountId, out var bId) ? bId : null,
            OriginalAmount = Math.Round(req.OriginalAmount, 2),
            AppliedPercentage = appliedPct, // Snapshot stored permanently
            CalculatedCharges = calculatedCharges,
            ActualTransferredAmount = Math.Round(req.ActualTransferredAmount, 2), // Entered manually by staff
            TransactionDate = DateOnly.Parse(req.TransactionDate),
            TransactionTime = TimeOnly.Parse(req.TransactionTime),
            ExternalReference = extRef,
            IdempotencyKey = string.IsNullOrWhiteSpace(idempotencyKey) ? null : idempotencyKey,
            Status = string.IsNullOrWhiteSpace(req.Status) ? TransactionStatuses.Recorded : req.Status,
            Remarks = req.Remarks?.Trim(),
            RecordedByStaffId = _actor.StaffId,
        };

        _db.Transactions.Add(record);
        AuditHelper.AddLog(_db, _actor, "Created", "Transactions", txnCode,
            $"Recorded external transaction ₹{record.OriginalAmount:N2} ({card.MaskedCardNumber} @ {record.AppliedPercentage}%) — ref {extRef}",
            customer.Id, null, new { txnCode, record.OriginalAmount, record.AppliedPercentage, record.CalculatedCharges, record.ActualTransferredAmount, extRef });

        await _db.SaveChangesAsync(ct);

        var loaded = await _db.Transactions
            .Include(t => t.Customer).Include(t => t.Card).Include(t => t.RecordedByStaff)
            .FirstAsync(t => t.Id == record.Id, ct);

        return CreatedAtAction(nameof(List), new { customerId = customer.Id }, MapTxn(loaded));
    }

    [HttpPatch("{id:guid}/status")]
    [Authorize(Roles = $"{StaffRoles.SuperAdmin},{StaffRoles.Admin},{StaffRoles.AccountsStaff}")]
    public async Task<ActionResult<TransactionDto>> UpdateStatus(Guid id, [FromBody] UpdateTransactionStatusRequest req, CancellationToken ct)
    {
        var txn = await _db.Transactions
            .Include(t => t.Customer).Include(t => t.Card).Include(t => t.RecordedByStaff)
            .FirstOrDefaultAsync(t => t.Id == id, ct)
            ?? throw new NotFoundException("Transaction record not found.");

        var prev = txn.Status;
        txn.Status = req.Status;
        if (!string.IsNullOrWhiteSpace(req.Remarks))
            txn.Remarks = string.IsNullOrWhiteSpace(txn.Remarks) ? req.Remarks.Trim() : $"{txn.Remarks} | {req.Remarks.Trim()}";
        txn.UpdatedAt = DateTime.UtcNow;

        AuditHelper.AddLog(_db, _actor, "Status Changed", "Transactions", txn.TransactionCode,
            $"Changed transaction {txn.TransactionCode} status from {prev} to {req.Status}",
            txn.CustomerId, new { Status = prev }, new { Status = req.Status, req.Remarks });

        await _db.SaveChangesAsync(ct);
        return Ok(MapTxn(txn));
    }

    private static TransactionDto MapTxn(TransactionRecord t) => new(
        t.Id.ToString(), t.TransactionCode, t.CustomerId.ToString(), t.Customer.CustomerCode, t.Customer.FullName,
        t.CardId.ToString(), t.Card.CardCode, t.Card.CardType, t.Card.MaskedCardNumber,
        t.BankAccountId?.ToString(), t.OriginalAmount, t.AppliedPercentage, t.CalculatedCharges,
        t.ActualTransferredAmount, t.TransactionDate.ToString("yyyy-MM-dd"), t.TransactionTime.ToString("HH:mm"),
        t.ExternalReference, t.Status, t.Remarks, t.RecordedByStaffId.ToString(), t.RecordedByStaff.FullName,
        t.CreatedAt.ToString("O")
    );
}

[ApiController]
[Route("api/kyc")]
[Authorize]
public class KycController : ControllerBase
{
    private readonly FinTrackDbContext _db;
    private readonly ICurrentUserAccessor _actor;

    public KycController(FinTrackDbContext db, ICurrentUserAccessor actor)
    {
        _db = db;
        _actor = actor;
    }

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<KycRecordDto>>> List(
        [FromQuery] Guid? customerId,
        [FromQuery] string? status,
        [FromQuery] string? documentType,
        [FromQuery] string? search,
        CancellationToken ct)
    {
        var query = _db.CustomerKycs
            .Include(k => k.Customer)
            .Include(k => k.VerifiedByStaff)
            .AsQueryable();

        if (customerId.HasValue) query = query.Where(k => k.CustomerId == customerId.Value);
        if (!string.IsNullOrWhiteSpace(status) && status != "All") query = query.Where(k => k.Status == status);
        if (!string.IsNullOrWhiteSpace(documentType) && documentType != "All") query = query.Where(k => k.DocumentType == documentType);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var q = search.Trim().ToLower();
            query = query.Where(k =>
                k.Customer.FullName.ToLower().Contains(q) ||
                k.Customer.CustomerCode.ToLower().Contains(q) ||
                k.MaskedReference.ToLower().Contains(q) ||
                k.KycCode.ToLower().Contains(q));
        }

        var list = await query.OrderBy(k => k.Customer.CustomerCode).ThenBy(k => k.DocumentType).ToListAsync(ct);
        return Ok(list.Select(MapKyc).ToList());
    }

    [HttpPut("{id:guid}")]
    [Authorize(Roles = $"{StaffRoles.SuperAdmin},{StaffRoles.Admin},{StaffRoles.Staff}")]
    public async Task<ActionResult<KycRecordDto>> Update(Guid id, [FromBody] UpdateKycRequest req, CancellationToken ct)
    {
        var kyc = await _db.CustomerKycs
            .Include(k => k.Customer).Include(k => k.VerifiedByStaff)
            .FirstOrDefaultAsync(k => k.Id == id, ct)
            ?? throw new NotFoundException("KYC record not found.");

        var prevStatus = kyc.Status;
        kyc.Status = req.Status;
        kyc.VerificationMethod = req.VerificationMethod;
        if (!string.IsNullOrWhiteSpace(req.VerificationReference)) kyc.VerificationReference = req.VerificationReference.Trim();
        if (req.Remarks != null) kyc.Remarks = req.Remarks.Trim();
        kyc.UpdatedAt = DateTime.UtcNow;

        if (req.Status == KycStatuses.Verified)
        {
            kyc.VerificationDate = DateOnly.FromDateTime(DateTime.UtcNow);
            kyc.VerifiedByStaffId = _actor.StaffId;
        }

        if (kyc.DocumentType == KycDocumentTypes.Aadhaar) kyc.Customer.AadhaarStatus = req.Status;
        else kyc.Customer.PanStatus = req.Status;
        kyc.Customer.UpdatedAt = DateTime.UtcNow;

        AuditHelper.AddLog(_db, _actor, req.Status == KycStatuses.Verified ? "Verified" : "Status Changed", "KYC",
            kyc.KycCode, $"Updated {kyc.DocumentType} KYC for {kyc.Customer.FullName} from {prevStatus} to {req.Status} (internal manual review)",
            kyc.CustomerId, new { Status = prevStatus }, new { Status = req.Status, req.VerificationMethod });

        await _db.SaveChangesAsync(ct);
        await _db.Entry(kyc).Reference(k => k.VerifiedByStaff).LoadAsync(ct);
        return Ok(MapKyc(kyc));
    }

    private static KycRecordDto MapKyc(CustomerKyc k) => new(
        k.Id.ToString(), k.KycCode, k.CustomerId.ToString(), k.Customer.CustomerCode, k.Customer.FullName,
        k.DocumentType, k.MaskedReference, k.Status, k.VerificationMethod,
        k.VerificationReference, k.VerificationDate?.ToString("yyyy-MM-dd"),
        k.ExpiryDate?.ToString("yyyy-MM-dd"), k.VerifiedByStaffId?.ToString(),
        k.VerifiedByStaff?.FullName, k.Remarks, k.UpdatedAt.ToString("O")
    );
}
