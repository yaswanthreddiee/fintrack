import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { authService } from '../services/authService';

export function RegisterPage() {
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');

    if (password.length < 8 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
      setError('Password must be at least 8 characters and include uppercase, lowercase, and a number.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!/^\d{10}$/.test(mobileNumber)) {
      setError('Mobile number must be exactly 10 digits.');
      return;
    }

    setLoading(true);
    try {
      const res = await authService.register({
        fullName: fullName.trim(),
        username: username.trim().toLowerCase(),
        email: email.trim().toLowerCase(),
        mobileNumber: mobileNumber.trim(),
        password,
        confirmPassword,
      });
      setSuccessMessage(res.message);
      setFullName('');
      setUsername('');
      setEmail('');
      setMobileNumber('');
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit registration.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50">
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
            Admin-controlled staff onboarding and role governance.
          </h2>
          <p className="mt-4 text-sm text-slate-300 leading-relaxed max-w-md">
            Submit your staff registration details below. An Administrator or Super Admin will
            review your request and assign your authorized role before your account becomes active.
          </p>

          <div className="mt-10 space-y-3 text-sm text-slate-200">
            <div className="flex items-center gap-3">
              <ShieldCheck className="h-5 w-5 text-brand-400 shrink-0" />
              <span>All new staff accounts require explicit Admin approval</span>
            </div>
            <div className="flex items-center gap-3">
              <Lock className="h-5 w-5 text-brand-400 shrink-0" />
              <span>Role assignments are strictly controlled by Administrators</span>
            </div>
          </div>
        </div>

        <div className="relative z-10 border-t border-navy-800 pt-5 text-xs text-slate-400">
          FinTrack • Internal Staff Access Request
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="ft-card p-6 sm:p-8">
            <div className="mb-5">
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-700 mb-3"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Staff Sign In
              </Link>
              <h1 className="text-xl font-bold text-slate-900">Create Staff Account</h1>
              <p className="mt-1 text-sm text-slate-500">
                Submit your details for Admin approval.
              </p>
            </div>

            {error && (
              <div className="mb-4 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {successMessage ? (
              <div className="space-y-4">
                <div className="flex items-start gap-2.5 rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{successMessage}</span>
                </div>
                <Link to="/login" className="ft-btn-primary w-full justify-center py-2.5">
                  Return to Sign In
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3.5">
                <div>
                  <label htmlFor="reg-fullname" className="ft-label">
                    Full Name
                  </label>
                  <input
                    id="reg-fullname"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter your full name"
                    className="ft-input"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="reg-username" className="ft-label">
                      Username
                    </label>
                    <input
                      id="reg-username"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="first.last"
                      className="ft-input font-mono"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-mobile" className="ft-label">
                      Mobile Number
                    </label>
                    <input
                      id="reg-mobile"
                      type="tel"
                      value={mobileNumber}
                      onChange={(e) => setMobileNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="10-digit number"
                      maxLength={10}
                      className="ft-input"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-email" className="ft-label">
                    Official Email
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@fintrack.internal"
                    className="ft-input"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="reg-password" className="ft-label">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="reg-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min 8 chars, upper, lower & number"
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

                <div>
                  <label htmlFor="reg-confirm" className="ft-label">
                    Confirm Password
                  </label>
                  <input
                    id="reg-confirm"
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className="ft-input"
                    required
                  />
                </div>

                <button type="submit" disabled={loading} className="ft-btn-primary w-full py-2.5 mt-2">
                  {loading ? 'Submitting Registration...' : 'Submit Registration'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
