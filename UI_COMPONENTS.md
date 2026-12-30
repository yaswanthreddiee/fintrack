# UI Components Catalog

All shared UI components live in `src/components/` and follow a clean white/light-grey enterprise palette paired with a dark navy (`#0f1b33`) sidebar and brand blue (`#2563eb`) primary accent.

| Component | File | Purpose |
| --- | --- | --- |
| `AppLayout` | `src/components/AppLayout.tsx` | Responsive shell hosting fixed/collapsible sidebar, sticky top navbar, main container, and demo footer. |
| `AppSidebar` | `src/components/AppSidebar.tsx` | Dark navy left navigation with all 12 required modules, desktop collapse toggle, and mobile drawer. |
| `TopNavbar` | `src/components/TopNavbar.tsx` | Global quick customer lookup bar, demo indicator, notifications popover, and staff profile dropdown. |
| `PageHeader` | `src/components/PageHeader.tsx` | Consistent page title, subtitle, breadcrumb trail, and right-aligned action buttons. |
| `StatCard` | `src/components/StatCard.tsx` | Compact KPI metric card with tabular numerals, icon badge, and optional click navigation. |
| `StatusBadge` | `src/components/StatusBadge.tsx` | Pill status indicator auto-mapped for Active, Verified, Pending, Rejected, Expired, Paid, Overdue, etc. |
| `ChargePercentageDisplay` | `src/components/ChargePercentageDisplay.tsx` | High-visibility percentage typography (`sm`, `md`, `lg`, `xl`) for lookup and card screens. |
| `FormField` | `src/components/FormControls.tsx` | Standard label, required asterisk, error message, and helper hint wrapper. |
| `SearchBar` | `src/components/FormControls.tsx` | Search input with leading icon and one-click clear button. |
| `Pagination` | `src/components/FormControls.tsx` | Range summary and Prev/Next pagination controls. |
| `Modal` / `ConfirmationDialog` | `src/components/Modal.tsx` | Escape-key accessible overlay modal supporting `sm`, `md`, `lg`, and `xl` widths. |
| `EmptyState` / `LoadingState` | `src/components/EmptyState.tsx` | Consistent empty-table and async loading states. |

## CSS Utility Classes (`src/index.css`)

- `.ft-card` — white surface, subtle border, soft shadow, rounded corners
- `.ft-btn-primary`, `.ft-btn-secondary`, `.ft-btn-ghost`, `.ft-btn-danger`
- `.ft-input`, `.ft-select`, `.ft-label`
- `.ft-th`, `.ft-td` — clean enterprise table headers and cells
- `.tabular-nums` — aligned numeric columns for currency and percentages
