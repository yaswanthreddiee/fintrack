import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Plus, Power } from 'lucide-react';
import { fintrackService } from '../services/fintrackService';
import type { BankAccountType } from '../types';
import { PageHeader } from '../components/PageHeader';
import { SearchBar, FormField } from '../components/FormControls';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { LoadingState, EmptyState } from '../components/EmptyState';
import { useToast } from '../hooks/useToast';
import { formatDate } from '../utils/formatters';

export function BankAccountsPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('All');
  const [addOpen, setAddOpen] = useState(false);

  const [customerId, setCustomerId] = useState('');
  const [bankName, setBankName] = useState('HDFC Bank');
  const [holder, setHolder] = useState('');
  const [lastFour, setLastFour] = useState('');
  const [type, setType] = useState<BankAccountType>('Savings');
  const [ifsc, setIfsc] = useState('');
  const [branch, setBranch] = useState('');

  const accountsQ = useQuery({
    queryKey: ['bank-accounts', { search, status }],
    queryFn: () => fintrackService.getBankAccounts({ search, status }),
  });

  const customersQ = useQuery({
    queryKey: ['all-customers'],
    queryFn: () => fintrackService.getAllCustomersList(),
  });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCustomer = customersQ.data?.find((c) => c.id === customerId) ?? customersQ.data?.[0];
    if (!targetCustomer) return;
    try {
      await fintrackService.createBankAccount({
        customerId: targetCustomer.id,
        bankName,
        accountHolderName: holder || targetCustomer.fullName,
        lastFourDigits: lastFour,
        accountType: type,
        ifscCode: ifsc,
        branch,
        status: 'Active',
      });
      await qc.invalidateQueries({ queryKey: ['bank-accounts'] });
      await qc.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      showToast('Bank account reference added.');
      setAddOpen(false);
      setLastFour('');
      setIfsc('');
      setBranch('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add bank account.', 'error');
    }
  };

  const accounts = accountsQ.data ?? [];

  return (
    <div>
      <PageHeader
        title="Bank Accounts"
        description="Masked bank account references linked to customer profiles."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Bank Accounts' }]}
        actions={
          <button
            type="button"
            onClick={() => {
              const first = customersQ.data?.[0];
              if (first && !customerId) {
                setCustomerId(first.id);
                setHolder(first.fullName);
              }
              setAddOpen(true);
            }}
            className="ft-btn-primary"
          >
            <Plus className="h-4 w-4" />
            Add Bank Account
          </button>
        }
      />

      <div className="ft-card overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row gap-3">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Search by customer, bank name, IFSC, or masked account..."
            className="flex-1"
          />
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="ft-select w-auto">
            <option value="All">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>
        </div>

        {accountsQ.isLoading ? (
          <LoadingState label="Loading bank accounts..." />
        ) : accounts.length === 0 ? (
          <EmptyState title="No bank accounts found" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="ft-th">Account ID</th>
                  <th className="ft-th">Customer</th>
                  <th className="ft-th">Bank Name</th>
                  <th className="ft-th">Account Holder</th>
                  <th className="ft-th">Masked Account</th>
                  <th className="ft-th">Type</th>
                  <th className="ft-th">IFSC</th>
                  <th className="ft-th">Branch</th>
                  <th className="ft-th">Status</th>
                  <th className="ft-th">Added</th>
                  <th className="ft-th text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70">
                    <td className="ft-td font-mono text-xs font-semibold text-slate-900">{b.accountId}</td>
                    <td className="ft-td">
                      <button type="button" onClick={() => navigate(`/customers/${b.customerId}`)} className="text-left hover:text-brand-600">
                        <div className="font-medium text-slate-900">{b.customerName}</div>
                        <div className="text-[11px] font-mono text-slate-500">{b.customerCode}</div>
                      </button>
                    </td>
                    <td className="ft-td font-medium text-slate-800">{b.bankName}</td>
                    <td className="ft-td">{b.accountHolderName}</td>
                    <td className="ft-td font-mono text-xs">{b.maskedAccountNumber}</td>
                    <td className="ft-td text-xs">{b.accountType}</td>
                    <td className="ft-td font-mono text-xs">{b.ifscCode}</td>
                    <td className="ft-td text-xs text-slate-600">{b.branch}</td>
                    <td className="ft-td"><StatusBadge status={b.status} /></td>
                    <td className="ft-td text-xs text-slate-500">{formatDate(b.createdAt)}</td>
                    <td className="ft-td text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          const next = b.status === 'Active' ? 'Inactive' : 'Active';
                          await fintrackService.toggleBankAccountStatus(b.id, next);
                          await qc.invalidateQueries({ queryKey: ['bank-accounts'] });
                          showToast(`Bank account ${b.accountId} marked ${next}.`);
                        }}
                        className="ft-btn-ghost p-1.5"
                        title={b.status === 'Active' ? 'Deactivate Account' : 'Activate Account'}
                      >
                        <Power className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Bank Account Reference" description="Record masked account details only (no debit or transfer capabilities).">
        <form onSubmit={handleAdd} className="space-y-3.5">
          <FormField label="Customer" required>
            <select
              value={customerId}
              onChange={(e) => {
                setCustomerId(e.target.value);
                const c = customersQ.data?.find((m) => m.id === e.target.value);
                if (c) setHolder(c.fullName);
              }}
              className="ft-select"
              required
            >
              {(customersQ.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.customerId} — {c.fullName}
                </option>
              ))}
            </select>
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Bank Name" required>
              <input value={bankName} onChange={(e) => setBankName(e.target.value)} className="ft-input" required />
            </FormField>
            <FormField label="Account Type" required>
              <select value={type} onChange={(e) => setType(e.target.value as BankAccountType)} className="ft-select">
                <option value="Savings">Savings</option>
                <option value="Current">Current</option>
              </select>
            </FormField>
          </div>
          <FormField label="Account Holder Name" required>
            <input value={holder} onChange={(e) => setHolder(e.target.value)} className="ft-input" required />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Last 4 Digits" required>
              <input value={lastFour} onChange={(e) => setLastFour(e.target.value.replace(/\D/g, '').slice(0, 4))} maxLength={4} placeholder="4821" className="ft-input font-mono" required />
            </FormField>
            <FormField label="IFSC Code" required>
              <input value={ifsc} onChange={(e) => setIfsc(e.target.value.toUpperCase())} placeholder="HDFC0001234" className="ft-input font-mono uppercase" required />
            </FormField>
          </div>
          <FormField label="Branch" required>
            <input value={branch} onChange={(e) => setBranch(e.target.value)} placeholder="Indiranagar, Bengaluru" className="ft-input" required />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddOpen(false)} className="ft-btn-secondary">Cancel</button>
            <button type="submit" className="ft-btn-primary">Save Account</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
