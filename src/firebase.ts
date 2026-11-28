import { FirebaseError, getApp, getApps, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseAppletConfig from '../firebase-applet-config.json';

interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  measurementId?: string;
  firestoreDatabaseId?: string;
}

const fileConfig = firebaseAppletConfig as FirebaseWebConfig;

const envApiKey = import.meta.env.VITE_FIREBASE_API_KEY?.trim();
const envAuthDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim();
const envProjectId = import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim();
const envStorageBucket = import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim();
const envMessagingSenderId = import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim();
const envAppId = import.meta.env.VITE_FIREBASE_APP_ID?.trim();
const envDatabaseId = import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID?.trim();

const hasEnvOverride = Boolean(envApiKey && envProjectId && envAppId);

export const firebaseConfig: FirebaseWebConfig = hasEnvOverride
  ? {
      apiKey: envApiKey as string,
      authDomain: envAuthDomain || `${envProjectId}.firebaseapp.com`,
      projectId: envProjectId as string,
      storageBucket: envStorageBucket || `${envProjectId}.firebasestorage.app`,
      messagingSenderId: envMessagingSenderId || '',
      appId: envAppId as string,
      firestoreDatabaseId: envDatabaseId || undefined,
    }
  : {
      apiKey: fileConfig.apiKey,
      authDomain: fileConfig.authDomain,
      projectId: fileConfig.projectId,
      storageBucket: fileConfig.storageBucket,
      messagingSenderId: fileConfig.messagingSenderId,
      appId: fileConfig.appId,
      measurementId: fileConfig.measurementId || undefined,
      firestoreDatabaseId: fileConfig.firestoreDatabaseId || undefined,
    };

export const activeFirebaseProjectId = firebaseConfig.projectId;
export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.appId &&
    firebaseConfig.projectId !== 'remixed-project-id'
);

export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = firebaseConfig.firestoreDatabaseId
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<void> {
  if (!isFirebaseConfigured) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export function mapFirebaseAuthError(error: unknown): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case 'auth/invalid-email':
        return 'Please enter a valid email address.';
      case 'auth/user-disabled':
        return 'This account has been disabled by an administrator.';
      case 'auth/user-not-found':
      case 'auth/wrong-password':
      case 'auth/invalid-credential':
        return 'Incorrect email or password. Please verify your credentials and try again.';
      case 'auth/email-already-in-use':
        return 'An account with this email already exists. Switch to Sign In to access your account.';
      case 'auth/weak-password':
        return 'Password is too weak. Please choose a password with at least 6 characters.';
      case 'auth/missing-password':
        return 'Please enter a password.';
      case 'auth/too-many-requests':
        return 'Too many failed or OTP attempts. Please wait a few minutes before trying again.';
      case 'auth/invalid-phone-number':
        return 'Enter a valid mobile number with country code (for example, +919876543210).';
      case 'auth/missing-phone-number':
        return 'Please enter your mobile number to receive an OTP.';
      case 'auth/invalid-verification-code':
        return 'The 6-digit OTP is incorrect. Please check the SMS and try again.';
      case 'auth/code-expired':
        return 'This OTP has expired. Request a new OTP and try again.';
      case 'auth/captcha-check-failed':
        return 'reCAPTCHA verification failed. Please retry sending the OTP.';
      case 'auth/quota-exceeded':
        return 'SMS OTP quota exceeded for this Firebase project. Try again later or use a Firebase test phone number.';
      case 'auth/unauthorized-domain':
        return 'This domain is not authorized in Firebase Console → Authentication → Settings → Authorized domains.';
      case 'auth/operation-not-allowed':
        return 'This sign-in method is not enabled in Firebase Authentication. Enable Email/Password or Phone in Firebase Console.';
      case 'auth/network-request-failed':
        return 'Network error while reaching Firebase Authentication. Check your internet connection.';
      case 'auth/invalid-api-key':
      case 'auth/configuration-not-found':
        return 'Firebase Web App configuration is invalid or incomplete. Check firebase-applet-config.json or VITE_FIREBASE_* env vars.';
      default:
        return `Authentication failed (${error.code}). Please try again.`;
    }
  }
  return error instanceof Error ? error.message : 'Unable to sign in. Please try again.';
}

export function normalizeContactInput(
  raw: string
): { contactType: 'email' | 'phone'; contactValue: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.includes('@')) {
    const emailLower = trimmed.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLower)) return null;
    return { contactType: 'email', contactValue: emailLower.slice(0, 160) };
  }
  const cleaned = trimmed.replace(/[\s()-]/g, '');
  let e164 = '';
  if (cleaned.startsWith('+')) {
    e164 = `+${cleaned.slice(1).replace(/\D/g, '')}`;
  } else {
    const digitsOnly = cleaned.replace(/\D/g, '').replace(/^0+/, '');
    if (digitsOnly.length === 10) {
      e164 = `+91${digitsOnly}`;
    } else if (digitsOnly.length >= 7 && digitsOnly.length <= 15) {
      e164 = `+${digitsOnly}`;
    }
  }
  if (!/^\+[1-9]\d{6,14}$/.test(e164)) return null;
  return { contactType: 'phone', contactValue: e164.slice(0, 24) };
}

export async function computeContactInviteId(
  contactType: 'email' | 'phone',
  contactValue: string
): Promise<string> {
  const normalized =
    contactType === 'email'
      ? `email:${contactValue.trim().toLowerCase()}`
      : `phone:${contactValue.trim()}`;
  const data = new TextEncoder().encode(normalized);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashHex = Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `inv_${hashHex}`;
}

export const STAFF_LOGIN_DOMAIN = 'staff.srkidney.in';

export function resolveStaffLoginIdentifier(
  raw: string
): { loginId: string; authEmail: string; isCustomId: boolean } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.includes('@')) {
    const emailLower = trimmed.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLower)) return null;
    return {
      loginId: emailLower.slice(0, 80),
      authEmail: emailLower.slice(0, 160),
      isCustomId: false,
    };
  }
  const cleanId = trimmed.toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,39}$/.test(cleanId)) return null;
  return {
    loginId: cleanId,
    authEmail: `${cleanId}@${STAFF_LOGIN_DOMAIN}`,
    isCustomId: true,
  };
}

export async function provisionStaffAuthAccount(
  authEmail: string,
  password: string,
  displayName: string
): Promise<{ uid: string }> {
  const secondaryAppName = 'odn-staff-provisioner';
  const existingSecondary = getApps().find((a) => a.name === secondaryAppName);
  const secondaryApp = existingSecondary || initializeApp(firebaseConfig, secondaryAppName);
  const secondaryAuth = getAuth(secondaryApp);

  try {
    const credential = await createUserWithEmailAndPassword(secondaryAuth, authEmail, password);
    if (displayName.trim()) {
      try {
        await updateProfile(credential.user, { displayName: displayName.trim().slice(0, 120) });
      } catch {
        // Non-fatal if displayName update fails
      }
    }
    return { uid: credential.user.uid };
  } finally {
    try {
      await signOut(secondaryAuth);
    } catch {
      // Ignore cleanup sign-out errors
    }
  }
}

export function generateSecureStaffCredentials(
  role: 'Unit Manager' | 'Accountant',
  fullName: string,
  unitCode?: string
): { loginId: string; password: string } {
  const prefix = role === 'Accountant' ? 'acc' : 'mgr';
  const nameToken = fullName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .split('.')[0]
    ?.slice(0, 10);
  const unitToken = (unitCode || 'odn')
    .toLowerCase()
    .replace('odn-unit-', '')
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 6);

  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const suffixNum = ((bytes[0] << 8) | bytes[1]) % 900 + 100;
  const loginId = [prefix, nameToken || unitToken || 'staff', String(suffixNum)]
    .join('-')
    .slice(0, 32);

  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghjkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$!';
  const all = upper + lower + digits;
  const passwordChars = [
    upper[bytes[2] % upper.length],
    lower[bytes[3] % lower.length],
    digits[bytes[4] % digits.length],
    symbols[bytes[5] % symbols.length],
    all[bytes[6] % all.length],
    all[bytes[7] % all.length],
    digits[bytes[8] % digits.length],
    lower[bytes[9] % lower.length],
    upper[bytes[10] % upper.length],
    digits[bytes[11] % digits.length],
  ];
  return {
    loginId,
    password: passwordChars.join(''),
  };
}

export interface CredentialDispatchChannelResult {
  attempted: boolean;
  sent: boolean;
  providerConfigured: boolean;
  message: string;
}

export interface CredentialDispatchResponse {
  email: CredentialDispatchChannelResult;
  sms: CredentialDispatchChannelResult;
}

export async function dispatchStaffCredentialsViaServer(payload: {
  staffName: string;
  role: 'Unit Manager' | 'Accountant';
  unitLabel: string;
  loginId: string;
  password: string;
  recipientEmail?: string;
  recipientPhone?: string;
}): Promise<CredentialDispatchResponse> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Admin session missing. Please sign in again.');
  }
  const idToken = await currentUser.getIdToken();
  const resp = await fetch('/api/staff/send-credentials', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as
    | (CredentialDispatchResponse & { error?: string })
    | { error?: string };

  if (!resp.ok) {
    throw new Error(
      ('error' in data && data.error) || 'Failed to dispatch staff credentials.'
    );
  }
  return data as CredentialDispatchResponse;
}

void testFirestoreConnection();
