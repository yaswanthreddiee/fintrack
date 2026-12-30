import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, ShieldCheck, AlertCircle, UserCheck } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { authService } from '../services/authService';
import { API_CONFIG } from '../services/apiClient';
import { Modal } from '../components/Modal';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const isMock = API_CONFIG.useMockApi;
  const demoAccounts = authService.getDemoAccounts();

  const [identifier, setIdentifier] = useState(isMock ? 'arvind.admin' : '');
  const [password, setPassword] = useState(isMock ? 'demo1234' : '');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [forgotOpen, setForgotOpen] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login({ identifier, password, rememberMe });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Left branding panel (desktop) */}
      <div className="hidden lg:flex lg:w-[44%] bg-navy-900 text-white flex-col justify-between p-12 relative overflow-hidden">
        <div className="relative z-10">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-600 font-bold text-base">
              FT
            </div>
            <div>
              <div className="text-xl font-bold tracking-tight">FinTrack</div>
              <div className="text-xs text-slate-400">Financial Customer Record Management</div>
            </div>
          </div>

          <h2 className="mt-12 text-3xl font-bold tracking-tight leading-snug">
            Centralized staff console for customer records, card charge rates, and transaction logs.
          </h2>
          <p className="mt-4 text-sm text-slate-300 leading-relaxed max-w-md">
            Look up any customer by ID or mobile number, verify their applicable card charge
            percentage before external processing, and maintain a complete audit-ready record history.
          </p>

          <div className="mt-10 space-y-3 text-sm text-slate-200">
            <div className="flex items-center gap-3">
              <ShieldCheck className="h-5 w-5 text-brand-400 shrink-0" />
              <span>Strictly internal staff access — no customer portal or login</span>
            </div>
            <div className="flex items-center gap-3">
              <Lock className="h-5 w-5 text-brand-400 shrink-0" />
              <span>Record management only — never executes external money transfers</span>
            </div>
          </div>
        </div>

        <div className="relative z-10 border-t border-navy-800 pt-5 text-xs text-slate-400">
          FinTrack Phase 1 • Frontend Prototype with Structured Mock Data
        </div>
      </div>

      {/* Right login form */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-2.5 mb-8">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-white font-bold text-sm">
              FT
            </div>
            <div>
              <div className="text-lg font-bold text-slate-900">FinTrack</div>
              <div className="text-[11px] text-slate-500">Staff-Only Access</div>
            </div>
          </div>

          <div className="ft-card p-6 sm:p-8">
            <div className="mb-6">
              <h1 className="text-xl font-bold text-slate-900">Staff Sign In</h1>
              <p className="mt-1 text-sm text-slate-500">
                Enter your internal staff credentials to access FinTrack.
              </p>
            </div>

            {error && (
              <div className="mb-4 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="identifier" className="ft-label">
                  Email or username
                </label>
                <input
                  id="identifier"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="name@fintrack.internal"
                  className="ft-input"
                  required
                />
              </div>

              <div>
                <label htmlFor="password" className="ft-label">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="ft-input pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <label className="inline-flex items-center gap-2 text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                  />
                  Remember me
                </label>
                <button
                  type="button"
                  onClick={() => setForgotOpen(true)}
                  className="font-medium text-brand-600 hover:text-brand-700"
                >
                  Forgot password?
                </button>
              </div>

              <button type="submit" disabled={loading} className="ft-btn-primary w-full py-2.5">
                {loading ? 'Signing in...' : 'Sign in to FinTrack'}
              </button>
            </form>

            {/* Demo quick select (only shown in offline mock mode) */}
            {isMock && demoAccounts.length > 0 && (
              <div className="mt-6 pt-5 border-t border-slate-200">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
                  Demo Staff Accounts (Click to autofill)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {demoAccounts.slice(0, 4).map((acc) => (
                    <button
                      key={acc.username}
                      type="button"
                      onClick={() => {
                        setIdentifier(acc.username);
                        setPassword('demo1234');
                        setError('');
                      }}
                      className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left hover:border-brand-300 hover:bg-brand-50/50 transition-colors"
                    >
                      <UserCheck className="h-3.5 w-3.5 text-brand-600 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-800 truncate">{acc.username}</div>
                        <div className="text-[10px] text-slate-500 truncate">{acc.role}</div>
                      </div>
                    </button>
                  ))}
                </div>
                <p className="mt-3 text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5">
                  Offline Demo Mode active (`VITE_USE_MOCK_API=true`). Connect ASP.NET Core backend in `.env` for production authentication.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Reset Staff Password"
        description="Staff credentials are managed internally by system administrators."
        size="sm"
      >
        <p className="text-sm text-slate-600 leading-relaxed">
          In this internal FinTrack system, password resets must be requested through your{' '}
          <strong>Super Admin</strong> or IT operations desk.
        </p>
        <p className="mt-3 text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-md p-3">
          <strong>Phase 1 Demo Note:</strong> You can sign in using any listed demo staff username
          (e.g., <code>arvind.admin</code>) with any non-empty password.
        </p>
        <div className="mt-5 flex justify-end">
          <button type="button" onClick={() => setForgotOpen(false)} className="ft-btn-primary">
            Got it
          </button>
        </div>
      </Modal>
    </div>
  );
}
