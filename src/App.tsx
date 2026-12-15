import { useCallback, useEffect, useState } from 'react';
import { Check, CheckCircle2, Copy, Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import {
  getDefaultRosterDays,
  INITIAL_BILLING,
  INITIAL_HOSPITALS,
  INITIAL_INVENTORY,
  INITIAL_MACHINES,
  INITIAL_STAFF,
  INITIAL_UNITS,
  INITIAL_WEEKLY_ROSTER,
  ROSTER_WEEK_OPTIONS,
  WEEKLY_SESSION_TREND,
} from './data/sampleData';
import {
  computeContactInviteId,
  CredentialDispatchResponse,
  dispatchStaffCredentialsViaServer,
  generateSecureStaffCredentials,
  normalizeContactInput,
  resolveStaffLoginIdentifier,
} from './firebase';
import {
  applyServerPasswordResetUpdates,
  loadLocalAccounts,
  loadLocalDialysisSessions,
  loadLocalPatients,
  loadLocalPreApprovals,
  loadLocalSession,
  loadLocalSignupRequests,
  LocalAuthUser,
  LocalStoredAccount,
  saveLocalAccounts,
  saveLocalDialysisSessions,
  saveLocalPatients,
  saveLocalPreApprovals,
  saveLocalSession,
  saveLocalSignupRequests,
  sha256Hex,
  syncOperatorsWithServer,
} from './localAuthStore';
import {
  BedOperationalStatus,
  BillingRecord,
  DialysisMachine,
  DialysisSessionRecord,
  DialysisUnit,
  InventoryItem,
  LoginPortalType,
  MachineStatus,
  PageId,
  PartnerHospital,
  PatientGender,
  PatientRegistration,
  PatientRegistrationInput,
  PatientRegistrationStatus,
  BloodGroup,
  DialysisAccessType,
  DialysisFrequency,
  PortalUserProfile,
  PreApprovedOperator,
  RosterDayKey,
  RosterShiftValue,
  SignupRequestRecord,
  StaffMember,
  StaffRoleType,
  StartDialysisSessionInput,
  StockHealthStatus,
  UserRole,
  WeeklyStaffRosterEntry,
} from './types';
import { AppShell } from './components/AppShell';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { CentralDashboardPage } from './pages/CentralDashboardPage';
import { PartnerHospitalsPage } from './pages/PartnerHospitalsPage';
import { DialysisUnitsPage } from './pages/DialysisUnitsPage';
import { PatientRegistrationPage } from './pages/PatientRegistrationPage';
import { MachineManagementPage } from './pages/MachineManagementPage';
import { StaffManagementPage } from './pages/StaffManagementPage';
import { BillingDashboardPage } from './pages/BillingDashboardPage';
import { InventoryDashboardPage } from './pages/InventoryDashboardPage';
import { ReportsPage } from './pages/ReportsPage';
import { RoleManagementPage } from './pages/RoleManagementPage';

interface VerifiedAccessState {
  role: UserRole | null;
  unitId: string;
  unitApproved: boolean;
  displayName: string;
  hasPendingProfile?: boolean;
  hasSignupRequest?: boolean;
  requestedRole?: LoginPortalType;
  requestedUnitId?: string;
}

const PORTAL_STORAGE_KEY = 'odn_login_portal';

function readInitialPortal(): LoginPortalType {
  try {
    const saved = sessionStorage.getItem(PORTAL_STORAGE_KEY);
    if (saved === 'Admin' || saved === 'Unit Manager' || saved === 'Accountant') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'Admin';
}

function computeStockStatus(qty: number, threshold: number): StockHealthStatus {
  if (qty <= Math.max(5, Math.floor(threshold * 0.45))) return 'Critical';
  if (qty < threshold) return 'Low Stock';
  return 'Adequate';
}

function isValidUserRole(value: unknown): value is UserRole {
  return value === 'Admin' || value === 'Unit Manager' || value === 'Accountant';
}

export default function App() {
  const [authUser, setAuthUser] = useState<LocalAuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [roleLoading, setRoleLoading] = useState<boolean>(false);
  const [selectedPortal, setSelectedPortal] = useState<LoginPortalType>(readInitialPortal);
  const [accessState, setAccessState] = useState<VerifiedAccessState>({
    role: null,
    unitId: '',
    unitApproved: false,
    displayName: '',
  });
  const [signOutError, setSignOutError] = useState<string>('');
  const [terminatedNotice, setTerminatedNotice] = useState<string>('');
  const [verificationBanner, setVerificationBanner] = useState<string>('');
  const [refreshingAccess, setRefreshingAccess] = useState<boolean>(false);
  const [uidCopied, setUidCopied] = useState<boolean>(false);

  const [signupRequests, setSignupRequests] = useState<SignupRequestRecord[]>([]);
  const [portalUserProfiles, setPortalUserProfiles] = useState<PortalUserProfile[]>([]);
  const [preApprovedOperators, setPreApprovedOperators] = useState<PreApprovedOperator[]>([]);
  const [portalSyncError, setPortalSyncError] = useState<string>('');
  const [quickReqName, setQuickReqName] = useState<string>('');
  const [quickReqRole, setQuickReqRole] = useState<'Unit Manager' | 'Accountant'>('Unit Manager');
  const [quickReqUnitId, setQuickReqUnitId] = useState<string>('');
  const [quickReqBusy, setQuickReqBusy] = useState<boolean>(false);
  const [quickReqFeedback, setQuickReqFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const handleSelectPortal = useCallback((portal: LoginPortalType) => {
    setSelectedPortal(portal);
    try {
      sessionStorage.setItem(PORTAL_STORAGE_KEY, portal);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const [activePage, setActivePage] = useState<PageId>('dashboard');
  const [hospitals, setHospitals] = useState<PartnerHospital[]>(INITIAL_HOSPITALS);
  const [units, setUnits] = useState<DialysisUnit[]>(INITIAL_UNITS);
  const [machines, setMachines] = useState<DialysisMachine[]>(INITIAL_MACHINES);
  const [staff, setStaff] = useState<StaffMember[]>(INITIAL_STAFF);
  const [weeklyRoster, setWeeklyRoster] = useState<WeeklyStaffRosterEntry[]>(INITIAL_WEEKLY_ROSTER);
  const [billing, setBilling] = useState<BillingRecord[]>(INITIAL_BILLING);
  const [inventory, setInventory] = useState<InventoryItem[]>(INITIAL_INVENTORY);
  const [patientRegistrations, setPatientRegistrations] = useState<PatientRegistration[]>([]);
  const [patientSyncError, setPatientSyncError] = useState<string>('');
  const [dialysisSessions, setDialysisSessions] = useState<DialysisSessionRecord[]>([]);

  const [drillHospitalId, setDrillHospitalId] = useState<string | undefined>(undefined);
  const [drillUnitId, setDrillUnitId] = useState<string | undefined>(undefined);
  const [staffInitialViewMode, setStaffInitialViewMode] = useState<
    'by_unit' | 'weekly_roster' | 'approvals' | 'table' | undefined
  >(undefined);
  const [openCreateLoginSignal, setOpenCreateLoginSignal] = useState<number>(0);

  const resolveUserAccess = useCallback(async (user: LocalAuthUser) => {
    setRoleLoading(true);
    try {
      const accounts = loadLocalAccounts();
      const matched = accounts.find((acc) => acc.uid === user.uid);

      if (matched) {
        if (matched.unitApprovalStatus === 'Terminated') {
          setTerminatedNotice(
            'This staff account has been terminated by the Admin and can no longer log in with this ID and password.'
          );
          saveLocalSession(null);
          setAuthUser(null);
          setAccessState({
            role: null,
            unitId: '',
            unitApproved: false,
            displayName: '',
          });
          return;
        }

        const resolvedName =
          matched.displayName || user.displayName || user.email || user.phoneNumber || 'Operator';

        if (matched.role === 'Admin' && matched.unitApprovalStatus === 'Approved') {
          setAccessState({
            role: 'Admin',
            unitId: '',
            unitApproved: true,
            displayName: resolvedName,
          });
          setActivePage('dashboard');
          return;
        }

        const profileRole = isValidUserRole(matched.role) && matched.role !== 'Admin'
          ? matched.role
          : null;
        const profileUnitId = typeof matched.unitId === 'string' ? matched.unitId : '';
        const profileApproved =
          Boolean(profileRole) &&
          matched.unitApprovalStatus === 'Approved' &&
          Boolean(profileUnitId);

        setAccessState({
          role: profileRole,
          unitId: profileUnitId,
          unitApproved: profileApproved,
          hasPendingProfile: !profileApproved,
          displayName: resolvedName,
        });
        setActivePage('dashboard');
        return;
      }

      // Check local signup requests if no account record matched
      const signupReq = loadLocalSignupRequests().find((r) => r.uid === user.uid);
      setAccessState({
        role: null,
        unitId: '',
        unitApproved: false,
        hasPendingProfile: false,
        hasSignupRequest: Boolean(signupReq),
        requestedRole: signupReq?.requestedRole,
        requestedUnitId: signupReq?.requestedUnitId,
        displayName: user.displayName || user.email || user.phoneNumber || 'Authenticated Operator',
      });
      setActivePage('dashboard');
    } finally {
      setRoleLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const initLocal = async () => {
      await applyServerPasswordResetUpdates();
      const accounts = loadLocalAccounts();
      void syncOperatorsWithServer(accounts);
      const session = loadLocalSession();
      if (cancelled) return;

      if (!session) {
        setAuthUser(null);
        setAccessState({
          role: null,
          unitId: '',
          unitApproved: false,
          displayName: '',
        });
        setAuthLoading(false);
        setRoleLoading(false);
        return;
      }

      setAuthUser(session);
      setTerminatedNotice('');
      await resolveUserAccess(session);
      if (!cancelled) {
        setAuthLoading(false);
      }
    };

    void initLocal();
    return () => {
      cancelled = true;
    };
  }, [resolveUserAccess]);

  const handleLocalAuthenticated = useCallback(
    async (user: LocalAuthUser) => {
      setAuthUser(user);
      setSignOutError('');
      setVerificationBanner('');
      setTerminatedNotice('');
      await resolveUserAccess(user);
    },
    [resolveUserAccess]
  );

  const activeRole = accessState.role;
  const isAdmin = activeRole === 'Admin';
  const isUnitApproved =
    isAdmin ||
    Boolean(
      activeRole &&
        accessState.unitApproved &&
        units.some((u) => u.id === accessState.unitId)
    );
  const effectiveUnitId = isAdmin
    ? units[0]?.id || ''
    : isUnitApproved
    ? accessState.unitId
    : '';

  const needsApprovalGate =
    Boolean(authUser) &&
    !authLoading &&
    !roleLoading &&
    (!activeRole || (!isAdmin && !isUnitApproved));

  // Sync local approval & operator lists when Admin is signed in
  useEffect(() => {
    if (!authUser || !isAdmin) {
      setSignupRequests([]);
      setPortalUserProfiles([]);
      setPreApprovedOperators([]);
      setPortalSyncError('');
      return;
    }

    setPortalSyncError('');
    const reqs = loadLocalSignupRequests();
    reqs.sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
    setSignupRequests(reqs);

    const accounts: PortalUserProfile[] = loadLocalAccounts().map(
      ({ passwordHash: _ignored, ...profile }) => profile
    );
    accounts.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    setPortalUserProfiles(accounts);

    const invites = loadLocalPreApprovals();
    invites.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    setPreApprovedOperators(invites);
  }, [authUser, isAdmin]);

  // Unit-scoped local storage sync for patient registrations
  useEffect(() => {
    if (!authUser || authLoading || roleLoading || !activeRole || (!isAdmin && !isUnitApproved)) {
      setPatientRegistrations([]);
      setPatientSyncError('');
      return;
    }
    if (!isAdmin && !effectiveUnitId) {
      setPatientRegistrations([]);
      return;
    }

    setPatientSyncError('');
    const allPatients = loadLocalPatients();
    const scoped = isAdmin
      ? allPatients
      : allPatients.filter((p) => p.unitId === effectiveUnitId);
    scoped.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    setPatientRegistrations(scoped);

    const allSessions = loadLocalDialysisSessions();
    const scopedSessions = isAdmin
      ? allSessions
      : allSessions.filter((s) => s.unitId === effectiveUnitId);
    scopedSessions.sort((a, b) => (b.startedAt || '').localeCompare(a.startedAt || ''));
    setDialysisSessions(scopedSessions);

    const todayIso = new Date().toISOString().slice(0, 10);
    setUnits((prev) =>
      prev.map((unit) => {
        const unitActive = allSessions.filter(
          (s) => s.unitId === unit.id && s.status === 'In Progress'
        );
        const todayNonCancelled = allSessions.filter(
          (s) =>
            s.unitId === unit.id &&
            s.sessionDate === todayIso &&
            s.status !== 'Cancelled'
        ).length;
        if (unitActive.length === 0 && todayNonCancelled <= unit.todaySessionsCount) {
          return unit;
        }
        const nextBeds = unit.beds.map((bed) => {
          const activeOnBed = unitActive.find((s) => s.bedCode === bed.bedCode);
          if (!activeOnBed) return bed;
          return {
            ...bed,
            status: 'Occupied (Sample)' as BedOperationalStatus,
            shiftSchedule: activeOnBed.shift,
            currentSlotRef: `${activeOnBed.patientRegCode} · ${activeOnBed.patientName}`,
          };
        });
        return {
          ...unit,
          beds: nextBeds,
          todaySessionsCount: Math.max(unit.todaySessionsCount, todayNonCancelled),
          dailyCapacitySessions: Math.max(unit.dailyCapacitySessions, todayNonCancelled),
        };
      })
    );
  }, [authUser, authLoading, roleLoading, activeRole, isAdmin, isUnitApproved, effectiveUnitId]);

  const handleApprovePortalUser = async (payload: {
    uid: string;
    displayName: string;
    email?: string;
    phoneNumber?: string;
    role: UserRole;
    unitId: string;
    unitApprovalStatus: 'Approved' | 'Pending';
    fromSignupRequest?: boolean;
  }) => {
    if (!isAdmin || !authUser) return;
    const cleanUid = payload.uid.trim();
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) {
      throw new Error('Invalid Operator UID.');
    }
    const cleanUnitId = payload.unitId.trim();
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(cleanUnitId)) {
      throw new Error('Select a valid dialysis unit.');
    }

    const accounts = loadLocalAccounts();
    const existingAccount = accounts.find((p) => p.uid === cleanUid);
    const cleanEmail = payload.email?.trim().slice(0, 160);
    const cleanPhone = payload.phoneNumber?.trim().slice(0, 24);
    const displayName = (
      payload.displayName.trim() ||
      cleanEmail ||
      cleanPhone ||
      'Operator'
    ).slice(0, 120);
    const nowIso = new Date().toISOString();
    const approvedBy = (authUser.email || authUser.phoneNumber || authUser.uid).slice(0, 160);

    const updatedAccount: LocalStoredAccount = {
      uid: cleanUid,
      displayName,
      role: payload.role,
      unitId: cleanUnitId,
      unitApprovalStatus: payload.unitApprovalStatus,
      approvedBy,
      updatedAt: nowIso,
      email: cleanEmail || existingAccount?.email,
      contactEmail: existingAccount?.contactEmail,
      phoneNumber: cleanPhone || existingAccount?.phoneNumber,
      loginId: existingAccount?.loginId,
      inviteId: existingAccount?.inviteId,
      passwordHash: existingAccount?.passwordHash || '',
    };

    const nextAccounts = existingAccount
      ? accounts.map((a) => (a.uid === cleanUid ? updatedAccount : a))
      : [updatedAccount, ...accounts];
    saveLocalAccounts(nextAccounts);
    setPortalUserProfiles(
      nextAccounts
        .map(({ passwordHash: _ignored, ...profile }) => profile)
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
    );

    if (payload.fromSignupRequest) {
      const nextReqs = loadLocalSignupRequests().map((r) =>
        r.uid === cleanUid ? { ...r, status: 'Reviewed' as const } : r
      );
      saveLocalSignupRequests(nextReqs);
      setSignupRequests(nextReqs);
    }

    if (payload.unitApprovalStatus === 'Pending' && existingAccount?.inviteId) {
      const nextInvites = loadLocalPreApprovals().map((inv) =>
        inv.id === existingAccount.inviteId ? { ...inv, status: 'Revoked' as const } : inv
      );
      saveLocalPreApprovals(nextInvites);
      setPreApprovedOperators(nextInvites);
    }

    if (payload.unitApprovalStatus === 'Approved') {
      setStaff((prev) =>
        prev.map((m) => {
          const matchesUid = m.portalUid && m.portalUid === cleanUid;
          const matchesLoginId =
            existingAccount?.loginId &&
            m.loginId &&
            m.loginId.toLowerCase() === existingAccount.loginId.toLowerCase();
          const matchesNameAndUnit =
            m.unitId === cleanUnitId &&
            m.fullName.trim().toLowerCase() === displayName.toLowerCase();
          if (
            m.status === 'Terminated' &&
            (matchesUid || matchesLoginId || matchesNameAndUnit)
          ) {
            return {
              ...m,
              status: 'On Duty',
              unitApprovalStatus: 'Approved',
              terminatedAt: undefined,
            };
          }
          return m;
        })
      );
    }

    if (payload.role === 'Unit Manager' && payload.unitApprovalStatus === 'Approved') {
      setUnits((prev) =>
        prev.map((u) => (u.id === cleanUnitId ? { ...u, unitManagerName: displayName } : u))
      );
    }
  };

  const handleCreateStaffCredentials = async (payload: {
    displayName: string;
    loginIdentifier?: string;
    password?: string;
    role: 'Unit Manager' | 'Accountant';
    unitId: string;
    recipientEmail?: string;
    recipientPhone?: string;
    addToStaffDirectory?: boolean;
  }): Promise<{
    uid: string;
    loginId: string;
    password: string;
    authEmail: string;
    delivery?: CredentialDispatchResponse;
  }> => {
    if (!isAdmin || !authUser) {
      throw new Error('Only Admin can create staff login credentials.');
    }
    const cleanName = payload.displayName.trim().slice(0, 120);
    if (!cleanName) {
      throw new Error('Enter the staff member full name.');
    }
    const cleanUnitId = payload.unitId.trim();
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(cleanUnitId)) {
      throw new Error('Select a valid dialysis unit.');
    }
    const targetUnit = units.find((u) => u.id === cleanUnitId);
    const autoGenerated = generateSecureStaffCredentials(
      payload.role,
      cleanName,
      targetUnit?.unitCode
    );
    const rawLoginIdentifier = payload.loginIdentifier?.trim() || autoGenerated.loginId;
    const finalPassword = payload.password?.trim() || autoGenerated.password;

    const resolved = resolveStaffLoginIdentifier(rawLoginIdentifier);
    if (!resolved) {
      throw new Error(
        'Enter a valid Staff Login ID (3–40 letters/numbers, e.g. mgr-bbs-01) or a valid Email address.'
      );
    }
    if (finalPassword.length < 6) {
      throw new Error('Password must be at least 6 characters long.');
    }

    let cleanRecipientEmail: string | undefined;
    if (payload.recipientEmail?.trim()) {
      const normalizedEmail = normalizeContactInput(payload.recipientEmail);
      if (!normalizedEmail || normalizedEmail.contactType !== 'email') {
        throw new Error('Enter a valid recipient email address for credential delivery.');
      }
      cleanRecipientEmail = normalizedEmail.contactValue;
    }

    let cleanRecipientPhone: string | undefined;
    if (payload.recipientPhone?.trim()) {
      const normalizedPhone = normalizeContactInput(payload.recipientPhone);
      if (!normalizedPhone || normalizedPhone.contactType !== 'phone') {
        throw new Error('Enter a valid 10-digit or +91 mobile number for SMS delivery.');
      }
      cleanRecipientPhone = normalizedPhone.contactValue;
    }

    const existingAccounts = loadLocalAccounts();
    const duplicate = existingAccounts.find(
      (acc) =>
        (acc.loginId && acc.loginId.toLowerCase() === resolved.loginId.toLowerCase()) ||
        (acc.email && acc.email.toLowerCase() === resolved.authEmail.toLowerCase())
    );
    if (duplicate) {
      throw new Error(
        `Login ID "${resolved.loginId}" is already assigned. Choose another Login ID.`
      );
    }

    const createdUid = `staff-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const passwordHash = await sha256Hex(finalPassword);
    const nowIso = new Date().toISOString();

    const newAccount: LocalStoredAccount = {
      uid: createdUid,
      displayName: cleanName,
      email: resolved.authEmail,
      loginId: resolved.loginId,
      role: payload.role,
      unitId: cleanUnitId,
      unitApprovalStatus: 'Approved',
      approvedBy: (authUser.email || authUser.phoneNumber || authUser.uid).slice(0, 160),
      updatedAt: nowIso,
      passwordHash,
      ...(cleanRecipientEmail ? { contactEmail: cleanRecipientEmail } : {}),
      ...(cleanRecipientPhone ? { phoneNumber: cleanRecipientPhone } : {}),
    };

    const nextAccounts = [newAccount, ...existingAccounts];
    saveLocalAccounts(nextAccounts);
    setPortalUserProfiles(
      nextAccounts
        .map(({ passwordHash: _ignored, ...profile }) => profile)
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
    );

    if (payload.role === 'Unit Manager') {
      setUnits((prev) =>
        prev.map((u) => (u.id === cleanUnitId ? { ...u, unitManagerName: cleanName } : u))
      );
    }

    if (payload.addToStaffDirectory) {
      const existingIndex = staff.findIndex(
        (m) =>
          m.unitId === cleanUnitId &&
          m.fullName.trim().toLowerCase() === cleanName.toLowerCase()
      );
      if (existingIndex >= 0) {
        setStaff((prev) =>
          prev.map((m, idx) =>
            idx === existingIndex
              ? {
                  ...m,
                  portalRole: payload.role,
                  unitApprovalStatus: 'Approved',
                  status: 'On Duty',
                  portalUid: createdUid,
                  loginId: resolved.loginId,
                  contactEmail: cleanRecipientEmail || m.contactEmail,
                  contactPhone: cleanRecipientPhone || m.contactPhone,
                  terminatedAt: undefined,
                }
              : m
          )
        );
      } else {
        handleAddStaff({
          fullName: cleanName,
          role: payload.role,
          portalRole: payload.role,
          hospitalId: targetUnit?.hospitalId || 'CENTRAL',
          unitId: cleanUnitId,
          unitApprovalStatus: 'Approved',
          shift: 'Day Office',
          certification:
            payload.role === 'Unit Manager'
              ? 'Unit Operations Lead'
              : 'Unit Billing & Inventory',
          status: 'On Duty',
          portalUid: createdUid,
          loginId: resolved.loginId,
          contactEmail: cleanRecipientEmail,
          contactPhone: cleanRecipientPhone,
        });
      }
    }

    let delivery: CredentialDispatchResponse | undefined;
    if (cleanRecipientEmail || cleanRecipientPhone) {
      const unitLabel = targetUnit ? `${targetUnit.unitCode} · ${targetUnit.unitName}` : cleanUnitId;
      try {
        delivery = await dispatchStaffCredentialsViaServer({
          staffName: cleanName,
          role: payload.role,
          unitLabel,
          loginId: resolved.loginId,
          password: finalPassword,
          recipientEmail: cleanRecipientEmail,
          recipientPhone: cleanRecipientPhone,
        });
      } catch (dispatchErr) {
        const msg =
          dispatchErr instanceof Error
            ? dispatchErr.message
            : 'Automatic delivery could not complete. Use the SMS/Email buttons below.';
        delivery = {
          email: {
            attempted: Boolean(cleanRecipientEmail),
            sent: false,
            providerConfigured: false,
            message: cleanRecipientEmail ? msg : 'No email address provided.',
          },
          sms: {
            attempted: Boolean(cleanRecipientPhone),
            sent: false,
            providerConfigured: false,
            message: cleanRecipientPhone ? msg : 'No mobile number provided.',
          },
        };
      }
    }

    return {
      uid: createdUid,
      loginId: resolved.loginId,
      password: finalPassword,
      authEmail: resolved.authEmail,
      delivery,
    };
  };

  const handleCreatePreApproval = async (payload: {
    displayName: string;
    contact: string;
    role: 'Unit Manager' | 'Accountant';
    unitId: string;
  }) => {
    if (!isAdmin || !authUser) return;
    const normalized = normalizeContactInput(payload.contact);
    if (!normalized) {
      throw new Error('Enter a valid email address or 10-digit/+91 mobile number.');
    }
    const cleanUnitId = payload.unitId.trim();
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(cleanUnitId)) {
      throw new Error('Select a valid dialysis unit.');
    }

    const inviteId = await computeContactInviteId(normalized.contactType, normalized.contactValue);
    const cleanName = (payload.displayName.trim() || normalized.contactValue).slice(0, 120);
    const inviteDoc: PreApprovedOperator = {
      id: inviteId,
      contactType: normalized.contactType,
      contactValue: normalized.contactValue,
      displayName: cleanName,
      role: payload.role,
      unitId: cleanUnitId,
      status: 'Active',
      createdBy: (authUser.email || authUser.phoneNumber || authUser.uid).slice(0, 160),
      createdAt: new Date().toISOString(),
    };

    const nextInvites = [
      inviteDoc,
      ...loadLocalPreApprovals().filter((item) => item.id !== inviteId),
    ];
    saveLocalPreApprovals(nextInvites);
    setPreApprovedOperators(nextInvites);

    const matchingPendingReq = signupRequests.find((req) => {
      if (req.status !== 'Pending') return false;
      if (normalized.contactType === 'email') {
        return req.email?.trim().toLowerCase() === normalized.contactValue;
      }
      return req.phoneNumber?.trim() === normalized.contactValue;
    });
    if (matchingPendingReq) {
      await handleApprovePortalUser({
        uid: matchingPendingReq.uid,
        displayName: cleanName || matchingPendingReq.displayName,
        email: matchingPendingReq.email,
        phoneNumber: matchingPendingReq.phoneNumber,
        role: payload.role,
        unitId: cleanUnitId,
        unitApprovalStatus: 'Approved',
        fromSignupRequest: true,
      });
    }
  };

  const handleTogglePreApprovalStatus = async (invite: PreApprovedOperator) => {
    if (!isAdmin) return;
    const nextStatus: 'Active' | 'Revoked' = invite.status === 'Active' ? 'Revoked' : 'Active';
    const nextInvites = loadLocalPreApprovals().map((item) =>
      item.id === invite.id ? { ...item, status: nextStatus } : item
    );
    saveLocalPreApprovals(nextInvites);
    setPreApprovedOperators(nextInvites);
  };

  const handleDeletePreApproval = async (inviteId: string) => {
    if (!isAdmin) return;
    const nextInvites = loadLocalPreApprovals().filter((item) => item.id !== inviteId);
    saveLocalPreApprovals(nextInvites);
    setPreApprovedOperators(nextInvites);
  };

  const handleRejectSignupRequest = async (uid: string) => {
    if (!isAdmin) return;
    const nextReqs = loadLocalSignupRequests().filter((item) => item.uid !== uid);
    saveLocalSignupRequests(nextReqs);
    setSignupRequests(nextReqs);
  };

  const handleTerminatePortalUser = async (uid: string) => {
    if (!isAdmin || !authUser) return;
    if (uid === authUser.uid) {
      throw new Error('You cannot terminate your own active Admin account.');
    }
    const existingProfile = portalUserProfiles.find((p) => p.uid === uid);
    const nowIso = new Date().toISOString();
    const adminActor = (authUser.email || authUser.phoneNumber || authUser.uid).slice(0, 160);

    const nextAccounts = loadLocalAccounts().map((acc) =>
      acc.uid === uid
        ? {
            ...acc,
            unitApprovalStatus: 'Terminated' as const,
            terminatedBy: adminActor,
            terminatedAt: nowIso,
            updatedAt: nowIso,
          }
        : acc
    );
    saveLocalAccounts(nextAccounts);
    setPortalUserProfiles(
      nextAccounts
        .map(({ passwordHash: _ignored, ...profile }) => profile)
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
    );

    const inviteIdsToRevoke = new Set<string>();
    if (existingProfile?.inviteId) inviteIdsToRevoke.add(existingProfile.inviteId);
    if (existingProfile?.email && !existingProfile.email.endsWith('@staff.srkidney.in')) {
      inviteIdsToRevoke.add(
        await computeContactInviteId('email', existingProfile.email.trim().toLowerCase())
      );
    }
    if (existingProfile?.phoneNumber) {
      inviteIdsToRevoke.add(
        await computeContactInviteId('phone', existingProfile.phoneNumber.trim())
      );
    }
    if (inviteIdsToRevoke.size > 0) {
      const nextInvites = loadLocalPreApprovals().map((inv) =>
        inviteIdsToRevoke.has(inv.id) ? { ...inv, status: 'Revoked' as const } : inv
      );
      saveLocalPreApprovals(nextInvites);
      setPreApprovedOperators(nextInvites);
    }

    setStaff((prev) =>
      prev.map((m) => {
        const matchesUid = m.portalUid && m.portalUid === uid;
        const matchesLoginId =
          existingProfile?.loginId &&
          m.loginId &&
          m.loginId.toLowerCase() === existingProfile.loginId.toLowerCase();
        const matchesNameAndUnit =
          existingProfile &&
          m.unitId === existingProfile.unitId &&
          m.fullName.trim().toLowerCase() === existingProfile.displayName.trim().toLowerCase();
        if (matchesUid || matchesLoginId || matchesNameAndUnit) {
          return {
            ...m,
            status: 'Terminated',
            unitApprovalStatus: 'Pending',
            terminatedAt: nowIso,
          };
        }
        return m;
      })
    );

    if (existingProfile?.role === 'Unit Manager') {
      setUnits((prev) =>
        prev.map((u) =>
          u.id === existingProfile.unitId && u.unitManagerName === existingProfile.displayName
            ? { ...u, unitManagerName: 'Unassigned (Terminated)' }
            : u
        )
      );
    }
  };

  const handleTerminateStaffMember = async (member: StaffMember) => {
    if (!isAdmin || !authUser) return;
    const nowIso = new Date().toISOString();

    const matchedProfile = portalUserProfiles.find(
      (p) =>
        (member.portalUid && p.uid === member.portalUid) ||
        (member.loginId &&
          p.loginId &&
          p.loginId.toLowerCase() === member.loginId.toLowerCase()) ||
        (p.unitId === member.unitId &&
          p.displayName.trim().toLowerCase() === member.fullName.trim().toLowerCase())
    );

    if (matchedProfile && matchedProfile.uid !== authUser.uid) {
      await handleTerminatePortalUser(matchedProfile.uid);
    }

    const revokeIds = new Set<string>();
    if (member.contactEmail) {
      revokeIds.add(
        await computeContactInviteId('email', member.contactEmail.trim().toLowerCase())
      );
    }
    if (member.contactPhone) {
      revokeIds.add(await computeContactInviteId('phone', member.contactPhone.trim()));
    }
    if (revokeIds.size > 0) {
      const nextInvites = loadLocalPreApprovals().map((inv) =>
        revokeIds.has(inv.id) ? { ...inv, status: 'Revoked' as const } : inv
      );
      saveLocalPreApprovals(nextInvites);
      setPreApprovedOperators(nextInvites);
    }

    setStaff((prev) =>
      prev.map((m) =>
        m.id === member.id
          ? {
              ...m,
              status: 'Terminated',
              unitApprovalStatus: 'Pending',
              terminatedAt: nowIso,
            }
          : m
      )
    );

    if (member.role === 'Unit Manager') {
      setUnits((prev) =>
        prev.map((u) =>
          u.id === member.unitId && u.unitManagerName === member.fullName
            ? { ...u, unitManagerName: 'Unassigned (Terminated)' }
            : u
        )
      );
    }
  };

  const handleRemovePortalUser = async (uid: string) => {
    if (!isAdmin) return;
    const existingProfile = portalUserProfiles.find((p) => p.uid === uid);
    const nextAccounts = loadLocalAccounts().filter((acc) => acc.uid !== uid);
    saveLocalAccounts(nextAccounts);
    setPortalUserProfiles(
      nextAccounts
        .map(({ passwordHash: _ignored, ...profile }) => profile)
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
    );
    if (existingProfile?.inviteId) {
      const nextInvites = loadLocalPreApprovals().map((inv) =>
        inv.id === existingProfile.inviteId ? { ...inv, status: 'Revoked' as const } : inv
      );
      saveLocalPreApprovals(nextInvites);
      setPreApprovedOperators(nextInvites);
    }
  };

  const stockAlertsCount = (
    isAdmin
      ? inventory
      : isUnitApproved
      ? inventory.filter((i) => i.unitId === effectiveUnitId)
      : []
  ).filter((i) => i.status !== 'Adequate').length;

  const handleSignOut = async () => {
    setSignOutError('');
    saveLocalSession(null);
    setAuthUser(null);
    setAccessState({
      role: null,
      unitId: '',
      unitApproved: false,
      displayName: '',
    });
  };

  const handleRefreshAccessStatus = async () => {
    if (!authUser) return;
    setRefreshingAccess(true);
    setVerificationBanner('');
    try {
      await resolveUserAccess(authUser);
    } catch (error) {
      setVerificationBanner(
        error instanceof Error ? error.message : 'Could not refresh approval status.'
      );
    } finally {
      setRefreshingAccess(false);
    }
  };

  const handleSubmitQuickApprovalRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) return;
    const cleanUnitId = (quickReqUnitId || units[0]?.id || '').trim();
    if (!cleanUnitId) return;

    setQuickReqBusy(true);
    setQuickReqFeedback(null);
    try {
      const cleanDisplayName = (
        quickReqName.trim() ||
        authUser.displayName ||
        authUser.email ||
        authUser.phoneNumber ||
        'Operator'
      ).slice(0, 120);
      const requestDoc: SignupRequestRecord = {
        uid: authUser.uid,
        displayName: cleanDisplayName,
        requestedRole: quickReqRole,
        requestedUnitId: cleanUnitId,
        status: 'Pending',
        requestedAt: new Date().toISOString(),
        ...(authUser.email ? { email: authUser.email.trim().toLowerCase().slice(0, 160) } : {}),
        ...(authUser.phoneNumber ? { phoneNumber: authUser.phoneNumber.trim().slice(0, 24) } : {}),
      };

      const nextReqs = [
        requestDoc,
        ...loadLocalSignupRequests().filter((r) => r.uid !== authUser.uid),
      ];
      saveLocalSignupRequests(nextReqs);
      setSignupRequests(nextReqs);

      setAccessState((prev) => ({
        ...prev,
        displayName: cleanDisplayName,
        hasSignupRequest: true,
        requestedRole: quickReqRole,
        requestedUnitId: cleanUnitId,
      }));
      setQuickReqFeedback({
        type: 'success',
        message: 'Approval request saved locally. Sign in as Admin to approve it in Staff Directory.',
      });
    } catch (error) {
      setQuickReqFeedback({
        type: 'error',
        message:
          error instanceof Error
            ? error.message
            : 'Could not submit approval request. Please try again.',
      });
    } finally {
      setQuickReqBusy(false);
    }
  };

  const pendingApprovalsCount = isAdmin
    ? signupRequests.filter((r) => r.status === 'Pending').length
    : 0;

  const handleOpenApprovals = useCallback(() => {
    if (!isAdmin) return;
    setDrillHospitalId(undefined);
    setDrillUnitId(undefined);
    setStaffInitialViewMode('approvals');
    setActivePage('staff');
  }, [isAdmin]);

  const handleOpenCreateStaffLogin = useCallback(() => {
    if (!isAdmin) return;
    setDrillHospitalId(undefined);
    setDrillUnitId(undefined);
    setStaffInitialViewMode('approvals');
    setOpenCreateLoginSignal((prev) => prev + 1);
    setActivePage('staff');
  }, [isAdmin]);

  const handleNavigate = (page: PageId, filterHospitalId?: string, filterUnitId?: string) => {
    if (page === 'hospitals' && !isAdmin) {
      setActivePage('dashboard');
      return;
    }
    setStaffInitialViewMode(undefined);
    setDrillHospitalId(filterHospitalId);
    setDrillUnitId(filterUnitId);
    setActivePage(page);
  };

  const handleAddHospitalWithUnit = (payload: {
    name: string;
    city: string;
    district: string;
    address: string;
    directorName: string;
    contactEmail: string;
    revenueSharePct: number;
    unitManagerName: string;
    initialBedCount: number;
  }) => {
    if (!isAdmin) return;
    const idx = hospitals.length + 1;
    const uniqueSuffix = Date.now().toString(36).slice(-4);
    const cityPrefix = payload.city.slice(0, 3).toUpperCase().replace(/[^A-Z]/g, 'X') || 'ODN';
    const newHospitalId = `hosp-${cityPrefix.toLowerCase()}-${uniqueSuffix}`;
    const newUnitId = `unit-${cityPrefix.toLowerCase()}-${uniqueSuffix}`;
    const bedCount = Math.min(20, Math.max(1, Math.floor(payload.initialBedCount || 2)));

    const newHospital: PartnerHospital = {
      id: newHospitalId,
      code: `NH-${cityPrefix}-0${idx}`,
      name: payload.name,
      district: payload.district,
      city: payload.city,
      address: payload.address,
      directorName: payload.directorName,
      contactEmail: payload.contactEmail,
      partnershipStart: '2026-11-27',
      revenueSharePct: payload.revenueSharePct,
      status: 'Onboarding',
      linkedUnitId: newUnitId,
    };

    const generatedBeds = Array.from({ length: bedCount }, (_, i) => ({
      bedCode: `BED-${String(i + 1).padStart(2, '0')}`,
      assignedMachineId: '',
      currentSlotRef: 'Ready for Allocation',
      shiftSchedule: (i % 2 === 0 ? 'Morning' : 'Afternoon') as 'Morning' | 'Afternoon',
      status: 'Available' as const,
    }));

    const newUnit: DialysisUnit = {
      id: newUnitId,
      unitCode: `ODN-UNIT-${cityPrefix}-0${idx}`,
      hospitalId: newHospitalId,
      unitName: `${payload.city} Renal Unit`,
      initialBedTier: `${bedCount}-Bed Unit`,
      totalBeds: bedCount,
      floorWing: 'Ground Floor · Dialysis Wing',
      unitManagerName: payload.unitManagerName,
      roPlantState: 'Nominal',
      todaySessionsCount: 0,
      dailyCapacitySessions: bedCount * 3,
      status: 'Operational',
      beds: generatedBeds,
    };

    setHospitals((prev) => [newHospital, ...prev]);
    setUnits((prev) => [newUnit, ...prev]);
  };

  const handleToggleHospitalStatus = (hospitalId: string) => {
    if (!isAdmin) return;
    setHospitals((prev) =>
      prev.map((h) =>
        h.id === hospitalId
          ? { ...h, status: h.status === 'Active' ? 'Onboarding' : 'Active' }
          : h
      )
    );
  };

  const handleRemoveHospital = (hospitalId: string) => {
    if (!isAdmin) return;
    const targetHospital = hospitals.find((h) => h.id === hospitalId);
    const removedUnitIds = new Set(
      units
        .filter((u) => u.hospitalId === hospitalId || u.id === targetHospital?.linkedUnitId)
        .map((u) => u.id)
    );

    setHospitals((prev) => prev.filter((h) => h.id !== hospitalId));
    setUnits((prev) => prev.filter((u) => !removedUnitIds.has(u.id)));
    setMachines((prev) =>
      prev.filter((m) => m.hospitalId !== hospitalId && !removedUnitIds.has(m.unitId))
    );
    setBilling((prev) =>
      prev.filter((b) => b.hospitalId !== hospitalId && !removedUnitIds.has(b.unitId))
    );
    setInventory((prev) =>
      prev.filter((i) => i.hospitalId !== hospitalId && !removedUnitIds.has(i.unitId))
    );
    setStaff((prev) =>
      prev.map((s) =>
        s.hospitalId === hospitalId || removedUnitIds.has(s.unitId)
          ? {
              ...s,
              hospitalId: 'CENTRAL',
              unitId: 'CENTRAL',
              unitApprovalStatus: 'Pending',
            }
          : s
      )
    );
    setWeeklyRoster((prev) => prev.filter((r) => !removedUnitIds.has(r.unitId)));

    if (drillHospitalId === hospitalId) {
      setDrillHospitalId(undefined);
    }
    if (drillUnitId && removedUnitIds.has(drillUnitId)) {
      setDrillUnitId(undefined);
    }
  };

  const handleUpdateBedStatus = (
    unitId: string,
    bedCode: string,
    nextStatus: BedOperationalStatus
  ) => {
    setUnits((prev) =>
      prev.map((unit) => {
        if (unit.id !== unitId) return unit;
        const updatedBeds = unit.beds.map((bed) =>
          bed.bedCode === bedCode ? { ...bed, status: nextStatus } : bed
        );
        const anyMaintenance = updatedBeds.some((b) => b.status === 'Maintenance');
        return {
          ...unit,
          beds: updatedBeds,
          status: anyMaintenance ? 'Partial Capacity' : 'Operational',
        };
      })
    );
  };

  const handleStartDialysisSession = async (
    input: StartDialysisSessionInput
  ): Promise<DialysisSessionRecord> => {
    if (!authUser || (!isAdmin && !isUnitApproved)) {
      throw new Error('Only approved operators or Admin can start dialysis sessions.');
    }

    const targetUnitId = (isAdmin ? input.unitId : effectiveUnitId).trim();
    const targetUnit = units.find((u) => u.id === targetUnitId);
    if (!targetUnit) {
      throw new Error('Selected dialysis unit was not found.');
    }

    const allStoredPatients = loadLocalPatients();
    const patient = allStoredPatients.find((p) => p.id === input.patientId);
    if (!patient || patient.unitId !== targetUnitId) {
      throw new Error(
        `Patient must be registered in ${targetUnit.unitCode} before dialysis can be started.`
      );
    }

    if (patient.status !== 'Active' && patient.status !== 'Scheduled') {
      throw new Error(
        `Patient ${patient.fullName} is ${patient.status}. Mark status Active or Scheduled before starting dialysis.`
      );
    }

    const allSessions = loadLocalDialysisSessions();
    const patientAlreadyActive = allSessions.find(
      (s) => s.patientId === patient.id && s.status === 'In Progress'
    );
    if (patientAlreadyActive) {
      throw new Error(
        `${patient.fullName} already has an active session (${patientAlreadyActive.sessionCode}) on ${patientAlreadyActive.bedCode}.`
      );
    }

    const targetBed = targetUnit.beds.find((b) => b.bedCode === input.bedCode);
    const bedOccupiedBySession = allSessions.some(
      (s) =>
        s.unitId === targetUnitId &&
        s.bedCode === input.bedCode &&
        s.status === 'In Progress'
    );
    if (!targetBed || targetBed.status !== 'Available' || bedOccupiedBySession) {
      throw new Error(
        `Bed ${input.bedCode} in ${targetUnit.unitCode} is not currently Available.`
      );
    }

    const linkedMachine = machines.find(
      (m) =>
        m.id === targetBed.assignedMachineId ||
        (m.unitId === targetUnitId && m.bedCode === targetBed.bedCode)
    );

    const nowIso = new Date().toISOString();
    const todayIso = nowIso.slice(0, 10);
    const unitToken = targetUnit.unitCode
      .replace(/^ODN-UNIT-/i, '')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase()
      .slice(0, 8);
    const unitSessionCount = allSessions.filter((s) => s.unitId === targetUnitId).length;
    const sessionCode = `SES-${unitToken || 'ODN'}-${String(unitSessionCount + 101)}`;
    const startedBy = (
      accessState.displayName ||
      authUser.email ||
      authUser.phoneNumber ||
      authUser.uid
    )
      .trim()
      .slice(0, 160);

    const createdSession: DialysisSessionRecord = {
      id: `ses-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      sessionCode,
      unitId: targetUnitId,
      hospitalId: targetUnit.hospitalId,
      patientId: patient.id,
      patientRegCode: patient.registrationCode,
      patientName: patient.fullName,
      bedCode: targetBed.bedCode,
      machineAssetTag: linkedMachine?.assetTag,
      shift: input.shift,
      sessionDate: todayIso,
      startedAt: nowIso,
      preWeightKg: input.preWeightKg,
      bpReading: input.bpReading,
      notes: input.notes,
      startedBy,
      status: 'In Progress',
    };

    const nextAllSessions = [createdSession, ...allSessions];
    saveLocalDialysisSessions(nextAllSessions);
    setDialysisSessions(
      isAdmin ? nextAllSessions : nextAllSessions.filter((s) => s.unitId === effectiveUnitId)
    );

    if (patient.status === 'Scheduled') {
      const nextPatients = allStoredPatients.map((p) =>
        p.id === patient.id ? { ...p, status: 'Active' as const, updatedAt: nowIso } : p
      );
      saveLocalPatients(nextPatients);
      setPatientRegistrations(
        isAdmin ? nextPatients : nextPatients.filter((p) => p.unitId === effectiveUnitId)
      );
    }

    setUnits((prev) =>
      prev.map((unit) => {
        if (unit.id !== targetUnitId) return unit;
        const nextBeds = unit.beds.map((bed) =>
          bed.bedCode === targetBed.bedCode
            ? {
                ...bed,
                status: 'Occupied (Sample)' as BedOperationalStatus,
                shiftSchedule: input.shift,
                currentSlotRef: `${patient.registrationCode} · ${patient.fullName}`,
              }
            : bed
        );
        return {
          ...unit,
          beds: nextBeds,
          todaySessionsCount: unit.todaySessionsCount + 1,
          dailyCapacitySessions: Math.max(
            unit.dailyCapacitySessions,
            unit.todaySessionsCount + 1
          ),
        };
      })
    );

    return createdSession;
  };

  const handleCompleteDialysisSession = async (
    sessionId: string,
    options: {
      postWeightKg?: number;
      notes?: string;
      nextBedStatus: 'Sanitization' | 'Available';
      outcome: 'Completed' | 'Cancelled';
    }
  ) => {
    if (!authUser || (!isAdmin && !isUnitApproved)) return;
    const allSessions = loadLocalDialysisSessions();
    const targetSession = allSessions.find((s) => s.id === sessionId);
    if (!targetSession || targetSession.status !== 'In Progress') return;
    if (!isAdmin && targetSession.unitId !== effectiveUnitId) {
      throw new Error('You can only update dialysis sessions within your assigned unit.');
    }

    const nowIso = new Date().toISOString();
    const nextBedStatus: BedOperationalStatus =
      options.outcome === 'Cancelled' ? 'Available' : options.nextBedStatus;

    const nextAllSessions = allSessions.map((s) =>
      s.id === sessionId
        ? {
            ...s,
            status: options.outcome,
            completedAt: nowIso,
            postWeightKg:
              options.outcome === 'Completed' ? options.postWeightKg : undefined,
            notes: options.notes !== undefined ? options.notes : s.notes,
          }
        : s
    );

    saveLocalDialysisSessions(nextAllSessions);
    setDialysisSessions(
      isAdmin ? nextAllSessions : nextAllSessions.filter((s) => s.unitId === effectiveUnitId)
    );

    setUnits((prev) =>
      prev.map((unit) => {
        if (unit.id !== targetSession.unitId) return unit;
        const nextBeds = unit.beds.map((bed) =>
          bed.bedCode === targetSession.bedCode
            ? {
                ...bed,
                status: nextBedStatus,
                currentSlotRef:
                  nextBedStatus === 'Available'
                    ? 'Ready for Allocation'
                    : 'Post-Dialysis Sanitization',
              }
            : bed
        );
        return {
          ...unit,
          beds: nextBeds,
          todaySessionsCount:
            options.outcome === 'Cancelled'
              ? Math.max(0, unit.todaySessionsCount - 1)
              : unit.todaySessionsCount,
        };
      })
    );
  };

  const handleAddBedsToUnit = (
    unitId: string,
    count: number,
    shiftSchedule: 'Morning' | 'Afternoon' | 'Evening',
    initialStatus: BedOperationalStatus = 'Available'
  ) => {
    setUnits((prev) =>
      prev.map((unit) => {
        if (unit.id !== unitId) return unit;
        const remainingCapacity = Math.max(0, 20 - unit.beds.length);
        if (remainingCapacity <= 0) return unit;

        const safeCount = Math.min(remainingCapacity, Math.max(1, Math.floor(count || 1)));
        const usedNumbers = new Set(
          unit.beds
            .map((b) => parseInt(b.bedCode.replace(/\D/g, ''), 10))
            .filter((n) => !Number.isNaN(n) && n >= 1 && n <= 20)
        );
        const availableNumbers: number[] = [];
        for (let n = 1; n <= 20 && availableNumbers.length < safeCount; n += 1) {
          if (!usedNumbers.has(n)) availableNumbers.push(n);
        }

        const addedBeds = availableNumbers.map((num) => ({
          bedCode: `BED-${String(num).padStart(2, '0')}`,
          assignedMachineId: '',
          currentSlotRef:
            initialStatus === 'Maintenance'
              ? 'Maintenance Window'
              : initialStatus === 'Sanitization'
              ? 'Sanitization Cycle'
              : 'New Bed Slot Ready',
          shiftSchedule,
          status: initialStatus,
        }));
        const nextBeds = [...unit.beds, ...addedBeds];
        const newTotal = nextBeds.length;
        const anyMaintenance = nextBeds.some((b) => b.status === 'Maintenance');
        return {
          ...unit,
          totalBeds: newTotal,
          initialBedTier: `${newTotal}-Bed Unit`,
          dailyCapacitySessions: newTotal * 3,
          status: anyMaintenance ? 'Partial Capacity' : unit.status,
          beds: nextBeds,
        };
      })
    );
  };

  const handleSetUnitBedCapacity = (
    unitId: string,
    targetCount: number,
    shiftSchedule: 'Morning' | 'Afternoon' | 'Evening',
    initialStatus: BedOperationalStatus = 'Available'
  ) => {
    const clampedTarget = Math.min(20, Math.max(1, Math.floor(targetCount || 1)));
    setUnits((prev) =>
      prev.map((unit) => {
        if (unit.id !== unitId) return unit;
        const currentCount = unit.beds.length;
        if (clampedTarget === currentCount) return unit;

        if (clampedTarget > currentCount) {
          const addCount = clampedTarget - currentCount;
          const usedNumbers = new Set(
            unit.beds
              .map((b) => parseInt(b.bedCode.replace(/\D/g, ''), 10))
              .filter((n) => !Number.isNaN(n) && n >= 1 && n <= 20)
          );
          const availableNumbers: number[] = [];
          for (let n = 1; n <= 20 && availableNumbers.length < addCount; n += 1) {
            if (!usedNumbers.has(n)) availableNumbers.push(n);
          }
          const addedBeds = availableNumbers.map((num) => ({
            bedCode: `BED-${String(num).padStart(2, '0')}`,
            assignedMachineId: '',
            currentSlotRef:
              initialStatus === 'Maintenance'
                ? 'Maintenance Window'
                : initialStatus === 'Sanitization'
                ? 'Sanitization Cycle'
                : 'New Bed Slot Ready',
            shiftSchedule,
            status: initialStatus,
          }));
          const nextBeds = [...unit.beds, ...addedBeds];
          const newTotal = nextBeds.length;
          const anyMaintenance = nextBeds.some((b) => b.status === 'Maintenance');
          return {
            ...unit,
            totalBeds: newTotal,
            initialBedTier: `${newTotal}-Bed Unit`,
            dailyCapacitySessions: Math.max(unit.todaySessionsCount, newTotal * 3),
            status: anyMaintenance ? 'Partial Capacity' : unit.status,
            beds: nextBeds,
          };
        }

        // Scale down by removing trailing Available beds (never removing occupied/non-available beds)
        const toRemoveCount = currentCount - clampedTarget;
        const activeSessionBedCodes = new Set(
          dialysisSessions
            .filter((s) => s.unitId === unitId && s.status === 'In Progress')
            .map((s) => s.bedCode)
        );
        const removableCodes = new Set<string>();
        for (let i = unit.beds.length - 1; i >= 0 && removableCodes.size < toRemoveCount; i -= 1) {
          const b = unit.beds[i];
          if (b.status === 'Available' && !activeSessionBedCodes.has(b.bedCode)) {
            removableCodes.add(b.bedCode);
          }
        }
        const nextBeds = unit.beds.filter((b) => !removableCodes.has(b.bedCode));
        if (nextBeds.length === 0) return unit;
        const newTotal = nextBeds.length;
        const anyMaintenance = nextBeds.some((b) => b.status === 'Maintenance');
        return {
          ...unit,
          totalBeds: newTotal,
          initialBedTier: `${newTotal}-Bed Unit`,
          dailyCapacitySessions: Math.max(unit.todaySessionsCount, newTotal * 3),
          status: anyMaintenance ? 'Partial Capacity' : 'Operational',
          beds: nextBeds,
        };
      })
    );
  };

  const handleRemoveBedFromUnit = (unitId: string, bedCode: string) => {
    setUnits((prev) =>
      prev.map((unit) => {
        if (unit.id !== unitId || unit.beds.length <= 1) return unit;
        const nextBeds = unit.beds.filter((b) => b.bedCode !== bedCode);
        const newTotal = nextBeds.length;
        return {
          ...unit,
          totalBeds: newTotal,
          initialBedTier: `${newTotal}-Bed Unit`,
          dailyCapacitySessions: Math.max(newTotal, unit.dailyCapacitySessions - 3),
          beds: nextBeds,
        };
      })
    );
  };

  const handleLogMaintenance = (machineId: string) => {
    setMachines((prev) =>
      prev.map((m) =>
        m.id === machineId
          ? {
              ...m,
              status: 'Operational',
              lastMaintenanceDate: '2026-11-27',
              nextServiceDue: '2027-02-27',
            }
          : m
      )
    );
  };

  const handleToggleMachineStatus = (machineId: string, status: MachineStatus) => {
    setMachines((prev) => prev.map((m) => (m.id === machineId ? { ...m, status } : m)));
  };

  const handleAddMachine = (payload: {
    assetTag: string;
    model: string;
    manufacturer: string;
    serialNumber: string;
    hospitalId: string;
    unitId: string;
    bedCode: string;
  }) => {
    const newItem: DialysisMachine = {
      id: `mach-${Date.now()}`,
      assetTag: payload.assetTag,
      model: payload.model,
      manufacturer: payload.manufacturer,
      serialNumber: payload.serialNumber,
      hospitalId: payload.hospitalId,
      unitId: payload.unitId,
      bedCode: payload.bedCode,
      operatingHours: 0,
      lastMaintenanceDate: '2026-11-27',
      nextServiceDue: '2027-02-27',
      status: 'Operational',
    };
    setMachines((prev) => [newItem, ...prev]);
  };

  const handleAddStaff = (member: Omit<StaffMember, 'id' | 'staffCode'>) => {
    if (!isAdmin) return;
    const newId = `stf-${Date.now()}`;
    const nextCode = `ODN-STF-${staff.length + 1}`;
    const created: StaffMember = {
      ...member,
      id: newId,
      staffCode: nextCode,
    };
    setStaff((prev) => [created, ...prev]);
    setWeeklyRoster((prev) => [
      ...prev,
      ...ROSTER_WEEK_OPTIONS.slice(0, 2).map((w, idx) => ({
        staffId: newId,
        unitId: created.unitId,
        weekStartDate: w.weekStartDate,
        days: getDefaultRosterDays(created, idx),
      })),
    ]);
  };

  const handleRemoveStaff = (staffId: string) => {
    if (!isAdmin) return;
    setStaff((prev) => prev.filter((s) => s.id !== staffId));
    setWeeklyRoster((prev) => prev.filter((r) => r.staffId !== staffId));
  };

  const handleUpdateStaffRole = (staffId: string, nextRole: StaffRoleType) => {
    if (!isAdmin) return;
    const mappedPortalRole: UserRole =
      nextRole === 'Network Admin' || nextRole === 'Nephrologist (Visiting)'
        ? 'Admin'
        : nextRole === 'Accountant'
        ? 'Accountant'
        : 'Unit Manager';
    setStaff((prev) =>
      prev.map((s) =>
        s.id === staffId ? { ...s, role: nextRole, portalRole: mappedPortalRole } : s
      )
    );
  };

  const handleApproveStaffUnit = (
    staffId: string,
    unitId: string,
    approvalStatus: 'Approved' | 'Pending'
  ) => {
    if (!isAdmin) return;
    const targetUnit = units.find((u) => u.id === unitId);
    const targetHospitalId = unitId === 'CENTRAL' ? 'CENTRAL' : targetUnit?.hospitalId || 'CENTRAL';
    const targetMember = staff.find((s) => s.id === staffId);

    setStaff((prev) =>
      prev.map((s) =>
        s.id === staffId
          ? {
              ...s,
              unitId,
              hospitalId: targetHospitalId,
              unitApprovalStatus: approvalStatus,
            }
          : s
      )
    );

    setWeeklyRoster((prev) =>
      prev.map((r) => (r.staffId === staffId ? { ...r, unitId } : r))
    );

    if (
      targetMember?.role === 'Unit Manager' &&
      approvalStatus === 'Approved' &&
      targetUnit
    ) {
      setUnits((prev) =>
        prev.map((u) =>
          u.id === targetUnit.id ? { ...u, unitManagerName: targetMember.fullName } : u
        )
      );
    }
  };

  const handleUpdateRosterCell = (
    staffId: string,
    unitId: string,
    weekStartDate: string,
    day: RosterDayKey,
    shift: RosterShiftValue
  ) => {
    if (activeRole !== 'Admin' && activeRole !== 'Unit Manager') return;
    if (activeRole === 'Unit Manager' && (!isUnitApproved || unitId !== effectiveUnitId)) return;

    setWeeklyRoster((prev) => {
      const idx = prev.findIndex(
        (entry) => entry.staffId === staffId && entry.weekStartDate === weekStartDate
      );
      if (idx >= 0) {
        return prev.map((entry, i) =>
          i === idx ? { ...entry, days: { ...entry.days, [day]: shift } } : entry
        );
      }
      const member = staff.find((s) => s.id === staffId);
      const baseDays = member
        ? getDefaultRosterDays(member, 0)
        : {
            Mon: 'Morning' as RosterShiftValue,
            Tue: 'Morning' as RosterShiftValue,
            Wed: 'Morning' as RosterShiftValue,
            Thu: 'Morning' as RosterShiftValue,
            Fri: 'Morning' as RosterShiftValue,
            Sat: 'Morning' as RosterShiftValue,
            Sun: 'Off' as RosterShiftValue,
          };
      return [
        ...prev,
        {
          staffId,
          unitId,
          weekStartDate,
          days: { ...baseDays, [day]: shift },
        },
      ];
    });
  };

  const handleAutoFillWeekRoster = (targetUnitId: string, weekStartDate: string) => {
    if (activeRole !== 'Admin' && activeRole !== 'Unit Manager') return;
    if (activeRole === 'Unit Manager' && (!isUnitApproved || targetUnitId !== effectiveUnitId)) {
      return;
    }

    const targetMembers = staff.filter((m) =>
      targetUnitId === 'ALL' ? true : m.unitId === targetUnitId
    );
    const weekIdx = Math.max(
      0,
      ROSTER_WEEK_OPTIONS.findIndex((w) => w.weekStartDate === weekStartDate)
    );

    setWeeklyRoster((prev) => {
      const remaining = prev.filter(
        (entry) =>
          !(
            entry.weekStartDate === weekStartDate &&
            targetMembers.some((m) => m.id === entry.staffId)
          )
      );
      const generated = targetMembers.map((member, mIdx) => ({
        staffId: member.id,
        unitId: member.unitId,
        weekStartDate,
        days: getDefaultRosterDays(member, mIdx + weekIdx),
      }));
      return [...remaining, ...generated];
    });
  };

  const handleCycleStaffStatus = (staffId: string) => {
    if (activeRole !== 'Admin' && activeRole !== 'Unit Manager') return;
    const order: StaffMember['status'][] = ['On Duty', 'Off Shift', 'On Leave'];
    setStaff((prev) =>
      prev.map((s) => {
        if (s.id !== staffId) return s;
        if (s.status === 'Terminated') return s;
        if (activeRole === 'Unit Manager' && (!isUnitApproved || s.unitId !== effectiveUnitId)) {
          return s;
        }
        const next = order[(order.indexOf(s.status) + 1) % order.length];
        return { ...s, status: next };
      })
    );
  };

  const handleMarkSettled = (recordId: string) => {
    setBilling((prev) =>
      prev.map((r) => (r.id === recordId ? { ...r, status: 'Settled' } : r))
    );
  };

  const handleAddBatchInvoice = (payload: {
    hospitalId: string;
    sessionsBilled: number;
    ratePerSessionInr: number;
    billingPeriod: string;
  }) => {
    const hospital = hospitals.find((h) => h.id === payload.hospitalId);
    const unit = units.find((u) => u.hospitalId === payload.hospitalId);
    const gross = payload.sessionsBilled * payload.ratePerSessionInr;
    const sharePct = hospital?.revenueSharePct || 35;
    const partnerShare = Math.round((gross * sharePct) / 100);
    const net = gross - partnerShare;

    const nextNum = 1101 + billing.length;
    const newRecord: BillingRecord = {
      id: `bill-${Date.now()}`,
      invoiceNumber: `INV-2026-${nextNum}`,
      hospitalId: payload.hospitalId,
      unitId: unit?.id || '',
      billingPeriod: payload.billingPeriod,
      sessionBatchRef: `Batch #${hospital?.code.slice(-2) || 'OD'}-${nextNum} (Anonymized)`,
      sessionsBilled: payload.sessionsBilled,
      ratePerSessionInr: payload.ratePerSessionInr,
      grossAmountInr: gross,
      partnerShareInr: partnerShare,
      networkNetInr: net,
      dueDate: '2026-12-15',
      status: 'Pending Review',
    };
    setBilling((prev) => [newRecord, ...prev]);
  };

  const handleRestockItem = (itemId: string, addQty: number) => {
    setInventory((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        const nextQty = item.quantityOnHand + addQty;
        return {
          ...item,
          quantityOnHand: nextQty,
          lastRestocked: '2026-11-27',
          status: computeStockStatus(nextQty, item.reorderThreshold),
        };
      })
    );
  };

  const handleAddInventoryItem = (payload: {
    sku: string;
    name: string;
    category: InventoryItem['category'];
    hospitalId: string;
    quantityOnHand: number;
    reorderThreshold: number;
    unitMeasure: string;
  }) => {
    const unit = units.find((u) => u.hospitalId === payload.hospitalId);
    const newItem: InventoryItem = {
      id: `inv-${Date.now()}`,
      sku: payload.sku,
      name: payload.name,
      category: payload.category,
      locationType: payload.hospitalId === 'CENTRAL' ? 'Central Store' : 'Hospital Unit',
      hospitalId: payload.hospitalId,
      unitId: payload.hospitalId === 'CENTRAL' ? 'CENTRAL' : unit?.id || 'CENTRAL',
      quantityOnHand: payload.quantityOnHand,
      reorderThreshold: payload.reorderThreshold,
      unitMeasure: payload.unitMeasure,
      lastRestocked: '2026-11-27',
      status: computeStockStatus(payload.quantityOnHand, payload.reorderThreshold),
    };
    setInventory((prev) => [newItem, ...prev]);
  };

  const handleRegisterPatient = async (
    payload: PatientRegistrationInput,
    existingId?: string
  ): Promise<PatientRegistration> => {
    if (!authUser || (!isAdmin && !isUnitApproved)) {
      throw new Error('Only approved operators or Admin can register patients.');
    }

    const targetUnitId = (isAdmin ? payload.unitId : effectiveUnitId).trim();
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(targetUnitId)) {
      throw new Error('Select a valid dialysis unit.');
    }

    const targetUnit = units.find((u) => u.id === targetUnitId);
    const rawHospitalId = targetUnit?.hospitalId || 'CENTRAL';
    const targetHospitalId = /^[a-zA-Z0-9_-]{1,64}$/.test(rawHospitalId)
      ? rawHospitalId
      : 'CENTRAL';

    const nowIso = new Date().toISOString();
    const cleanFullName = payload.fullName.trim().slice(0, 120);
    const cleanAge = Math.max(0, Math.min(120, Math.round(Number(payload.age) || 0)));
    const cleanPhone = payload.phoneNumber.trim().slice(0, 24);
    const cleanEmergency = payload.emergencyContact?.trim().slice(0, 120) || undefined;
    const cleanBedCode = payload.assignedBedCode?.trim().slice(0, 32) || undefined;
    const cleanNephrologist = payload.nephrologistName?.trim().slice(0, 120) || undefined;
    const cleanNotes = payload.notes?.trim().slice(0, 500) || undefined;
    const cleanRegDate = (payload.registrationDate || nowIso.slice(0, 10)).trim().slice(0, 32);

    if (!cleanFullName || !cleanPhone) {
      throw new Error('Patient name and mobile number are required.');
    }

    const allStoredPatients = loadLocalPatients();

    if (existingId) {
      const existing = allStoredPatients.find((p) => p.id === existingId);
      if (!existing) {
        throw new Error('Patient record not found.');
      }
      if (!isAdmin && existing.unitId !== effectiveUnitId) {
        throw new Error('You can only update patients within your assigned unit.');
      }

      const updatedPatient: PatientRegistration = {
        ...existing,
        fullName: cleanFullName,
        age: cleanAge,
        gender: payload.gender,
        bloodGroup: payload.bloodGroup,
        phoneNumber: cleanPhone,
        emergencyContact: cleanEmergency,
        accessType: payload.accessType,
        frequency: payload.frequency,
        preferredShift: payload.preferredShift,
        assignedBedCode: cleanBedCode,
        nephrologistName: cleanNephrologist,
        status: payload.status,
        notes: cleanNotes,
        registrationDate: isAdmin ? cleanRegDate : existing.registrationDate,
        updatedAt: nowIso,
      };

      const nextAll = allStoredPatients.map((p) => (p.id === existingId ? updatedPatient : p));
      saveLocalPatients(nextAll);
      setPatientRegistrations(
        isAdmin ? nextAll : nextAll.filter((p) => p.unitId === effectiveUnitId)
      );
      return updatedPatient;
    }

    const newId = `pat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const unitToken = (targetUnit?.unitCode || targetUnitId)
      .replace(/^ODN-UNIT-/i, '')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase()
      .slice(0, 8);
    const unitCount = allStoredPatients.filter((p) => p.unitId === targetUnitId).length;
    const registrationCode = `PAT-${unitToken || 'ODN'}-${String(unitCount + 101)}`.slice(0, 40);
    const registeredBy = (
      accessState.displayName ||
      authUser.email ||
      authUser.phoneNumber ||
      authUser.uid
    )
      .trim()
      .slice(0, 160);

    const createdPatient: PatientRegistration = {
      id: newId,
      registrationCode,
      unitId: targetUnitId,
      hospitalId: targetHospitalId,
      fullName: cleanFullName,
      age: cleanAge,
      gender: payload.gender,
      bloodGroup: payload.bloodGroup,
      phoneNumber: cleanPhone,
      emergencyContact: cleanEmergency,
      accessType: payload.accessType,
      frequency: payload.frequency,
      preferredShift: payload.preferredShift,
      assignedBedCode: cleanBedCode,
      nephrologistName: cleanNephrologist,
      status: payload.status,
      registrationDate: cleanRegDate,
      notes: cleanNotes,
      registeredBy,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const nextAll = [createdPatient, ...allStoredPatients];
    saveLocalPatients(nextAll);
    setPatientRegistrations(
      isAdmin ? nextAll : nextAll.filter((p) => p.unitId === effectiveUnitId)
    );
    return createdPatient;
  };

  const handleUpdatePatientStatus = async (
    patientId: string,
    nextStatus: PatientRegistrationStatus
  ) => {
    if (!authUser || (!isAdmin && !isUnitApproved)) return;
    const allStoredPatients = loadLocalPatients();
    const target = allStoredPatients.find((p) => p.id === patientId);
    if (!target) return;
    if (!isAdmin && target.unitId !== effectiveUnitId) return;

    const nextAll = allStoredPatients.map((p) =>
      p.id === patientId ? { ...p, status: nextStatus, updatedAt: new Date().toISOString() } : p
    );
    saveLocalPatients(nextAll);
    setPatientRegistrations(
      isAdmin ? nextAll : nextAll.filter((p) => p.unitId === effectiveUnitId)
    );
  };

  const handleRemovePatientRegistration = async (patientId: string) => {
    if (!authUser) return;
    const allStoredPatients = loadLocalPatients();
    const target = allStoredPatients.find((p) => p.id === patientId);
    if (!target) return;
    if (!isAdmin && (activeRole !== 'Unit Manager' || !isUnitApproved || target.unitId !== effectiveUnitId)) {
      throw new Error('Only Admin or the assigned Unit Manager can remove a patient record.');
    }

    const nextAll = allStoredPatients.filter((p) => p.id !== patientId);
    saveLocalPatients(nextAll);
    setPatientRegistrations(
      isAdmin ? nextAll : nextAll.filter((p) => p.unitId === effectiveUnitId)
    );
  };

  // Block protected views while local session initializes or resolves role
  if (authLoading || roleLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF7F2] px-4">
        <div className="flex items-center gap-3 rounded-2xl border border-orange-200 bg-white px-5 py-4 text-sm font-medium text-stone-700 shadow-sm">
          <Loader2 className="h-4 w-4 animate-spin text-orange-600" aria-hidden="true" />
          <span>Loading local operator session...</span>
        </div>
      </div>
    );
  }

  // Strictly protect dashboard & operational pages from unauthenticated users
  if (!authUser) {
    return (
      <AdminLoginPage
        units={units}
        staff={staff}
        selectedPortal={selectedPortal}
        onSelectPortal={handleSelectPortal}
        onAuthenticated={(user) => void handleLocalAuthenticated(user)}
        terminatedNotice={terminatedNotice}
        onDismissTerminatedNotice={() => setTerminatedNotice('')}
      />
    );
  }

  const verifiedRole = activeRole;
  const portalMismatch =
    Boolean(verifiedRole && verifiedRole !== 'Admin' && isUnitApproved) &&
    selectedPortal !== 'Admin' &&
    selectedPortal !== verifiedRole;
  const approvedUnitRecord = units.find((u) => u.id === effectiveUnitId);
  const requestedUnitRecord = units.find((u) => u.id === accessState.requestedUnitId);

  return (
    <AppShell
      activePage={activePage}
      onNavigate={(page) => handleNavigate(page)}
      activeRole={verifiedRole}
      units={units}
      assignedUnitId={effectiveUnitId}
      isUnitApproved={isUnitApproved}
      userName={accessState.displayName || authUser.email || authUser.phoneNumber || 'Operator'}
      userEmail={authUser.email || authUser.phoneNumber}
      stockAlertsCount={stockAlertsCount}
      pendingApprovalsCount={pendingApprovalsCount}
      onOpenApprovals={handleOpenApprovals}
      onSignOut={handleSignOut}
    >
      {signOutError && (
        <div
          role="alert"
          className="mb-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
        >
          <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
          <span>{signOutError}</span>
        </div>
      )}

      {!verifiedRole || (!isAdmin && !isUnitApproved) ? (
        <div className="mx-auto max-w-xl overflow-hidden rounded-2xl border border-amber-200 bg-white p-8 text-center shadow-sm">
          <p className="font-mono text-xs font-semibold tracking-wide text-amber-700">
            {accessState.hasPendingProfile
              ? 'ADMIN LOGIN APPROVAL PENDING OR REVOKED'
              : 'ADMIN APPROVAL REQUIRED FOR PORTAL ACCESS'}
          </p>
          <h2 className="font-display mt-2 text-xl font-bold text-stone-900">
            {accessState.hasPendingProfile
              ? 'Account Pending Admin Approval'
              : 'Waiting for Admin Verification'}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-stone-600">
            Signed in as{' '}
            <span className="font-semibold text-stone-900">
              {authUser.email || authUser.phoneNumber || accessState.displayName}
            </span>
            . Only Unit Managers and Accountants explicitly approved by an Admin (in{' '}
            <span className="font-semibold text-stone-800">Staff Directory → Unit Approvals</span>)
            can log into their assigned dialysis unit.
          </p>

          <div className="mt-5 space-y-2.5 rounded-xl border border-stone-200 bg-stone-50/80 px-4 py-3.5 text-left text-xs text-stone-700">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-stone-600">Mode</span>
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Local Standalone Mode</span>
              </span>
            </div>
            {(accessState.role || accessState.requestedRole) && (
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-stone-600">Portal Role</span>
                <span className="font-semibold text-fuchsia-700">
                  {accessState.role || `${accessState.requestedRole} (Requested)`}
                </span>
              </div>
            )}
            {(requestedUnitRecord || accessState.requestedUnitId) && (
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-600">Requested Unit</span>
                <span className="font-mono font-semibold text-teal-700">
                  {requestedUnitRecord
                    ? `${requestedUnitRecord.unitCode} · ${requestedUnitRecord.unitName}`
                    : accessState.requestedUnitId}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between gap-3 pt-1">
              <div className="min-w-0">
                <p className="font-semibold text-slate-600">Operator ID</p>
                <p className="mt-0.5 break-all font-mono text-slate-900">{authUser.uid}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(authUser.uid);
                    setUidCopied(true);
                    setTimeout(() => setUidCopied(false), 2000);
                  } catch {
                    // Ignore clipboard permission errors
                  }
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
              >
                {uidCopied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy UID</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {!accessState.hasPendingProfile && (
            <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50/70 p-4 text-left">
              {accessState.hasSignupRequest ? (
                <div className="flex items-start gap-2.5 text-xs text-teal-950">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">Approval request is live in Admin&apos;s dashboard</p>
                    <p className="mt-0.5 text-teal-800">
                      This screen will unlock automatically the instant Admin clicks{' '}
                      <span className="font-semibold">Approve Now</span> (no UID copy-paste needed).
                    </p>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitQuickApprovalRequest} className="space-y-3">
                  <div>
                    <p className="text-xs font-bold text-stone-900">
                      Send 1-Click Approval Request to Admin
                    </p>
                    <p className="mt-0.5 text-[11px] text-stone-600">
                      Signed in directly without registering? Send your role &amp; unit so Admin can
                      approve you in one click.
                    </p>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <input
                      type="text"
                      value={quickReqName}
                      onChange={(e) => setQuickReqName(e.target.value)}
                      placeholder="Your Full Name"
                      required
                      className="min-h-[38px] rounded-lg border border-stone-300 bg-white px-2.5 text-xs text-stone-900 focus:border-teal-600 focus:outline-none"
                    />
                    <select
                      value={quickReqRole}
                      onChange={(e) =>
                        setQuickReqRole(e.target.value as 'Unit Manager' | 'Accountant')
                      }
                      aria-label="Requested Portal Role"
                      className="min-h-[38px] rounded-lg border border-stone-300 bg-white px-2.5 text-xs font-medium text-stone-900 focus:border-teal-600 focus:outline-none"
                    >
                      <option value="Unit Manager">Unit Manager</option>
                      <option value="Accountant">Accountant</option>
                    </select>
                    <select
                      value={quickReqUnitId || units[0]?.id || ''}
                      onChange={(e) => setQuickReqUnitId(e.target.value)}
                      aria-label="Requested Dialysis Unit"
                      className="min-h-[38px] rounded-lg border border-stone-300 bg-white px-2.5 text-xs font-medium text-stone-900 focus:border-teal-600 focus:outline-none"
                    >
                      {units.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.unitCode} · {u.unitName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={quickReqBusy}
                      className="inline-flex min-h-[36px] items-center justify-center rounded-lg bg-gradient-to-r from-orange-500 to-rose-500 px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
                    >
                      {quickReqBusy ? 'Sending Request...' : 'Send Approval Request'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {quickReqFeedback && (
            <p
              className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                quickReqFeedback.type === 'error'
                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
              }`}
            >
              {quickReqFeedback.message}
            </p>
          )}

          {verificationBanner && (
            <p className="mt-4 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-xs font-medium text-teal-900">
              {verificationBanner}
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={handleRefreshAccessStatus}
              disabled={refreshingAccess}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-gradient-to-r from-teal-600 to-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshingAccess ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh Approval Status</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              Sign Out
            </button>
          </div>
        </div>
      ) : portalMismatch && verifiedRole ? (
        <div className="mx-auto max-w-xl rounded-2xl border border-teal-200 bg-white p-8 text-center shadow-sm">
          <p className="font-mono text-xs font-semibold tracking-wide text-teal-700">
            SERVER-VERIFIED ROLE NOTICE
          </p>
          <h2 className="font-display mt-2 text-xl font-bold text-stone-900">
            Approved as {verifiedRole}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-stone-600">
            You selected the <span className="font-semibold text-stone-900">{selectedPortal}</span>{' '}
            login tab, but Admin approved your account strictly as{' '}
            <span className="font-semibold text-teal-700">{verifiedRole}</span>
            {approvedUnitRecord ? ` for ${approvedUnitRecord.unitCode} (${approvedUnitRecord.unitName})` : ''}
            .
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => handleSelectPortal(verifiedRole)}
              className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-gradient-to-r from-orange-500 via-rose-500 to-teal-600 px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
            >
              Open {verifiedRole} Workspace
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Sign Out
            </button>
          </div>
        </div>
      ) : (
        <>
          {activePage === 'dashboard' && (
            <CentralDashboardPage
              activeRole={verifiedRole}
              assignedUnitId={effectiveUnitId}
              hospitals={hospitals}
              units={units}
              machines={machines}
              staff={staff}
              billing={billing}
              inventory={inventory}
              sessionTrend={WEEKLY_SESSION_TREND}
              signupRequests={signupRequests}
              onApprovePortalUser={handleApprovePortalUser}
              onRejectSignupRequest={handleRejectSignupRequest}
              onOpenApprovals={handleOpenApprovals}
              onOpenCreateStaffLogin={handleOpenCreateStaffLogin}
              onNavigate={handleNavigate}
            />
          )}

          {activePage === 'hospitals' && isAdmin && (
            <PartnerHospitalsPage
              hospitals={hospitals}
              units={units}
              initialFilterHospitalId={drillHospitalId}
              onAddHospitalWithUnit={handleAddHospitalWithUnit}
              onRemoveHospital={handleRemoveHospital}
              onToggleHospitalStatus={handleToggleHospitalStatus}
              onInspectUnit={(hospitalId) => handleNavigate('units', hospitalId)}
            />
          )}

          {activePage === 'units' && (
            <DialysisUnitsPage
              activeRole={verifiedRole}
              assignedUnitId={effectiveUnitId}
              hospitals={hospitals}
              units={units}
              machines={machines}
              staff={staff}
              patientRegistrations={patientRegistrations}
              dialysisSessions={dialysisSessions}
              initialFilterHospitalId={drillHospitalId}
              onClearInitialFilter={() => setDrillHospitalId(undefined)}
              onUpdateBedStatus={handleUpdateBedStatus}
              onStartDialysisSession={handleStartDialysisSession}
              onCompleteDialysisSession={handleCompleteDialysisSession}
              onAddBedsToUnit={handleAddBedsToUnit}
              onSetUnitBedCapacity={handleSetUnitBedCapacity}
              onRemoveBedFromUnit={handleRemoveBedFromUnit}
              onRegisterPatient={handleRegisterPatient}
              onOpenUnitPatients={(unitId) => handleNavigate('patients', undefined, unitId)}
            />
          )}

          {activePage === 'patients' && (
            <PatientRegistrationPage
              activeRole={verifiedRole}
              assignedUnitId={effectiveUnitId}
              initialFilterUnitId={drillUnitId}
              onClearInitialFilter={() => setDrillUnitId(undefined)}
              hospitals={hospitals}
              units={units}
              machines={machines}
              patientRegistrations={patientRegistrations}
              dialysisSessions={dialysisSessions}
              patientSyncError={patientSyncError}
              onRegisterPatient={handleRegisterPatient}
              onUpdatePatientStatus={handleUpdatePatientStatus}
              onRemovePatientRegistration={handleRemovePatientRegistration}
              onStartDialysisSession={handleStartDialysisSession}
              onCompleteDialysisSession={handleCompleteDialysisSession}
            />
          )}

          {activePage === 'machines' && (
            <MachineManagementPage
              activeRole={verifiedRole}
              assignedUnitId={effectiveUnitId}
              hospitals={hospitals}
              units={units}
              machines={machines}
              onLogMaintenance={handleLogMaintenance}
              onAddMachine={handleAddMachine}
              onToggleMachineStatus={handleToggleMachineStatus}
            />
          )}

          {activePage === 'staff' && (
            <StaffManagementPage
              activeRole={verifiedRole}
              assignedUnitId={effectiveUnitId}
              initialFilterUnitId={drillUnitId}
              initialViewMode={staffInitialViewMode}
              openCreateLoginSignal={openCreateLoginSignal}
              onClearInitialFilter={() => setDrillUnitId(undefined)}
              hospitals={hospitals}
              units={units}
              staff={staff}
              weeklyRoster={weeklyRoster}
              signupRequests={signupRequests}
              portalUserProfiles={portalUserProfiles}
              preApprovedOperators={preApprovedOperators}
              portalSyncError={portalSyncError}
              onApprovePortalUser={handleApprovePortalUser}
              onCreateStaffCredentials={handleCreateStaffCredentials}
              onCreatePreApproval={handleCreatePreApproval}
              onTogglePreApprovalStatus={handleTogglePreApprovalStatus}
              onDeletePreApproval={handleDeletePreApproval}
              onRejectSignupRequest={handleRejectSignupRequest}
              onRemovePortalUser={handleRemovePortalUser}
              onTerminatePortalUser={handleTerminatePortalUser}
              onTerminateStaffMember={handleTerminateStaffMember}
              onAddStaff={handleAddStaff}
              onRemoveStaff={handleRemoveStaff}
              onUpdateStaffRole={handleUpdateStaffRole}
              onApproveStaffUnit={handleApproveStaffUnit}
              onUpdateRosterCell={handleUpdateRosterCell}
              onAutoFillWeekRoster={handleAutoFillWeekRoster}
              onCycleStaffStatus={handleCycleStaffStatus}
            />
          )}

          {activePage === 'billing' && (
            <BillingDashboardPage
              activeRole={verifiedRole}
              assignedUnitId={effectiveUnitId}
              hospitals={hospitals}
              units={units}
              billing={billing}
              onMarkSettled={handleMarkSettled}
              onAddBatchInvoice={handleAddBatchInvoice}
            />
          )}

          {activePage === 'inventory' && (
            <InventoryDashboardPage
              activeRole={verifiedRole}
              assignedUnitId={effectiveUnitId}
              hospitals={hospitals}
              units={units}
              inventory={inventory}
              onRestockItem={handleRestockItem}
              onAddInventoryItem={handleAddInventoryItem}
            />
          )}

          {activePage === 'reports' && (
            <ReportsPage
              activeRole={verifiedRole}
              assignedUnitId={effectiveUnitId}
              hospitals={hospitals}
              units={units}
              machines={machines}
              billing={billing}
              inventory={inventory}
            />
          )}

          {activePage === 'roles' && (
            <RoleManagementPage
              activeRole={verifiedRole}
              hospitals={hospitals}
              units={units}
              onNavigate={(page) => handleNavigate(page)}
            />
          )}
        </>
      )}
    </AppShell>
  );
}
