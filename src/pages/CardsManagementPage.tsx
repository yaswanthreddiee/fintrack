import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Plus, History, Power, Percent } from 'lucide-react';
import { fintrackService } from '../services/fintrackService';
import type { CardNetwork, CardType, CustomerCard } from '../types';
import { PageHeader } from '../components/PageHeader';
import { SearchBar, FormField } from '../components/FormControls';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { LoadingState, EmptyState } from '../components/EmptyState';
import { useToast } from '../hooks/useToast';
import { formatDate, formatPercentClean, todayIsoDate } from '../utils/formatters';

export function CardsManagementPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [cardType, setCardType] = useState('All');
  const [status, setStatus] = useState('All');
  const [addOpen, setAddOpen] = useState(false);
  const [historyCard, setHistoryCard] = useState<CustomerCard | null>(null);
  const [rateCard, setRateCard] = useState<CustomerCard | null>(null);

  // Add form
  const [customerId, setCustomerId] = useState('');
  const [newType, setNewType] = useState<CardType>('Debit');
  const [network, setNetwork] = useState<CardNetwork>('Visa');
  const [bankName, setBankName] = useState('HDFC Bank');
  const [label, setLabel] = useState('');
  const [lastFour, setLastFour] = useState('');
  const [rate, setRate] = useState('1.5');
  const [effDate, setEffDate] = useState(todayIsoDate());

  // Rate update
  const [nextRate, setNextRate] = useState('');
  const [nextEffDate, setNextEffDate] = useState(todayIsoDate());
  const [reason, setReason] = useState('');

  const cardsQ = useQuery({
    queryKey: ['all-cards', { search, cardType, status }],
    queryFn: () => fintrackService.getCards({ search, cardType, status }),
  });

  const customersQ = useQuery({
    queryKey: ['all-customers'],
    queryFn: () => fintrackService.getAllCustomersList(),
  });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await fintrackService.createCard({
        customerId: customerId || customersQ.data?.[0]?.id || '',
        cardType: newType,
        cardNetwork: network,
        bankName,
        cardLabel: label || `${bankName} ${newType}`,
        lastFourDigits: lastFour,
        chargePercentage: parseFloat(rate),
        effectiveDate: effDate,
        status: 'Active',
      });
      await qc.invalidateQueries({ queryKey: ['all-cards'] });
      await qc.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      showToast('New card added successfully.');
      setAddOpen(false);
      setLastFour('');
      setLabel('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add card.', 'error');
    }
  };

  const handleRateUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rateCard) return;
    try {
      await fintrackService.updateCardCharge({
        cardId: rateCard.id,
        newPercentage: parseFloat(nextRate),
        effectiveDate: nextEffDate,
        reason,
      });
      await qc.invalidateQueries({ queryKey: ['all-cards'] });
      showToast(`Updated ${rateCard.cardId} rate to ${nextRate}%. Historical rate preserved.`);
      setRateCard(null);
      setReason('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update rate.', 'error');
    }
  };

  const handleToggle = async (card: CustomerCard) => {
    const next = card.status === 'Active' ? 'Inactive' : 'Active';
    await fintrackService.toggleCardStatus(card.id, next);
    await qc.invalidateQueries({ queryKey: ['all-cards'] });
    showToast(`Card ${card.cardId} set to ${next}.`);
  };

  const cards = cardsQ.data ?? [];

  return (
    <div>
      <PageHeader
        title="Cards Management"
        description="Manage customer cards and percentage-based charges. Never stores CVV, PIN, or OTP."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Cards Management' }]}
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
            Add Card
          </button>
        }
      />

      <div className="ft-card overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row gap-3">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Search by Card ID, customer, bank, or last 4 digits..."
            className="flex-1"
          />
          <div className="flex gap-2">
            <select value={cardType} onChange={(e) => setCardType(e.target.value)} className="ft-select w-auto">
              <option value="All">All Types</option>
              <option value="Debit">Debit</option>
              <option value="Credit">Credit</option>
            </select>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="ft-select w-auto">
              <option value="All">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
        </div>

        {cardsQ.isLoading ? (
          <LoadingState label="Loading cards..." />
        ) : cards.length === 0 ? (
          <EmptyState title="No cards match your filters" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="ft-th">Card ID</th>
                  <th className="ft-th">Customer</th>
                  <th className="ft-th">Type / Network</th>
                  <th className="ft-th">Masked Card Number</th>
                  <th className="ft-th text-right">Charge %</th>
                  <th className="ft-th">Effective Date</th>
                  <th className="ft-th">Status</th>
                  <th className="ft-th">Added By</th>
                  <th className="ft-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {cards.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="ft-td font-mono text-xs font-semibold text-slate-900">{c.cardId}</td>
                    <td className="ft-td">
                      <button
                        type="button"
                        onClick={() => navigate(`/customers/${c.customerId}`)}
                        className="text-left hover:text-brand-600"
                      >
                        <div className="font-medium text-slate-900">{c.customerName}</div>
                        <div className="text-[11px] font-mono text-slate-500">{c.customerCode}</div>
                      </button>
                    </td>
                    <td className="ft-td text-xs">
                      <div className="font-medium text-slate-800">{c.cardType} • {c.cardNetwork}</div>
                      <div className="text-slate-500">{c.bankName}</div>
                    </td>
                    <td className="ft-td font-mono text-xs text-slate-700">{c.maskedCardNumber}</td>
                    <td className="ft-td text-right tabular-nums text-base font-bold text-brand-700">
                      {formatPercentClean(c.chargePercentage)}
                    </td>
                    <td className="ft-td text-xs text-slate-600">{formatDate(c.effectiveDate)}</td>
                    <td className="ft-td"><StatusBadge status={c.status} /></td>
                    <td className="ft-td text-xs text-slate-600">{c.addedByStaffName}</td>
                    <td className="ft-td text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setRateCard(c);
                            setNextRate(String(c.chargePercentage));
                            setNextEffDate(todayIsoDate());
                          }}
                          className="ft-btn-ghost p-1.5 text-brand-600 hover:bg-brand-50"
                          title="Update Charge Percentage"
                        >
                          <Percent className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setHistoryCard(c)}
                          className="ft-btn-ghost p-1.5"
                          title="View Rate History"
                        >
                          <History className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggle(c)}
                          className="ft-btn-ghost p-1.5"
                          title={c.status === 'Active' ? 'Deactivate Card' : 'Activate Card'}
                        >
                          <Power className="h-4 w-4" />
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

      {/* Add Card Modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Customer Card" description="Percentage-based charge configuration only. Never store CVV, PIN, or OTP.">
        <form onSubmit={handleAdd} className="space-y-3.5">
          <FormField label="Customer" required>
            <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="ft-select" required>
              {(customersQ.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.customerId} — {c.fullName} ({c.mobileNumber})
                </option>
              ))}
            </select>
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Card Type" required>
              <select value={newType} onChange={(e) => setNewType(e.target.value as CardType)} className="ft-select">
                <option value="Debit">Debit</option>
                <option value="Credit">Credit</option>
              </select>
            </FormField>
            <FormField label="Network" required>
              <select value={network} onChange={(e) => setNetwork(e.target.value as CardNetwork)} className="ft-select">
                <option value="Visa">Visa</option>
                <option value="Mastercard">Mastercard</option>
                <option value="RuPay">RuPay</option>
                <option value="Amex">Amex</option>
              </select>
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Bank Name" required>
              <input value={bankName} onChange={(e) => setBankName(e.target.value)} className="ft-input" required />
            </FormField>
            <FormField label="Last 4 Digits" required>
              <input value={lastFour} onChange={(e) => setLastFour(e.target.value.replace(/\D/g, '').slice(0, 4))} maxLength={4} placeholder="4582" className="ft-input font-mono" required />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Charge Percentage (%)" required>
              <input type="number" step="0.01" min="0" max="20" value={rate} onChange={(e) => setRate(e.target.value)} className="ft-input tabular-nums" required />
            </FormField>
            <FormField label="Effective Date" required>
              <input type="date" value={effDate} onChange={(e) => setEffDate(e.target.value)} className="ft-input" required />
            </FormField>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddOpen(false)} className="ft-btn-secondary">Cancel</button>
            <button type="submit" className="ft-btn-primary">Save Card</button>
          </div>
        </form>
      </Modal>

      {/* Update Rate Modal */}
      <Modal open={Boolean(rateCard)} onClose={() => setRateCard(null)} title={`Update Charge % — ${rateCard?.cardId ?? ''}`} description="Historical rates are preserved in the audit trail." size="sm">
        <form onSubmit={handleRateUpdate} className="space-y-3.5">
          <div className="rounded bg-slate-50 border border-slate-200 p-3 text-xs">
            <span className="text-slate-500">Current Rate:</span>{' '}
            <strong className="text-brand-700 text-base tabular-nums">
              {rateCard ? formatPercentClean(rateCard.chargePercentage) : ''}
            </strong>
          </div>
          <FormField label="New Percentage (%)" required>
            <input type="number" step="0.01" min="0" max="20" value={nextRate} onChange={(e) => setNextRate(e.target.value)} className="ft-input tabular-nums" required />
          </FormField>
          <FormField label="Effective Date" required>
            <input type="date" value={nextEffDate} onChange={(e) => setNextEffDate(e.target.value)} className="ft-input" required />
          </FormField>
          <FormField label="Reason" required>
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Authorized percentage revision" className="ft-input" required />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRateCard(null)} className="ft-btn-secondary">Cancel</button>
            <button type="submit" className="ft-btn-primary">Update Rate</button>
          </div>
        </form>
      </Modal>

      {/* History Modal */}
      <Modal open={Boolean(historyCard)} onClose={() => setHistoryCard(null)} title={`Charge Percentage History — ${historyCard?.cardId ?? ''}`} size="md">
        <div className="space-y-2.5">
          {[...(historyCard?.chargeHistory ?? [])].reverse().map((h) => (
            <div key={h.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900 tabular-nums text-sm">
                  {h.previousPercentage !== null
                    ? `${formatPercentClean(h.previousPercentage)} → ${formatPercentClean(h.newPercentage)}`
                    : `${formatPercentClean(h.newPercentage)} (Initial)`}
                </span>
                <span className="text-slate-500">Effective: {formatDate(h.effectiveDate)}</span>
              </div>
              <p className="mt-1 text-slate-600">{h.reason}</p>
              <p className="mt-0.5 text-[11px] text-slate-400">Updated by {h.changedByStaffName}</p>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
