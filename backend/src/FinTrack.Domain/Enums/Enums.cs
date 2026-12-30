namespace FinTrack.Domain.Enums;

public static class StaffRoles
{
    public const string SuperAdmin = "Super Admin";
    public const string Admin = "Admin";
    public const string Staff = "Staff";
    public const string AccountsStaff = "Accounts Staff";
    public const string Auditor = "Auditor";

    public static readonly string[] All = [SuperAdmin, Admin, Staff, AccountsStaff, Auditor];
}

public static class StaffStatuses
{
    public const string Active = "Active";
    public const string Inactive = "Inactive";
}

public static class CustomerStatuses
{
    public const string Active = "Active";
    public const string Inactive = "Inactive";
    public const string Suspended = "Suspended";
}

public static class KycStatuses
{
    public const string NotSubmitted = "Not Submitted";
    public const string Pending = "Pending";
    public const string Verified = "Verified";
    public const string Rejected = "Rejected";
    public const string Expired = "Expired";
}

public static class KycDocumentTypes
{
    public const string Aadhaar = "Aadhaar";
    public const string Pan = "PAN";
}

public static class CardTypes
{
    public const string Debit = "Debit";
    public const string Credit = "Credit";
}

public static class CardStatuses
{
    public const string Active = "Active";
    public const string Inactive = "Inactive";
    public const string Blocked = "Blocked";
}

public static class BankAccountStatuses
{
    public const string Active = "Active";
    public const string Inactive = "Inactive";
    public const string Closed = "Closed";
}

public static class TransactionStatuses
{
    public const string Recorded = "Recorded";
    public const string Verified = "Verified";
    public const string Disputed = "Disputed";
    public const string Cancelled = "Cancelled";
}

public static class DueStatuses
{
    public const string Pending = "Pending";
    public const string PartiallyPaid = "Partially Paid";
    public const string Paid = "Paid";
    public const string Overdue = "Overdue";
    public const string Waived = "Waived";
}

public static class PermissionCodes
{
    public const string CustomersRead = "customers.read";
    public const string CustomersWrite = "customers.write";
    public const string CardsRead = "cards.read";
    public const string CardsWrite = "cards.write";
    public const string CardsRateUpdate = "cards.rate.update";
    public const string BankAccountsRead = "bank_accounts.read";
    public const string BankAccountsWrite = "bank_accounts.write";
    public const string TransactionsRead = "transactions.read";
    public const string TransactionsCreate = "transactions.create";
    public const string TransactionsVerify = "transactions.verify";
    public const string KycRead = "kyc.read";
    public const string KycUpdate = "kyc.update";
    public const string DuesRead = "dues.read";
    public const string DuesManage = "dues.manage";
    public const string DocumentsRead = "documents.read";
    public const string DocumentsManage = "documents.manage";
    public const string ReportsRead = "reports.read";
    public const string ReportsExport = "reports.export";
    public const string StaffManage = "staff.manage";
    public const string AuditLogsRead = "audit_logs.read";
}
