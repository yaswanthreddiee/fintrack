import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Phone,
  MapPin,
  Calendar,
  UserCheck,
  CreditCard,
  Landmark,
  ReceiptText,
  ShieldCheck,
  WalletCards,
  ScrollText,
  FileText,
  LayoutGrid,
  Plus,
  History,
  SearchCheck,
  ArrowLeft,
  Upload,
  Download,
  Archive,
} from 'lucide-react';
import { fintrackService } from '../services/fintrackService';
import type { BankAccountType, CardNetwork, CardType, CustomerCard, CustomerDocument } from '../types';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge } from '../components/StatusBadge';
import { ChargePercentageDisplay } from '../components/ChargePercentageDisplay';
import { EmptyState, LoadingState } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { FormField } from '../components/FormControls';
import { useToast } from '../hooks/useToast';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatPercentClean,
  getInitials,
  todayIsoDate,
} from '../utils/formatters';

type TabKey =
  | 'overview'
  | 'cards'
  | 'banks'
  | 'transactions'
  | 'kyc'
  | 'dues'
  | 'activity'
  | 'documents';

const TABS: { key: TabKey; label: string; icon: typeof LayoutGrid }[] = [
  { key: 'overview', label: 'Overview', icon: LayoutGrid },
  { key: 'cards', label: 'Cards', icon: CreditCard },
  { key: 'banks', label: 'Bank Accounts', icon: Landmark },
  { key: 'transactions', label: 'Transactions', icon: ReceiptText },
  { key: 'kyc', label: 'KYC', icon: ShieldCheck },
  { key: 'dues', label: 'Dues & Payments', icon: WalletCards },
  { key: 'activity', label: 'Activity History', icon: ScrollText },
  { key: 'documents', label: 'Documents', icon: FileText },
];

export function CustomerProfilePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { showToast } = useToast();

  const [tab, setTab] = useState<TabKey>('overview');
  const [addCardOpen, setAddCardOpen] = useState(false);
  const [addBankOpen, setAddBankOpen] = useState(false);
  const [uploadDocOpen, setUploadDocOpen] = useState(false);
  const [rateModalCard, setRateModalCard] = useState<CustomerCard | null>(null);

  // Upload document state
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<CustomerDocument['category']>('KYC');
  const [docRef, setDocRef] = useState('');
  const [docFile, setDocFile] = useState<File | null>(null);

  // Add card state
  const [cType, setCType] = useState<CardType>('Debit');
  const [cNetwork, setCNetwork] = useState<CardNetwork>('Visa');
  const [cBank, setCBank] = useState('HDFC Bank');
  const [cLabel, setCLabel] = useState('');
  const [cLast4, setCLast4] = useState('');
  const [cRate, setCRate] = useState('1.5');
  const [cEffDate, setCEffDate] = useState(todayIsoDate());

  // Update rate state
  const [newRate, setNewRate] = useState('');
  const [rateEffDate, setRateEffDate] = useState(todayIsoDate());
  const [rateReason, setRateReason] = useState('');

  // Add bank state
  const [bName, setBName] = useState('HDFC Bank');
  const [bHolder, setBHolder] = useState('');
  const [bLast4, setBLast4] = useState('');
  const [bType, setBType] = useState<BankAccountType>('Savings');
  const [bIfsc, setBIfsc] = useState('');
  const [bBranch, setBBranch] = useState('');

  const customerQ = useQuery({
    queryKey: ['customer', id],
    queryFn: () => fintrackService.getCustomerById(id!),
    enabled: Boolean(id),
  });

  const customer = customerQ.data;

  const cardsQ = useQuery({
    queryKey: ['cards', customer?.id],
    queryFn: () => fintrackService.getCards({ customerId: customer!.id }),
    enabled: Boolean(customer?.id),
  });
  const banksQ = useQuery({
    queryKey: ['banks', customer?.id],
    queryFn: () => fintrackService.getBankAccounts({ customerId: customer!.id }),
    enabled: Boolean(customer?.id),
  });
  const txnsQ = useQuery({
    queryKey: ['txns', customer?.id],
    queryFn: () => fintrackService.getTransactions({ customerId: customer!.id }),
    enabled: Boolean(customer?.id),
  });
  const kycQ = useQuery({
    queryKey: ['kyc', customer?.id],
    queryFn: () => fintrackService.getKycRecords({ customerId: customer!.id }),
    enabled: Boolean(customer?.id),
  });
  const duesQ = useQuery({
    queryKey: ['dues', customer?.id],
    queryFn: () => fintrackService.getDues({ customerId: customer!.id }),
    enabled: Boolean(customer?.id),
  });
  const auditsQ = useQuery({
    queryKey: ['audits', customer?.id],
    queryFn: () => fintrackService.getAuditLogs({ customerId: customer!.id }),
    enabled: Boolean(customer?.id),
  });
  const docsQ = useQuery({
    queryKey: ['docs', customer?.id],
    queryFn: () => fintrackService.getCustomerDocuments(customer!.id),
    enabled: Boolean(customer?.id),
  });

  if (customerQ.isLoading) return <LoadingState label="Loading customer profile..." />;

  if (!customer) {
    return (
      <div className="ft-card">
        <EmptyState
          title="Customer not found"
          description="The requested customer record does not exist in this session."
          action={
            <button type="button" onClick={() => navigate('/customers')} className="ft-btn-primary">
              Back to Customers
            </button>
          }
        />
      </div>
    );
  }

  const cards = cardsQ.data ?? [];
  const banks = banksQ.data ?? [];
  const txns = txnsQ.data ?? [];
  const kycRecords = kycQ.data ?? [];
  const dues = duesQ.data ?? [];
  const audits = auditsQ.data ?? [];
  const docs = docsQ.data ?? [];
  const totalOutstanding = dues.reduce((sum, d) => sum + d.outstandingBalance, 0);

  const handleAddCard = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await fintrackService.createCard({
        customerId: customer.id,
        cardType: cType,
        cardNetwork: cNetwork,
        bankName: cBank,
        cardLabel: cLabel || `${cBank} ${cType}`,
        lastFourDigits: cLast4,
        chargePercentage: parseFloat(cRate),
        effectiveDate: cEffDate,
        status: 'Active',
      });
      await qc.invalidateQueries({ queryKey: ['cards', customer.id] });
      await qc.invalidateQueries({ queryKey: ['audits', customer.id] });
      showToast('Card added with initial charge percentage.');
      setAddCardOpen(false);
      setCLast4('');
      setCLabel('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add card.', 'error');
    }
  };

  const handleUpdateRate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rateModalCard) return;
    try {
      await fintrackService.updateCardCharge({
        cardId: rateModalCard.id,
        newPercentage: parseFloat(newRate),
        effectiveDate: rateEffDate,
        reason: rateReason || 'Authorized rate revision',
      });
      await qc.invalidateQueries({ queryKey: ['cards', customer.id] });
      await qc.invalidateQueries({ queryKey: ['audits', customer.id] });
      showToast(`Charge percentage updated to ${newRate}% (previous rate preserved in history).`);
      setRateModalCard(null);
      setRateReason('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update charge rate.', 'error');
    }
  };

  const handleToggleCard = async (card: CustomerCard) => {
    const next = card.status === 'Active' ? 'Inactive' : 'Active';
    await fintrackService.toggleCardStatus(card.id, next);
    await qc.invalidateQueries({ queryKey: ['cards', customer.id] });
    showToast(`Card •••• ${card.lastFourDigits} marked ${next}.`);
  };

  const handleAddBank = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await fintrackService.createBankAccount({
        customerId: customer.id,
        bankName: bName,
        accountHolderName: bHolder || customer.fullName,
        lastFourDigits: bLast4,
        accountType: bType,
        ifscCode: bIfsc,
        branch: bBranch,
        status: 'Active',
        isPrimary: banks.length === 0,
      });
      await qc.invalidateQueries({ queryKey: ['banks', customer.id] });
      await qc.invalidateQueries({ queryKey: ['audits', customer.id] });
      showToast('Bank account reference added.');
      setAddBankOpen(false);
      setBLast4('');
      setBIfsc('');
      setBBranch('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add bank account.', 'error');
    }
  };

  return (
    <div>
      <PageHeader
        title={customer.fullName}
        breadcrumbs={[
          { label: 'Dashboard', to: '/' },
          { label: 'Customers', to: '/customers' },
          { label: customer.customerId },
        ]}
        actions={
          <>
            <button type="button" onClick={() => navigate('/customers')} className="ft-btn-secondary">
              <ArrowLeft className="h-4 w-4" />
              Directory
            </button>
            <button
              type="button"
              onClick={() => navigate(`/card-charge-lookup?q=${customer.customerId}`)}
              className="ft-btn-primary"
            >
              <SearchCheck className="h-4 w-4" />
              Card Charge Lookup
            </button>
          </>
        }
      />

      {/* Centralized Profile Header */}
      <div className="ft-card p-5 mb-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start gap-4 min-w-0">
            <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-navy-900 text-white text-lg font-bold shrink-0">
              {getInitials(customer.fullName)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="font-mono text-xs font-bold text-brand-700 bg-brand-50 border border-brand-200 px-2 py-0.5 rounded">
                  {customer.customerId}
                </span>
                <StatusBadge status={customer.status} />
                <span className="text-xs text-slate-500">
                  Aadhaar: <strong className="text-slate-700">{customer.aadhaarStatus}</strong>
                </span>
                <span className="text-xs text-slate-500">
                  PAN: <strong className="text-slate-700">{customer.panStatus}</strong>
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  {customer.mobileNumber}
                  {customer.alternateMobileNumber ? ` / ${customer.alternateMobileNumber}` : ''}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  {customer.address}, {customer.city}, {customer.state} {customer.pincode}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  Registered {formatDate(customer.createdAt)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5 text-slate-400" />
                  Assigned: {customer.assignedStaffName}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200 pt-4 lg:pt-0 lg:pl-5 text-center">
            <div>
              <div className="text-lg font-bold text-slate-900 tabular-nums">{cards.length}</div>
              <div className="text-[11px] text-slate-500">Cards</div>
            </div>
            <div>
              <div className="text-lg font-bold text-slate-900 tabular-nums">{banks.length}</div>
              <div className="text-[11px] text-slate-500">Bank Accts</div>
            </div>
            <div>
              <div className="text-lg font-bold text-slate-900 tabular-nums">
                {formatCurrency(totalOutstanding)}
              </div>
              <div className="text-[11px] text-slate-500">Open Dues</div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-4 border-b border-slate-200 overflow-x-auto">
        <div className="flex items-center gap-1 min-w-max">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                  active
                    ? 'border-brand-600 text-brand-700'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="ft-card p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900">Registered Cards & Rates</h3>
              <button
                type="button"
                onClick={() => setTab('cards')}
                className="text-xs font-medium text-brand-600 hover:underline"
              >
                Manage cards
              </button>
            </div>
            {cards.length === 0 ? (
              <p className="text-xs text-slate-500">No cards added yet.</p>
            ) : (
              <div className="space-y-2.5">
                {cards.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 px-3.5 py-2.5"
                  >
                    <div>
                      <div className="text-sm font-medium text-slate-900">
                        {c.cardType} •••• {c.lastFourDigits}{' '}
                        <span className="text-xs font-normal text-slate-500">({c.bankName})</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Effective {formatDate(c.effectiveDate)} • {c.status}
                      </div>
                    </div>
                    <ChargePercentageDisplay percentage={c.chargePercentage} size="md" />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="ft-card p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900">Profile Summary & Notes</h3>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded bg-slate-50 p-2.5">
                <dt className="text-slate-500">Aadhaar Reference</dt>
                <dd className="font-mono font-medium text-slate-900 mt-0.5">{customer.aadhaarRef}</dd>
              </div>
              <div className="rounded bg-slate-50 p-2.5">
                <dt className="text-slate-500">PAN Reference</dt>
                <dd className="font-mono font-medium text-slate-900 mt-0.5">{customer.panRef}</dd>
              </div>
              <div className="rounded bg-slate-50 p-2.5">
                <dt className="text-slate-500">Total Recorded Txns</dt>
                <dd className="font-semibold text-slate-900 mt-0.5">{txns.length}</dd>
              </div>
              <div className="rounded bg-slate-50 p-2.5">
                <dt className="text-slate-500">Outstanding Dues</dt>
                <dd className="font-semibold text-slate-900 mt-0.5">{formatCurrency(totalOutstanding)}</dd>
              </div>
            </dl>
            <div className="mt-4 rounded-md border border-slate-200 bg-slate-50/50 p-3 text-xs text-slate-600">
              <strong className="text-slate-800 block mb-1">Staff Notes</strong>
              {customer.notes || 'No operational notes recorded for this customer.'}
            </div>
          </div>
        </div>
      )}

      {tab === 'cards' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">
              Percentage-based charges only. Historical rates are preserved automatically. CVV, PIN,
              and OTP are never collected or displayed.
            </p>
            <button type="button" onClick={() => setAddCardOpen(true)} className="ft-btn-primary text-xs">
              <Plus className="h-3.5 w-3.5" /> Add Card
            </button>
          </div>
          {cards.length === 0 ? (
            <div className="ft-card">
              <EmptyState title="No cards registered" description="Add the customer's first card to configure its charge percentage." />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {cards.map((c) => (
                <div key={c.id} className="ft-card p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-500">{c.cardId}</span>
                        <StatusBadge status={c.status} />
                      </div>
                      <h4 className="mt-1.5 text-sm font-bold text-slate-900">{c.cardLabel}</h4>
                      <p className="font-mono text-sm text-slate-700 mt-0.5">{c.maskedCardNumber}</p>
                      <p className="text-xs text-slate-500 mt-1">
                        {c.cardType} • {c.cardNetwork} • {c.bankName}
                      </p>
                    </div>
                    <ChargePercentageDisplay percentage={c.chargePercentage} size="lg" label="Charge Rate" className="items-end" />
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500">Effective: {formatDate(c.effectiveDate)}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setRateModalCard(c);
                          setNewRate(String(c.chargePercentage));
                          setRateEffDate(todayIsoDate());
                        }}
                        className="ft-btn-secondary py-1 px-2.5 text-xs"
                      >
                        Update %
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleCard(c)}
                        className="ft-btn-ghost py-1 px-2 text-xs"
                      >
                        {c.status === 'Active' ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  </div>
                  {c.chargeHistory.length > 0 && (
                    <div className="mt-3 rounded bg-slate-50 p-2.5 text-[11px] text-slate-600">
                      <div className="flex items-center gap-1 font-semibold text-slate-700 mb-1">
                        <History className="h-3 w-3" /> Rate History ({c.chargeHistory.length})
                      </div>
                      {[...c.chargeHistory].reverse().slice(0, 3).map((h) => (
                        <div key={h.id} className="flex justify-between gap-2 py-0.5">
                          <span>
                            {h.previousPercentage !== null
                              ? `${formatPercentClean(h.previousPercentage)} → ${formatPercentClean(h.newPercentage)}`
                              : `${formatPercentClean(h.newPercentage)} (Initial)`}
                          </span>
                          <span className="text-slate-400">{formatDate(h.effectiveDate)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'banks' && (
        <div className="ft-card overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Linked Bank Accounts</h3>
            <button
              type="button"
              onClick={() => {
                setBHolder(customer.fullName);
                setAddBankOpen(true);
              }}
              className="ft-btn-primary text-xs py-1.5"
            >
              <Plus className="h-3.5 w-3.5" /> Add Bank Account
            </button>
          </div>
          {banks.length === 0 ? (
            <EmptyState title="No bank accounts" description="Add a masked bank account reference for this customer." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr>
                    <th className="ft-th">Bank</th>
                    <th className="ft-th">Account Holder</th>
                    <th className="ft-th">Masked Account</th>
                    <th className="ft-th">Type</th>
                    <th className="ft-th">IFSC</th>
                    <th className="ft-th">Branch</th>
                    <th className="ft-th">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {banks.map((b) => (
                    <tr key={b.id}>
                      <td className="ft-td font-medium text-slate-900">{b.bankName}</td>
                      <td className="ft-td">{b.accountHolderName}</td>
                      <td className="ft-td font-mono text-xs">{b.maskedAccountNumber}</td>
                      <td className="ft-td">{b.accountType}</td>
                      <td className="ft-td font-mono text-xs">{b.ifscCode}</td>
                      <td className="ft-td">{b.branch}</td>
                      <td className="ft-td"><StatusBadge status={b.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'transactions' && (
        <div className="ft-card overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">External Transaction History</h3>
            <button
              type="button"
              onClick={() => navigate(`/transactions?new=1&customerId=${customer.id}`)}
              className="ft-btn-primary text-xs py-1.5"
            >
              <Plus className="h-3.5 w-3.5" /> Record Transaction
            </button>
          </div>
          {txns.length === 0 ? (
            <EmptyState title="No transaction records" description="Record an externally performed transaction for this customer." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr>
                    <th className="ft-th">Txn ID</th>
                    <th className="ft-th">Date / Time</th>
                    <th className="ft-th">Card</th>
                    <th className="ft-th text-right">Amount</th>
                    <th className="ft-th text-right">Applied %</th>
                    <th className="ft-th text-right">Calc. Charge</th>
                    <th className="ft-th text-right">Actual Transferred</th>
                    <th className="ft-th">Ext. Ref</th>
                    <th className="ft-th">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {txns.map((t) => (
                    <tr key={t.id}>
                      <td className="ft-td font-mono text-xs font-semibold text-slate-900">{t.transactionId}</td>
                      <td className="ft-td text-xs">{formatDate(t.transactionDate)} {t.transactionTime}</td>
                      <td className="ft-td text-xs">{t.cardType} •••• {t.maskedCardNumber.slice(-4)}</td>
                      <td className="ft-td text-right tabular-nums">{formatCurrency(t.originalAmount)}</td>
                      <td className="ft-td text-right tabular-nums font-semibold text-brand-700">{formatPercentClean(t.appliedPercentage)}</td>
                      <td className="ft-td text-right tabular-nums text-slate-600">{formatCurrency(t.calculatedCharges)}</td>
                      <td className="ft-td text-right tabular-nums font-medium text-slate-900">{formatCurrency(t.actualTransferredAmount)}</td>
                      <td className="ft-td font-mono text-xs text-slate-600">{t.externalReference}</td>
                      <td className="ft-td"><StatusBadge status={t.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'kyc' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {kycRecords.map((k) => (
            <div key={k.id} className="ft-card p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">{k.documentType} Record</span>
                  <div className="mt-1 font-mono text-base font-bold text-slate-900">{k.maskedReference}</div>
                </div>
                <StatusBadge status={k.status} />
              </div>
              <dl className="mt-4 space-y-2 text-xs text-slate-600">
                <div className="flex justify-between"><dt className="text-slate-500">Verification Method</dt><dd className="font-medium text-slate-800">{k.verificationMethod}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Reference</dt><dd className="font-mono">{k.verificationReference || '—'}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Verified By</dt><dd>{k.verifiedByStaffName || '—'}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Verification Date</dt><dd>{formatDate(k.verificationDate)}</dd></div>
              </dl>
              {k.remarks && <p className="mt-3 text-xs text-slate-500 bg-slate-50 p-2.5 rounded">{k.remarks}</p>}
            </div>
          ))}
        </div>
      )}

      {tab === 'dues' && (
        <div className="ft-card overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Dues & Payment Records</h3>
            <button type="button" onClick={() => navigate('/dues')} className="text-xs font-medium text-brand-600 hover:underline">
              Open Dues Module
            </button>
          </div>
          {dues.length === 0 ? (
            <EmptyState title="No dues recorded" description="This customer has no due records." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr>
                    <th className="ft-th">Due ID</th>
                    <th className="ft-th">Description</th>
                    <th className="ft-th text-right">Total Payable</th>
                    <th className="ft-th text-right">Paid</th>
                    <th className="ft-th text-right">Balance</th>
                    <th className="ft-th">Due Date</th>
                    <th className="ft-th">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {dues.map((d) => (
                    <tr key={d.id}>
                      <td className="ft-td font-mono text-xs font-semibold">{d.dueId}</td>
                      <td className="ft-td">{d.chargeDescription}</td>
                      <td className="ft-td text-right tabular-nums">{formatCurrency(d.totalPayable)}</td>
                      <td className="ft-td text-right tabular-nums text-emerald-700">{formatCurrency(d.paidAmount)}</td>
                      <td className="ft-td text-right tabular-nums font-semibold text-slate-900">{formatCurrency(d.outstandingBalance)}</td>
                      <td className="ft-td text-xs">{formatDate(d.dueDate)}</td>
                      <td className="ft-td"><StatusBadge status={d.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'activity' && (
        <div className="ft-card divide-y divide-slate-100">
          {audits.length === 0 ? (
            <EmptyState title="No activity logs" description="Actions related to this customer will appear here." />
          ) : (
            audits.map((a) => (
              <div key={a.id} className="p-4 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-slate-900">{a.staffName}</span>{' '}
                  <span className="text-slate-500">({a.module} • {a.action})</span>
                  <p className="text-slate-600 mt-0.5">{a.description}</p>
                </div>
                <span className="text-[11px] text-slate-400 shrink-0">{formatDateTime(a.timestamp)}</span>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'documents' && (
        <div className="ft-card overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Customer Documents (Authorized Access Only)</h3>
            <button type="button" onClick={() => setUploadDocOpen(true)} className="ft-btn-primary text-xs py-1.5">
              <Upload className="h-3.5 w-3.5" /> Upload Document
            </button>
          </div>
          {docs.length === 0 ? (
            <EmptyState icon={FileText} title="No documents uploaded" description="Upload PDF or image documents (max 10 MB) for this customer." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr>
                    <th className="ft-th">Document Title</th>
                    <th className="ft-th">Category</th>
                    <th className="ft-th">Reference</th>
                    <th className="ft-th">File</th>
                    <th className="ft-th">Uploaded By</th>
                    <th className="ft-th">Date</th>
                    <th className="ft-th text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {docs.map((d) => (
                    <tr key={d.id}>
                      <td className="ft-td font-medium text-slate-900">{d.title}</td>
                      <td className="ft-td"><StatusBadge status={d.category} variant="info" showDot={false} /></td>
                      <td className="ft-td font-mono text-xs">{d.referenceNumber}</td>
                      <td className="ft-td text-xs text-slate-500">{d.fileName} ({d.fileSize})</td>
                      <td className="ft-td text-xs">{d.uploadedByStaffName}</td>
                      <td className="ft-td text-xs">{formatDate(d.uploadedAt)}</td>
                      <td className="ft-td text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await fintrackService.downloadCustomerDocument(d.id, d.fileName);
                              } catch (err) {
                                showToast(err instanceof Error ? err.message : 'Download unavailable.', 'info');
                              }
                            }}
                            className="ft-btn-ghost p-1.5 text-brand-600 hover:bg-brand-50"
                            title="Authorized Download"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await fintrackService.archiveCustomerDocument(d.id);
                              await qc.invalidateQueries({ queryKey: ['docs', customer.id] });
                              showToast(`Archived "${d.title}".`);
                            }}
                            className="ft-btn-ghost p-1.5 text-slate-500 hover:text-red-600"
                            title="Archive Document"
                          >
                            <Archive className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Upload Document Modal */}
      <Modal
        open={uploadDocOpen}
        onClose={() => setUploadDocOpen(false)}
        title="Upload Customer Document"
        description="Allowed: PDF, JPG, PNG, WEBP up to 10 MB. Stored privately outside public assets."
        size="sm"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!docFile) {
              showToast('Please select a file to upload.', 'error');
              return;
            }
            try {
              await fintrackService.uploadCustomerDocument(customer.id, {
                title: docTitle,
                category: docCategory,
                referenceNumber: docRef,
                file: docFile,
              });
              await qc.invalidateQueries({ queryKey: ['docs', customer.id] });
              await qc.invalidateQueries({ queryKey: ['audits', customer.id] });
              showToast('Document uploaded.');
              setUploadDocOpen(false);
              setDocTitle('');
              setDocRef('');
              setDocFile(null);
            } catch (err) {
              showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
            }
          }}
          className="space-y-3.5"
        >
          <FormField label="Document Title" required>
            <input value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder="e.g., Signed Rate Agreement" className="ft-input" required />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Category" required>
              <select value={docCategory} onChange={(e) => setDocCategory(e.target.value as CustomerDocument['category'])} className="ft-select">
                <option value="KYC">KYC</option>
                <option value="Agreement">Agreement</option>
                <option value="Bank Proof">Bank Proof</option>
                <option value="Card Authorization">Card Authorization</option>
                <option value="Other">Other</option>
              </select>
            </FormField>
            <FormField label="Reference No.">
              <input value={docRef} onChange={(e) => setDocRef(e.target.value)} placeholder="DOC-2026-01" className="ft-input font-mono" />
            </FormField>
          </div>
          <FormField label="Select File" required>
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp"
              onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
              className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-md file:border file:border-slate-300 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-slate-700 hover:file:bg-slate-50"
              required
            />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setUploadDocOpen(false)} className="ft-btn-secondary">Cancel</button>
            <button type="submit" className="ft-btn-primary">Upload</button>
          </div>
        </form>
      </Modal>

      {/* Add Card Modal */}
      <Modal
        open={addCardOpen}
        onClose={() => setAddCardOpen(false)}
        title="Add Customer Card"
        description="Store masked last 4 digits and applicable charge percentage only. Never enter CVV, PIN, or OTP."
      >
        <form onSubmit={handleAddCard} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Card Type" required>
              <select value={cType} onChange={(e) => setCType(e.target.value as CardType)} className="ft-select">
                <option value="Debit">Debit</option>
                <option value="Credit">Credit</option>
              </select>
            </FormField>
            <FormField label="Card Network" required>
              <select value={cNetwork} onChange={(e) => setCNetwork(e.target.value as CardNetwork)} className="ft-select">
                <option value="Visa">Visa</option>
                <option value="Mastercard">Mastercard</option>
                <option value="RuPay">RuPay</option>
                <option value="Amex">Amex</option>
              </select>
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Issuing Bank" required>
              <input value={cBank} onChange={(e) => setCBank(e.target.value)} className="ft-input" required />
            </FormField>
            <FormField label="Last 4 Digits" required>
              <input value={cLast4} onChange={(e) => setCLast4(e.target.value.replace(/\D/g, '').slice(0, 4))} maxLength={4} placeholder="4582" className="ft-input font-mono" required />
            </FormField>
          </div>
          <FormField label="Card Label">
            <input value={cLabel} onChange={(e) => setCLabel(e.target.value)} placeholder="e.g., HDFC Platinum Debit" className="ft-input" />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Charge Percentage (%)" required>
              <input type="number" step="0.01" min="0" max="20" value={cRate} onChange={(e) => setCRate(e.target.value)} className="ft-input tabular-nums" required />
            </FormField>
            <FormField label="Effective Date" required>
              <input type="date" value={cEffDate} onChange={(e) => setCEffDate(e.target.value)} className="ft-input" required />
            </FormField>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddCardOpen(false)} className="ft-btn-secondary">Cancel</button>
            <button type="submit" className="ft-btn-primary">Add Card</button>
          </div>
        </form>
      </Modal>

      {/* Update Charge % Modal */}
      <Modal
        open={Boolean(rateModalCard)}
        onClose={() => setRateModalCard(null)}
        title={`Update Charge Percentage — ${rateModalCard?.cardId ?? ''}`}
        description="Previous percentages are preserved in card rate history and never overwritten."
        size="sm"
      >
        <form onSubmit={handleUpdateRate} className="space-y-3.5">
          <div className="rounded-md bg-slate-50 border border-slate-200 p-3 text-xs">
            <div className="text-slate-500">Current Rate ({rateModalCard?.cardType} •••• {rateModalCard?.lastFourDigits})</div>
            <div className="text-lg font-bold text-brand-700 mt-0.5">
              {rateModalCard ? formatPercentClean(rateModalCard.chargePercentage) : ''}
            </div>
          </div>
          <FormField label="New Charge Percentage (%)" required>
            <input type="number" step="0.01" min="0" max="20" value={newRate} onChange={(e) => setNewRate(e.target.value)} className="ft-input tabular-nums" required />
          </FormField>
          <FormField label="Effective Date" required>
            <input type="date" value={rateEffDate} onChange={(e) => setRateEffDate(e.target.value)} className="ft-input" required />
          </FormField>
          <FormField label="Reason for Change" required>
            <input value={rateReason} onChange={(e) => setRateReason(e.target.value)} placeholder="e.g., Approved semi-annual revision" className="ft-input" required />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRateModalCard(null)} className="ft-btn-secondary">Cancel</button>
            <button type="submit" className="ft-btn-primary">Save New Percentage</button>
          </div>
        </form>
      </Modal>

      {/* Add Bank Modal */}
      <Modal
        open={addBankOpen}
        onClose={() => setAddBankOpen(false)}
        title="Add Bank Account Reference"
        description="Only masked last 4 digits are stored."
        size="md"
      >
        <form onSubmit={handleAddBank} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Bank Name" required>
              <input value={bName} onChange={(e) => setBName(e.target.value)} className="ft-input" required />
            </FormField>
            <FormField label="Account Type" required>
              <select value={bType} onChange={(e) => setBType(e.target.value as BankAccountType)} className="ft-select">
                <option value="Savings">Savings</option>
                <option value="Current">Current</option>
              </select>
            </FormField>
          </div>
          <FormField label="Account Holder Name" required>
            <input value={bHolder} onChange={(e) => setBHolder(e.target.value)} className="ft-input" required />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Account Last 4 Digits" required>
              <input value={bLast4} onChange={(e) => setBLast4(e.target.value.replace(/\D/g, '').slice(0, 4))} maxLength={4} placeholder="4821" className="ft-input font-mono" required />
            </FormField>
            <FormField label="IFSC Code" required>
              <input value={bIfsc} onChange={(e) => setBIfsc(e.target.value.toUpperCase())} placeholder="HDFC0001234" className="ft-input font-mono uppercase" required />
            </FormField>
          </div>
          <FormField label="Branch" required>
            <input value={bBranch} onChange={(e) => setBBranch(e.target.value)} placeholder="Indiranagar, Bengaluru" className="ft-input" required />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddBankOpen(false)} className="ft-btn-secondary">Cancel</button>
            <button type="submit" className="ft-btn-primary">Save Account</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
