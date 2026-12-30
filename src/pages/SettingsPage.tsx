import { useState } from 'react';
import { Save, Server, Shield } from 'lucide-react';
import { PageHeader } from '../components/PageHeader';
import { FormField } from '../components/FormControls';
import { API_CONFIG } from '../services/apiClient';
import { useToast } from '../hooks/useToast';

export function SettingsPage() {
  const { showToast } = useToast();
  const [orgName, setOrgName] = useState('FinTrack Operations');
  const [customerPrefix, setCustomerPrefix] = useState('FT-');
  const [defaultCurrency, setDefaultCurrency] = useState('INR (₹)');
  const [sessionTimeout, setSessionTimeout] = useState('30');
  const [maskDigits, setMaskDigits] = useState('4');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    showToast('Settings saved for this demo session (not permanently persisted).', 'info');
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <PageHeader
        title="Settings"
        description="System configuration, masking rules, and API integration readiness settings."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Settings' }]}
      />

      <form onSubmit={handleSave} className="ft-card p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 pb-2 border-b border-slate-100">
          Organization & Record Defaults
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Workspace Display Name">
            <input value={orgName} onChange={(e) => setOrgName(e.target.value)} className="ft-input" />
          </FormField>
          <FormField label="Customer ID Prefix">
            <input value={customerPrefix} onChange={(e) => setCustomerPrefix(e.target.value)} className="ft-input font-mono" />
          </FormField>
          <FormField label="Display Currency">
            <select value={defaultCurrency} onChange={(e) => setDefaultCurrency(e.target.value)} className="ft-select">
              <option>INR (₹)</option>
            </select>
          </FormField>
          <FormField label="Idle Session Timeout (Minutes)">
            <input type="number" min="5" max="120" value={sessionTimeout} onChange={(e) => setSessionTimeout(e.target.value)} className="ft-input tabular-nums" />
          </FormField>
        </div>
        <div className="flex justify-end pt-2">
          <button type="submit" className="ft-btn-primary">
            <Save className="h-4 w-4" />
            Save Preferences
          </button>
        </div>
      </form>

      <div className="ft-card p-5">
        <div className="flex items-center gap-2 pb-2 mb-3 border-b border-slate-100">
          <Shield className="h-4 w-4 text-brand-600" />
          <h2 className="text-sm font-semibold text-slate-900">Data Masking & Security Policy</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="rounded-md bg-slate-50 border border-slate-200 p-3">
            <div className="font-semibold text-slate-800">Card Data Storage</div>
            <p className="mt-1 text-slate-600">
              Only the last {maskDigits} digits are displayed and stored. CVV, PIN, and OTP fields
              are strictly prohibited in all forms and API contracts.
            </p>
          </div>
          <div className="rounded-md bg-slate-50 border border-slate-200 p-3">
            <div className="font-semibold text-slate-800">Customer Access Policy</div>
            <p className="mt-1 text-slate-600">
              Staff-only system. Customers have no login accounts, portals, or direct access to
              FinTrack.
            </p>
          </div>
        </div>
      </div>

      <div className="ft-card p-5">
        <div className="flex items-center gap-2 pb-2 mb-3 border-b border-slate-100">
          <Server className="h-4 w-4 text-brand-600" />
          <h2 className="text-sm font-semibold text-slate-900">Backend API Integration Readiness</h2>
        </div>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded bg-slate-50 p-3 border border-slate-200">
            <dt className="text-slate-500">Current Data Mode</dt>
            <dd className="font-semibold text-amber-700 mt-0.5">
              {API_CONFIG.useMockApi ? 'Mock Service Layer (In-Memory Demo)' : 'Live ASP.NET Core API'}
            </dd>
          </div>
          <div className="rounded bg-slate-50 p-3 border border-slate-200">
            <dt className="text-slate-500">Target API Base URL</dt>
            <dd className="font-mono font-medium text-slate-800 mt-0.5">{API_CONFIG.baseUrl}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
