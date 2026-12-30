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
[Route("api/cards")]
[Authorize]
public class CardsController : ControllerBase
{
    private readonly FinTrackDbContext _db;
    private readonly ICurrentUserAccessor _actor;
    private readonly IValidator<CreateCardRequest> _createValidator;
    private readonly IValidator<UpdateCardChargeRequest> _rateValidator;

    public CardsController(
        FinTrackDbContext db,
        ICurrentUserAccessor actor,
        IValidator<CreateCardRequest> createValidator,
        IValidator<UpdateCardChargeRequest> rateValidator)
    {
        _db = db;
        _actor = actor;
        _createValidator = createValidator;
        _rateValidator = rateValidator;
    }

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<CardDto>>> List(
        [FromQuery] Guid? customerId,
        [FromQuery] string? search,
        [FromQuery] string? cardType,
        [FromQuery] string? status,
        CancellationToken ct)
    {
        var query = _db.Cards
            .Include(c => c.Customer)
            .Include(c => c.AddedByStaff)
            .Include(c => c.ChargeHistory).ThenInclude(h => h.ChangedByStaff)
            .AsQueryable();

        if (customerId.HasValue) query = query.Where(c => c.CustomerId == customerId.Value);
        if (!string.IsNullOrWhiteSpace(cardType) && cardType != "All") query = query.Where(c => c.CardType == cardType);
        if (!string.IsNullOrWhiteSpace(status) && status != "All") query = query.Where(c => c.Status == status);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var q = search.Trim().ToLower();
            query = query.Where(c =>
                c.CardCode.ToLower().Contains(q) ||
                c.Customer.FullName.ToLower().Contains(q) ||
                c.Customer.CustomerCode.ToLower().Contains(q) ||
                c.BankName.ToLower().Contains(q) ||
                c.LastFourDigits.Contains(q));
        }

        var list = await query.OrderByDescending(c => c.CreatedAt).ToListAsync(ct);
        return Ok(list.Select(MapCard).ToList());
    }

    // Dedicated Card Charge Lookup endpoint (read-only, logs lookup audit trail)
    [HttpGet("lookup")]
    public async Task<ActionResult<IReadOnlyList<CardDto>>> Lookup([FromQuery] string q, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(q)) return Ok(Array.Empty<CardDto>());
        var term = q.Trim().ToLower();

        var customer = await _db.Customers.FirstOrDefaultAsync(c =>
            c.CustomerCode.ToLower() == term ||
            c.MobileNumber == term ||
            c.FullName.ToLower().Contains(term), ct);

        if (customer == null) return Ok(Array.Empty<CardDto>());

        var cards = await _db.Cards
            .Include(c => c.Customer)
            .Include(c => c.AddedByStaff)
            .Include(c => c.ChargeHistory).ThenInclude(h => h.ChangedByStaff)
            .Where(c => c.CustomerId == customer.Id)
            .OrderByDescending(c => c.Status == CardStatuses.Active)
            .ThenBy(c => c.CardCode)
            .ToListAsync(ct);

        AuditHelper.AddLog(_db, _actor, "Viewed", "Card Charge Lookup", customer.CustomerCode,
            $"Looked up applicable card charge percentages for {customer.FullName} ({customer.CustomerCode})", customer.Id);
        await _db.SaveChangesAsync(ct);

        return Ok(cards.Select(MapCard).ToList());
    }

    [HttpPost]
    [Authorize(Roles = $"{StaffRoles.SuperAdmin},{StaffRoles.Admin},{StaffRoles.Staff}")]
    public async Task<ActionResult<CardDto>> Create([FromBody] CreateCardRequest req, CancellationToken ct)
    {
        await _createValidator.ValidateAndThrowAsync(req, ct);
        if (!Guid.TryParse(req.CustomerId, out var cid)) throw new AppException("Invalid customer ID.");

        var customer = await _db.Customers.FirstOrDefaultAsync(c => c.Id == cid, ct)
            ?? throw new NotFoundException("Customer not found.");

        var seq = await _db.Cards.CountAsync(ct) + 2001;
        var cardCode = $"CRD-{seq}";
        var last4 = FinancialMath.ExtractLastFour(req.LastFourDigits);
        var effDate = DateOnly.Parse(req.EffectiveDate);

        var card = new Card
        {
            CardCode = cardCode,
            CustomerId = customer.Id,
            CardType = req.CardType,
            CardNetwork = req.CardNetwork,
            BankName = req.BankName.Trim(),
            CardLabel = string.IsNullOrWhiteSpace(req.CardLabel) ? $"{req.BankName.Trim()} {req.CardType}" : req.CardLabel.Trim(),
            MaskedCardNumber = FinancialMath.MaskCardLastFour(last4),
            LastFourDigits = last4,
            ChargePercentage = Math.Round(req.ChargePercentage, 2),
            EffectiveDate = effDate,
            Status = string.IsNullOrWhiteSpace(req.Status) ? CardStatuses.Active : req.Status,
            AddedByStaffId = _actor.StaffId,
            Notes = req.Notes?.Trim(),
        };

        card.ChargeHistory.Add(new CardChargeHistory
        {
            CardId = card.Id,
            PreviousPercentage = null,
            NewPercentage = card.ChargePercentage,
            EffectiveDate = effDate,
            ChangedByStaffId = _actor.StaffId,
            Reason = "Initial card charge percentage setup",
        });

        _db.Cards.Add(card);
        AuditHelper.AddLog(_db, _actor, "Created", "Cards", cardCode,
            $"Added {card.CardType} •••• {last4} at {card.ChargePercentage}% for {customer.FullName}",
            customer.Id, null, new { card.CardCode, card.LastFourDigits, card.ChargePercentage });

        await _db.SaveChangesAsync(ct);

        var loaded = await _db.Cards
            .Include(c => c.Customer).Include(c => c.AddedByStaff)
            .Include(c => c.ChargeHistory).ThenInclude(h => h.ChangedByStaff)
            .FirstAsync(c => c.Id == card.Id, ct);

        return CreatedAtAction(nameof(List), new { customerId = customer.Id }, MapCard(loaded));
    }

    // Never overwrites historical percentages — appends to CardChargeHistory.
    [HttpPost("{id:guid}/charge-rate")]
    [Authorize(Roles = $"{StaffRoles.SuperAdmin},{StaffRoles.Admin}")]
    public async Task<ActionResult<CardDto>> UpdateChargeRate(Guid id, [FromBody] UpdateCardChargeRequest req, CancellationToken ct)
    {
        await _rateValidator.ValidateAndThrowAsync(req, ct);

        var card = await _db.Cards
            .Include(c => c.Customer).Include(c => c.AddedByStaff)
            .Include(c => c.ChargeHistory).ThenInclude(h => h.ChangedByStaff)
            .FirstOrDefaultAsync(c => c.Id == id, ct)
            ?? throw new NotFoundException("Card not found.");

        var prevRate = card.ChargePercentage;
        var nextRate = Math.Round(req.NewPercentage, 2);
        var effDate = DateOnly.Parse(req.EffectiveDate);

        if (card.ChargeHistory.Any(h => h.EffectiveDate > effDate))
            throw new ConflictException("Effective date cannot precede an existing rate history entry.", "OVERLAPPING_EFFECTIVE_DATE");

        _db.CardChargeHistories.Add(new CardChargeHistory
        {
            CardId = card.Id,
            PreviousPercentage = prevRate,
            NewPercentage = nextRate,
            EffectiveDate = effDate,
            ChangedByStaffId = _actor.StaffId,
            Reason = req.Reason.Trim(),
        });

        card.ChargePercentage = nextRate;
        card.EffectiveDate = effDate;
        card.UpdatedAt = DateTime.UtcNow;

        AuditHelper.AddLog(_db, _actor, "Rate Updated", "Cards", card.CardCode,
            $"Updated charge percentage on {card.CardType} •••• {card.LastFourDigits} from {prevRate}% to {nextRate}% (effective {req.EffectiveDate})",
            card.CustomerId,
            new { ChargePercentage = prevRate },
            new { ChargePercentage = nextRate, req.EffectiveDate, req.Reason });

        await _db.SaveChangesAsync(ct);

        await _db.Entry(card).Collection(c => c.ChargeHistory).Query().Include(h => h.ChangedByStaff).LoadAsync(ct);
        return Ok(MapCard(card));
    }

    [HttpPut("{id:guid}")]
    [Authorize(Roles = $"{StaffRoles.SuperAdmin},{StaffRoles.Admin},{StaffRoles.Staff}")]
    public async Task<ActionResult<CardDto>> Update(Guid id, [FromBody] UpdateCardRequest req, CancellationToken ct)
    {
        var card = await _db.Cards
            .Include(c => c.Customer).Include(c => c.AddedByStaff)
            .Include(c => c.ChargeHistory).ThenInclude(h => h.ChangedByStaff)
            .FirstOrDefaultAsync(c => c.Id == id, ct)
            ?? throw new NotFoundException("Card not found.");

        var prev = new { card.CardLabel, card.BankName, card.CardNetwork, card.Notes };
        if (!string.IsNullOrWhiteSpace(req.CardLabel)) card.CardLabel = req.CardLabel.Trim();
        if (!string.IsNullOrWhiteSpace(req.BankName)) card.BankName = req.BankName.Trim();
        if (!string.IsNullOrWhiteSpace(req.CardNetwork)) card.CardNetwork = req.CardNetwork.Trim();
        if (req.Notes != null) card.Notes = req.Notes.Trim();
        card.UpdatedAt = DateTime.UtcNow;

        AuditHelper.AddLog(_db, _actor, "Updated", "Cards", card.CardCode,
            $"Updated card metadata for {card.CardCode}", card.CustomerId, prev,
            new { card.CardLabel, card.BankName, card.CardNetwork, card.Notes });

        await _db.SaveChangesAsync(ct);
        return Ok(MapCard(card));
    }

    [HttpPatch("{id:guid}/status")]
    [Authorize(Roles = $"{StaffRoles.SuperAdmin},{StaffRoles.Admin},{StaffRoles.Staff}")]
    public async Task<ActionResult<CardDto>> UpdateStatus(Guid id, [FromBody] UpdateCardStatusRequest req, CancellationToken ct)
    {
        var card = await _db.Cards
            .Include(c => c.Customer).Include(c => c.AddedByStaff)
            .Include(c => c.ChargeHistory).ThenInclude(h => h.ChangedByStaff)
            .FirstOrDefaultAsync(c => c.Id == id, ct)
            ?? throw new NotFoundException("Card not found.");

        var prev = card.Status;
        card.Status = req.Status;
        card.UpdatedAt = DateTime.UtcNow;

        AuditHelper.AddLog(_db, _actor, "Status Changed", "Cards", card.CardCode,
            $"Changed card •••• {card.LastFourDigits} status from {prev} to {req.Status}",
            card.CustomerId, new { Status = prev }, new { Status = req.Status });

        await _db.SaveChangesAsync(ct);
        return Ok(MapCard(card));
    }

    private static CardDto MapCard(Card c) => new(
        c.Id.ToString(), c.CardCode, c.CustomerId.ToString(), c.Customer.CustomerCode, c.Customer.FullName,
        c.CardType, c.CardNetwork, c.BankName, c.CardLabel, c.MaskedCardNumber, c.LastFourDigits,
        c.ChargePercentage, c.EffectiveDate.ToString("yyyy-MM-dd"), c.Status,
        c.AddedByStaffId.ToString(), c.AddedByStaff.FullName, c.Notes, c.CreatedAt.ToString("O"),
        c.ChargeHistory
            .OrderBy(h => h.CreatedAt)
            .Select(h => new CardChargeHistoryDto(
                h.Id.ToString(), h.CardId.ToString(), h.PreviousPercentage, h.NewPercentage,
                h.EffectiveDate.ToString("yyyy-MM-dd"), h.ChangedByStaffId.ToString(),
                h.ChangedByStaff.FullName, h.Reason, h.CreatedAt.ToString("O")))
            .ToList()
    );
}
