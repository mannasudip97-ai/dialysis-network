import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  ReceiptIndianRupee,
  ShieldAlert,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import {
  completePasswordResetViaServer,
  PasswordResetChannel,
  requestPasswordResetViaServer,
  resolveStaffLoginIdentifier,
  verifyPasswordResetTokenViaServer,
} from '../firebase';
import {
  applyServerPasswordResetUpdates,
  hasAnyLocalAdminAccount,
  loadLocalAccounts,
  loadLocalPreApprovals,
  loadLocalSignupRequests,
  LocalAuthUser,
  LocalStoredAccount,
  saveLocalAccounts,
  saveLocalSession,
  saveLocalSignupRequests,
  sha256Hex,
} from '../localAuthStore';
import { DialysisUnit, LoginPortalType, SignupRequestRecord, StaffMember } from '../types';
import { PWAInstallButton } from '../components/PWAInstallButton';

interface AdminLoginPageProps {
  units: DialysisUnit[];
  staff: StaffMember[];
  selectedPortal: LoginPortalType;
  onSelectPortal: (portal: LoginPortalType) => void;
  onAuthenticated: (user: LocalAuthUser) => void;
  terminatedNotice?: string;
  onDismissTerminatedNotice?: () => void;
}

type AuthMode = 'signin' | 'signup' | 'forgot' | 'reset';

const PORTAL_META: Record<
  LoginPortalType,
  {
    label: string;
    shortDesc: string;
    eyebrowSignIn: string;
    headingSignIn: string;
    descSignIn: string;
    eyebrowSignUp: string;
    headingSignUp: string;
    descSignUp: string;
  }
> = {
  Admin: {
    label: 'Admin',
    shortDesc: 'Full Network Control',
    eyebrowSignIn: 'Network Admin Sign In',
    headingSignIn: 'Access Admin Console',
    descSignIn:
      'Sign in with your Admin Email or Login ID & Password to manage hospitals, units, and approvals in Local Mode.',
    eyebrowSignUp: 'Operator Registration Request',
    headingSignUp: 'Create Local Operator Account',
    descSignUp:
      'Register a local operator account. Admin approvals and role assignments are managed locally inside the Admin console.',
  },
  'Unit Manager': {
    label: 'Unit Manager',
    shortDesc: 'Beds, Machines & Rosters',
    eyebrowSignIn: 'Unit Manager Portal',
    headingSignIn: 'Unit Manager Login',
    descSignIn:
      'Sign in using the Staff Login ID (or Email) and Password sent to you by your Admin.',
    eyebrowSignUp: 'Unit Manager Portal',
    headingSignUp: 'Unit Manager Login',
    descSignUp: 'Unit Manager accounts are created directly by your Admin.',
  },
  Accountant: {
    label: 'Accountant',
    shortDesc: 'Unit Billing & Inventory',
    eyebrowSignIn: 'Accountant Portal',
    headingSignIn: 'Accountant Login',
    descSignIn:
      'Sign in using the Staff Login ID (or Email) and Password sent to you by your Admin.',
    eyebrowSignUp: 'Accountant Portal',
    headingSignUp: 'Accountant Login',
    descSignUp: 'Accountant accounts are created directly by your Admin.',
  },
};

export const AdminLoginPage: React.FC<AdminLoginPageProps> = ({
  units,
  staff,
  selectedPortal,
  onSelectPortal,
  onAuthenticated,
  terminatedNotice,
  onDismissTerminatedNotice,
}) => {
  const [authMode, setAuthMode] = useState<AuthMode>('signin');

  const [fullName, setFullName] = useState('');
  const [requestedRole, setRequestedRole] = useState<LoginPortalType>(selectedPortal);
  const [requestedUnitId, setRequestedUnitId] = useState<string>(units[0]?.id || 'UNASSIGNED');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [imageError, setImageError] = useState(false);
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasAdminConfigured, setHasAdminConfigured] = useState(() => hasAnyLocalAdminAccount());

  // Forgot / Reset password state
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetChannel, setResetChannel] = useState<PasswordResetChannel>('email');
  const [resetRequestConfirmation, setResetRequestConfirmation] = useState('');
  const [resetSuccessBanner, setResetSuccessBanner] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetTokenChecking, setResetTokenChecking] = useState(false);
  const [resetTokenValid, setResetTokenValid] = useState(false);
  const [resetTokenError, setResetTokenError] = useState('');
  const [newResetPassword, setNewResetPassword] = useState('');
  const [confirmNewResetPassword, setConfirmNewResetPassword] = useState('');
  const [showNewResetPassword, setShowNewResetPassword] = useState(false);

  const totalBeds = useMemo(
    () => units.reduce((sum, u) => sum + u.totalBeds, 0),
    [units]
  );
  const approvedStaffCount = useMemo(
    () => staff.filter((s) => s.unitApprovalStatus === 'Approved').length,
    [staff]
  );

  useEffect(() => {
    setHasAdminConfigured(hasAnyLocalAdminAccount());
  }, [authMode, selectedPortal]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tokenParam = (params.get('resetToken') || '').trim();
    if (!tokenParam) return;

    setResetToken(tokenParam);
    setAuthMode('reset');
    setResetTokenChecking(true);
    setResetTokenValid(false);
    setResetTokenError('');
    setFormError('');

    let cancelled = false;
    void verifyPasswordResetTokenViaServer(tokenParam)
      .then(() => {
        if (cancelled) return;
        setResetTokenValid(true);
      })
      .catch((error) => {
        if (cancelled) return;
        setResetTokenValid(false);
        setResetTokenError(
          error instanceof Error
            ? error.message
            : 'This password reset link is invalid or has expired.'
        );
      })
      .finally(() => {
        if (!cancelled) setResetTokenChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setRequestedRole(selectedPortal);
    if (selectedPortal !== 'Admin') {
      setAuthMode((prev) => (prev === 'forgot' || prev === 'reset' ? prev : 'signin'));
    }
  }, [selectedPortal]);

  const clearResetTokenQueryParam = () => {
    const url = new URL(window.location.href);
    if (url.searchParams.has('resetToken')) {
      url.searchParams.delete('resetToken');
      const cleanedSearch = url.searchParams.toString();
      window.history.replaceState(
        {},
        '',
        `${url.pathname}${cleanedSearch ? `?${cleanedSearch}` : ''}${url.hash}`
      );
    }
  };

  const handlePortalClick = (portal: LoginPortalType) => {
    onSelectPortal(portal);
    setRequestedRole(portal);
    if (portal !== 'Admin') {
      if (authMode === 'reset') clearResetTokenQueryParam();
      setAuthMode('signin');
    } else if (authMode === 'forgot' || authMode === 'reset') {
      if (authMode === 'reset') clearResetTokenQueryParam();
      setAuthMode('signin');
    }
    setFormError('');
    setResetRequestConfirmation('');
    onDismissTerminatedNotice?.();
  };

  const handleSwitchMode = (mode: AuthMode) => {
    if (authMode === 'reset' && mode !== 'reset') {
      clearResetTokenQueryParam();
    }
    setAuthMode(mode);
    setFormError('');
    setResetRequestConfirmation('');
    setResetSuccessBanner('');
    onDismissTerminatedNotice?.();
  };

  const handleOpenForgotPassword = () => {
    const trimmedCurrent = email.trim();
    if (trimmedCurrent && !resetIdentifier.trim()) {
      setResetIdentifier(trimmedCurrent);
    }
    setAuthMode('forgot');
    setFormError('');
    setResetRequestConfirmation('');
    setResetSuccessBanner('');
    onDismissTerminatedNotice?.();
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    const trimmedName = fullName.trim();

    if (authMode === 'signup') {
      if (!trimmedName) {
        setFormError('Enter your full name to create an account.');
        return;
      }
      if (!trimmedEmail || !password || !confirmPassword) {
        setFormError('Complete all registration fields to sign up.');
        return;
      }
      const cleanEmail = trimmedEmail.toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setFormError('Enter a valid email address.');
        return;
      }
      if (password.length < 6) {
        setFormError('Password must be at least 6 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setFormError('Passwords do not match. Re-enter the same password.');
        return;
      }

      setFormError('');
      setIsSubmitting(true);

      try {
        await applyServerPasswordResetUpdates();
        const existingAccounts = loadLocalAccounts();
        const duplicate = existingAccounts.find(
          (acc) =>
            acc.email?.toLowerCase() === cleanEmail ||
            acc.contactEmail?.toLowerCase() === cleanEmail
        );
        if (duplicate) {
          setFormError('An account with this email already exists. Please sign in instead.');
          return;
        }

        const uid = `usr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        const passwordHash = await sha256Hex(password);
        const nowIso = new Date().toISOString();

        const activePreApproval = loadLocalPreApprovals().find(
          (inv) =>
            inv.status === 'Active' &&
            inv.contactType === 'email' &&
            inv.contactValue.trim().toLowerCase() === cleanEmail
        );

        const newAccount: LocalStoredAccount = {
          uid,
          email: cleanEmail,
          contactEmail: cleanEmail,
          displayName: trimmedName.slice(0, 120),
          role: activePreApproval ? activePreApproval.role : requestedRole,
          unitId: activePreApproval
            ? activePreApproval.unitId
            : requestedRole === 'Admin'
            ? ''
            : requestedUnitId.slice(0, 64),
          unitApprovalStatus: activePreApproval ? 'Approved' : 'Pending',
          inviteId: activePreApproval?.id,
          approvedBy: activePreApproval ? activePreApproval.createdBy : undefined,
          passwordHash,
          updatedAt: nowIso,
        };

        saveLocalAccounts([...existingAccounts, newAccount]);

        if (!activePreApproval) {
          const requests = loadLocalSignupRequests();
          const newReq: SignupRequestRecord = {
            uid,
            email: cleanEmail.slice(0, 160),
            displayName: trimmedName.slice(0, 120),
            requestedRole,
            ...(requestedRole !== 'Admin' && requestedUnitId
              ? { requestedUnitId: requestedUnitId.slice(0, 64) }
              : {}),
            status: 'Pending',
            requestedAt: nowIso,
          };
          saveLocalSignupRequests([newReq, ...requests.filter((r) => r.uid !== uid)]);
        }

        const sessionUser: LocalAuthUser = {
          uid,
          email: cleanEmail,
          phoneNumber: null,
          displayName: trimmedName.slice(0, 120),
          emailVerified: true,
        };
        saveLocalSession(sessionUser);
        onAuthenticated(sessionUser);
      } catch (error) {
        setFormError(
          error instanceof Error ? error.message : 'Unable to create local account right now.'
        );
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (!trimmedEmail || !password) {
      setFormError('Enter your Staff Login ID (or Email) and Password to sign in.');
      return;
    }

    const resolved = resolveStaffLoginIdentifier(trimmedEmail);
    if (!resolved) {
      setFormError('Enter a valid Staff Login ID (e.g. mgr-bbs-01) or Email address.');
      return;
    }

    setFormError('');
    setResetSuccessBanner('');
    onDismissTerminatedNotice?.();
    setIsSubmitting(true);

    try {
      await applyServerPasswordResetUpdates();
      const accounts = loadLocalAccounts();
      const inputLower = trimmedEmail.toLowerCase();

      const matched = accounts.find(
        (acc) =>
          (acc.loginId && acc.loginId.toLowerCase() === resolved.loginId.toLowerCase()) ||
          (acc.email && acc.email.toLowerCase() === resolved.authEmail.toLowerCase()) ||
          (acc.email && acc.email.toLowerCase() === inputLower) ||
          (acc.contactEmail && acc.contactEmail.toLowerCase() === inputLower)
      );

      if (!matched) {
        // First-time Standalone Admin bootstrap when no local Admin exists yet
        if (selectedPortal === 'Admin' && !hasAnyLocalAdminAccount()) {
          if (password.length < 6) {
            setFormError('Admin password must be at least 6 characters long.');
            return;
          }
          const nowIso = new Date().toISOString();
          const adminUid = `admin-${Date.now().toString(36)}`;
          const passwordHash = await sha256Hex(password);
          const newAdminAccount: LocalStoredAccount = {
            uid: adminUid,
            email: resolved.authEmail,
            ...(resolved.isCustomId ? { loginId: resolved.loginId } : { contactEmail: resolved.authEmail }),
            displayName: 'Network Admin',
            role: 'Admin',
            unitId: '',
            unitApprovalStatus: 'Approved',
            approvedBy: 'Local Initial Setup',
            passwordHash,
            updatedAt: nowIso,
          };
          saveLocalAccounts([...accounts, newAdminAccount]);
          setHasAdminConfigured(true);

          const sessionUser: LocalAuthUser = {
            uid: adminUid,
            email: resolved.authEmail,
            phoneNumber: null,
            displayName: 'Network Admin',
            emailVerified: true,
          };
          saveLocalSession(sessionUser);
          onAuthenticated(sessionUser);
          return;
        }

        setFormError(
          selectedPortal === 'Admin'
            ? 'No matching Admin account found. Check your email/ID or sign in with your configured Admin credentials.'
            : 'No matching staff account found. Ask Admin to create your Login ID and Password in Staff Directory.'
        );
        return;
      }

      if (matched.unitApprovalStatus === 'Terminated') {
        setFormError(
          'This staff account has been terminated by the Admin and can no longer log in with this ID and password.'
        );
        return;
      }

      const passwordHash = await sha256Hex(password);
      if (passwordHash !== matched.passwordHash) {
        setFormError('Incorrect password. Check your password or use Forgot Password.');
        return;
      }

      const sessionUser: LocalAuthUser = {
        uid: matched.uid,
        email: matched.email || matched.contactEmail || null,
        phoneNumber: matched.phoneNumber || null,
        displayName: matched.displayName,
        emailVerified: true,
      };
      saveLocalSession(sessionUser);
      onAuthenticated(sessionUser);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to sign in right now.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = resetIdentifier.trim();
    if (!cleaned) {
      setFormError(
        'Enter your Staff Login ID (e.g. mgr-bbs-01), Registered Email, or Registered Mobile Number.'
      );
      return;
    }

    setFormError('');
    setResetRequestConfirmation('');
    setIsSubmitting(true);

    try {
      const response = await requestPasswordResetViaServer({
        identifier: cleaned,
        channel: resetChannel,
      });
      setResetRequestConfirmation(response.message);
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : 'Unable to send password reset link right now.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCompleteResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetToken) {
      setResetTokenError('Reset token is missing. Please request a new password reset link.');
      return;
    }
    if (newResetPassword.length < 6) {
      setFormError('New password must be at least 6 characters long.');
      return;
    }
    if (newResetPassword !== confirmNewResetPassword) {
      setFormError('Passwords do not match. Re-enter the same password.');
      return;
    }

    setFormError('');
    setIsSubmitting(true);

    try {
      const result = await completePasswordResetViaServer({
        token: resetToken,
        newPassword: newResetPassword,
      });

      if (result.uid && result.passwordHash) {
        const accounts = loadLocalAccounts();
        const updated = accounts.map((acc) =>
          acc.uid === result.uid
            ? { ...acc, passwordHash: result.passwordHash!, updatedAt: new Date().toISOString() }
            : acc
        );
        saveLocalAccounts(updated);
      } else {
        await applyServerPasswordResetUpdates();
      }

      clearResetTokenQueryParam();
      setResetToken('');
      setResetTokenValid(false);
      setNewResetPassword('');
      setConfirmNewResetPassword('');
      setPassword('');
      setAuthMode('signin');
      setResetSuccessBanner(result.message);
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : 'Unable to update password right now.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const isAdminPortal = selectedPortal === 'Admin';
  const isSignUp = isAdminPortal && authMode === 'signup';
  const isForgotPassword = authMode === 'forgot';
  const isResetCompletion = authMode === 'reset';

  return (
    <div className="min-h-screen bg-[#FFFDF9] text-stone-900">
      <div className="mx-auto grid min-h-screen max-w-[1440px] grid-cols-1 lg:grid-cols-12 lg:items-stretch">
        {/* Left Architectural Clinical Stage */}
        <aside className="relative hidden overflow-hidden bg-gradient-to-br from-[#042F2E] via-[#0B3B49] to-[#3B0764] text-white lg:col-span-6 lg:flex lg:flex-col lg:justify-between">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_18%_16%,rgba(249,115,22,0.28),transparent_44%),radial-gradient(circle_at_84%_82%,rgba(20,184,166,0.26),transparent_48%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.07] bg-[linear-gradient(to_right,#ffffff_1px,transparent_1px),linear-gradient(to_bottom,#ffffff_1px,transparent_1px)] bg-[size:48px_48px]"
          />

          {/* Top Brand Lockup */}
          <div className="relative z-10 flex items-center justify-between border-b border-white/10 px-10 py-7">
            <div className="flex items-center gap-3">
              <svg
                viewBox="0 0 36 36"
                fill="none"
                aria-hidden="true"
                className="h-9 w-9 shrink-0"
              >
                <rect width="36" height="36" rx="9" fill="url(#srkc-emblem)" />
                <path
                  d="M10 19.5C10 14.8 13.5 11 18 11C22.5 11 26 14.8 26 19.5"
                  stroke="white"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d="M13 21.5L16 17.5L19.2 22L23 16"
                  stroke="#FEF08A"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <defs>
                  <linearGradient
                    id="srkc-emblem"
                    x1="0"
                    y1="0"
                    x2="36"
                    y2="36"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop stopColor="#F97316" />
                    <stop offset="1" stopColor="#EC4899" />
                  </linearGradient>
                </defs>
              </svg>
              <div>
                <p className="font-display text-sm font-bold tracking-tight text-white">
                  SR Kidney Care Dialysis Network
                </p>
                <p className="text-xs text-amber-200/90">Odisha Partner Nursing Home Console</p>
              </div>
            </div>
            <span className="font-mono text-xs font-medium text-emerald-300">
              Local Standalone Mode
            </span>
          </div>

          {/* Center Editorial Hero & Network Metrics */}
          <div className="relative z-10 space-y-8 px-10 py-8">
            <div>
              <p className="text-xs font-semibold tracking-wide text-amber-300">
                Centralized Renal Unit Operations
              </p>
              <h1 className="font-display mt-3 max-w-lg text-4xl font-bold leading-[1.14] tracking-tight text-white [text-wrap:balance]">
                One vibrant command ledger across every partner dialysis wing.
              </h1>
              <p className="mt-4 max-w-lg text-sm leading-relaxed text-teal-50/85">
                Manage partner nursing homes, variable multi-bed units, preventive machine schedules,
                weekly staff rosters, patient registrations, and unit-scoped billing.
              </p>
            </div>

            {/* Sample Network Figures */}
            <div className="grid grid-cols-3 gap-6 border-y border-white/15 py-5">
              <div>
                <p className="font-mono text-2xl font-bold text-orange-300 tabular-nums">
                  {units.length}
                </p>
                <p className="mt-1 text-xs text-teal-100/80">Partner Dialysis Units</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-bold text-emerald-300 tabular-nums">
                  {totalBeds}
                </p>
                <p className="mt-1 text-xs text-teal-100/80">Configured Dialysis Beds</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-bold text-amber-300 tabular-nums">
                  {approvedStaffCount}
                </p>
                <p className="mt-1 text-xs text-teal-100/80">Approved Staff Profiles</p>
              </div>
            </div>

            {/* Clean Hairline Unit Preview Strip */}
            <div>
              <p className="text-xs font-semibold text-teal-200/80">
                Active Network Snapshot (Sample)
              </p>
              <div className="mt-3 divide-y divide-white/10 border-t border-white/10">
                {units.slice(0, 3).map((unit) => (
                  <div
                    key={unit.id}
                    className="flex items-center justify-between gap-4 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-amber-300">
                        {unit.unitCode}
                      </span>
                      <span className="mx-2 text-white/35" aria-hidden="true">
                        ·
                      </span>
                      <span className="truncate text-white/95">{unit.unitName}</span>
                    </div>
                    <span className="shrink-0 font-mono text-emerald-300 tabular-nums">
                      {unit.totalBeds} Beds
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Bottom Framed Architectural Image */}
          <div className="relative z-10 px-10 pb-8">
            <div className="relative h-44 overflow-hidden rounded-2xl border border-white/20 bg-[#042F2E] shadow-lg">
              {!imageError ? (
                <img
                  src="/src/assets/images/vibrant_dialysis_center_1796048052630.jpg"
                  alt="Vibrant sunlit specialty renal healthcare pavilion"
                  referrerPolicy="no-referrer"
                  onError={() => setImageError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-r from-teal-900 via-emerald-800 to-orange-900 text-xs text-amber-200">
                  SR Kidney Care Clinical Pavilion
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
              <div className="absolute inset-x-4 bottom-3 flex items-center justify-between gap-4 text-xs">
                <span className="font-medium text-white">Local Role-Verified Access</span>
                <span className="font-mono text-amber-300">Firebase Deactivated</span>
              </div>
            </div>
          </div>
        </aside>

        {/* Right Sign-In Workspace */}
        <main className="flex flex-col justify-center bg-gradient-to-b from-[#FFFDF9] via-white to-[#FFF7ED]/50 px-5 py-8 sm:px-10 lg:col-span-6 lg:px-16">
          <div className="mx-auto w-full max-w-md">
            {/* Mobile Brand Header */}
            <div className="mb-6 flex items-center gap-3 lg:hidden">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-orange-500 via-rose-500 to-pink-600 text-white">
                <Building2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="font-display text-base font-bold text-stone-900">
                  SR Kidney Care Dialysis Network
                </p>
                <p className="text-xs text-stone-500">Odisha Dialysis Network Console</p>
              </div>
            </div>

            {/* Portal Selector: Admin | Unit Manager | Accountant */}
            <div className="mb-5">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                  Select Login Portal
                </p>
                <PWAInstallButton variant="login" />
              </div>
              <div
                role="tablist"
                aria-label="Select operator portal"
                className="grid grid-cols-3 gap-2"
              >
                {(['Admin', 'Unit Manager', 'Accountant'] as LoginPortalType[]).map((portal) => {
                  const active = selectedPortal === portal;
                  const Icon =
                    portal === 'Admin'
                      ? ShieldCheck
                      : portal === 'Unit Manager'
                      ? ClipboardCheck
                      : ReceiptIndianRupee;
                  return (
                    <button
                      key={portal}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handlePortalClick(portal)}
                      className={`flex flex-col items-start rounded-xl border px-3 py-2.5 text-left transition-all ${
                        active
                          ? portal === 'Admin'
                            ? 'border-orange-500 bg-orange-50/90 text-orange-950 shadow-xs'
                            : portal === 'Unit Manager'
                            ? 'border-teal-600 bg-teal-50/90 text-teal-950 shadow-xs'
                            : 'border-fuchsia-600 bg-fuchsia-50/90 text-fuchsia-950 shadow-xs'
                          : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300 hover:bg-stone-50'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <Icon
                          className={`h-3.5 w-3.5 shrink-0 ${
                            active
                              ? portal === 'Admin'
                                ? 'text-orange-600'
                                : portal === 'Unit Manager'
                                ? 'text-teal-700'
                                : 'text-fuchsia-700'
                              : 'text-stone-400'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="text-xs font-bold whitespace-nowrap">{portal}</span>
                      </div>
                      <span className="mt-0.5 text-[10px] leading-tight text-stone-500">
                        {PORTAL_META[portal].shortDesc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Heading */}
            <div className="border-b border-slate-200 pb-5">
              <p className="text-xs font-semibold text-teal-700">
                {isResetCompletion
                  ? 'Account Recovery · Set New Password'
                  : isForgotPassword
                  ? `${selectedPortal} · Password Recovery`
                  : isSignUp
                  ? PORTAL_META[selectedPortal].eyebrowSignUp
                  : PORTAL_META[selectedPortal].eyebrowSignIn}
              </p>
              <h2 className="font-display mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                {isResetCompletion
                  ? 'Choose New Password'
                  : isForgotPassword
                  ? 'Forgot Password'
                  : isSignUp
                  ? PORTAL_META[selectedPortal].headingSignUp
                  : PORTAL_META[selectedPortal].headingSignIn}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                {isResetCompletion
                  ? 'Set a new password for your SR Kidney Care account. Terminated staff accounts cannot complete password resets.'
                  : isForgotPassword
                  ? 'Enter your Staff Login ID, registered email, or mobile number to receive a single-use reset link. Active accounts only.'
                  : isSignUp
                  ? PORTAL_META[selectedPortal].descSignUp
                  : PORTAL_META[selectedPortal].descSignIn}
              </p>
            </div>

            {/* Auth Mode Switcher: Admin supports Sign In & Registration; Staff portals use Login ID & Password only */}
            {isAdminPortal && !isForgotPassword && !isResetCompletion && (
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="mt-5 grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'signin'}
                  onClick={() => handleSwitchMode('signin')}
                  className={`min-h-[40px] rounded-lg px-2 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                    authMode === 'signin'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'signup'}
                  onClick={() => handleSwitchMode('signup')}
                  className={`min-h-[40px] rounded-lg px-2 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                    authMode === 'signup'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Operator Sign Up
                </button>
              </div>
            )}

            {/* Local Standalone Mode Status Banner */}
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/75 px-4 py-3 text-xs text-emerald-950">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="font-semibold text-emerald-950">
                  Firebase Deactivated · Local Mode
                </p>
                <p className="mt-0.5 text-[11px] text-emerald-800">
                  Disconnected from Firebase. Data and logins run locally in your browser &amp; server.
                </p>
              </div>
            </div>

            {isAdminPortal && authMode === 'signin' && !hasAdminConfigured && (
              <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-950">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-blue-700"
                  aria-hidden="true"
                />
                <span>
                  <strong className="font-semibold">First-Time Setup:</strong> Enter your preferred
                  Admin Email and Password (min. 6 characters) below to initialize your Local Admin
                  account.
                </span>
              </div>
            )}

            {/* Admin Termination Block Notice */}
            {terminatedNotice && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-900"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                <span>{terminatedNotice}</span>
              </div>
            )}

            {/* Password Reset Success Notice */}
            {resetSuccessBanner && authMode === 'signin' && (
              <div
                role="status"
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-950"
              >
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                <span>{resetSuccessBanner}</span>
              </div>
            )}

            {/* Reset Link Password Completion Mode */}
            {isResetCompletion ? (
              <div className="mt-5 space-y-4">
                {resetTokenChecking ? (
                  <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-4 text-xs font-medium text-slate-700">
                    <Loader2 className="h-4 w-4 animate-spin text-blue-600" aria-hidden="true" />
                    <span>Verifying password reset link and checking account status...</span>
                  </div>
                ) : !resetTokenValid ? (
                  <div className="space-y-4">
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-900"
                    >
                      <ShieldAlert
                        className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                        aria-hidden="true"
                      />
                      <span>
                        {resetTokenError || 'This password reset link is invalid or has expired.'}
                      </span>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <button
                        type="button"
                        onClick={() => handleSwitchMode('forgot')}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Request New Reset Link</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSwitchMode('signin')}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Back to Sign In</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleCompleteResetSubmit} noValidate className="space-y-4">
                    <div>
                      <label
                        htmlFor="reset-new-password"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        New Password
                      </label>
                      <div className="relative mt-1.5">
                        <Lock
                          className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                          aria-hidden="true"
                        />
                        <input
                          id="reset-new-password"
                          type={showNewResetPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          disabled={isSubmitting}
                          value={newResetPassword}
                          onChange={(e) => {
                            setNewResetPassword(e.target.value);
                            if (formError) setFormError('');
                          }}
                          className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-10 pl-9 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                          placeholder="Minimum 6 characters"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewResetPassword((prev) => !prev)}
                          aria-label={showNewResetPassword ? 'Hide password' : 'Show password'}
                          className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                        >
                          {showNewResetPassword ? (
                            <EyeOff className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="reset-confirm-password"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Confirm New Password
                      </label>
                      <div className="relative mt-1.5">
                        <Lock
                          className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                          aria-hidden="true"
                        />
                        <input
                          id="reset-confirm-password"
                          type={showNewResetPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          disabled={isSubmitting}
                          value={confirmNewResetPassword}
                          onChange={(e) => {
                            setConfirmNewResetPassword(e.target.value);
                            if (formError) setFormError('');
                          }}
                          className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3 pl-9 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                          placeholder="Re-enter your new password"
                        />
                      </div>
                    </div>

                    {formError && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                      >
                        <ShieldAlert
                          className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                          aria-hidden="true"
                        />
                        <span>{formError}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 via-rose-500 to-fuchsia-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-95 disabled:opacity-60"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                          <span>Updating Password...</span>
                        </>
                      ) : (
                        <>
                          <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>Update Password &amp; Continue</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSwitchMode('signin')}
                      disabled={isSubmitting}
                      className="inline-flex w-full items-center justify-center gap-1.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Cancel and return to Sign In</span>
                    </button>
                  </form>
                )}
              </div>
            ) : isForgotPassword ? (
              <form onSubmit={handleForgotPasswordSubmit} noValidate className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="forgot-identifier"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Staff Login ID, Registered Email, or Mobile Number
                  </label>
                  <div className="relative mt-1.5">
                    <User
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="forgot-identifier"
                      type="text"
                      autoComplete="username"
                      required
                      disabled={isSubmitting}
                      value={resetIdentifier}
                      onChange={(e) => {
                        setResetIdentifier(e.target.value);
                        if (formError) setFormError('');
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3 pl-9 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                      placeholder="e.g. mgr-bbs-01, staff@hospital.in, or 9876543210"
                    />
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-slate-700">
                    Send Reset Link Via
                  </span>
                  <div
                    role="radiogroup"
                    aria-label="Password reset delivery channel"
                    className="mt-1.5 grid grid-cols-2 gap-2"
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={resetChannel === 'email'}
                      disabled={isSubmitting}
                      onClick={() => {
                        setResetChannel('email');
                        if (formError) setFormError('');
                      }}
                      className={`flex min-h-[42px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                        resetChannel === 'email'
                          ? 'border-blue-600 bg-blue-50 text-blue-900'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Registered Email</span>
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={resetChannel === 'sms'}
                      disabled={isSubmitting}
                      onClick={() => {
                        setResetChannel('sms');
                        if (formError) setFormError('');
                      }}
                      className={`flex min-h-[42px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                        resetChannel === 'sms'
                          ? 'border-teal-600 bg-teal-50 text-teal-900'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <MessageSquare className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Registered SMS</span>
                    </button>
                  </div>
                </div>

                {resetRequestConfirmation && (
                  <div
                    role="status"
                    className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs font-medium text-emerald-950"
                  >
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                      aria-hidden="true"
                    />
                    <span>{resetRequestConfirmation}</span>
                  </div>
                )}

                {formError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                  >
                    <ShieldAlert
                      className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                      aria-hidden="true"
                    />
                    <span>{formError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 via-rose-500 to-fuchsia-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                      <span>Sending Reset Link...</span>
                    </>
                  ) : (
                    <>
                      <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>
                        Send Reset Link via {resetChannel === 'sms' ? 'SMS' : 'Email'}
                      </span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleSwitchMode('signin')}
                  disabled={isSubmitting}
                  className="inline-flex w-full items-center justify-center gap-1.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Back to Sign In</span>
                </button>
              </form>
            ) : (
              /* Local Sign In / Local Operator Sign Up Form */
              <form onSubmit={handleEmailSubmit} noValidate className="mt-5 space-y-4">
                {isSignUp && (
                  <>
                    <div>
                      <label
                        htmlFor="signup-name"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Full Name
                      </label>
                      <div className="relative mt-1.5">
                        <User
                          className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                          aria-hidden="true"
                        />
                        <input
                          id="signup-name"
                          type="text"
                          autoComplete="name"
                          required
                          disabled={isSubmitting}
                          value={fullName}
                          onChange={(e) => {
                            setFullName(e.target.value);
                            if (formError) setFormError('');
                          }}
                          className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3 pl-9 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                          placeholder={
                            requestedRole === 'Accountant'
                              ? 'e.g. Rakesh Mohanty'
                              : requestedRole === 'Unit Manager'
                              ? 'e.g. Debashis Tripathy'
                              : 'e.g. Dr. Arvind Pattnaik'
                          }
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="signup-email-role"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Requested Role
                        </label>
                        <select
                          id="signup-email-role"
                          value={requestedRole}
                          disabled={isSubmitting}
                          onChange={(e) => setRequestedRole(e.target.value as LoginPortalType)}
                          className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                        >
                          <option value="Unit Manager">Unit Manager</option>
                          <option value="Accountant">Accountant</option>
                          <option value="Admin">Admin Request</option>
                        </select>
                      </div>
                      {requestedRole !== 'Admin' && (
                        <div>
                          <label
                            htmlFor="signup-email-unit"
                            className="block text-xs font-semibold text-slate-700"
                          >
                            Dialysis Unit
                          </label>
                          <select
                            id="signup-email-unit"
                            value={requestedUnitId}
                            disabled={isSubmitting}
                            onChange={(e) => setRequestedUnitId(e.target.value)}
                            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                          >
                            {units.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.unitCode} · {u.unitName}
                              </option>
                            ))}
                            <option value="UNASSIGNED">Not Assigned Yet</option>
                          </select>
                        </div>
                      )}
                    </div>
                  </>
                )}

                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    {isSignUp
                      ? 'Email Address'
                      : selectedPortal === 'Admin'
                      ? 'Admin Email or Login ID'
                      : 'Staff Login ID or Email'}
                  </label>
                  <div className="relative mt-1.5">
                    <Mail
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="login-email"
                      type={isSignUp ? 'email' : 'text'}
                      inputMode="email"
                      autoComplete={isSignUp ? 'email' : 'username'}
                      required
                      disabled={isSubmitting}
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (formError) setFormError('');
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3 pl-9 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                      placeholder={
                        isSignUp
                          ? 'operator@example.com'
                          : selectedPortal === 'Accountant'
                          ? 'e.g. acc-bbs-01 or accountant@srkidney.in'
                          : selectedPortal === 'Unit Manager'
                          ? 'e.g. mgr-bbs-01 or manager@srkidney.in'
                          : 'admin@srkidneycare.in'
                      }
                    />
                  </div>
                  {!isSignUp && selectedPortal !== 'Admin' && (
                    <p className="mt-1.5 text-[11px] text-slate-500">
                      Use the Staff Login ID &amp; Password given by your Admin (for example,{' '}
                      <span className="font-mono font-semibold text-slate-700">mgr-bbs-01</span>) or
                      your approved email.
                    </p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Password
                    </label>
                    {!isSignUp && (
                      <button
                        type="button"
                        onClick={handleOpenForgotPassword}
                        className="text-xs font-semibold text-orange-600 hover:text-orange-700 hover:underline focus-visible:outline-2 focus-visible:outline-orange-500"
                      >
                        Forgot Password?
                      </button>
                    )}
                  </div>
                  <div className="relative mt-1.5">
                    <Lock
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={isSignUp ? 'new-password' : 'current-password'}
                      required
                      disabled={isSubmitting}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (formError) setFormError('');
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-10 pl-9 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                      placeholder={isSignUp ? 'Minimum 6 characters' : 'Enter your password'}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-600"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {isSignUp && (
                  <div>
                    <label
                      htmlFor="signup-confirm-password"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Confirm Password
                    </label>
                    <div className="relative mt-1.5">
                      <Lock
                        className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="signup-confirm-password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        disabled={isSubmitting}
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          if (formError) setFormError('');
                        }}
                        className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-10 pl-9 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                        placeholder="Re-enter your password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={
                          showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                        }
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-600"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {formError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                  >
                    <ShieldAlert
                      className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                      aria-hidden="true"
                    />
                    <span>{formError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 via-rose-500 to-fuchsia-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                      <span className="whitespace-nowrap">
                        {isSignUp ? 'Creating Account...' : 'Signing In...'}
                      </span>
                    </>
                  ) : isSignUp ? (
                    <>
                      <UserPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="whitespace-nowrap">
                        {requestedRole === 'Admin'
                          ? 'Submit Admin Account Request'
                          : `Register as ${requestedRole}`}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="whitespace-nowrap">
                        {selectedPortal === 'Admin'
                          ? 'Sign In to Admin Console'
                          : `Sign In as ${selectedPortal}`}
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </>
                  )}
                </button>
              </form>
            )}

            {/* Operational & Data Boundaries Notice */}
            <div className="mt-6 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/75 px-4 py-3 text-xs text-amber-950">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <p className="leading-relaxed text-amber-900/90">
                <strong className="font-semibold text-amber-950">Local Mode Active:</strong>{' '}
                Firebase connection is deactivated. Accounts, approvals, and unit patient records are
                stored locally in this application without external cloud sync.
              </p>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};
