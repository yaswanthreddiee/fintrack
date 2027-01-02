import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, KeyRound, ShieldCheck, UserPlus, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { fintrackService } from '../services/fintrackService';
import type { PasswordResetRequest, StaffMember, StaffRole } from '../types';
import { StatusBadge } from './StatusBadge';
import { Modal } from './Modal';
import { FormField } from './FormControls';
import { formatDateTime } from '../utils/formatters';

type ApprovalRole = Exclude<StaffRole, 'Super Admin'>;

export function AdminApprovalsPanel() {
  const { staff } = useAuth();
  const { showToast } = useToast();
  const qc = useQueryClient();

  const isAdmin = staff?.role === 'Super Admin' || staff?.role === 'Admin';
  const isSuperAdmin = staff?.role === 'Super Admin';

  const [approveTarget, setApproveTarget] = useState<StaffMember | null>(null);
  const [approveRole, setApproveRole] = useState<ApprovalRole>('Staff');
  const [approveDept, setApproveDept] = useState('Operations');

  const [rejectStaffTarget, setRejectStaffTarget] = useState<StaffMember | null>(null);
  const [rejectResetTarget, setRejectResetTarget] = useState<PasswordResetRequest | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const staffQ = useQuery({
    queryKey: ['staff-list'],
    queryFn: () => fintrackService.getStaff(),
    enabled: isAdmin,
  });

  const resetQ = useQuery({
    queryKey: ['password-reset-requests'],
    queryFn: () => fintrackService.getPasswordResetRequests(),
    enabled: isAdmin,
  });

  if (!isAdmin) return null;

  const allStaff = staffQ.data ?? [];
  const staffRequests = allStaff.filter(
    (s) => s.approvalStatus === 'PENDING_APPROVAL' || s.status === 'Pending Approval'
  );
  const resetRequests = resetQ.data ?? [];
  const pendingResets = resetRequests.filter((r) => r.requestStatus === 'PENDING_APPROVAL');

  const availableRoles: ApprovalRole[] = isSuperAdmin
    ? ['Admin', 'Staff', 'Accounts Staff', 'Auditor']
    : ['Staff', 'Accounts Staff', 'Auditor'];

  const handleApproveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveTarget) return;
    setSubmitting(true);
    try {
      await fintrackService.approveStaff(approveTarget.id, {
        role: approveRole,
        department: approveDept,
      });
      await qc.invalidateQueries({ queryKey: ['staff-list'] });
      await qc.invalidateQueries({ queryKey: ['audit-recent'] });
      showToast(`Approved ${approveTarget.fullName} as ${approveRole}.`);
      setApproveTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to approve staff registration.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRejectStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectStaffTarget) return;
    setSubmitting(true);
    try {
      await fintrackService.rejectStaff(rejectStaffTarget.id, rejectReason);
      await qc.invalidateQueries({ queryKey: ['staff-list'] });
      await qc.invalidateQueries({ queryKey: ['audit-recent'] });
      showToast(`Rejected registration for ${rejectStaffTarget.fullName}.`);
      setRejectStaffTarget(null);
      setRejectReason('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to reject staff registration.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveReset = async (req: PasswordResetRequest) => {
    setSubmitting(true);
    try {
      const res = await fintrackService.approvePasswordReset(req.id);
      await qc.invalidateQueries({ queryKey: ['password-reset-requests'] });
      await qc.invalidateQueries({ queryKey: ['audit-recent'] });
      showToast(
        res.emailDelivered
          ? `Approved reset for ${req.username}. ${res.emailMessage}`
          : `Approved reset for ${req.username}. ${res.emailMessage}`,
        res.emailDelivered ? 'success' : 'info'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to approve password reset.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRejectReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectResetTarget) return;
    setSubmitting(true);
    try {
      await fintrackService.rejectPasswordReset(rejectResetTarget.id, rejectReason);
      await qc.invalidateQueries({ queryKey: ['password-reset-requests'] });
      await qc.invalidateQueries({ queryKey: ['audit-recent'] });
      showToast(`Rejected password reset request for ${rejectResetTarget.username}.`);
      setRejectResetTarget(null);
      setRejectReason('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to reject password reset.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5 mt-5">
      {/* Staff Registration Requests */}
      <div className="ft-card overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-brand-600" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Staff Registration Requests</h2>
              <p className="text-xs text-slate-500">
                Review pending staff signups and assign authorized roles before granting access.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
            {staffRequests.length} Pending
          </span>
        </div>

        {staffRequests.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-slate-500">
            No pending staff registration requests.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="ft-th">Full Name</th>
                  <th className="ft-th">Username</th>
                  <th className="ft-th">Email</th>
                  <th className="ft-th">Mobile Number</th>
                  <th className="ft-th">Registration Date</th>
                  <th className="ft-th">Current Status</th>
                  <th className="ft-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {staffRequests.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="ft-td font-medium text-slate-900">{m.fullName}</td>
                    <td className="ft-td font-mono text-xs text-slate-700">{m.username}</td>
                    <td className="ft-td text-xs text-slate-600">{m.email}</td>
                    <td className="ft-td text-xs text-slate-600 tabular-nums">{m.mobileNumber}</td>
                    <td className="ft-td text-xs text-slate-500">{formatDateTime(m.createdAt)}</td>
                    <td className="ft-td">
                      <StatusBadge status={m.approvalStatus || m.status} />
                    </td>
                    <td className="ft-td text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setApproveTarget(m);
                            setApproveRole('Staff');
                            setApproveDept('Operations');
                          }}
                          className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                        >
                          <Check className="h-3.5 w-3.5" />
                          APPROVE
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectStaffTarget(m);
                            setRejectReason('');
                          }}
                          className="inline-flex items-center gap-1 rounded bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700"
                        >
                          <X className="h-3.5 w-3.5" />
                          REJECT
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Password Reset Requests */}
      <div className="ft-card overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-brand-600" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Password Reset Requests</h2>
              <p className="text-xs text-slate-500">
                Approve or reject staff password reset requests. Approved requests issue a 15-minute single-use link.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
            {pendingResets.length} Pending
          </span>
        </div>

        {resetRequests.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-slate-500">
            No password reset requests recorded.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="ft-th">Staff Name</th>
                  <th className="ft-th">Username</th>
                  <th className="ft-th">Official Email</th>
                  <th className="ft-th">Request Date</th>
                  <th className="ft-th">Request Status</th>
                  <th className="ft-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {resetRequests.slice(0, 20).map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="ft-td font-medium text-slate-900">{r.staffName}</td>
                    <td className="ft-td font-mono text-xs text-slate-700">{r.username}</td>
                    <td className="ft-td text-xs text-slate-600">{r.email}</td>
                    <td className="ft-td text-xs text-slate-500">{formatDateTime(r.createdAt)}</td>
                    <td className="ft-td">
                      <StatusBadge status={r.requestStatus} />
                    </td>
                    <td className="ft-td text-right">
                      {r.requestStatus === 'PENDING_APPROVAL' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleApproveReset(r)}
                            className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <Check className="h-3.5 w-3.5" />
                            APPROVE
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => {
                              setRejectResetTarget(r);
                              setRejectReason('');
                            }}
                            className="inline-flex items-center gap-1 rounded bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                          >
                            <X className="h-3.5 w-3.5" />
                            REJECT
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">
                          {r.reviewedByName ? `By ${r.reviewedByName}` : 'Reviewed'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Approve Staff Modal */}
      <Modal
        open={Boolean(approveTarget)}
        onClose={() => setApproveTarget(null)}
        title="Approve Staff Registration"
        description={approveTarget ? `Assign an authorized role for ${approveTarget.fullName} (${approveTarget.username}).` : ''}
        size="sm"
      >
        <form onSubmit={handleApproveStaff} className="space-y-4">
          <FormField label="Authorized Role" required>
            <select
              value={approveRole}
              onChange={(e) => setApproveRole(e.target.value as ApprovalRole)}
              className="ft-select"
            >
              {availableRoles.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </FormField>
          {!isSuperAdmin && (
            <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-brand-600" />
              Only a Super Admin can assign the Admin role.
            </p>
          )}
          <FormField label="Department">
            <input
              value={approveDept}
              onChange={(e) => setApproveDept(e.target.value)}
              className="ft-input"
              placeholder="Operations"
            />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setApproveTarget(null)} className="ft-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="ft-btn-primary">
              {submitting ? 'Approving...' : 'Confirm Approval'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reject Staff Modal */}
      <Modal
        open={Boolean(rejectStaffTarget)}
        onClose={() => setRejectStaffTarget(null)}
        title="Reject Staff Registration"
        description={rejectStaffTarget ? `Reject registration for ${rejectStaffTarget.fullName} (${rejectStaffTarget.username}).` : ''}
        size="sm"
      >
        <form onSubmit={handleRejectStaff} className="space-y-4">
          <FormField label="Internal Rejection Reason (Optional)">
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={3}
              className="ft-input"
              placeholder="Reason for rejection (stored for internal audit)"
            />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRejectStaffTarget(null)} className="ft-btn-secondary">
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
            >
              {submitting ? 'Rejecting...' : 'Confirm Reject'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reject Password Reset Modal */}
      <Modal
        open={Boolean(rejectResetTarget)}
        onClose={() => setRejectResetTarget(null)}
        title="Reject Password Reset Request"
        description={rejectResetTarget ? `Reject password reset for ${rejectResetTarget.staffName} (${rejectResetTarget.username}).` : ''}
        size="sm"
      >
        <form onSubmit={handleRejectReset} className="space-y-4">
          <FormField label="Internal Rejection Reason (Optional)">
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={3}
              className="ft-input"
              placeholder="Reason for rejection (stored for internal audit)"
            />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRejectResetTarget(null)} className="ft-btn-secondary">
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
            >
              {submitting ? 'Rejecting...' : 'Confirm Reject'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
