using FinTrack.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace FinTrack.Infrastructure.Persistence;

public class FinTrackDbContext : DbContext
{
    public FinTrackDbContext(DbContextOptions<FinTrackDbContext> options) : base(options) { }

    public DbSet<Role> Roles => Set<Role>();
    public DbSet<Permission> Permissions => Set<Permission>();
    public DbSet<RolePermission> RolePermissions => Set<RolePermission>();
    public DbSet<Staff> Staff => Set<Staff>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<Customer> Customers => Set<Customer>();
    public DbSet<CustomerKyc> CustomerKycs => Set<CustomerKyc>();
    public DbSet<Card> Cards => Set<Card>();
    public DbSet<CardChargeHistory> CardChargeHistories => Set<CardChargeHistory>();
    public DbSet<BankAccount> BankAccounts => Set<BankAccount>();
    public DbSet<TransactionRecord> Transactions => Set<TransactionRecord>();
    public DbSet<CustomerDue> CustomerDues => Set<CustomerDue>();
    public DbSet<PaymentRecord> Payments => Set<PaymentRecord>();
    public DbSet<DocumentRecord> Documents => Set<DocumentRecord>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // Roles & Permissions
        modelBuilder.Entity<Role>(e =>
        {
            e.ToTable("roles");
            e.HasIndex(x => x.Name).IsUnique();
            e.Property(x => x.Name).HasMaxLength(60).IsRequired();
            e.Property(x => x.Description).HasMaxLength(250);
        });

        modelBuilder.Entity<Permission>(e =>
        {
            e.ToTable("permissions");
            e.HasIndex(x => x.Code).IsUnique();
            e.Property(x => x.Code).HasMaxLength(80).IsRequired();
            e.Property(x => x.Module).HasMaxLength(60).IsRequired();
            e.Property(x => x.Description).HasMaxLength(250);
        });

        modelBuilder.Entity<RolePermission>(e =>
        {
            e.ToTable("role_permissions");
            e.HasKey(x => new { x.RoleId, x.PermissionId });
            e.HasOne(x => x.Role).WithMany(r => r.RolePermissions).HasForeignKey(x => x.RoleId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Permission).WithMany(p => p.RolePermissions).HasForeignKey(x => x.PermissionId).OnDelete(DeleteBehavior.Cascade);
        });

        // Staff
        modelBuilder.Entity<Staff>(e =>
        {
            e.ToTable("staff");
            e.HasIndex(x => x.StaffCode).IsUnique();
            e.HasIndex(x => x.Email).IsUnique();
            e.HasIndex(x => x.Username).IsUnique();
            e.Property(x => x.StaffCode).HasMaxLength(20).IsRequired();
            e.Property(x => x.FullName).HasMaxLength(150).IsRequired();
            e.Property(x => x.Email).HasMaxLength(180).IsRequired();
            e.Property(x => x.Username).HasMaxLength(80).IsRequired();
            e.Property(x => x.MobileNumber).HasMaxLength(20).IsRequired();
            e.Property(x => x.PasswordHash).HasMaxLength(500).IsRequired();
            e.Property(x => x.Department).HasMaxLength(100);
            e.Property(x => x.Status).HasMaxLength(20).IsRequired();
            e.HasOne(x => x.Role).WithMany(r => r.StaffMembers).HasForeignKey(x => x.RoleId).OnDelete(DeleteBehavior.Restrict);
        });

        // Refresh Tokens
        modelBuilder.Entity<RefreshToken>(e =>
        {
            e.ToTable("refresh_tokens");
            e.HasIndex(x => x.TokenHash).IsUnique();
            e.HasIndex(x => x.StaffId);
            e.Property(x => x.TokenHash).HasMaxLength(128).IsRequired();
            e.Property(x => x.ReplacedByTokenHash).HasMaxLength(128);
            e.Property(x => x.CreatedByIp).HasMaxLength(64);
            e.HasOne(x => x.Staff).WithMany(s => s.RefreshTokens).HasForeignKey(x => x.StaffId).OnDelete(DeleteBehavior.Cascade);
        });

        // Customers
        modelBuilder.Entity<Customer>(e =>
        {
            e.ToTable("customers");
            e.HasIndex(x => x.CustomerCode).IsUnique();
            e.HasIndex(x => x.MobileNumber).IsUnique();
            e.HasIndex(x => x.FullName);
            e.HasIndex(x => x.Status);
            e.Property(x => x.CustomerCode).HasMaxLength(20).IsRequired();
            e.Property(x => x.FullName).HasMaxLength(150).IsRequired();
            e.Property(x => x.MobileNumber).HasMaxLength(20).IsRequired();
            e.Property(x => x.AlternateMobileNumber).HasMaxLength(20);
            e.Property(x => x.Email).HasMaxLength(180);
            e.Property(x => x.Address).HasMaxLength(300).IsRequired();
            e.Property(x => x.City).HasMaxLength(100).IsRequired();
            e.Property(x => x.State).HasMaxLength(100).IsRequired();
            e.Property(x => x.Pincode).HasMaxLength(12).IsRequired();
            e.Property(x => x.AadhaarRef).HasMaxLength(60).IsRequired();
            e.Property(x => x.PanRef).HasMaxLength(60).IsRequired();
            e.Property(x => x.AadhaarStatus).HasMaxLength(30).IsRequired();
            e.Property(x => x.PanStatus).HasMaxLength(30).IsRequired();
            e.Property(x => x.Status).HasMaxLength(30).IsRequired();
            e.HasOne(x => x.AssignedStaff).WithMany(s => s.AssignedCustomers).HasForeignKey(x => x.AssignedStaffId).OnDelete(DeleteBehavior.SetNull);
        });

        // Customer KYC
        modelBuilder.Entity<CustomerKyc>(e =>
        {
            e.ToTable("customer_kyc");
            e.HasIndex(x => x.KycCode).IsUnique();
            e.HasIndex(x => new { x.CustomerId, x.DocumentType }).IsUnique();
            e.HasIndex(x => x.Status);
            e.Property(x => x.KycCode).HasMaxLength(30).IsRequired();
            e.Property(x => x.DocumentType).HasMaxLength(20).IsRequired();
            e.Property(x => x.MaskedReference).HasMaxLength(60).IsRequired();
            e.Property(x => x.EncryptedReference).HasMaxLength(500);
            e.Property(x => x.Status).HasMaxLength(30).IsRequired();
            e.Property(x => x.VerificationMethod).HasMaxLength(60).IsRequired();
            e.Property(x => x.VerificationReference).HasMaxLength(100);
            e.HasOne(x => x.Customer).WithMany(c => c.KycRecords).HasForeignKey(x => x.CustomerId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.VerifiedByStaff).WithMany().HasForeignKey(x => x.VerifiedByStaffId).OnDelete(DeleteBehavior.SetNull);
        });

        // Cards (strictly percentage-based; no CVV/PIN/OTP)
        modelBuilder.Entity<Card>(e =>
        {
            e.ToTable("cards");
            e.HasIndex(x => x.CardCode).IsUnique();
            e.HasIndex(x => x.CustomerId);
            e.HasIndex(x => x.LastFourDigits);
            e.HasIndex(x => x.Status);
            e.Property(x => x.CardCode).HasMaxLength(20).IsRequired();
            e.Property(x => x.CardType).HasMaxLength(20).IsRequired();
            e.Property(x => x.CardNetwork).HasMaxLength(30).IsRequired();
            e.Property(x => x.BankName).HasMaxLength(120).IsRequired();
            e.Property(x => x.CardLabel).HasMaxLength(150).IsRequired();
            e.Property(x => x.MaskedCardNumber).HasMaxLength(32).IsRequired();
            e.Property(x => x.LastFourDigits).HasMaxLength(4).IsRequired();
            e.Property(x => x.ChargePercentage).HasPrecision(5, 2).IsRequired();
            e.Property(x => x.Status).HasMaxLength(20).IsRequired();
            e.HasOne(x => x.Customer).WithMany(c => c.Cards).HasForeignKey(x => x.CustomerId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.AddedByStaff).WithMany().HasForeignKey(x => x.AddedByStaffId).OnDelete(DeleteBehavior.Restrict);
        });

        // Card Charge History (immutable)
        modelBuilder.Entity<CardChargeHistory>(e =>
        {
            e.ToTable("card_charge_history");
            e.HasIndex(x => new { x.CardId, x.EffectiveDate });
            e.Property(x => x.PreviousPercentage).HasPrecision(5, 2);
            e.Property(x => x.NewPercentage).HasPrecision(5, 2).IsRequired();
            e.Property(x => x.Reason).HasMaxLength(300).IsRequired();
            e.HasOne(x => x.Card).WithMany(c => c.ChargeHistory).HasForeignKey(x => x.CardId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.ChangedByStaff).WithMany().HasForeignKey(x => x.ChangedByStaffId).OnDelete(DeleteBehavior.Restrict);
        });

        // Bank Accounts
        modelBuilder.Entity<BankAccount>(e =>
        {
            e.ToTable("bank_accounts");
            e.HasIndex(x => x.AccountCode).IsUnique();
            e.HasIndex(x => x.CustomerId);
            e.HasIndex(x => x.IfscCode);
            e.Property(x => x.AccountCode).HasMaxLength(20).IsRequired();
            e.Property(x => x.BankName).HasMaxLength(120).IsRequired();
            e.Property(x => x.AccountHolderName).HasMaxLength(150).IsRequired();
            e.Property(x => x.MaskedAccountNumber).HasMaxLength(32).IsRequired();
            e.Property(x => x.AccountType).HasMaxLength(20).IsRequired();
            e.Property(x => x.IfscCode).HasMaxLength(20).IsRequired();
            e.Property(x => x.Branch).HasMaxLength(150).IsRequired();
            e.Property(x => x.Status).HasMaxLength(20).IsRequired();
            e.HasOne(x => x.Customer).WithMany(c => c.BankAccounts).HasForeignKey(x => x.CustomerId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.CreatedByStaff).WithMany().HasForeignKey(x => x.CreatedByStaffId).OnDelete(DeleteBehavior.Restrict);
        });

        // Transactions (external record only; immutable AppliedPercentage snapshot)
        modelBuilder.Entity<TransactionRecord>(e =>
        {
            e.ToTable("transactions");
            e.HasIndex(x => x.TransactionCode).IsUnique();
            e.HasIndex(x => x.ExternalReference).IsUnique();
            e.HasIndex(x => x.IdempotencyKey).IsUnique().HasFilter("\"IdempotencyKey\" IS NOT NULL");
            e.HasIndex(x => x.CustomerId);
            e.HasIndex(x => x.CardId);
            e.HasIndex(x => x.TransactionDate);
            e.HasIndex(x => x.Status);
            e.Property(x => x.TransactionCode).HasMaxLength(30).IsRequired();
            e.Property(x => x.OriginalAmount).HasPrecision(18, 2).IsRequired();
            e.Property(x => x.AppliedPercentage).HasPrecision(5, 2).IsRequired();
            e.Property(x => x.CalculatedCharges).HasPrecision(18, 2).IsRequired();
            e.Property(x => x.ActualTransferredAmount).HasPrecision(18, 2).IsRequired();
            e.Property(x => x.ExternalReference).HasMaxLength(120).IsRequired();
            e.Property(x => x.IdempotencyKey).HasMaxLength(120);
            e.Property(x => x.Status).HasMaxLength(25).IsRequired();
            e.HasOne(x => x.Customer).WithMany(c => c.Transactions).HasForeignKey(x => x.CustomerId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Card).WithMany(c => c.Transactions).HasForeignKey(x => x.CardId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.BankAccount).WithMany().HasForeignKey(x => x.BankAccountId).OnDelete(DeleteBehavior.SetNull);
            e.HasOne(x => x.RecordedByStaff).WithMany().HasForeignKey(x => x.RecordedByStaffId).OnDelete(DeleteBehavior.Restrict);
        });

        // Customer Dues
        modelBuilder.Entity<CustomerDue>(e =>
        {
            e.ToTable("customer_dues");
            e.HasIndex(x => x.DueCode).IsUnique();
            e.HasIndex(x => x.CustomerId);
            e.HasIndex(x => x.DueDate);
            e.HasIndex(x => x.Status);
            e.Property(x => x.DueCode).HasMaxLength(20).IsRequired();
            e.Property(x => x.ChargeDescription).HasMaxLength(300).IsRequired();
            e.Property(x => x.RelatedTransactionRef).HasMaxLength(40);
            e.Property(x => x.TotalPayable).HasPrecision(18, 2).IsRequired();
            e.Property(x => x.PaidAmount).HasPrecision(18, 2).IsRequired();
            e.Property(x => x.OutstandingBalance).HasPrecision(18, 2).IsRequired();
            e.Property(x => x.Status).HasMaxLength(25).IsRequired();
            e.HasOne(x => x.Customer).WithMany(c => c.Dues).HasForeignKey(x => x.CustomerId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.CreatedByStaff).WithMany().HasForeignKey(x => x.CreatedByStaffId).OnDelete(DeleteBehavior.Restrict);
        });

        // Payments (manual external payment records)
        modelBuilder.Entity<PaymentRecord>(e =>
        {
            e.ToTable("payments");
            e.HasIndex(x => x.DueId);
            e.HasIndex(x => x.PaymentDate);
            e.Property(x => x.Amount).HasPrecision(18, 2).IsRequired();
            e.Property(x => x.Method).HasMaxLength(60).IsRequired();
            e.Property(x => x.Reference).HasMaxLength(120).IsRequired();
            e.HasOne(x => x.Due).WithMany(d => d.Payments).HasForeignKey(x => x.DueId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.RecordedByStaff).WithMany().HasForeignKey(x => x.RecordedByStaffId).OnDelete(DeleteBehavior.Restrict);
        });

        // Documents (metadata stored in DB; file binary stored outside wwwroot)
        modelBuilder.Entity<DocumentRecord>(e =>
        {
            e.ToTable("documents");
            e.HasIndex(x => x.CustomerId);
            e.HasIndex(x => x.StoredFileName).IsUnique();
            e.Property(x => x.Title).HasMaxLength(200).IsRequired();
            e.Property(x => x.Category).HasMaxLength(40).IsRequired();
            e.Property(x => x.OriginalFileName).HasMaxLength(255).IsRequired();
            e.Property(x => x.StoredFileName).HasMaxLength(120).IsRequired();
            e.Property(x => x.ContentType).HasMaxLength(120).IsRequired();
            e.Property(x => x.ReferenceNumber).HasMaxLength(80).IsRequired();
            e.HasOne(x => x.Customer).WithMany(c => c.Documents).HasForeignKey(x => x.CustomerId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.UploadedByStaff).WithMany().HasForeignKey(x => x.UploadedByStaffId).OnDelete(DeleteBehavior.Restrict);
        });

        // Audit Logs (append-only)
        modelBuilder.Entity<AuditLog>(e =>
        {
            e.ToTable("audit_logs");
            e.HasIndex(x => x.Timestamp);
            e.HasIndex(x => x.Module);
            e.HasIndex(x => x.CustomerId);
            e.HasIndex(x => x.StaffId);
            e.Property(x => x.StaffName).HasMaxLength(150).IsRequired();
            e.Property(x => x.StaffRole).HasMaxLength(60).IsRequired();
            e.Property(x => x.Action).HasMaxLength(50).IsRequired();
            e.Property(x => x.Module).HasMaxLength(60).IsRequired();
            e.Property(x => x.RecordReference).HasMaxLength(80).IsRequired();
            e.Property(x => x.Description).HasMaxLength(1000).IsRequired();
            e.Property(x => x.IpAddress).HasMaxLength(64);
        });
    }
}
