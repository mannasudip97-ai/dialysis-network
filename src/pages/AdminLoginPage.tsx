import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ConfirmationResult,
  createUserWithEmailAndPassword,
  RecaptchaVerifier,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  updateProfile,
} from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import {
  ArrowRight,
  Building2,
  ClipboardCheck,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Phone,
  ReceiptIndianRupee,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import {
  activeFirebaseProjectId,
  auth,
  db,
  isFirebaseConfigured,
  mapFirebaseAuthError,
  resolveStaffLoginIdentifier,
} from '../firebase';
import { DialysisUnit, LoginPortalType, StaffMember } from '../types';

interface AdminLoginPageProps {
  units: DialysisUnit[];
  staff: StaffMember[];
  selectedPortal: LoginPortalType;
  onSelectPortal: (portal: LoginPortalType) => void;
  terminatedNotice?: string;
  onDismissTerminatedNotice?: () => void;
}

type AuthMode = 'signin' | 'phone' | 'signup';
type SignupMethod = 'email' | 'phone';

const COUNTRY_CODES = [
  { code: '+91', label: 'IN (+91)' },
  { code: '+1', label: 'US (+1)' },
  { code: '+44', label: 'UK (+44)' },
  { code: '+971', label: 'UAE (+971)' },
];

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
      'Sign in with your verified Admin Firebase Email & Password or Mobile OTP to manage hospitals, units, and approvals.',
    eyebrowSignUp: 'Admin Registration Request',
    headingSignUp: 'Request Admin Account',
    descSignUp:
      'Register using Email or Mobile OTP. Admin privileges are never granted client-side and require server provisioning.',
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
    descSignUp:
      'Unit Manager accounts are created directly by your Admin.',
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
    descSignUp:
      'Accountant accounts are created directly by your Admin.',
  },
};

export const AdminLoginPage: React.FC<AdminLoginPageProps> = ({
  units,
  staff,
  selectedPortal,
  onSelectPortal,
  terminatedNotice,
  onDismissTerminatedNotice,
}) => {
  const [authMode, setAuthMode] = useState<AuthMode>('signin');
  const [signupMethod, setSignupMethod] = useState<SignupMethod>('email');

  const [fullName, setFullName] = useState('');
  const [requestedRole, setRequestedRole] = useState<LoginPortalType>(selectedPortal);
  const [requestedUnitId, setRequestedUnitId] = useState<string>(units[0]?.id || 'UNASSIGNED');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Mobile OTP state (shared across Mobile OTP Login and Admin Sign Up via Mobile)
  const [countryCode, setCountryCode] = useState('+91');
  const [phoneInput, setPhoneInput] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [sentPhoneDisplay, setSentPhoneDisplay] = useState('');
  const [sentE164Phone, setSentE164Phone] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [infoNotice, setInfoNotice] = useState('');

  const [imageError, setImageError] = useState(false);
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);

  const totalBeds = useMemo(
    () => units.reduce((sum, u) => sum + u.totalBeds, 0),
    [units]
  );
  const approvedStaffCount = useMemo(
    () => staff.filter((s) => s.unitApprovalStatus === 'Approved').length,
    [staff]
  );

  const clearRecaptcha = () => {
    if (recaptchaVerifierRef.current) {
      try {
        recaptchaVerifierRef.current.clear();
      } catch {
        // Ignore cleanup errors if already cleared
      }
      recaptchaVerifierRef.current = null;
    }
    if (recaptchaContainerRef.current) {
      recaptchaContainerRef.current.innerHTML = '';
    }
  };

  useEffect(() => {
    setRequestedRole(selectedPortal);
    if (selectedPortal !== 'Admin') {
      setAuthMode('signin');
      setConfirmationResult(null);
      setOtpCode('');
      setSentPhoneDisplay('');
      setSentE164Phone('');
      setInfoNotice('');
      clearRecaptcha();
    }
  }, [selectedPortal]);

  useEffect(() => {
    return () => {
      clearRecaptcha();
    };
  }, []);

  const resetPhoneOtpState = () => {
    setConfirmationResult(null);
    setOtpCode('');
    setSentPhoneDisplay('');
    setSentE164Phone('');
    setInfoNotice('');
    clearRecaptcha();
  };

  const handlePortalClick = (portal: LoginPortalType) => {
    onSelectPortal(portal);
    setRequestedRole(portal);
    if (portal !== 'Admin') {
      setAuthMode('signin');
      resetPhoneOtpState();
    }
    setFormError('');
    onDismissTerminatedNotice?.();
  };

  const handleSwitchMode = (mode: AuthMode) => {
    setAuthMode(mode);
    setFormError('');
    onDismissTerminatedNotice?.();
    resetPhoneOtpState();
  };

  const handleSwitchSignupMethod = (method: SignupMethod) => {
    setSignupMethod(method);
    setFormError('');
    resetPhoneOtpState();
  };

  const formatE164Phone = (raw: string): string => {
    const cleaned = raw.trim().replace(/[\s()-]/g, '');
    if (cleaned.startsWith('+')) {
      return `+${cleaned.slice(1).replace(/\D/g, '')}`;
    }
    const digitsOnly = cleaned.replace(/\D/g, '').replace(/^0+/, '');
    return `${countryCode}${digitsOnly}`;
  };

  const maskPhoneNumber = (e164: string): string => {
    if (e164.length <= 6) return e164;
    return `${e164.slice(0, 4)} ••••••${e164.slice(-4)}`;
  };

  const sendOtpToPhone = async (e164Phone: string) => {
    if (!recaptchaContainerRef.current) {
      throw new Error('reCAPTCHA container is not ready. Please reload and try again.');
    }

    clearRecaptcha();
    const verifier = new RecaptchaVerifier(auth, recaptchaContainerRef.current, {
      size: 'invisible',
      'expired-callback': () => {
        setFormError('reCAPTCHA verification expired. Please request a new OTP.');
      },
    });
    recaptchaVerifierRef.current = verifier;

    const result = await signInWithPhoneNumber(auth, e164Phone, verifier);
    setConfirmationResult(result);
    setSentE164Phone(e164Phone);
    setSentPhoneDisplay(maskPhoneNumber(e164Phone));
    setOtpCode('');
    setInfoNotice(
      `A 6-digit verification code has been sent via SMS to ${maskPhoneNumber(e164Phone)}.`
    );
  };

  const handlePhoneSendOtp = async (e?: React.FormEvent, requireName = false) => {
    if (e) e.preventDefault();

    if (!isFirebaseConfigured) {
      setFormError(
        'Firebase Web App configuration is missing. Update firebase-applet-config.json or VITE_FIREBASE_* environment variables.'
      );
      return;
    }

    if (requireName && !fullName.trim()) {
      setFormError('Enter your full name to sign up with your mobile number.');
      return;
    }

    const e164Phone = formatE164Phone(phoneInput);
    if (!/^\+[1-9]\d{6,14}$/.test(e164Phone)) {
      setFormError(
        'Enter a valid 10-digit mobile number or full E.164 format (e.g. +919876543210).'
      );
      return;
    }

    setFormError('');
    setInfoNotice('');
    setIsSubmitting(true);

    try {
      await sendOtpToPhone(e164Phone);
    } catch (error) {
      clearRecaptcha();
      setFormError(mapFirebaseAuthError(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent, isSignupFlow = false) => {
    e.preventDefault();
    if (!confirmationResult) {
      setFormError('Request an OTP first before verifying.');
      return;
    }

    const cleanedOtp = otpCode.trim();
    if (!/^\d{6}$/.test(cleanedOtp)) {
      setFormError('Enter the 6-digit numeric OTP sent to your mobile number.');
      return;
    }

    setFormError('');
    setInfoNotice('');
    setIsSubmitting(true);

    try {
      const credential = await confirmationResult.confirm(cleanedOtp);

      if (isSignupFlow) {
        const trimmedName = fullName.trim();
        if (trimmedName) {
          try {
            await updateProfile(credential.user, { displayName: trimmedName });
          } catch (profileErr) {
            console.warn('Unable to update Firebase display name:', profileErr);
          }
        }

        // Record a strictly non-privileged pending sign-up request (never assigns Admin or unit role client-side)
        try {
          await setDoc(doc(db, 'signupRequests', credential.user.uid), {
            uid: credential.user.uid,
            phoneNumber: (credential.user.phoneNumber || sentE164Phone).slice(0, 24),
            displayName: (trimmedName || credential.user.phoneNumber || 'Operator').slice(0, 120),
            requestedRole,
            ...(requestedRole !== 'Admin' && requestedUnitId
              ? { requestedUnitId: requestedUnitId.slice(0, 64) }
              : {}),
            status: 'Pending',
            requestedAt: new Date().toISOString(),
          });
        } catch (requestErr) {
          console.warn('Unable to log mobile signup request in Firestore:', requestErr);
        }
      }

      clearRecaptcha();
      // Authenticated session observed by onAuthStateChanged in App.tsx
    } catch (error) {
      setFormError(mapFirebaseAuthError(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChangePhoneNumber = () => {
    setFormError('');
    resetPhoneOtpState();
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    const trimmedName = fullName.trim();

    if (!isFirebaseConfigured) {
      setFormError(
        'Firebase Web App configuration is missing. Update firebase-applet-config.json or VITE_FIREBASE_* environment variables.'
      );
      return;
    }

    if (authMode === 'signup') {
      if (!trimmedName) {
        setFormError('Enter your full name to create an account.');
        return;
      }
      if (!trimmedEmail || !password || !confirmPassword) {
        setFormError('Complete all registration fields to sign up.');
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
      setInfoNotice('');
      setIsSubmitting(true);

      try {
        const credential = await createUserWithEmailAndPassword(auth, trimmedEmail, password);

        try {
          await updateProfile(credential.user, { displayName: trimmedName });
        } catch (profileErr) {
          console.warn('Unable to update Firebase display name:', profileErr);
        }

        try {
          await sendEmailVerification(credential.user);
        } catch (verifyErr) {
          console.warn('Unable to send verification email immediately:', verifyErr);
        }

        // Record a strictly non-privileged pending sign-up request (never assigns Admin or unit role client-side)
        try {
          await setDoc(doc(db, 'signupRequests', credential.user.uid), {
            uid: credential.user.uid,
            email: trimmedEmail.slice(0, 160),
            displayName: trimmedName.slice(0, 120),
            requestedRole,
            ...(requestedRole !== 'Admin' && requestedUnitId
              ? { requestedUnitId: requestedUnitId.slice(0, 64) }
              : {}),
            status: 'Pending',
            requestedAt: new Date().toISOString(),
          });
        } catch (requestErr) {
          console.warn('Unable to log signup request in Firestore:', requestErr);
        }
      } catch (error) {
        setFormError(mapFirebaseAuthError(error));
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
    setInfoNotice('');
    onDismissTerminatedNotice?.();
    setIsSubmitting(true);

    try {
      await signInWithEmailAndPassword(auth, resolved.authEmail, password);
    } catch (error) {
      setFormError(mapFirebaseAuthError(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  const isAdminPortal = selectedPortal === 'Admin';
  const isSignUp = isAdminPortal && authMode === 'signup';
  const isPhoneLogin = isAdminPortal && authMode === 'phone';
  const isPhoneSignup = isSignUp && signupMethod === 'phone';

  const renderPhoneOtpBlock = (isSignupFlow: boolean) =>
    !confirmationResult ? (
      <form
        onSubmit={(e) => void handlePhoneSendOtp(e, isSignupFlow)}
        noValidate
        className="mt-5 space-y-4"
      >
        {isSignupFlow && (
          <>
            <div>
              <label
                htmlFor="signup-phone-name"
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
                  id="signup-phone-name"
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
                  htmlFor="signup-phone-role"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Requested Role
                </label>
                <select
                  id="signup-phone-role"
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
                    htmlFor="signup-phone-unit"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Dialysis Unit
                  </label>
                  <select
                    id="signup-phone-unit"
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
            htmlFor="login-phone"
            className="block text-xs font-semibold text-slate-700"
          >
            Mobile Number
          </label>
          <div className="mt-1.5 flex gap-2">
            <select
              aria-label="Country dial code"
              value={countryCode}
              disabled={isSubmitting}
              onChange={(e) => setCountryCode(e.target.value)}
              className="w-28 shrink-0 rounded-xl border border-slate-300 bg-white px-2.5 py-2.5 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
            >
              {COUNTRY_CODES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
            <div className="relative flex-1">
              <Phone
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="login-phone"
                type="tel"
                autoComplete="tel-national"
                required
                disabled={isSubmitting}
                value={phoneInput}
                onChange={(e) => {
                  setPhoneInput(e.target.value);
                  if (formError) setFormError('');
                }}
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3 pl-9 font-mono text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                placeholder="9876543210"
              />
            </div>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500">
            Enter a 10-digit mobile number or full international format (e.g. +919876543210).
          </p>
        </div>

        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 via-indigo-600 to-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">Sending OTP...</span>
            </>
          ) : (
            <>
              <span className="whitespace-nowrap">
                {isSignupFlow ? 'Send Sign-Up OTP' : 'Send 6-Digit OTP'}
              </span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </>
          )}
        </button>
      </form>
    ) : (
      <form
        onSubmit={(e) => void handleVerifyOtp(e, isSignupFlow)}
        noValidate
        className="mt-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2 rounded-xl border border-teal-200 bg-teal-50/75 px-3.5 py-2.5 text-xs text-teal-950">
          <div>
            <p className="font-semibold">
              {isSignupFlow ? `Sign-Up OTP Sent to ${sentPhoneDisplay}` : `OTP Sent to ${sentPhoneDisplay}`}
            </p>
            <p className="text-[11px] text-teal-800">
              {isSignupFlow && fullName.trim()
                ? `Registering as ${fullName.trim()} · Check SMS for the 6-digit code.`
                : 'Check your SMS messages for the 6-digit verification code.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleChangePhoneNumber}
            disabled={isSubmitting}
            className="shrink-0 font-semibold text-blue-700 underline-offset-2 hover:underline"
          >
            Change
          </button>
        </div>

        <div>
          <label
            htmlFor="login-otp"
            className="block text-xs font-semibold text-slate-700"
          >
            6-Digit OTP Code
          </label>
          <div className="relative mt-1.5">
            <KeyRound
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="login-otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              disabled={isSubmitting}
              value={otpCode}
              onChange={(e) => {
                setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                if (formError) setFormError('');
              }}
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3 pl-9 font-mono text-base font-bold tracking-[0.35em] text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
              placeholder="••••••"
            />
          </div>
        </div>

        {infoNotice && !formError && (
          <p className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs font-medium text-blue-900">
            {infoNotice}
          </p>
        )}

        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <button
            type="submit"
            disabled={isSubmitting}
            className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 via-indigo-600 to-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap">Verifying...</span>
              </>
            ) : isSignupFlow ? (
              <>
                <UserPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap">Verify OTP &amp; Create Account</span>
              </>
            ) : (
              <>
                <span className="whitespace-nowrap">Verify OTP &amp; Sign In</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void handlePhoneSendOtp(undefined, isSignupFlow)}
            disabled={isSubmitting}
            className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="whitespace-nowrap">Resend OTP</span>
          </button>
        </div>
      </form>
    );

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <div className="mx-auto grid min-h-screen max-w-[1440px] grid-cols-1 lg:grid-cols-12 lg:items-stretch">
        {/* Left Architectural Clinical Stage */}
        <aside className="relative hidden overflow-hidden bg-slate-950 text-white lg:col-span-6 lg:flex lg:flex-col lg:justify-between">
          {/* Subtle atmospheric clinical lighting & precision architectural grid */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_18%_15%,rgba(14,165,233,0.22),transparent_42%),radial-gradient(circle_at_85%_80%,rgba(20,184,166,0.18),transparent_48%)]"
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
                  stroke="#99F6E4"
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
                    <stop stopColor="#0284C7" />
                    <stop offset="1" stopColor="#0D9488" />
                  </linearGradient>
                </defs>
              </svg>
              <div>
                <p className="font-display text-sm font-bold tracking-tight text-white">
                  SR Kidney Care Dialysis Network
                </p>
                <p className="text-xs text-sky-200/80">Odisha Partner Nursing Home Console</p>
              </div>
            </div>
            <span className="font-mono text-xs font-medium text-teal-300">
              Firebase Auth Protected
            </span>
          </div>

          {/* Center Editorial Hero & Network Metrics */}
          <div className="relative z-10 space-y-8 px-10 py-8">
            <div>
              <p className="text-xs font-semibold tracking-wide text-cyan-300">
                Centralized Renal Unit Operations
              </p>
              <h1 className="font-display mt-3 max-w-lg text-4xl font-bold leading-[1.14] tracking-tight text-white [text-wrap:balance]">
                One operational ledger across every partner dialysis wing.
              </h1>
              <p className="mt-4 max-w-lg text-sm leading-relaxed text-slate-300">
                Manage partner nursing homes, variable multi-bed units, preventive machine schedules,
                weekly staff rosters, and unit-scoped billing behind Email or Mobile OTP access.
              </p>
            </div>

            {/* Sample Network Figures */}
            <div className="grid grid-cols-3 gap-6 border-y border-white/10 py-5">
              <div>
                <p className="font-mono text-2xl font-bold text-white tabular-nums">
                  {units.length}
                </p>
                <p className="mt-1 text-xs text-slate-400">Partner Dialysis Units</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-bold text-teal-300 tabular-nums">
                  {totalBeds}
                </p>
                <p className="mt-1 text-xs text-slate-400">Configured Dialysis Beds</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-bold text-sky-300 tabular-nums">
                  {approvedStaffCount}
                </p>
                <p className="mt-1 text-xs text-slate-400">Approved Staff Profiles</p>
              </div>
            </div>

            {/* Clean Hairline Unit Preview Strip */}
            <div>
              <p className="text-xs font-semibold text-slate-400">
                Active Network Snapshot (Sample)
              </p>
              <div className="mt-3 divide-y divide-white/10 border-t border-white/10">
                {units.slice(0, 3).map((unit) => (
                  <div
                    key={unit.id}
                    className="flex items-center justify-between gap-4 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-cyan-300">
                        {unit.unitCode}
                      </span>
                      <span className="mx-2 text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="truncate text-slate-200">{unit.unitName}</span>
                    </div>
                    <span className="shrink-0 font-mono text-slate-300 tabular-nums">
                      {unit.totalBeds} Beds
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Bottom Framed Architectural Image */}
          <div className="relative z-10 px-10 pb-8">
            <div className="relative h-40 overflow-hidden rounded-xl border border-white/15 bg-slate-900">
              {!imageError ? (
                <img
                  src="/src/assets/images/odisha_healthcare_facility_1795788960037.jpg"
                  alt="Modern sterile dialysis clinical corridor"
                  referrerPolicy="no-referrer"
                  onError={() => setImageError(true)}
                  className="h-full w-full object-cover opacity-85"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-r from-blue-900 via-indigo-900 to-teal-900 text-xs text-sky-200">
                  SR Kidney Care Clinical Wing
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-transparent" />
              <div className="absolute inset-x-4 bottom-3 flex items-center justify-between gap-4 text-xs">
                <span className="font-medium text-white">
                  Server-Verified Operator Access
                </span>
                <span className="font-mono text-teal-300">Zero Patient PII</span>
              </div>
            </div>
          </div>
        </aside>

        {/* Right Sign-In / Mobile OTP / Admin Sign-Up Workspace */}
        <main className="flex flex-col justify-center bg-gradient-to-b from-slate-50/70 via-white to-sky-50/40 px-5 py-8 sm:px-10 lg:col-span-6 lg:px-16">
          <div className="mx-auto w-full max-w-md">
            {/* Mobile Brand Header */}
            <div className="mb-6 flex items-center gap-3 lg:hidden">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-sky-600 to-teal-600 text-white">
                <Building2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="font-display text-base font-bold text-slate-900">
                  SR Kidney Care Dialysis Network
                </p>
                <p className="text-xs text-slate-500">Odisha Dialysis Network Console</p>
              </div>
            </div>

            {/* Portal Selector: Admin | Unit Manager | Accountant */}
            <div className="mb-5">
              <p className="mb-2 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                Select Login Portal
              </p>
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
                            ? 'border-blue-600 bg-blue-50/90 text-blue-950 shadow-xs'
                            : portal === 'Unit Manager'
                            ? 'border-violet-600 bg-violet-50/90 text-violet-950 shadow-xs'
                            : 'border-emerald-600 bg-emerald-50/90 text-emerald-950 shadow-xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <Icon
                          className={`h-3.5 w-3.5 shrink-0 ${
                            active
                              ? portal === 'Admin'
                                ? 'text-blue-700'
                                : portal === 'Unit Manager'
                                ? 'text-violet-700'
                                : 'text-emerald-700'
                              : 'text-slate-400'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="text-xs font-bold whitespace-nowrap">{portal}</span>
                      </div>
                      <span className="mt-0.5 text-[10px] leading-tight text-slate-500">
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
                {isSignUp
                  ? PORTAL_META[selectedPortal].eyebrowSignUp
                  : isPhoneLogin
                  ? `${selectedPortal} · SMS One-Time Password`
                  : PORTAL_META[selectedPortal].eyebrowSignIn}
              </p>
              <h2 className="font-display mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                {isSignUp
                  ? PORTAL_META[selectedPortal].headingSignUp
                  : isPhoneLogin
                  ? `${selectedPortal} OTP Login`
                  : PORTAL_META[selectedPortal].headingSignIn}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                {isSignUp
                  ? PORTAL_META[selectedPortal].descSignUp
                  : isPhoneLogin
                  ? selectedPortal === 'Admin'
                    ? 'Enter your mobile number to receive a 6-digit Firebase SMS OTP. Roles and unit access are resolved from server-verified records.'
                    : `Enter your mobile number to receive a 6-digit SMS OTP. Only ${selectedPortal} accounts approved by the Admin can log in.`
                  : PORTAL_META[selectedPortal].descSignIn}
              </p>
            </div>

            {/* Auth Mode Switcher: Admin supports Email Login, Mobile OTP, and Admin Sign Up; Staff portals sign in with Login ID & Password only */}
            {isAdminPortal && (
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="mt-5 grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1"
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
                  Email Login
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'phone'}
                  onClick={() => handleSwitchMode('phone')}
                  className={`min-h-[40px] rounded-lg px-2 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                    authMode === 'phone'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Mobile OTP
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
                  Admin Sign Up
                </button>
              </div>
            )}

            {/* Admin Sign-Up Method Sub-Toggle: Email vs Mobile Number OTP */}
            {isSignUp && (
              <div
                role="tablist"
                aria-label="Sign up method"
                className="mt-3 grid grid-cols-2 gap-2"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={signupMethod === 'email'}
                  onClick={() => handleSwitchSignupMethod('email')}
                  className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    signupMethod === 'email'
                      ? 'border-blue-600 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign up with Email</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={signupMethod === 'phone'}
                  onClick={() => handleSwitchSignupMethod('phone')}
                  className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    signupMethod === 'phone'
                      ? 'border-teal-600 bg-teal-50 text-teal-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign up with Mobile OTP</span>
                </button>
              </div>
            )}

            {/* Firebase Connection Verification Banner */}
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-xs text-slate-700">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-teal-700"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">
                  Firebase Authentication Active
                </p>
                <p className="mt-0.5 truncate font-mono text-[11px] text-slate-600">
                  Project: {activeFirebaseProjectId || 'Not configured'}
                </p>
              </div>
            </div>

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

            {/* Invisible reCAPTCHA mount point for Firebase Phone Auth */}
            <div ref={recaptchaContainerRef} id="recaptcha-container" />

            {/* Mobile OTP Form (used for both Mobile OTP Login and Admin Sign Up via Mobile) */}
            {isPhoneLogin || isPhoneSignup ? (
              renderPhoneOtpBlock(isPhoneSignup)
            ) : (
              /* Email Sign In / Email Admin Sign Up Form */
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
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Password
                  </label>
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
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 via-indigo-600 to-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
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
                <strong className="font-semibold text-amber-950">Security Policy:</strong>{' '}
                Admin roles are never assigned from client-side code. Email and Mobile OTP logins
                verify identity via Firebase Auth and resolve roles server-side. Zero real patient
                data is stored.
              </p>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};
