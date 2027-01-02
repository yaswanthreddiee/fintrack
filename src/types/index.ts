// FinTrack Domain Models & TypeScript Interfaces
// Structured to align 1:1 with future ASP.NET Core Web API DTOs (EF Core + PostgreSQL)

export type StaffRole = 'Super Admin' | 'Admin' | 'Staff' | 'Accounts Staff' | 'Auditor';

export type StaffStatus = 'Active' | 'Inactive' | 'Pending Approval' | 'Rejected';
export type StaffApprovalStatus = 'PENDING_APPROVAL' | 'ACTIVE' | 'REJECTED' | 'INACTIVE';

export interface StaffMember {
  id: string;
  staffCode: string;
  fullName: string;
  email: string;
  username: string;
  mobileNumber: string;
  role: StaffRole;
  department: string;
  status: StaffStatus;
  approvalStatus?: StaffApprovalStatus;
  approvedBy?: string;
  approvedAt?: string;
  rejectedBy?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  lastLoginAt: string;
  createdAt: string;
}

export type PasswordResetStatus = 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'COMPLETED' | 'EXPIRED';

export interface PasswordResetRequest {
  id: string;
  staffId: string;
  staffCode: string;
  staffName: string;
  username: string;
  email: string;
  requestStatus: PasswordResetStatus;
  requestedByAdminId?: string;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  createdAt: string;
}

export type KycVerificationStatus = 'Not Submitted' | 'Pending' | 'Verified' | 'Rejected' | 'Expired';

export type CustomerStatus = 'Active' | 'Inactive' | 'Suspended';

export interface Customer {
  id: string;
  customerId: string; // Display ID e.g., FT-1001
  fullName: string;
  mobileNumber: string;
  alternateMobileNumber?: string;
  email?: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  aadhaarRef: string; // Masked / document reference only — never real Aadhaar
  panRef: string; // Masked / document reference only — never real PAN
  aadhaarStatus: KycVerificationStatus;
  panStatus: KycVerificationStatus;
  status: CustomerStatus;
  assignedStaffId: string;
  assignedStaffName: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type CardType = 'Debit' | 'Credit';
export type CardNetwork = 'Visa' | 'Mastercard' | 'RuPay' | 'Amex';
export type CardStatus = 'Active' | 'Inactive' | 'Blocked';

export interface CardChargeHistoryEntry {
  id: string;
  cardId: string;
  previousPercentage: number | null;
  newPercentage: number;
  effectiveDate: string;
  changedByStaffId: string;
  changedByStaffName: string;
  reason: string;
  createdAt: string;
}

export interface CustomerCard {
  id: string;
  cardId: string; // e.g., CRD-2001
  customerId: string;
  customerCode: string;
  customerName: string;
  cardType: CardType;
  cardNetwork: CardNetwork;
  bankName: string;
  cardLabel: string;
  maskedCardNumber: string; // e.g., •••• •••• •••• 4582
  lastFourDigits: string;
  chargePercentage: number; // Percentage only (e.g., 1.5 means 1.5%)
  effectiveDate: string;
  status: CardStatus;
  addedByStaffId: string;
  addedByStaffName: string;
  notes?: string;
  createdAt: string;
  chargeHistory: CardChargeHistoryEntry[];
}

export type BankAccountType = 'Savings' | 'Current';
export type BankAccountStatus = 'Active' | 'Inactive' | 'Closed';

export interface BankAccount {
  id: string;
  accountId: string;
  customerId: string;
  customerCode: string;
  customerName: string;
  bankName: string;
  accountHolderName: string;
  maskedAccountNumber: string; // e.g., XXXXXXXX4821
  accountType: BankAccountType;
  ifscCode: string;
  branch: string;
  status: BankAccountStatus;
  isPrimary: boolean;
  createdAt: string;
}

export type TransactionStatus = 'Recorded' | 'Verified' | 'Disputed' | 'Cancelled';

export interface TransactionRecord {
  id: string;
  transactionId: string; // Internal record ID e.g., TXN-2026-0001
  customerId: string;
  customerCode: string;
  customerName: string;
  cardId: string;
  cardCode: string;
  cardType: CardType;
  maskedCardNumber: string;
  bankAccountId?: string;
  originalAmount: number;
  appliedPercentage: number; // Snapshot at the time of transaction
  calculatedCharges: number; // originalAmount * appliedPercentage / 100
  actualTransferredAmount: number; // Entered manually by staff (not assumed net amount)
  transactionDate: string; // YYYY-MM-DD
  transactionTime: string; // HH:mm
  externalReference: string; // External app reference ID
  status: TransactionStatus;
  remarks?: string;
  recordedByStaffId: string;
  recordedByStaffName: string;
  createdAt: string;
}

export type KycDocumentType = 'Aadhaar' | 'PAN';
export type KycVerificationMethod = 'Manual Document Check' | 'In-Person Verification' | 'Copy Uploaded (Pending Review)' | 'Not Verified';

export interface KycRecord {
  id: string;
  kycId: string;
  customerId: string;
  customerCode: string;
  customerName: string;
  documentType: KycDocumentType;
  maskedReference: string;
  status: KycVerificationStatus;
  verificationMethod: KycVerificationMethod;
  verificationReference?: string;
  verificationDate?: string;
  expiryDate?: string;
  verifiedByStaffId?: string;
  verifiedByStaffName?: string;
  remarks?: string;
  updatedAt: string;
}

export type DueStatus = 'Pending' | 'Partially Paid' | 'Paid' | 'Overdue' | 'Waived';
export type PaymentRecordMethod = 'Cash' | 'External Bank Transfer' | 'UPI (Recorded Externally)' | 'Cheque' | 'Adjustment';

export interface DuePaymentEntry {
  id: string;
  paymentDate: string;
  amount: number;
  method: PaymentRecordMethod;
  reference: string;
  recordedByStaffName: string;
  notes?: string;
}

export interface CustomerDue {
  id: string;
  dueId: string;
  customerId: string;
  customerCode: string;
  customerName: string;
  chargeDescription: string;
  relatedTransactionRef?: string;
  totalPayable: number;
  paidAmount: number;
  outstandingBalance: number;
  dueDate: string;
  status: DueStatus;
  paymentHistory: DuePaymentEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface CustomerDocument {
  id: string;
  customerId: string;
  title: string;
  category: 'KYC' | 'Agreement' | 'Bank Proof' | 'Card Authorization' | 'Other';
  fileName: string;
  fileSize: string;
  referenceNumber: string;
  uploadedByStaffName: string;
  uploadedAt: string;
}

export interface AuditLog {
  id: string;
  staffId: string;
  staffName: string;
  staffRole: StaffRole;
  action: 'Created' | 'Updated' | 'Deleted' | 'Status Changed' | 'Rate Updated' | 'Verified' | 'Logged In' | 'Payment Recorded' | 'Viewed';
  module:
    | 'Auth'
    | 'Customers'
    | 'Cards'
    | 'Card Charge Lookup'
    | 'Bank Accounts'
    | 'Transactions'
    | 'KYC'
    | 'Dues & Payments'
    | 'Staff'
    | 'Reports'
    | 'Settings';
  recordReference: string;
  customerId?: string;
  description: string;
  ipAddress: string;
  timestamp: string;
}

export interface DashboardMetrics {
  totalCustomers: number;
  activeCustomers: number;
  totalCards: number;
  activeCards: number;
  totalBankAccounts: number;
  transactionsToday: number;
  monthlyTransactions: number;
  pendingKycRecords: number;
  outstandingDuesAmount: number;
  outstandingDuesCount: number;
  monthlyRecordedVolume: number;
  monthlyCalculatedCharges: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ApiResponse<T> {
  data: T;
  message?: string;
  timestamp: string;
}

// Form Input Types
export interface CreateCustomerInput {
  fullName: string;
  mobileNumber: string;
  alternateMobileNumber?: string;
  email?: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  aadhaarRef: string;
  panRef: string;
  aadhaarStatus: KycVerificationStatus;
  panStatus: KycVerificationStatus;
  assignedStaffId?: string;
  notes?: string;
}

export interface CreateCardInput {
  customerId: string;
  cardType: CardType;
  cardNetwork: CardNetwork;
  bankName: string;
  cardLabel: string;
  lastFourDigits: string;
  chargePercentage: number;
  effectiveDate: string;
  status: CardStatus;
  notes?: string;
}

export interface UpdateCardChargeInput {
  cardId: string;
  newPercentage: number;
  effectiveDate: string;
  reason: string;
}

export interface CreateBankAccountInput {
  customerId: string;
  bankName: string;
  accountHolderName: string;
  lastFourDigits: string;
  accountType: BankAccountType;
  ifscCode: string;
  branch: string;
  status: BankAccountStatus;
  isPrimary?: boolean;
}

export interface CreateTransactionInput {
  customerId: string;
  cardId: string;
  bankAccountId?: string;
  originalAmount: number;
  appliedPercentage: number;
  actualTransferredAmount: number;
  transactionDate: string;
  transactionTime: string;
  externalReference: string;
  status: TransactionStatus;
  remarks?: string;
}

export interface RecordDuePaymentInput {
  dueId: string;
  amount: number;
  paymentDate: string;
  method: PaymentRecordMethod;
  reference: string;
  notes?: string;
}

export interface CreateDueInput {
  customerId: string;
  chargeDescription: string;
  relatedTransactionRef?: string;
  totalPayable: number;
  dueDate: string;
}

export interface AuthSession {
  staff: StaffMember;
  token: string;
  isDemoSession: true;
  signedInAt: string;
}
