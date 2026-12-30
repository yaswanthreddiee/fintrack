import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  SearchCheck,
  CreditCard,
  User,
  Calendar,
  ExternalLink,
  CheckCircle2,
  Info,
  History,
  ReceiptText,
} from 'lucide-react';
import { fintrackService } from '../services/fintrackService';
import type { Customer, CustomerCard } from '../types';
import { PageHeader } from '../components/PageHeader';
import { SearchBar } from '../components/FormControls';
import { StatusBadge } from '../components/StatusBadge';
import { ChargePercentageDisplay } from '../components/ChargePercentageDisplay';
import { EmptyState } from '../components/EmptyState';
import { formatDate, formatPercentClean } from '../utils/formatters';

export function CardChargeLookupPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') || '';

  const [query, setQuery] = useState(initialQuery);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);

  const customersQ = useQuery({
    queryKey: ['all-customers'],
    queryFn: () => fintrackService.getAllCustomersList(),
  });

  const cardsQ = useQuery({
    queryKey: ['customer-cards-lookup', selectedCustomer?.id],
    queryFn: () => fintrackService.getCards({ customerId: selectedCustomer!.id }),
    enabled: Boolean(selectedCustomer?.id),
  });

  // Sync URL query param
  useEffect(() => {
    const paramQ = searchParams.get('q') || '';
    if (paramQ) {
      setQuery(paramQ);
      const list = customersQ.data ?? [];
      const exact = list.find(
        (c) =>
          c.customerId.toLowerCase() === paramQ.toLowerCase() ||
          c.mobileNumber === paramQ.trim()
      );
      if (exact) {
        setSelectedCustomer(exact);
      }
    }
  }, [searchParams, customersQ.data]);

  const matches = useMemo(() => {
    const list = customersQ.data ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return list.slice(0, 6);
    return list.filter(
      (c) =>
        c.customerId.toLowerCase().includes(q) ||
        c.fullName.toLowerCase().includes(q) ||
        c.mobileNumber.includes(q)
    );
  }, [customersQ.data, query]);

  const customerCards = cardsQ.data ?? [];

  useEffect(() => {
    if (customerCards.length > 0 && !customerCards.some((c) => c.id === selectedCardId)) {
      const firstActive = customerCards.find((c) => c.status === 'Active') ?? customerCards[0];
      setSelectedCardId(firstActive.id);
    }
  }, [customerCards, selectedCardId]);

  const selectedCard: CustomerCard | undefined = customerCards.find((c) => c.id === selectedCardId);

  const handleSelectCustomer = (c: Customer) => {
    setSelectedCustomer(c);
    setSelectedCardId(null);
    setSearchParams({ q: c.customerId });
    fintrackService.logLookupEvent(c);
  };

  return (
    <div>
      <PageHeader
        title="Card Charge Lookup"
        description="Quickly verify a customer's applicable card charge percentage before performing a transaction in the external application."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Card Charge Lookup' }]}
      />

      {/* Info reminder */}
      <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600 shadow-card">
        <Info className="h-4 w-4 text-brand-600 shrink-0 mt-0.5" />
        <span>
          <strong>Lookup Only:</strong> No transaction execution controls exist on this screen.
          After confirming the percentage below, perform the transaction in your external
          application and then log it under <strong>Transactions</strong>.
        </span>
      </div>

      {/* Step 1: Search bar */}
      <div className="ft-card p-5 mb-5">
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
          Step 1 — Search Customer by ID, Mobile Number, or Name
        </label>
        <SearchBar
          value={query}
          onChange={(v) => setQuery(v)}
          placeholder="Type FT-1001, 9876543210, or Ravi Kumar..."
          autoFocus
        />

        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {matches.slice(0, 6).map((c) => {
            const isSelected = selectedCustomer?.id === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => handleSelectCustomer(c)}
                className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-all ${
                  isSelected
                    ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-500/15'
                    : 'border-slate-200 bg-slate-50/50 hover:border-brand-300 hover:bg-white'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900 truncate">
                      {c.fullName}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    <span className="font-mono text-brand-700 font-medium">{c.customerId}</span>
                    {' • '}
                    {c.mobileNumber}
                  </div>
                </div>
                {isSelected && <CheckCircle2 className="h-4 w-4 text-brand-600 shrink-0" />}
              </button>
            );
          })}
          {matches.length === 0 && (
            <div className="col-span-full py-4 text-center text-xs text-slate-500">
              No customers match "{query}".
            </div>
          )}
        </div>
      </div>

      {/* Step 2 & 3: Customer cards & Prominent Charge Display */}
      {!selectedCustomer ? (
        <div className="ft-card">
          <EmptyState
            icon={SearchCheck}
            title="Select a customer to view card charge percentages"
            description="Search using Customer ID, mobile number, or name above. Try selecting Ravi Kumar (FT-1001) to view multiple cards with different rates."
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Customer card list */}
          <div className="lg:col-span-6 space-y-3">
            <div className="ft-card p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-navy-900 text-white shrink-0">
                  <User className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base font-bold text-slate-900">
                      {selectedCustomer.fullName}
                    </h2>
                    <span className="font-mono text-xs font-semibold text-brand-700 bg-brand-50 px-2 py-0.5 rounded border border-brand-200">
                      {selectedCustomer.customerId}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    Mobile: {selectedCustomer.mobileNumber} • {selectedCustomer.city}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate(`/customers/${selectedCustomer.id}`)}
                className="ft-btn-secondary text-xs py-1.5 px-2.5 shrink-0"
              >
                Full Profile
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Step 2 — Select Registered Card ({customerCards.length})
              </span>
            </div>

            {customerCards.length === 0 ? (
              <div className="ft-card">
                <EmptyState
                  icon={CreditCard}
                  title="No cards registered"
                  description="Add a card in this customer's profile to configure its charge percentage."
                />
              </div>
            ) : (
              <div className="space-y-2.5">
                {customerCards.map((card) => {
                  const active = card.id === selectedCardId;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => setSelectedCardId(card.id)}
                      className={`w-full ft-card p-4 text-left transition-all ${
                        active
                          ? 'border-brand-500 ring-2 ring-brand-500/20 bg-brand-50/30'
                          : 'hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold ${
                                card.cardType === 'Credit'
                                  ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                  : 'bg-sky-50 text-sky-700 border border-sky-200'
                              }`}
                            >
                              {card.cardType}
                            </span>
                            <span className="text-sm font-semibold text-slate-900 truncate">
                              {card.cardLabel}
                            </span>
                          </div>
                          <div className="mt-1.5 font-mono text-sm tracking-wide text-slate-700">
                            {card.maskedCardNumber}
                          </div>
                          <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                            <span>{card.bankName}</span>
                            <span>•</span>
                            <StatusBadge status={card.status} />
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                            Charge
                          </div>
                          <div className="text-2xl font-bold text-brand-700 tabular-nums">
                            {formatPercentClean(card.chargePercentage)}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Step 3: High-Visibility Result Panel */}
          <div className="lg:col-span-6">
            {selectedCard ? (
              <div className="ft-card overflow-hidden sticky top-20">
                <div className="bg-navy-900 text-white px-6 py-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium uppercase tracking-widest text-brand-300">
                      Applicable Charge Percentage
                    </span>
                    <StatusBadge status={selectedCard.status} />
                  </div>
                  <div className="mt-3 text-lg font-semibold text-white">
                    {selectedCustomer.fullName}
                  </div>
                  <div className="mt-0.5 font-mono text-sm text-slate-300">
                    {selectedCard.cardType} •••• {selectedCard.lastFourDigits} &nbsp;|&nbsp;{' '}
                    {selectedCard.bankName} ({selectedCard.cardNetwork})
                  </div>
                </div>

                <div className="p-6">
                  <div className="rounded-xl border-2 border-brand-200 bg-brand-50/60 p-6 text-center">
                    <p className="text-xs font-semibold uppercase tracking-wider text-brand-700 mb-2">
                      Applicable Charge
                    </p>
                    <ChargePercentageDisplay percentage={selectedCard.chargePercentage} size="xl" />
                    <div className="mt-3 inline-flex items-center gap-1.5 text-xs text-slate-600">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      Effective since{' '}
                      <strong className="text-slate-900">
                        {formatDate(selectedCard.effectiveDate)}
                      </strong>
                    </div>
                    {selectedCard.status !== 'Active' && (
                      <div className="mt-3 rounded-md bg-red-50 border border-red-200 px-3 py-2 text-xs font-medium text-red-700">
                        Warning: This card is currently {selectedCard.status}. Do not use for new
                        external transactions.
                      </div>
                    )}
                  </div>

                  {/* Card metadata */}
                  <div className="mt-5 grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-md bg-slate-50 border border-slate-100 p-3">
                      <div className="text-slate-500">Card Reference ID</div>
                      <div className="mt-0.5 font-mono font-semibold text-slate-900">
                        {selectedCard.cardId}
                      </div>
                    </div>
                    <div className="rounded-md bg-slate-50 border border-slate-100 p-3">
                      <div className="text-slate-500">Added By</div>
                      <div className="mt-0.5 font-semibold text-slate-900">
                        {selectedCard.addedByStaffName}
                      </div>
                    </div>
                  </div>

                  {/* Rate history */}
                  <div className="mt-5 pt-4 border-t border-slate-200">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 mb-2.5">
                      <History className="h-3.5 w-3.5" />
                      Charge Percentage History
                    </h3>
                    <div className="space-y-2">
                      {[...selectedCard.chargeHistory].reverse().map((h) => (
                        <div
                          key={h.id}
                          className="flex items-center justify-between gap-2 rounded-md border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-slate-900 tabular-nums">
                              {h.previousPercentage !== null
                                ? `${formatPercentClean(h.previousPercentage)} → ${formatPercentClean(h.newPercentage)}`
                                : `${formatPercentClean(h.newPercentage)} (Initial)`}
                            </span>
                            <div className="text-[11px] text-slate-500 truncate">
                              {h.reason} • {h.changedByStaffName}
                            </div>
                          </div>
                          <span className="text-[11px] text-slate-500 shrink-0">
                            {formatDate(h.effectiveDate)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-5 flex flex-col sm:flex-row gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          `/transactions?new=1&customerId=${selectedCustomer.id}&cardId=${selectedCard.id}`
                        )
                      }
                      className="ft-btn-secondary flex-1 text-xs"
                    >
                      <ReceiptText className="h-3.5 w-3.5" />
                      Record After External Transaction
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="ft-card h-full flex items-center justify-center">
                <EmptyState
                  icon={CreditCard}
                  title="Select a card"
                  description="Choose one of the customer's registered cards to highlight its applicable charge percentage."
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
