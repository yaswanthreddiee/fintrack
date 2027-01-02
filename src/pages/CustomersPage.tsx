import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  UserPlus,
  Eye,
  Pencil,
  ArrowUpDown,
  SearchCheck,
  AlertTriangle,
} from 'lucide-react';
import { fintrackService } from '../services/fintrackService';
import type { Customer, CustomerStatus } from '../types';
import { PageHeader } from '../components/PageHeader';
import { SearchBar, Pagination, FormField } from '../components/FormControls';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState, LoadingState } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { useToast } from '../hooks/useToast';
import { formatDate } from '../utils/formatters';
import { extractMobilePrefill } from '../utils/customerLookup';

export function CustomersPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [kycStatus, setKycStatus] = useState('All');
  const [status, setStatus] = useState('All');
  const [sortBy, setSortBy] = useState<'name' | 'customerId' | 'createdAt' | 'cards'>('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  // Quick edit modal
  const [editing, setEditing] = useState<Customer | null>(null);
  const [editName, setEditName] = useState('');
  const [editMobile, setEditMobile] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editStatus, setEditStatus] = useState<CustomerStatus>('Active');
  const [editError, setEditError] = useState('');
  const [saving, setSaving] = useState(false);

  const customersQ = useQuery({
    queryKey: ['customers', { search, kycStatus, status, sortBy, sortDir, page }],
    queryFn: () =>
      fintrackService.getCustomers({ search, kycStatus, status, sortBy, sortDir, page, pageSize }),
  });

  const handleSort = (field: typeof sortBy) => {
    if (sortBy === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir('asc');
    }
    setPage(1);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setEditName(c.fullName);
    setEditMobile(c.mobileNumber);
    setEditCity(c.city);
    setEditStatus(c.status);
    setEditError('');
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setEditError('');
    try {
      await fintrackService.updateCustomer(editing.id, {
        fullName: editName.trim(),
        mobileNumber: editMobile.trim(),
        city: editCity.trim(),
        status: editStatus,
      });
      await qc.invalidateQueries({ queryKey: ['customers'] });
      await qc.invalidateQueries({ queryKey: ['customer', editing.id] });
      showToast(`Updated customer ${editName.trim()}`);
      setEditing(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to update customer.');
    } finally {
      setSaving(false);
    }
  };

  const data = customersQ.data;

  const handleAddCustomer = () => {
    const prefillMobile = extractMobilePrefill(search);
    if (prefillMobile) {
      navigate(`/customers/new?mobile=${encodeURIComponent(prefillMobile)}`, {
        state: { prefillMobile },
      });
    } else {
      navigate('/customers/new');
    }
  };

  return (
    <div>
      <PageHeader
        title="Customers"
        description="Search and manage all registered customer profiles, linked cards, bank accounts, and KYC status."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Customers' }]}
        actions={
          <button
            type="button"
            onClick={handleAddCustomer}
            className="ft-btn-primary"
          >
            <UserPlus className="h-4 w-4" />
            Add Customer
          </button>
        }
      />

      <div className="ft-card overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row gap-3">
          <SearchBar
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search by Customer ID (FT-1001), mobile number, or name..."
            className="flex-1"
          />
          <div className="flex flex-wrap gap-2">
            <select
              value={kycStatus}
              onChange={(e) => {
                setKycStatus(e.target.value);
                setPage(1);
              }}
              className="ft-select w-auto min-w-[150px]"
            >
              <option value="All">All KYC Statuses</option>
              <option value="Fully Verified">Fully Verified</option>
              <option value="Pending">Has Pending</option>
              <option value="Rejected">Has Rejected</option>
              <option value="Expired">Has Expired</option>
              <option value="Not Submitted">Not Submitted</option>
            </select>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="ft-select w-auto min-w-[130px]"
            >
              <option value="All">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
        </div>

        {/* Table */}
        {customersQ.isLoading ? (
          <LoadingState label="Loading customers..." />
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            title="No customers found"
            description="Try adjusting your search query or filters, or register a new customer."
            action={
              <button type="button" onClick={handleAddCustomer} className="ft-btn-primary">
                <UserPlus className="h-4 w-4" />
                Add Customer
              </button>
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr>
                    <th className="ft-th">
                      <button
                        type="button"
                        onClick={() => handleSort('customerId')}
                        className="inline-flex items-center gap-1 hover:text-slate-900"
                      >
                        Customer ID <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="ft-th">
                      <button
                        type="button"
                        onClick={() => handleSort('name')}
                        className="inline-flex items-center gap-1 hover:text-slate-900"
                      >
                        Customer Name <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="ft-th">Mobile Number</th>
                    <th className="ft-th text-center">
                      <button
                        type="button"
                        onClick={() => handleSort('cards')}
                        className="inline-flex items-center gap-1 hover:text-slate-900"
                      >
                        Cards <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="ft-th text-center">Bank Accts</th>
                    <th className="ft-th">KYC Status</th>
                    <th className="ft-th">
                      <button
                        type="button"
                        onClick={() => handleSort('createdAt')}
                        className="inline-flex items-center gap-1 hover:text-slate-900"
                      >
                        Registered <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="ft-th text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((c) => {
                    const overallKyc =
                      c.aadhaarStatus === 'Verified' && c.panStatus === 'Verified'
                        ? 'Verified'
                        : c.aadhaarStatus === 'Rejected' || c.panStatus === 'Rejected'
                          ? 'Rejected'
                          : c.aadhaarStatus === 'Expired' || c.panStatus === 'Expired'
                            ? 'Expired'
                            : 'Pending';

                    return (
                      <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="ft-td font-mono text-xs font-semibold text-brand-700">
                          <button
                            type="button"
                            onClick={() => navigate(`/customers/${c.id}`)}
                            className="hover:underline"
                          >
                            {c.customerId}
                          </button>
                        </td>
                        <td className="ft-td">
                          <button
                            type="button"
                            onClick={() => navigate(`/customers/${c.id}`)}
                            className="text-left group"
                          >
                            <div className="font-medium text-slate-900 group-hover:text-brand-600">
                              {c.fullName}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {c.city} • {c.status}
                            </div>
                          </button>
                        </td>
                        <td className="ft-td tabular-nums font-medium text-slate-700">
                          {c.mobileNumber}
                        </td>
                        <td className="ft-td text-center tabular-nums font-semibold text-slate-900">
                          {c.cardCount}
                        </td>
                        <td className="ft-td text-center tabular-nums text-slate-700">
                          {c.bankAccountCount}
                        </td>
                        <td className="ft-td">
                          <StatusBadge status={overallKyc} />
                        </td>
                        <td className="ft-td text-xs text-slate-500">{formatDate(c.createdAt)}</td>
                        <td className="ft-td text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => navigate(`/card-charge-lookup?q=${c.customerId}`)}
                              className="ft-btn-ghost p-1.5 text-brand-600 hover:bg-brand-50"
                              title="Quick Card Charge Lookup"
                            >
                              <SearchCheck className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => navigate(`/customers/${c.id}`)}
                              className="ft-btn-ghost p-1.5"
                              title="View Customer Profile"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEdit(c)}
                              className="ft-btn-ghost p-1.5"
                              title="Edit Customer"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination
              page={data.page}
              totalPages={data.totalPages}
              total={data.total}
              pageSize={data.pageSize}
              onPageChange={setPage}
            />
          </>
        )}
      </div>

      {/* Edit Customer Modal */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`Edit Customer — ${editing?.customerId ?? ''}`}
        description="Updates are saved to in-memory demo state."
        size="sm"
      >
        <form onSubmit={saveEdit} className="space-y-4">
          {editError && (
            <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{editError}</span>
            </div>
          )}
          <FormField label="Full Name" required>
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="ft-input"
              required
            />
          </FormField>
          <FormField label="Mobile Number" required>
            <input
              type="text"
              value={editMobile}
              onChange={(e) => setEditMobile(e.target.value)}
              className="ft-input"
              required
            />
          </FormField>
          <FormField label="City" required>
            <input
              type="text"
              value={editCity}
              onChange={(e) => setEditCity(e.target.value)}
              className="ft-input"
              required
            />
          </FormField>
          <FormField label="Account Status" required>
            <select
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value as CustomerStatus)}
              className="ft-select"
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
              <option value="Suspended">Suspended</option>
            </select>
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditing(null)} className="ft-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="ft-btn-primary">
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
