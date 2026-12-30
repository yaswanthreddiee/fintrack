import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, LogOut, Menu, Search, Shield, UserCheck } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { API_CONFIG } from '../services/apiClient';
import { getInitials } from '../utils/formatters';

interface TopNavbarProps {
  onOpenMobileMenu: () => void;
}

export function TopNavbar({ onOpenMobileMenu }: TopNavbarProps) {
  const { staff, logout } = useAuth();
  const navigate = useNavigate();
  const [quickQuery, setQuickQuery] = useState('');
  const [showNotifs, setShowNotifs] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim();
    if (!q) {
      navigate('/card-charge-lookup');
      return;
    }
    navigate(`/card-charge-lookup?q=${encodeURIComponent(q)}`);
    setQuickQuery('');
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 backdrop-blur px-4 sm:px-6">
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden rounded-md p-2 text-slate-600 hover:bg-slate-100"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Global quick customer lookup bar */}
        <form onSubmit={handleQuickSearch} className="relative flex-1 max-w-md hidden sm:block">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={quickQuery}
            onChange={(e) => setQuickQuery(e.target.value)}
            placeholder="Quick lookup: Customer ID, mobile, or name..."
            className="w-full rounded-md border border-slate-200 bg-slate-50 pl-9 pr-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
        </form>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {API_CONFIG.useMockApi ? (
          <span className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 text-[11px] font-medium text-amber-800">
            <Shield className="h-3 w-3" />
            Demo Mode • Staff Only
          </span>
        ) : (
          <span className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-medium text-emerald-800">
            <Shield className="h-3 w-3" />
            Live API • Staff Only
          </span>
        )}

        {/* Notifications */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowNotifs((v) => !v);
              setShowProfile(false);
            }}
            className="relative rounded-md p-2 text-slate-600 hover:bg-slate-100 transition-colors"
            aria-label="Notifications"
          >
            <Bell className="h-[18px] w-[18px]" />
            <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-brand-600 ring-2 ring-white" />
          </button>

          {showNotifs && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setShowNotifs(false)} />
              <div className="absolute right-0 mt-2 w-80 rounded-lg border border-slate-200 bg-white shadow-dropdown z-20 p-3">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                  <span className="text-xs font-semibold text-slate-900">Notifications</span>
                  <span className="text-[11px] text-slate-500">3 recent</span>
                </div>
                <ul className="space-y-2.5 text-xs">
                  <li className="rounded-md bg-slate-50 p-2">
                    <p className="font-medium text-slate-800">Pending KYC Reviews</p>
                    <p className="text-slate-500 mt-0.5">Suresh Reddy, Vikram Patel, and others have pending document reviews.</p>
                  </li>
                  <li className="rounded-md bg-slate-50 p-2">
                    <p className="font-medium text-slate-800">Overdue Customer Dues</p>
                    <p className="text-slate-500 mt-0.5">2 due records are past their due date and require follow-up.</p>
                  </li>
                  <li className="rounded-md bg-slate-50 p-2">
                    <p className="font-medium text-slate-800">Card Rate History Active</p>
                    <p className="text-slate-500 mt-0.5">All historical card charge percentages are preserved on update.</p>
                  </li>
                </ul>
              </div>
            </>
          )}
        </div>

        {/* Profile dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowProfile((v) => !v);
              setShowNotifs(false);
            }}
            className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-slate-100 transition-colors"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-navy-900 text-white text-xs font-semibold shrink-0">
              {getInitials(staff?.fullName || 'Staff User')}
            </div>
            <div className="hidden sm:block text-left leading-tight">
              <div className="text-xs font-semibold text-slate-900">{staff?.fullName}</div>
              <div className="text-[11px] text-slate-500">{staff?.role}</div>
            </div>
          </button>

          {showProfile && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setShowProfile(false)} />
              <div className="absolute right-0 mt-2 w-60 rounded-lg border border-slate-200 bg-white shadow-dropdown z-20 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70">
                  <p className="text-xs font-semibold text-slate-900">{staff?.fullName}</p>
                  <p className="text-[11px] text-slate-500 truncate">{staff?.email}</p>
                  <div className="mt-1.5 inline-flex items-center gap-1 rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-medium text-brand-700">
                    <UserCheck className="h-3 w-3" />
                    {staff?.role} • {staff?.staffCode}
                  </div>
                </div>
                <div className="p-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowProfile(false);
                      navigate('/settings');
                    }}
                    className="w-full text-left rounded-md px-3 py-2 text-xs text-slate-700 hover:bg-slate-100"
                  >
                    Account Settings
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign out
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
