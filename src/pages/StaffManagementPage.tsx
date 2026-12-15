import React, { useEffect, useState } from 'react';
import {
  Ban,
  CalendarDays,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  LayoutGrid,
  List,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import {
  CredentialDispatchResponse,
  generateSecureStaffCredentials,
} from '../firebase';
import {
  DialysisUnit,
  PartnerHospital,
  PortalUserProfile,
  PreApprovedOperator,
  RosterDayKey,
  RosterShiftValue,
  SignupRequestRecord,
  StaffMember,
  StaffRoleType,
  UserRole,
  WeeklyStaffRosterEntry,
} from '../types';
import {
  getDefaultRosterDays,
  ROSTER_DAYS,
  ROSTER_WEEK_OPTIONS,
} from '../data/sampleData';
import { Modal } from '../components/Modal';
import { StatusLabel } from '../components/StatusLabel';

interface StaffManagementPageProps {
  activeRole: UserRole;
  assignedUnitId: string;
  initialFilterUnitId?: string;
  initialViewMode?: 'by_unit' | 'weekly_roster' | 'approvals' | 'table';
  openCreateLoginSignal?: number;
  onClearInitialFilter?: () => void;
  hospitals: PartnerHospital[];
  units: DialysisUnit[];
  staff: StaffMember[];
  weeklyRoster: WeeklyStaffRosterEntry[];
  signupRequests?: SignupRequestRecord[];
  portalUserProfiles?: PortalUserProfile[];
  preApprovedOperators?: PreApprovedOperator[];
  portalSyncError?: string;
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
  onCreateStaffCredentials?: (payload: {
    displayName: string;
    loginIdentifier?: string;
    password?: string;
    role: 'Unit Manager' | 'Accountant';
    unitId: string;
    recipientEmail?: string;
    recipientPhone?: string;
    addToStaffDirectory?: boolean;
  }) => Promise<{
    uid: string;
    loginId: string;
    password: string;
    authEmail: string;
    delivery?: CredentialDispatchResponse;
  }>;
  onCreatePreApproval?: (payload: {
    displayName: string;
    contact: string;
    role: 'Unit Manager' | 'Accountant';
    unitId: string;
  }) => Promise<void>;
  onTogglePreApprovalStatus?: (invite: PreApprovedOperator) => Promise<void>;
  onDeletePreApproval?: (inviteId: string) => Promise<void>;
  onRejectSignupRequest?: (uid: string) => Promise<void>;
  onRemovePortalUser?: (uid: string) => Promise<void>;
  onTerminatePortalUser?: (uid: string) => Promise<void>;
  onTerminateStaffMember?: (member: StaffMember) => Promise<void>;
  onAddStaff: (member: Omit<StaffMember, 'id' | 'staffCode'>) => void;
  onRemoveStaff: (staffId: string) => void;
  onUpdateStaffRole: (staffId: string, nextRole: StaffRoleType) => void;
  onApproveStaffUnit: (
    staffId: string,
    unitId: string,
    approvalStatus: 'Approved' | 'Pending'
  ) => void;
  onUpdateRosterCell: (
    staffId: string,
    unitId: string,
    weekStartDate: string,
    day: RosterDayKey,
    shift: RosterShiftValue
  ) => void;
  onAutoFillWeekRoster: (targetUnitId: string, weekStartDate: string) => void;
  onCycleStaffStatus: (staffId: string) => void;
}

const ROLE_CARD_STYLES: Record<UserRole, { card: string; title: string; badge: string }> = {
  Admin: {
    card: 'border-orange-200 bg-gradient-to-br from-orange-50 via-white to-rose-50/60',
    title: 'text-orange-900',
    badge: 'text-orange-700',
  },
  Accountant: {
    card: 'border-fuchsia-200 bg-gradient-to-br from-fuchsia-50 via-white to-pink-50/60',
    title: 'text-fuchsia-900',
    badge: 'text-fuchsia-700',
  },
  'Unit Manager': {
    card: 'border-teal-200 bg-gradient-to-br from-teal-50 via-white to-emerald-50/60',
    title: 'text-teal-900',
    badge: 'text-teal-700',
  },
};

const SHIFT_CELL_STYLES: Record<RosterShiftValue, string> = {
  Morning: 'border-amber-200 bg-amber-50 text-amber-900',
  Afternoon: 'border-orange-200 bg-orange-50 text-orange-900',
  Evening: 'border-fuchsia-200 bg-fuchsia-50 text-fuchsia-900',
  'Day Office': 'border-teal-200 bg-teal-50 text-teal-900',
  Off: 'border-stone-200 bg-stone-100 text-stone-600',
  Leave: 'border-rose-200 bg-rose-50 text-rose-800',
};

const ROSTER_SHIFT_OPTIONS: RosterShiftValue[] = [
  'Morning',
  'Afternoon',
  'Evening',
  'Day Office',
  'Off',
  'Leave',
];

function suggestStaffLoginId(
  role: 'Unit Manager' | 'Accountant',
  name: string,
  unitCode?: string
): string {
  return generateSecureStaffCredentials(role, name, unitCode).loginId;
}

function generateStaffPassword(): string {
  return generateSecureStaffCredentials('Unit Manager', 'staff').password;
}

export const StaffManagementPage: React.FC<StaffManagementPageProps> = ({
  activeRole,
  assignedUnitId,
  initialFilterUnitId,
  initialViewMode,
  openCreateLoginSignal = 0,
  onClearInitialFilter,
  hospitals,
  units,
  staff,
  weeklyRoster,
  signupRequests = [],
  portalUserProfiles = [],
  preApprovedOperators = [],
  portalSyncError = '',
  onApprovePortalUser,
  onCreateStaffCredentials,
  onCreatePreApproval,
  onTogglePreApprovalStatus,
  onDeletePreApproval,
  onRejectSignupRequest,
  onRemovePortalUser,
  onTerminatePortalUser,
  onTerminateStaffMember,
  onAddStaff,
  onRemoveStaff,
  onUpdateStaffRole,
  onApproveStaffUnit,
  onUpdateRosterCell,
  onAutoFillWeekRoster,
  onCycleStaffStatus,
}) => {
  const isAdmin = activeRole === 'Admin';
  const canPrepareRoster = activeRole === 'Admin' || activeRole === 'Unit Manager';
  const assignedUnit = units.find((u) => u.id === assignedUnitId) || units[0];

  const [search, setSearch] = useState('');
  const [portalRoleFilter, setPortalRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [unitFilter, setUnitFilter] = useState<string>(initialFilterUnitId || 'ALL');
  const [dutyFilter, setDutyFilter] = useState<'ALL' | StaffMember['status']>('ALL');
  const [selectedWeek, setSelectedWeek] = useState<string>(ROSTER_WEEK_OPTIONS[0].weekStartDate);
  const [viewMode, setViewMode] = useState<'by_unit' | 'weekly_roster' | 'approvals' | 'table'>(
    initialViewMode && (activeRole === 'Admin' || initialViewMode !== 'approvals')
      ? initialViewMode
      : activeRole === 'Admin'
      ? 'by_unit'
      : activeRole === 'Unit Manager'
      ? 'weekly_roster'
      : 'table'
  );
  const [addOpen, setAddOpen] = useState(false);
  const [staffToRemove, setStaffToRemove] = useState<StaffMember | null>(null);
  const [manualApproveOpen, setManualApproveOpen] = useState(false);
  const [approveMode, setApproveMode] = useState<'contact' | 'uid'>('contact');
  const [profileToRemove, setProfileToRemove] = useState<PortalUserProfile | null>(null);
  const [requestDrafts, setRequestDrafts] = useState<
    Record<string, { role: UserRole; unitId: string }>
  >({});
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [approvalFeedback, setApprovalFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [preApproveForm, setPreApproveForm] = useState<{
    displayName: string;
    contact: string;
    role: 'Unit Manager' | 'Accountant';
    unitId: string;
  }>({
    displayName: '',
    contact: '',
    role: 'Unit Manager',
    unitId: units[0]?.id || '',
  });
  const [manualUser, setManualUser] = useState<{
    uid: string;
    displayName: string;
    contact: string;
    role: UserRole;
    unitId: string;
  }>({
    uid: '',
    displayName: '',
    contact: '',
    role: 'Unit Manager',
    unitId: units[0]?.id || '',
  });
  const [staffToTerminate, setStaffToTerminate] = useState<StaffMember | null>(null);
  const [profileToTerminate, setProfileToTerminate] = useState<PortalUserProfile | null>(null);
  const [terminateSubmitting, setTerminateSubmitting] = useState(false);
  const [createCredOpen, setCreateCredOpen] = useState(false);
  const [showCredPassword, setShowCredPassword] = useState(true);
  const [credForm, setCredForm] = useState<{
    displayName: string;
    loginIdentifier: string;
    password: string;
    role: 'Unit Manager' | 'Accountant';
    unitId: string;
    recipientEmail: string;
    recipientPhone: string;
    addToStaffDirectory: boolean;
  }>({
    displayName: '',
    loginIdentifier: '',
    password: '',
    role: 'Unit Manager',
    unitId: units[0]?.id || '',
    recipientEmail: '',
    recipientPhone: '',
    addToStaffDirectory: true,
  });
  const [credError, setCredError] = useState('');
  const [credSubmitting, setCredSubmitting] = useState(false);
  const [issuedCredentials, setIssuedCredentials] = useState<{
    displayName: string;
    loginId: string;
    password: string;
    role: 'Unit Manager' | 'Accountant';
    unitLabel: string;
    recipientEmail?: string;
    recipientPhone?: string;
    delivery?: CredentialDispatchResponse;
  } | null>(null);
  const [credCopied, setCredCopied] = useState(false);

  const openCreateLoginModal = (prefill?: {
    displayName?: string;
    role?: 'Unit Manager' | 'Accountant';
    unitId?: string;
    recipientEmail?: string;
    recipientPhone?: string;
    addToStaffDirectory?: boolean;
  }) => {
    const targetRole = prefill?.role || 'Unit Manager';
    const targetUnitId =
      prefill?.unitId && units.some((u) => u.id === prefill.unitId)
        ? prefill.unitId
        : units[0]?.id || '';
    const targetUnit = units.find((u) => u.id === targetUnitId);
    const targetName = prefill?.displayName || '';
    const generated = generateSecureStaffCredentials(
      targetRole,
      targetName,
      targetUnit?.unitCode
    );
    setCredError('');
    setIssuedCredentials(null);
    setCredCopied(false);
    setShowCredPassword(true);
    setCredForm({
      displayName: targetName,
      loginIdentifier: generated.loginId,
      password: generated.password,
      role: targetRole,
      unitId: targetUnitId,
      recipientEmail: prefill?.recipientEmail || '',
      recipientPhone: prefill?.recipientPhone || '',
      addToStaffDirectory: prefill?.addToStaffDirectory ?? true,
    });
    setCreateCredOpen(true);
  };

  useEffect(() => {
    if (initialFilterUnitId) {
      setUnitFilter(initialFilterUnitId);
    }
  }, [initialFilterUnitId]);

  useEffect(() => {
    if (initialViewMode && (activeRole === 'Admin' || initialViewMode !== 'approvals')) {
      setViewMode(initialViewMode);
    }
  }, [initialViewMode, activeRole]);

  useEffect(() => {
    if (activeRole === 'Admin' && openCreateLoginSignal > 0) {
      setViewMode('approvals');
      openCreateLoginModal({ addToStaffDirectory: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCreateLoginSignal, activeRole]);

  useEffect(() => {
    setViewMode(
      initialViewMode && (activeRole === 'Admin' || initialViewMode !== 'approvals')
        ? initialViewMode
        : activeRole === 'Admin'
        ? 'by_unit'
        : activeRole === 'Unit Manager'
        ? 'weekly_roster'
        : 'table'
    );
    if (activeRole !== 'Admin') {
      setAddOpen(false);
      setStaffToRemove(null);
      setStaffToTerminate(null);
      setManualApproveOpen(false);
      setCreateCredOpen(false);
      setProfileToRemove(null);
      setProfileToTerminate(null);
    }
  }, [activeRole, initialViewMode]);

  const [newStaff, setNewStaff] = useState<{
    fullName: string;
    role: StaffRoleType;
    portalRole: UserRole;
    hospitalId: string;
    unitApprovalStatus: 'Approved' | 'Pending';
    shift: StaffMember['shift'];
    certification: string;
    issueLoginCredentials: boolean;
    recipientEmail: string;
    recipientPhone: string;
  }>({
    fullName: '',
    role: 'Dialysis Technician',
    portalRole: 'Unit Manager',
    hospitalId: hospitals[0]?.id || 'CENTRAL',
    unitApprovalStatus: 'Approved',
    shift: 'Morning',
    certification: 'Certified HD Technician',
    issueLoginCredentials: true,
    recipientEmail: '',
    recipientPhone: '',
  });
  const [addError, setAddError] = useState('');
  const [addSubmitting, setAddSubmitting] = useState(false);

  const roleScopedStaff = isAdmin
    ? staff
    : staff.filter((member) => member.unitId === assignedUnit?.id);

  const unitScopedLeads = staff.filter(
    (m) => m.role === 'Unit Manager' || m.role === 'Accountant'
  );
  const pendingSignupRequests = signupRequests.filter((r) => r.status === 'Pending');
  const pendingPortalProfilesCount = portalUserProfiles.filter(
    (p) => p.unitApprovalStatus === 'Pending'
  ).length;
  const pendingApprovalsCount =
    pendingSignupRequests.length +
    pendingPortalProfilesCount +
    unitScopedLeads.filter((m) => m.unitApprovalStatus === 'Pending').length;

  const getDraftForRequest = (req: SignupRequestRecord): { role: UserRole; unitId: string } => {
    const existing = requestDrafts[req.uid];
    if (existing) return existing;
    const defaultRole: UserRole =
      req.requestedRole === 'Accountant' || req.requestedRole === 'Unit Manager'
        ? req.requestedRole
        : 'Unit Manager';
    const matchingUnit =
      req.requestedUnitId && units.some((u) => u.id === req.requestedUnitId)
        ? req.requestedUnitId
        : units[0]?.id || '';
    return { role: defaultRole, unitId: matchingUnit };
  };

  const handleManualApproveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !onApprovePortalUser) return;
    const cleanUid = manualUser.uid.trim();
    const cleanName = manualUser.displayName.trim();
    const cleanContact = manualUser.contact.trim();
    const targetUnitId = manualUser.unitId || units[0]?.id || '';

    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) {
      setApprovalFeedback({
        type: 'error',
        message: 'Enter a valid Firebase User UID (alphanumeric, dashes, or underscores).',
      });
      return;
    }
    if (!cleanName || !cleanContact) {
      setApprovalFeedback({
        type: 'error',
        message: 'Full name and either email or mobile number are required.',
      });
      return;
    }
    if (!targetUnitId) {
      setApprovalFeedback({
        type: 'error',
        message: 'Select a valid Dialysis Unit before approving access.',
      });
      return;
    }

    const isEmail = cleanContact.includes('@');
    setBusyUid(cleanUid);
    setApprovalFeedback(null);
    try {
      await onApprovePortalUser({
        uid: cleanUid,
        displayName: cleanName,
        ...(isEmail ? { email: cleanContact } : { phoneNumber: cleanContact }),
        role: manualUser.role,
        unitId: targetUnitId,
        unitApprovalStatus: 'Approved',
      });
      setApprovalFeedback({
        type: 'success',
        message: `${cleanName} approved as ${manualUser.role}. They can now log in to their unit.`,
      });
      setManualUser({
        uid: '',
        displayName: '',
        contact: '',
        role: 'Unit Manager',
        unitId: units[0]?.id || '',
      });
      setManualApproveOpen(false);
    } catch (err) {
      setApprovalFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to save portal approval.',
      });
    } finally {
      setBusyUid(null);
    }
  };

  const filteredStaff = roleScopedStaff.filter((member) => {
    const matchesRole = portalRoleFilter === 'ALL' || member.portalRole === portalRoleFilter;
    const matchesUnit = !isAdmin || unitFilter === 'ALL' || member.unitId === unitFilter;
    const matchesDuty = dutyFilter === 'ALL' || member.status === dutyFilter;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      member.fullName.toLowerCase().includes(q) ||
      member.role.toLowerCase().includes(q) ||
      member.staffCode.toLowerCase().includes(q) ||
      member.certification.toLowerCase().includes(q);
    return matchesRole && matchesUnit && matchesDuty && matchesQuery;
  });

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !newStaff.fullName.trim()) return;
    setAddError('');
    const targetHospitalId = newStaff.hospitalId;
    const targetUnitId =
      newStaff.hospitalId === 'CENTRAL'
        ? 'CENTRAL'
        : units.find((u) => u.hospitalId === newStaff.hospitalId)?.id || 'CENTRAL';

    const isPortalLoginRole =
      newStaff.role === 'Unit Manager' || newStaff.role === 'Accountant';

    if (isPortalLoginRole && newStaff.issueLoginCredentials && onCreateStaffCredentials) {
      const hasEmail = Boolean(newStaff.recipientEmail.trim());
      const hasPhone = Boolean(newStaff.recipientPhone.trim());
      if (!hasEmail && !hasPhone) {
        setAddError(
          'Enter the staff member Mobile Number (for SMS) or Email address to send their auto-generated Login ID & Password.'
        );
        return;
      }
      const resolvedUnitId = targetUnitId === 'CENTRAL' ? units[0]?.id || '' : targetUnitId;
      if (!resolvedUnitId) {
        setAddError('Select a dialysis unit hospital for this portal account.');
        return;
      }

      setAddSubmitting(true);
      try {
        const result = await onCreateStaffCredentials({
          displayName: newStaff.fullName.trim(),
          role: newStaff.role as 'Unit Manager' | 'Accountant',
          unitId: resolvedUnitId,
          recipientEmail: newStaff.recipientEmail.trim() || undefined,
          recipientPhone: newStaff.recipientPhone.trim() || undefined,
          addToStaffDirectory: true,
        });
        const unitObj = units.find((u) => u.id === resolvedUnitId);
        setAddOpen(false);
        setNewStaff({
          fullName: '',
          role: 'Dialysis Technician',
          portalRole: 'Unit Manager',
          hospitalId: hospitals[0]?.id || 'CENTRAL',
          unitApprovalStatus: 'Approved',
          shift: 'Morning',
          certification: 'Certified HD Technician',
          issueLoginCredentials: true,
          recipientEmail: '',
          recipientPhone: '',
        });
        setIssuedCredentials({
          displayName: newStaff.fullName.trim(),
          loginId: result.loginId,
          password: result.password,
          role: newStaff.role as 'Unit Manager' | 'Accountant',
          unitLabel: unitObj ? `${unitObj.unitCode} · ${unitObj.unitName}` : resolvedUnitId,
          recipientEmail: newStaff.recipientEmail.trim() || undefined,
          recipientPhone: newStaff.recipientPhone.trim() || undefined,
          delivery: result.delivery,
        });
        setCredCopied(false);
        setCreateCredOpen(true);
      } catch (err) {
        setAddError(
          err instanceof Error
            ? err.message
            : 'Unable to auto-generate and dispatch staff login credentials.'
        );
      } finally {
        setAddSubmitting(false);
      }
      return;
    }

    onAddStaff({
      fullName: newStaff.fullName.trim(),
      role: newStaff.role,
      portalRole: newStaff.portalRole,
      hospitalId: targetHospitalId,
      unitId: targetUnitId,
      unitApprovalStatus: newStaff.unitApprovalStatus,
      shift: newStaff.shift,
      certification: newStaff.certification.trim() || 'Dialysis Ops Certified',
      status: 'On Duty',
      contactEmail: newStaff.recipientEmail.trim() || undefined,
      contactPhone: newStaff.recipientPhone.trim() || undefined,
    });
    setNewStaff({
      fullName: '',
      role: 'Dialysis Technician',
      portalRole: 'Unit Manager',
      hospitalId: hospitals[0]?.id || 'CENTRAL',
      unitApprovalStatus: 'Approved',
      shift: 'Morning',
      certification: 'Certified HD Technician',
      issueLoginCredentials: true,
      recipientEmail: '',
      recipientPhone: '',
    });
    setAddOpen(false);
  };

  // Build grouped unit buckets for Admin's "By Unit" view
  const unitGroups = [
    ...units
      .filter((u) => unitFilter === 'ALL' || u.id === unitFilter)
      .map((unit) => ({
        id: unit.id,
        code: unit.unitCode,
        title: unit.unitName,
        hospitalName: hospitals.find((h) => h.id === unit.hospitalId)?.name || '',
        members: filteredStaff.filter((m) => m.unitId === unit.id),
      })),
    ...(unitFilter === 'ALL' || unitFilter === 'CENTRAL'
      ? [
          {
            id: 'CENTRAL',
            code: 'CENTRAL-OPS',
            title: 'Central Network Office',
            hospitalName: 'Bhubaneswar HQ',
            members: filteredStaff.filter((m) => m.unitId === 'CENTRAL'),
          },
        ]
      : []),
  ].filter((group) => group.members.length > 0);

  return (
    <div className="space-y-6">
      {/* Role Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {(['Admin', 'Accountant', 'Unit Manager'] as UserRole[]).map((role) => {
          const count = roleScopedStaff.filter((s) => s.portalRole === role).length;
          const style = ROLE_CARD_STYLES[role];
          return (
            <div key={role} className={`rounded-xl border p-4 ${style.card}`}>
              <p className={`text-xs font-semibold ${style.title}`}>
                {isAdmin ? 'Portal Access Group (Placeholder)' : `${assignedUnit?.unitCode} Staff`}
              </p>
              <div className="mt-1.5 flex items-baseline justify-between">
                <p className="font-display text-lg font-bold text-slate-900">{role}</p>
                <span className={`font-mono text-sm font-bold tabular-nums ${style.badge}`}>
                  {count} staff
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div className="flex flex-1 flex-wrap items-center gap-3">
            <div className="relative min-w-[210px] flex-1 sm:max-w-xs">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-violet-500"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, role, or staff ID..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm focus:border-violet-600 focus:outline-none"
              />
            </div>

            {isAdmin ? (
              <select
                value={unitFilter}
                onChange={(e) => {
                  setUnitFilter(e.target.value);
                  onClearInitialFilter?.();
                }}
                aria-label="Filter staff by dialysis unit"
                className="rounded-lg border border-teal-200 bg-teal-50/40 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-teal-600 focus:outline-none"
              >
                <option value="ALL">All Units &amp; Central ({roleScopedStaff.length})</option>
                <option value="CENTRAL">Central Network Office</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.unitCode} · {u.unitName}
                  </option>
                ))}
              </select>
            ) : (
              <span className="rounded-md border border-teal-200 bg-teal-50 px-3 py-1.5 font-mono text-xs font-semibold text-teal-800">
                Unit: {assignedUnit?.unitCode}
              </span>
            )}

            <select
              value={dutyFilter}
              onChange={(e) => setDutyFilter(e.target.value as 'ALL' | StaffMember['status'])}
              aria-label="Filter staff by duty status"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-violet-600 focus:outline-none"
            >
              <option value="ALL">All Duty States</option>
              <option value="On Duty">On Duty Now</option>
              <option value="Off Shift">Off Shift</option>
              <option value="On Leave">On Leave</option>
              <option value="Terminated">Terminated</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setViewMode('by_unit')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                    viewMode === 'by_unit'
                      ? 'bg-white text-violet-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>By Unit</span>
                </button>
              )}
              {canPrepareRoster && (
                <button
                  type="button"
                  onClick={() => setViewMode('weekly_roster')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                    viewMode === 'weekly_roster'
                      ? 'bg-white text-teal-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Weekly Roster</span>
                </button>
              )}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setViewMode('approvals')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                    viewMode === 'approvals'
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Unit Approvals</span>
                  {pendingApprovalsCount > 0 && (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-800 tabular-nums">
                      {pendingApprovalsCount}
                    </span>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                  viewMode === 'table'
                    ? 'bg-white text-violet-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Table</span>
              </button>
            </div>

            {isAdmin ? (
              <div className="flex flex-wrap items-center gap-2">
                {onCreateStaffCredentials && (
                  <button
                    type="button"
                    onClick={() => openCreateLoginModal({ addToStaffDirectory: true })}
                    className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-orange-500 to-rose-500 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shadow-xs hover:opacity-95"
                  >
                    <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Create Staff Login ID</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAddOpen(true)}
                  className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-teal-600 to-emerald-600 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shadow-xs hover:opacity-95"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Add Staff Member</span>
                </button>
              </div>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600">
                <ShieldCheck className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                <span>
                  {activeRole === 'Unit Manager'
                    ? 'Unit Manager: Weekly roster editable · Add/Remove Admin only'
                    : 'Accountant: View-only directory · Staff roster restricted to Admin & Unit Manager'}
                </span>
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
          <span className="mr-1 text-xs font-medium text-slate-500">Portal Role:</span>
          {(['ALL', 'Admin', 'Accountant', 'Unit Manager'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setPortalRoleFilter(r)}
              className={`rounded-md px-3 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                portalRoleFilter === r
                  ? 'bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white shadow-xs'
                  : 'bg-stone-100 text-stone-600 hover:text-stone-900'
              }`}
            >
              {r === 'ALL' ? 'All Roles' : r}
            </button>
          ))}
        </div>
      </div>

      {/* View 1: Grouped By Unit Roster (Admin default) */}
      {isAdmin && viewMode === 'by_unit' ? (
        unitGroups.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
            <Users className="mx-auto h-8 w-8 text-violet-400" aria-hidden="true" />
            <p className="mt-2 text-sm font-semibold text-slate-900">
              No staff records match filter
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {unitGroups.map((group) => {
              const onDutyCount = group.members.filter((m) => m.status === 'On Duty').length;
              return (
                <section
                  key={group.id}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                >
                  <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-violet-50/70 via-white to-teal-50/60 px-5 py-3.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-teal-700">{group.code}</span>
                        <span className="text-slate-400">·</span>
                        <span className="truncate text-slate-600">{group.hospitalName}</span>
                      </div>
                      <h3 className="font-display mt-0.5 truncate text-sm font-bold text-slate-900">
                        {group.title}
                      </h3>
                    </div>
                    <div className="shrink-0 text-right">
                      <span className="font-mono text-xs font-bold text-emerald-700 tabular-nums">
                        {onDutyCount} On Duty
                      </span>
                      <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {group.members.length} total assigned
                      </p>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {group.members.map((member) => (
                      <div
                        key={member.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 hover:bg-violet-50/20"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-900">{member.fullName}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <select
                              value={member.role}
                              disabled={member.status === 'Terminated'}
                              onChange={(e) =>
                                onUpdateStaffRole(member.id, e.target.value as StaffRoleType)
                              }
                              aria-label={`Select role for ${member.fullName}`}
                              className="rounded-md border border-teal-200 bg-teal-50/70 px-2 py-0.5 text-xs font-medium text-teal-900 focus:border-teal-600 focus:outline-none disabled:opacity-60"
                            >
                              <option value="Unit Manager">Unit Manager</option>
                              <option value="Dialysis Technician">Dialysis Technician</option>
                              <option value="Staff Nurse">Staff Nurse</option>
                              <option value="Nephrologist (Visiting)">Nephrologist (Visiting)</option>
                              <option value="Accountant">Accountant</option>
                              <option value="Network Admin">Network Admin</option>
                            </select>
                            <span>· {member.shift} Shift</span>
                            <span className="font-mono">· {member.staffCode}</span>
                            {member.loginId && (
                              <span className="rounded bg-orange-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-orange-700">
                                ID: {member.loginId}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <StatusLabel
                            label={member.status}
                            tone={
                              member.status === 'On Duty'
                                ? 'success'
                                : member.status === 'Terminated'
                                ? 'danger'
                                : member.status === 'Off Shift'
                                ? 'neutral'
                                : 'warning'
                            }
                          />
                          {onCreateStaffCredentials &&
                            member.status !== 'Terminated' &&
                            (member.role === 'Unit Manager' || member.role === 'Accountant') && (
                              <button
                                type="button"
                                onClick={() =>
                                  openCreateLoginModal({
                                    displayName: member.fullName,
                                    role: member.role as 'Unit Manager' | 'Accountant',
                                    unitId: member.unitId,
                                    recipientEmail: member.contactEmail,
                                    recipientPhone: member.contactPhone,
                                    addToStaffDirectory: false,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 whitespace-nowrap"
                              >
                                <KeyRound className="h-3 w-3" aria-hidden="true" />
                                <span>Create ID</span>
                              </button>
                            )}
                          {member.status !== 'Terminated' && (
                            <button
                              type="button"
                              onClick={() => onCycleStaffStatus(member.id)}
                              className="text-xs font-semibold text-violet-700 hover:underline whitespace-nowrap"
                            >
                              Toggle
                            </button>
                          )}
                          {onTerminateStaffMember && member.status !== 'Terminated' && (
                            <button
                              type="button"
                              onClick={() => setStaffToTerminate(member)}
                              aria-label={`Terminate ${member.fullName}`}
                              className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap"
                            >
                              <Ban className="h-3 w-3" aria-hidden="true" />
                              <span>Terminate</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setStaffToRemove(member)}
                            aria-label={`Remove ${member.fullName}`}
                            className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 whitespace-nowrap"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )
      ) : canPrepareRoster && viewMode === 'weekly_roster' ? (
        /* View 2: Weekly Shift Roster (Mon-Sun) - Admin & Unit Manager only */
        <section className="overflow-hidden rounded-xl border border-teal-200 bg-white">
          <div className="flex flex-col justify-between gap-4 border-b border-teal-100 bg-gradient-to-r from-teal-50/75 via-white to-violet-50/60 p-5 lg:flex-row lg:items-center">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Weekly Staff Roster Schedule (Mon–Sun)
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                {isAdmin
                  ? 'Admin can prepare and adjust weekly shifts across any dialysis unit.'
                  : `Unit Manager (${assignedUnit?.unitCode}): Prepare and customize weekly shifts for your unit staff.`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={selectedWeek}
                onChange={(e) => setSelectedWeek(e.target.value)}
                aria-label="Select roster week"
                className="rounded-lg border border-teal-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-teal-600 focus:outline-none"
              >
                {ROSTER_WEEK_OPTIONS.map((w) => (
                  <option key={w.weekStartDate} value={w.weekStartDate}>
                    {w.label}
                  </option>
                ))}
              </select>

              {canPrepareRoster && (
                <button
                  type="button"
                  onClick={() =>
                    onAutoFillWeekRoster(
                      isAdmin ? unitFilter : assignedUnit?.id || '',
                      selectedWeek
                    )
                  }
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-gradient-to-r from-teal-600 to-blue-600 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shadow-xs hover:opacity-95"
                >
                  <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Prepare / Auto-Fill Week</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  const headers = ['Staff Code', 'Full Name', 'Role', 'Unit', ...ROSTER_DAYS];
                  const rows = filteredStaff.map((member) => {
                    const existing = weeklyRoster.find(
                      (r) => r.staffId === member.id && r.weekStartDate === selectedWeek
                    );
                    const days = existing ? existing.days : getDefaultRosterDays(member, 0);
                    const u = units.find((item) => item.id === member.unitId);
                    return [
                      member.staffCode,
                      member.fullName,
                      member.role,
                      u ? u.unitCode : 'CENTRAL',
                      ...ROSTER_DAYS.map((d) => days[d]),
                    ];
                  });
                  const csv = [headers, ...rows]
                    .map((row) => row.map((v) => `"${v}"`).join(','))
                    .join('\n');
                  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `odn-weekly-roster-${selectedWeek}.csv`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 whitespace-nowrap hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-teal-50/50 text-xs font-semibold text-slate-700">
                  <th className="px-5 py-3">Staff &amp; Role</th>
                  {ROSTER_DAYS.map((day) => (
                    <th key={day} className="px-2.5 py-3 text-center">
                      {day}
                    </th>
                  ))}
                  <th className="px-5 py-3 text-right">Duty Days</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredStaff.map((member, idx) => {
                  const existing = weeklyRoster.find(
                    (r) => r.staffId === member.id && r.weekStartDate === selectedWeek
                  );
                  const days = existing ? existing.days : getDefaultRosterDays(member, idx);
                  const unitObj = units.find((u) => u.id === member.unitId);
                  const canEditRow =
                    isAdmin ||
                    (activeRole === 'Unit Manager' && member.unitId === assignedUnit?.id);
                  const workingDaysCount = ROSTER_DAYS.filter(
                    (d) => days[d] !== 'Off' && days[d] !== 'Leave'
                  ).length;

                  return (
                    <tr key={member.id} className="hover:bg-teal-50/20">
                      <td className="px-5 py-3">
                        <p className="text-sm font-semibold text-slate-900">{member.fullName}</p>
                        <p className="text-[11px] text-slate-500">
                          <span className="font-medium text-indigo-700">{member.role}</span> ·{' '}
                          <span className="font-mono text-teal-700">
                            {unitObj ? unitObj.unitCode : 'CENTRAL'}
                          </span>
                        </p>
                      </td>
                      {ROSTER_DAYS.map((day) => {
                        const shiftVal = days[day];
                        return (
                          <td key={day} className="px-1.5 py-3 text-center">
                            {canEditRow ? (
                              <select
                                value={shiftVal}
                                onChange={(e) =>
                                  onUpdateRosterCell(
                                    member.id,
                                    member.unitId,
                                    selectedWeek,
                                    day,
                                    e.target.value as RosterShiftValue
                                  )
                                }
                                aria-label={`${member.fullName} shift on ${day}`}
                                className={`w-full min-w-[96px] rounded-md border px-1.5 py-1.5 text-[11px] font-semibold focus:border-teal-600 focus:outline-none ${SHIFT_CELL_STYLES[shiftVal]}`}
                              >
                                {ROSTER_SHIFT_OPTIONS.map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span
                                className={`inline-block min-w-[82px] rounded-md border px-2 py-1 text-[11px] font-semibold ${SHIFT_CELL_STYLES[shiftVal]}`}
                              >
                                {shiftVal}
                              </span>
                            )}
                          </td>
                        );
                      })}
                      <td className="px-5 py-3 text-right font-mono text-xs font-bold text-slate-800 tabular-nums">
                        {workingDaysCount}/7
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {filteredStaff.length > 0 && (
                <tfoot>
                  <tr className="border-t border-slate-200 bg-slate-50/90 text-[11px] font-semibold text-slate-600">
                    <td className="px-5 py-3 text-slate-700">Active Staff Coverage</td>
                    {ROSTER_DAYS.map((day) => {
                      const activeCount = filteredStaff.filter((member, idx) => {
                        const existing = weeklyRoster.find(
                          (r) => r.staffId === member.id && r.weekStartDate === selectedWeek
                        );
                        const days = existing
                          ? existing.days
                          : getDefaultRosterDays(member, idx);
                        return days[day] !== 'Off' && days[day] !== 'Leave';
                      }).length;
                      return (
                        <td
                          key={day}
                          className="px-2 py-3 text-center font-mono text-emerald-700 tabular-nums"
                        >
                          {activeCount} on
                        </td>
                      );
                    })}
                    <td className="px-5 py-3 text-right font-mono text-slate-500">
                      {filteredStaff.length} staff
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {filteredStaff.length === 0 && (
            <div className="p-8 text-center">
              <Users className="mx-auto h-7 w-7 text-teal-400" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium text-slate-900">
                No staff records match filter
              </p>
            </div>
          )}
        </section>
      ) : isAdmin && viewMode === 'approvals' ? (
        /* View 3: Live Firebase Portal Approvals + Sample Unit Leads */
        <div className="space-y-6">
          {/* Firebase Login Access Control Header */}
          <section className="overflow-hidden rounded-2xl border border-orange-200 bg-white shadow-xs">
            <div className="flex flex-col justify-between gap-3 border-b border-orange-100 bg-gradient-to-r from-orange-50/80 via-white to-teal-50/70 p-5 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-display text-base font-bold text-stone-900">
                  Unit Manager &amp; Accountant Login Approvals (Admin Only)
                </h2>
                <p className="mt-0.5 text-xs text-stone-600">
                  Only Unit Managers and Accountants approved here can log into their assigned
                  dialysis unit. Revoking access immediately blocks login.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono text-xs font-semibold text-teal-800 whitespace-nowrap">
                  {portalUserProfiles.filter((p) => p.unitApprovalStatus === 'Approved').length}{' '}
                  Active Logins · {preApprovedOperators.filter((i) => i.status === 'Active').length}{' '}
                  Pre-Approved · {pendingSignupRequests.length} Pending
                </span>
                {onCreateStaffCredentials && (
                  <button
                    type="button"
                    onClick={() => openCreateLoginModal({ addToStaffDirectory: true })}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-gradient-to-r from-orange-500 to-rose-500 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shadow-xs hover:opacity-95"
                  >
                    <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Create Staff Login ID &amp; Password</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setApprovalFeedback(null);
                    setApproveMode('contact');
                    setManualApproveOpen(true);
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-800 whitespace-nowrap hover:bg-teal-100"
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Pre-Approve by Email / Mobile</span>
                </button>
              </div>
            </div>

            {portalSyncError && (
              <div
                role="alert"
                className="mx-5 mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                <span>{portalSyncError}</span>
              </div>
            )}

            {approvalFeedback && (
              <div
                role={approvalFeedback.type === 'error' ? 'alert' : 'status'}
                className={`mx-5 mt-4 flex items-start gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
                  approvalFeedback.type === 'error'
                    ? 'border-rose-200 bg-rose-50 text-rose-800'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                }`}
              >
                {approvalFeedback.type === 'error' ? (
                  <ShieldAlert
                    className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                    aria-hidden="true"
                  />
                ) : (
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
                    aria-hidden="true"
                  />
                )}
                <span>{approvalFeedback.message}</span>
              </div>
            )}

            {/* Pending Sign-Up Requests from Login Page */}
            <div className="border-b border-slate-100 p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
                  Pending Registration Requests ({pendingSignupRequests.length})
                </h3>
                <span className="text-[11px] text-slate-500">
                  Submitted from the Unit Manager / Accountant Register screen
                </span>
              </div>

              {pendingSignupRequests.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-center text-xs text-slate-600">
                  No pending registration requests right now. When a new Unit Manager or Accountant
                  registers on the login page, their request will appear here for approval.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-amber-200/80">
                  <table className="w-full min-w-[860px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-amber-200/70 bg-amber-50/70 text-xs font-semibold text-amber-950">
                        <th className="px-4 py-3">Applicant &amp; Contact</th>
                        <th className="px-4 py-3">Requested</th>
                        <th className="px-4 py-3">Approve As Role</th>
                        <th className="px-4 py-3">Assign Dialysis Unit</th>
                        <th className="px-4 py-3 text-right">Admin Decision</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-amber-100 text-xs">
                      {pendingSignupRequests.map((req) => {
                        const draft = getDraftForRequest(req);
                        const isBusy = busyUid === req.uid;
                        return (
                          <tr key={req.uid} className="bg-white hover:bg-amber-50/20">
                            <td className="px-4 py-3">
                              <p className="text-sm font-semibold text-slate-900">
                                {req.displayName}
                              </p>
                              <p className="font-mono text-[11px] text-slate-600">
                                {req.email || req.phoneNumber || 'No contact'}
                              </p>
                              <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                                UID: {req.uid}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <span className="inline-block rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                                {req.requestedRole || 'Unit Manager'}
                              </span>
                              <p className="mt-1 font-mono text-[10px] text-slate-500">
                                {req.requestedUnitId || 'UNASSIGNED'}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <select
                                value={draft.role}
                                disabled={isBusy}
                                onChange={(e) =>
                                  setRequestDrafts((prev) => ({
                                    ...prev,
                                    [req.uid]: {
                                      ...draft,
                                      role: e.target.value as UserRole,
                                    },
                                  }))
                                }
                                aria-label={`Approve role for ${req.displayName}`}
                                className="rounded-lg border border-teal-200 bg-teal-50/60 px-2.5 py-1.5 text-xs font-semibold text-teal-900 focus:border-teal-600 focus:outline-none"
                              >
                                <option value="Unit Manager">Unit Manager</option>
                                <option value="Accountant">Accountant</option>
                              </select>
                            </td>
                            <td className="px-4 py-3">
                              <select
                                value={draft.unitId}
                                disabled={isBusy}
                                onChange={(e) =>
                                  setRequestDrafts((prev) => ({
                                    ...prev,
                                    [req.uid]: {
                                      ...draft,
                                      unitId: e.target.value,
                                    },
                                  }))
                                }
                                aria-label={`Assign unit for ${req.displayName}`}
                                className="rounded-lg border border-teal-200 bg-teal-50/50 px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-teal-600 focus:outline-none"
                              >
                                {units.map((u) => (
                                  <option key={u.id} value={u.id}>
                                    {u.unitCode} · {u.unitName}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isBusy || !draft.unitId}
                                  onClick={async () => {
                                    if (!onApprovePortalUser) return;
                                    setBusyUid(req.uid);
                                    setApprovalFeedback(null);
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
                                      setApprovalFeedback({
                                        type: 'success',
                                        message: `Approved ${req.displayName} as ${draft.role}. They can now log in.`,
                                      });
                                    } catch (err) {
                                      setApprovalFeedback({
                                        type: 'error',
                                        message:
                                          err instanceof Error
                                            ? err.message
                                            : 'Approval failed.',
                                      });
                                    } finally {
                                      setBusyUid(null);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap"
                                >
                                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>{isBusy ? 'Saving...' : 'Approve & Enable Login'}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={async () => {
                                    if (!onRejectSignupRequest) return;
                                    setBusyUid(req.uid);
                                    setApprovalFeedback(null);
                                    try {
                                      await onRejectSignupRequest(req.uid);
                                      setApprovalFeedback({
                                        type: 'success',
                                        message: `Removed pending request for ${req.displayName}.`,
                                      });
                                    } catch (err) {
                                      setApprovalFeedback({
                                        type: 'error',
                                        message:
                                          err instanceof Error ? err.message : 'Unable to reject.',
                                      });
                                    } finally {
                                      setBusyUid(null);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60 whitespace-nowrap"
                                >
                                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Reject</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Existing Approved & Revoked Firebase Portal Logins */}
            <div className="p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
                  Approved &amp; Managed Portal Accounts ({portalUserProfiles.length})
                </h3>
                <span className="text-[11px] text-slate-500">
                  Live Firestore permissions (`/userProfiles`)
                </span>
              </div>

              {portalUserProfiles.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-center text-xs text-slate-600">
                  No Unit Manager or Accountant portal profiles provisioned yet. Approve a pending
                  registration request above or click &ldquo;Approve by UID&rdquo;.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full min-w-[880px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                        <th className="px-4 py-3">Operator &amp; Identity</th>
                        <th className="px-4 py-3">Portal Role</th>
                        <th className="px-4 py-3">Approved Dialysis Unit</th>
                        <th className="px-4 py-3">Login Access</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {portalUserProfiles.map((profile) => {
                        const isApproved = profile.unitApprovalStatus === 'Approved';
                        const isTerminated = profile.unitApprovalStatus === 'Terminated';
                        const isBusy = busyUid === profile.uid;
                        return (
                          <tr key={profile.uid} className="hover:bg-blue-50/20">
                            <td className="px-4 py-3">
                              <p className="text-sm font-semibold text-slate-900">
                                {profile.displayName}
                              </p>
                              {profile.loginId && (
                                <p className="mt-0.5 font-mono text-[11px] font-semibold text-blue-700">
                                  Login ID: {profile.loginId}
                                </p>
                              )}
                              {(!profile.loginId ||
                                (profile.email &&
                                  !profile.email.endsWith('@staff.srkidney.in'))) && (
                                <p className="font-mono text-[11px] text-slate-600">
                                  {profile.email || profile.phoneNumber || 'Verified User'}
                                </p>
                              )}
                              {profile.phoneNumber && profile.loginId && (
                                <p className="font-mono text-[11px] text-slate-600">
                                  {profile.phoneNumber}
                                </p>
                              )}
                              <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                                UID: {profile.uid}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <select
                                value={profile.role}
                                disabled={isBusy || isTerminated}
                                onChange={async (e) => {
                                  if (!onApprovePortalUser) return;
                                  setBusyUid(profile.uid);
                                  setApprovalFeedback(null);
                                  try {
                                    await onApprovePortalUser({
                                      uid: profile.uid,
                                      displayName: profile.displayName,
                                      email: profile.email,
                                      phoneNumber: profile.phoneNumber,
                                      role: e.target.value as UserRole,
                                      unitId: profile.unitId,
                                      unitApprovalStatus: isApproved ? 'Approved' : 'Pending',
                                    });
                                  } catch (err) {
                                    setApprovalFeedback({
                                      type: 'error',
                                      message:
                                        err instanceof Error ? err.message : 'Role update failed.',
                                    });
                                  } finally {
                                    setBusyUid(null);
                                  }
                                }}
                                aria-label={`Portal role for ${profile.displayName}`}
                                className="rounded-lg border border-teal-200 bg-teal-50/60 px-2.5 py-1.5 text-xs font-semibold text-teal-900 focus:border-teal-600 focus:outline-none disabled:opacity-60"
                              >
                                <option value="Unit Manager">Unit Manager</option>
                                <option value="Accountant">Accountant</option>
                                <option value="Admin">Admin</option>
                              </select>
                            </td>
                            <td className="px-4 py-3">
                              <select
                                value={profile.unitId}
                                disabled={isBusy || isTerminated}
                                onChange={async (e) => {
                                  if (!onApprovePortalUser) return;
                                  setBusyUid(profile.uid);
                                  setApprovalFeedback(null);
                                  try {
                                    await onApprovePortalUser({
                                      uid: profile.uid,
                                      displayName: profile.displayName,
                                      email: profile.email,
                                      phoneNumber: profile.phoneNumber,
                                      role: profile.role,
                                      unitId: e.target.value,
                                      unitApprovalStatus: isApproved ? 'Approved' : 'Pending',
                                    });
                                  } catch (err) {
                                    setApprovalFeedback({
                                      type: 'error',
                                      message:
                                        err instanceof Error ? err.message : 'Unit update failed.',
                                    });
                                  } finally {
                                    setBusyUid(null);
                                  }
                                }}
                                aria-label={`Dialysis unit for ${profile.displayName}`}
                                className="rounded-lg border border-teal-200 bg-teal-50/50 px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-teal-600 focus:outline-none disabled:opacity-60"
                              >
                                {units.map((u) => (
                                  <option key={u.id} value={u.id}>
                                    {u.unitCode} · {u.unitName}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-4 py-3">
                              <StatusLabel
                                label={
                                  isTerminated
                                    ? 'Terminated (Blocked)'
                                    : isApproved
                                    ? 'Login Approved'
                                    : 'Pending / Blocked'
                                }
                                tone={
                                  isTerminated ? 'danger' : isApproved ? 'success' : 'warning'
                                }
                              />
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={async () => {
                                    if (!onApprovePortalUser) return;
                                    setBusyUid(profile.uid);
                                    setApprovalFeedback(null);
                                    try {
                                      await onApprovePortalUser({
                                        uid: profile.uid,
                                        displayName: profile.displayName,
                                        email: profile.email,
                                        phoneNumber: profile.phoneNumber,
                                        role: profile.role,
                                        unitId: profile.unitId,
                                        unitApprovalStatus: isApproved ? 'Pending' : 'Approved',
                                      });
                                    } catch (err) {
                                      setApprovalFeedback({
                                        type: 'error',
                                        message:
                                          err instanceof Error
                                            ? err.message
                                            : 'Status update failed.',
                                      });
                                    } finally {
                                      setBusyUid(null);
                                    }
                                  }}
                                  className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap disabled:opacity-60 ${
                                    isApproved
                                      ? 'border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                      : 'bg-emerald-600 text-white hover:bg-emerald-700'
                                  }`}
                                >
                                  {isApproved
                                    ? 'Revoke Login'
                                    : isTerminated
                                    ? 'Re-Activate'
                                    : 'Approve Login'}
                                </button>
                                {onTerminatePortalUser && !isTerminated && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => setProfileToTerminate(profile)}
                                    aria-label={`Terminate login for ${profile.displayName}`}
                                    className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60 whitespace-nowrap"
                                  >
                                    <Ban className="h-3 w-3" aria-hidden="true" />
                                    <span>Terminate</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setProfileToRemove(profile)}
                                  aria-label={`Remove portal profile for ${profile.displayName}`}
                                  className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60 whitespace-nowrap"
                                >
                                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                                  <span>Remove</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Instant Pre-Approved Email / Mobile Logins */}
            <div className="border-t border-slate-100 p-5">
              <div className="mb-3 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div>
                  <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
                    Instant Pre-Approved Emails &amp; Mobiles ({preApprovedOperators.length})
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Anyone on this list logs straight into their approved unit the moment they sign
                    in — no waiting or UID needed.
                  </p>
                </div>
              </div>

              {preApprovedOperators.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-4 text-center text-xs text-slate-600">
                  No pre-approved Email or Mobile numbers yet. Click &ldquo;Pre-Approve by Email /
                  Mobile&rdquo; above for instant Unit Manager or Accountant onboarding.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-teal-200/80">
                  <table className="w-full min-w-[780px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-teal-100 bg-teal-50/60 text-xs font-semibold text-teal-950">
                        <th className="px-4 py-3">Name &amp; Pre-Approved Contact</th>
                        <th className="px-4 py-3">Role</th>
                        <th className="px-4 py-3">Assigned Unit</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {preApprovedOperators.map((invite) => {
                        const unitObj = units.find((u) => u.id === invite.unitId);
                        const isActive = invite.status === 'Active';
                        const isBusy = busyUid === invite.id;
                        return (
                          <tr key={invite.id} className="bg-white hover:bg-teal-50/20">
                            <td className="px-4 py-3">
                              <p className="text-sm font-semibold text-slate-900">
                                {invite.displayName}
                              </p>
                              <p className="font-mono text-[11px] text-slate-600">
                                {invite.contactValue}
                              </p>
                            </td>
                            <td className="px-4 py-3 font-semibold text-indigo-700">
                              {invite.role}
                            </td>
                            <td className="px-4 py-3 font-mono font-semibold text-teal-700">
                              {unitObj ? `${unitObj.unitCode} · ${unitObj.unitName}` : invite.unitId}
                            </td>
                            <td className="px-4 py-3">
                              <StatusLabel
                                label={isActive ? 'Active (Instant)' : 'Revoked'}
                                tone={isActive ? 'success' : 'warning'}
                              />
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={async () => {
                                    if (!onTogglePreApprovalStatus) return;
                                    setBusyUid(invite.id);
                                    try {
                                      await onTogglePreApprovalStatus(invite);
                                    } catch (err) {
                                      setApprovalFeedback({
                                        type: 'error',
                                        message:
                                          err instanceof Error
                                            ? err.message
                                            : 'Unable to update pre-approval.',
                                      });
                                    } finally {
                                      setBusyUid(null);
                                    }
                                  }}
                                  className={`rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap disabled:opacity-60 ${
                                    isActive
                                      ? 'border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                      : 'bg-emerald-600 text-white hover:bg-emerald-700'
                                  }`}
                                >
                                  {isActive ? 'Revoke' : 'Re-Activate'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={async () => {
                                    if (!onDeletePreApproval) return;
                                    setBusyUid(invite.id);
                                    try {
                                      await onDeletePreApproval(invite.id);
                                    } catch (err) {
                                      setApprovalFeedback({
                                        type: 'error',
                                        message:
                                          err instanceof Error
                                            ? err.message
                                            : 'Unable to remove invite.',
                                      });
                                    } finally {
                                      setBusyUid(null);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                                >
                                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                                  <span>Delete</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>

          {/* Sample Operational Directory Leads */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-col justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-4 sm:flex-row sm:items-center">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Sample Operational Directory Assignments
                </h3>
                <p className="text-xs text-slate-500">
                  Reference unit placement for sample roster leads.
                </p>
              </div>
              <span className="font-mono text-xs font-semibold text-slate-600 whitespace-nowrap">
                {unitScopedLeads.filter((m) => m.unitApprovalStatus === 'Approved').length} Assigned
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-blue-50/40 text-xs font-semibold text-slate-700">
                    <th className="px-5 py-3">Unit Manager / Accountant</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Approved Dialysis Unit</th>
                    <th className="px-4 py-3">Access Status</th>
                    <th className="px-5 py-3 text-right">Approval Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {unitScopedLeads.map((member) => {
                    const isApproved = member.unitApprovalStatus === 'Approved';
                    return (
                      <tr key={member.id} className="hover:bg-blue-50/20">
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-slate-900">{member.fullName}</p>
                          <p className="font-mono text-xs text-slate-500">{member.staffCode}</p>
                        </td>
                        <td className="px-4 py-3.5 text-xs font-semibold text-indigo-700">
                          {member.role}
                        </td>
                        <td className="px-4 py-3.5">
                          <select
                            value={member.unitId}
                            onChange={(e) =>
                              onApproveStaffUnit(member.id, e.target.value, member.unitApprovalStatus)
                            }
                            aria-label={`Approved unit for ${member.fullName}`}
                            className="rounded-lg border border-teal-200 bg-teal-50/40 px-3 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-teal-600 focus:outline-none"
                          >
                            {units.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.unitCode} · {u.unitName}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusLabel
                            label={isApproved ? 'Approved' : 'Pending Approval'}
                            tone={isApproved ? 'success' : 'warning'}
                          />
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          {isApproved ? (
                            <button
                              type="button"
                              onClick={() => onApproveStaffUnit(member.id, member.unitId, 'Pending')}
                              className="rounded-md border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 whitespace-nowrap"
                            >
                              Revoke / Set Pending
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onApproveStaffUnit(member.id, member.unitId, 'Approved')}
                              className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
                            >
                              Approve Unit Access
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
        /* View 2: Directory Table */
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-violet-50/60 text-xs font-semibold text-slate-700">
                  <th className="px-5 py-3">Staff Member</th>
                  <th className="px-4 py-3">Operational Role</th>
                  <th className="px-4 py-3">Assigned Unit</th>
                  <th className="px-4 py-3">Shift</th>
                  <th className="px-4 py-3">Duty Status</th>
                  {canPrepareRoster && <th className="px-5 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredStaff.map((member) => {
                  const hospital = hospitals.find((h) => h.id === member.hospitalId);
                  const unit = units.find((u) => u.id === member.unitId);

                  return (
                    <tr key={member.id} className="hover:bg-violet-50/30">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-900">{member.fullName}</p>
                        <p className="text-xs text-slate-500">
                          <span className="font-mono text-violet-700">{member.staffCode}</span> ·{' '}
                          {member.certification}
                        </p>
                        {member.loginId && (
                          <p className="mt-0.5 font-mono text-[11px] font-semibold text-blue-700">
                            Login ID: {member.loginId}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-slate-800">
                        {isAdmin ? (
                          <select
                            value={member.role}
                            disabled={member.status === 'Terminated'}
                            onChange={(e) =>
                              onUpdateStaffRole(member.id, e.target.value as StaffRoleType)
                            }
                            aria-label={`Select role for ${member.fullName}`}
                            className="rounded-md border border-teal-200 bg-teal-50/60 px-2 py-1 text-xs font-medium text-teal-900 focus:border-teal-600 focus:outline-none disabled:opacity-60"
                          >
                            <option value="Unit Manager">Unit Manager</option>
                            <option value="Dialysis Technician">Dialysis Technician</option>
                            <option value="Staff Nurse">Staff Nurse</option>
                            <option value="Nephrologist (Visiting)">Nephrologist (Visiting)</option>
                            <option value="Accountant">Accountant</option>
                            <option value="Network Admin">Network Admin</option>
                          </select>
                        ) : (
                          <span>{member.role}</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        {member.hospitalId === 'CENTRAL' ? (
                          <span className="text-xs font-medium text-teal-700">
                            Central Network Office
                          </span>
                        ) : (
                          <div>
                            {isAdmin && (
                              <p className="text-xs font-medium text-slate-900">{hospital?.name}</p>
                            )}
                            <p className="font-mono text-xs font-semibold text-teal-700">
                              {unit?.unitCode}
                            </p>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700">{member.shift}</td>
                      <td className="px-4 py-3.5">
                        <StatusLabel
                          label={member.status}
                          tone={
                            member.status === 'On Duty'
                              ? 'success'
                              : member.status === 'Terminated'
                              ? 'danger'
                              : member.status === 'Off Shift'
                              ? 'neutral'
                              : 'warning'
                          }
                        />
                      </td>
                      {canPrepareRoster && (
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            {member.status !== 'Terminated' && (
                              <button
                                type="button"
                                onClick={() => onCycleStaffStatus(member.id)}
                                className="text-xs font-semibold text-violet-700 hover:underline whitespace-nowrap"
                              >
                                Toggle Duty
                              </button>
                            )}
                            {isAdmin &&
                              onTerminateStaffMember &&
                              member.status !== 'Terminated' && (
                                <button
                                  type="button"
                                  onClick={() => setStaffToTerminate(member)}
                                  aria-label={`Terminate ${member.fullName}`}
                                  className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap"
                                >
                                  <Ban className="h-3 w-3" aria-hidden="true" />
                                  <span>Terminate</span>
                                </button>
                              )}
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => setStaffToRemove(member)}
                                aria-label={`Remove ${member.fullName}`}
                                className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 whitespace-nowrap"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                                <span>Remove</span>
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {filteredStaff.length === 0 && (
            <div className="p-8 text-center">
              <Users className="mx-auto h-7 w-7 text-violet-400" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium text-slate-900">
                No staff records match filter
              </p>
            </div>
          )}
        </div>
      )}

      {/* Add Staff Modal (Admin Only) */}
      {isAdmin && (
        <Modal
          open={addOpen}
          onClose={() => {
            if (!addSubmitting) {
              setAddOpen(false);
              setAddError('');
            }
          }}
          title="Add Staff Member"
          subtitle="Admin only: Assign staff, role, and unit placement. Unit Managers & Accountants get an auto-generated Login ID & Password sent by SMS or Email."
        >
          <form onSubmit={handleCreateStaff} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700">Full Name *</label>
              <input
                type="text"
                required
                disabled={addSubmitting}
                value={newStaff.fullName}
                onChange={(e) => setNewStaff({ ...newStaff, fullName: e.target.value })}
                placeholder="e.g., Subhamita Das"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-violet-600 focus:outline-none disabled:bg-slate-50"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">Operational Role</label>
                <select
                  value={newStaff.role}
                  disabled={addSubmitting}
                  onChange={(e) => {
                    const nextRole = e.target.value as StaffRoleType;
                    setNewStaff((prev) => ({
                      ...prev,
                      role: nextRole,
                      portalRole:
                        nextRole === 'Accountant'
                          ? 'Accountant'
                          : nextRole === 'Unit Manager'
                          ? 'Unit Manager'
                          : nextRole === 'Network Admin'
                          ? 'Admin'
                          : prev.portalRole,
                      hospitalId:
                        (nextRole === 'Unit Manager' || nextRole === 'Accountant') &&
                        prev.hospitalId === 'CENTRAL'
                          ? hospitals[0]?.id || 'CENTRAL'
                          : prev.hospitalId,
                    }));
                    setAddError('');
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-violet-600 focus:outline-none disabled:bg-slate-50"
                >
                  <option value="Unit Manager">Unit Manager</option>
                  <option value="Dialysis Technician">Dialysis Technician</option>
                  <option value="Staff Nurse">Staff Nurse</option>
                  <option value="Nephrologist (Visiting)">Nephrologist (Visiting)</option>
                  <option value="Accountant">Accountant</option>
                  <option value="Network Admin">Network Admin</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Portal Role</label>
                <select
                  value={newStaff.portalRole}
                  disabled={addSubmitting}
                  onChange={(e) =>
                    setNewStaff({ ...newStaff, portalRole: e.target.value as UserRole })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-violet-600 focus:outline-none disabled:bg-slate-50"
                >
                  <option value="Unit Manager">Unit Manager</option>
                  <option value="Accountant">Accountant</option>
                  <option value="Admin">Admin</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">Unit Assignment</label>
                <select
                  value={newStaff.hospitalId}
                  disabled={addSubmitting}
                  onChange={(e) => setNewStaff({ ...newStaff, hospitalId: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-violet-600 focus:outline-none disabled:bg-slate-50"
                >
                  {!(
                    (newStaff.role === 'Unit Manager' || newStaff.role === 'Accountant') &&
                    newStaff.issueLoginCredentials
                  ) && <option value="CENTRAL">Central Network Office</option>}
                  {hospitals.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Shift</label>
                <select
                  value={newStaff.shift}
                  disabled={addSubmitting}
                  onChange={(e) =>
                    setNewStaff({ ...newStaff, shift: e.target.value as StaffMember['shift'] })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-violet-600 focus:outline-none disabled:bg-slate-50"
                >
                  <option value="Morning">Morning</option>
                  <option value="Afternoon">Afternoon</option>
                  <option value="Evening">Evening</option>
                  <option value="Rotational">Rotational</option>
                  <option value="Day Office">Day Office</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">Qualification</label>
                <input
                  type="text"
                  disabled={addSubmitting}
                  value={newStaff.certification}
                  onChange={(e) => setNewStaff({ ...newStaff, certification: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-violet-600 focus:outline-none disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Admin Unit Approval
                </label>
                <select
                  value={newStaff.unitApprovalStatus}
                  disabled={addSubmitting}
                  onChange={(e) =>
                    setNewStaff({
                      ...newStaff,
                      unitApprovalStatus: e.target.value as 'Approved' | 'Pending',
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-violet-600 focus:outline-none disabled:bg-slate-50"
                >
                  <option value="Approved">Approved Immediately</option>
                  <option value="Pending">Pending Approval</option>
                </select>
              </div>
            </div>

            {(newStaff.role === 'Unit Manager' || newStaff.role === 'Accountant') &&
              onCreateStaffCredentials && (
                <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/60 p-3.5">
                  <label className="flex items-start gap-2.5 text-xs font-semibold text-blue-950">
                    <input
                      type="checkbox"
                      checked={newStaff.issueLoginCredentials}
                      disabled={addSubmitting}
                      onChange={(e) => {
                        setNewStaff({ ...newStaff, issueLoginCredentials: e.target.checked });
                        setAddError('');
                      }}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                    />
                    <span>
                      Auto-generate Staff Login ID &amp; Password and send via SMS / Email
                    </span>
                  </label>

                  {newStaff.issueLoginCredentials && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700">
                          Staff Mobile Number (SMS)
                        </label>
                        <input
                          type="tel"
                          disabled={addSubmitting}
                          value={newStaff.recipientPhone}
                          onChange={(e) => {
                            setNewStaff({ ...newStaff, recipientPhone: e.target.value });
                            if (addError) setAddError('');
                          }}
                          placeholder="e.g., 9876543210"
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700">
                          Staff Email Address (Mail)
                        </label>
                        <input
                          type="email"
                          disabled={addSubmitting}
                          value={newStaff.recipientEmail}
                          onChange={(e) => {
                            setNewStaff({ ...newStaff, recipientEmail: e.target.value });
                            if (addError) setAddError('');
                          }}
                          placeholder="e.g., staff@hospital.com"
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

            {addError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                <span>{addError}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                disabled={addSubmitting}
                onClick={() => setAddOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={addSubmitting}
                className="rounded-lg bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
              >
                {addSubmitting
                  ? 'Creating ID & Sending...'
                  : (newStaff.role === 'Unit Manager' || newStaff.role === 'Accountant') &&
                    newStaff.issueLoginCredentials &&
                    onCreateStaffCredentials
                  ? 'Save Staff & Send Login ID'
                  : 'Save Staff Entry'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Remove Staff Confirmation Modal (Admin Only) */}
      {isAdmin && (
        <Modal
          open={Boolean(staffToRemove)}
          onClose={() => setStaffToRemove(null)}
          title="Remove Staff Member"
          subtitle="Confirm removal from the sample roster."
        >
          {staffToRemove && (
            <div className="space-y-4">
              <p className="text-sm text-slate-700">
                Are you sure you want to remove{' '}
                <span className="font-semibold text-slate-900">{staffToRemove.fullName}</span> (
                <span className="font-mono text-xs text-violet-700">{staffToRemove.staffCode}</span>
                , {staffToRemove.role}) from the roster?
              </p>
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setStaffToRemove(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onRemoveStaff(staffToRemove.id);
                    setStaffToRemove(null);
                  }}
                  className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  Confirm Remove
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}

      {/* Instant Pre-Approve by Email / Mobile OR Manual UID Modal (Admin Only) */}
      {isAdmin && (
        <Modal
          open={manualApproveOpen}
          onClose={() => setManualApproveOpen(false)}
          title="Approve Unit Manager / Accountant"
          subtitle="Pre-approve by Email or Mobile Number for instant login, or approve an existing Firebase UID."
        >
          <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setApproveMode('contact')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                approveMode === 'contact'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              By Email / Mobile (Fast)
            </button>
            <button
              type="button"
              onClick={() => setApproveMode('uid')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                approveMode === 'uid'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              By Firebase UID
            </button>
          </div>

          {approveMode === 'contact' ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!onCreatePreApproval) return;
                const cleanName = preApproveForm.displayName.trim();
                const cleanContact = preApproveForm.contact.trim();
                const targetUnitId = preApproveForm.unitId || units[0]?.id || '';
                if (!cleanName || !cleanContact || !targetUnitId) {
                  setApprovalFeedback({
                    type: 'error',
                    message: 'Enter full name, email or 10-digit mobile, and dialysis unit.',
                  });
                  return;
                }
                setBusyUid('preapprove');
                setApprovalFeedback(null);
                try {
                  await onCreatePreApproval({
                    displayName: cleanName,
                    contact: cleanContact,
                    role: preApproveForm.role,
                    unitId: targetUnitId,
                  });
                  setApprovalFeedback({
                    type: 'success',
                    message: `Pre-approved ${cleanName} (${cleanContact}) as ${preApproveForm.role}. They will log straight into their unit on sign-in.`,
                  });
                  setPreApproveForm({
                    displayName: '',
                    contact: '',
                    role: 'Unit Manager',
                    unitId: units[0]?.id || '',
                  });
                  setManualApproveOpen(false);
                } catch (err) {
                  setApprovalFeedback({
                    type: 'error',
                    message: err instanceof Error ? err.message : 'Unable to save pre-approval.',
                  });
                } finally {
                  setBusyUid(null);
                }
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={preApproveForm.displayName}
                    onChange={(e) =>
                      setPreApproveForm({ ...preApproveForm, displayName: e.target.value })
                    }
                    placeholder="e.g., Rakesh Mohanty"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Email or Mobile Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={preApproveForm.contact}
                    onChange={(e) =>
                      setPreApproveForm({ ...preApproveForm, contact: e.target.value })
                    }
                    placeholder="manager@hospital.com or 9876543210"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Portal Role *</label>
                  <select
                    value={preApproveForm.role}
                    onChange={(e) =>
                      setPreApproveForm({
                        ...preApproveForm,
                        role: e.target.value as 'Unit Manager' | 'Accountant',
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="Unit Manager">Unit Manager</option>
                    <option value="Accountant">Accountant</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Approved Dialysis Unit *
                  </label>
                  <select
                    value={preApproveForm.unitId}
                    onChange={(e) =>
                      setPreApproveForm({ ...preApproveForm, unitId: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.unitCode} · {u.unitName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <p className="rounded-lg border border-teal-200 bg-teal-50/70 px-3 py-2 text-[11px] text-teal-900">
                When this person signs in with their verified Email or Mobile OTP, they will
                automatically enter their assigned unit without waiting.
              </p>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setManualApproveOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={Boolean(busyUid)}
                  className="rounded-lg bg-gradient-to-r from-teal-600 to-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
                >
                  {busyUid ? 'Saving...' : 'Save Instant Pre-Approval'}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleManualApproveSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Firebase User UID *
                </label>
                <input
                  type="text"
                  required
                  value={manualUser.uid}
                  onChange={(e) => setManualUser({ ...manualUser, uid: e.target.value })}
                  placeholder="Paste UID from Firebase Auth or Pending screen"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={manualUser.displayName}
                    onChange={(e) => setManualUser({ ...manualUser, displayName: e.target.value })}
                    placeholder="e.g., Rakesh Mohanty"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Email or Mobile Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={manualUser.contact}
                    onChange={(e) => setManualUser({ ...manualUser, contact: e.target.value })}
                    placeholder="user@domain.com or +919876543210"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Portal Role *</label>
                  <select
                    value={manualUser.role}
                    onChange={(e) =>
                      setManualUser({ ...manualUser, role: e.target.value as UserRole })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    <option value="Unit Manager">Unit Manager</option>
                    <option value="Accountant">Accountant</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Approved Dialysis Unit *
                  </label>
                  <select
                    value={manualUser.unitId}
                    onChange={(e) => setManualUser({ ...manualUser, unitId: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.unitCode} · {u.unitName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setManualApproveOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={Boolean(busyUid)}
                  className="rounded-lg bg-gradient-to-r from-teal-600 to-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
                >
                  {busyUid ? 'Approving...' : 'Approve & Grant Login'}
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}

      {/* Remove Portal Profile Confirmation Modal (Admin Only) */}
      {isAdmin && (
        <Modal
          open={Boolean(profileToRemove)}
          onClose={() => setProfileToRemove(null)}
          title="Remove Portal Login Profile"
          subtitle="Revoke and delete this operator's Firestore portal access profile."
        >
          {profileToRemove && (
            <div className="space-y-4">
              <p className="text-sm text-slate-700">
                Remove portal access profile for{' '}
                <span className="font-semibold text-slate-900">{profileToRemove.displayName}</span>{' '}
                (<span className="font-mono text-xs">{profileToRemove.role}</span>)? They will
                immediately lose access to the dashboard until re-approved.
              </p>
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setProfileToRemove(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!onRemovePortalUser) return;
                    const target = profileToRemove;
                    setProfileToRemove(null);
                    setBusyUid(target.uid);
                    setApprovalFeedback(null);
                    try {
                      await onRemovePortalUser(target.uid);
                      setApprovalFeedback({
                        type: 'success',
                        message: `Removed portal access for ${target.displayName}.`,
                      });
                    } catch (err) {
                      setApprovalFeedback({
                        type: 'error',
                        message:
                          err instanceof Error ? err.message : 'Unable to remove profile.',
                      });
                    } finally {
                      setBusyUid(null);
                    }
                  }}
                  className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  Confirm Remove Access
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}

      {/* Admin Create Staff Login ID & Password Modal */}
      {isAdmin && (
        <Modal
          open={createCredOpen}
          onClose={() => {
            setCreateCredOpen(false);
            setIssuedCredentials(null);
          }}
          title={
            issuedCredentials
              ? 'Staff Login ID & Password Ready'
              : 'Create Staff Login ID & Password'
          }
          subtitle={
            issuedCredentials
              ? 'Login ID & Password were automatically generated and queued for delivery. Passwords are shown once.'
              : 'Login ID & strong Password are auto-generated and sent directly to the staff member via SMS or Email.'
          }
        >
          {issuedCredentials ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                  <span>
                    {issuedCredentials.displayName} is now approved as {issuedCredentials.role}
                  </span>
                </div>
                <div className="mt-3 space-y-2 rounded-lg border border-emerald-200/80 bg-white p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-500">Portal Role</span>
                    <span className="font-semibold text-indigo-700">{issuedCredentials.role}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-500">Assigned Unit</span>
                    <span className="font-mono font-semibold text-teal-700">
                      {issuedCredentials.unitLabel}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                    <span className="font-medium text-slate-500">Staff Login ID</span>
                    <span className="font-mono text-sm font-bold text-slate-900">
                      {issuedCredentials.loginId}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-500">Password</span>
                    <span className="font-mono text-sm font-bold text-slate-900">
                      {issuedCredentials.password}
                    </span>
                  </div>
                </div>
              </div>

              {(issuedCredentials.delivery ||
                issuedCredentials.recipientEmail ||
                issuedCredentials.recipientPhone) && (
                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                  <p className="font-bold text-slate-800">SMS / Email Delivery Status</p>
                  {issuedCredentials.recipientPhone && (
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-slate-700">
                        SMS ({issuedCredentials.recipientPhone})
                      </span>
                      <span
                        className={`text-right font-semibold ${
                          issuedCredentials.delivery?.sms.sent
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {issuedCredentials.delivery?.sms.sent
                          ? 'Sent automatically'
                          : issuedCredentials.delivery?.sms.message || 'Use Phone SMS button below'}
                      </span>
                    </div>
                  )}
                  {issuedCredentials.recipientEmail && (
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-slate-700">
                        Email ({issuedCredentials.recipientEmail})
                      </span>
                      <span
                        className={`text-right font-semibold ${
                          issuedCredentials.delivery?.email.sent
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {issuedCredentials.delivery?.email.sent
                          ? 'Sent automatically'
                          : issuedCredentials.delivery?.email.message ||
                            'Use Email App button below'}
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {issuedCredentials.recipientPhone && (
                      <a
                        href={`sms:${encodeURIComponent(
                          issuedCredentials.recipientPhone
                        )}?body=${encodeURIComponent(
                          `SR Kidney Care Login\nName: ${issuedCredentials.displayName}\nRole: ${issuedCredentials.role}\nUnit: ${issuedCredentials.unitLabel}\nLogin ID: ${issuedCredentials.loginId}\nPassword: ${issuedCredentials.password}`
                        )}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                      >
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Send via Phone SMS</span>
                      </a>
                    )}
                    {issuedCredentials.recipientEmail && (
                      <a
                        href={`mailto:${encodeURIComponent(
                          issuedCredentials.recipientEmail
                        )}?subject=${encodeURIComponent(
                          `Your SR Kidney Care ${issuedCredentials.role} Login ID & Password`
                        )}&body=${encodeURIComponent(
                          `Hello ${issuedCredentials.displayName},\n\nYour ${issuedCredentials.role} portal account is ready for ${issuedCredentials.unitLabel}.\n\nLogin ID: ${issuedCredentials.loginId}\nPassword: ${issuedCredentials.password}\n\nPlease sign in using the ${issuedCredentials.role} tab.`
                        )}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                      >
                        <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Send via Email App</span>
                      </a>
                    )}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={async () => {
                    const summary = [
                      `SR Kidney Care Dialysis Network - Staff Login`,
                      `Name: ${issuedCredentials.displayName}`,
                      `Portal: ${issuedCredentials.role}`,
                      `Unit: ${issuedCredentials.unitLabel}`,
                      `Login ID: ${issuedCredentials.loginId}`,
                      `Password: ${issuedCredentials.password}`,
                    ].join('\n');
                    try {
                      await navigator.clipboard.writeText(summary);
                      setCredCopied(true);
                      setTimeout(() => setCredCopied(false), 2500);
                    } catch {
                      // Ignore clipboard permission errors
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                >
                  {credCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                      <span>Copied Login Details</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy ID &amp; Password</span>
                    </>
                  )}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openCreateLoginModal({ addToStaffDirectory: true })}
                    className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Create Another ID
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCreateCredOpen(false);
                      setIssuedCredentials(null);
                    }}
                    className="rounded-lg bg-gradient-to-r from-teal-600 to-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!onCreateStaffCredentials) return;
                const cleanName = credForm.displayName.trim();
                const targetUnitId = credForm.unitId || units[0]?.id || '';
                const cleanPhone = credForm.recipientPhone.trim();
                const cleanEmail = credForm.recipientEmail.trim();
                if (!cleanName || !targetUnitId) {
                  setCredError('Fill in staff full name, role, and dialysis unit.');
                  return;
                }
                if (credForm.password.trim() && credForm.password.trim().length < 6) {
                  setCredError('Password must be at least 6 characters long.');
                  return;
                }
                setCredSubmitting(true);
                setCredError('');
                try {
                  const result = await onCreateStaffCredentials({
                    displayName: cleanName,
                    loginIdentifier: credForm.loginIdentifier.trim() || undefined,
                    password: credForm.password.trim() || undefined,
                    role: credForm.role,
                    unitId: targetUnitId,
                    recipientEmail: cleanEmail || undefined,
                    recipientPhone: cleanPhone || undefined,
                    addToStaffDirectory: credForm.addToStaffDirectory,
                  });
                  const unitObj = units.find((u) => u.id === targetUnitId);
                  setIssuedCredentials({
                    displayName: cleanName,
                    loginId: result.loginId,
                    password: result.password,
                    role: credForm.role,
                    unitLabel: unitObj ? `${unitObj.unitCode} · ${unitObj.unitName}` : targetUnitId,
                    recipientEmail: cleanEmail || undefined,
                    recipientPhone: cleanPhone || undefined,
                    delivery: result.delivery,
                  });
                  setCredForm((prev) => ({ ...prev, password: '' }));
                  setApprovalFeedback({
                    type: 'success',
                    message: `Created ${credForm.role} login ID "${result.loginId}" for ${cleanName}.`,
                  });
                } catch (err) {
                  setCredError(
                    err instanceof Error ? err.message : 'Unable to create staff login credentials.'
                  );
                } finally {
                  setCredSubmitting(false);
                }
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Staff Full Name *
                </label>
                <input
                  type="text"
                  required
                  disabled={credSubmitting}
                  value={credForm.displayName}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    const targetUnit = units.find((u) => u.id === credForm.unitId);
                    setCredForm((prev) => {
                      const isAutoSuggested =
                        !prev.loginIdentifier.trim() ||
                        /^(mgr|acc)-/.test(prev.loginIdentifier.trim());
                      return {
                        ...prev,
                        displayName: nextName,
                        loginIdentifier: isAutoSuggested
                          ? suggestStaffLoginId(prev.role, nextName, targetUnit?.unitCode)
                          : prev.loginIdentifier,
                      };
                    });
                    if (credError) setCredError('');
                  }}
                  placeholder="e.g., Debashis Tripathy"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Portal Role *
                  </label>
                  <select
                    value={credForm.role}
                    disabled={credSubmitting}
                    onChange={(e) => {
                      const nextRole = e.target.value as 'Unit Manager' | 'Accountant';
                      const targetUnit = units.find((u) => u.id === credForm.unitId);
                      setCredForm((prev) => {
                        const isAutoSuggested =
                          !prev.loginIdentifier.trim() ||
                          /^(mgr|acc)-/.test(prev.loginIdentifier.trim());
                        return {
                          ...prev,
                          role: nextRole,
                          loginIdentifier: isAutoSuggested
                            ? suggestStaffLoginId(nextRole, prev.displayName, targetUnit?.unitCode)
                            : prev.loginIdentifier,
                        };
                      });
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                  >
                    <option value="Unit Manager">Unit Manager</option>
                    <option value="Accountant">Accountant</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Assign Dialysis Unit *
                  </label>
                  <select
                    value={credForm.unitId}
                    disabled={credSubmitting}
                    onChange={(e) => {
                      const nextUnitId = e.target.value;
                      const targetUnit = units.find((u) => u.id === nextUnitId);
                      setCredForm((prev) => {
                        const isAutoSuggested =
                          !prev.loginIdentifier.trim() ||
                          /^(mgr|acc)-/.test(prev.loginIdentifier.trim());
                        return {
                          ...prev,
                          unitId: nextUnitId,
                          loginIdentifier: isAutoSuggested
                            ? suggestStaffLoginId(prev.role, prev.displayName, targetUnit?.unitCode)
                            : prev.loginIdentifier,
                        };
                      });
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                  >
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.unitCode} · {u.unitName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Staff Mobile Number (for SMS)
                  </label>
                  <input
                    type="tel"
                    disabled={credSubmitting}
                    value={credForm.recipientPhone}
                    onChange={(e) => {
                      setCredForm((prev) => ({ ...prev, recipientPhone: e.target.value }));
                      if (credError) setCredError('');
                    }}
                    placeholder="e.g., 9876543210"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Staff Email Address (for Mail)
                  </label>
                  <input
                    type="email"
                    disabled={credSubmitting}
                    value={credForm.recipientEmail}
                    onChange={(e) => {
                      setCredForm((prev) => ({ ...prev, recipientEmail: e.target.value }));
                      if (credError) setCredError('');
                    }}
                    placeholder="e.g., staff@hospital.com"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                  />
                </div>
              </div>
              <p className="-mt-2 text-[11px] text-slate-500">
                Enter mobile number and/or email so the auto-generated Login ID &amp; Password are
                delivered straight to the staff member.
              </p>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-slate-700">
                    Auto-Generated Staff Login ID *
                  </label>
                  <button
                    type="button"
                    disabled={credSubmitting}
                    onClick={() => {
                      const targetUnit = units.find((u) => u.id === credForm.unitId);
                      setCredForm((prev) => ({
                        ...prev,
                        loginIdentifier: suggestStaffLoginId(
                          prev.role,
                          prev.displayName,
                          targetUnit?.unitCode
                        ),
                      }));
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    <span>Regenerate ID</span>
                  </button>
                </div>
                <input
                  type="text"
                  required
                  disabled={credSubmitting}
                  value={credForm.loginIdentifier}
                  onChange={(e) => {
                    setCredForm((prev) => ({ ...prev, loginIdentifier: e.target.value }));
                    if (credError) setCredError('');
                  }}
                  placeholder="e.g., mgr-bbs-01 or rakesh@srkidney.in"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-slate-700">
                    Auto-Generated Password *
                  </label>
                  <button
                    type="button"
                    disabled={credSubmitting}
                    onClick={() =>
                      setCredForm((prev) => ({ ...prev, password: generateStaffPassword() }))
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 hover:underline"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    <span>Regenerate Password</span>
                  </button>
                </div>
                <div className="relative mt-1">
                  <input
                    type={showCredPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    disabled={credSubmitting}
                    value={credForm.password}
                    onChange={(e) => {
                      setCredForm((prev) => ({ ...prev, password: e.target.value }));
                      if (credError) setCredError('');
                    }}
                    placeholder="Minimum 6 characters"
                    className="w-full rounded-lg border border-slate-300 py-2 pr-10 pl-3 font-mono text-sm focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCredPassword((prev) => !prev)}
                    aria-label={showCredPassword ? 'Hide password' : 'Show password'}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                  >
                    {showCredPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={credForm.addToStaffDirectory}
                  disabled={credSubmitting}
                  onChange={(e) =>
                    setCredForm((prev) => ({ ...prev, addToStaffDirectory: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                <span>Also list this staff member in the unit&apos;s Staff Directory</span>
              </label>

              {credError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
                >
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                  <span>{credError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  disabled={credSubmitting}
                  onClick={() => setCreateCredOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={credSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-orange-500 to-rose-500 px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
                >
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {credSubmitting
                      ? 'Creating & Sending...'
                      : 'Create Login ID & Send Credentials'}
                  </span>
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}

      {/* Terminate Staff Member Confirmation Modal (Admin Only) */}
      {isAdmin && (
        <Modal
          open={Boolean(staffToTerminate)}
          onClose={() => {
            if (!terminateSubmitting) setStaffToTerminate(null);
          }}
          title="Terminate Staff & Block Login"
          subtitle="Permanently block this staff member's Login ID & Password from signing in."
        >
          {staffToTerminate && (
            <div className="space-y-4">
              <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs text-rose-900">
                Terminating{' '}
                <span className="font-bold">{staffToTerminate.fullName}</span> (
                <span className="font-mono">{staffToTerminate.staffCode}</span>
                {staffToTerminate.loginId ? `, Login ID: ${staffToTerminate.loginId}` : ''}) will
                immediately block their portal login, sign out active sessions, and mark their
                status as <span className="font-bold">Terminated</span>.
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  disabled={terminateSubmitting}
                  onClick={() => setStaffToTerminate(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={terminateSubmitting}
                  onClick={async () => {
                    if (!onTerminateStaffMember) return;
                    const target = staffToTerminate;
                    setTerminateSubmitting(true);
                    setApprovalFeedback(null);
                    try {
                      await onTerminateStaffMember(target);
                      setStaffToTerminate(null);
                      setApprovalFeedback({
                        type: 'success',
                        message: `${target.fullName} has been terminated and can no longer log in.`,
                      });
                    } catch (err) {
                      setApprovalFeedback({
                        type: 'error',
                        message:
                          err instanceof Error ? err.message : 'Unable to terminate staff.',
                      });
                    } finally {
                      setTerminateSubmitting(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{terminateSubmitting ? 'Terminating...' : 'Confirm Terminate'}</span>
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}

      {/* Terminate Portal Account Confirmation Modal (Admin Only) */}
      {isAdmin && (
        <Modal
          open={Boolean(profileToTerminate)}
          onClose={() => {
            if (!terminateSubmitting) setProfileToTerminate(null);
          }}
          title="Terminate Portal Account"
          subtitle="Block this staff member's Login ID & Password permanently."
        >
          {profileToTerminate && (
            <div className="space-y-4">
              <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs text-rose-900">
                Terminating{' '}
                <span className="font-bold">{profileToTerminate.displayName}</span> (
                <span className="font-mono">
                  {profileToTerminate.loginId ||
                    profileToTerminate.email ||
                    profileToTerminate.phoneNumber ||
                    profileToTerminate.role}
                </span>
                ) will immediately sign them out and prevent any future login with this ID and
                password.
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  disabled={terminateSubmitting}
                  onClick={() => setProfileToTerminate(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={terminateSubmitting}
                  onClick={async () => {
                    if (!onTerminatePortalUser) return;
                    const target = profileToTerminate;
                    setTerminateSubmitting(true);
                    setApprovalFeedback(null);
                    try {
                      await onTerminatePortalUser(target.uid);
                      setProfileToTerminate(null);
                      setApprovalFeedback({
                        type: 'success',
                        message: `${target.displayName} has been terminated and their login is permanently blocked.`,
                      });
                    } catch (err) {
                      setApprovalFeedback({
                        type: 'error',
                        message:
                          err instanceof Error ? err.message : 'Unable to terminate portal login.',
                      });
                    } finally {
                      setTerminateSubmitting(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{terminateSubmitting ? 'Terminating...' : 'Confirm Terminate'}</span>
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
};
