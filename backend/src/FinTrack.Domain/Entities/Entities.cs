namespace FinTrack.Domain.Entities;

public abstract class BaseEntity
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public class Role : BaseEntity
{
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public ICollection<Staff> StaffMembers { get; set; } = new List<Staff>();
    public ICollection<RolePermission> RolePermissions { get; set; } = new List<RolePermission>();
}

public class Permission : BaseEntity
{
    public string Code { get; set; } = string.Empty;
    public string Module { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public ICollection<RolePermission> RolePermissions { get; set; } = new List<RolePermission>();
}

public class RolePermission
{
    public Guid RoleId { get; set; }
    public Role Role { get; set; } = null!;
    public Guid PermissionId { get; set; }
    public Permission Permission { get; set; } = null!;
}

public class Staff : BaseEntity
{
    public string StaffCode { get; set; } = string.Empty; // STF-001
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Username { get; set; } = string.Empty;
    public string MobileNumber { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public Guid RoleId { get; set; }
    public Role Role { get; set; } = null!;
    public string Department { get; set; } = string.Empty;
    public string Status { get; set; } = "Active";
    public DateTime? LastLoginAt { get; set; }

    public ICollection<RefreshToken> RefreshTokens { get; set; } = new List<RefreshToken>();
    public ICollection<Customer> AssignedCustomers { get; set; } = new List<Customer>();
}

public class RefreshToken : BaseEntity
{
    public Guid StaffId { get; set; }
    public Staff Staff { get; set; } = null!;
    public string TokenHash { get; set; } = string.Empty;
    public DateTime ExpiresAt { get; set; }
    public DateTime? RevokedAt { get; set; }
    public string? ReplacedByTokenHash { get; set; }
    public string? CreatedByIp { get; set; }

    public bool IsActive => RevokedAt == null && ExpiresAt > DateTime.UtcNow;
}

public class Customer : BaseEntity
{
    public string CustomerCode { get; set; } = string.Empty; // FT-1001
    public string FullName { get; set; } = string.Empty;
    public string MobileNumber { get; set; } = string.Empty;
    public string? AlternateMobileNumber { get; set; }
    public string? Email { get; set; }
    public string Address { get; set; } = string.Empty;
    public string City { get; set; } = string.Empty;
    public string State { get; set; } = string.Empty;
    public string Pincode { get; set; } = string.Empty;
    public string AadhaarRef { get; set; } = string.Empty; // Masked/reference only
    public string PanRef { get; set; } = string.Empty; // Masked/reference only
    public string AadhaarStatus { get; set; } = "Pending";
    public string PanStatus { get; set; } = "Pending";
    public string Status { get; set; } = "Active";
    public Guid? AssignedStaffId { get; set; }
    public Staff? AssignedStaff { get; set; }
    public string? Notes { get; set; }

    public ICollection<CustomerKyc> KycRecords { get; set; } = new List<CustomerKyc>();
    public ICollection<Card> Cards { get; set; } = new List<Card>();
    public ICollection<BankAccount> BankAccounts { get; set; } = new List<BankAccount>();
    public ICollection<TransactionRecord> Transactions { get; set; } = new List<TransactionRecord>();
    public ICollection<CustomerDue> Dues { get; set; } = new List<CustomerDue>();
    public ICollection<DocumentRecord> Documents { get; set; } = new List<DocumentRecord>();
}

public class CustomerKyc : BaseEntity
{
    public string KycCode { get; set; } = string.Empty; // KYC-A-001
    public Guid CustomerId { get; set; }
    public Customer Customer { get; set; } = null!;
    public string DocumentType { get; set; } = string.Empty; // Aadhaar | PAN
    public string MaskedReference { get; set; } = string.Empty;
    public string? EncryptedReference { get; set; } // Optional encrypted vault value
    public string Status { get; set; } = "Pending";
    public string VerificationMethod { get; set; } = "Not Verified";
    public string? VerificationReference { get; set; }
    public DateOnly? VerificationDate { get; set; }
    public DateOnly? ExpiryDate { get; set; }
    public Guid? VerifiedByStaffId { get; set; }
    public Staff? VerifiedByStaff { get; set; }
    public string? Remarks { get; set; }
}

// Note: Never store CVV, PIN, OTP, or full PAN card numbers.
public class Card : BaseEntity
{
    public string CardCode { get; set; } = string.Empty; // CRD-2001
    public Guid CustomerId { get; set; }
    public Customer Customer { get; set; } = null!;
    public string CardType { get; set; } = "Debit"; // Debit | Credit
    public string CardNetwork { get; set; } = "Visa";
    public string BankName { get; set; } = string.Empty;
    public string CardLabel { get; set; } = string.Empty;
    public string MaskedCardNumber { get; set; } = string.Empty; // •••• •••• •••• 4582
    public string LastFourDigits { get; set; } = string.Empty;
    public decimal ChargePercentage { get; set; } // numeric(5,2)
    public DateOnly EffectiveDate { get; set; }
    public string Status { get; set; } = "Active";
    public Guid AddedByStaffId { get; set; }
    public Staff AddedByStaff { get; set; } = null!;
    public string? Notes { get; set; }

    public ICollection<CardChargeHistory> ChargeHistory { get; set; } = new List<CardChargeHistory>();
    public ICollection<TransactionRecord> Transactions { get; set; } = new List<TransactionRecord>();
}

// Immutable history of percentage changes — never overwrite past entries.
public class CardChargeHistory : BaseEntity
{
    public Guid CardId { get; set; }
    public Card Card { get; set; } = null!;
    public decimal? PreviousPercentage { get; set; } // numeric(5,2)
    public decimal NewPercentage { get; set; } // numeric(5,2)
    public DateOnly EffectiveDate { get; set; }
    public Guid ChangedByStaffId { get; set; }
    public Staff ChangedByStaff { get; set; } = null!;
    public string Reason { get; set; } = string.Empty;
}

public class BankAccount : BaseEntity
{
    public string AccountCode { get; set; } = string.Empty; // BNK-3001
    public Guid CustomerId { get; set; }
    public Customer Customer { get; set; } = null!;
    public string BankName { get; set; } = string.Empty;
    public string AccountHolderName { get; set; } = string.Empty;
    public string MaskedAccountNumber { get; set; } = string.Empty; // XXXXXXXX4821
    public string AccountType { get; set; } = "Savings"; // Savings | Current
    public string IfscCode { get; set; } = string.Empty;
    public string Branch { get; set; } = string.Empty;
    public string Status { get; set; } = "Active";
    public bool IsPrimary { get; set; }
    public Guid CreatedByStaffId { get; set; }
    public Staff CreatedByStaff { get; set; } = null!;
}

// Records externally executed transactions only. Never transfers money.
public class TransactionRecord : BaseEntity
{
    public string TransactionCode { get; set; } = string.Empty; // TXN-2026-0001
    public Guid CustomerId { get; set; }
    public Customer Customer { get; set; } = null!;
    public Guid CardId { get; set; }
    public Card Card { get; set; } = null!;
    public Guid? BankAccountId { get; set; }
    public BankAccount? BankAccount { get; set; }

    public decimal OriginalAmount { get; set; } // numeric(18,2)
    public decimal AppliedPercentage { get; set; } // numeric(5,2) — immutable snapshot
    public decimal CalculatedCharges { get; set; } // numeric(18,2)
    public decimal ActualTransferredAmount { get; set; } // numeric(18,2) — entered manually by staff

    public DateOnly TransactionDate { get; set; }
    public TimeOnly TransactionTime { get; set; }
    public string ExternalReference { get; set; } = string.Empty; // Unique external app ref
    public string? IdempotencyKey { get; set; } // Optional duplicate-submission guard
    public string Status { get; set; } = "Recorded";
    public string? Remarks { get; set; }
    public Guid RecordedByStaffId { get; set; }
    public Staff RecordedByStaff { get; set; } = null!;
}

public class CustomerDue : BaseEntity
{
    public string DueCode { get; set; } = string.Empty; // DUE-4001
    public Guid CustomerId { get; set; }
    public Customer Customer { get; set; } = null!;
    public string ChargeDescription { get; set; } = string.Empty;
    public string? RelatedTransactionRef { get; set; }
    public decimal TotalPayable { get; set; } // numeric(18,2)
    public decimal PaidAmount { get; set; } // numeric(18,2)
    public decimal OutstandingBalance { get; set; } // numeric(18,2)
    public DateOnly DueDate { get; set; }
    public string Status { get; set; } = "Pending";
    public Guid CreatedByStaffId { get; set; }
    public Staff CreatedByStaff { get; set; } = null!;

    public ICollection<PaymentRecord> Payments { get; set; } = new List<PaymentRecord>();
}

public class PaymentRecord : BaseEntity
{
    public Guid DueId { get; set; }
    public CustomerDue Due { get; set; } = null!;
    public DateOnly PaymentDate { get; set; }
    public decimal Amount { get; set; } // numeric(18,2)
    public string Method { get; set; } = string.Empty;
    public string Reference { get; set; } = string.Empty;
    public string? Notes { get; set; }
    public Guid RecordedByStaffId { get; set; }
    public Staff RecordedByStaff { get; set; } = null!;
}

public class DocumentRecord : BaseEntity
{
    public Guid CustomerId { get; set; }
    public Customer Customer { get; set; } = null!;
    public string Title { get; set; } = string.Empty;
    public string Category { get; set; } = "Other"; // KYC | Agreement | Bank Proof | Card Authorization | Other
    public string OriginalFileName { get; set; } = string.Empty;
    public string StoredFileName { get; set; } = string.Empty; // Server-generated UUID filename
    public string ContentType { get; set; } = "application/octet-stream";
    public long FileSizeBytes { get; set; }
    public string ReferenceNumber { get; set; } = string.Empty;
    public bool IsArchived { get; set; }
    public Guid UploadedByStaffId { get; set; }
    public Staff UploadedByStaff { get; set; } = null!;
}

// Append-only audit log — not editable via application APIs.
public class AuditLog
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid? StaffId { get; set; }
    public string StaffName { get; set; } = string.Empty;
    public string StaffRole { get; set; } = string.Empty;
    public string Action { get; set; } = string.Empty;
    public string Module { get; set; } = string.Empty;
    public string RecordReference { get; set; } = string.Empty;
    public Guid? CustomerId { get; set; }
    public string? PreviousValueJson { get; set; }
    public string? NewValueJson { get; set; }
    public string Description { get; set; } = string.Empty;
    public string IpAddress { get; set; } = string.Empty;
    public DateTime Timestamp { get; set; } = DateTime.UtcNow;
}
