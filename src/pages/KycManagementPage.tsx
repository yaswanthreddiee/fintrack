import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, Pencil } from 'lucide-react';
import { fintrackService } from '../services/fintrackService';
import type { KycRecord, KycVerificationMethod, KycVerificationStatus } from '../types';
import { PageHeader } from '../components/PageHeader';
import { SearchBar, FormField } from '../components/FormControls';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { LoadingState, EmptyState } from '../components/EmptyState';
import { useToast } from '../hooks/useToast';
import { formatDate } from '../utils/formatters';

export function KycManagementPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('All');
  const [docType, setDocType] = useState('All');

  const [editing, setEditing] = useState<KycRecord | null>(null);
  const [nextStatus, setNextStatus] = useState<KycVerificationStatus>('Verified');
  const [method, setMethod] = useState<KycVerificationMethod>('Manual Document Check');
  const [refNo, setRefNo] = useState('');
  const [remarks, setRemarks] = useState('');

  const kycQ = useQuery({
    queryKey: ['kyc-records', { search, status, docType }],
    queryFn: () => fintrackService.getKycRecords({ search, status, documentType: docType }),
  });

  const openEdit = (k: KycRecord) => {
    setEditing(k);
    setNextStatus(k.status);
    setMethod(k.verificationMethod);
    setRefNo(k.verificationReference || '');
    setRemarks(k.remarks || '');
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      await fintrackService.updateKycStatus(editing.id, {
        status: nextStatus,
        verificationMethod: method,
        verificationReference: refNo,
        remarks,
      });
      await qc.invalidateQueries({ queryKey: ['kyc-records'] });
      await qc.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      showToast(`Updated ${editing.documentType} KYC status for ${editing.customerName}.`);
      setEditing(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update KYC record.', 'error');
    }
  };

  const records = kycQ.data ?? [];

  return (
    <div>
      <PageHeader
        title="KYC Management"
        description="Track Aadhaar and PAN document records separately. Internal manual review statuses only."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'KYC Management' }]}
      />

      <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
        <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
        <span>
          <strong>Compliance Notice:</strong> Statuses recorded here reflect internal staff document
          inspection only and do <strong>not</strong> represent official government API verification.
          Only fictional masked references are displayed in this prototype.
        </span>
      </div>

      <div className="ft-card overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row gap-3">
          <SearchBar value={search} onChange={setSearch} placeholder="Search customer, KYC ID, or masked reference..." className="flex-1" />
          <div className="flex gap-2">
            <select value={docType} onChange={(e) => setDocType(e.target.value)} className="ft-select w-auto">
              <option value="All">All Documents</option>
              <option value="Aadhaar">Aadhaar</option>
              <option value="PAN">PAN</option>
            </select>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="ft-select w-auto">
              <option value="All">All Statuses</option>
              <option value="Not Submitted">Not Submitted</option>
              <option value="Pending">Pending</option>
              <option value="Verified">Verified</option>
              <option value="Rejected">Rejected</option>
              <option value="Expired">Expired</option>
            </select>
          </div>
        </div>

        {kycQ.isLoading ? (
          <LoadingState label="Loading KYC records..." />
        ) : records.length === 0 ? (
          <EmptyState title="No KYC records match your filters" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="ft-th">KYC ID</th>
                  <th className="ft-th">Customer</th>
                  <th className="ft-th">Document</th>
                  <th className="ft-th">Masked Ref</th>
                  <th className="ft-th">Status</th>
                  <th className="ft-th">Method</th>
                  <th className="ft-th">Verified Date</th>
                  <th className="ft-th">Verifying Staff</th>
                  <th className="ft-th text-right">Update</th>
                </tr>
              </thead>
              <tbody>
                {records.map((k) => (
                  <tr key={k.id} className="hover:bg-slate-50/70">
                    <td className="ft-td font-mono text-xs font-semibold text-slate-900">{k.kycId}</td>
                    <td className="ft-td">
                      <button type="button" onClick={() => navigate(`/customers/${k.customerId}`)} className="text-left hover:text-brand-600">
                        <div className="font-medium text-slate-900">{k.customerName}</div>
                        <div className="text-[11px] font-mono text-slate-500">{k.customerCode}</div>
                      </button>
                    </td>
                    <td className="ft-td text-xs font-medium">{k.documentType}</td>
                    <td className="ft-td font-mono text-xs text-slate-600">{k.maskedReference}</td>
                    <td className="ft-td"><StatusBadge status={k.status} /></td>
                    <td className="ft-td text-xs text-slate-600">{k.verificationMethod}</td>
                    <td className="ft-td text-xs text-slate-600">{formatDate(k.verificationDate)}</td>
                    <td className="ft-td text-xs text-slate-600">{k.verifiedByStaffName || '—'}</td>
                    <td className="ft-td text-right">
                      <button type="button" onClick={() => openEdit(k)} className="ft-btn-ghost p-1.5 text-brand-600 hover:bg-brand-50" title="Update KYC Status">
                        <Pencil className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={`Update ${editing?.documentType ?? ''} KYC — ${editing?.customerName ?? ''}`} size="sm">
        <form onSubmit={saveEdit} className="space-y-3.5">
          <FormField label="Verification Status" required>
            <select value={nextStatus} onChange={(e) => setNextStatus(e.target.value as KycVerificationStatus)} className="ft-select">
              <option value="Not Submitted">Not Submitted</option>
              <option value="Pending">Pending</option>
              <option value="Verified">Verified (Manual Internal Review)</option>
              <option value="Rejected">Rejected</option>
              <option value="Expired">Expired</option>
            </select>
          </FormField>
          <FormField label="Verification Method" required>
            <select value={method} onChange={(e) => setMethod(e.target.value as KycVerificationMethod)} className="ft-select">
              <option value="Manual Document Check">Manual Document Check</option>
              <option value="In-Person Verification">In-Person Verification</option>
              <option value="Copy Uploaded (Pending Review)">Copy Uploaded (Pending Review)</option>
              <option value="Not Verified">Not Verified</option>
            </select>
          </FormField>
          <FormField label="Internal Reference Number">
            <input value={refNo} onChange={(e) => setRefNo(e.target.value)} placeholder="e.g., REF-AAD-202699" className="ft-input font-mono" />
          </FormField>
          <FormField label="Remarks">
            <textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} className="ft-input" />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditing(null)} className="ft-btn-secondary">Cancel</button>
            <button type="submit" className="ft-btn-primary">Save Status</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
