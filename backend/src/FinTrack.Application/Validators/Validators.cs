using FinTrack.Application.DTOs;
using FinTrack.Domain.Enums;
using FluentValidation;

namespace FinTrack.Application.Validators;

public class LoginRequestValidator : AbstractValidator<LoginRequest>
{
    public LoginRequestValidator()
    {
        RuleFor(x => x.Identifier).NotEmpty().MaximumLength(180);
        RuleFor(x => x.Password).NotEmpty().MaximumLength(200);
    }
}

public class CreateCustomerRequestValidator : AbstractValidator<CreateCustomerRequest>
{
    public CreateCustomerRequestValidator()
    {
        RuleFor(x => x.FullName).NotEmpty().MinimumLength(2).MaximumLength(150);
        RuleFor(x => x.MobileNumber).Matches(@"^\d{10}$").WithMessage("Mobile number must be 10 digits.");
        RuleFor(x => x.AlternateMobileNumber)
            .Matches(@"^\d{10}$")
            .When(x => !string.IsNullOrWhiteSpace(x.AlternateMobileNumber));
        RuleFor(x => x.Email).EmailAddress().When(x => !string.IsNullOrWhiteSpace(x.Email));
        RuleFor(x => x.Address).NotEmpty().MinimumLength(5).MaximumLength(300);
        RuleFor(x => x.City).NotEmpty().MaximumLength(100);
        RuleFor(x => x.State).NotEmpty().MaximumLength(100);
        RuleFor(x => x.Pincode).Matches(@"^\d{6}$").WithMessage("Pincode must be 6 digits.");
        RuleFor(x => x.AadhaarRef).NotEmpty().MinimumLength(4).MaximumLength(60);
        RuleFor(x => x.PanRef).NotEmpty().MinimumLength(4).MaximumLength(60);
    }
}

public class CreateCardRequestValidator : AbstractValidator<CreateCardRequest>
{
    public CreateCardRequestValidator()
    {
        RuleFor(x => x.CustomerId).NotEmpty();
        RuleFor(x => x.CardType).Must(t => t is CardTypes.Debit or CardTypes.Credit);
        RuleFor(x => x.BankName).NotEmpty().MaximumLength(120);
        RuleFor(x => x.LastFourDigits).Matches(@"^\d{4}$").WithMessage("Only last 4 digits are allowed.");
        RuleFor(x => x.ChargePercentage).InclusiveBetween(0m, 25m);
        RuleFor(x => x.EffectiveDate).NotEmpty();
    }
}

public class UpdateCardChargeRequestValidator : AbstractValidator<UpdateCardChargeRequest>
{
    public UpdateCardChargeRequestValidator()
    {
        RuleFor(x => x.NewPercentage).InclusiveBetween(0m, 25m);
        RuleFor(x => x.EffectiveDate).NotEmpty();
        RuleFor(x => x.Reason).NotEmpty().MaximumLength(300);
    }
}

public class CreateBankAccountRequestValidator : AbstractValidator<CreateBankAccountRequest>
{
    public CreateBankAccountRequestValidator()
    {
        RuleFor(x => x.CustomerId).NotEmpty();
        RuleFor(x => x.BankName).NotEmpty().MaximumLength(120);
        RuleFor(x => x.AccountHolderName).NotEmpty().MaximumLength(150);
        RuleFor(x => x.LastFourDigits).Matches(@"^\d{4}$").WithMessage("Only masked last 4 digits are accepted.");
        RuleFor(x => x.AccountType).Must(t => t is "Savings" or "Current");
        RuleFor(x => x.IfscCode).NotEmpty().Matches(@"^[A-Za-z]{4}0[A-Za-z0-9]{6}$").WithMessage("Enter a valid 11-character IFSC code (e.g., HDFC0001234).");
        RuleFor(x => x.Branch).NotEmpty().MaximumLength(150);
    }
}

public class CreateTransactionRequestValidator : AbstractValidator<CreateTransactionRequest>
{
    public CreateTransactionRequestValidator()
    {
        RuleFor(x => x.CustomerId).NotEmpty();
        RuleFor(x => x.CardId).NotEmpty();
        RuleFor(x => x.OriginalAmount).GreaterThan(0m);
        RuleFor(x => x.AppliedPercentage).InclusiveBetween(0m, 25m);
        RuleFor(x => x.ActualTransferredAmount).GreaterThanOrEqualTo(0m);
        RuleFor(x => x.TransactionDate).NotEmpty();
        RuleFor(x => x.TransactionTime).NotEmpty();
        RuleFor(x => x.ExternalReference).NotEmpty().MaximumLength(120);
    }
}

public class CreateDueRequestValidator : AbstractValidator<CreateDueRequest>
{
    public CreateDueRequestValidator()
    {
        RuleFor(x => x.CustomerId).NotEmpty();
        RuleFor(x => x.ChargeDescription).NotEmpty().MaximumLength(300);
        RuleFor(x => x.TotalPayable).GreaterThan(0m);
        RuleFor(x => x.DueDate).NotEmpty();
    }
}

public class RecordDuePaymentRequestValidator : AbstractValidator<RecordDuePaymentRequest>
{
    public RecordDuePaymentRequestValidator()
    {
        RuleFor(x => x.Amount).GreaterThan(0m);
        RuleFor(x => x.PaymentDate).NotEmpty();
        RuleFor(x => x.Method).NotEmpty().MaximumLength(60);
        RuleFor(x => x.Reference).NotEmpty().MaximumLength(120);
    }
}

public class CreateStaffRequestValidator : AbstractValidator<CreateStaffRequest>
{
    public CreateStaffRequestValidator()
    {
        RuleFor(x => x.FullName).NotEmpty().MaximumLength(150);
        RuleFor(x => x.Email).NotEmpty().EmailAddress().MaximumLength(180);
        RuleFor(x => x.Username).NotEmpty().MinimumLength(3).MaximumLength(80);
        RuleFor(x => x.MobileNumber).Matches(@"^\d{10}$");
        RuleFor(x => x.Role).Must(r => StaffRoles.All.Contains(r));
        RuleFor(x => x.Password).NotEmpty().MinimumLength(8).MaximumLength(200);
    }
}
