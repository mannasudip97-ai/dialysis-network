import React, { useState } from 'react';
import {
  Activity,
  Building2,
  ClipboardPlus,
  Cpu,
  FileBarChart2,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ReceiptIndianRupee,
  ShieldCheck,
  UserCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { DialysisUnit, PageId, UserRole } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface NavItem {
  id: PageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  iconColor: string;
  badgeCount?: number;
  adminOnly?: boolean;
}

interface AppShellProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  activeRole: UserRole | null;
  units: DialysisUnit[];
  assignedUnitId: string;
  isUnitApproved: boolean;
  userName: string;
  userEmail?: string | null;
  stockAlertsCount: number;
  pendingApprovalsCount?: number;
  onOpenApprovals?: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

const PAGE_TITLES: Record<PageId, string> = {
  login: 'Operator Sign In',
  dashboard: 'Central Dashboard',
  hospitals: 'Partner Hospital Management',
  units: 'Dialysis Unit Management',
  patients: 'Unit Patient Registration',
  machines: 'Machine Management',
  staff: 'Staff Management',
  billing: 'Billing Dashboard',
  inventory: 'Inventory Dashboard',
  reports: 'Reports',
  roles: 'Role Management (Demo)',
};

const ROLE_NOTES: Record<UserRole, string> = {
  Admin: 'Full Network & Partner Hospital Access',
  Accountant: 'Scoped strictly to Admin-approved unit details',
  'Unit Manager': 'Scoped strictly to Admin-approved unit details',
};

export const AppShell: React.FC<AppShellProps> = ({
  activePage,
  onNavigate,
  activeRole,
  units,
  assignedUnitId,
  isUnitApproved,
  userName,
  userEmail,
  stockAlertsCount,
  pendingApprovalsCount = 0,
  onOpenApprovals,
  onSignOut,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isAdmin = activeRole === 'Admin';
  const assignedUnit =
    !isAdmin && isUnitApproved ? units.find((u) => u.id === assignedUnitId) : undefined;

  const allNavItems: NavItem[] = [
    { id: 'dashboard', label: 'Central Dashboard', icon: LayoutDashboard, iconColor: 'text-amber-300' },
    {
      id: 'hospitals',
      label: 'Partner Hospitals',
      icon: Building2,
      iconColor: 'text-orange-300',
      adminOnly: true,
    },
    { id: 'units', label: 'Dialysis Units', icon: Activity, iconColor: 'text-teal-300' },
    { id: 'patients', label: 'Patient Registration', icon: ClipboardPlus, iconColor: 'text-pink-300' },
    { id: 'machines', label: 'Machine Registry', icon: Cpu, iconColor: 'text-cyan-300' },
    {
      id: 'staff',
      label: 'Staff Directory',
      icon: Users,
      iconColor: 'text-fuchsia-300',
      badgeCount: isAdmin ? pendingApprovalsCount : undefined,
    },
    { id: 'billing', label: 'Billing Dashboard', icon: ReceiptIndianRupee, iconColor: 'text-emerald-300' },
    {
      id: 'inventory',
      label: 'Inventory Alerts',
      icon: Package,
      iconColor: 'text-yellow-300',
      badgeCount: stockAlertsCount,
    },
    { id: 'reports', label: 'Reports', icon: FileBarChart2, iconColor: 'text-rose-300' },
    { id: 'roles', label: 'Role Management', icon: UserCog, iconColor: 'text-violet-300' },
  ];

  const navItems =
    activeRole && (isAdmin || isUnitApproved)
      ? allNavItems.filter((item) => !item.adminOnly || isAdmin)
      : [];

  const handleNavClick = (page: PageId) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between bg-gradient-to-b from-[#042F2E] via-[#064E3B] to-[#0B2B36] text-white">
      <div>
        {/* Brand Block */}
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-orange-500 via-rose-500 to-pink-600 text-white shadow-sm">
            <Activity className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="font-display truncate text-sm font-bold tracking-tight text-white">
              SR Kidney Care
            </p>
            <p className="truncate text-xs text-teal-200/85">
              {isAdmin ? 'Partner Network Console' : assignedUnit?.unitCode || 'Operator Console'}
            </p>
          </div>
        </div>

        {/* Verified Session Scope Summary (Read-only, server-assigned) */}
        <div className="space-y-2.5 border-b border-white/10 bg-white/5 px-4 py-3.5">
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-amber-200">
              Verified Access Role
            </p>
            <p className="mt-0.5 text-sm font-bold text-white">
              {activeRole || 'Pending Role Assignment'}
            </p>
            {userEmail && (
              <p className="mt-0.5 truncate font-mono text-[11px] text-teal-100/80">
                {userEmail}
              </p>
            )}
          </div>

          {!isAdmin && (
            <div
              className={`rounded-lg border px-2.5 py-2 ${
                assignedUnit
                  ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-100'
                  : 'border-amber-400/35 bg-amber-500/15 text-amber-100'
              }`}
            >
              <p className="text-[10px] font-semibold tracking-wide opacity-80">
                Admin-Approved Unit Scope
              </p>
              <p className="mt-0.5 font-mono text-xs font-bold">
                {assignedUnit ? assignedUnit.unitCode : 'Pending Approval'}
              </p>
              <p className="mt-0.5 text-[10px] leading-snug opacity-80">
                {assignedUnit
                  ? `${assignedUnit.unitName} · Other units hidden`
                  : 'Waiting for Admin role & unit approval'}
              </p>
            </div>
          )}

          <p className="text-[11px] leading-snug text-teal-100/75">
            {activeRole
              ? ROLE_NOTES[activeRole]
              : 'Roles cannot be assigned from client-side code.'}
          </p>
        </div>

        {/* Navigation Links */}
        {navItems.length > 0 && (
          <nav aria-label="Primary Sidebar Navigation" className="space-y-1 px-3 py-4">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`flex min-h-[40px] w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-amber-300 ${
                    isActive
                      ? 'bg-gradient-to-r from-orange-500 via-rose-500 to-fuchsia-600 text-white shadow-md'
                      : 'text-teal-50/90 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${
                        isActive ? 'bg-white/20 text-white' : 'bg-white/8'
                      }`}
                    >
                      <Icon
                        className={`h-3.5 w-3.5 ${isActive ? 'text-white' : item.iconColor}`}
                        aria-hidden="true"
                      />
                    </span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                    <span className="tabular-nums rounded bg-amber-400/25 px-1.5 py-0.5 text-xs font-semibold text-amber-100">
                      {item.badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        )}
      </div>

      {/* Bottom Notice & Firebase Sign Out */}
      <div className="border-t border-white/10 px-4 py-4">
        <div className="mb-3 rounded-lg border border-orange-300/25 bg-orange-500/10 px-3 py-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-200">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
            <span>Authenticated Session</span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-teal-100/80">
            Unit-scoped operational &amp; patient registration console synced to Firestore.
          </p>
        </div>

        <PWAInstallButton variant="sidebar" />

        <button
          type="button"
          onClick={onSignOut}
          className="flex min-h-[40px] w-full items-center justify-between rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-amber-300"
        >
          <span className="flex items-center gap-2 truncate">
            <LogOut className="h-3.5 w-3.5 shrink-0 text-amber-200" aria-hidden="true" />
            <span className="truncate">Sign Out</span>
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAF7F2] bg-[radial-gradient(ellipse_at_top_right,rgba(249,115,22,0.08),transparent_48%),radial-gradient(ellipse_at_bottom_left,rgba(13,148,136,0.09),transparent_48%)] text-stone-900">
      {/* Desktop Persistent Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[260px] shadow-xl lg:block">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation"
        >
          <div
            className="fixed inset-0 bg-stone-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex w-[272px] max-w-[85vw] flex-col shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-3.5 right-3 z-20 inline-flex h-9 w-9 items-center justify-center rounded-lg text-teal-200 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-col lg:pl-[260px]">
        {/* Top Header */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-stone-200/90 bg-white/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-orange-200 bg-orange-50 text-orange-700 hover:bg-orange-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-stone-500">
                <span className="hidden sm:inline whitespace-nowrap">
                  {isAdmin
                    ? 'Odisha Dialysis Network'
                    : assignedUnit?.unitCode || 'Operator Portal'}
                </span>
                <span className="hidden sm:inline" aria-hidden="true">
                  /
                </span>
                <span className="truncate font-semibold text-teal-700">
                  {PAGE_TITLES[activePage]}
                </span>
              </div>
              <h1 className="font-display truncate text-base font-bold text-stone-900 sm:text-lg">
                {PAGE_TITLES[activePage]}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            {isAdmin && pendingApprovalsCount > 0 && onOpenApprovals && (
              <button
                type="button"
                onClick={onOpenApprovals}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 whitespace-nowrap hover:bg-amber-100"
              >
                <UserCheck className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                <span>
                  {pendingApprovalsCount} Login {pendingApprovalsCount === 1 ? 'Request' : 'Requests'}
                </span>
              </button>
            )}
            <div className="hidden text-right sm:block">
              <p className="text-xs font-semibold text-stone-900">{userName}</p>
              <p className="text-[11px] font-medium text-teal-700">
                {activeRole || 'Pending Role'}
                {isAdmin
                  ? ' · All Hospitals'
                  : assignedUnit
                  ? ` · ${assignedUnit.unitCode}`
                  : ' · Unassigned'}
              </p>
            </div>
            <PWAInstallButton variant="header" />
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-gradient-to-r from-orange-500 via-rose-500 to-pink-600 px-3.5 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 shadow-xs transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-orange-500"
            >
              <LogOut className="h-3.5 w-3.5 text-orange-100" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-[1360px]">{children}</div>
        </main>
      </div>
    </div>
  );
};
