namespace FinTrack.Application.DTOs;

// Auth
public record LoginRequest(string Identifier, string Password, bool RememberMe = false);
public record RefreshTokenRequest(string RefreshToken);
public record AuthResponse(
    StaffDto Staff,
    string Token,
    string RefreshToken,
    DateTime ExpiresAt
);

// Staff
public record StaffDto(
    string Id,
    string StaffCode,
    string FullName,
    string Email,
    string Username,
    string MobileNumber,
    string Role,
    string Department,
    string Status,
    string LastLoginAt,
    string CreatedAt
);

public record CreateStaffRequest(
    string FullName,
    string Email,
    string Username,
    string MobileNumber,
    string Role,
    string Department,
    string Password
);

public record UpdateStaffStatusRequest(string Status);
public record UpdateStaffRoleRequest(string Role);

// Dashboard
public record DashboardMetricsDto(
    int TotalCustomers,
    int ActiveCustomers,
    int TotalCards,
    int ActiveCards,
    int TotalBankAccounts,
    int TransactionsToday,
    int MonthlyTransactions,
    int PendingKycRecords,
    decimal OutstandingDuesAmount,
    int OutstandingDuesCount,
    decimal MonthlyRecordedVolume,
    decimal MonthlyCalculatedCharges
);

// Customers
public record CustomerDto(
    string Id,
    string CustomerId,
    string FullName,
    string MobileNumber,
    string? AlternateMobileNumber,
    string? Email,
    string Address,
    string City,
    string State,
    string Pincode,
    string AadhaarRef,
    string PanRef,
    string AadhaarStatus,
    string PanStatus,
    string Status,
    string AssignedStaffId,
    string AssignedStaffName,
    string? Notes,
    string CreatedAt,
    string UpdatedAt
);

public record CustomerListItemDto(
    string Id,
    string CustomerId,
    string FullName,
    string MobileNumber,
    string? AlternateMobileNumber,
    string? Email,
    string Address,
    string City,
    string State,
    string Pincode,
    string AadhaarRef,
    string PanRef,
    string AadhaarStatus,
    string PanStatus,
    string Status,
    string AssignedStaffId,
    string AssignedStaffName,
    string? Notes,
    string CreatedAt,
    string UpdatedAt,
    int CardCount,
    int BankAccountCount
);

public record CreateCustomerRequest(
    string FullName,
    string MobileNumber,
    string? AlternateMobileNumber,
    string? Email,
    string Address,
    string City,
    string State,
    string Pincode,
    string AadhaarRef,
    string PanRef,
    string AadhaarStatus,
    string PanStatus,
    string? AssignedStaffId,
    string? Notes
);

public record UpdateCustomerRequest(
    string? FullName,
    string? MobileNumber,
    string? AlternateMobileNumber,
    string? Email,
    string? Address,
    string? City,
    string? State,
    string? Pincode,
    string? Status,
    string? AssignedStaffId,
    string? Notes
);

// Cards & Charge History
public record CardChargeHistoryDto(
    string Id,
    string CardId,
    decimal? PreviousPercentage,
    decimal NewPercentage,
    string EffectiveDate,
    string ChangedByStaffId,
    string ChangedByStaffName,
    string Reason,
    string CreatedAt
);

public record CardDto(
    string Id,
    string CardId,
    string CustomerId,
    string CustomerCode,
    string CustomerName,
    string CardType,
    string CardNetwork,
    string BankName,
    string CardLabel,
    string MaskedCardNumber,
    string LastFourDigits,
    decimal ChargePercentage,
    string EffectiveDate,
    string Status,
    string AddedByStaffId,
    string AddedByStaffName,
    string? Notes,
    string CreatedAt,
    IReadOnlyList<CardChargeHistoryDto> ChargeHistory
);

public record CreateCardRequest(
    string CustomerId,
    string CardType,
    string CardNetwork,
    string BankName,
    string CardLabel,
    string LastFourDigits,
    decimal ChargePercentage,
    string EffectiveDate,
    string Status,
    string? Notes
);

public record UpdateCardChargeRequest(
    decimal NewPercentage,
    string EffectiveDate,
    string Reason
);

public record UpdateCardRequest(
    string? CardLabel,
    string? BankName,
    string? CardNetwork,
    string? Notes
);

public record UpdateCardStatusRequest(string Status);

// Bank Accounts
public record BankAccountDto(
    string Id,
    string AccountId,
    string CustomerId,
    string CustomerCode,
    string CustomerName,
    string BankName,
    string AccountHolderName,
    string MaskedAccountNumber,
    string AccountType,
    string IfscCode,
    string Branch,
    string Status,
    bool IsPrimary,
    string CreatedAt
);

public record CreateBankAccountRequest(
    string CustomerId,
    string BankName,
    string AccountHolderName,
    string LastFourDigits,
    string AccountType,
    string IfscCode,
    string Branch,
    string Status,
    bool IsPrimary = false
);

public record UpdateBankAccountRequest(
    string? BankName,
    string? AccountHolderName,
    string? AccountType,
    string? IfscCode,
    string? Branch,
    string? Status,
    bool? IsPrimary
);

// Transactions (external record only)
public record TransactionDto(
    string Id,
    string TransactionId,
    string CustomerId,
    string CustomerCode,
    string CustomerName,
    string CardId,
    string CardCode,
    string CardType,
    string MaskedCardNumber,
    string? BankAccountId,
    decimal OriginalAmount,
    decimal AppliedPercentage,
    decimal CalculatedCharges,
    decimal ActualTransferredAmount,
    string TransactionDate,
    string TransactionTime,
    string ExternalReference,
    string Status,
    string? Remarks,
    string RecordedByStaffId,
    string RecordedByStaffName,
    string CreatedAt
);

public record CreateTransactionRequest(
    string CustomerId,
    string CardId,
    string? BankAccountId,
    decimal OriginalAmount,
    decimal AppliedPercentage,
    decimal ActualTransferredAmount,
    string TransactionDate,
    string TransactionTime,
    string ExternalReference,
    string Status,
    string? Remarks,
    string? IdempotencyKey
);

public record UpdateTransactionStatusRequest(string Status, string? Remarks);

// KYC
public record KycRecordDto(
    string Id,
    string KycId,
    string CustomerId,
    string CustomerCode,
    string CustomerName,
    string DocumentType,
    string MaskedReference,
    string Status,
    string VerificationMethod,
    string? VerificationReference,
    string? VerificationDate,
    string? ExpiryDate,
    string? VerifiedByStaffId,
    string? VerifiedByStaffName,
    string? Remarks,
    string UpdatedAt
);

public record UpdateKycRequest(
    string Status,
    string VerificationMethod,
    string? VerificationReference,
    string? Remarks
);

// Dues & Payments
public record DuePaymentDto(
    string Id,
    string PaymentDate,
    decimal Amount,
    string Method,
    string Reference,
    string RecordedByStaffName,
    string? Notes
);

public record CustomerDueDto(
    string Id,
    string DueId,
    string CustomerId,
    string CustomerCode,
    string CustomerName,
    string ChargeDescription,
    string? RelatedTransactionRef,
    decimal TotalPayable,
    decimal PaidAmount,
    decimal OutstandingBalance,
    string DueDate,
    string Status,
    IReadOnlyList<DuePaymentDto> PaymentHistory,
    string CreatedAt,
    string UpdatedAt
);

public record CreateDueRequest(
    string CustomerId,
    string ChargeDescription,
    string? RelatedTransactionRef,
    decimal TotalPayable,
    string DueDate
);

public record UpdateDueRequest(
    string? ChargeDescription,
    string? DueDate,
    string? Status
);

public record RecordDuePaymentRequest(
    decimal Amount,
    string PaymentDate,
    string Method,
    string Reference,
    string? Notes
);

// Documents
public record DocumentDto(
    string Id,
    string CustomerId,
    string Title,
    string Category,
    string FileName,
    string FileSize,
    string ReferenceNumber,
    bool IsArchived,
    string UploadedByStaffName,
    string UploadedAt
);

// Audit Logs
public record AuditLogDto(
    string Id,
    string StaffId,
    string StaffName,
    string StaffRole,
    string Action,
    string Module,
    string RecordReference,
    string? CustomerId,
    string Description,
    string IpAddress,
    string Timestamp
);
