using FinTrack.Application.Common;
using FinTrack.Application.DTOs;
using FinTrack.Application.Validators;
using FinTrack.Domain.Entities;
using FinTrack.Domain.Enums;
using FinTrack.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace FinTrack.Tests;

public class DomainAndIntegrationTests
{
    private static FinTrackDbContext CreateInMemoryDb()
    {
        var opts = new DbContextOptionsBuilder<FinTrackDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new FinTrackDbContext(opts);
    }

    [Theory]
    [InlineData(10000, 1.5, 150.00)]
    [InlineData(50000, 1.5, 750.00)]
    [InlineData(75000, 2.1, 1575.00)]
    [InlineData(95000, 1.95, 1852.50)]
    [InlineData(40000, 1.25, 500.00)]
    public void FinancialMath_CalculateCharge_UsesExactDecimal(decimal amount, decimal pct, decimal expected)
    {
        var actual = FinancialMath.CalculateCharge(amount, pct);
        Assert.Equal(expected, actual);
    }

    [Fact]
    public void Masking_Helpers_OnlyExposeLastFourDigits()
    {
        Assert.Equal("•••• •••• •••• 4582", FinancialMath.MaskCardLastFour("4111111111114582"));
        Assert.Equal("XXXXXXXX4821", FinancialMath.MaskAccountLastFour("123456784821"));
    }

    [Fact]
    public async Task CardChargeHistory_PreservesPreviousRates_AndTransactionSnapshotUnchanged()
    {
        await using var db = CreateInMemoryDb();
        var role = new Role { Name = StaffRoles.SuperAdmin };
        var staff = new Staff { StaffCode = "STF-001", FullName = "Admin", Email = "a@f.local", Username = "admin", PasswordHash = "hash", Role = role };
        var customer = new Customer { CustomerCode = "FT-1001", FullName = "Ravi Kumar", MobileNumber = "9876543210", Address = "MG Rd", City = "Bengaluru", State = "KA", Pincode = "560001", AadhaarRef = "XXXX-0142", PanRef = "DEMO-42K" };
        var card = new Card
        {
            CardCode = "CRD-2001", Customer = customer, CardType = CardTypes.Debit, CardNetwork = "Visa",
            BankName = "HDFC", CardLabel = "HDFC Debit", MaskedCardNumber = "•••• •••• •••• 4582",
            LastFourDigits = "4582", ChargePercentage = 1.50m, EffectiveDate = new DateOnly(2026, 1, 1), AddedByStaff = staff
        };
        var txn = new TransactionRecord
        {
            TransactionCode = "TXN-2026-0001", Customer = customer, Card = card,
            OriginalAmount = 10000m, AppliedPercentage = card.ChargePercentage,
            CalculatedCharges = FinancialMath.CalculateCharge(10000m, card.ChargePercentage),
            ActualTransferredAmount = 9850m, TransactionDate = new DateOnly(2026, 5, 1),
            TransactionTime = new TimeOnly(10, 0), ExternalReference = "EXT-001", RecordedByStaff = staff
        };

        db.AddRange(role, staff, customer, card, txn);
        await db.SaveChangesAsync();

        // Now update card rate from 1.5% -> 2.0%
        db.CardChargeHistories.Add(new CardChargeHistory
        {
            CardId = card.Id, PreviousPercentage = 1.50m, NewPercentage = 2.00m,
            EffectiveDate = new DateOnly(2026, 7, 1), ChangedByStaffId = staff.Id, Reason = "Revision"
        });
        card.ChargePercentage = 2.00m;
        await db.SaveChangesAsync();

        var reloadedTxn = await db.Transactions.FirstAsync(t => t.Id == txn.Id);
        var history = await db.CardChargeHistories.Where(h => h.CardId == card.Id).ToListAsync();

        Assert.Equal(1.50m, reloadedTxn.AppliedPercentage);
        Assert.Equal(150.00m, reloadedTxn.CalculatedCharges);
        Assert.Single(history);
        Assert.Equal(1.50m, history[0].PreviousPercentage);
        Assert.Equal(2.00m, history[0].NewPercentage);
    }

    [Fact]
    public void Dues_PartialAndFullPayments_ComputeExactOutstandingBalance()
    {
        var due = new CustomerDue { TotalPayable = 1852.50m, PaidAmount = 0m, OutstandingBalance = 1852.50m, Status = DueStatuses.Pending };

        // Partial payment
        due.PaidAmount += 1000.00m;
        due.OutstandingBalance = due.TotalPayable - due.PaidAmount;
        due.Status = due.OutstandingBalance == 0 ? DueStatuses.Paid : DueStatuses.PartiallyPaid;
        Assert.Equal(852.50m, due.OutstandingBalance);
        Assert.Equal(DueStatuses.PartiallyPaid, due.Status);

        // Final payment
        due.PaidAmount += 852.50m;
        due.OutstandingBalance = due.TotalPayable - due.PaidAmount;
        due.Status = due.OutstandingBalance == 0 ? DueStatuses.Paid : DueStatuses.PartiallyPaid;
        Assert.Equal(0.00m, due.OutstandingBalance);
        Assert.Equal(DueStatuses.Paid, due.Status);
    }

    [Fact]
    public void PasswordHasher_RejectsWrongPassword()
    {
        var hasher = new PasswordHasher<Staff>();
        var staff = new Staff { Username = "arvind.admin" };
        staff.PasswordHash = hasher.HashPassword(staff, "StrongP@ssword!1");

        Assert.Equal(PasswordVerificationResult.Success, hasher.VerifyHashedPassword(staff, staff.PasswordHash, "StrongP@ssword!1"));
        Assert.Equal(PasswordVerificationResult.Failed, hasher.VerifyHashedPassword(staff, staff.PasswordHash, "wrong-password"));
    }

    [Fact]
    public void Validators_EnforceLastFourDigitsOnly_AndPositiveAmounts()
    {
        var cardValidator = new CreateCardRequestValidator();
        var badCard = new CreateCardRequest(Guid.NewGuid().ToString(), "Debit", "Visa", "HDFC", "Test", "4111222233334444", 1.5m, "2026-01-01", "Active", null);
        Assert.False(cardValidator.Validate(badCard).IsValid);

        var txnValidator = new CreateTransactionRequestValidator();
        var badTxn = new CreateTransactionRequest(Guid.NewGuid().ToString(), Guid.NewGuid().ToString(), null, -100m, 1.5m, 0m, "2026-01-01", "10:00", "EXT-1", "Recorded", null, null);
        Assert.False(txnValidator.Validate(badTxn).IsValid);
    }
}
