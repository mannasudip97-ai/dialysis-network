import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, sendEmailVerification, signOut, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { Check, CheckCircle2, Copy, Loader2, MailCheck, RefreshCw, ShieldAlert } from 'lucide-react';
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
  auth,
  computeContactInviteId,
  CredentialDispatchResponse,
  db,
  dispatchStaffCredentialsViaServer,
  generateSecureStaffCredentials,
  mapFirebaseAuthError,
  normalizeContactInput,
  OperationType,
  provisionStaffAuthAccount,
  resolveStaffLoginIdentifier,
} from './firebase';
import {
  BedOperationalStatus,
  BillingRecord,
  DialysisMachine,
  DialysisUnit,
  InventoryItem,
  LoginPortalType,
  MachineStatus,
  PageId,
  PartnerHospital,
  PortalUserProfile,
  PreApprovedOperator,
  RosterDayKey,
  RosterShiftValue,
  SignupRequestRecord,
  StaffMember,
  StaffRoleType,
  StockHealthStatus,
  UserRole,
  WeeklyStaffRosterEntry,
} from './types';
import { AppShell } from './components/AppShell';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { CentralDashboardPage } from './pages/CentralDashboardPage';
import { PartnerHospitalsPage } from './pages/PartnerHospitalsPage';
import { DialysisUnitsPage } from './pages/DialysisUnitsPage';
import { MachineManagementPage } from './pages/MachineManagementPage';
import { StaffManagementPage } from './pages/StaffManagementPage';
import { BillingDashboardPage } from './pages/BillingDashboardPage';
import { InventoryDashboardPage } from './pages/InventoryDashboardPage';
import { ReportsPage } from './pages/ReportsPage';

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
  const [authUser, setAuthUser] = useState<User | null>(null);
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

  const [drillHospitalId, setDrillHospitalId] = useState<string | undefined>(undefined);
  const [drillUnitId, setDrillUnitId] = useState<string | undefined>(undefined);
  const [staffInitialViewMode, setStaffInitialViewMode] = useState<
    'by_unit' | 'weekly_roster' | 'approvals' | 'table' | undefined
  >(undefined);
  const [openCreateLoginSignal, setOpenCreateLoginSignal] = useState<number>(0);

  const resolveUserAccess = useCallback(async (user: User, forceTokenRefresh = false) => {
    setRoleLoading(true);
    try {
      // 1. Check trusted custom claims issued by Firebase Admin SDK
      const tokenResult = await user.getIdTokenResult(forceTokenRefresh);
      const claims = tokenResult.claims;

      const resolvedIdentity =
        user.displayName || user.email || user.phoneNumber || 'Operator';

      if (claims.admin === true || claims.role === 'Admin') {
        setAccessState({
          role: 'Admin',
          unitId: '',
          unitApproved: true,
          displayName: resolvedIdentity,
        });
        setActivePage('dashboard');
        return;
      }

      if (isValidUserRole(claims.role)) {
        const claimUnitId = typeof claims.unitId === 'string' ? claims.unitId : '';
        setAccessState({
          role: claims.role,
          unitId: claimUnitId,
          unitApproved: Boolean(claimUnitId),
          displayName: resolvedIdentity,
        });
        setActivePage('dashboard');
        return;
      }

      // 2. Check server-managed /admins/{uid} allowlist document in Firestore
      try {
        const adminSnap = await getDoc(doc(db, 'admins', user.uid));
        if (adminSnap.exists()) {
          setAccessState({
            role: 'Admin',
            unitId: '',
            unitApproved: true,
            displayName: user.displayName || user.email || 'Network Admin',
          });
          setActivePage('dashboard');
          return;
        }
      } catch (err) {
        console.warn(
          'Firestore check for /admins failed:',
          JSON.stringify({
            operationType: OperationType.GET,
            path: `admins/${user.uid}`,
            error: err instanceof Error ? err.message : String(err),
          })
        );
      }

      // 3. Check server-enforced Admin gate in Firestore rules (e.g., verified owner bootstrap)
      try {
        await getDoc(doc(db, 'systemCheck', 'adminGate'));
        setAccessState({
          role: 'Admin',
          unitId: '',
          unitApproved: true,
          displayName: user.displayName || user.email || 'Network Admin',
        });
        setActivePage('dashboard');
        return;
      } catch {
        // Expected permission-denied when user is not an Admin according to firestore.rules
      }

      // 4. Check server-managed /userProfiles/{uid} document in Firestore
      try {
        const profileSnap = await getDoc(doc(db, 'userProfiles', user.uid));
        if (profileSnap.exists()) {
          const data = profileSnap.data();
          if (data.unitApprovalStatus === 'Terminated') {
            setTerminatedNotice(
              'This staff account has been terminated by the Admin and can no longer log in with this ID and password.'
            );
            await signOut(auth);
            setAccessState({
              role: null,
              unitId: '',
              unitApproved: false,
              displayName: '',
            });
            return;
          }

          const profileRole = isValidUserRole(data.role) ? data.role : null;
          const profileUnitId = typeof data.unitId === 'string' ? data.unitId : '';
          const profileApproved =
            profileRole === 'Admin' ||
            (data.unitApprovalStatus === 'Approved' && Boolean(profileUnitId));

          setAccessState({
            role: profileRole,
            unitId: profileUnitId,
            unitApproved: profileApproved,
            hasPendingProfile: !profileApproved,
            displayName:
              (typeof data.displayName === 'string' && data.displayName) ||
              user.displayName ||
              user.email ||
              user.phoneNumber ||
              'Operator',
          });
          setActivePage('dashboard');
          return;
        }
      } catch (err) {
        console.warn(
          'Firestore check for /userProfiles failed:',
          JSON.stringify({
            operationType: OperationType.GET,
            path: `userProfiles/${user.uid}`,
            error: err instanceof Error ? err.message : String(err),
          })
        );
      }

      // 4b. Instant Pre-Approval self-claim by verified Email or SMS OTP Mobile
      try {
        let contactType: 'email' | 'phone' | null = null;
        let contactValue = '';

        if (user.email && user.emailVerified) {
          if (claims.email_verified !== true) {
            await user.getIdToken(true);
          }
          contactType = 'email';
          contactValue = user.email.trim().toLowerCase().slice(0, 160);
        } else if (user.phoneNumber) {
          contactType = 'phone';
          contactValue = user.phoneNumber.trim().slice(0, 24);
        }

        if (contactType && contactValue) {
          const inviteId = await computeContactInviteId(contactType, contactValue);
          const inviteSnap = await getDoc(doc(db, 'preApprovedOperators', inviteId));
          if (inviteSnap.exists()) {
            const inviteData = inviteSnap.data();
            const inviteRole =
              inviteData.role === 'Unit Manager' || inviteData.role === 'Accountant'
                ? inviteData.role
                : null;
            const inviteUnitId =
              typeof inviteData.unitId === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(inviteData.unitId)
                ? inviteData.unitId
                : '';

            if (inviteData.status === 'Active' && inviteRole && inviteUnitId) {
              const claimedName = (
                (typeof inviteData.displayName === 'string' && inviteData.displayName.trim()) ||
                user.displayName ||
                contactValue
              ).slice(0, 120);

              const claimedProfile: Record<string, string> = {
                uid: user.uid,
                displayName: claimedName,
                role: inviteRole,
                unitId: inviteUnitId,
                unitApprovalStatus: 'Approved',
                approvedBy:
                  typeof inviteData.createdBy === 'string' && inviteData.createdBy
                    ? inviteData.createdBy.slice(0, 160)
                    : 'Pre-Approved by Admin',
                inviteId,
                updatedAt: new Date().toISOString(),
              };
              if (contactType === 'email') claimedProfile.email = contactValue;
              if (contactType === 'phone') claimedProfile.phoneNumber = contactValue;

              await setDoc(doc(db, 'userProfiles', user.uid), claimedProfile);
              setAccessState({
                role: inviteRole,
                unitId: inviteUnitId,
                unitApproved: true,
                hasPendingProfile: false,
                displayName: claimedName,
              });
              setActivePage('dashboard');
              return;
            }
          }
        }
      } catch (err) {
        console.warn(
          'Pre-approval claim check skipped:',
          err instanceof Error ? err.message : String(err)
        );
      }

      // 5. Check own /signupRequests/{uid} so the Pending screen shows requested role & unit
      let hasSignupRequest = false;
      let requestedRole: LoginPortalType | undefined;
      let requestedUnitId: string | undefined;
      try {
        const reqSnap = await getDoc(doc(db, 'signupRequests', user.uid));
        if (reqSnap.exists()) {
          hasSignupRequest = true;
          const reqData = reqSnap.data();
          if (isValidUserRole(reqData.requestedRole)) {
            requestedRole = reqData.requestedRole;
          }
          if (typeof reqData.requestedUnitId === 'string') {
            requestedUnitId = reqData.requestedUnitId;
          }
        }
      } catch {
        // Ignore if no signupRequest exists or rules deny
      }

      // 6. Fail closed: never assign Admin or unit access from client-side code
      setAccessState({
        role: null,
        unitId: '',
        unitApproved: false,
        hasPendingProfile: false,
        hasSignupRequest,
        requestedRole,
        requestedUnitId,
        displayName: user.displayName || user.email || user.phoneNumber || 'Authenticated Operator',
      });
      setActivePage('dashboard');
    } finally {
      setRoleLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setSignOutError('');
      setVerificationBanner('');

      if (!user) {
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

      setTerminatedNotice('');
      await resolveUserAccess(user, false);
      setAuthLoading(false);
    });

    return () => unsubscribe();
  }, [resolveUserAccess]);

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

  // Real-time sync: auto-unlock on approval AND immediately reflect Admin role/unit/revoke updates
  useEffect(() => {
    if (!authUser || authLoading || roleLoading || isAdmin) return;
    const unsub = onSnapshot(
      doc(db, 'userProfiles', authUser.uid),
      (snap) => {
        if (!snap.exists()) {
          if (accessState.role || accessState.unitApproved) {
            void resolveUserAccess(authUser, false);
          }
          return;
        }
        const data = snap.data();
        const nextTerminated = data.unitApprovalStatus === 'Terminated';
        const nextRole = isValidUserRole(data.role) ? data.role : null;
        const nextUnitId = typeof data.unitId === 'string' ? data.unitId : '';
        const nextApproved =
          nextRole === 'Admin' || (data.unitApprovalStatus === 'Approved' && Boolean(nextUnitId));

        if (
          nextTerminated ||
          nextRole !== accessState.role ||
          nextUnitId !== accessState.unitId ||
          nextApproved !== accessState.unitApproved
        ) {
          void resolveUserAccess(authUser, false);
        }
      },
      () => {
        // Ignore snapshot errors on pending gate
      }
    );
    return () => unsub();
  }, [
    authUser,
    authLoading,
    roleLoading,
    isAdmin,
    accessState.role,
    accessState.unitId,
    accessState.unitApproved,
    resolveUserAccess,
  ]);

  // Pre-fill inline approval request form when a signed-in user lands on the Pending gate without a request
  useEffect(() => {
    if (!authUser || !needsApprovalGate) return;
    setQuickReqFeedback(null);
    setQuickReqName(
      authUser.displayName ||
        (accessState.displayName && accessState.displayName !== 'Authenticated Operator'
          ? accessState.displayName
          : '')
    );
    setQuickReqRole(selectedPortal === 'Accountant' ? 'Accountant' : 'Unit Manager');
    setQuickReqUnitId((prev) => prev || units[0]?.id || '');
  }, [authUser, needsApprovalGate, selectedPortal, units, accessState.displayName]);

  // Admin-only live Firestore listeners for Unit Manager & Accountant registration requests & approvals
  useEffect(() => {
    if (!authUser || !isAdmin) {
      setSignupRequests([]);
      setPortalUserProfiles([]);
      setPreApprovedOperators([]);
      setPortalSyncError('');
      return;
    }

    setPortalSyncError('');
    const unsubRequests = onSnapshot(
      collection(db, 'signupRequests'),
      (snapshot) => {
        const list: SignupRequestRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            uid: typeof data.uid === 'string' ? data.uid : d.id,
            email: typeof data.email === 'string' ? data.email : undefined,
            phoneNumber: typeof data.phoneNumber === 'string' ? data.phoneNumber : undefined,
            displayName: typeof data.displayName === 'string' ? data.displayName : 'Operator',
            requestedRole: isValidUserRole(data.requestedRole) ? data.requestedRole : undefined,
            requestedUnitId:
              typeof data.requestedUnitId === 'string' ? data.requestedUnitId : undefined,
            status: data.status === 'Reviewed' ? 'Reviewed' : 'Pending',
            requestedAt: typeof data.requestedAt === 'string' ? data.requestedAt : '',
          };
        });
        list.sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
        setSignupRequests(list);
      },
      (error) => {
        console.error(
          'Firestore Error:',
          JSON.stringify({
            error: error instanceof Error ? error.message : String(error),
            operationType: OperationType.LIST,
            path: 'signupRequests',
          })
        );
        setPortalSyncError(
          'Unable to load registration requests from Firestore. Verify that your updated firestore.rules are published in Firebase Console.'
        );
      }
    );

    const unsubProfiles = onSnapshot(
      collection(db, 'userProfiles'),
      (snapshot) => {
        const list: PortalUserProfile[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            uid: typeof data.uid === 'string' ? data.uid : d.id,
            email: typeof data.email === 'string' ? data.email : undefined,
            phoneNumber: typeof data.phoneNumber === 'string' ? data.phoneNumber : undefined,
            loginId: typeof data.loginId === 'string' ? data.loginId : undefined,
            displayName: typeof data.displayName === 'string' ? data.displayName : 'Operator',
            role: isValidUserRole(data.role) ? data.role : 'Unit Manager',
            unitId: typeof data.unitId === 'string' ? data.unitId : '',
            unitApprovalStatus:
              data.unitApprovalStatus === 'Terminated'
                ? 'Terminated'
                : data.unitApprovalStatus === 'Approved'
                ? 'Approved'
                : 'Pending',
            approvedBy: typeof data.approvedBy === 'string' ? data.approvedBy : undefined,
            terminatedBy: typeof data.terminatedBy === 'string' ? data.terminatedBy : undefined,
            terminatedAt: typeof data.terminatedAt === 'string' ? data.terminatedAt : undefined,
            inviteId: typeof data.inviteId === 'string' ? data.inviteId : undefined,
            updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
          };
        });
        list.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
        setPortalUserProfiles(list);
      },
      (error) => {
        console.error(
          'Firestore Error:',
          JSON.stringify({
            error: error instanceof Error ? error.message : String(error),
            operationType: OperationType.LIST,
            path: 'userProfiles',
          })
        );
        setPortalSyncError(
          'Unable to load portal user approvals from Firestore. Verify that your updated firestore.rules are published in Firebase Console.'
        );
      }
    );

    const unsubPreApproved = onSnapshot(
      collection(db, 'preApprovedOperators'),
      (snapshot) => {
        const list: PreApprovedOperator[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: typeof data.id === 'string' ? data.id : d.id,
            contactType: data.contactType === 'phone' ? 'phone' : 'email',
            contactValue: typeof data.contactValue === 'string' ? data.contactValue : '',
            displayName: typeof data.displayName === 'string' ? data.displayName : 'Operator',
            role: data.role === 'Accountant' ? 'Accountant' : 'Unit Manager',
            unitId: typeof data.unitId === 'string' ? data.unitId : '',
            status: data.status === 'Revoked' ? 'Revoked' : 'Active',
            createdBy: typeof data.createdBy === 'string' ? data.createdBy : 'Admin',
            createdAt: typeof data.createdAt === 'string' ? data.createdAt : '',
          };
        });
        list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setPreApprovedOperators(list);
      },
      (error) => {
        console.error(
          'Firestore Error:',
          JSON.stringify({
            error: error instanceof Error ? error.message : String(error),
            operationType: OperationType.LIST,
            path: 'preApprovedOperators',
          })
        );
      }
    );

    return () => {
      unsubRequests();
      unsubProfiles();
      unsubPreApproved();
    };
  }, [authUser, isAdmin]);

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
      throw new Error('Invalid Firebase UID.');
    }
    const cleanUnitId = payload.unitId.trim();
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(cleanUnitId)) {
      throw new Error('Select a valid dialysis unit.');
    }

    const existingProfile = portalUserProfiles.find((p) => p.uid === cleanUid);
    const cleanEmail = payload.email?.trim().slice(0, 160);
    const cleanPhone = payload.phoneNumber?.trim().slice(0, 24);
    const profileDoc: Record<string, string> = {
      uid: cleanUid,
      displayName: (payload.displayName.trim() || cleanEmail || cleanPhone || 'Operator').slice(0, 120),
      role: payload.role,
      unitId: cleanUnitId,
      unitApprovalStatus: payload.unitApprovalStatus,
      approvedBy: (authUser.email || authUser.phoneNumber || authUser.uid).slice(0, 160),
      updatedAt: new Date().toISOString(),
    };
    if (cleanEmail) profileDoc.email = cleanEmail;
    if (cleanPhone) profileDoc.phoneNumber = cleanPhone;
    if (existingProfile?.loginId) profileDoc.loginId = existingProfile.loginId.slice(0, 80);

    try {
      await setDoc(doc(db, 'userProfiles', cleanUid), profileDoc);
      if (payload.fromSignupRequest) {
        try {
          await updateDoc(doc(db, 'signupRequests', cleanUid), { status: 'Reviewed' });
        } catch {
          // Request doc may have already been removed
        }
      }
      if (payload.unitApprovalStatus === 'Pending' && existingProfile?.inviteId) {
        try {
          await updateDoc(doc(db, 'preApprovedOperators', existingProfile.inviteId), {
            status: 'Revoked',
          });
        } catch {
          // Invite doc may have already been removed
        }
      }
      if (payload.unitApprovalStatus === 'Approved') {
        setStaff((prev) =>
          prev.map((m) => {
            const matchesUid = m.portalUid && m.portalUid === cleanUid;
            const matchesLoginId =
              existingProfile?.loginId &&
              m.loginId &&
              m.loginId.toLowerCase() === existingProfile.loginId.toLowerCase();
            const matchesNameAndUnit =
              m.unitId === cleanUnitId &&
              m.fullName.trim().toLowerCase() === profileDoc.displayName.toLowerCase();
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
          prev.map((u) =>
            u.id === cleanUnitId ? { ...u, unitManagerName: profileDoc.displayName } : u
          )
        );
      }
    } catch (error) {
      console.error(
        'Firestore Error:',
        JSON.stringify({
          error: error instanceof Error ? error.message : String(error),
          operationType: OperationType.WRITE,
          path: `userProfiles/${cleanUid}`,
        })
      );
      throw new Error(
        error instanceof Error
          ? error.message
          : 'Failed to save approval in Firestore. Check security rules.'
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

    let createdUid = '';
    try {
      const account = await provisionStaffAuthAccount(
        resolved.authEmail,
        finalPassword,
        cleanName
      );
      createdUid = account.uid;
    } catch (error) {
      throw new Error(mapFirebaseAuthError(error));
    }

    const profileDoc: Record<string, string> = {
      uid: createdUid,
      displayName: cleanName,
      email: resolved.authEmail,
      loginId: resolved.loginId,
      role: payload.role,
      unitId: cleanUnitId,
      unitApprovalStatus: 'Approved',
      approvedBy: (authUser.email || authUser.phoneNumber || authUser.uid).slice(0, 160),
      updatedAt: new Date().toISOString(),
    };
    if (cleanRecipientPhone) {
      profileDoc.phoneNumber = cleanRecipientPhone;
    }

    try {
      await setDoc(doc(db, 'userProfiles', createdUid), profileDoc);
    } catch (error) {
      console.error(
        'Firestore Error:',
        JSON.stringify({
          error: error instanceof Error ? error.message : String(error),
          operationType: OperationType.WRITE,
          path: `userProfiles/${createdUid}`,
        })
      );
      throw new Error(
        error instanceof Error
          ? error.message
          : 'Login ID was created in Firebase Auth, but saving unit role in Firestore failed. Verify firestore.rules are published.'
      );
    }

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

    try {
      await setDoc(doc(db, 'preApprovedOperators', inviteId), inviteDoc);

      // If this user already has a pending signup request, approve their profile immediately for real-time unlock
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
    } catch (error) {
      console.error(
        'Firestore Error:',
        JSON.stringify({
          error: error instanceof Error ? error.message : String(error),
          operationType: OperationType.WRITE,
          path: `preApprovedOperators/${inviteId}`,
        })
      );
      throw new Error(
        error instanceof Error
          ? error.message
          : 'Failed to save pre-approval. Verify updated firestore.rules are published.'
      );
    }
  };

  const handleTogglePreApprovalStatus = async (invite: PreApprovedOperator) => {
    if (!isAdmin) return;
    const nextStatus = invite.status === 'Active' ? 'Revoked' : 'Active';
    try {
      await updateDoc(doc(db, 'preApprovedOperators', invite.id), { status: nextStatus });
    } catch (error) {
      console.error(
        'Firestore Error:',
        JSON.stringify({
          error: error instanceof Error ? error.message : String(error),
          operationType: OperationType.UPDATE,
          path: `preApprovedOperators/${invite.id}`,
        })
      );
      throw new Error(
        error instanceof Error ? error.message : 'Unable to update pre-approval status.'
      );
    }
  };

  const handleDeletePreApproval = async (inviteId: string) => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'preApprovedOperators', inviteId));
    } catch (error) {
      console.error(
        'Firestore Error:',
        JSON.stringify({
          error: error instanceof Error ? error.message : String(error),
          operationType: OperationType.DELETE,
          path: `preApprovedOperators/${inviteId}`,
        })
      );
      throw new Error(
        error instanceof Error ? error.message : 'Unable to remove pre-approval entry.'
      );
    }
  };

  const handleRejectSignupRequest = async (uid: string) => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'signupRequests', uid));
    } catch (error) {
      console.error(
        'Firestore Error:',
        JSON.stringify({
          error: error instanceof Error ? error.message : String(error),
          operationType: OperationType.DELETE,
          path: `signupRequests/${uid}`,
        })
      );
      throw new Error(
        error instanceof Error ? error.message : 'Unable to delete registration request.'
      );
    }
  };

  const handleTerminatePortalUser = async (uid: string) => {
    if (!isAdmin || !authUser) return;
    if (uid === authUser.uid) {
      throw new Error('You cannot terminate your own active Admin account.');
    }
    const existingProfile = portalUserProfiles.find((p) => p.uid === uid);
    const nowIso = new Date().toISOString();
    const adminActor = (authUser.email || authUser.phoneNumber || authUser.uid).slice(0, 160);

    try {
      await updateDoc(doc(db, 'userProfiles', uid), {
        unitApprovalStatus: 'Terminated',
        terminatedBy: adminActor,
        terminatedAt: nowIso,
        updatedAt: nowIso,
      });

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
      for (const inviteId of inviteIdsToRevoke) {
        try {
          await updateDoc(doc(db, 'preApprovedOperators', inviteId), { status: 'Revoked' });
        } catch {
          // Invite doc may not exist
        }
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
    } catch (error) {
      console.error(
        'Firestore Error:',
        JSON.stringify({
          error: error instanceof Error ? error.message : String(error),
          operationType: OperationType.UPDATE,
          path: `userProfiles/${uid}`,
        })
      );
      throw new Error(
        error instanceof Error ? error.message : 'Unable to terminate staff login access.'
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

    if (member.contactEmail) {
      try {
        const emailInviteId = await computeContactInviteId(
          'email',
          member.contactEmail.trim().toLowerCase()
        );
        await updateDoc(doc(db, 'preApprovedOperators', emailInviteId), { status: 'Revoked' });
      } catch {
        // Ignore if no pre-approval exists
      }
    }
    if (member.contactPhone) {
      try {
        const phoneInviteId = await computeContactInviteId('phone', member.contactPhone.trim());
        await updateDoc(doc(db, 'preApprovedOperators', phoneInviteId), { status: 'Revoked' });
      } catch {
        // Ignore if no pre-approval exists
      }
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
    try {
      const existingProfile = portalUserProfiles.find((p) => p.uid === uid);
      await deleteDoc(doc(db, 'userProfiles', uid));
      if (existingProfile?.inviteId) {
        try {
          await updateDoc(doc(db, 'preApprovedOperators', existingProfile.inviteId), {
            status: 'Revoked',
          });
        } catch {
          // Invite doc may have already been deleted
        }
      }
    } catch (error) {
      console.error(
        'Firestore Error:',
        JSON.stringify({
          error: error instanceof Error ? error.message : String(error),
          operationType: OperationType.DELETE,
          path: `userProfiles/${uid}`,
        })
      );
      throw new Error(error instanceof Error ? error.message : 'Unable to remove portal user.');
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
    try {
      setSignOutError('');
      await signOut(auth);
    } catch (error) {
      setSignOutError(
        error instanceof Error ? error.message : 'Unable to sign out cleanly. Please try again.'
      );
    }
  };

  const handleResendVerification = async () => {
    if (!authUser) return;
    try {
      setVerificationBanner('');
      await sendEmailVerification(authUser);
      setVerificationBanner(
        `Verification email sent to ${authUser.email}. Click the link in your inbox, then click Refresh Access Status.`
      );
    } catch (error) {
      setVerificationBanner(
        error instanceof Error
          ? error.message
          : 'Unable to send verification email right now. Please try again shortly.'
      );
    }
  };

  const handleRefreshAccessStatus = async () => {
    if (!authUser) return;
    setRefreshingAccess(true);
    setVerificationBanner('');
    try {
      await authUser.reload();
      const refreshedUser = auth.currentUser || authUser;
      setAuthUser(refreshedUser);
      await resolveUserAccess(refreshedUser, true);
    } catch (error) {
      setVerificationBanner(
        error instanceof Error ? error.message : 'Could not refresh verification status.'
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
      const requestDoc: Record<string, string> = {
        uid: authUser.uid,
        displayName: cleanDisplayName,
        requestedRole: quickReqRole,
        requestedUnitId: cleanUnitId,
        status: 'Pending',
        requestedAt: new Date().toISOString(),
      };
      if (authUser.email) requestDoc.email = authUser.email.trim().toLowerCase().slice(0, 160);
      if (authUser.phoneNumber) requestDoc.phoneNumber = authUser.phoneNumber.trim().slice(0, 24);

      await setDoc(doc(db, 'signupRequests', authUser.uid), requestDoc);
      setAccessState((prev) => ({
        ...prev,
        displayName: cleanDisplayName,
        hasSignupRequest: true,
        requestedRole: quickReqRole,
        requestedUnitId: cleanUnitId,
      }));
      setQuickReqFeedback({
        type: 'success',
        message:
          'Approval request sent to Admin! This page will unlock automatically once Admin approves.',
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
    const bedCount = Math.max(1, Math.floor(payload.initialBedCount || 2));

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

  const handleLogSampleSession = (unitId: string) => {
    setUnits((prev) =>
      prev.map((unit) =>
        unit.id === unitId
          ? {
              ...unit,
              todaySessionsCount: unit.todaySessionsCount + 1,
              dailyCapacitySessions: Math.max(
                unit.dailyCapacitySessions,
                unit.todaySessionsCount + 1
              ),
            }
          : unit
      )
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
        const safeCount = Math.max(1, Math.floor(count || 1));
        const existingNumbers = unit.beds.map((b) => {
          const parsed = parseInt(b.bedCode.replace(/\D/g, ''), 10);
          return Number.isNaN(parsed) ? 0 : parsed;
        });
        let nextNum = Math.max(unit.beds.length, ...existingNumbers) + 1;
        const addedBeds = Array.from({ length: safeCount }, () => {
          const code = `BED-${String(nextNum).padStart(2, '0')}`;
          nextNum += 1;
          return {
            bedCode: code,
            assignedMachineId: '',
            currentSlotRef:
              initialStatus === 'Maintenance'
                ? 'Maintenance Window'
                : initialStatus === 'Sanitization'
                ? 'Sanitization Cycle'
                : 'New Bed Slot Ready',
            shiftSchedule,
            status: initialStatus,
          };
        });
        const newTotal = unit.beds.length + safeCount;
        const anyMaintenance = [...unit.beds, ...addedBeds].some(
          (b) => b.status === 'Maintenance'
        );
        return {
          ...unit,
          totalBeds: newTotal,
          initialBedTier: `${newTotal}-Bed Unit`,
          dailyCapacitySessions: unit.dailyCapacitySessions + safeCount * 3,
          status: anyMaintenance ? 'Partial Capacity' : unit.status,
          beds: [...unit.beds, ...addedBeds],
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

  // Block protected views while Firebase Auth initializes or resolves server role
  if (authLoading || roleLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 text-sm font-medium text-slate-700 shadow-xs">
          <Loader2 className="h-4 w-4 animate-spin text-blue-600" aria-hidden="true" />
          <span>Verifying Firebase session...</span>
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
        <div className="mx-auto max-w-xl rounded-2xl border border-amber-200 bg-white p-8 text-center shadow-xs">
          <p className="font-mono text-xs font-semibold tracking-wide text-amber-700">
            {accessState.hasPendingProfile
              ? 'ADMIN LOGIN APPROVAL PENDING OR REVOKED'
              : 'ADMIN APPROVAL REQUIRED FOR PORTAL ACCESS'}
          </p>
          <h2 className="font-display mt-2 text-xl font-bold text-slate-900">
            {accessState.hasPendingProfile
              ? 'Account Pending Admin Approval'
              : 'Waiting for Admin Verification'}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Signed in as{' '}
            <span className="font-semibold text-slate-900">
              {authUser.email || authUser.phoneNumber || accessState.displayName}
            </span>
            . Only Unit Managers and Accountants explicitly approved by an Admin (in{' '}
            <span className="font-semibold text-slate-800">Staff Directory → Unit Approvals</span>)
            can log into their assigned dialysis unit.
          </p>

          <div className="mt-5 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-left text-xs text-slate-700">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-600">
                {authUser.email ? 'Email Verification' : 'Mobile OTP Verification'}
              </span>
              {authUser.email ? (
                authUser.emailVerified ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Verified</span>
                  </span>
                ) : (
                  <span className="font-semibold text-amber-700">Verification Pending</span>
                )
              ) : (
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Verified via SMS OTP</span>
                </span>
              )}
            </div>
            {(accessState.role || accessState.requestedRole) && (
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-600">Portal Role</span>
                <span className="font-semibold text-indigo-700">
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
                <p className="font-semibold text-slate-600">Firebase User UID</p>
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
            <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/60 p-4 text-left">
              {accessState.hasSignupRequest ? (
                <div className="flex items-start gap-2.5 text-xs text-blue-950">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">Approval request is live in Admin&apos;s dashboard</p>
                    <p className="mt-0.5 text-blue-800">
                      This screen will unlock automatically the instant Admin clicks{' '}
                      <span className="font-semibold">Approve Now</span> (no UID copy-paste needed).
                    </p>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitQuickApprovalRequest} className="space-y-3">
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      Send 1-Click Approval Request to Admin
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-600">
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
                      className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                    <select
                      value={quickReqRole}
                      onChange={(e) =>
                        setQuickReqRole(e.target.value as 'Unit Manager' | 'Accountant')
                      }
                      aria-label="Requested Portal Role"
                      className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                    >
                      <option value="Unit Manager">Unit Manager</option>
                      <option value="Accountant">Accountant</option>
                    </select>
                    <select
                      value={quickReqUnitId || units[0]?.id || ''}
                      onChange={(e) => setQuickReqUnitId(e.target.value)}
                      aria-label="Requested Dialysis Unit"
                      className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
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
                      className="inline-flex min-h-[36px] items-center justify-center rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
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
            <p className="mt-4 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs font-medium text-blue-900">
              {verificationBanner}
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {authUser.email && !authUser.emailVerified && (
              <button
                type="button"
                onClick={handleResendVerification}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <MailCheck className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                <span>Resend Verification Email</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleRefreshAccessStatus}
              disabled={refreshingAccess}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-teal-600 px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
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
              className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Sign Out
            </button>
          </div>
        </div>
      ) : portalMismatch && verifiedRole ? (
        <div className="mx-auto max-w-xl rounded-2xl border border-blue-200 bg-white p-8 text-center shadow-xs">
          <p className="font-mono text-xs font-semibold tracking-wide text-blue-700">
            SERVER-VERIFIED ROLE NOTICE
          </p>
          <h2 className="font-display mt-2 text-xl font-bold text-slate-900">
            Approved as {verifiedRole}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            You selected the <span className="font-semibold text-slate-900">{selectedPortal}</span>{' '}
            login tab, but Admin approved your account strictly as{' '}
            <span className="font-semibold text-teal-700">{verifiedRole}</span>
            {approvedUnitRecord ? ` for ${approvedUnitRecord.unitCode} (${approvedUnitRecord.unitName})` : ''}
            .
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => handleSelectPortal(verifiedRole)}
              className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-gradient-to-r from-blue-600 to-teal-600 px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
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
              initialFilterHospitalId={drillHospitalId}
              onClearInitialFilter={() => setDrillHospitalId(undefined)}
              onUpdateBedStatus={handleUpdateBedStatus}
              onLogSampleSession={handleLogSampleSession}
              onAddBedsToUnit={handleAddBedsToUnit}
              onRemoveBedFromUnit={handleRemoveBedFromUnit}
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
        </>
      )}
    </AppShell>
  );
}
