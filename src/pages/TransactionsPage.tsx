import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Info, CheckCircle2, Calculator } from 'lucide-react';
import { fintrackService } from '../services/fintrackService';
import type { TransactionStatus } from '../types';
import { PageHeader } from '../components/PageHeader';
import { SearchBar, FormField } from '../components/FormControls';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { LoadingState, EmptyState } from '../components/EmptyState';
import { useToast } from '../hooks/useToast';
import {
  calculateCharge,
  currentTimeHHMM,
  formatCurrency,
  formatDate,
  formatPercentClean,
  todayIsoDate,
} from '../utils/formatters';

export function TransactionsPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [addOpen, setAddOpen] = useState(false);

  // Form state
  const [customerId, setCustomerId] = useState('');
  const [cardId, setCardId] = useState('');
  const [originalAmount, setOriginalAmount] = useState('');
  const [appliedPercentage, setAppliedPercentage] = useState('');
  const [actualTransferredAmount, setActualTransferredAmount] = useState('');
  const [txnDate, setTxnDate] = useState(todayIsoDate());
  const [txnTime, setTxnTime] = useState(currentTimeHHMM());
  const [externalRef, setExternalRef] = useState('');
  const [txnStatus, setTxnStatus] = useState<TransactionStatus>('Recorded');
  const [remarks, setRemarks] = useState('');

  const txnsQ = useQuery({
    queryKey: ['transactions', { search, status, dateFrom, dateTo }],
    queryFn: () => fintrackService.getTransactions({ search, status, dateFrom, dateTo }),
  });

  const customersQ = useQuery({
    queryKey: ['all-customers'],
    queryFn: () => fintrackService.getAllCustomersList(),
  });

  const customerCardsQ = useQuery({
    queryKey: ['txn-form-cards', customerId],
    queryFn: () => fintrackService.getCards({ customerId }),
    enabled: Boolean(customerId),
  });

  // Open modal automatically when navigated with ?new=1
  useEffect(() => {
    if (searchParams.get('new') === '1') {
      const paramCid = searchParams.get('customerId');
      const paramCardId = searchParams.get('cardId');
      if (paramCid) setCustomerId(paramCid);
      else if (customersQ.data?.[0]) setCustomerId(customersQ.data[0].id);
      if (paramCardId) setCardId(paramCardId);
      setAddOpen(true);
    }
  }, [searchParams, customersQ.data]);

  const cardsForCustomer = customerCardsQ.data ?? [];

  useEffect(() => {
    if (cardsForCustomer.length === 0) return;
    const paramCardId = searchParams.get('cardId');
    const selected =
      cardsForCustomer.find((c) => c.id === cardId) ||
      (paramCardId ? cardsForCustomer.find((c) => c.id === paramCardId) : undefined) ||
      cardsForCustomer.find((c) => c.status === 'Active') ||
      cardsForCustomer[0];

    if (selected && selected.id !== cardId) {
      setCardId(selected.id);
      setAppliedPercentage(String(selected.chargePercentage));
    } else if (selected && !appliedPercentage) {
      setAppliedPercentage(String(selected.chargePercentage));
    }
  }, [cardsForCustomer, cardId, searchParams, appliedPercentage]);

  const parsedAmount = parseFloat(originalAmount) || 0;
  const parsedRate = parseFloat(appliedPercentage) || 0;
  const calculatedCharges = useMemo(
    () => calculateCharge(parsedAmount, parsedRate),
    [parsedAmount, parsedRate]
  );
  const referenceNet = Math.max(0, Math.round((parsedAmount - calculatedCharges) * 100) / 100);

  const closeModal = () => {
    setAddOpen(false);
    if (searchParams.has('new')) {
      setSearchParams({});
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId || !cardId) {
      showToast('Select a customer and registered card.', 'error');
      return;
    }
    if (!actualTransferredAmount.trim()) {
      showToast('Enter the actual transferred amount from the external app.', 'error');
      return;
    }
    try {
      const created = await fintrackService.createTransaction({
        customerId,
        cardId,
        originalAmount: parsedAmount,
        appliedPercentage: parsedRate,
        actualTransferredAmount: parseFloat(actualTransferredAmount),
        transactionDate: txnDate,
        transactionTime: txnTime,
        externalReference: externalRef,
        status: txnStatus,
        remarks,
      });
      await qc.invalidateQueries({ queryKey: ['transactions'] });
      await qc.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      showToast(`Recorded transaction ${created.transactionId}`);
      closeModal();
      setOriginalAmount('');
      setActualTransferredAmount('');
      setExternalRef('');
      setRemarks('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to record transaction.', 'error');
    }
  };

  const handleVerify = async (id: string) => {
    await fintrackService.updateTransactionStatus(id, 'Verified');
    await qc.invalidateQueries({ queryKey: ['transactions'] });
    showToast('Transaction record marked as Verified.');
  };

  const txns = txnsQ.data ?? [];

  return (
    <div>
      <PageHeader
        title="Transaction Records"
        description="Log transactions already performed in the external application. FinTrack never executes transactions."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Transactions' }]}
        actions={
          <button
            type="button"
            onClick={() => {
              if (!customerId && customersQ.data?.[0]) setCustomerId(customersQ.data[0].id);
              setAddOpen(true);
            }}
            className="ft-btn-primary"
          >
            <Plus className="h-4 w-4" />
            Record External Transaction
          </button>
        }
      />

      <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600 shadow-card">
        <Info className="h-4 w-4 text-brand-600 shrink-0 mt-0.5" />
        <span>
          <strong>Calculation Formula:</strong> Charges = Original Amount × Applied Percentage / 100.
          The <strong>Actual Transferred Amount</strong> is always entered manually by staff from the
          external app receipt — FinTrack does not assume it equals the calculated net amount.
        </span>
      </div>

      <div className="ft-card overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row gap-3">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Search Txn ID, customer, card last 4, or external reference..."
            className="flex-1"
          />
          <div className="flex flex-wrap gap-2">
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="ft-select w-auto">
              <option value="All">All Statuses</option>
              <option value="Recorded">Recorded</option>
              <option value="Verified">Verified</option>
              <option value="Disputed">Disputed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="ft-input w-auto text-xs" title="From date" />
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="ft-input w-auto text-xs" title="To date" />
          </div>
        </div>

        {txnsQ.isLoading ? (
          <LoadingState label="Loading transaction records..." />
        ) : txns.length === 0 ? (
          <EmptyState title="No transaction records found" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="ft-th">Txn ID</th>
                  <th className="ft-th">Customer</th>
                  <th className="ft-th">Card</th>
                  <th className="ft-th text-right">Original Amt</th>
                  <th className="ft-th text-right">Applied %</th>
                  <th className="ft-th text-right">Calc. Charge</th>
                  <th className="ft-th text-right">Actual Transferred</th>
                  <th className="ft-th">Date / Time</th>
                  <th className="ft-th">External Ref</th>
                  <th className="ft-th">Status</th>
                  <th className="ft-th">Recorded By</th>
                  <th className="ft-th text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {txns.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="ft-td font-mono text-xs font-semibold text-slate-900">{t.transactionId}</td>
                    <td className="ft-td">
                      <button type="button" onClick={() => navigate(`/customers/${t.customerId}`)} className="text-left hover:text-brand-600">
                        <div className="font-medium text-slate-900">{t.customerName}</div>
                        <div className="text-[11px] font-mono text-slate-500">{t.customerCode}</div>
                      </button>
                    </td>
                    <td className="ft-td text-xs">
                      <div className="font-medium">{t.cardType}</div>
                      <div className="font-mono text-slate-500">•••• {t.maskedCardNumber.slice(-4)}</div>
                    </td>
                    <td className="ft-td text-right tabular-nums font-medium">{formatCurrency(t.originalAmount)}</td>
                    <td className="ft-td text-right tabular-nums font-bold text-brand-700">{formatPercentClean(t.appliedPercentage)}</td>
                    <td className="ft-td text-right tabular-nums text-slate-600">{formatCurrency(t.calculatedCharges)}</td>
                    <td className="ft-td text-right tabular-nums font-semibold text-slate-900">{formatCurrency(t.actualTransferredAmount)}</td>
                    <td className="ft-td text-xs text-slate-600">
                      <div>{formatDate(t.transactionDate)}</div>
                      <div className="text-slate-400">{t.transactionTime}</div>
                    </td>
                    <td className="ft-td font-mono text-xs text-slate-700">{t.externalReference}</td>
                    <td className="ft-td"><StatusBadge status={t.status} /></td>
                    <td className="ft-td text-xs text-slate-600">{t.recordedByStaffName}</td>
                    <td className="ft-td text-right">
                      {t.status === 'Recorded' && (
                        <button
                          type="button"
                          onClick={() => handleVerify(t.id)}
                          className="ft-btn-ghost p-1.5 text-emerald-600 hover:bg-emerald-50"
                          title="Mark as Verified"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Record Transaction Modal */}
      <Modal
        open={addOpen}
        onClose={closeModal}
        title="Record External Transaction"
        description="Log details of a transaction already completed outside FinTrack."
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Customer" required>
              <select
                value={customerId}
                onChange={(e) => {
                  setCustomerId(e.target.value);
                  setCardId('');
                  setAppliedPercentage('');
                }}
                className="ft-select"
                required
              >
                <option value="">Select customer...</option>
                {(customersQ.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.customerId} — {c.fullName}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Registered Card" required>
              <select
                value={cardId}
                onChange={(e) => {
                  const id = e.target.value;
                  setCardId(id);
                  const found = cardsForCustomer.find((c) => c.id === id);
                  if (found) setAppliedPercentage(String(found.chargePercentage));
                }}
                className="ft-select"
                required
              >
                {cardsForCustomer.length === 0 ? (
                  <option value="">No cards found</option>
                ) : (
                  cardsForCustomer.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.cardType} •••• {c.lastFourDigits} — {formatPercentClean(c.chargePercentage)} ({c.status})
                    </option>
                  ))
                )}
              </select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Original Transaction Amount (₹)" required>
              <input
                type="number"
                step="0.01"
                min="1"
                value={originalAmount}
                onChange={(e) => setOriginalAmount(e.target.value)}
                placeholder="e.g., 50000"
                className="ft-input tabular-nums"
                required
              />
            </FormField>
            <FormField
              label="Applied Charge Percentage (%)"
              required
              hint="Stored permanently with this transaction record."
            >
              <input
                type="number"
                step="0.01"
                min="0"
                max="20"
                value={appliedPercentage}
                onChange={(e) => setAppliedPercentage(e.target.value)}
                className="ft-input tabular-nums font-semibold text-brand-700"
                required
              />
            </FormField>
          </div>

          {/* Live Calculation Preview */}
          <div className="rounded-lg border border-brand-200 bg-brand-50/50 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-brand-800 mb-2">
              <Calculator className="h-3.5 w-3.5" />
              Charge Calculation Preview
            </div>
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div>
                <div className="text-slate-500">Original Amount</div>
                <div className="font-bold text-slate-900 tabular-nums mt-0.5">{formatCurrency(parsedAmount)}</div>
              </div>
              <div>
                <div className="text-slate-500">Calculated Charges ({formatPercentClean(parsedRate)})</div>
                <div className="font-bold text-brand-700 tabular-nums mt-0.5">{formatCurrency(calculatedCharges)}</div>
              </div>
              <div>
                <div className="text-slate-500">Reference Net (Amt − Charge)</div>
                <div className="font-semibold text-slate-700 tabular-nums mt-0.5">{formatCurrency(referenceNet)}</div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField
              label="Actual Transferred Amount (₹)"
              required
              hint="Must be entered manually from external app receipt."
            >
              <input
                type="number"
                step="0.01"
                min="0"
                value={actualTransferredAmount}
                onChange={(e) => setActualTransferredAmount(e.target.value)}
                placeholder="Enter exact transferred amount"
                className="ft-input tabular-nums"
                required
              />
            </FormField>
            <FormField label="External Transaction Reference" required>
              <input
                value={externalRef}
                onChange={(e) => setExternalRef(e.target.value)}
                placeholder="e.g., EXT-APP-884200"
                className="ft-input font-mono"
                required
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <FormField label="Transaction Date" required>
              <input type="date" value={txnDate} onChange={(e) => setTxnDate(e.target.value)} className="ft-input" required />
            </FormField>
            <FormField label="Transaction Time" required>
              <input type="time" value={txnTime} onChange={(e) => setTxnTime(e.target.value)} className="ft-input" required />
            </FormField>
            <FormField label="Status" required>
              <select value={txnStatus} onChange={(e) => setTxnStatus(e.target.value as TransactionStatus)} className="ft-select">
                <option value="Recorded">Recorded</option>
                <option value="Verified">Verified</option>
                <option value="Disputed">Disputed</option>
              </select>
            </FormField>
          </div>

          <FormField label="Remarks (Optional)">
            <textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional note about rounding difference or external settlement..."
              className="ft-input"
            />
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={closeModal} className="ft-btn-secondary">Cancel</button>
            <button type="submit" className="ft-btn-primary">Save Transaction Record</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
