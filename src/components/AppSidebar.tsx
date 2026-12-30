import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  SearchCheck,
  CreditCard,
  Landmark,
  ReceiptText,
  ShieldCheck,
  WalletCards,
  BarChart3,
  UserCog,
  ScrollText,
  Settings,
  X,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { cn } from '../utils/formatters';

export interface NavItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
  badge?: string;
}

const PRIMARY_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard },
  { label: 'Card Charge Lookup', to: '/card-charge-lookup', icon: SearchCheck, badge: 'Quick' },
  { label: 'Customers', to: '/customers', icon: Users },
  { label: 'Cards Management', to: '/cards', icon: CreditCard },
  { label: 'Bank Accounts', to: '/bank-accounts', icon: Landmark },
  { label: 'Transactions', to: '/transactions', icon: ReceiptText },
  { label: 'KYC Management', to: '/kyc', icon: ShieldCheck },
  { label: 'Dues & Payments', to: '/dues', icon: WalletCards },
  { label: 'Reports', to: '/reports', icon: BarChart3 },
];

const ADMIN_NAV: NavItem[] = [
  { label: 'Staff Management', to: '/staff', icon: UserCog },
  { label: 'Audit Logs', to: '/audit-logs', icon: ScrollText },
  { label: 'Settings', to: '/settings', icon: Settings },
];

interface AppSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function AppSidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: AppSidebarProps) {
  const renderNavGroup = (title: string, items: NavItem[]) => (
    <div className="mb-5">
      {!collapsed && (
        <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
          {title}
        </p>
      )}
      <ul className="space-y-0.5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.to}>
              <NavLink
                to={item.to}
                end={item.to === '/'}
                onClick={onCloseMobile}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-md px-3 py-2 text-[13px] font-medium transition-colors',
                    collapsed && 'justify-center px-2',
                    isActive
                      ? 'bg-brand-600 text-white shadow-sm'
                      : 'text-slate-300 hover:bg-navy-800 hover:text-white'
                  )
                }
              >
                <Icon className="h-[17px] w-[17px] shrink-0" />
                {!collapsed && (
                  <>
                    <span className="truncate flex-1">{item.label}</span>
                    {item.badge && (
                      <span className="rounded bg-brand-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-brand-200 border border-brand-400/20">
                        {item.badge}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            </li>
          );
        })}
      </ul>
    </div>
  );

  const sidebarContent = (
    <div className="flex h-full flex-col bg-navy-900 text-white">
      {/* Brand header */}
      <div
        className={cn(
          'flex h-16 items-center border-b border-navy-800 px-4',
          collapsed ? 'justify-center px-2' : 'justify-between'
        )}
      >
        <NavLink to="/" className="flex items-center gap-2.5 min-w-0" onClick={onCloseMobile}>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white font-bold text-sm shrink-0 shadow-sm">
            FT
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="text-[15px] font-bold tracking-tight text-white leading-tight">
                FinTrack
              </div>
              <div className="text-[10px] font-medium text-slate-400 truncate">
                Staff Record Console
              </div>
            </div>
          )}
        </NavLink>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden rounded-md p-1 text-slate-400 hover:bg-navy-800 hover:text-white"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation items */}
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {renderNavGroup('Operations', PRIMARY_NAV)}
        {renderNavGroup('Administration', ADMIN_NAV)}
      </nav>

      {/* Footer collapse button (desktop) */}
      <div className="border-t border-navy-800 p-3 hidden lg:block">
        <button
          type="button"
          onClick={onToggleCollapse}
          className={cn(
            'flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-xs font-medium text-slate-400 hover:bg-navy-800 hover:text-white transition-colors',
            collapsed && 'justify-center px-2'
          )}
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <>
              <PanelLeftClose className="h-4 w-4" />
              <span>Collapse sidebar</span>
            </>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside
        className={cn(
          'hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block transition-[width] duration-200 border-r border-navy-800',
          collapsed ? 'lg:w-[70px]' : 'lg:w-[250px]'
        )}
      >
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="fixed inset-0 bg-slate-900/60" onClick={onCloseMobile} />
          <aside className="fixed inset-y-0 left-0 w-[260px] max-w-[85vw] shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
