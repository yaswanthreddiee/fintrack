import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { fintrackService } from '../services/fintrackService';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../hooks/useToast';
import { formatCurrency, formatDate, formatPercentClean } from '../utils/formatters';

type ReportType =
  | 'customers'
  | 'cards'
  | 'banks'
  | 'transactions'
  | 'daily'
  | 'monthly'
  | 'dues'
  | 'kyc'
  | 'staff';

const REPORT_TYPES: { key: ReportType; label: string }[] = [
  { key: 'customers', label: 'Customer Registration' },
  { key: 'cards', label: 'Cards & Charge %' },
  { key: 'banks', label: 'Bank Accounts' },
  { key: 'transactions', label: 'Transaction History' },
  { key: 'daily', label: 'Daily Transactions' },
  { key: 'monthly', label: 'Monthly Transactions' },
  { key: 'dues', label: 'Customer Dues' },
  { key: 'kyc', label: 'KYC Status' },
  { key: 'staff', label: 'Staff Activity' },
];

export function ReportsPage() {
  const { showToast } = useToast();
  const [report, setReport] = useState<ReportType>('transactions');
  const [monthFilter, setMonthFilter] = useState('2026-12');
  const [dateFilter, setDateFilter] = useState('2026-12-30');

  const customersQ = useQuery({ queryKey: ['all-customers'], queryFn: () => fintrackService.getAllCustomersList() });
  const cardsQ = useQuery({ queryKey: ['all-cards'], queryFn: () => fintrackService.getCards() });
  const banksQ = useQuery({ queryKey: ['all-banks'], queryFn: () => fintrackService.getBankAccounts() });
  const txnsQ = useQuery({ queryKey: ['all-txns'], queryFn: () => fintrackService.getTransactions() });
  const duesQ = useQuery({ queryKey: ['all-dues'], queryFn: () => fintrackService.getDues() });
  const kycQ = useQuery({ queryKey: ['all-kyc'], queryFn: () => fintrackService.getKycRecords() });
  const auditsQ = useQuery({ queryKey: ['all-audits'], queryFn: () => fintrackService.getAuditLogs() });

  const handleExport = async (format: 'CSV' | 'PDF') => {
    try {
      const dateFrom = report === 'daily' ? dateFilter : report === 'monthly' ? `${monthFilter}-01` : undefined;
      const dateTo = report === 'daily' ? dateFilter : report === 'monthly' ? `${monthFilter}-31` : undefined;
      if (format === 'CSV') {
        await fintrackService.exportReportCsv(report, dateFrom, dateTo);
      } else {
        await fintrackService.exportReportPdf(report, dateFrom, dateTo);
      }
      showToast(`Exported ${format} report for "${REPORT_TYPES.find((r) => r.key === report)?.label}".`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : `Unable to export ${format} report.`, 'info');
    }
  };

  return (
    <div>
      <PageHeader
        title="Reports"
        description="Operational reports across customers, cards, transactions, KYC, dues, and staff activity."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Reports' }]}
        actions={
          <>
            <button type="button" onClick={() => handleExport('CSV')} className="ft-btn-secondary text-xs">
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              Export CSV
            </button>
            <button type="button" onClick={() => handleExport('PDF')} className="ft-btn-secondary text-xs">
              <FileText className="h-4 w-4 text-red-600" />
              Export PDF
            </button>
          </>
        }
      />

      {/* Report selector tabs */}
      <div className="mb-4 flex flex-wrap gap-1.5">
        {REPORT_TYPES.map((r) => (
          <button
            key={r.key}
            type="button"
            onClick={() => setReport(r.key)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium border transition-colors ${
              report === r.key
                ? 'bg-brand-600 text-white border-brand-600 shadow-sm'
                : 'bg-white text-slate-600 border-slate-200 hover:border-brand-300 hover:text-slate-900'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {/* Conditional Filter Bar */}
      {(report === 'daily' || report === 'monthly') && (
        <div className="ft-card p-3.5 mb-4 flex items-center gap-3 text-xs">
          <span className="font-medium text-slate-700">Report Filter:</span>
          {report === 'daily' ? (
            <input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="ft-input w-auto text-xs" />
          ) : (
            <input type="month" value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)} className="ft-input w-auto text-xs" />
          )}
          <button type="button" onClick={() => handleExport('CSV')} className="ml-auto inline-flex items-center gap-1 text-brand-600 hover:underline">
            <Download className="h-3.5 w-3.5" /> Download filtered view
          </button>
        </div>
      )}

      {/* Report Output Table */}
      <div className="ft-card overflow-hidden">
        <div className="overflow-x-auto">
          {report === 'customers' && (
            <table className="w-full">
              <thead><tr><th className="ft-th">ID</th><th className="ft-th">Name</th><th className="ft-th">Mobile</th><th className="ft-th">City</th><th className="ft-th">Aadhaar</th><th className="ft-th">PAN</th><th className="ft-th">Registered</th></tr></thead>
              <tbody>
                {(customersQ.data ?? []).map((c) => (
                  <tr key={c.id}><td className="ft-td font-mono text-xs">{c.customerId}</td><td className="ft-td font-medium">{c.fullName}</td><td className="ft-td tabular-nums">{c.mobileNumber}</td><td className="ft-td">{c.city}</td><td className="ft-td"><StatusBadge status={c.aadhaarStatus} /></td><td className="ft-td"><StatusBadge status={c.panStatus} /></td><td className="ft-td text-xs">{formatDate(c.createdAt)}</td></tr>
                ))}
              </tbody>
            </table>
          )}

          {report === 'cards' && (
            <table className="w-full">
              <thead><tr><th className="ft-th">Card ID</th><th className="ft-th">Customer</th><th className="ft-th">Type</th><th className="ft-th">Bank</th><th className="ft-th">Masked Number</th><th className="ft-th text-right">Charge %</th><th className="ft-th">Effective</th><th className="ft-th">Status</th></tr></thead>
              <tbody>
                {(cardsQ.data ?? []).map((c) => (
                  <tr key={c.id}><td className="ft-td font-mono text-xs">{c.cardId}</td><td className="ft-td font-medium">{c.customerName}</td><td className="ft-td">{c.cardType}</td><td className="ft-td">{c.bankName}</td><td className="ft-td font-mono text-xs">{c.maskedCardNumber}</td><td className="ft-td text-right font-bold text-brand-700 tabular-nums">{formatPercentClean(c.chargePercentage)}</td><td className="ft-td text-xs">{formatDate(c.effectiveDate)}</td><td className="ft-td"><StatusBadge status={c.status} /></td></tr>
                ))}
              </tbody>
            </table>
          )}

          {report === 'banks' && (
            <table className="w-full">
              <thead><tr><th className="ft-th">ID</th><th className="ft-th">Customer</th><th className="ft-th">Bank</th><th className="ft-th">Masked Account</th><th className="ft-th">IFSC</th><th className="ft-th">Type</th><th className="ft-th">Status</th></tr></thead>
              <tbody>
                {(banksQ.data ?? []).map((b) => (
                  <tr key={b.id}><td className="ft-td font-mono text-xs">{b.accountId}</td><td className="ft-td font-medium">{b.customerName}</td><td className="ft-td">{b.bankName}</td><td className="ft-td font-mono text-xs">{b.maskedAccountNumber}</td><td className="ft-td font-mono text-xs">{b.ifscCode}</td><td className="ft-td">{b.accountType}</td><td className="ft-td"><StatusBadge status={b.status} /></td></tr>
                ))}
              </tbody>
            </table>
          )}

          {(report === 'transactions' || report === 'daily' || report === 'monthly') && (() => {
            const list = (txnsQ.data ?? []).filter((t) =>
              report === 'daily'
                ? t.transactionDate === dateFilter
                : report === 'monthly'
                  ? t.transactionDate.startsWith(monthFilter)
                  : true
            );
            const sumOrig = list.reduce((s, t) => s + t.originalAmount, 0);
            const sumCharges = list.reduce((s, t) => s + t.calculatedCharges, 0);
            return (
              <>
                <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5 text-xs flex flex-wrap gap-6">
                  <span>Records: <strong>{list.length}</strong></span>
                  <span>Recorded Volume: <strong className="tabular-nums">{formatCurrency(sumOrig)}</strong></span>
                  <span>Calculated Charges: <strong className="tabular-nums text-brand-700">{formatCurrency(sumCharges)}</strong></span>
                </div>
                <table className="w-full">
                  <thead><tr><th className="ft-th">Txn ID</th><th className="ft-th">Date</th><th className="ft-th">Customer</th><th className="ft-th text-right">Amount</th><th className="ft-th text-right">Applied %</th><th className="ft-th text-right">Charge</th><th className="ft-th text-right">Actual Transferred</th><th className="ft-th">Status</th></tr></thead>
                  <tbody>
                    {list.map((t) => (
                      <tr key={t.id}><td className="ft-td font-mono text-xs">{t.transactionId}</td><td className="ft-td text-xs">{formatDate(t.transactionDate)}</td><td className="ft-td font-medium">{t.customerName}</td><td className="ft-td text-right tabular-nums">{formatCurrency(t.originalAmount)}</td><td className="ft-td text-right font-semibold text-brand-700 tabular-nums">{formatPercentClean(t.appliedPercentage)}</td><td className="ft-td text-right tabular-nums">{formatCurrency(t.calculatedCharges)}</td><td className="ft-td text-right tabular-nums font-medium">{formatCurrency(t.actualTransferredAmount)}</td><td className="ft-td"><StatusBadge status={t.status} /></td></tr>
                    ))}
                  </tbody>
                </table>
              </>
            );
          })()}

          {report === 'dues' && (
            <table className="w-full">
              <thead><tr><th className="ft-th">Due ID</th><th className="ft-th">Customer</th><th className="ft-th">Description</th><th className="ft-th text-right">Payable</th><th className="ft-th text-right">Paid</th><th className="ft-th text-right">Outstanding</th><th className="ft-th">Due Date</th><th className="ft-th">Status</th></tr></thead>
              <tbody>
                {(duesQ.data ?? []).map((d) => (
                  <tr key={d.id}><td className="ft-td font-mono text-xs">{d.dueId}</td><td className="ft-td font-medium">{d.customerName}</td><td className="ft-td">{d.chargeDescription}</td><td className="ft-td text-right tabular-nums">{formatCurrency(d.totalPayable)}</td><td className="ft-td text-right tabular-nums">{formatCurrency(d.paidAmount)}</td><td className="ft-td text-right tabular-nums font-bold">{formatCurrency(d.outstandingBalance)}</td><td className="ft-td text-xs">{formatDate(d.dueDate)}</td><td className="ft-td"><StatusBadge status={d.status} /></td></tr>
                ))}
              </tbody>
            </table>
          )}

          {report === 'kyc' && (
            <table className="w-full">
              <thead><tr><th className="ft-th">KYC ID</th><th className="ft-th">Customer</th><th className="ft-th">Document</th><th className="ft-th">Masked Ref</th><th className="ft-th">Status</th><th className="ft-th">Method</th><th className="ft-th">Staff</th></tr></thead>
              <tbody>
                {(kycQ.data ?? []).map((k) => (
                  <tr key={k.id}><td className="ft-td font-mono text-xs">{k.kycId}</td><td className="ft-td font-medium">{k.customerName}</td><td className="ft-td">{k.documentType}</td><td className="ft-td font-mono text-xs">{k.maskedReference}</td><td className="ft-td"><StatusBadge status={k.status} /></td><td className="ft-td text-xs">{k.verificationMethod}</td><td className="ft-td text-xs">{k.verifiedByStaffName || '—'}</td></tr>
                ))}
              </tbody>
            </table>
          )}

          {report === 'staff' && (
            <table className="w-full">
              <thead><tr><th className="ft-th">Staff</th><th className="ft-th">Role</th><th className="ft-th">Module</th><th className="ft-th">Action</th><th className="ft-th">Reference</th><th className="ft-th">Description</th></tr></thead>
              <tbody>
                {(auditsQ.data ?? []).map((a) => (
                  <tr key={a.id}><td className="ft-td font-medium">{a.staffName}</td><td className="ft-td text-xs">{a.staffRole}</td><td className="ft-td text-xs">{a.module}</td><td className="ft-td"><StatusBadge status={a.action} variant="info" showDot={false} /></td><td className="ft-td font-mono text-xs">{a.recordReference}</td><td className="ft-td text-xs text-slate-600">{a.description}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
