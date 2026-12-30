using System.Text;
using FinTrack.Api.Security;
using FinTrack.Application.Common;
using FinTrack.Application.DTOs;
using FinTrack.Domain.Entities;
using FinTrack.Domain.Enums;
using FinTrack.Infrastructure.Persistence;
using FinTrack.Infrastructure.Storage;
using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FinTrack.Api.Controllers;

[ApiController]
[Route("api/dues")]
[Authorize]
public class DuesController : ControllerBase
{
    private readonly FinTrackDbContext _db;
    private readonly ICurrentUserAccessor _actor;
    private readonly IValidator<CreateDueRequest> _createValidator;
    private readonly IValidator<RecordDuePaymentRequest> _paymentValidator;

    public DuesController(
        FinTrackDbContext db,
        ICurrentUserAccessor actor,
        IValidator<CreateDueRequest> createValidator,
        IValidator<RecordDuePaymentRequest> paymentValidator)
    {
        _db = db;
        _actor = actor;
        _createValidator = createValidator;
        _paymentValidator = paymentValidator;
    }

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<CustomerDueDto>>> List(
        [FromQuery] Guid? customerId,
        [FromQuery] string? status,
        [FromQuery] string? search,
        CancellationToken ct)
    {
        var query = _db.CustomerDues
            .Include(d => d.Customer)
            .Include(d => d.Payments).ThenInclude(p => p.RecordedByStaff)
            .AsQueryable();

        if (customerId.HasValue) query = query.Where(d => d.CustomerId == customerId.Value);
        if (!string.IsNullOrWhiteSpace(status) && status != "All") query = query.Where(d => d.Status == status);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var q = search.Trim().ToLower();
            query = query.Where(d =>
                d.DueCode.ToLower().Contains(q) ||
                d.Customer.FullName.ToLower().Contains(q) ||
                d.Customer.CustomerCode.ToLower().Contains(q) ||
                d.ChargeDescription.ToLower().Contains(q));
        }

        var list = await query.OrderByDescending(d => d.CreatedAt).ToListAsync(ct);
        return Ok(list.Select(MapDue).ToList());
    }

    [HttpPost]
    [Authorize(Roles = $"{StaffRoles.SuperAdmin},{StaffRoles.Admin},{StaffRoles.Staff},{StaffRoles.AccountsStaff}")]
    public async Task<ActionResult<CustomerDueDto>> Create([FromBody] CreateDueRequest req, CancellationToken ct)
    {
        await _createValidator.ValidateAndThrowAsync(req, ct);
        if (!Guid.TryParse(req.CustomerId, out var cid)) throw new AppException("Invalid customer ID.");

        var customer = await _db.Customers.FirstOrDefaultAsync(c => c.Id == cid, ct)
            ?? throw new NotFoundException("Customer not found.");

        var seq = await _db.CustomerDues.CountAsync(ct) + 4001;
        var due = new CustomerDue
        {
            DueCode = $"DUE-{seq}",
            CustomerId = customer.Id,
            ChargeDescription = req.ChargeDescription.Trim(),
            RelatedTransactionRef = req.RelatedTransactionRef?.Trim(),
            TotalPayable = Math.Round(req.TotalPayable, 2),
            PaidAmount = 0m,
            OutstandingBalance = Math.Round(req.TotalPayable, 2),
            DueDate = DateOnly.Parse(req.DueDate),
            Status = DueStatuses.Pending,
            CreatedByStaffId = _actor.StaffId,
        };

        _db.CustomerDues.Add(due);
        AuditHelper.AddLog(_db, _actor, "Created", "Dues & Payments", due.DueCode,
            $"Created due record of ₹{due.TotalPayable:N2} for {customer.FullName}", customer.Id);
        await _db.SaveChangesAsync(ct);

        var loaded = await _db.CustomerDues
            .Include(d => d.Customer).Include(d => d.Payments).ThenInclude(p => p.RecordedByStaff)
            .FirstAsync(d => d.Id == due.Id, ct);

        return Ok(MapDue(loaded));
    }

    [HttpPut("{id:guid}")]
    [Authorize(Roles = $"{StaffRoles.SuperAdmin},{StaffRoles.Admin},{StaffRoles.AccountsStaff}")]
    public async Task<ActionResult<CustomerDueDto>> Update(Guid id, [FromBody] UpdateDueRequest req, CancellationToken ct)
    {
        var due = await _db.CustomerDues
            .Include(d => d.Customer).Include(d => d.Payments).ThenInclude(p => p.RecordedByStaff)
            .FirstOrDefaultAsync(d => d.Id == id, ct)
            ?? throw new NotFoundException("Due record not found.");

        var prev = new { due.ChargeDescription, due.DueDate, due.Status };
        if (!string.IsNullOrWhiteSpace(req.ChargeDescription)) due.ChargeDescription = req.ChargeDescription.Trim();
        if (DateOnly.TryParse(req.DueDate, out var newDueDate)) due.DueDate = newDueDate;
        if (!string.IsNullOrWhiteSpace(req.Status) && req.Status == DueStatuses.Waived)
        {
            due.Status = DueStatuses.Waived;
            due.OutstandingBalance = 0m;
        }
        due.UpdatedAt = DateTime.UtcNow;

        AuditHelper.AddLog(_db, _actor, "Updated", "Dues & Payments", due.DueCode,
            $"Updated due record {due.DueCode}", due.CustomerId, prev,
            new { due.ChargeDescription, due.DueDate, due.Status });

        await _db.SaveChangesAsync(ct);
        return Ok(MapDue(due));
    }

    // Wrapped in an explicit database transaction for consistency.
    [HttpPost("{id:guid}/payments")]
    [Authorize(Roles = $"{StaffRoles.SuperAdmin},{StaffRoles.Admin},{StaffRoles.Staff},{StaffRoles.AccountsStaff}")]
    public async Task<ActionResult<CustomerDueDto>> RecordPayment(Guid id, [FromBody] RecordDuePaymentRequest req, CancellationToken ct)
    {
        await _paymentValidator.ValidateAndThrowAsync(req, ct);

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        var due = await _db.CustomerDues
            .Include(d => d.Customer)
            .Include(d => d.Payments).ThenInclude(p => p.RecordedByStaff)
            .FirstOrDefaultAsync(d => d.Id == id, ct)
            ?? throw new NotFoundException("Due record not found.");

        var amount = Math.Round(req.Amount, 2);
        if (amount > due.OutstandingBalance)
            throw new AppException("Payment amount cannot exceed the outstanding balance.");

        var payment = new PaymentRecord
        {
            DueId = due.Id,
            PaymentDate = DateOnly.Parse(req.PaymentDate),
            Amount = amount,
            Method = req.Method.Trim(),
            Reference = req.Reference.Trim(),
            Notes = req.Notes?.Trim(),
            RecordedByStaffId = _actor.StaffId,
        };

        _db.Payments.Add(payment);

        // Outstanding = Total Payable - Total Recorded Payments
        var prevPaid = due.PaidAmount;
        due.PaidAmount = Math.Round(prevPaid + amount, 2);
        due.OutstandingBalance = Math.Max(0m, Math.Round(due.TotalPayable - due.PaidAmount, 2));
        due.Status = due.OutstandingBalance == 0m ? DueStatuses.Paid : DueStatuses.PartiallyPaid;
        due.UpdatedAt = DateTime.UtcNow;

        AuditHelper.AddLog(_db, _actor, "Payment Recorded", "Dues & Payments", due.DueCode,
            $"Recorded external payment of ₹{amount:N2} ({req.Method}) against {due.DueCode} — remaining ₹{due.OutstandingBalance:N2}",
            due.CustomerId,
            new { PaidAmount = prevPaid },
            new { due.PaidAmount, due.OutstandingBalance, due.Status, req.Reference });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        await _db.Entry(due).Collection(d => d.Payments).Query().Include(p => p.RecordedByStaff).LoadAsync(ct);
        return Ok(MapDue(due));
    }

    private static CustomerDueDto MapDue(CustomerDue d) => new(
        d.Id.ToString(), d.DueCode, d.CustomerId.ToString(), d.Customer.CustomerCode, d.Customer.FullName,
        d.ChargeDescription, d.RelatedTransactionRef, d.TotalPayable, d.PaidAmount, d.OutstandingBalance,
        d.DueDate.ToString("yyyy-MM-dd"), d.Status,
        d.Payments.OrderBy(p => p.PaymentDate).Select(p => new DuePaymentDto(
            p.Id.ToString(), p.PaymentDate.ToString("yyyy-MM-dd"), p.Amount,
            p.Method, p.Reference, p.RecordedByStaff.FullName, p.Notes)).ToList(),
        d.CreatedAt.ToString("O"), d.UpdatedAt.ToString("O")
    );
}

[ApiController]
[Route("api/documents")]
[Authorize]
public class DocumentsController : ControllerBase
{
    private readonly FinTrackDbContext _db;
    private readonly IDocumentStorageService _storage;
    private readonly ICurrentUserAccessor _actor;

    public DocumentsController(FinTrackDbContext db, IDocumentStorageService storage, ICurrentUserAccessor actor)
    {
        _db = db;
        _storage = storage;
        _actor = actor;
    }

    [HttpGet("/api/customers/{customerId:guid}/documents")]
    public async Task<ActionResult<IReadOnlyList<DocumentDto>>> ListByCustomer(Guid customerId, CancellationToken ct)
    {
        var docs = await _db.Documents
            .Include(d => d.UploadedByStaff)
            .Where(d => d.CustomerId == customerId && !d.IsArchived)
            .OrderByDescending(d => d.CreatedAt)
            .ToListAsync(ct);

        return Ok(docs.Select(MapDoc).ToList());
    }

    [HttpPost("/api/customers/{customerId:guid}/documents")]
    [Authorize(Roles = $"{StaffRoles.SuperAdmin},{StaffRoles.Admin},{StaffRoles.Staff}")]
    [RequestSizeLimit(LocalDocumentStorageService.MaxFileSizeBytes)]
    public async Task<ActionResult<DocumentDto>> Upload(
        Guid customerId,
        [FromForm] string title,
        [FromForm] string category,
        [FromForm] string referenceNumber,
        IFormFile file,
        CancellationToken ct)
    {
        if (file == null || file.Length == 0) throw new AppException("Please attach a valid file.");
        var customer = await _db.Customers.FirstOrDefaultAsync(c => c.Id == customerId, ct)
            ?? throw new NotFoundException("Customer not found.");

        await using var stream = file.OpenReadStream();
        var (storedName, sizeBytes) = await _storage.SaveAsync(stream, file.FileName, ct);

        var doc = new DocumentRecord
        {
            CustomerId = customer.Id,
            Title = title.Trim(),
            Category = string.IsNullOrWhiteSpace(category) ? "Other" : category.Trim(),
            OriginalFileName = Path.GetFileName(file.FileName),
            StoredFileName = storedName,
            ContentType = string.IsNullOrWhiteSpace(file.ContentType) ? "application/octet-stream" : file.ContentType,
            FileSizeBytes = sizeBytes,
            ReferenceNumber = string.IsNullOrWhiteSpace(referenceNumber) ? $"DOC-{DateTime.UtcNow:yyyyMMddHHmmss}" : referenceNumber.Trim(),
            UploadedByStaffId = _actor.StaffId,
        };

        _db.Documents.Add(doc);
        AuditHelper.AddLog(_db, _actor, "Created", "Documents", doc.ReferenceNumber,
            $"Uploaded document '{doc.Title}' for {customer.FullName}", customer.Id);
        await _db.SaveChangesAsync(ct);

        await _db.Entry(doc).Reference(d => d.UploadedByStaff).LoadAsync(ct);
        return Ok(MapDoc(doc));
    }

    [HttpGet("{id:guid}/download")]
    public async Task<IActionResult> Download(Guid id, CancellationToken ct)
    {
        var doc = await _db.Documents.FirstOrDefaultAsync(d => d.Id == id && !d.IsArchived, ct)
            ?? throw new NotFoundException("Document not found.");

        var stream = await _storage.OpenReadAsync(doc.StoredFileName, ct)
            ?? throw new NotFoundException("Stored file binary not found.");

        AuditHelper.AddLog(_db, _actor, "Viewed", "Documents", doc.ReferenceNumber,
            $"Downloaded document '{doc.Title}'", doc.CustomerId);
        await _db.SaveChangesAsync(ct);

        return File(stream, doc.ContentType, doc.OriginalFileName);
    }

    [HttpPatch("{id:guid}/archive")]
    [Authorize(Roles = $"{StaffRoles.SuperAdmin},{StaffRoles.Admin}")]
    public async Task<IActionResult> Archive(Guid id, CancellationToken ct)
    {
        var doc = await _db.Documents.FirstOrDefaultAsync(d => d.Id == id, ct)
            ?? throw new NotFoundException("Document not found.");
        doc.IsArchived = true;
        doc.UpdatedAt = DateTime.UtcNow;
        AuditHelper.AddLog(_db, _actor, "Status Changed", "Documents", doc.ReferenceNumber,
            $"Archived document '{doc.Title}'", doc.CustomerId);
        await _db.SaveChangesAsync(ct);
        return NoContent();
    }

    private static DocumentDto MapDoc(DocumentRecord d) => new(
        d.Id.ToString(), d.CustomerId.ToString(), d.Title, d.Category,
        d.OriginalFileName, FormatSize(d.FileSizeBytes), d.ReferenceNumber, d.IsArchived,
        d.UploadedByStaff.FullName, d.CreatedAt.ToString("O")
    );

    private static string FormatSize(long bytes) =>
        bytes >= 1024 * 1024 ? $"{bytes / (1024.0 * 1024.0):0.0} MB" : $"{Math.Max(1, bytes / 1024)} KB";
}

[ApiController]
[Route("api/reports")]
[Authorize(Roles = $"{StaffRoles.SuperAdmin},{StaffRoles.Admin},{StaffRoles.AccountsStaff},{StaffRoles.Auditor}")]
public class ReportsController : ControllerBase
{
    private readonly FinTrackDbContext _db;

    public ReportsController(FinTrackDbContext db) => _db = db;

    [HttpGet("export/csv")]
    public async Task<IActionResult> ExportCsv(
        [FromQuery] string type = "transactions",
        [FromQuery] string? dateFrom = null,
        [FromQuery] string? dateTo = null,
        CancellationToken ct = default)
    {
        var sb = new StringBuilder();
        switch (type.ToLowerInvariant())
        {
            case "customers":
                sb.AppendLine("CustomerCode,FullName,MobileNumber,City,AadhaarStatus,PanStatus,Status,CreatedAt");
                var customers = await _db.Customers.OrderBy(c => c.CustomerCode).ToListAsync(ct);
                foreach (var c in customers)
                    sb.AppendLine($"{c.CustomerCode},\"{c.FullName}\",{c.MobileNumber},\"{c.City}\",{c.AadhaarStatus},{c.PanStatus},{c.Status},{c.CreatedAt:yyyy-MM-dd}");
                break;

            case "cards":
                sb.AppendLine("CardCode,CustomerCode,CardType,BankName,MaskedCardNumber,ChargePercentage,EffectiveDate,Status");
                var cards = await _db.Cards.Include(c => c.Customer).OrderBy(c => c.CardCode).ToListAsync(ct);
                foreach (var c in cards)
                    sb.AppendLine($"{c.CardCode},{c.Customer.CustomerCode},{c.CardType},\"{c.BankName}\",\"{c.MaskedCardNumber}\",{c.ChargePercentage:0.00},{c.EffectiveDate:yyyy-MM-dd},{c.Status}");
                break;

            case "dues":
                sb.AppendLine("DueCode,CustomerCode,Description,TotalPayable,PaidAmount,OutstandingBalance,DueDate,Status");
                var dues = await _db.CustomerDues.Include(d => d.Customer).OrderBy(d => d.DueDate).ToListAsync(ct);
                foreach (var d in dues)
                    sb.AppendLine($"{d.DueCode},{d.Customer.CustomerCode},\"{d.ChargeDescription}\",{d.TotalPayable:0.00},{d.PaidAmount:0.00},{d.OutstandingBalance:0.00},{d.DueDate:yyyy-MM-dd},{d.Status}");
                break;

            default:
                sb.AppendLine("TransactionCode,Date,Time,CustomerCode,CardType,OriginalAmount,AppliedPercentage,CalculatedCharges,ActualTransferredAmount,ExternalReference,Status");
                var query = _db.Transactions.Include(t => t.Customer).Include(t => t.Card).AsQueryable();
                if (DateOnly.TryParse(dateFrom, out var f)) query = query.Where(t => t.TransactionDate >= f);
                if (DateOnly.TryParse(dateTo, out var to)) query = query.Where(t => t.TransactionDate <= to);
                var txns = await query.OrderByDescending(t => t.TransactionDate).ToListAsync(ct);
                foreach (var t in txns)
                    sb.AppendLine($"{t.TransactionCode},{t.TransactionDate:yyyy-MM-dd},{t.TransactionTime:HH:mm},{t.Customer.CustomerCode},{t.Card.CardType},{t.OriginalAmount:0.00},{t.AppliedPercentage:0.00},{t.CalculatedCharges:0.00},{t.ActualTransferredAmount:0.00},{t.ExternalReference},{t.Status}");
                break;
        }

        var bytes = Encoding.UTF8.GetBytes(sb.ToString());
        return File(bytes, "text/csv", $"fintrack_{type}_{DateTime.UtcNow:yyyyMMdd}.csv");
    }

    [HttpGet("export/pdf")]
    public async Task<IActionResult> ExportPdf(
        [FromQuery] string type = "transactions",
        [FromQuery] string? dateFrom = null,
        [FromQuery] string? dateTo = null,
        CancellationToken ct = default)
    {
        var lines = new List<string>();
        switch (type.ToLowerInvariant())
        {
            case "customers":
                lines.Add("CODE     | NAME                 | MOBILE     | CITY         | STATUS");
                lines.Add(new string('-', 76));
                var customers = await _db.Customers.OrderBy(c => c.CustomerCode).Take(200).ToListAsync(ct);
                foreach (var c in customers)
                    lines.Add($"{c.CustomerCode,-8} | {Trunc(c.FullName, 20),-20} | {c.MobileNumber,-10} | {Trunc(c.City, 12),-12} | {c.Status}");
                break;

            case "cards":
                lines.Add("CARD     | CUST     | TYPE   | BANK            | MASKED              | RATE");
                lines.Add(new string('-', 78));
                var cards = await _db.Cards.Include(c => c.Customer).OrderBy(c => c.CardCode).Take(200).ToListAsync(ct);
                foreach (var c in cards)
                    lines.Add($"{c.CardCode,-8} | {c.Customer.CustomerCode,-8} | {c.CardType,-6} | {Trunc(c.BankName, 15),-15} | {c.MaskedCardNumber,-19} | {c.ChargePercentage:0.00}%");
                break;

            case "dues":
                lines.Add("DUE      | CUST     | PAYABLE    | PAID       | BALANCE    | DUE DATE   | STATUS");
                lines.Add(new string('-', 82));
                var dues = await _db.CustomerDues.Include(d => d.Customer).OrderBy(d => d.DueDate).Take(200).ToListAsync(ct);
                foreach (var d in dues)
                    lines.Add($"{d.DueCode,-8} | {d.Customer.CustomerCode,-8} | {d.TotalPayable,10:0.00} | {d.PaidAmount,10:0.00} | {d.OutstandingBalance,10:0.00} | {d.DueDate:yyyy-MM-dd} | {d.Status}");
                break;

            default:
                lines.Add("TXN ID        | DATE       | CUST     | AMOUNT     | RATE  | CHARGE   | ACTUAL");
                lines.Add(new string('-', 82));
                var query = _db.Transactions.Include(t => t.Customer).AsQueryable();
                if (DateOnly.TryParse(dateFrom, out var f)) query = query.Where(t => t.TransactionDate >= f);
                if (DateOnly.TryParse(dateTo, out var to)) query = query.Where(t => t.TransactionDate <= to);
                var txns = await query.OrderByDescending(t => t.TransactionDate).Take(200).ToListAsync(ct);
                foreach (var t in txns)
                    lines.Add($"{t.TransactionCode,-13} | {t.TransactionDate:yyyy-MM-dd} | {t.Customer.CustomerCode,-8} | {t.OriginalAmount,10:0.00} | {t.AppliedPercentage,4:0.00}% | {t.CalculatedCharges,8:0.00} | {t.ActualTransferredAmount,10:0.00}");
                break;
        }

        var pdfBytes = SimplePdfGenerator.BuildTextReport(
            $"FinTrack Operational Report - {type.ToUpperInvariant()}",
            $"Generated UTC: {DateTime.UtcNow:yyyy-MM-dd HH:mm}",
            lines);

        return File(pdfBytes, "application/pdf", $"fintrack_{type}_{DateTime.UtcNow:yyyyMMdd}.pdf");
    }

    private static string Trunc(string s, int max) => s.Length <= max ? s : s[..(max - 1)] + ".";
}
