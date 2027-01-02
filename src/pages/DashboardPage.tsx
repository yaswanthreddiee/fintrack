import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  UserCheck,
  CreditCard,
  Landmark,
  ReceiptText,
  CalendarClock,
  ShieldAlert,
  WalletCards,
  UserPlus,
  Search,
  SearchCheck,
  PlusCircle,
  ArrowRight,
  Info,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { fintrackService } from '../services/fintrackService';
import { PageHeader } from '../components/PageHeader';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { LoadingState } from '../components/EmptyState';
import { AdminApprovalsPanel } from '../components/AdminApprovalsPanel';
import {
  formatCompactCurrency,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatPercentClean,
} from '../utils/formatters';

export function DashboardPage() {
  const navigate = useNavigate();

  const metricsQ = useQuery({
    queryKey: ['dashboard-metrics'],
    queryFn: () => fintrackService.getDashboardMetrics(),
  });
  const customersQ = useQuery({
    queryKey: ['customers-recent'],
    queryFn: () => fintrackService.getCustomers({ page: 1, pageSize: 5, sortBy: 'createdAt', sortDir: 'desc' }),
  });
  const txnsQ = useQuery({
    queryKey: ['transactions-recent'],
    queryFn: () => fintrackService.getTransactions(),
  });
  const auditQ = useQuery({
    queryKey: ['audit-recent'],
    queryFn: () => fintrackService.getAuditLogs(),
  });

  if (metricsQ.isLoading) {
    return <LoadingState label="Loading dashboard summary..." />;
  }

  const m = metricsQ.data!;
  const recentCustomers = customersQ.data?.items ?? [];
  const recentTxns = (txnsQ.data ?? []).slice(0, 6);
  const recentAudits = (auditQ.data ?? []).slice(0, 6);

  // Build simple monthly recorded transaction count chart from actual mock transactions
  const allTxns = txnsQ.data ?? [];
  const monthBuckets = new Map<string, { month: string; count: number; volume: number }>();
  ['2026-08', '2026-09', '2026-10', '2026-11', '2026-12'].forEach((ym) => {
    const label = new Date(`${ym}-01`).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
    monthBuckets.set(ym, { month: label, count: 0, volume: 0 });
  });
  allTxns.forEach((t) => {
    const ym = t.transactionDate.slice(0, 7);
    const bucket = monthBuckets.get(ym);
    if (bucket) {
      bucket.count += 1;
      bucket.volume += t.originalAmount;
    }
  });
  const chartData = Array.from(monthBuckets.values());

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="Overview of customer records, registered cards, external transaction logs, and pending tasks."
        actions={
          <button
            type="button"
            onClick={() => navigate('/card-charge-lookup')}
            className="ft-btn-primary"
          >
            <SearchCheck className="h-4 w-4" />
            Card Charge Lookup
          </button>
        }
      />

      {/* Quick notice banner */}
      <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-brand-200 bg-brand-50/70 px-4 py-2.5 text-xs text-brand-900">
        <Info className="h-4 w-4 text-brand-600 shrink-0 mt-0.5" />
        <span>
          <strong>Record Management Only:</strong> FinTrack does not execute payments or money
          transfers. Verify card charge percentages here before processing in the external
          application, then record completed transactions.
        </span>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <button
          type="button"
          onClick={() => navigate('/customers/new')}
          className="ft-card p-3.5 flex items-center gap-3 text-left hover:border-brand-300 hover:bg-brand-50/30 transition-colors"
        >
          <div className="rounded-md bg-brand-50 p-2 text-brand-600">
            <UserPlus className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-900">Add Customer</div>
            <div className="text-xs text-slate-500">Register a new profile</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/customers')}
          className="ft-card p-3.5 flex items-center gap-3 text-left hover:border-brand-300 hover:bg-brand-50/30 transition-colors"
        >
          <div className="rounded-md bg-slate-100 p-2 text-slate-700">
            <Search className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-900">Search Customer</div>
            <div className="text-xs text-slate-500">By ID, mobile, or name</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/card-charge-lookup')}
          className="ft-card p-3.5 flex items-center gap-3 text-left hover:border-brand-300 hover:bg-brand-50/30 transition-colors"
        >
          <div className="rounded-md bg-emerald-50 p-2 text-emerald-600">
            <SearchCheck className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-900">Check Card Charge %</div>
            <div className="text-xs text-slate-500">Instant percentage lookup</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/transactions?new=1')}
          className="ft-card p-3.5 flex items-center gap-3 text-left hover:border-brand-300 hover:bg-brand-50/30 transition-colors"
        >
          <div className="rounded-md bg-indigo-50 p-2 text-indigo-600">
            <PlusCircle className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-900">Add Transaction Record</div>
            <div className="text-xs text-slate-500">Log external transaction</div>
          </div>
        </button>
      </div>

      {/* KPI Metrics (8 required) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard
          label="Total Customers"
          value={m.totalCustomers}
          subtext="Registered profiles in directory"
          icon={Users}
          tone="brand"
          onClick={() => navigate('/customers')}
        />
        <StatCard
          label="Active Customers"
          value={m.activeCustomers}
          subtext={`${m.totalCustomers - m.activeCustomers} inactive`}
          icon={UserCheck}
          tone="emerald"
          onClick={() => navigate('/customers')}
        />
        <StatCard
          label="Total Cards"
          value={m.totalCards}
          subtext={`${m.activeCards} active cards`}
          icon={CreditCard}
          tone="brand"
          onClick={() => navigate('/cards')}
        />
        <StatCard
          label="Total Bank Accounts"
          value={m.totalBankAccounts}
          subtext="Masked references stored"
          icon={Landmark}
          tone="slate"
          onClick={() => navigate('/bank-accounts')}
        />
        <StatCard
          label="Transactions Today"
          value={m.transactionsToday}
          subtext="Recorded after external processing"
          icon={ReceiptText}
          tone="brand"
          onClick={() => navigate('/transactions')}
        />
        <StatCard
          label="Monthly Transaction Records"
          value={m.monthlyTransactions}
          subtext={`Recorded volume: ${formatCompactCurrency(m.monthlyRecordedVolume)}`}
          icon={CalendarClock}
          tone="emerald"
          onClick={() => navigate('/transactions')}
        />
        <StatCard
          label="Pending KYC Records"
          value={m.pendingKycRecords}
          subtext="Awaiting manual staff review"
          icon={ShieldAlert}
          tone="amber"
          onClick={() => navigate('/kyc')}
        />
        <StatCard
          label="Outstanding Dues"
          value={formatCurrency(m.outstandingDuesAmount)}
          subtext={`${m.outstandingDuesCount} open due records`}
          icon={WalletCards}
          tone="red"
          onClick={() => navigate('/dues')}
        />
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 mb-6">
        {/* Recent Transaction Records */}
        <div className="ft-card xl:col-span-2 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Recent Transaction Records</h2>
              <p className="text-xs text-slate-500">Latest externally performed transactions logged by staff</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/transactions')}
              className="text-xs font-medium text-brand-600 hover:text-brand-700 inline-flex items-center gap-1"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="ft-th">Txn ID</th>
                  <th className="ft-th">Customer</th>
                  <th className="ft-th">Card</th>
                  <th className="ft-th text-right">Amount</th>
                  <th className="ft-th text-right">Rate</th>
                  <th className="ft-th">Status</th>
                </tr>
              </thead>
              <tbody>
                {recentTxns.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="ft-td font-medium text-slate-900 tabular-nums">{t.transactionId}</td>
                    <td className="ft-td">
                      <button
                        type="button"
                        onClick={() => navigate(`/customers/${t.customerId}`)}
                        className="text-left hover:text-brand-600"
                      >
                        <div className="font-medium text-slate-900">{t.customerName}</div>
                        <div className="text-[11px] text-slate-500">{t.customerCode}</div>
                      </button>
                    </td>
                    <td className="ft-td text-xs text-slate-600">
                      {t.cardType} •••• {t.maskedCardNumber.slice(-4)}
                    </td>
                    <td className="ft-td text-right tabular-nums font-medium text-slate-900">
                      {formatCurrency(t.originalAmount)}
                    </td>
                    <td className="ft-td text-right tabular-nums font-semibold text-brand-700">
                      {formatPercentClean(t.appliedPercentage)}
                    </td>
                    <td className="ft-td">
                      <StatusBadge status={t.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Monthly Recorded Volume Chart */}
        <div className="ft-card p-4 flex flex-col">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-slate-900">Recorded Transactions by Month</h2>
            <p className="text-xs text-slate-500">Demo dataset count (Aug–Dec 2026)</p>
          </div>
          <div className="flex-1 min-h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" name="Records" fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Grid: Recent Registrations & Recent Staff Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="ft-card overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">Recent Customer Registrations</h2>
            <button
              type="button"
              onClick={() => navigate('/customers')}
              className="text-xs font-medium text-brand-600 hover:text-brand-700 inline-flex items-center gap-1"
            >
              Directory <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {recentCustomers.map((c) => (
              <div
                key={c.id}
                onClick={() => navigate(`/customers/${c.id}`)}
                className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50 cursor-pointer transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-slate-900 truncate">{c.fullName}</span>
                    <span className="text-[11px] font-mono text-slate-500">{c.customerId}</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {c.mobileNumber} • {c.city} • {formatDate(c.createdAt)}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <StatusBadge status={c.aadhaarStatus === 'Verified' && c.panStatus === 'Verified' ? 'Verified' : 'Pending'} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="ft-card overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">Recent Staff Activity</h2>
            <button
              type="button"
              onClick={() => navigate('/audit-logs')}
              className="text-xs font-medium text-brand-600 hover:text-brand-700 inline-flex items-center gap-1"
            >
              Audit logs <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {recentAudits.map((a) => (
              <div key={a.id} className="px-4 py-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">
                    {a.staffName}{' '}
                    <span className="font-normal text-slate-500">({a.module})</span>
                  </span>
                  <span className="text-[11px] text-slate-400 shrink-0">
                    {formatDateTime(a.timestamp)}
                  </span>
                </div>
                <p className="mt-0.5 text-slate-600">{a.description}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
      {/* Admin Staff Registration & Password Reset Approvals */}
      <AdminApprovalsPanel />
    </div>
  );
}
