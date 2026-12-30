# Frontend Architecture

## Guiding Principles

1. **Decoupled Data Access:** UI pages and components never import `src/mock/seedData.ts` directly. All reads and writes flow through `src/services/fintrackService.ts` and `src/services/authService.ts`.
2. **Server-State Management:** TanStack Query (`@tanstack/react-query`) manages caching, loading/error states, and automatic invalidation after mutations (e.g., adding a customer updates both the Customers directory and Dashboard KPIs).
3. **Strong Domain Typing:** `src/types/index.ts` defines strict TypeScript interfaces mirroring the future ASP.NET Core Web API DTOs.
4. **Immutable Rate History:** Updating a card's charge percentage never overwrites historical percentages. It appends a new entry to `card.chargeHistory` and logs an audit event.
5. **Transaction Snapshot Accuracy:** Recording an external transaction stores `appliedPercentage` at the time of entry, calculates `calculatedCharges = originalAmount * appliedPercentage / 100`, and requires staff to manually enter `actualTransferredAmount`.
6. **Zero Sensitive Card Data:** CVV, PIN, and OTP fields are intentionally absent across all types, forms, and services.

## Routing Map (`src/App.tsx`)

| Route | Screen | Auth Required |
| --- | --- | --- |
| `/login` | Staff Login | No |
| `/` | Dashboard | Yes |
| `/card-charge-lookup` | Card Charge Lookup | Yes |
| `/customers` | Customer Directory | Yes |
| `/customers/new` | Add Customer | Yes |
| `/customers/:id` | Customer Profile (8 tabs) | Yes |
| `/cards` | Cards Management | Yes |
| `/bank-accounts` | Bank Accounts | Yes |
| `/transactions` | Transaction Records | Yes |
| `/kyc` | KYC Management | Yes |
| `/dues` | Dues & Payments | Yes |
| `/reports` | Reports | Yes |
| `/staff` | Staff Management | Yes |
| `/audit-logs` | Audit Logs | Yes |
| `/settings` | Settings | Yes |
