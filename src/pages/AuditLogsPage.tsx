import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fintrackService } from '../services/fintrackService';
import { PageHeader } from '../components/PageHeader';
import { SearchBar } from '../components/FormControls';
import { StatusBadge } from '../components/StatusBadge';
import { LoadingState, EmptyState } from '../components/EmptyState';
import { formatDateTime } from '../utils/formatters';

export function AuditLogsPage() {
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('All');
  const [actionFilter, setActionFilter] = useState('All');

  const logsQ = useQuery({
    queryKey: ['audit-logs', { search, moduleFilter, actionFilter }],
    queryFn: () =>
      fintrackService.getAuditLogs({
        search,
        module: moduleFilter,
        action: actionFilter,
      }),
  });

  const logs = logsQ.data ?? [];

  return (
    <div>
      <PageHeader
        title="Audit Logs"
        description="Chronological trail of staff actions across customer records, card rates, transactions, and KYC."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Audit Logs' }]}
      />

      <div className="ft-card overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row gap-3">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Search staff member, record ref, or activity description..."
            className="flex-1"
          />
          <div className="flex flex-wrap gap-2">
            <select value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)} className="ft-select w-auto">
              <option value="All">All Modules</option>
              <option value="Auth">Auth</option>
              <option value="Customers">Customers</option>
              <option value="Cards">Cards</option>
              <option value="Card Charge Lookup">Card Charge Lookup</option>
              <option value="Bank Accounts">Bank Accounts</option>
              <option value="Transactions">Transactions</option>
              <option value="KYC">KYC</option>
              <option value="Dues & Payments">Dues & Payments</option>
              <option value="Staff">Staff</option>
              <option value="Reports">Reports</option>
            </select>
            <select value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} className="ft-select w-auto">
              <option value="All">All Actions</option>
              <option value="Created">Created</option>
              <option value="Updated">Updated</option>
              <option value="Rate Updated">Rate Updated</option>
              <option value="Status Changed">Status Changed</option>
              <option value="Verified">Verified</option>
              <option value="Payment Recorded">Payment Recorded</option>
              <option value="Viewed">Viewed</option>
              <option value="Logged In">Logged In</option>
            </select>
          </div>
        </div>

        {logsQ.isLoading ? (
          <LoadingState label="Loading audit logs..." />
        ) : logs.length === 0 ? (
          <EmptyState title="No audit logs found" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="ft-th">Date & Time</th>
                  <th className="ft-th">Staff Member</th>
                  <th className="ft-th">Action</th>
                  <th className="ft-th">Module</th>
                  <th className="ft-th">Record Ref</th>
                  <th className="ft-th">Description</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70">
                    <td className="ft-td text-xs text-slate-500 tabular-nums">{formatDateTime(a.timestamp)}</td>
                    <td className="ft-td">
                      <div className="font-medium text-slate-900">{a.staffName}</div>
                      <div className="text-[11px] text-slate-500">{a.staffRole}</div>
                    </td>
                    <td className="ft-td">
                      <StatusBadge status={a.action} variant="info" showDot={false} />
                    </td>
                    <td className="ft-td text-xs font-medium text-slate-700">{a.module}</td>
                    <td className="ft-td font-mono text-xs text-slate-700">{a.recordReference}</td>
                    <td className="ft-td text-xs text-slate-600 whitespace-normal min-w-[260px] max-w-md">
                      {a.description}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
