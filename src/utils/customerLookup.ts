import type { Customer, CustomerCard } from '../types';

export type LookupState =
  | 'IDLE'
  | 'SEARCHING'
  | 'CUSTOMER_FOUND'
  | 'CUSTOMER_NOT_FOUND'
  | 'CUSTOMER_FOUND_NO_CARDS'
  | 'CARD_SELECTED';

/**
 * Extracts a clean numeric mobile prefill string (up to 10 digits) from a search query.
 * Returns an empty string if the search query is not a numeric/mobile search.
 */
export function extractMobilePrefill(search: string): string {
  const trimmed = search.trim();
  if (!trimmed) return '';
  // Only prefill when the user searched digits (optionally with spaces/dashes/+)
  if (!/^[+\d\s-]+$/.test(trimmed)) return '';
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  return digits.slice(0, 10);
}

/**
 * Derives the explicit Card Charge Lookup UI state from current search & query states.
 * Guarantees no stale customer or card data is ever shown when searching, idle, or not found.
 */
export function deriveLookupState(params: {
  query: string;
  isSearchingCustomers: boolean;
  matches: Customer[];
  selectedCustomer: Customer | null;
  isLoadingCards: boolean;
  customerCards: CustomerCard[];
  selectedCardId: string | null;
}): LookupState {
  const {
    query,
    isSearchingCustomers,
    matches,
    selectedCustomer,
    isLoadingCards,
    customerCards,
    selectedCardId,
  } = params;

  if (!query.trim()) {
    return 'IDLE';
  }

  if (isSearchingCustomers) {
    return 'SEARCHING';
  }

  if (matches.length === 0) {
    return 'CUSTOMER_NOT_FOUND';
  }

  // Ensure selectedCustomer actually belongs to the current search matches
  const activeCustomer =
    selectedCustomer && matches.some((m) => m.id === selectedCustomer.id)
      ? selectedCustomer
      : null;

  if (!activeCustomer) {
    return 'CUSTOMER_FOUND';
  }

  if (isLoadingCards) {
    return 'CUSTOMER_FOUND';
  }

  if (customerCards.length === 0) {
    return 'CUSTOMER_FOUND_NO_CARDS';
  }

  const validCard = selectedCardId && customerCards.some((c) => c.id === selectedCardId);
  return validCard ? 'CARD_SELECTED' : 'CUSTOMER_FOUND';
}
