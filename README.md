# FinTrack — Financial Customer Record Management System

**Phase 1: Complete Project Foundation & UI/UX Development**

FinTrack is an internal, **staff-only** financial customer record management system. Customers do not have login accounts or portal access. Actual financial transactions are performed in a separate external application; FinTrack is used strictly to:

- Maintain centralized customer records and masked KYC/bank references.
- Configure and quickly look up **percentage-based card charges** (with full rate history).
- Record completed external transactions (storing the applied percentage snapshot and manually entered actual transferred amount).
- Track customer dues, partial payment records, staff roles, and audit logs.

> **Important (Phase 1 Prototype):** This phase uses an in-memory mock service layer with fictional sample data. Changes persist for the active browser session only and reset on full page refresh. No real transactions, payment processing, or government KYC API calls are performed.

## Technology Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS
- **Routing & State:** React Router v6, TanStack Query v5
- **Forms & Validation:** React Hook Form, Zod
- **Icons & Charts:** Lucide React, Recharts
- **Planned Backend (Phases 2+):** ASP.NET Core Web API (C#), Entity Framework Core, PostgreSQL

## Getting Started

```bash
# Install dependencies
npm install

# Start the development server
npm run dev

# Type-check and build for production
npm run build

# Preview production build
npm run preview
```

Open `http://localhost:5173` in your browser.

### Demo Staff Accounts

Use any of the following usernames with any non-empty password (e.g., `demo1234`):

| Username | Role |
| --- | --- |
| `arvind.admin` | Super Admin |
| `priya.nair` | Admin |
| `karthik.rao` | Staff |
| `sneha.k` | Accounts Staff |
| `deepak.audit` | Auditor |

## Security & Scope Constraints

- Never collects, stores, or displays CVV, PIN, or OTP.
- All card and bank account numbers are masked to the last 4 digits.
- All sample Aadhaar and PAN values are strictly fictional masked references.
- No money transfer, payment gateway, automatic debit, or customer login features exist.

## Documentation

- [PROJECT_STRUCTURE.md](./PROJECT_STRUCTURE.md)
- [UI_COMPONENTS.md](./UI_COMPONENTS.md)
- [FRONTEND_ARCHITECTURE.md](./FRONTEND_ARCHITECTURE.md)
- [API_INTEGRATION_PLAN.md](./API_INTEGRATION_PLAN.md)
