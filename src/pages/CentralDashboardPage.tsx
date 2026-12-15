import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarCheck,
  Cpu,
  KeyRound,
  Package,
  ReceiptIndianRupee,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  BillingRecord,
  DailySessionTrend,
  DialysisMachine,
  DialysisUnit,
  InventoryItem,
  PageId,
  PartnerHospital,
  SignupRequestRecord,
  StaffMember,
  UserRole,
} from '../types';
import { formatInr } from '../data/sampleData';
import { StatusLabel } from '../components/StatusLabel';

interface CentralDashboardPageProps {
  activeRole: UserRole;
  assignedUnitId: string;
  hospitals: PartnerHospital[];
  units: DialysisUnit[];
  machines: DialysisMachine[];
  staff: StaffMember[];
  billing: BillingRecord[];
  inventory: InventoryItem[];
  sessionTrend: DailySessionTrend[];
  signupRequests?: SignupRequestRecord[];
  onApprovePortalUser?: (payload: {
    uid: string;
    displayName: string;
    email?: string;
    phoneNumber?: string;
    role: UserRole;
    unitId: string;
    unitApprovalStatus: 'Approved' | 'Pending';
    fromSignupRequest?: boolean;
  }) => Promise<void>;
  onRejectSignupRequest?: (uid: string) => Promise<void>;
  onOpenApprovals?: () => void;
  onOpenCreateStaffLogin?: () => void;
  onNavigate: (page: PageId, filterHospitalId?: string, filterUnitId?: string) => void;
}

const BAR_GRADIENTS = [
  'from-rose-500 to-orange-400',
  'from-amber-500 to-yellow-400',
  'from-emerald-500 to-teal-400',
  'from-cyan-500 to-sky-400',
  'from-orange-500 to-amber-400',
  'from-violet-600 to-purple-400',
  'from-fuchsia-600 to-pink-500',
];

const STAFF_AVATAR_GRADIENTS = [
  'from-orange-500 to-rose-500',
  'from-teal-500 to-emerald-600',
  'from-fuchsia-500 to-purple-600',
  'from-cyan-500 to-blue-600',
  'from-amber-500 to-orange-600',
  'from-emerald-500 to-teal-600',
];

export const CentralDashboardPage: React.FC<CentralDashboardPageProps> = ({
  activeRole,
  assignedUnitId,
  hospitals,
  units,
  machines,
  staff,
  billing,
  inventory,
  sessionTrend,
  signupRequests = [],
  onApprovePortalUser,
  onRejectSignupRequest,
  onOpenApprovals,
  onOpenCreateStaffLogin,
  onNavigate,
}) => {
  const [selectedDistrict, setSelectedDistrict] = useState<string>('ALL');
  const [rosterUnitId, setRosterUnitId] = useState<string>(units[0]?.id || '');
  const [hoveredDay, setHoveredDay] = useState<DailySessionTrend | null>(null);
  const [quickDrafts, setQuickDrafts] = useState<
    Record<string, { role: 'Unit Manager' | 'Accountant'; unitId: string }>
  >({});
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [quickMessage, setQuickMessage] = useState<string>('');

  const isAdmin = activeRole === 'Admin';
  const assignedUnit = units.find((u) => u.id === assignedUnitId) || units[0];
  const pendingRequests = isAdmin ? signupRequests.filter((r) => r.status === 'Pending') : [];

  const getQuickDraft = (req: SignupRequestRecord) => {
    const existing = quickDrafts[req.uid];
    if (existing) return existing;
    const role: 'Unit Manager' | 'Accountant' =
      req.requestedRole === 'Accountant' ? 'Accountant' : 'Unit Manager';
    const unitId =
      req.requestedUnitId && units.some((u) => u.id === req.requestedUnitId)
        ? req.requestedUnitId
        : units[0]?.id || '';
    return { role, unitId };
  };

  // Scope datasets strictly to assigned unit for Accountant and Unit Manager
  const scopedUnits = isAdmin ? units : units.filter((u) => u.id === assignedUnit?.id);
  const scopedMachines = isAdmin
    ? machines
    : machines.filter((m) => m.unitId === assignedUnit?.id);
  const scopedBilling = isAdmin ? billing : billing.filter((b) => b.unitId === assignedUnit?.id);
  const scopedInventory = isAdmin
    ? inventory
    : inventory.filter((i) => i.unitId === assignedUnit?.id);

  // Scale 7-day trend when viewing a single unit so chart reflects unit-level volume
  const networkTodayTotal = Math.max(
    units.reduce((sum, u) => sum + u.todaySessionsCount, 0),
    1
  );
  const unitShareRatio = isAdmin
    ? 1
    : (assignedUnit?.todaySessionsCount || 4) / networkTodayTotal;

  const displayedTrend: DailySessionTrend[] = isAdmin
    ? sessionTrend
    : sessionTrend.map((d) => ({
        dayLabel: d.dayLabel,
        sessions: Math.max(1, Math.round(d.sessions * unitShareRatio)),
        revenueInr: Math.round(d.revenueInr * unitShareRatio),
      }));

  const districts = ['ALL', ...Array.from(new Set(hospitals.map((h) => h.district)))];

  const totalHospitals = hospitals.length;
  const totalUnits = scopedUnits.length;
  const totalMachines = scopedMachines.length;
  const todaysSessions = scopedUnits.reduce((sum, u) => sum + u.todaySessionsCount, 0);
  const monthlyRevenue = scopedBilling.reduce((sum, b) => sum + b.grossAmountInr, 0);
  const stockAlerts = scopedInventory.filter((item) => item.status !== 'Adequate');

  const operationalMachines = scopedMachines.filter((m) => m.status === 'Operational').length;
  const totalBedCount = scopedUnits.reduce((sum, u) => sum + u.totalBeds, 0);

  const filteredHospitals =
    selectedDistrict === 'ALL'
      ? hospitals
      : hospitals.filter((h) => h.district === selectedDistrict);

  const maxSessions = Math.max(...displayedTrend.map((d) => d.sessions), 1);

  const roleGuidance: Record<
    UserRole,
    { title: string; detail: string; primaryActionLabel: string; targetPage: PageId }
  > = {
    Admin: {
      title: 'Network Admin View',
      detail:
        'Full access to all partner nursing homes, separated 2-bed units, equipment maintenance schedules, and inventory thresholds.',
      primaryActionLabel: 'Manage Partner Hospitals',
      targetPage: 'hospitals',
    },
    Accountant: {
      title: `Accountant View · ${assignedUnit?.unitCode || 'Assigned Unit'}`,
      detail:
        'Scoped strictly to your assigned unit’s billing batches, sessions, machines, staff, and inventory. Partner Hospital directory is restricted to Admin.',
      primaryActionLabel: 'Open Unit Billing',
      targetPage: 'billing',
    },
    'Unit Manager': {
      title: `Unit Manager View · ${assignedUnit?.unitCode || 'Assigned Unit'}`,
      detail:
        'Scoped strictly to your assigned 2-bed unit’s shift beds, machines, staff, and stock alerts. Partner Hospital directory is restricted to Admin.',
      primaryActionLabel: 'Manage Assigned Unit',
      targetPage: 'units',
    },
  };

  return (
    <div className="space-y-6">
      {/* Vibrant Role Context Banner */}
      <section className="flex flex-col justify-between gap-4 rounded-2xl bg-gradient-to-r from-[#0F766E] via-[#0E7490] to-[#7E22CE] p-5 text-white shadow-md sm:flex-row sm:items-center">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{roleGuidance[activeRole].title} · Sample Data Prototype</span>
          </div>
          <p className="mt-1 text-sm text-teal-50">{roleGuidance[activeRole].detail}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {isAdmin && onOpenCreateStaffLogin && (
            <button
              type="button"
              onClick={onOpenCreateStaffLogin}
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-amber-200/40 bg-amber-400/20 px-3.5 py-2 text-xs font-semibold text-amber-100 whitespace-nowrap backdrop-blur-xs transition-colors hover:bg-amber-400/30 focus-visible:outline-2 focus-visible:outline-white"
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Create Staff Login ID</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate(roleGuidance[activeRole].targetPage)}
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-teal-900 whitespace-nowrap shadow-xs transition-colors hover:bg-amber-50 focus-visible:outline-2 focus-visible:outline-white"
          >
            <span>{roleGuidance[activeRole].primaryActionLabel}</span>
            <ArrowRight className="h-3.5 w-3.5 text-orange-600" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Admin 1-Click Pending Unit Manager & Accountant Approvals */}
      {isAdmin && (pendingRequests.length > 0 || quickMessage) && (
        <section className="overflow-hidden rounded-xl border border-amber-300 bg-white shadow-xs">
          <div className="flex flex-col justify-between gap-3 border-b border-amber-200 bg-gradient-to-r from-amber-50 via-white to-emerald-50/60 px-5 py-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900">
                1-Click Login Approvals ({pendingRequests.length} Waiting)
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Approve newly signed-in Unit Managers &amp; Accountants directly from here — their
                screen unlocks automatically.
              </p>
            </div>
            {onOpenApprovals && (
              <button
                type="button"
                onClick={onOpenApprovals}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap"
              >
                <span>Pre-Approve by Email / Mobile</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {quickMessage && (
            <div className="border-b border-emerald-100 bg-emerald-50 px-5 py-2.5 text-xs font-semibold text-emerald-900">
              {quickMessage}
            </div>
          )}

          {pendingRequests.length > 0 && (
            <div className="divide-y divide-slate-100">
              {pendingRequests.map((req) => {
                const draft = getQuickDraft(req);
                const isBusy = busyUid === req.uid;
                return (
                  <div
                    key={req.uid}
                    className="flex flex-col justify-between gap-3 px-5 py-3.5 lg:flex-row lg:items-center"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">{req.displayName}</p>
                      <p className="font-mono text-xs text-slate-600">
                        {req.email || req.phoneNumber || 'Operator'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={draft.role}
                        disabled={isBusy}
                        onChange={(e) =>
                          setQuickDrafts((prev) => ({
                            ...prev,
                            [req.uid]: {
                              ...draft,
                              role: e.target.value as 'Unit Manager' | 'Accountant',
                            },
                          }))
                        }
                        aria-label={`Select role for ${req.displayName}`}
                        className="rounded-lg border border-teal-200 bg-teal-50/70 px-2.5 py-1.5 text-xs font-semibold text-teal-900 focus:border-teal-600 focus:outline-none"
                      >
                        <option value="Unit Manager">Unit Manager</option>
                        <option value="Accountant">Accountant</option>
                      </select>
                      <select
                        value={draft.unitId}
                        disabled={isBusy}
                        onChange={(e) =>
                          setQuickDrafts((prev) => ({
                            ...prev,
                            [req.uid]: { ...draft, unitId: e.target.value },
                          }))
                        }
                        aria-label={`Select unit for ${req.displayName}`}
                        className="rounded-lg border border-teal-200 bg-teal-50/60 px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-teal-600 focus:outline-none"
                      >
                        {units.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.unitCode} · {u.unitName}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={isBusy || !draft.unitId}
                        onClick={async () => {
                          if (!onApprovePortalUser) return;
                          setBusyUid(req.uid);
                          setQuickMessage('');
                          try {
                            await onApprovePortalUser({
                              uid: req.uid,
                              displayName: req.displayName,
                              email: req.email,
                              phoneNumber: req.phoneNumber,
                              role: draft.role,
                              unitId: draft.unitId,
                              unitApprovalStatus: 'Approved',
                              fromSignupRequest: true,
                            });
                            setQuickMessage(
                              `Approved ${req.displayName} as ${draft.role}. They can now access their unit.`
                            );
                          } finally {
                            setBusyUid(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap"
                      >
                        <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isBusy ? 'Approving...' : 'Approve Now'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          if (!onRejectSignupRequest) return;
                          setBusyUid(req.uid);
                          try {
                            await onRejectSignupRequest(req.uid);
                          } finally {
                            setBusyUid(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60 whitespace-nowrap"
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Required 6 Dashboard Cards */}
      <section aria-label="Key Network Metrics">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {/* 1. Admin: Total Partner Hospitals | Scoped Roles: Assigned Unit Scope */}
          {isAdmin ? (
            <button
              type="button"
              onClick={() => onNavigate('hospitals')}
              className="group overflow-hidden rounded-2xl border border-orange-200 bg-gradient-to-br from-orange-50 via-white to-rose-50/70 p-5 text-left transition-all hover:border-orange-400 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-orange-500"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-orange-900">Total Partner Hospitals</span>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-rose-500 text-white shadow-xs">
                  <Building2 className="h-4 w-4" aria-hidden="true" />
                </div>
              </div>
              <p className="font-display mt-3 text-3xl font-bold text-stone-900 tabular-nums">
                {totalHospitals}
              </p>
              <div className="mt-2 flex items-center justify-between text-xs text-stone-600">
                <span>{hospitals.filter((h) => h.status === 'Active').length} active nursing homes</span>
                <span className="font-semibold text-orange-700 group-hover:underline">Directory →</span>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('units')}
              className="group overflow-hidden rounded-2xl border border-orange-200 bg-gradient-to-br from-orange-50 via-white to-rose-50/70 p-5 text-left transition-all hover:border-orange-400 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-orange-500"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-orange-900">Assigned Unit Code</span>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-rose-500 text-white shadow-xs">
                  <Activity className="h-4 w-4" aria-hidden="true" />
                </div>
              </div>
              <p className="font-mono mt-3 truncate text-2xl font-bold text-stone-900">
                {assignedUnit?.unitCode || '—'}
              </p>
              <div className="mt-2 flex items-center justify-between text-xs text-stone-600">
                <span className="truncate">{assignedUnit?.unitName}</span>
                <span className="font-semibold text-orange-700 group-hover:underline shrink-0">
                  Details →
                </span>
              </div>
            </button>
          )}

          {/* 2. Total Dialysis Units (Network for Admin, 1 Assigned Unit for Unit roles) */}
          <button
            type="button"
            onClick={() => onNavigate('units')}
            className="group overflow-hidden rounded-2xl border border-teal-200 bg-gradient-to-br from-teal-50 via-white to-cyan-50/70 p-5 text-left transition-all hover:border-teal-400 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-teal-600"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-teal-900">
                {isAdmin ? 'Total Dialysis Units' : 'Unit Bed Capacity'}
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-emerald-500 text-white shadow-xs">
                <Activity className="h-4 w-4" aria-hidden="true" />
              </div>
            </div>
            <p className="font-display mt-3 text-3xl font-bold text-stone-900 tabular-nums">
              {isAdmin ? totalUnits : totalBedCount}
            </p>
            <div className="mt-2 flex items-center justify-between text-xs text-stone-600">
              <span className="tabular-nums">
                {isAdmin
                  ? `${totalBedCount} total beds across ${totalUnits} units`
                  : `${assignedUnit?.initialBedTier || `${totalBedCount}-Bed Unit`} · RO ${assignedUnit?.roPlantState}`}
              </span>
              <span className="font-semibold text-teal-700 group-hover:underline">Inspect →</span>
            </div>
          </button>

          {/* 3. Total Machines */}
          <button
            type="button"
            onClick={() => onNavigate('machines')}
            className="group overflow-hidden rounded-2xl border border-cyan-200 bg-gradient-to-br from-cyan-50 via-white to-sky-50/70 p-5 text-left transition-all hover:border-cyan-400 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-cyan-600"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-cyan-900">
                {isAdmin ? 'Total Machines' : 'Unit Machines'}
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-600 to-blue-600 text-white shadow-xs">
                <Cpu className="h-4 w-4" aria-hidden="true" />
              </div>
            </div>
            <p className="font-display mt-3 text-3xl font-bold text-stone-900 tabular-nums">
              {totalMachines}
            </p>
            <div className="mt-2 flex items-center justify-between text-xs text-stone-600">
              <span className="tabular-nums">{operationalMachines} operational (simulated)</span>
              <span className="font-semibold text-cyan-700 group-hover:underline">Registry →</span>
            </div>
          </button>

          {/* 4. Today's Sessions */}
          <button
            type="button"
            onClick={() => onNavigate('units')}
            className="group overflow-hidden rounded-2xl border border-fuchsia-200 bg-gradient-to-br from-fuchsia-50 via-white to-pink-50/70 p-5 text-left transition-all hover:border-fuchsia-400 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-fuchsia-600"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-fuchsia-900">Today&apos;s Sessions</span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-fuchsia-600 to-pink-500 text-white shadow-xs">
                <CalendarCheck className="h-4 w-4" aria-hidden="true" />
              </div>
            </div>
            <p className="font-display mt-3 text-3xl font-bold text-stone-900 tabular-nums">
              {todaysSessions}
            </p>
            <div className="mt-2 flex items-center justify-between text-xs text-stone-600">
              <span>
                {isAdmin ? 'Sample shift allocations across units' : 'Today shift slots in this unit'}
              </span>
              <span className="font-semibold text-fuchsia-700 group-hover:underline">Bed Slots →</span>
            </div>
          </button>

          {/* 5. Monthly Revenue */}
          <button
            type="button"
            onClick={() => onNavigate('billing')}
            className="group overflow-hidden rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-lime-50/70 p-5 text-left transition-all hover:border-emerald-400 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-emerald-600"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-emerald-900">
                {isAdmin ? 'Monthly Revenue' : 'Unit Monthly Revenue'}
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-xs">
                <ReceiptIndianRupee className="h-4 w-4" aria-hidden="true" />
              </div>
            </div>
            <p className="font-display mt-3 text-3xl font-bold text-stone-900 tabular-nums">
              {formatInr(monthlyRevenue)}
            </p>
            <div className="mt-2 flex items-center justify-between text-xs text-stone-600">
              <span>Nov 2026 sample batch total</span>
              <span className="font-semibold text-emerald-700 group-hover:underline">Billing →</span>
            </div>
          </button>

          {/* 6. Stock Alerts */}
          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="group overflow-hidden rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 via-white to-orange-50/70 p-5 text-left transition-all hover:border-amber-400 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-amber-600"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-amber-900">
                {isAdmin ? 'Stock Alerts' : 'Unit Stock Alerts'}
              </span>
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-xs ${
                  stockAlerts.length > 0
                    ? 'bg-gradient-to-br from-amber-500 to-orange-600'
                    : 'bg-gradient-to-br from-emerald-500 to-teal-600'
                }`}
              >
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              </div>
            </div>
            <p className="font-display mt-3 text-3xl font-bold text-stone-900 tabular-nums">
              {stockAlerts.length}
            </p>
            <div className="mt-2 flex items-center justify-between text-xs text-stone-600">
              <span>
                {stockAlerts.filter((i) => i.status === 'Critical').length} critical ·{' '}
                {stockAlerts.filter((i) => i.status === 'Low Stock').length} low stock
              </span>
              <span className="font-semibold text-amber-700 group-hover:underline">Restock →</span>
            </div>
          </button>
        </div>
      </section>

      {/* Mid-Row: Session Volume Chart + Stock Alert Summary */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* 7-Day Sample Session Volume */}
        <div className="rounded-2xl border border-stone-200 bg-white p-5 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-stone-900">
                {isAdmin
                  ? '7-Day Network Session Volume (Sample)'
                  : `7-Day Unit Session Volume · ${assignedUnit?.unitCode}`}
              </h2>
              <p className="mt-0.5 text-xs text-stone-500">
                {isAdmin
                  ? 'Aggregate anonymized hemodialysis shifts across partner 2-bed units'
                  : 'Anonymized hemodialysis shift counts for your assigned unit only'}
              </p>
            </div>
            <div className="rounded-xl bg-gradient-to-r from-orange-50 to-amber-50 px-3 py-1.5 text-right border border-orange-200/70">
              <p className="font-mono text-xs font-semibold text-orange-800 tabular-nums">
                {hoveredDay
                  ? `${hoveredDay.dayLabel}: ${hoveredDay.sessions} sessions`
                  : `${todaysSessions} sessions today`}
              </p>
              <p className="text-[11px] font-medium text-teal-700 tabular-nums">
                {hoveredDay ? formatInr(hoveredDay.revenueInr) : 'Hover bar for daily figure'}
              </p>
            </div>
          </div>

          <div className="mt-6 flex h-48 items-end gap-3 border-b border-slate-200 pb-3">
            {displayedTrend.map((day, idx) => {
              const heightPct = Math.round((day.sessions / maxSessions) * 100);
              const gradient = BAR_GRADIENTS[idx % BAR_GRADIENTS.length];
              return (
                <button
                  key={day.dayLabel}
                  type="button"
                  onMouseEnter={() => setHoveredDay(day)}
                  onMouseLeave={() => setHoveredDay(null)}
                  onFocus={() => setHoveredDay(day)}
                  className="group flex h-full flex-1 flex-col items-center justify-end gap-2 focus:outline-none"
                >
                  <span className="font-mono text-[11px] font-semibold text-slate-600 tabular-nums group-hover:text-indigo-700">
                    {day.sessions}
                  </span>
                  <div className="flex w-full max-w-[44px] flex-1 items-end">
                    <div
                      style={{ height: `${Math.max(heightPct, 14)}%` }}
                      className={`w-full rounded-t-md bg-gradient-to-t ${gradient} opacity-90 transition-opacity group-hover:opacity-100`}
                    />
                  </div>
                </button>
              );
            })}
          </div>
          <div className="mt-2.5 flex gap-3">
            {displayedTrend.map((day) => (
              <div
                key={day.dayLabel}
                className={`flex-1 text-center text-xs font-semibold ${
                  day.dayLabel === 'Today' ? 'text-fuchsia-700' : 'text-slate-600'
                }`}
              >
                {day.dayLabel}
              </div>
            ))}
          </div>
        </div>

        {/* Active Consumable Stock Alerts */}
        <div className="flex flex-col justify-between rounded-xl border border-amber-200/80 bg-gradient-to-b from-amber-50/40 via-white to-white p-5 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900">
                {isAdmin ? 'Priority Stock Alerts' : 'Unit Stock Alerts'}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('inventory')}
                className="text-xs font-semibold text-amber-700 hover:underline whitespace-nowrap"
              >
                Open Inventory →
              </button>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {isAdmin
                ? 'Items below reorder threshold across hospital units'
                : `Reorder alerts inside ${assignedUnit?.unitCode}`}
            </p>

            {stockAlerts.length === 0 ? (
              <div className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50/60 p-6 text-center">
                <Package className="mx-auto h-6 w-6 text-emerald-600" aria-hidden="true" />
                <p className="mt-2 text-sm font-medium text-slate-900">
                  {isAdmin ? 'All unit stock levels adequate' : 'Assigned unit stock levels adequate'}
                </p>
                <p className="mt-1 text-xs text-slate-600">No items require immediate dispatch.</p>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-slate-100">
                {stockAlerts.slice(0, 4).map((item) => {
                  const unitObj = units.find((u) => u.id === item.unitId);
                  return (
                    <div key={item.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">{item.name}</p>
                        <p className="truncate text-xs text-slate-500">
                          {unitObj ? unitObj.unitCode : 'Central Store'} ·{' '}
                          <span className="font-mono font-medium text-slate-700 tabular-nums">
                            {item.quantityOnHand}/{item.reorderThreshold} {item.unitMeasure}
                          </span>
                        </p>
                      </div>
                      <StatusLabel
                        label={item.status}
                        tone={item.status === 'Critical' ? 'danger' : 'warning'}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
            Central Store keeps buffer stock for rapid same-day unit dispatch.
          </div>
        </div>
      </section>

      {/* Bottom Table: Admin sees all Partner Hospitals & Units; Unit Manager / Accountant see ONLY their assigned unit */}
      {isAdmin ? (
        <>
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-200 bg-gradient-to-r from-slate-50 via-blue-50/40 to-teal-50/40 p-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Partner Hospitals &amp; Separated Dialysis Units
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Admin-only network directory separating each nursing home from its dedicated unit
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="dash-district-filter" className="text-xs font-medium text-slate-600">
                District:
              </label>
              <select
                id="dash-district-filter"
                value={selectedDistrict}
                onChange={(e) => setSelectedDistrict(e.target.value)}
                className="rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
              >
                {districts.map((dist) => (
                  <option key={dist} value={dist}>
                    {dist === 'ALL' ? 'All Districts' : dist}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[840px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-xs font-semibold text-slate-600">
                  <th className="px-5 py-3">Partner Nursing Home</th>
                  <th className="px-4 py-3">Dialysis Unit (Separate)</th>
                  <th className="px-4 py-3">Unit Manager &amp; Staff</th>
                  <th className="px-4 py-3 text-right">Beds</th>
                  <th className="px-4 py-3 text-right">Machines</th>
                  <th className="px-4 py-3 text-right">Today&apos;s Sessions</th>
                  <th className="px-4 py-3">Unit State</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredHospitals.map((hospital) => {
                  const unit = units.find((u) => u.hospitalId === hospital.id);
                  const unitMachines = machines.filter((m) => m.hospitalId === hospital.id).length;
                  const unitStaff = unit ? staff.filter((s) => s.unitId === unit.id) : [];
                  const onDutyStaff = unitStaff.filter((s) => s.status === 'On Duty').length;

                  return (
                    <tr key={hospital.id} className="transition-colors hover:bg-sky-50/40">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-900">{hospital.name}</p>
                        <p className="text-xs text-slate-500">
                          {hospital.city}, {hospital.district} ·{' '}
                          <span className="font-mono text-indigo-700">{hospital.code}</span>
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        {unit ? (
                          <div>
                            <p className="font-mono text-xs font-semibold text-teal-700">
                              {unit.unitCode}
                            </p>
                            <p className="text-xs text-slate-500">{unit.initialBedTier}</p>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Unassigned</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        <p className="font-medium text-slate-800">
                          {unit ? unit.unitManagerName : '—'}
                        </p>
                        {unit && (
                          <button
                            type="button"
                            onClick={() => onNavigate('staff', undefined, unit.id)}
                            className="mt-0.5 font-mono text-[11px] font-semibold text-violet-700 hover:underline"
                          >
                            {onDutyStaff} On Duty / {unitStaff.length} Staff →
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold text-slate-800 tabular-nums">
                        {unit ? unit.totalBeds : 0}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold text-indigo-700 tabular-nums">
                        {unitMachines}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs font-bold text-violet-700 tabular-nums">
                        {unit ? `${unit.todaySessionsCount}/${unit.dailyCapacitySessions}` : '—'}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusLabel
                          label={unit ? unit.status : hospital.status}
                          tone={
                            unit?.status === 'Operational'
                              ? 'success'
                              : unit?.status === 'Partial Capacity'
                              ? 'warning'
                              : 'info'
                          }
                        />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-3 text-xs font-semibold">
                          <button
                            type="button"
                            onClick={() => onNavigate('hospitals', hospital.id)}
                            className="text-blue-700 hover:text-blue-900 hover:underline whitespace-nowrap"
                          >
                            Hospital
                          </button>
                          <button
                            type="button"
                            onClick={() => onNavigate('units', hospital.id)}
                            className="text-teal-700 hover:text-teal-900 hover:underline whitespace-nowrap"
                          >
                            Unit Beds →
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Admin Live Staff Roster by Unit */}
        <section className="overflow-hidden rounded-2xl border border-fuchsia-200 bg-white">
          <div className="flex flex-col justify-between gap-4 border-b border-fuchsia-100 bg-gradient-to-r from-fuchsia-50/70 via-white to-orange-50/60 p-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-base font-bold text-stone-900">
                Staff Working by Unit (Sample Roster)
              </h2>
              <p className="mt-0.5 text-xs text-stone-600">
                Select any dialysis unit to inspect who is currently on duty, their role, and shift
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={rosterUnitId}
                onChange={(e) => setRosterUnitId(e.target.value)}
                aria-label="Select dialysis unit to view working staff"
                className="rounded-lg border border-fuchsia-200 bg-white px-3 py-2 text-xs font-semibold text-stone-800 focus:border-fuchsia-600 focus:outline-none"
              >
                <option value="ALL">All Units ({staff.length} Staff)</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.unitCode} · {u.unitName}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() =>
                  onNavigate('staff', undefined, rosterUnitId === 'ALL' ? undefined : rosterUnitId)
                }
                className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-fuchsia-600 to-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95 whitespace-nowrap shadow-xs"
              >
                <span>Open Full Staff Roster</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2 lg:grid-cols-3">
            {staff
              .filter((m) => (rosterUnitId === 'ALL' ? true : m.unitId === rosterUnitId))
              .map((member, idx) => {
                const unitObj = units.find((u) => u.id === member.unitId);
                const avatarGradient = STAFF_AVATAR_GRADIENTS[idx % STAFF_AVATAR_GRADIENTS.length];
                const initials = member.fullName
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((p) => p[0]?.toUpperCase() || '')
                  .join('');
                return (
                  <div
                    key={member.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-[#FFFDF9] p-3.5 transition-colors hover:border-orange-300"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${avatarGradient} text-xs font-bold text-white shadow-xs`}
                        aria-hidden="true"
                      >
                        {initials || 'ST'}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-stone-900">
                          {member.fullName}
                        </p>
                        <p className="truncate text-xs font-medium text-teal-700">{member.role}</p>
                        <p className="mt-0.5 truncate font-mono text-[11px] text-stone-500">
                          {unitObj ? unitObj.unitCode : 'Central HQ'} · {member.shift}
                        </p>
                      </div>
                    </div>
                    <StatusLabel
                      label={member.status}
                      tone={
                        member.status === 'On Duty'
                          ? 'success'
                          : member.status === 'On Leave'
                          ? 'warning'
                          : 'neutral'
                      }
                    />
                  </div>
                );
              })}
          </div>
        </section>
      </>
      ) : (
        assignedUnit && (
          <section className="overflow-hidden rounded-xl border border-teal-200 bg-white">
            <div className="flex flex-col justify-between gap-4 border-b border-teal-100 bg-gradient-to-r from-teal-50/70 via-white to-sky-50/60 p-5 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Assigned Dialysis Unit Overview ({assignedUnit.unitCode})
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  Showing details exclusively for your assigned unit · Other partner hospitals are
                  hidden for {activeRole}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('units')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 whitespace-nowrap"
              >
                <span>Open Unit Bed Slots</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/90 text-xs font-semibold text-slate-600">
                    <th className="px-5 py-3">Unit Code &amp; Wing</th>
                    <th className="px-4 py-3">Unit Manager</th>
                    <th className="px-4 py-3">RO Plant</th>
                    <th className="px-4 py-3 text-right">Beds</th>
                    <th className="px-4 py-3 text-right">Machines</th>
                    <th className="px-4 py-3 text-right">Today&apos;s Sessions</th>
                    <th className="px-5 py-3">Unit Status</th>
                  </tr>
                </thead>
                <tbody className="text-sm">
                  <tr>
                    <td className="px-5 py-4">
                      <p className="font-mono text-xs font-semibold text-teal-700">
                        {assignedUnit.unitCode}
                      </p>
                      <p className="text-xs font-medium text-slate-900">{assignedUnit.unitName}</p>
                      <p className="text-xs text-slate-500">{assignedUnit.floorWing}</p>
                    </td>
                    <td className="px-4 py-4 text-xs font-medium text-slate-800">
                      {assignedUnit.unitManagerName}
                    </td>
                    <td className="px-4 py-4 text-xs font-semibold text-cyan-700">
                      {assignedUnit.roPlantState}
                    </td>
                    <td className="px-4 py-4 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {assignedUnit.totalBeds}
                    </td>
                    <td className="px-4 py-4 text-right font-mono text-xs font-semibold text-indigo-700 tabular-nums">
                      {scopedMachines.length}
                    </td>
                    <td className="px-4 py-4 text-right font-mono text-xs font-bold text-violet-700 tabular-nums">
                      {assignedUnit.todaySessionsCount}/{assignedUnit.dailyCapacitySessions}
                    </td>
                    <td className="px-5 py-4">
                      <StatusLabel
                        label={assignedUnit.status}
                        tone={
                          assignedUnit.status === 'Operational'
                            ? 'success'
                            : assignedUnit.status === 'Partial Capacity'
                            ? 'warning'
                            : 'danger'
                        }
                      />
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        )
      )}
    </div>
  );
};
