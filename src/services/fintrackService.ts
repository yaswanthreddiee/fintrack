import {
  initialAuditLogs,
  initialBankAccounts,
  initialCards,
  initialCustomers,
  initialDocuments,
  initialDues,
  initialKycRecords,
  initialStaff,
  initialTransactions,
} from '../mock/seedData';
import type {
  AuditLog,
  BankAccount,
  CreateBankAccountInput,
  CreateCardInput,
  CreateCustomerInput,
  CreateDueInput,
  CreateTransactionInput,
  Customer,
  CustomerCard,
  CustomerDocument,
  CustomerDue,
  DashboardMetrics,
  KycRecord,
  KycVerificationMethod,
  KycVerificationStatus,
  PaginatedResult,
  RecordDuePaymentInput,
  PasswordResetRequest,
  StaffMember,
  StaffRole,
  StaffStatus,
  TransactionRecord,
  TransactionStatus,
  UpdateCardChargeInput,
} from '../types';
import {
  calculateCharge,
  maskAccountLastFour,
  maskCardLastFour,
  todayIsoDate,
} from '../utils/formatters';
import { API_CONFIG, ApiError, apiDownload, apiRequest, simulateLatency } from './apiClient';

function qs(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v) !== '') sp.set(k, String(v));
  });
  const str = sp.toString();
  return str ? `?${str}` : '';
}

class MockDatabase {
  staff: StaffMember[] = structuredClone(initialStaff);
  customers: Customer[] = structuredClone(initialCustomers);
  cards: CustomerCard[] = structuredClone(initialCards);
  bankAccounts: BankAccount[] = structuredClone(initialBankAccounts);
  transactions: TransactionRecord[] = structuredClone(initialTransactions);
  kycRecords: KycRecord[] = structuredClone(initialKycRecords);
  dues: CustomerDue[] = structuredClone(initialDues);
  documents: CustomerDocument[] = structuredClone(initialDocuments);
  auditLogs: AuditLog[] = structuredClone(initialAuditLogs);

  private customerSeq = 1018;
  private cardSeq = 2026;
  private bankSeq = 3021;
  private txnSeq = 41;
  private dueSeq = 4008;
  private staffSeq = 6;

  nextCustomerCode() { this.customerSeq += 1; return `FT-${this.customerSeq}`; }
  nextCardCode() { this.cardSeq += 1; return `CRD-${this.cardSeq}`; }
  nextBankCode() { this.bankSeq += 1; return `BNK-${this.bankSeq}`; }
  nextTransactionCode() { this.txnSeq += 1; return `TXN-2026-${String(this.txnSeq).padStart(4, '0')}`; }
  nextDueCode() { this.dueSeq += 1; return `DUE-${this.dueSeq}`; }
  nextStaffCode() { this.staffSeq += 1; return `STF-${String(this.staffSeq).padStart(3, '0')}`; }

  addAudit(entry: Omit<AuditLog, 'id' | 'ipAddress' | 'timestamp'>) {
    this.auditLogs.unshift({
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      ipAddress: '10.0.1.14 (demo)',
      timestamp: new Date().toISOString(),
      ...entry,
    });
  }
}

const db = new MockDatabase();

const defaultActor = (): Pick<StaffMember, 'id' | 'fullName' | 'role'> => {
  const raw = sessionStorage.getItem('fintrack_demo_session') || localStorage.getItem('fintrack_demo_session');
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.staff) return { id: parsed.staff.id, fullName: parsed.staff.fullName, role: parsed.staff.role };
    } catch { /* fallback */ }
  }
  return { id: 'stf-1', fullName: 'Arvind Menon', role: 'Super Admin' };
};

export interface CustomerQueryParams {
  search?: string;
  kycStatus?: string;
  status?: string;
  sortBy?: 'name' | 'customerId' | 'createdAt' | 'cards';
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export const fintrackService = {
  // ---------------- DASHBOARD ----------------
  async getDashboardMetrics(): Promise<DashboardMetrics> {
    if (!API_CONFIG.useMockApi) {
      return apiRequest<DashboardMetrics>('/dashboard/metrics');
    }
    await simulateLatency(120);
    const today = todayIsoDate();
    const currentMonth = today.slice(0, 7);
    const monthlyTxns = db.transactions.filter((t) => t.transactionDate.startsWith(currentMonth));
    const pendingKyc = db.kycRecords.filter((k) => k.status === 'Pending' || k.status === 'Not Submitted').length;
    const openDues = db.dues.filter((d) => d.outstandingBalance > 0 && d.status !== 'Waived');
    return {
      totalCustomers: db.customers.length,
      activeCustomers: db.customers.filter((c) => c.status === 'Active').length,
      totalCards: db.cards.length,
      activeCards: db.cards.filter((c) => c.status === 'Active').length,
      totalBankAccounts: db.bankAccounts.length,
      transactionsToday: db.transactions.filter((t) => t.transactionDate === today).length,
      monthlyTransactions: monthlyTxns.length,
      pendingKycRecords: pendingKyc,
      outstandingDuesAmount: openDues.reduce((sum, d) => sum + d.outstandingBalance, 0),
      outstandingDuesCount: openDues.length,
      monthlyRecordedVolume: monthlyTxns.reduce((sum, t) => sum + t.originalAmount, 0),
      monthlyCalculatedCharges: monthlyTxns.reduce((sum, t) => sum + t.calculatedCharges, 0),
    };
  },

  // ---------------- CUSTOMERS ----------------
  async getCustomers(params: CustomerQueryParams = {}): Promise<PaginatedResult<Customer & { cardCount: number; bankAccountCount: number }>> {
    if (!API_CONFIG.useMockApi) {
      return apiRequest(`/customers${qs({ ...params })}`);
    }
    await simulateLatency(120);
    const { search = '', kycStatus = 'All', status = 'All', sortBy = 'createdAt', sortDir = 'desc', page = 1, pageSize = 10 } = params;
    const q = search.trim().toLowerCase();
    let list = db.customers.map((c) => ({
      ...c,
      cardCount: db.cards.filter((card) => card.customerId === c.id).length,
      bankAccountCount: db.bankAccounts.filter((b) => b.customerId === c.id).length,
    }));
    if (q) {
      list = list.filter((c) =>
        c.customerId.toLowerCase().includes(q) || c.fullName.toLowerCase().includes(q) ||
        c.mobileNumber.includes(q) || (c.alternateMobileNumber && c.alternateMobileNumber.includes(q)) ||
        c.city.toLowerCase().includes(q));
    }
    if (status !== 'All') list = list.filter((c) => c.status === status);
    if (kycStatus !== 'All') {
      list = kycStatus === 'Fully Verified'
        ? list.filter((c) => c.aadhaarStatus === 'Verified' && c.panStatus === 'Verified')
        : list.filter((c) => c.aadhaarStatus === kycStatus || c.panStatus === kycStatus);
    }
    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'name') cmp = a.fullName.localeCompare(b.fullName);
      else if (sortBy === 'customerId') cmp = a.customerId.localeCompare(b.customerId);
      else if (sortBy === 'cards') cmp = a.cardCount - b.cardCount;
      else cmp = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      return sortDir === 'asc' ? cmp : -cmp;
    });
    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    return { items: list.slice((safePage - 1) * pageSize, safePage * pageSize), total, page: safePage, pageSize, totalPages };
  },

  async getAllCustomersList(): Promise<Customer[]> {
    if (!API_CONFIG.useMockApi) return apiRequest<Customer[]>('/customers/all');
    await simulateLatency(80);
    return structuredClone(db.customers);
  },

  async getCustomerById(id: string): Promise<Customer | null> {
    if (!API_CONFIG.useMockApi) return apiRequest<Customer | null>(`/customers/${encodeURIComponent(id)}`);
    await simulateLatency(100);
    const found = db.customers.find((c) => c.id === id || c.customerId === id);
    return found ? structuredClone(found) : null;
  },

  async checkDuplicateMobile(mobileNumber: string, excludeCustomerId?: string): Promise<Customer | null> {
    if (!API_CONFIG.useMockApi) {
      return apiRequest<Customer | null>(`/customers/check-mobile${qs({ mobile: mobileNumber, excludeId: excludeCustomerId })}`);
    }
    const clean = mobileNumber.replace(/\D/g, '');
    if (clean.length < 10) return null;
    const found = db.customers.find((c) => c.mobileNumber.replace(/\D/g, '') === clean && c.id !== excludeCustomerId);
    return found ? structuredClone(found) : null;
  },

  async createCustomer(input: CreateCustomerInput): Promise<Customer> {
    if (!API_CONFIG.useMockApi) {
      return apiRequest<Customer>('/customers', { method: 'POST', body: JSON.stringify(input) });
    }
    await simulateLatency(220);
    const actor = defaultActor();
    const duplicate = db.customers.find((c) => c.mobileNumber.replace(/\D/g, '') === input.mobileNumber.replace(/\D/g, ''));
    if (duplicate) {
      throw new ApiError(`Duplicate mobile number detected: already assigned to ${duplicate.fullName} (${duplicate.customerId}).`, 409, 'DUPLICATE_MOBILE');
    }
    const assigned = db.staff.find((s) => s.id === input.assignedStaffId) || db.staff[2];
    const now = new Date().toISOString();
    const id = `cus-${Date.now()}`;
    const customerCode = db.nextCustomerCode();
    const newCustomer: Customer = {
      id, customerId: customerCode, fullName: input.fullName.trim(), mobileNumber: input.mobileNumber.trim(),
      alternateMobileNumber: input.alternateMobileNumber?.trim() || undefined, email: input.email?.trim() || undefined,
      address: input.address.trim(), city: input.city.trim(), state: input.state.trim(), pincode: input.pincode.trim(),
      aadhaarRef: input.aadhaarRef.trim(), panRef: input.panRef.trim(), aadhaarStatus: input.aadhaarStatus,
      panStatus: input.panStatus, status: 'Active', assignedStaffId: assigned.id, assignedStaffName: assigned.fullName,
      notes: input.notes?.trim() || undefined, createdAt: now, updatedAt: now,
    };
    db.customers.unshift(newCustomer);
    const seq = String(db.customers.length).padStart(3, '0');
    db.kycRecords.unshift(
      { id: `kyc-a-${id}`, kycId: `KYC-A-${seq}`, customerId: id, customerCode, customerName: newCustomer.fullName, documentType: 'Aadhaar', maskedReference: newCustomer.aadhaarRef, status: newCustomer.aadhaarStatus, verificationMethod: newCustomer.aadhaarStatus === 'Verified' ? 'Manual Document Check' : 'Not Verified', verificationDate: newCustomer.aadhaarStatus === 'Verified' ? todayIsoDate() : undefined, verifiedByStaffId: newCustomer.aadhaarStatus === 'Verified' ? actor.id : undefined, verifiedByStaffName: newCustomer.aadhaarStatus === 'Verified' ? actor.fullName : undefined, updatedAt: now },
      { id: `kyc-p-${id}`, kycId: `KYC-P-${seq}`, customerId: id, customerCode, customerName: newCustomer.fullName, documentType: 'PAN', maskedReference: newCustomer.panRef, status: newCustomer.panStatus, verificationMethod: newCustomer.panStatus === 'Verified' ? 'Manual Document Check' : 'Not Verified', verificationDate: newCustomer.panStatus === 'Verified' ? todayIsoDate() : undefined, verifiedByStaffId: newCustomer.panStatus === 'Verified' ? actor.id : undefined, verifiedByStaffName: newCustomer.panStatus === 'Verified' ? actor.fullName : undefined, updatedAt: now }
    );
    db.addAudit({ staffId: actor.id, staffName: actor.fullName, staffRole: actor.role, action: 'Created', module: 'Customers', recordReference: customerCode, customerId: id, description: `Registered new customer ${newCustomer.fullName} (${customerCode})` });
    return structuredClone(newCustomer);
  },

  async updateCustomer(id: string, patch: Partial<Customer>): Promise<Customer> {
    if (!API_CONFIG.useMockApi) {
      return apiRequest<Customer>(`/customers/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(patch) });
    }
    await simulateLatency(180);
    const idx = db.customers.findIndex((c) => c.id === id);
    if (idx === -1) throw new ApiError('Customer not found.', 404);
    const updated: Customer = { ...db.customers[idx], ...patch, updatedAt: new Date().toISOString() };
    db.customers[idx] = updated;
    const actor = defaultActor();
    db.addAudit({ staffId: actor.id, staffName: actor.fullName, staffRole: actor.role, action: 'Updated', module: 'Customers', recordReference: updated.customerId, customerId: updated.id, description: `Updated customer details for ${updated.fullName}` });
    return structuredClone(updated);
  },

  // ---------------- CARDS ----------------
  async getCards(filters?: { customerId?: string; search?: string; cardType?: string; status?: string }): Promise<CustomerCard[]> {
    if (!API_CONFIG.useMockApi) return apiRequest(`/cards${qs({ ...filters })}`);
    await simulateLatency(110);
    let list = structuredClone(db.cards);
    if (filters?.customerId) list = list.filter((c) => c.customerId === filters.customerId);
    if (filters?.cardType && filters.cardType !== 'All') list = list.filter((c) => c.cardType === filters.cardType);
    if (filters?.status && filters.status !== 'All') list = list.filter((c) => c.status === filters.status);
    if (filters?.search?.trim()) {
      const q = filters.search.trim().toLowerCase();
      list = list.filter((c) => c.cardId.toLowerCase().includes(q) || c.customerName.toLowerCase().includes(q) || c.customerCode.toLowerCase().includes(q) || c.bankName.toLowerCase().includes(q) || c.lastFourDigits.includes(q));
    }
    return list;
  },

  async createCard(input: CreateCardInput): Promise<CustomerCard> {
    if (!API_CONFIG.useMockApi) return apiRequest<CustomerCard>('/cards', { method: 'POST', body: JSON.stringify(input) });
    await simulateLatency(200);
    const customer = db.customers.find((c) => c.id === input.customerId);
    if (!customer) throw new ApiError('Customer not found.', 404);
    const actor = defaultActor();
    const now = new Date().toISOString();
    const cardId = `crd-${Date.now()}`;
    const cardCode = db.nextCardCode();
    const lastFour = input.lastFourDigits.replace(/\D/g, '').slice(-4);
    const newCard: CustomerCard = {
      id: cardId, cardId: cardCode, customerId: customer.id, customerCode: customer.customerId, customerName: customer.fullName,
      cardType: input.cardType, cardNetwork: input.cardNetwork, bankName: input.bankName.trim(), cardLabel: input.cardLabel.trim() || `${input.bankName.trim()} ${input.cardType}`,
      maskedCardNumber: maskCardLastFour(lastFour), lastFourDigits: lastFour, chargePercentage: Number(input.chargePercentage),
      effectiveDate: input.effectiveDate, status: input.status, addedByStaffId: actor.id, addedByStaffName: actor.fullName,
      notes: input.notes?.trim() || undefined, createdAt: now,
      chargeHistory: [{ id: `ch-${Date.now()}`, cardId, previousPercentage: null, newPercentage: Number(input.chargePercentage), effectiveDate: input.effectiveDate, changedByStaffId: actor.id, changedByStaffName: actor.fullName, reason: 'Initial card charge percentage setup', createdAt: now }],
    };
    db.cards.unshift(newCard);
    db.addAudit({ staffId: actor.id, staffName: actor.fullName, staffRole: actor.role, action: 'Created', module: 'Cards', recordReference: cardCode, customerId: customer.id, description: `Added ${newCard.cardType} card •••• ${lastFour} at ${newCard.chargePercentage}% for ${customer.fullName}` });
    return structuredClone(newCard);
  },

  async updateCardCharge(input: UpdateCardChargeInput): Promise<CustomerCard> {
    if (!API_CONFIG.useMockApi) {
      return apiRequest<CustomerCard>(`/cards/${encodeURIComponent(input.cardId)}/charge-rate`, {
        method: 'POST',
        body: JSON.stringify({ newPercentage: input.newPercentage, effectiveDate: input.effectiveDate, reason: input.reason }),
      });
    }
    await simulateLatency(200);
    const card = db.cards.find((c) => c.id === input.cardId);
    if (!card) throw new ApiError('Card not found.', 404);
    const actor = defaultActor();
    const prev = card.chargePercentage;
    card.chargeHistory = [...card.chargeHistory, { id: `ch-${Date.now()}`, cardId: card.id, previousPercentage: prev, newPercentage: Number(input.newPercentage), effectiveDate: input.effectiveDate, changedByStaffId: actor.id, changedByStaffName: actor.fullName, reason: input.reason.trim() || 'Authorized percentage revision', createdAt: new Date().toISOString() }];
    card.chargePercentage = Number(input.newPercentage);
    card.effectiveDate = input.effectiveDate;
    db.addAudit({ staffId: actor.id, staffName: actor.fullName, staffRole: actor.role, action: 'Rate Updated', module: 'Cards', recordReference: card.cardId, customerId: card.customerId, description: `Updated charge percentage on ${card.cardType} •••• ${card.lastFourDigits} from ${prev}% to ${card.chargePercentage}% (effective ${input.effectiveDate})` });
    return structuredClone(card);
  },

  async toggleCardStatus(cardId: string, status: CustomerCard['status']): Promise<CustomerCard> {
    if (!API_CONFIG.useMockApi) {
      return apiRequest<CustomerCard>(`/cards/${encodeURIComponent(cardId)}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
    }
    await simulateLatency(160);
    const card = db.cards.find((c) => c.id === cardId);
    if (!card) throw new ApiError('Card not found.', 404);
    card.status = status;
    const actor = defaultActor();
    db.addAudit({ staffId: actor.id, staffName: actor.fullName, staffRole: actor.role, action: 'Status Changed', module: 'Cards', recordReference: card.cardId, customerId: card.customerId, description: `Changed card •••• ${card.lastFourDigits} status to ${status}` });
    return structuredClone(card);
  },

  // ---------------- BANK ACCOUNTS ----------------
  async getBankAccounts(filters?: { customerId?: string; search?: string; status?: string }): Promise<BankAccount[]> {
    if (!API_CONFIG.useMockApi) return apiRequest(`/bank-accounts${qs({ ...filters })}`);
    await simulateLatency(110);
    let list = structuredClone(db.bankAccounts);
    if (filters?.customerId) list = list.filter((b) => b.customerId === filters.customerId);
    if (filters?.status && filters.status !== 'All') list = list.filter((b) => b.status === filters.status);
    if (filters?.search?.trim()) {
      const q = filters.search.trim().toLowerCase();
      list = list.filter((b) => b.customerName.toLowerCase().includes(q) || b.customerCode.toLowerCase().includes(q) || b.bankName.toLowerCase().includes(q) || b.ifscCode.toLowerCase().includes(q) || b.maskedAccountNumber.toLowerCase().includes(q));
    }
    return list;
  },

  async createBankAccount(input: CreateBankAccountInput): Promise<BankAccount> {
    if (!API_CONFIG.useMockApi) return apiRequest<BankAccount>('/bank-accounts', { method: 'POST', body: JSON.stringify(input) });
    await simulateLatency(200);
    const customer = db.customers.find((c) => c.id === input.customerId);
    if (!customer) throw new ApiError('Customer not found.', 404);
    const actor = defaultActor();
    const account: BankAccount = {
      id: `bnk-${Date.now()}`, accountId: db.nextBankCode(), customerId: customer.id, customerCode: customer.customerId, customerName: customer.fullName,
      bankName: input.bankName.trim(), accountHolderName: input.accountHolderName.trim(), maskedAccountNumber: maskAccountLastFour(input.lastFourDigits),
      accountType: input.accountType, ifscCode: input.ifscCode.trim().toUpperCase(), branch: input.branch.trim(), status: input.status, isPrimary: Boolean(input.isPrimary), createdAt: new Date().toISOString(),
    };
    db.bankAccounts.unshift(account);
    db.addAudit({ staffId: actor.id, staffName: actor.fullName, staffRole: actor.role, action: 'Created', module: 'Bank Accounts', recordReference: account.accountId, customerId: customer.id, description: `Added ${account.bankName} ${account.accountType} account (${account.maskedAccountNumber}) for ${customer.fullName}` });
    return structuredClone(account);
  },

  async updateBankAccount(id: string, patch: { bankName?: string; accountHolderName?: string; accountType?: BankAccount['accountType']; ifscCode?: string; branch?: string; status?: BankAccount['status'] }): Promise<BankAccount> {
    if (!API_CONFIG.useMockApi) {
      return apiRequest<BankAccount>(`/bank-accounts/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(patch) });
    }
    await simulateLatency(160);
    const acc = db.bankAccounts.find((b) => b.id === id);
    if (!acc) throw new ApiError('Bank account not found.', 404);
    Object.assign(acc, patch);
    return structuredClone(acc);
  },

  async toggleBankAccountStatus(id: string, status: BankAccount['status']): Promise<BankAccount> {
    if (!API_CONFIG.useMockApi) {
      await apiRequest(`/bank-accounts/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
      const list = await this.getBankAccounts();
      const updated = list.find((b) => b.id === id);
      if (!updated) throw new ApiError('Bank account not found.', 404);
      return updated;
    }
    await simulateLatency(140);
    const acc = db.bankAccounts.find((b) => b.id === id);
    if (!acc) throw new ApiError('Bank account not found.', 404);
    acc.status = status;
    return structuredClone(acc);
  },

  // ---------------- TRANSACTIONS ----------------
  async getTransactions(filters?: { customerId?: string; search?: string; status?: string; dateFrom?: string; dateTo?: string }): Promise<TransactionRecord[]> {
    if (!API_CONFIG.useMockApi) return apiRequest(`/transactions${qs({ ...filters })}`);
    await simulateLatency(110);
    let list = structuredClone(db.transactions);
    if (filters?.customerId) list = list.filter((t) => t.customerId === filters.customerId);
    if (filters?.status && filters.status !== 'All') list = list.filter((t) => t.status === filters.status);
    if (filters?.dateFrom) list = list.filter((t) => t.transactionDate >= filters.dateFrom!);
    if (filters?.dateTo) list = list.filter((t) => t.transactionDate <= filters.dateTo!);
    if (filters?.search?.trim()) {
      const q = filters.search.trim().toLowerCase();
      list = list.filter((t) => t.transactionId.toLowerCase().includes(q) || t.customerName.toLowerCase().includes(q) || t.customerCode.toLowerCase().includes(q) || t.externalReference.toLowerCase().includes(q) || t.maskedCardNumber.includes(q));
    }
    return list.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  },

  async createTransaction(input: CreateTransactionInput): Promise<TransactionRecord> {
    if (!API_CONFIG.useMockApi) {
      return apiRequest<TransactionRecord>('/transactions', {
        method: 'POST',
        headers: { 'Idempotency-Key': `${input.externalReference}-${Date.now()}` },
        body: JSON.stringify(input),
      });
    }
    await simulateLatency(220);
    const customer = db.customers.find((c) => c.id === input.customerId);
    const card = db.cards.find((c) => c.id === input.cardId);
    if (!customer || !card) throw new ApiError('Customer or card not found.', 404);
    const actor = defaultActor();
    const record: TransactionRecord = {
      id: `txn-${Date.now()}`, transactionId: db.nextTransactionCode(), customerId: customer.id, customerCode: customer.customerId, customerName: customer.fullName,
      cardId: card.id, cardCode: card.cardId, cardType: card.cardType, maskedCardNumber: card.maskedCardNumber, bankAccountId: input.bankAccountId || undefined,
      originalAmount: Number(input.originalAmount), appliedPercentage: Number(input.appliedPercentage),
      calculatedCharges: calculateCharge(input.originalAmount, input.appliedPercentage), actualTransferredAmount: Number(input.actualTransferredAmount),
      transactionDate: input.transactionDate, transactionTime: input.transactionTime, externalReference: input.externalReference.trim(),
      status: input.status, remarks: input.remarks?.trim() || undefined, recordedByStaffId: actor.id, recordedByStaffName: actor.fullName, createdAt: new Date().toISOString(),
    };
    db.transactions.unshift(record);
    db.addAudit({ staffId: actor.id, staffName: actor.fullName, staffRole: actor.role, action: 'Created', module: 'Transactions', recordReference: record.transactionId, customerId: customer.id, description: `Recorded external transaction of ₹${record.originalAmount.toLocaleString('en-IN')} (${card.maskedCardNumber} @ ${record.appliedPercentage}%) — ref ${record.externalReference}` });
    return structuredClone(record);
  },

  async updateTransactionStatus(id: string, status: TransactionStatus): Promise<TransactionRecord> {
    if (!API_CONFIG.useMockApi) {
      return apiRequest<TransactionRecord>(`/transactions/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
    }
    await simulateLatency(140);
    const txn = db.transactions.find((t) => t.id === id);
    if (!txn) throw new ApiError('Transaction record not found.', 404);
    txn.status = status;
    const actor = defaultActor();
    db.addAudit({ staffId: actor.id, staffName: actor.fullName, staffRole: actor.role, action: 'Status Changed', module: 'Transactions', recordReference: txn.transactionId, customerId: txn.customerId, description: `Marked transaction ${txn.transactionId} as ${status}` });
    return structuredClone(txn);
  },

  // ---------------- KYC ----------------
  async getKycRecords(filters?: { customerId?: string; status?: string; documentType?: string; search?: string }): Promise<KycRecord[]> {
    if (!API_CONFIG.useMockApi) return apiRequest(`/kyc${qs({ ...filters })}`);
    await simulateLatency(110);
    let list = structuredClone(db.kycRecords);
    if (filters?.customerId) list = list.filter((k) => k.customerId === filters.customerId);
    if (filters?.status && filters.status !== 'All') list = list.filter((k) => k.status === filters.status);
    if (filters?.documentType && filters.documentType !== 'All') list = list.filter((k) => k.documentType === filters.documentType);
    if (filters?.search?.trim()) {
      const q = filters.search.trim().toLowerCase();
      list = list.filter((k) => k.customerName.toLowerCase().includes(q) || k.customerCode.toLowerCase().includes(q) || k.maskedReference.toLowerCase().includes(q) || k.kycId.toLowerCase().includes(q));
    }
    return list;
  },

  async updateKycStatus(id: string, payload: { status: KycVerificationStatus; verificationMethod: KycVerificationMethod; verificationReference?: string; remarks?: string }): Promise<KycRecord> {
    if (!API_CONFIG.useMockApi) return apiRequest<KycRecord>(`/kyc/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) });
    await simulateLatency(180);
    const record = db.kycRecords.find((k) => k.id === id);
    if (!record) throw new ApiError('KYC record not found.', 404);
    const actor = defaultActor();
    const now = new Date().toISOString();
    record.status = payload.status;
    record.verificationMethod = payload.verificationMethod;
    record.verificationReference = payload.verificationReference?.trim() || record.verificationReference;
    record.remarks = payload.remarks?.trim() || record.remarks;
    record.updatedAt = now;
    if (payload.status === 'Verified') { record.verificationDate = todayIsoDate(); record.verifiedByStaffId = actor.id; record.verifiedByStaffName = actor.fullName; }
    const customer = db.customers.find((c) => c.id === record.customerId);
    if (customer) { if (record.documentType === 'Aadhaar') customer.aadhaarStatus = payload.status; else customer.panStatus = payload.status; customer.updatedAt = now; }
    db.addAudit({ staffId: actor.id, staffName: actor.fullName, staffRole: actor.role, action: payload.status === 'Verified' ? 'Verified' : 'Status Changed', module: 'KYC', recordReference: record.kycId, customerId: record.customerId, description: `Updated ${record.documentType} KYC status to ${payload.status} for ${record.customerName}` });
    return structuredClone(record);
  },

  // ---------------- DUES & PAYMENTS ----------------
  async getDues(filters?: { customerId?: string; status?: string; search?: string }): Promise<CustomerDue[]> {
    if (!API_CONFIG.useMockApi) return apiRequest(`/dues${qs({ ...filters })}`);
    await simulateLatency(110);
    let list = structuredClone(db.dues);
    if (filters?.customerId) list = list.filter((d) => d.customerId === filters.customerId);
    if (filters?.status && filters.status !== 'All') list = list.filter((d) => d.status === filters.status);
    if (filters?.search?.trim()) {
      const q = filters.search.trim().toLowerCase();
      list = list.filter((d) => d.dueId.toLowerCase().includes(q) || d.customerName.toLowerCase().includes(q) || d.customerCode.toLowerCase().includes(q) || d.chargeDescription.toLowerCase().includes(q));
    }
    return list;
  },

  async createDue(input: CreateDueInput): Promise<CustomerDue> {
    if (!API_CONFIG.useMockApi) return apiRequest<CustomerDue>('/dues', { method: 'POST', body: JSON.stringify(input) });
    await simulateLatency(180);
    const customer = db.customers.find((c) => c.id === input.customerId);
    if (!customer) throw new ApiError('Customer not found.', 404);
    const actor = defaultActor();
    const now = new Date().toISOString();
    const due: CustomerDue = { id: `due-${Date.now()}`, dueId: db.nextDueCode(), customerId: customer.id, customerCode: customer.customerId, customerName: customer.fullName, chargeDescription: input.chargeDescription.trim(), relatedTransactionRef: input.relatedTransactionRef?.trim() || undefined, totalPayable: Number(input.totalPayable), paidAmount: 0, outstandingBalance: Number(input.totalPayable), dueDate: input.dueDate, status: 'Pending', paymentHistory: [], createdAt: now, updatedAt: now };
    db.dues.unshift(due);
    db.addAudit({ staffId: actor.id, staffName: actor.fullName, staffRole: actor.role, action: 'Created', module: 'Dues & Payments', recordReference: due.dueId, customerId: customer.id, description: `Added due record of ₹${due.totalPayable} for ${customer.fullName}` });
    return structuredClone(due);
  },

  async recordDuePayment(input: RecordDuePaymentInput): Promise<CustomerDue> {
    if (!API_CONFIG.useMockApi) {
      return apiRequest<CustomerDue>(`/dues/${encodeURIComponent(input.dueId)}/payments`, {
        method: 'POST',
        body: JSON.stringify({ amount: input.amount, paymentDate: input.paymentDate, method: input.method, reference: input.reference, notes: input.notes }),
      });
    }
    await simulateLatency(180);
    const due = db.dues.find((d) => d.id === input.dueId);
    if (!due) throw new ApiError('Due record not found.', 404);
    if (input.amount <= 0 || input.amount > due.outstandingBalance) throw new ApiError('Invalid payment amount.', 400);
    const actor = defaultActor();
    due.paymentHistory.push({ id: `dp-${Date.now()}`, paymentDate: input.paymentDate, amount: Number(input.amount), method: input.method, reference: input.reference.trim(), recordedByStaffName: actor.fullName, notes: input.notes?.trim() || undefined });
    due.paidAmount = Math.round((due.paidAmount + Number(input.amount)) * 100) / 100;
    due.outstandingBalance = Math.max(0, Math.round((due.totalPayable - due.paidAmount) * 100) / 100);
    due.status = due.outstandingBalance === 0 ? 'Paid' : 'Partially Paid';
    due.updatedAt = new Date().toISOString();
    db.addAudit({ staffId: actor.id, staffName: actor.fullName, staffRole: actor.role, action: 'Payment Recorded', module: 'Dues & Payments', recordReference: due.dueId, customerId: due.customerId, description: `Recorded payment of ₹${input.amount} against ${due.dueId}` });
    return structuredClone(due);
  },

  // ---------------- DOCUMENTS ----------------
  async getCustomerDocuments(customerId: string): Promise<CustomerDocument[]> {
    if (!API_CONFIG.useMockApi) return apiRequest(`/customers/${encodeURIComponent(customerId)}/documents`);
    await simulateLatency(90);
    return structuredClone(db.documents.filter((d) => d.customerId === customerId));
  },

  async uploadCustomerDocument(
    customerId: string,
    payload: { title: string; category: CustomerDocument['category']; referenceNumber: string; file: File }
  ): Promise<CustomerDocument> {
    if (!API_CONFIG.useMockApi) {
      const form = new FormData();
      form.append('title', payload.title);
      form.append('category', payload.category);
      form.append('referenceNumber', payload.referenceNumber);
      form.append('file', payload.file);
      return apiRequest<CustomerDocument>(`/customers/${encodeURIComponent(customerId)}/documents`, {
        method: 'POST',
        body: form,
      });
    }
    await simulateLatency(200);
    const actor = defaultActor();
    const doc: CustomerDocument = {
      id: `doc-${Date.now()}`,
      customerId,
      title: payload.title.trim(),
      category: payload.category,
      fileName: payload.file.name,
      fileSize: `${Math.max(1, Math.round(payload.file.size / 1024))} KB`,
      referenceNumber: payload.referenceNumber.trim() || `DOC-${Date.now()}`,
      uploadedByStaffName: actor.fullName,
      uploadedAt: new Date().toISOString(),
    };
    db.documents.unshift(doc);
    db.addAudit({ staffId: actor.id, staffName: actor.fullName, staffRole: actor.role, action: 'Created', module: 'Customers', recordReference: doc.referenceNumber, customerId, description: `Uploaded document '${doc.title}'` });
    return structuredClone(doc);
  },

  async downloadCustomerDocument(docId: string, fileName: string): Promise<void> {
    if (!API_CONFIG.useMockApi) {
      await apiDownload(`/documents/${encodeURIComponent(docId)}/download`, fileName);
      return;
    }
    throw new ApiError('Authorized file download requires the ASP.NET Core backend (VITE_USE_MOCK_API=false).', 501);
  },

  async archiveCustomerDocument(docId: string): Promise<void> {
    if (!API_CONFIG.useMockApi) {
      await apiRequest(`/documents/${encodeURIComponent(docId)}/archive`, { method: 'PATCH' });
      return;
    }
    await simulateLatency(120);
    db.documents = db.documents.filter((d) => d.id !== docId);
  },

  // ---------------- REPORTS ----------------
  async exportReportCsv(type: string, dateFrom?: string, dateTo?: string): Promise<void> {
    if (!API_CONFIG.useMockApi) {
      await apiDownload(`/reports/export/csv${qs({ type, dateFrom, dateTo })}`, `fintrack_${type}.csv`);
      return;
    }
    throw new ApiError('CSV export requires the ASP.NET Core backend (VITE_USE_MOCK_API=false).', 501);
  },

  async exportReportPdf(type: string, dateFrom?: string, dateTo?: string): Promise<void> {
    if (!API_CONFIG.useMockApi) {
      await apiDownload(`/reports/export/pdf${qs({ type, dateFrom, dateTo })}`, `fintrack_${type}.pdf`);
      return;
    }
    throw new ApiError('PDF export requires the ASP.NET Core backend (VITE_USE_MOCK_API=false).', 501);
  },

  // ---------------- STAFF ----------------
  async getStaff(): Promise<StaffMember[]> {
    if (!API_CONFIG.useMockApi) return apiRequest('/staff');
    await simulateLatency(100);
    return structuredClone(db.staff);
  },

  async createStaff(input: { fullName: string; email: string; username: string; mobileNumber: string; role: StaffRole; department: string; password?: string }): Promise<StaffMember> {
    if (!API_CONFIG.useMockApi) return apiRequest<StaffMember>('/staff', { method: 'POST', body: JSON.stringify(input) });
    await simulateLatency(200);
    const exists = db.staff.find((s) => s.email.toLowerCase() === input.email.trim().toLowerCase() || s.username.toLowerCase() === input.username.trim().toLowerCase());
    if (exists) throw new ApiError('Staff email or username already exists.', 409);
    const actor = defaultActor();
    const member: StaffMember = { id: `stf-${Date.now()}`, staffCode: db.nextStaffCode(), fullName: input.fullName.trim(), email: input.email.trim().toLowerCase(), username: input.username.trim().toLowerCase(), mobileNumber: input.mobileNumber.trim(), role: input.role, department: input.department.trim(), status: 'Active', lastLoginAt: '', createdAt: new Date().toISOString() };
    db.staff.push(member);
    db.addAudit({ staffId: actor.id, staffName: actor.fullName, staffRole: actor.role, action: 'Created', module: 'Staff', recordReference: member.staffCode, description: `Added staff member ${member.fullName} with role ${member.role}` });
    return structuredClone(member);
  },

  async updateStaffStatus(id: string, status: StaffStatus): Promise<StaffMember> {
    if (!API_CONFIG.useMockApi) return apiRequest<StaffMember>(`/staff/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
    await simulateLatency(150);
    const s = db.staff.find((m) => m.id === id);
    if (!s) throw new ApiError('Staff member not found.', 404);
    s.status = status;
    return structuredClone(s);
  },

  async updateStaffRole(id: string, role: StaffRole): Promise<StaffMember> {
    if (!API_CONFIG.useMockApi) return apiRequest<StaffMember>(`/staff/${encodeURIComponent(id)}/role`, { method: 'PATCH', body: JSON.stringify({ role }) });
    await simulateLatency(150);
    const s = db.staff.find((m) => m.id === id);
    if (!s) throw new ApiError('Staff member not found.', 404);
    s.role = role;
    return structuredClone(s);
  },

  async approveStaff(id: string, payload: { role: Exclude<StaffRole, 'Super Admin'>; department?: string }): Promise<StaffMember> {
    if (!API_CONFIG.useMockApi) {
      return apiRequest<StaffMember>(`/staff/${encodeURIComponent(id)}/approve`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }
    await simulateLatency(150);
    const s = db.staff.find((m) => m.id === id);
    if (!s) throw new ApiError('Staff member not found.', 404);
    s.role = payload.role;
    s.status = 'Active';
    s.approvalStatus = 'ACTIVE';
    return structuredClone(s);
  },

  async rejectStaff(id: string, reason?: string): Promise<StaffMember> {
    if (!API_CONFIG.useMockApi) {
      return apiRequest<StaffMember>(`/staff/${encodeURIComponent(id)}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: reason?.trim() || undefined }),
      });
    }
    await simulateLatency(150);
    const s = db.staff.find((m) => m.id === id);
    if (!s) throw new ApiError('Staff member not found.', 404);
    s.status = 'Rejected';
    s.approvalStatus = 'REJECTED';
    s.rejectionReason = reason;
    return structuredClone(s);
  },

  // ---------------- PASSWORD RESETS ----------------
  async getPasswordResetRequests(): Promise<PasswordResetRequest[]> {
    if (!API_CONFIG.useMockApi) return apiRequest('/password-resets');
    await simulateLatency(100);
    return [];
  },

  async initiatePasswordReset(staffId: string): Promise<PasswordResetRequest> {
    if (!API_CONFIG.useMockApi) {
      return apiRequest<PasswordResetRequest>('/password-resets/initiate', {
        method: 'POST',
        body: JSON.stringify({ staffId }),
      });
    }
    throw new ApiError('Password reset requires live backend API.', 400);
  },

  async approvePasswordReset(
    id: string
  ): Promise<{ request: PasswordResetRequest; emailDelivered: boolean; emailMessage: string }> {
    if (!API_CONFIG.useMockApi) {
      return apiRequest(`/password-resets/${encodeURIComponent(id)}/approve`, {
        method: 'POST',
      });
    }
    throw new ApiError('Password reset requires live backend API.', 400);
  },

  async rejectPasswordReset(id: string, reason?: string): Promise<{ request: PasswordResetRequest }> {
    if (!API_CONFIG.useMockApi) {
      return apiRequest(`/password-resets/${encodeURIComponent(id)}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: reason?.trim() || undefined }),
      });
    }
    throw new ApiError('Password reset requires live backend API.', 400);
  },

  // ---------------- AUDIT LOGS ----------------
  async getAuditLogs(filters?: { customerId?: string; module?: string; action?: string; search?: string }): Promise<AuditLog[]> {
    if (!API_CONFIG.useMockApi) return apiRequest(`/audit-logs${qs({ ...filters })}`);
    await simulateLatency(100);
    let list = structuredClone(db.auditLogs);
    if (filters?.customerId) list = list.filter((a) => a.customerId === filters.customerId);
    if (filters?.module && filters.module !== 'All') list = list.filter((a) => a.module === filters.module);
    if (filters?.action && filters.action !== 'All') list = list.filter((a) => a.action === filters.action);
    if (filters?.search?.trim()) {
      const q = filters.search.trim().toLowerCase();
      list = list.filter((a) => a.staffName.toLowerCase().includes(q) || a.recordReference.toLowerCase().includes(q) || a.description.toLowerCase().includes(q) || a.module.toLowerCase().includes(q));
    }
    return list;
  },

  logLookupEvent(customer: Customer) {
    if (!API_CONFIG.useMockApi) {
      apiRequest(`/cards/lookup?q=${encodeURIComponent(customer.customerId)}`).catch(() => {});
      return;
    }
    const actor = defaultActor();
    db.addAudit({ staffId: actor.id, staffName: actor.fullName, staffRole: actor.role, action: 'Viewed', module: 'Card Charge Lookup', recordReference: customer.customerId, customerId: customer.id, description: `Looked up applicable card charge percentages for ${customer.fullName} (${customer.customerId})` });
  },
};
