import { useEffect, useMemo, useRef, useState } from 'react';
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
  AlertTriangle,
} from 'lucide-react';
import { fintrackService } from '../services/fintrackService';
import type { Customer, CustomerCard } from '../types';
import { PageHeader } from '../components/PageHeader';
import { SearchBar } from '../components/FormControls';
import { StatusBadge } from '../components/StatusBadge';
import { ChargePercentageDisplay } from '../components/ChargePercentageDisplay';
import { EmptyState, LoadingState } from '../components/EmptyState';
import { formatDate, formatPercentClean } from '../utils/formatters';
import { deriveLookupState } from '../utils/customerLookup';

export function CardChargeLookupPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') || '';

  const [query, setQuery] = useState(initialQuery);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const searchSeqRef = useRef(0);

  const trimmedQuery = query.trim();

  const customersQ = useQuery({
    queryKey: ['card-lookup-customers', trimmedQuery],
    queryFn: () =>
      fintrackService.getCustomers({
        search: trimmedQuery,
        page: 1,
        pageSize: 6,
      }),
    enabled: trimmedQuery.length > 0,
    staleTime: 0,
    gcTime: 0,
  });

  const matches = useMemo(
    () => (trimmedQuery.length > 0 && !customersQ.isFetching ? customersQ.data?.items ?? [] : []),
    [trimmedQuery, customersQ.isFetching, customersQ.data]
  );

  // Only keep selectedCustomer if it belongs to the active search matches
  const activeCustomer = useMemo(() => {
    if (!trimmedQuery || customersQ.isFetching || !selectedCustomer) return null;
    return matches.find((m) => m.id === selectedCustomer.id) ?? null;
  }, [trimmedQuery, customersQ.isFetching, selectedCustomer, matches]);

  // Auto-select exact match when navigated via ?q= (e.g. from Customers table)
  useEffect(() => {
    const paramQ = (searchParams.get('q') || '').trim();
    if (!paramQ || paramQ !== trimmedQuery || customersQ.isFetching || selectedCustomer) return;
    const exact = matches.find(
      (c) =>
        c.customerId.toLowerCase() === paramQ.toLowerCase() ||
        c.mobileNumber === paramQ
    );
    if (exact) {
      setSelectedCustomer(exact);
      setSelectedCardId(null);
    }
  }, [searchParams, trimmedQuery, customersQ.isFetching, matches, selectedCustomer]);

  const cardsQ = useQuery({
    queryKey: ['customer-cards-lookup', trimmedQuery, activeCustomer?.id],
    queryFn: () => fintrackService.getCards({ customerId: activeCustomer!.id }),
    enabled: Boolean(activeCustomer?.id),
    staleTime: 0,
    gcTime: 0,
  });

  const customerCards = useMemo(
    () => (activeCustomer && !cardsQ.isFetching ? cardsQ.data ?? [] : []),
    [activeCustomer, cardsQ.isFetching, cardsQ.data]
  );

  // Reset card selection whenever customer changes, and default to first active card once loaded
  useEffect(() => {
    if (!activeCustomer || cardsQ.isFetching) {
      setSelectedCardId(null);
      return;
    }
    if (customerCards.length === 0) {
      setSelectedCardId(null);
      return;
    }
    if (!customerCards.some((c) => c.id === selectedCardId)) {
      const firstActive = customerCards.find((c) => c.status === 'Active') ?? customerCards[0];
      setSelectedCardId(firstActive.id);
    }
  }, [activeCustomer, cardsQ.isFetching, customerCards, selectedCardId]);

  const selectedCard: CustomerCard | undefined = useMemo(
    () =>
      activeCustomer && !cardsQ.isFetching
        ? customerCards.find((c) => c.id === selectedCardId)
        : undefined,
    [activeCustomer, cardsQ.isFetching, customerCards, selectedCardId]
  );

  const lookupState = deriveLookupState({
    query,
    isSearchingCustomers: trimmedQuery.length > 0 && customersQ.isFetching,
    matches,
    selectedCustomer: activeCustomer,
    isLoadingCards: cardsQ.isFetching,
    customerCards,
    selectedCardId: selectedCard?.id ?? null,
  });

  const handleSearchChange = (nextValue: string) => {
    searchSeqRef.current += 1;
    setQuery(nextValue);
    // Immediately clear all previously selected customer & card data on every input change
    setSelectedCustomer(null);
    setSelectedCardId(null);
    if (searchParams.has('q')) {
      setSearchParams({}, { replace: true });
    }
  };

  const handleSelectCustomer = (c: Customer) => {
    setSelectedCustomer(c);
    setSelectedCardId(null);
    setSearchParams({ q: c.customerId }, { replace: true });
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
          onChange={handleSearchChange}
          placeholder="Type FT-1001, 9876543210, or Ravi Kumar..."
          autoFocus
        />

        {lookupState === 'SEARCHING' && (
          <div className="mt-3">
            <LoadingState label={`Searching for "${trimmedQuery}"...`} />
          </div>
        )}

        {customersQ.isError && trimmedQuery.length > 0 && !customersQ.isFetching && (
          <div className="mt-3 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Unable to search customers right now. Please try again.</span>
          </div>
        )}

        {!customersQ.isError &&
          (lookupState === 'CUSTOMER_FOUND' ||
            lookupState === 'CUSTOMER_FOUND_NO_CARDS' ||
            lookupState === 'CARD_SELECTED') && (
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {matches.slice(0, 6).map((c) => {
                const isSelected = activeCustomer?.id === c.id;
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
            </div>
          )}
      </div>

      {/* Step 2 & 3: Explicit Lookup States */}
      {lookupState === 'IDLE' ? (
        <div className="ft-card">
          <EmptyState
            icon={SearchCheck}
            title="Search for a customer to view card charge percentages"
            description="Enter a Customer ID, mobile number, or customer name above to look up their registered cards and applicable charge percentage."
          />
        </div>
      ) : lookupState === 'SEARCHING' ? null : lookupState === 'CUSTOMER_NOT_FOUND' ? (
        <div className="ft-card">
          <EmptyState
            icon={SearchCheck}
            title="No customer found"
            description={`No customers match "${trimmedQuery}".`}
          />
        </div>
      ) : !activeCustomer ? (
        <div className="ft-card">
          <EmptyState
            icon={SearchCheck}
            title="Select a customer to view card charge percentages"
            description="Choose one of the matching customers above to inspect their registered cards."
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
                      {activeCustomer.fullName}
                    </h2>
                    <span className="font-mono text-xs font-semibold text-brand-700 bg-brand-50 px-2 py-0.5 rounded border border-brand-200">
                      {activeCustomer.customerId}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    Mobile: {activeCustomer.mobileNumber} • {activeCustomer.city}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate(`/customers/${activeCustomer.id}`)}
                className="ft-btn-secondary text-xs py-1.5 px-2.5 shrink-0"
              >
                Full Profile
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Step 2 — Select Registered Card ({cardsQ.isFetching ? '...' : customerCards.length})
              </span>
            </div>

            {cardsQ.isFetching ? (
              <div className="ft-card">
                <LoadingState label="Loading registered cards..." />
              </div>
            ) : lookupState === 'CUSTOMER_FOUND_NO_CARDS' ? (
              <div className="ft-card">
                <EmptyState
                  icon={CreditCard}
                  title="No registered cards available"
                  description="Add a card in this customer's profile to configure its charge percentage."
                />
              </div>
            ) : (
              <div className="space-y-2.5">
                {customerCards.map((card) => {
                  const active = card.id === selectedCard?.id;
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
            {lookupState === 'CARD_SELECTED' && selectedCard ? (
              <div className="ft-card overflow-hidden sticky top-20">
                <div className="bg-navy-900 text-white px-6 py-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium uppercase tracking-widest text-brand-300">
                      Applicable Charge Percentage
                    </span>
                    <StatusBadge status={selectedCard.status} />
                  </div>
                  <div className="mt-3 text-lg font-semibold text-white">
                    {activeCustomer.fullName}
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
                          `/transactions?new=1&customerId=${activeCustomer.id}&cardId=${selectedCard.id}`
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
            ) : !cardsQ.isFetching && customerCards.length > 0 ? (
              <div className="ft-card h-full flex items-center justify-center">
                <EmptyState
                  icon={CreditCard}
                  title="Select a card"
                  description="Choose one of the customer's registered cards to highlight its applicable charge percentage."
                />
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
