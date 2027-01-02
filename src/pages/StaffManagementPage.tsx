import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Plus, Power, ShieldCheck } from 'lucide-react';
import { fintrackService } from '../services/fintrackService';
import type { StaffMember, StaffRole } from '../types';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { FormField } from '../components/FormControls';
import { LoadingState } from '../components/EmptyState';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { formatDateTime } from '../utils/formatters';

const ROLES: StaffRole[] = ['Super Admin', 'Admin', 'Staff', 'Accounts Staff', 'Auditor'];

const PERMISSION_MATRIX: { module: string; roles: Record<StaffRole, string> }[] = [
  { module: 'Customers & Profiles', roles: { 'Super Admin': 'Full', Admin: 'Full', Staff: 'Create/Edit', 'Accounts Staff': 'View', Auditor: 'View' } },
  { module: 'Card Charge Lookup', roles: { 'Super Admin': 'Full', Admin: 'Full', Staff: 'View', 'Accounts Staff': 'View', Auditor: 'View' } },
  { module: 'Card Rates (Update %)', roles: { 'Super Admin': 'Full', Admin: 'Update', Staff: 'View', 'Accounts Staff': 'View', Auditor: 'View' } },
  { module: 'Transaction Records', roles: { 'Super Admin': 'Full', Admin: 'Full', Staff: 'Create', 'Accounts Staff': 'Create/Verify', Auditor: 'View' } },
  { module: 'KYC Verification', roles: { 'Super Admin': 'Full', Admin: 'Full', Staff: 'Submit', 'Accounts Staff': 'View', Auditor: 'View' } },
  { module: 'Dues & Payments', roles: { 'Super Admin': 'Full', Admin: 'Full', Staff: 'Record', 'Accounts Staff': 'Full', Auditor: 'View' } },
  { module: 'Staff & Audit Logs', roles: { 'Super Admin': 'Full', Admin: 'View', Staff: 'None', 'Accounts Staff': 'None', Auditor: 'Audit View' } },
];

export function StaffManagementPage() {
  const { staff: currentActor } = useAuth();
  const qc = useQueryClient();
  const { showToast } = useToast();

  const isAdmin = currentActor?.role === 'Super Admin' || currentActor?.role === 'Admin';
  const isSuperAdmin = currentActor?.role === 'Super Admin';

  const [addOpen, setAddOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [mobile, setMobile] = useState('');
  const [role, setRole] = useState<StaffRole>('Staff');
  const [dept, setDept] = useState('Customer Desk');
  const [password, setPassword] = useState('');

  const staffQ = useQuery({
    queryKey: ['staff-list'],
    queryFn: () => fintrackService.getStaff(),
  });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await fintrackService.createStaff({
        fullName,
        email,
        username,
        mobileNumber: mobile,
        role,
        department: dept,
        password,
      });
      await qc.invalidateQueries({ queryKey: ['staff-list'] });
      showToast(`Added staff member ${fullName}.`);
      setAddOpen(false);
      setFullName('');
      setEmail('');
      setUsername('');
      setMobile('');
      setPassword('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add staff member.', 'error');
    }
  };

  const handleToggleStatus = async (m: StaffMember) => {
    try {
      const next = m.status === 'Active' ? 'Inactive' : 'Active';
      await fintrackService.updateStaffStatus(m.id, next);
      await qc.invalidateQueries({ queryKey: ['staff-list'] });
      showToast(`${m.fullName} marked as ${next}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update staff status.', 'error');
    }
  };

  const handleRoleChange = async (m: StaffMember, nextRole: StaffRole) => {
    try {
      await fintrackService.updateStaffRole(m.id, nextRole);
      await qc.invalidateQueries({ queryKey: ['staff-list'] });
      showToast(`Updated role for ${m.fullName} to ${nextRole}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update staff role.', 'error');
    }
  };

  const handleInitiateReset = async (m: StaffMember) => {
    try {
      await fintrackService.initiatePasswordReset(m.id);
      await qc.invalidateQueries({ queryKey: ['password-reset-requests'] });
      showToast(`Password reset request initiated for ${m.username}. Approve it in the Admin Dashboard.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to initiate password reset.', 'error');
    }
  };

  const staffList = staffQ.data ?? [];
  const pendingCount = staffList.filter((s) => s.approvalStatus === 'PENDING_APPROVAL' || s.status === 'Pending Approval').length;
  const approvedCount = staffList.filter((s) => s.approvalStatus === 'ACTIVE' || s.status === 'Active').length;
  const rejectedCount = staffList.filter((s) => s.approvalStatus === 'REJECTED' || s.status === 'Rejected').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff Management"
        description="Manage internal staff accounts, role assignments, and module access permissions."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Staff Management' }]}
        actions={
          isSuperAdmin ? (
            <button type="button" onClick={() => setAddOpen(true)} className="ft-btn-primary">
              <Plus className="h-4 w-4" />
              Add Staff Member
            </button>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="ft-card p-4">
          <div className="text-xs font-medium text-slate-500">Pending Requests</div>
          <div className="mt-1 text-2xl font-bold text-amber-600 tabular-nums">{pendingCount}</div>
        </div>
        <div className="ft-card p-4">
          <div className="text-xs font-medium text-slate-500">Approved Staff</div>
          <div className="mt-1 text-2xl font-bold text-emerald-600 tabular-nums">{approvedCount}</div>
        </div>
        <div className="ft-card p-4">
          <div className="text-xs font-medium text-slate-500">Rejected Requests</div>
          <div className="mt-1 text-2xl font-bold text-red-600 tabular-nums">{rejectedCount}</div>
        </div>
      </div>

      <div className="ft-card overflow-hidden">
        {staffQ.isLoading ? (
          <LoadingState label="Loading staff directory..." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="ft-th">Code</th>
                  <th className="ft-th">Staff Member</th>
                  <th className="ft-th">Username</th>
                  <th className="ft-th">Department</th>
                  <th className="ft-th">Role</th>
                  <th className="ft-th">Status</th>
                  <th className="ft-th">Last Login</th>
                  <th className="ft-th text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {staffList.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="ft-td font-mono text-xs font-semibold">{m.staffCode}</td>
                    <td className="ft-td">
                      <div className="font-medium text-slate-900">{m.fullName}</div>
                      <div className="text-[11px] text-slate-500">{m.email}</div>
                    </td>
                    <td className="ft-td font-mono text-xs text-slate-700">{m.username}</td>
                    <td className="ft-td text-xs text-slate-600">{m.department}</td>
                    <td className="ft-td">
                      <select
                        value={m.role}
                        disabled={!isAdmin || m.approvalStatus === 'PENDING_APPROVAL' || m.approvalStatus === 'REJECTED'}
                        onChange={(e) => handleRoleChange(m, e.target.value as StaffRole)}
                        className="rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-800 focus:border-brand-500 focus:outline-none disabled:opacity-50"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>{r}</option>
                        ))}
                      </select>
                    </td>
                    <td className="ft-td"><StatusBadge status={m.status} /></td>
                    <td className="ft-td text-xs text-slate-500">{m.lastLoginAt ? formatDateTime(m.lastLoginAt) : 'Never'}</td>
                    <td className="ft-td text-right">
                      <div className="inline-flex items-center gap-1">
                        {isAdmin && m.status === 'Active' && (
                          <button
                            type="button"
                            onClick={() => handleInitiateReset(m)}
                            className="ft-btn-ghost p-1.5 text-brand-600 hover:text-brand-700"
                            title="Initiate Password Reset"
                          >
                            <KeyRound className="h-4 w-4" />
                          </button>
                        )}
                        {isAdmin && (m.status === 'Active' || m.status === 'Inactive') && (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(m)}
                            className="ft-btn-ghost p-1.5"
                            title={m.status === 'Active' ? 'Deactivate Staff' : 'Activate Staff'}
                          >
                            <Power className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Role Permission Overview */}
      <div className="ft-card overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-brand-600" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Role Permission Overview</h2>
            <p className="text-xs text-slate-500">Reference matrix for ASP.NET Core RBAC enforcement in upcoming phases.</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                <th className="ft-th">Module</th>
                {ROLES.map((r) => (
                  <th key={r} className="ft-th text-center">{r}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PERMISSION_MATRIX.map((row) => (
                <tr key={row.module}>
                  <td className="ft-td font-medium text-slate-800">{row.module}</td>
                  {ROLES.map((r) => (
                    <td key={r} className="ft-td text-center text-xs text-slate-600">
                      {row.roles[r]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Staff Member" description="Create a new internal staff account (demo memory only).">
        <form onSubmit={handleAdd} className="space-y-3.5">
          <FormField label="Full Name" required>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="ft-input" required />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Username" required>
              <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="name.role" className="ft-input font-mono" required />
            </FormField>
            <FormField label="Mobile Number" required>
              <input value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))} maxLength={10} className="ft-input" required />
            </FormField>
          </div>
          <FormField label="Internal Email" required>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="staff@fintrack.internal" className="ft-input" required />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Role" required>
              <select value={role} onChange={(e) => setRole(e.target.value as StaffRole)} className="ft-select">
                {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </FormField>
            <FormField label="Department" required>
              <input value={dept} onChange={(e) => setDept(e.target.value)} className="ft-input" required />
            </FormField>
          </div>
          <FormField label="Initial Password" required>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} placeholder="Min 8 characters" className="ft-input" required />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddOpen(false)} className="ft-btn-secondary">Cancel</button>
            <button type="submit" className="ft-btn-primary">Add Staff</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
