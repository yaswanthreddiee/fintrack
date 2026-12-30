# Project Structure

```text
fintrack/
├── index.html                        # App entry HTML (loads Inter font)
├── package.json                      # Dependencies & scripts
├── postcss.config.js                 # PostCSS configuration
├── tailwind.config.js                # Tailwind theme (navy sidebar, brand blue, Inter)
├── tsconfig.json                     # TypeScript project references
├── tsconfig.app.json                 # Strict TS config for src/
├── vite.config.ts                    # Vite dev & build config
└── src/
    ├── main.tsx                      # React root mount
    ├── App.tsx                       # Router, QueryClient, Auth & Toast providers
    ├── index.css                     # Tailwind directives & reusable .ft-* utility classes
    ├── types/
    │   └── index.ts                  # Domain TypeScript interfaces aligned to future C# DTOs
    ├── utils/
    │   └── formatters.ts             # Currency, percentage, date, masking, charge calculation
    ├── mock/
    │   └── seedData.ts               # Fictional, relationally consistent demo dataset
    ├── services/
    │   ├── apiClient.ts              # Fetch wrapper & env config for ASP.NET Core API
    │   ├── authService.ts            # Staff-only authentication service abstraction
    │   └── fintrackService.ts        # Centralized data-access layer (customers, cards, txns, etc.)
    ├── hooks/
    │   ├── useAuth.tsx               # Auth session context
    │   └── useToast.tsx              # Toast notification context
    ├── components/
    │   ├── AppLayout.tsx             # Sidebar + TopNavbar + Outlet + Demo footer
    │   ├── AppSidebar.tsx            # Collapsible navy sidebar with 12 modules
    │   ├── TopNavbar.tsx             # Quick lookup bar, notifications, profile menu
    │   ├── PageHeader.tsx            # Title, description, breadcrumbs, action slot
    │   ├── StatCard.tsx              # Compact enterprise KPI card
    │   ├── StatusBadge.tsx           # Color-coded pill badges with dot indicators
    │   ├── ChargePercentageDisplay.tsx # Prominent tabular percentage display
    │   ├── FormControls.tsx          # FormField, SearchBar, Pagination
    │   ├── Modal.tsx                 # Accessible Modal & ConfirmationDialog
    │   └── EmptyState.tsx            # EmptyState & LoadingState
    └── pages/
        ├── LoginPage.tsx             # Staff-only login with demo autofill & forgot modal
        ├── DashboardPage.tsx         # 8 KPIs, quick actions, recent tables, Recharts bar chart
        ├── CustomersPage.tsx         # Searchable, filterable, sortable, paginated directory
        ├── AddCustomerPage.tsx       # Zod-validated form with live duplicate mobile check
        ├── CustomerProfilePage.tsx   # Centralized profile with 8 functional tabs
        ├── CardChargeLookupPage.tsx  # High-priority fast percentage lookup workflow
        ├── CardsManagementPage.tsx   # All cards, add card, rate update & history modal
        ├── BankAccountsPage.tsx      # Masked bank accounts directory & add modal
        ├── TransactionsPage.tsx      # External transaction recording & charge calc preview
        ├── KycManagementPage.tsx     # Separate Aadhaar/PAN manual verification tracking
        ├── DuesPaymentsPage.tsx      # Customer dues, partial payments & history
        ├── ReportsPage.tsx           # 9 report views with date/month filters & export stubs
        ├── StaffManagementPage.tsx   # Staff directory, role change, status toggle, RBAC matrix
        ├── AuditLogsPage.tsx         # Filterable audit trail table
        └── SettingsPage.tsx          # Masking rules, defaults & API readiness status
```
