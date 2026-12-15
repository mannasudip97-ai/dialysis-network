import React, { useMemo, useState } from 'react';
import {
  Activity,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  FileBarChart2,
  LayoutDashboard,
  Lock,
  Package,
  Plus,
  ReceiptIndianRupee,
  Search,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  DEMO_ROLE_PERMISSIONS,
  INITIAL_DEMO_ROLE_USERS,
} from '../data/demoRoleManagementData';
import {
  DemoAssignableRole,
  DemoManagedRole,
  DemoRoleUser,
  DialysisUnit,
  PageId,
  PartnerHospital,
  UserRole,
} from '../types';
import { StatusLabel } from '../components/StatusLabel';

interface RoleManagementPageProps {
  activeRole: UserRole | null;
  hospitals: PartnerHospital[];
  units: DialysisUnit[];
  onNavigate?: (page: PageId) => void;
}

const ASSIGNABLE_ROLES: DemoAssignableRole[] = ['Unit Manager', 'Accountant', 'Clinical Staff'];
const ALL_ROLES: DemoManagedRole[] = ['Super Admin', 'Unit Manager', 'Accountant', 'Clinical Staff'];

const ROLE_CARD_ACCENTS: Record<
  DemoManagedRole,
  {
    topBar: string;
    cardBorder: string;
    iconBg: string;
    iconText: string;
    labelText: string;
    activeTab: string;
  }
> = {
  'Super Admin': {
    topBar: 'from-orange-500 via-rose-500 to-pink-600',
    cardBorder: 'border-orange-200',
    iconBg: 'bg-orange-100',
    iconText: 'text-orange-700',
    labelText: 'text-orange-800',
    activeTab: 'bg-gradient-to-r from-orange-500 to-rose-500 text-white shadow-xs',
  },
  'Unit Manager': {
    topBar: 'from-teal-500 to-emerald-500',
    cardBorder: 'border-teal-200',
    iconBg: 'bg-teal-100',
    iconText: 'text-teal-700',
    labelText: 'text-teal-800',
    activeTab: 'bg-gradient-to-r from-teal-600 to-emerald-600 text-white shadow-xs',
  },
  Accountant: {
    topBar: 'from-fuchsia-500 to-purple-600',
    cardBorder: 'border-fuchsia-200',
    iconBg: 'bg-fuchsia-100',
    iconText: 'text-fuchsia-700',
    labelText: 'text-fuchsia-800',
    activeTab: 'bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white shadow-xs',
  },
  'Clinical Staff': {
    topBar: 'from-cyan-500 to-sky-600',
    cardBorder: 'border-cyan-200',
    iconBg: 'bg-cyan-100',
    iconText: 'text-cyan-700',
    labelText: 'text-cyan-800',
    activeTab: 'bg-gradient-to-r from-cyan-600 to-sky-600 text-white shadow-xs',
  },
};

const ROLE_ICONS: Record<DemoManagedRole, React.ComponentType<{ className?: string }>> = {
  'Super Admin': ShieldCheck,
  'Unit Manager': ClipboardCheck,
  Accountant: ReceiptIndianRupee,
  'Clinical Staff': Stethoscope,
};

const NAV_ICON_MAP: Record<PageId, React.ComponentType<{ className?: string }>> = {
  login: Lock,
  dashboard: LayoutDashboard,
  hospitals: Building2,
  units: Activity,
  patients: Users,
  machines: Cpu,
  staff: Users,
  billing: ReceiptIndianRupee,
  inventory: Package,
  reports: FileBarChart2,
  roles: ShieldCheck,
};

export const RoleManagementPage: React.FC<RoleManagementPageProps> = ({
  activeRole,
  hospitals,
  units,
  onNavigate,
}) => {
  const [demoUsers, setDemoUsers] = useState<DemoRoleUser[]>(INITIAL_DEMO_ROLE_USERS);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | DemoManagedRole>('ALL');

  // Strictly visual DEMO MODE navigation preview — never modifies real Firebase Auth / Firestore permissions
  const [demoPreviewRole, setDemoPreviewRole] = useState<DemoManagedRole>('Unit Manager');
  const [demoPreviewHospitalId, setDemoPreviewHospitalId] = useState<string>(
    hospitals[0]?.id || 'hosp-bbs-01'
  );
  const [selectedPermissionTab, setSelectedPermissionTab] =
    useState<DemoManagedRole>('Super Admin');

  // Demo user creation form state (Super Admin intentionally excluded from assignable values)
  const [newName, setNewName] = useState('');
  const [newWorkEmail, setNewWorkEmail] = useState('');
  const [newRole, setNewRole] = useState<DemoAssignableRole>('Unit Manager');
  const [newHospitalId, setNewHospitalId] = useState<string>(hospitals[0]?.id || 'hosp-bbs-01');
  const [newUnitId, setNewUnitId] = useState<string>(() => {
    const firstHosp = hospitals[0];
    return (
      firstHosp?.linkedUnitId ||
      units.find((u) => u.hospitalId === firstHosp?.id)?.id ||
      units[0]?.id ||
      ''
    );
  });
  const [formFeedback, setFormFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const isRealAdmin = activeRole === 'Admin';

  const unitsForFormHospital = useMemo(
    () => units.filter((u) => u.hospitalId === newHospitalId),
    [units, newHospitalId]
  );

  const handleFormHospitalChange = (hospitalId: string) => {
    setNewHospitalId(hospitalId);
    const hospital = hospitals.find((h) => h.id === hospitalId);
    const matchingUnit =
      units.find((u) => u.id === hospital?.linkedUnitId) ||
      units.find((u) => u.hospitalId === hospitalId);
    setNewUnitId(matchingUnit?.id || '');
  };

  const handleCreateDemoUser = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    const cleanEmail = newWorkEmail.trim().toLowerCase();

    if (cleanName.length < 2) {
      setFormFeedback({
        type: 'error',
        message: 'Enter a demo operator full name (minimum 2 characters).',
      });
      return;
    }

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormFeedback({
        type: 'error',
        message: 'Enter a valid demo work email (example: operator.bbs@srkidney-demo.in).',
      });
      return;
    }

    // Security Guard: fail closed if anything attempts to pass Super Admin from client UI
    if (!ASSIGNABLE_ROLES.includes(newRole)) {
      setFormFeedback({
        type: 'error',
        message:
          'Security Guardrail: Super Admin privileges cannot be self-granted or created from the client UI.',
      });
      return;
    }

    const assignedHospital = hospitals.find((h) => h.id === newHospitalId) || hospitals[0];
    if (!assignedHospital) {
      setFormFeedback({
        type: 'error',
        message: 'Select a valid Partner Hospital assignment.',
      });
      return;
    }

    const resolvedUnit =
      units.find((u) => u.id === newUnitId && u.hospitalId === assignedHospital.id) ||
      units.find((u) => u.id === assignedHospital.linkedUnitId) ||
      units.find((u) => u.hospitalId === assignedHospital.id);

    const roleCodePrefix =
      newRole === 'Unit Manager' ? 'UM' : newRole === 'Accountant' ? 'ACC' : 'CLN';
    const nextNum = 500 + demoUsers.length + 1;

    const createdUser: DemoRoleUser = {
      id: `demo-usr-${Date.now().toString(36)}`,
      staffCode: `ODN-${roleCodePrefix}-${nextNum}`,
      fullName: cleanName.slice(0, 120),
      workEmail: cleanEmail.slice(0, 160),
      role: newRole,
      hospitalId: assignedHospital.id,
      unitId: resolvedUnit?.id || assignedHospital.linkedUnitId,
      status: 'Demo Preview',
      lastActiveLabel: 'Created in local Demo Mode',
    };

    setDemoUsers((prev) => [createdUser, ...prev]);
    setNewName('');
    setNewWorkEmail('');
    setFormFeedback({
      type: 'success',
      message: `Added ${createdUser.fullName} as ${createdUser.role} for ${assignedHospital.name} (${resolvedUnit?.unitCode || assignedHospital.linkedUnitId}) in local Demo Mode only.`,
    });
  };

  const handleDemoUserRoleChange = (userId: string, nextRole: string) => {
    // Hard guard against client-side Super Admin elevation
    if (nextRole === 'Super Admin' || !ASSIGNABLE_ROLES.includes(nextRole as DemoAssignableRole)) {
      setFormFeedback({
        type: 'error',
        message:
          'Super Admin privileges are locked and cannot be granted through client-side role selection.',
      });
      return;
    }

    setDemoUsers((prev) =>
      prev.map((u) => {
        if (u.id !== userId) return u;
        if (u.role === 'Super Admin') return u;
        return {
          ...u,
          role: nextRole as DemoAssignableRole,
          lastActiveLabel: 'Demo role updated locally',
        };
      })
    );
  };

  const handleDemoUserHospitalChange = (userId: string, nextHospitalId: string) => {
    const hospital = hospitals.find((h) => h.id === nextHospitalId);
    if (!hospital) return;
    const linkedUnit =
      units.find((u) => u.id === hospital.linkedUnitId) ||
      units.find((u) => u.hospitalId === hospital.id);

    setDemoUsers((prev) =>
      prev.map((u) => {
        if (u.id !== userId || u.role === 'Super Admin') return u;
        return {
          ...u,
          hospitalId: hospital.id,
          unitId: linkedUnit?.id || hospital.linkedUnitId,
          lastActiveLabel: `Demo assigned to ${hospital.code}`,
        };
      })
    );
  };

  const filteredDemoUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return demoUsers.filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (!q) return true;
      const hospital = hospitals.find((h) => h.id === u.hospitalId);
      const unit = units.find((unitItem) => unitItem.id === u.unitId);
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.workEmail.toLowerCase().includes(q) ||
        u.staffCode.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) ||
        (hospital?.name.toLowerCase().includes(q) ?? false) ||
        (hospital?.city.toLowerCase().includes(q) ?? false) ||
        (unit?.unitCode.toLowerCase().includes(q) ?? false) ||
        (unit?.unitName.toLowerCase().includes(q) ?? false)
      );
    });
  }, [demoUsers, roleFilter, searchQuery, hospitals, units]);

  const roleCounts = useMemo(() => {
    const counts: Record<DemoManagedRole, number> = {
      'Super Admin': 0,
      'Unit Manager': 0,
      Accountant: 0,
      'Clinical Staff': 0,
    };
    demoUsers.forEach((u) => {
      counts[u.role] += 1;
    });
    return counts;
  }, [demoUsers]);

  const activePermissionSpec = useMemo(
    () =>
      DEMO_ROLE_PERMISSIONS.find((spec) => spec.role === selectedPermissionTab) ||
      DEMO_ROLE_PERMISSIONS[0],
    [selectedPermissionTab]
  );

  const previewPermissionSpec = useMemo(
    () =>
      DEMO_ROLE_PERMISSIONS.find((spec) => spec.role === demoPreviewRole) ||
      DEMO_ROLE_PERMISSIONS[1],
    [demoPreviewRole]
  );

  const previewHospital = useMemo(
    () => hospitals.find((h) => h.id === demoPreviewHospitalId) || hospitals[0],
    [hospitals, demoPreviewHospitalId]
  );

  const previewUnit = useMemo(() => {
    if (!previewHospital) return units[0];
    return (
      units.find((u) => u.id === previewHospital.linkedUnitId) ||
      units.find((u) => u.hospitalId === previewHospital.id) ||
      units[0]
    );
  }, [previewHospital, units]);

  const canOpenRealModule = (pageId: PageId): boolean => {
    if (!onNavigate) return false;
    if (pageId === 'hospitals') return isRealAdmin;
    return true;
  };

  return (
    <div className="space-y-6">
      {/* Top Security & Demo Mode Boundary Banner */}
      <section className="overflow-hidden rounded-2xl border border-orange-200 bg-gradient-to-r from-[#042F2E] via-[#0F766E] to-[#7E22CE] p-5 text-white shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-3xl">
            <p className="font-mono text-xs font-semibold tracking-wide text-amber-300">
              DEMO MODE UI · NO FIRESTORE ROLE WRITES · ZERO PATIENT DATA
            </p>
            <h2 className="font-display mt-1 text-xl font-bold tracking-tight text-white sm:text-2xl">
              Role &amp; Hospital Access Governance (Demo Sandbox)
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-teal-50/90 sm:text-sm">
              Inspect role permissions for Super Admin, Unit Manager, Accountant, and Clinical
              Staff, test role-based dashboard navigation in Demo Mode, and assign demo operators to
              partner hospitals and dialysis units without altering live Firebase authorization.
            </p>
          </div>
          <div className="shrink-0 rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-left backdrop-blur-xs">
            <p className="text-[11px] font-semibold text-amber-200">Real Signed-In Session</p>
            <p className="mt-0.5 font-display text-sm font-bold text-white">
              {activeRole || 'Not Assigned'}
            </p>
            <p className="mt-0.5 text-[11px] text-teal-100/85">
              Server-verified access cannot be elevated here
            </p>
          </div>
        </div>
      </section>

      {/* 4 Role Summary Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {ALL_ROLES.map((role) => {
          const accent = ROLE_CARD_ACCENTS[role];
          const Icon = ROLE_ICONS[role];
          const isFiltered = roleFilter === role;
          const spec = DEMO_ROLE_PERMISSIONS.find((s) => s.role === role);
          return (
            <button
              key={role}
              type="button"
              onClick={() => setRoleFilter((prev) => (prev === role ? 'ALL' : role))}
              className={`group overflow-hidden rounded-2xl border bg-white text-left transition-all focus-visible:outline-2 focus-visible:outline-teal-600 ${
                isFiltered
                  ? `${accent.cardBorder} ring-2 ring-teal-500/30 shadow-sm`
                  : 'border-stone-200 hover:border-stone-300 shadow-xs'
              }`}
            >
              <div className={`h-1.5 w-full bg-gradient-to-r ${accent.topBar}`} />
              <div className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${accent.iconBg}`}
                  >
                    <Icon className={`h-5 w-5 ${accent.iconText}`} aria-hidden="true" />
                  </div>
                  <span className="font-mono text-2xl font-bold text-stone-900 tabular-nums">
                    {roleCounts[role]}
                  </span>
                </div>
                <p className={`font-display mt-3 text-sm font-bold ${accent.labelText}`}>
                  {role}
                </p>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-stone-600">
                  {spec?.scopeLabel}
                </p>
                <div className="mt-3 flex items-center justify-between text-[11px] font-semibold text-stone-500">
                  <span>{role === 'Super Admin' ? 'Locked · Server Only' : 'Demo Assignable'}</span>
                  <span className="text-teal-700">
                    {isFiltered ? 'Showing Filtered' : 'Filter List'}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </section>

      {/* Role-Based Dashboard Navigation Preview (DEMO MODE ONLY) + Permissions Matrix */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left 6 cols: Role-Based Dashboard Navigation (DEMO MODE ONLY) */}
        <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs xl:col-span-6">
          <div className="border-b border-stone-200 bg-gradient-to-r from-teal-50/80 via-white to-orange-50/50 px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-mono text-[11px] font-semibold text-teal-700">
                  DEMO MODE ONLY · NAVIGATION SIMULATION
                </p>
                <h3 className="font-display mt-0.5 text-base font-bold text-stone-900">
                  Role-Based Dashboard Navigation Preview
                </h3>
              </div>
              <span className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-amber-900">
                Visual Demo Only
              </span>
            </div>
            <p className="mt-1 text-xs text-stone-600">
              Preview how the sidebar navigation and module boundaries adapt for each role. Does
              not alter real authorization or Firebase rules.
            </p>

            {/* Role Navigation Preview Switcher */}
            <div
              role="tablist"
              aria-label="Preview dashboard navigation by demo role"
              className="mt-3.5 grid grid-cols-2 gap-1.5 rounded-xl border border-stone-200 bg-stone-100 p-1 sm:grid-cols-4"
            >
              {ALL_ROLES.map((role) => {
                const isSelected = demoPreviewRole === role;
                return (
                  <button
                    key={role}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setDemoPreviewRole(role)}
                    className={`min-h-[38px] rounded-lg px-2 py-1.5 text-xs font-semibold whitespace-nowrap transition-all ${
                      isSelected
                        ? ROLE_CARD_ACCENTS[role].activeTab
                        : 'text-stone-700 hover:bg-white/70 hover:text-stone-900'
                    }`}
                  >
                    {role}
                  </button>
                );
              })}
            </div>

            {demoPreviewRole !== 'Super Admin' && hospitals.length > 0 && (
              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <label
                  htmlFor="demo-nav-hospital-select"
                  className="text-xs font-semibold text-stone-700"
                >
                  Simulated Hospital Scope:
                </label>
                <select
                  id="demo-nav-hospital-select"
                  value={demoPreviewHospitalId}
                  onChange={(e) => setDemoPreviewHospitalId(e.target.value)}
                  className="min-h-[38px] rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 focus:border-teal-600 focus:outline-none sm:w-72"
                >
                  {hospitals.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.code} · {h.name} ({h.city})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Simulated Sidebar + Module Access List */}
          <div className="p-5">
            <div className="rounded-xl border border-stone-200 bg-gradient-to-br from-[#042F2E] via-[#064E3B] to-[#0B2B36] p-4 text-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <p className="text-[11px] font-semibold text-amber-200">
                    Simulated Sidebar View · {demoPreviewRole}
                  </p>
                  <p className="mt-0.5 text-xs text-teal-100/90">
                    {demoPreviewRole === 'Super Admin'
                      ? 'All 6 Partner Hospitals · Full Odisha Network'
                      : `${previewHospital?.name || 'Partner Hospital'} · ${previewUnit?.unitCode || 'Assigned Unit'}`}
                  </p>
                </div>
                {demoPreviewRole === 'Super Admin' && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-orange-300/40 bg-orange-500/20 px-2 py-1 text-[11px] font-semibold text-orange-100">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    <span>Server-Verified Only</span>
                  </span>
                )}
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {previewPermissionSpec.allowedModules.map((mod) => {
                  const Icon = NAV_ICON_MAP[mod.pageId] || LayoutDashboard;
                  const isRestricted = mod.access === 'Restricted';
                  const clickable = !isRestricted && canOpenRealModule(mod.pageId);

                  return (
                    <div
                      key={mod.pageId}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-xs ${
                        isRestricted
                          ? 'border-white/10 bg-black/20 text-teal-200/45'
                          : 'border-white/15 bg-white/10 text-white'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            isRestricted ? 'text-teal-200/40' : 'text-amber-300'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="truncate font-semibold">{mod.label}</span>
                      </div>

                      {clickable ? (
                        <button
                          type="button"
                          onClick={() => onNavigate?.(mod.pageId)}
                          className="shrink-0 rounded bg-white/15 px-2 py-1 text-[11px] font-semibold text-amber-100 transition-colors hover:bg-white/25 whitespace-nowrap"
                          title={`Open ${mod.label} using your real signed-in permissions (${activeRole || 'Operator'})`}
                        >
                          {mod.access}
                        </button>
                      ) : (
                        <span
                          className={`shrink-0 text-[11px] font-medium whitespace-nowrap ${
                            isRestricted ? 'text-rose-200/70' : 'text-teal-100/80'
                          }`}
                        >
                          {mod.access}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Right 6 cols: Permissions Display for Each Role */}
        <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs xl:col-span-6">
          <div className="border-b border-stone-200 bg-gradient-to-r from-orange-50/70 via-white to-fuchsia-50/50 px-5 py-4">
            <p className="font-mono text-[11px] font-semibold text-orange-700">
              ROLE PERMISSION BLUEPRINT
            </p>
            <h3 className="font-display mt-0.5 text-base font-bold text-stone-900">
              Permissions Breakdown by Role
            </h3>
            <div
              role="tablist"
              aria-label="Inspect permissions per role"
              className="mt-3.5 grid grid-cols-2 gap-1.5 rounded-xl border border-stone-200 bg-stone-100 p-1 sm:grid-cols-4"
            >
              {ALL_ROLES.map((role) => {
                const active = selectedPermissionTab === role;
                return (
                  <button
                    key={role}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedPermissionTab(role)}
                    className={`min-h-[38px] rounded-lg px-2 py-1.5 text-xs font-semibold whitespace-nowrap transition-all ${
                      active
                        ? ROLE_CARD_ACCENTS[role].activeTab
                        : 'text-stone-700 hover:bg-white/70 hover:text-stone-900'
                    }`}
                  >
                    {role}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-4 p-5">
            <div className="rounded-xl border border-stone-200 bg-stone-50/80 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-display text-sm font-bold text-stone-900">
                  {activePermissionSpec.role}
                </p>
                <StatusLabel
                  label={
                    activePermissionSpec.selfGrantAllowed
                      ? 'Demo Assignable'
                      : 'Self-Grant Blocked'
                  }
                  tone={activePermissionSpec.selfGrantAllowed ? 'info' : 'warning'}
                />
              </div>
              <p className="mt-1 text-xs font-medium text-teal-800">
                Scope: {activePermissionSpec.scopeLabel}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-stone-600">
                {activePermissionSpec.summary}
              </p>
            </div>

            <div className="divide-y divide-stone-100 rounded-xl border border-stone-200">
              {activePermissionSpec.permissions.map((perm) => (
                <div
                  key={perm.capability}
                  className="flex items-start justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-stone-900">{perm.capability}</p>
                    <p className="mt-0.5 text-[11px] text-stone-500">{perm.note}</p>
                  </div>
                  <StatusLabel
                    label={perm.granted ? 'Allowed' : 'Blocked'}
                    tone={perm.granted ? 'success' : 'danger'}
                  />
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Demo User Creation Form (with Role Selection Interface & Hospital Assignment Field) */}
      <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
        <div className="border-b border-stone-200 bg-gradient-to-r from-orange-50/75 via-white to-teal-50/75 px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-mono text-[11px] font-semibold text-teal-700">
                LOCAL DEMO STATE ONLY · NO PATIENT DATA
              </p>
              <h3 className="font-display mt-0.5 text-base font-bold text-stone-900">
                Create Demo Operator &amp; Assign Hospital / Role
              </h3>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-900">
              <ShieldAlert className="h-3.5 w-3.5 text-orange-600" aria-hidden="true" />
              <span>Super Admin self-grant disabled</span>
            </span>
          </div>
        </div>

        <form onSubmit={handleCreateDemoUser} className="space-y-5 p-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label
                htmlFor="demo-user-name"
                className="block text-xs font-semibold text-stone-700"
              >
                Operator Full Name *
              </label>
              <input
                id="demo-user-name"
                type="text"
                required
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  if (formFeedback) setFormFeedback(null);
                }}
                placeholder="e.g. Chinmayee Biswal"
                className="mt-1.5 min-h-[42px] w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="demo-user-email"
                className="block text-xs font-semibold text-stone-700"
              >
                Demo Staff Email (Non-Patient Operational ID) *
              </label>
              <input
                id="demo-user-email"
                type="email"
                required
                value={newWorkEmail}
                onChange={(e) => {
                  setNewWorkEmail(e.target.value);
                  if (formFeedback) setFormFeedback(null);
                }}
                placeholder="e.g. chinmayee.bbs@srkidney-demo.in"
                className="mt-1.5 min-h-[42px] w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 font-mono text-xs text-stone-900 focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Role Selection Interface */}
          <div>
            <p className="text-xs font-semibold text-stone-700">
              Role Selection Interface (Demo Assignment) *
            </p>
            <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {/* Locked Super Admin Card (explicitly non-selectable) */}
              <div
                aria-disabled="true"
                className="flex cursor-not-allowed flex-col justify-between rounded-xl border border-dashed border-stone-300 bg-stone-100/80 p-3 opacity-80"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-600">
                    <Lock className="h-3.5 w-3.5 text-orange-600" aria-hidden="true" />
                    <span>Super Admin</span>
                  </span>
                  <span className="text-[10px] font-semibold text-orange-700">Locked</span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-stone-500">
                  Cannot be self-granted or created via client UI.
                </p>
              </div>

              {ASSIGNABLE_ROLES.map((roleOption) => {
                const selected = newRole === roleOption;
                const Icon = ROLE_ICONS[roleOption];
                const accent = ROLE_CARD_ACCENTS[roleOption];
                return (
                  <button
                    key={roleOption}
                    type="button"
                    onClick={() => setNewRole(roleOption)}
                    className={`flex min-h-[72px] flex-col justify-between rounded-xl border p-3 text-left transition-all focus-visible:outline-2 focus-visible:outline-teal-600 ${
                      selected
                        ? `${accent.cardBorder} bg-teal-50/40 ring-2 ring-teal-500/30`
                        : 'border-stone-200 bg-white hover:border-stone-300 hover:bg-stone-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-900">
                        <Icon className={`h-3.5 w-3.5 ${accent.iconText}`} aria-hidden="true" />
                        <span>{roleOption}</span>
                      </span>
                      {selected && (
                        <CheckCircle2 className="h-4 w-4 text-teal-600" aria-hidden="true" />
                      )}
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-stone-600">
                      {roleOption === 'Unit Manager'
                        ? 'Unit beds, machines & shift roster'
                        : roleOption === 'Accountant'
                        ? 'Unit invoices, stock & CSV reports'
                        : 'Unit floor beds, machines & shifts'}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hospital Assignment Field + Linked Unit */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label
                htmlFor="demo-hospital-select"
                className="block text-xs font-semibold text-stone-700"
              >
                Hospital Assignment Field *
              </label>
              <select
                id="demo-hospital-select"
                value={newHospitalId}
                onChange={(e) => handleFormHospitalChange(e.target.value)}
                className="mt-1.5 min-h-[42px] w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-900 focus:border-teal-600 focus:outline-none"
              >
                {hospitals.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.code} · {h.name} ({h.city})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="demo-unit-select"
                className="block text-xs font-semibold text-stone-700"
              >
                Assigned Dialysis Unit *
              </label>
              <select
                id="demo-unit-select"
                value={newUnitId}
                onChange={(e) => setNewUnitId(e.target.value)}
                className="mt-1.5 min-h-[42px] w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-900 focus:border-teal-600 focus:outline-none"
              >
                {(unitsForFormHospital.length > 0 ? unitsForFormHospital : units).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.unitCode} · {u.unitName} ({u.totalBeds} Beds)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {formFeedback && (
            <div
              role="status"
              className={`rounded-xl border px-4 py-3 text-xs font-medium ${
                formFeedback.type === 'error'
                  ? 'border-rose-200 bg-rose-50 text-rose-900'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
              }`}
            >
              {formFeedback.message}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-4">
            <p className="text-xs text-stone-500">
              Adds demo operator locally for UI preview only. Does not write to Firestore or grant
              real access.
            </p>
            <button
              type="submit"
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 via-rose-500 to-teal-600 px-5 py-2 text-xs font-semibold text-white whitespace-nowrap shadow-xs transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-orange-500"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>Add Demo User</span>
            </button>
          </div>
        </form>
      </section>

      {/* Demo User List (Responsive Desktop Table & Mobile Cards) */}
      <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
        <div className="flex flex-col justify-between gap-4 border-b border-stone-200 bg-gradient-to-r from-[#FFFDF9] via-white to-teal-50/40 px-5 py-4 lg:flex-row lg:items-center">
          <div>
            <h3 className="font-display text-base font-bold text-stone-900">
              Demo Operator Roster ({filteredDemoUsers.length})
            </h3>
            <p className="mt-0.5 text-xs text-stone-500">
              Shows each demo user&apos;s role, assigned partner hospital, dialysis unit, and
              editable non-admin demo assignments.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-stone-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, hospital, unit..."
                aria-label="Search demo operators"
                className="min-h-[40px] w-full rounded-xl border border-stone-300 bg-white py-2 pr-3 pl-9 text-xs text-stone-900 focus:border-teal-600 focus:outline-none sm:w-64"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-stone-200 bg-stone-100 p-1">
              {(['ALL', ...ALL_ROLES] as const).map((filterOption) => (
                <button
                  key={filterOption}
                  type="button"
                  onClick={() => setRoleFilter(filterOption)}
                  className={`min-h-[32px] rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                    roleFilter === filterOption
                      ? 'bg-gradient-to-r from-teal-600 to-emerald-600 text-white shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {filterOption === 'ALL' ? 'All Roles' : filterOption}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[920px] border-collapse text-left">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50/90 text-xs font-semibold text-stone-700">
                <th className="px-5 py-3">Operator &amp; Code</th>
                <th className="px-4 py-3">Role Assignment (Demo)</th>
                <th className="px-4 py-3">Assigned Hospital</th>
                <th className="px-4 py-3">Assigned Unit</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Demo Activity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-sm">
              {filteredDemoUsers.map((user) => {
                const hospital = hospitals.find((h) => h.id === user.hospitalId);
                const unit = units.find((u) => u.id === user.unitId);
                const isSuperAdminRow = user.role === 'Super Admin';
                return (
                  <tr key={user.id} className="hover:bg-teal-50/25">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-stone-900">{user.fullName}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-stone-500">
                        {user.staffCode} · {user.workEmail}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      {isSuperAdminRow ? (
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1.5 text-xs font-bold text-orange-900 whitespace-nowrap">
                          <Lock className="h-3 w-3 text-orange-600" aria-hidden="true" />
                          <span>Super Admin (Locked)</span>
                        </span>
                      ) : (
                        <select
                          value={user.role}
                          onChange={(e) => handleDemoUserRoleChange(user.id, e.target.value)}
                          aria-label={`Demo role for ${user.fullName}`}
                          className="min-h-[36px] rounded-lg border border-teal-200 bg-teal-50/60 px-2.5 py-1 text-xs font-semibold text-teal-900 focus:border-teal-600 focus:outline-none"
                        >
                          {ASSIGNABLE_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      {isSuperAdminRow ? (
                        <span className="text-xs font-semibold text-orange-800">
                          All Network Hospitals (Central)
                        </span>
                      ) : (
                        <select
                          value={user.hospitalId}
                          onChange={(e) => handleDemoUserHospitalChange(user.id, e.target.value)}
                          aria-label={`Assigned hospital for ${user.fullName}`}
                          className="min-h-[36px] max-w-[230px] rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-800 focus:border-teal-600 focus:outline-none"
                        >
                          {hospitals.map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.code} · {h.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      {isSuperAdminRow ? (
                        <span className="font-mono text-xs font-semibold text-stone-600">
                          CENTRAL-ALL
                        </span>
                      ) : (
                        <div>
                          <p className="font-mono text-xs font-semibold text-teal-800">
                            {unit?.unitCode || user.unitId}
                          </p>
                          <p className="text-[11px] text-stone-500">
                            {unit ? `${unit.unitName} · ${unit.totalBeds} Beds` : hospital?.city}
                          </p>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusLabel
                        label={user.status}
                        tone={
                          user.status === 'Active'
                            ? 'success'
                            : user.status === 'Pending Review'
                            ? 'warning'
                            : 'info'
                        }
                      />
                    </td>
                    <td className="px-5 py-3.5 text-right text-xs text-stone-500">
                      {user.lastActiveLabel}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Card List */}
        <div className="divide-y divide-stone-200 md:hidden">
          {filteredDemoUsers.map((user) => {
            const hospital = hospitals.find((h) => h.id === user.hospitalId);
            const unit = units.find((u) => u.id === user.unitId);
            const isSuperAdminRow = user.role === 'Super Admin';
            return (
              <div key={user.id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-display text-sm font-bold text-stone-900">
                      {user.fullName}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-stone-500">
                      {user.staffCode} · {user.workEmail}
                    </p>
                  </div>
                  <StatusLabel
                    label={user.status}
                    tone={
                      user.status === 'Active'
                        ? 'success'
                        : user.status === 'Pending Review'
                        ? 'warning'
                        : 'info'
                    }
                  />
                </div>

                <div className="grid grid-cols-1 gap-2.5">
                  <div>
                    <span className="block text-[11px] font-semibold text-stone-500">
                      Role (Demo)
                    </span>
                    {isSuperAdminRow ? (
                      <span className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1.5 text-xs font-bold text-orange-900">
                        <Lock className="h-3 w-3 text-orange-600" aria-hidden="true" />
                        <span>Super Admin (Locked)</span>
                      </span>
                    ) : (
                      <select
                        value={user.role}
                        onChange={(e) => handleDemoUserRoleChange(user.id, e.target.value)}
                        aria-label={`Demo role for ${user.fullName}`}
                        className="mt-1 min-h-[44px] w-full rounded-xl border border-teal-200 bg-teal-50/60 px-3 text-xs font-semibold text-teal-900 focus:border-teal-600 focus:outline-none"
                      >
                        {ASSIGNABLE_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div>
                    <span className="block text-[11px] font-semibold text-stone-500">
                      Assigned Hospital &amp; Unit
                    </span>
                    {isSuperAdminRow ? (
                      <p className="mt-1 text-xs font-semibold text-orange-800">
                        All Network Hospitals · CENTRAL-ALL
                      </p>
                    ) : (
                      <>
                        <select
                          value={user.hospitalId}
                          onChange={(e) => handleDemoUserHospitalChange(user.id, e.target.value)}
                          aria-label={`Assigned hospital for ${user.fullName}`}
                          className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-xs font-medium text-stone-800 focus:border-teal-600 focus:outline-none"
                        >
                          {hospitals.map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.code} · {h.name}
                            </option>
                          ))}
                        </select>
                        <p className="mt-1 font-mono text-[11px] font-semibold text-teal-800">
                          Unit: {unit?.unitCode || user.unitId}
                          {unit ? ` · ${unit.unitName}` : hospital ? ` · ${hospital.city}` : ''}
                        </p>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {filteredDemoUsers.length === 0 && (
          <div className="p-10 text-center">
            <Users className="mx-auto h-8 w-8 text-teal-600" aria-hidden="true" />
            <p className="mt-2 text-sm font-semibold text-stone-900">
              No demo users match the active filter
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setRoleFilter('ALL');
              }}
              className="mt-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50"
            >
              <Plus className="h-3.5 w-3.5 rotate-45" aria-hidden="true" />
              <span>Reset Filters</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
