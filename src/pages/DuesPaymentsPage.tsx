import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Plus, IndianRupee, History } from 'lucide-react';
import { fintrackService } from '../services/fintrackService';
import type { CustomerDue, PaymentRecordMethod } from '../types';
import { PageHeader } from '../components/PageHeader';
import { SearchBar, FormField } from '../components/FormControls';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { LoadingState, EmptyState } from '../components/EmptyState';
import { useToast } from '../hooks/useToast';
import { formatCurrency, formatDate, todayIsoDate } from '../utils/formatters';

export function DuesPaymentsPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('All');
  const [addOpen, setAddOpen] = useState(false);
  const [payDue, setPayDue] = useState<CustomerDue | null>(null);
  const [historyDue, setHistoryDue] = useState<CustomerDue | null>(null);

  // Add due form
  const [customerId, setCustomerId] = useState('');
  const [desc, setDesc] = useState('');
  const [txnRef, setTxnRef] = useState('');
  const [totalPayable, setTotalPayable] = useState('');
  const [dueDate, setDueDate] = useState(todayIsoDate());

  // Record payment form
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(todayIsoDate());
  const [payMethod, setPayMethod] = useState<PaymentRecordMethod>('Cash');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');

  const duesQ = useQuery({
    queryKey: ['dues', { search, status }],
    queryFn: () => fintrackService.getDues({ search, status }),
  });
  const customersQ = useQuery({
    queryKey: ['all-customers'],
    queryFn: () => fintrackService.getAllCustomersList(),
  });

  const handleAddDue = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await fintrackService.createDue({
        customerId: customerId || customersQ.data?.[0]?.id || '',
        chargeDescription: desc,
        relatedTransactionRef: txnRef,
        totalPayable: parseFloat(totalPayable),
        dueDate,
      });
      await qc.invalidateQueries({ queryKey: ['dues'] });
      await qc.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      showToast('Due record created.');
      setAddOpen(false);
      setDesc('');
      setTxnRef('');
      setTotalPayable('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create due.', 'error');
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payDue) return;
    try {
      await fintrackService.recordDuePayment({
        dueId: payDue.id,
        amount: parseFloat(payAmount),
        paymentDate: payDate,
        method: payMethod,
        reference: payRef,
        notes: payNotes,
      });
      await qc.invalidateQueries({ queryKey: ['dues'] });
      await qc.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      showToast(`Recorded payment of ₹${payAmount} against ${payDue.dueId}.`);
      setPayDue(null);
      setPayRef('');
      setPayNotes('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to record payment.', 'error');
    }
  };

  const dues = duesQ.data ?? [];
  const totalOpen = dues.reduce((s, d) => s + d.outstandingBalance, 0);

  return (
    <div>
      <PageHeader
        title="Dues & Payments"
        description="Record management for customer dues, partial payments, and settlement references (not payment processing)."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Dues & Payments' }]}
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
            Add Due Record
          </button>
        }
      />

      <div className="ft-card overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row gap-3 md:items-center">
          <SearchBar value={search} onChange={setSearch} placeholder="Search Due ID, customer, or description..." className="flex-1" />
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="ft-select w-auto">
            <option value="All">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Partially Paid">Partially Paid</option>
            <option value="Overdue">Overdue</option>
            <option value="Paid">Paid</option>
          </select>
          <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-3 py-2 shrink-0">
            Total Outstanding: <strong className="text-slate-900 tabular-nums">{formatCurrency(totalOpen)}</strong>
          </div>
        </div>

        {duesQ.isLoading ? (
          <LoadingState label="Loading dues..." />
        ) : dues.length === 0 ? (
          <EmptyState title="No due records found" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="ft-th">Due ID</th>
                  <th className="ft-th">Customer</th>
                  <th className="ft-th">Charge Description</th>
                  <th className="ft-th text-right">Total Payable</th>
                  <th className="ft-th text-right">Paid</th>
                  <th className="ft-th text-right">Balance</th>
                  <th className="ft-th">Due Date</th>
                  <th className="ft-th">Status</th>
                  <th className="ft-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {dues.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/70">
                    <td className="ft-td font-mono text-xs font-semibold text-slate-900">{d.dueId}</td>
                    <td className="ft-td">
                      <button type="button" onClick={() => navigate(`/customers/${d.customerId}`)} className="text-left hover:text-brand-600">
                        <div className="font-medium text-slate-900">{d.customerName}</div>
                        <div className="text-[11px] font-mono text-slate-500">{d.customerCode}</div>
                      </button>
                    </td>
                    <td className="ft-td">
                      <div className="text-sm text-slate-800">{d.chargeDescription}</div>
                      {d.relatedTransactionRef && (
                        <div className="text-[11px] font-mono text-slate-400">{d.relatedTransactionRef}</div>
                      )}
                    </td>
                    <td className="ft-td text-right tabular-nums">{formatCurrency(d.totalPayable)}</td>
                    <td className="ft-td text-right tabular-nums text-emerald-700">{formatCurrency(d.paidAmount)}</td>
                    <td className="ft-td text-right tabular-nums font-bold text-slate-900">{formatCurrency(d.outstandingBalance)}</td>
                    <td className="ft-td text-xs">{formatDate(d.dueDate)}</td>
                    <td className="ft-td"><StatusBadge status={d.status} /></td>
                    <td className="ft-td text-right">
                      <div className="inline-flex items-center gap-1">
                        {d.outstandingBalance > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPayDue(d);
                              setPayAmount(String(d.outstandingBalance));
                            }}
                            className="ft-btn-ghost p-1.5 text-emerald-700 hover:bg-emerald-50"
                            title="Record Payment Received"
                          >
                            <IndianRupee className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setHistoryDue(d)}
                          className="ft-btn-ghost p-1.5"
                          title="View Payment History"
                        >
                          <History className="h-4 w-4" />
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

      {/* Add Due Modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Customer Due Record" size="sm">
        <form onSubmit={handleAddDue} className="space-y-3.5">
          <FormField label="Customer" required>
            <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="ft-select" required>
              {(customersQ.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>{c.customerId} — {c.fullName}</option>
              ))}
            </select>
          </FormField>
          <FormField label="Charge Description" required>
            <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="e.g., Balance service charge" className="ft-input" required />
          </FormField>
          <FormField label="Related Transaction Ref (Optional)">
            <input value={txnRef} onChange={(e) => setTxnRef(e.target.value)} placeholder="TXN-2026-XXXX" className="ft-input font-mono" />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Total Payable (₹)" required>
              <input type="number" step="0.01" min="1" value={totalPayable} onChange={(e) => setTotalPayable(e.target.value)} className="ft-input tabular-nums" required />
            </FormField>
            <FormField label="Due Date" required>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="ft-input" required />
            </FormField>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddOpen(false)} className="ft-btn-secondary">Cancel</button>
            <button type="submit" className="ft-btn-primary">Create Due</button>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(payDue)}
        onClose={() => setPayDue(null)}
        title={`Record Payment — ${payDue?.dueId ?? ''}`}
        description="Log a full or partial payment received externally."
        size="sm"
      >
        <form onSubmit={handleRecordPayment} className="space-y-3.5">
          <div className="rounded bg-slate-50 border border-slate-200 p-3 text-xs">
            <div className="text-slate-500">Outstanding Balance</div>
            <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
              {payDue ? formatCurrency(payDue.outstandingBalance) : ''}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Amount Received (₹)" required>
              <input type="number" step="0.01" min="1" max={payDue?.outstandingBalance} value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="ft-input tabular-nums" required />
            </FormField>
            <FormField label="Payment Date" required>
              <input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} className="ft-input" required />
            </FormField>
          </div>
          <FormField label="Payment Method" required>
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentRecordMethod)} className="ft-select">
              <option value="Cash">Cash</option>
              <option value="External Bank Transfer">External Bank Transfer</option>
              <option value="UPI (Recorded Externally)">UPI (Recorded Externally)</option>
              <option value="Cheque">Cheque</option>
              <option value="Adjustment">Adjustment</option>
            </select>
          </FormField>
          <FormField label="Receipt / Reference No." required>
            <input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="e.g., RCPT-8820 or UTR" className="ft-input font-mono" required />
          </FormField>
          <FormField label="Notes (Optional)">
            <input value={payNotes} onChange={(e) => setPayNotes(e.target.value)} className="ft-input" />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPayDue(null)} className="ft-btn-secondary">Cancel</button>
            <button type="submit" className="ft-btn-primary">Record Payment</button>
          </div>
        </form>
      </Modal>

      {/* History Modal */}
      <Modal open={Boolean(historyDue)} onClose={() => setHistoryDue(null)} title={`Payment History — ${historyDue?.dueId ?? ''}`} size="md">
        {!historyDue || historyDue.paymentHistory.length === 0 ? (
          <p className="text-sm text-slate-500 py-4 text-center">No payments recorded for this due yet.</p>
        ) : (
          <div className="space-y-2.5">
            {historyDue.paymentHistory.map((p) => (
              <div key={p.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs flex justify-between gap-3">
                <div>
                  <div className="font-bold text-slate-900 tabular-nums text-sm">{formatCurrency(p.amount)}</div>
                  <div className="text-slate-600 mt-0.5">{p.method} • Ref: <span className="font-mono">{p.reference}</span></div>
                  {p.notes && <div className="text-slate-500 mt-0.5">{p.notes}</div>}
                </div>
                <div className="text-right text-slate-500 shrink-0">
                  <div>{formatDate(p.paymentDate)}</div>
                  <div className="text-[11px]">{p.recordedByStaffName}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
