using FinTrack.Domain.Entities;
using FinTrack.Domain.Enums;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace FinTrack.Infrastructure.Persistence;

public static class DbInitializer
{
    public static async Task InitializeAsync(
        FinTrackDbContext db,
        IPasswordHasher<Staff> passwordHasher,
        IConfiguration config,
        ILogger logger,
        bool seedDevelopmentData)
    {
        // Ensure roles & permissions exist in all environments
        await SeedRolesAndPermissionsAsync(db);

        // Bootstrap initial Super Admin from environment/config (never hardcode production passwords)
        await EnsureBootstrapSuperAdminAsync(db, passwordHasher, config, logger);

        if (seedDevelopmentData && !await db.Customers.AnyAsync())
        {
            logger.LogInformation("Seeding fictional development dataset for FinTrack...");
            await SeedDevelopmentDatasetAsync(db, passwordHasher);
        }
    }

    private static async Task SeedRolesAndPermissionsAsync(FinTrackDbContext db)
    {
        var permissionDefs = new (string Code, string Module, string Desc)[]
        {
            (PermissionCodes.CustomersRead, "Customers", "View customer directory and profiles"),
            (PermissionCodes.CustomersWrite, "Customers", "Create and edit customer records"),
            (PermissionCodes.CardsRead, "Cards", "View cards and perform charge percentage lookup"),
            (PermissionCodes.CardsWrite, "Cards", "Add and toggle customer cards"),
            (PermissionCodes.CardsRateUpdate, "Cards", "Update card charge percentages (preserves history)"),
            (PermissionCodes.BankAccountsRead, "Bank Accounts", "View masked bank accounts"),
            (PermissionCodes.BankAccountsWrite, "Bank Accounts", "Add/update bank account references"),
            (PermissionCodes.TransactionsRead, "Transactions", "View recorded external transactions"),
            (PermissionCodes.TransactionsCreate, "Transactions", "Record externally executed transactions"),
            (PermissionCodes.TransactionsVerify, "Transactions", "Verify or correct transaction record status"),
            (PermissionCodes.KycRead, "KYC", "View masked KYC records"),
            (PermissionCodes.KycUpdate, "KYC", "Update internal manual KYC status"),
            (PermissionCodes.DuesRead, "Dues & Payments", "View dues and payment history"),
            (PermissionCodes.DuesManage, "Dues & Payments", "Create dues and record external payments"),
            (PermissionCodes.DocumentsRead, "Documents", "List and download authorized documents"),
            (PermissionCodes.DocumentsManage, "Documents", "Upload and archive customer documents"),
            (PermissionCodes.ReportsRead, "Reports", "View operational reports"),
            (PermissionCodes.ReportsExport, "Reports", "Export CSV/PDF reports"),
            (PermissionCodes.StaffManage, "Staff", "Manage staff accounts and roles"),
            (PermissionCodes.AuditLogsRead, "Audit Logs", "View immutable audit logs"),
        };

        var existingPerms = await db.Permissions.ToDictionaryAsync(p => p.Code);
        foreach (var (code, module, desc) in permissionDefs)
        {
            if (!existingPerms.ContainsKey(code))
            {
                var p = new Permission { Code = code, Module = module, Description = desc };
                db.Permissions.Add(p);
                existingPerms[code] = p;
            }
        }

        var roleDefs = new Dictionary<string, (string Desc, string[] Perms)>
        {
            [StaffRoles.SuperAdmin] = ("Full system administration", permissionDefs.Select(x => x.Code).ToArray()),
            [StaffRoles.Admin] = ("Operations administration", permissionDefs.Select(x => x.Code).Where(c => c != PermissionCodes.StaffManage).ToArray()),
            [StaffRoles.Staff] = ("Customer desk operations", [
                PermissionCodes.CustomersRead, PermissionCodes.CustomersWrite,
                PermissionCodes.CardsRead, PermissionCodes.CardsWrite,
                PermissionCodes.BankAccountsRead, PermissionCodes.BankAccountsWrite,
                PermissionCodes.TransactionsRead, PermissionCodes.TransactionsCreate,
                PermissionCodes.KycRead, PermissionCodes.KycUpdate,
                PermissionCodes.DuesRead, PermissionCodes.DuesManage,
                PermissionCodes.DocumentsRead, PermissionCodes.DocumentsManage
            ]),
            [StaffRoles.AccountsStaff] = ("Accounts & reconciliation", [
                PermissionCodes.CustomersRead, PermissionCodes.CardsRead,
                PermissionCodes.BankAccountsRead,
                PermissionCodes.TransactionsRead, PermissionCodes.TransactionsCreate, PermissionCodes.TransactionsVerify,
                PermissionCodes.KycRead,
                PermissionCodes.DuesRead, PermissionCodes.DuesManage,
                PermissionCodes.DocumentsRead,
                PermissionCodes.ReportsRead, PermissionCodes.ReportsExport
            ]),
            [StaffRoles.Auditor] = ("Read-only compliance & audit", [
                PermissionCodes.CustomersRead, PermissionCodes.CardsRead,
                PermissionCodes.BankAccountsRead, PermissionCodes.TransactionsRead,
                PermissionCodes.KycRead, PermissionCodes.DuesRead,
                PermissionCodes.DocumentsRead, PermissionCodes.ReportsRead,
                PermissionCodes.AuditLogsRead
            ]),
        };

        await db.SaveChangesAsync();

        var existingRoles = await db.Roles.Include(r => r.RolePermissions).ToDictionaryAsync(r => r.Name);
        foreach (var (name, (desc, perms)) in roleDefs)
        {
            if (!existingRoles.TryGetValue(name, out var role))
            {
                role = new Role { Name = name, Description = desc };
                db.Roles.Add(role);
                await db.SaveChangesAsync();
                existingRoles[name] = role;
            }

            var currentPermIds = role.RolePermissions.Select(rp => rp.PermissionId).ToHashSet();
            foreach (var code in perms)
            {
                var perm = existingPerms[code];
                if (!currentPermIds.Contains(perm.Id))
                {
                    db.RolePermissions.Add(new RolePermission { RoleId = role.Id, PermissionId = perm.Id });
                }
            }
        }

        await db.SaveChangesAsync();
    }

    private static async Task EnsureBootstrapSuperAdminAsync(
        FinTrackDbContext db,
        IPasswordHasher<Staff> passwordHasher,
        IConfiguration config,
        ILogger logger)
    {
        if (await db.Staff.AnyAsync()) return;

        var email = config["BootstrapAdmin:Email"];
        var username = config["BootstrapAdmin:Username"] ?? "arvind.admin";
        var password = config["BootstrapAdmin:Password"];

        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password))
        {
            logger.LogWarning(
                "No staff accounts exist and BootstrapAdmin:Email / BootstrapAdmin:Password are not configured. " +
                "Set FINTRACK_BOOTSTRAP_EMAIL / BootstrapAdmin__Password environment variables before first startup.");
            return;
        }

        var superAdminRole = await db.Roles.FirstAsync(r => r.Name == StaffRoles.SuperAdmin);
        var admin = new Staff
        {
            StaffCode = "STF-001",
            FullName = config["BootstrapAdmin:FullName"] ?? "Arvind Menon",
            Email = email.Trim().ToLowerInvariant(),
            Username = username.Trim().ToLowerInvariant(),
            MobileNumber = config["BootstrapAdmin:MobileNumber"] ?? "9845001101",
            Department = "Management",
            RoleId = superAdminRole.Id,
            Status = StaffStatuses.Active,
        };
        admin.PasswordHash = passwordHasher.HashPassword(admin, password);

        db.Staff.Add(admin);
        db.AuditLogs.Add(new AuditLog
        {
            StaffId = admin.Id,
            StaffName = admin.FullName,
            StaffRole = StaffRoles.SuperAdmin,
            Action = "Created",
            Module = "Staff",
            RecordReference = admin.StaffCode,
            Description = "Initial Super Admin account bootstrapped from environment configuration.",
            IpAddress = "system",
        });

        await db.SaveChangesAsync();
        logger.LogInformation("Bootstrapped initial Super Admin account ({Username}).", admin.Username);
    }

    private static async Task SeedDevelopmentDatasetAsync(FinTrackDbContext db, IPasswordHasher<Staff> passwordHasher)
    {
        var admin = await db.Staff.FirstOrDefaultAsync();
        if (admin == null) return;

        var customerRole = await db.Roles.FirstAsync(r => r.Name == StaffRoles.Staff);
        var devStaff = new Staff
        {
            StaffCode = "STF-002",
            FullName = "Karthik Rao",
            Email = "karthik.rao@fintrack.internal",
            Username = "karthik.rao",
            MobileNumber = "9845001103",
            Department = "Customer Desk",
            RoleId = customerRole.Id,
            Status = StaffStatuses.Active,
        };
        devStaff.PasswordHash = passwordHasher.HashPassword(devStaff, Guid.NewGuid().ToString("N"));
        db.Staff.Add(devStaff);

        // Fictional Ravi Kumar (FT-1001) matching frontend demo dataset
        var ravi = new Customer
        {
            CustomerCode = "FT-1001",
            FullName = "Ravi Kumar",
            MobileNumber = "9876543210",
            AlternateMobileNumber = "9876543299",
            Email = "ravi.kumar@example.invalid",
            Address = "42, MG Road, Indiranagar",
            City = "Bengaluru",
            State = "Karnataka",
            Pincode = "560038",
            AadhaarRef = "XXXX-XXXX-0142",
            PanRef = "DEMO-A****42K",
            AadhaarStatus = KycStatuses.Verified,
            PanStatus = KycStatuses.Verified,
            Status = CustomerStatuses.Active,
            AssignedStaffId = devStaff.Id,
            Notes = "Regular fictional dev customer.",
        };
        db.Customers.Add(ravi);

        db.CustomerKycs.AddRange(
            new CustomerKyc { KycCode = "KYC-A-001", CustomerId = ravi.Id, DocumentType = KycDocumentTypes.Aadhaar, MaskedReference = ravi.AadhaarRef, Status = KycStatuses.Verified, VerificationMethod = "Manual Document Check", VerificationDate = new DateOnly(2026, 1, 12), VerifiedByStaffId = admin.Id, Remarks = "Fictional dev record (not official govt verification)." },
            new CustomerKyc { KycCode = "KYC-P-001", CustomerId = ravi.Id, DocumentType = KycDocumentTypes.Pan, MaskedReference = ravi.PanRef, Status = KycStatuses.Verified, VerificationMethod = "In-Person Verification", VerificationDate = new DateOnly(2026, 1, 12), VerifiedByStaffId = admin.Id, Remarks = "Fictional dev record (not official govt verification)." }
        );

        var card1 = new Card
        {
            CardCode = "CRD-2001", CustomerId = ravi.Id, CardType = CardTypes.Debit, CardNetwork = "Visa",
            BankName = "HDFC Bank", CardLabel = "HDFC Classic Debit", MaskedCardNumber = "•••• •••• •••• 4582",
            LastFourDigits = "4582", ChargePercentage = 1.50m, EffectiveDate = new DateOnly(2026, 7, 1),
            Status = CardStatuses.Active, AddedByStaffId = devStaff.Id,
        };
        var card2 = new Card
        {
            CardCode = "CRD-2002", CustomerId = ravi.Id, CardType = CardTypes.Credit, CardNetwork = "Mastercard",
            BankName = "ICICI Bank", CardLabel = "ICICI Coral Credit", MaskedCardNumber = "•••• •••• •••• 9012",
            LastFourDigits = "9012", ChargePercentage = 2.00m, EffectiveDate = new DateOnly(2026, 1, 15),
            Status = CardStatuses.Active, AddedByStaffId = devStaff.Id,
        };
        var card3 = new Card
        {
            CardCode = "CRD-2003", CustomerId = ravi.Id, CardType = CardTypes.Debit, CardNetwork = "RuPay",
            BankName = "State Bank of India", CardLabel = "SBI Platinum Debit", MaskedCardNumber = "•••• •••• •••• 7831",
            LastFourDigits = "7831", ChargePercentage = 1.80m, EffectiveDate = new DateOnly(2026, 4, 1),
            Status = CardStatuses.Active, AddedByStaffId = admin.Id,
        };
        db.Cards.AddRange(card1, card2, card3);

        db.CardChargeHistories.AddRange(
            new CardChargeHistory { CardId = card1.Id, PreviousPercentage = null, NewPercentage = 1.75m, EffectiveDate = new DateOnly(2026, 1, 12), ChangedByStaffId = admin.Id, Reason = "Initial onboarding rate" },
            new CardChargeHistory { CardId = card1.Id, PreviousPercentage = 1.75m, NewPercentage = 1.50m, EffectiveDate = new DateOnly(2026, 7, 1), ChangedByStaffId = admin.Id, Reason = "Approved semi-annual rate revision" },
            new CardChargeHistory { CardId = card2.Id, PreviousPercentage = null, NewPercentage = 2.00m, EffectiveDate = new DateOnly(2026, 1, 15), ChangedByStaffId = devStaff.Id, Reason = "Initial onboarding rate" },
            new CardChargeHistory { CardId = card3.Id, PreviousPercentage = null, NewPercentage = 1.80m, EffectiveDate = new DateOnly(2026, 4, 1), ChangedByStaffId = admin.Id, Reason = "Initial onboarding rate" }
        );

        var bank = new BankAccount
        {
            AccountCode = "BNK-3001", CustomerId = ravi.Id, BankName = "HDFC Bank", AccountHolderName = "Ravi Kumar",
            MaskedAccountNumber = "XXXXXXXX4821", AccountType = "Savings", IfscCode = "HDFC0001234",
            Branch = "Indiranagar, Bengaluru", Status = BankAccountStatuses.Active, IsPrimary = true,
            CreatedByStaffId = devStaff.Id,
        };
        db.BankAccounts.Add(bank);

        db.Transactions.Add(new TransactionRecord
        {
            TransactionCode = "TXN-2026-0001", CustomerId = ravi.Id, CardId = card1.Id, BankAccountId = bank.Id,
            OriginalAmount = 50000.00m, AppliedPercentage = 1.50m, CalculatedCharges = 750.00m,
            ActualTransferredAmount = 49250.00m, TransactionDate = new DateOnly(2026, 12, 30),
            TransactionTime = new TimeOnly(9, 30), ExternalReference = "EXT-APP-884120",
            Status = TransactionStatuses.Recorded, RecordedByStaffId = devStaff.Id,
            Remarks = "Fictional dev transaction record",
        });

        await db.SaveChangesAsync();
    }
}
