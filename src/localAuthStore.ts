import {
  DialysisSessionRecord,
  PatientRegistration,
  PortalUserProfile,
  PreApprovedOperator,
  SignupRequestRecord,
} from './types';

export interface LocalAuthUser {
  uid: string;
  email: string | null;
  phoneNumber: string | null;
  displayName: string | null;
  emailVerified: boolean;
}

export interface LocalStoredAccount extends PortalUserProfile {
  passwordHash: string;
}

const SESSION_KEY = 'odn_local_session_v1';
const ACCOUNTS_KEY = 'odn_local_accounts_v1';
const SIGNUP_REQUESTS_KEY = 'odn_local_signup_requests_v1';
const PRE_APPROVALS_KEY = 'odn_local_pre_approvals_v1';
const PATIENTS_KEY = 'odn_local_patients_v1';
const DIALYSIS_SESSIONS_KEY = 'odn_local_dialysis_sessions_v1';

export async function sha256Hex(value: string): Promise<string> {
  const encoded = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function loadLocalSession(): LocalAuthUser | null {
  return readJson<LocalAuthUser | null>(SESSION_KEY, null);
}

export function saveLocalSession(user: LocalAuthUser | null): void {
  if (!user) {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      // Ignore
    }
    return;
  }
  writeJson(SESSION_KEY, user);
}

export function loadLocalAccounts(): LocalStoredAccount[] {
  return readJson<LocalStoredAccount[]>(ACCOUNTS_KEY, []);
}

export function saveLocalAccounts(accounts: LocalStoredAccount[]): void {
  writeJson(ACCOUNTS_KEY, accounts);
  void syncOperatorsWithServer(accounts);
}

export function hasAnyLocalAdminAccount(): boolean {
  return loadLocalAccounts().some((acc) => acc.role === 'Admin' && acc.unitApprovalStatus === 'Approved');
}

export function loadLocalSignupRequests(): SignupRequestRecord[] {
  return readJson<SignupRequestRecord[]>(SIGNUP_REQUESTS_KEY, []);
}

export function saveLocalSignupRequests(items: SignupRequestRecord[]): void {
  writeJson(SIGNUP_REQUESTS_KEY, items);
}

export function loadLocalPreApprovals(): PreApprovedOperator[] {
  return readJson<PreApprovedOperator[]>(PRE_APPROVALS_KEY, []);
}

export function saveLocalPreApprovals(items: PreApprovedOperator[]): void {
  writeJson(PRE_APPROVALS_KEY, items);
}

export function loadLocalPatients(): PatientRegistration[] {
  return readJson<PatientRegistration[]>(PATIENTS_KEY, []);
}

export function saveLocalPatients(items: PatientRegistration[]): void {
  writeJson(PATIENTS_KEY, items);
}

export function loadLocalDialysisSessions(): DialysisSessionRecord[] {
  return readJson<DialysisSessionRecord[]>(DIALYSIS_SESSIONS_KEY, []);
}

export function saveLocalDialysisSessions(items: DialysisSessionRecord[]): void {
  writeJson(DIALYSIS_SESSIONS_KEY, items);
}

export async function syncOperatorsWithServer(accounts: LocalStoredAccount[]): Promise<void> {
  try {
    await fetch('/api/local-auth/sync-operators', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        operators: accounts.map((a) => ({
          uid: a.uid,
          displayName: a.displayName,
          email: a.email,
          contactEmail: a.contactEmail,
          phoneNumber: a.phoneNumber,
          loginId: a.loginId,
          role: a.role,
          unitId: a.unitId,
          unitApprovalStatus: a.unitApprovalStatus,
          passwordHash: a.passwordHash,
        })),
      }),
    });
  } catch {
    // Non-fatal when offline
  }
}

export async function applyServerPasswordResetUpdates(): Promise<void> {
  try {
    const resp = await fetch('/api/local-auth/password-updates');
    if (!resp.ok) return;
    const data = (await resp.json()) as {
      updates?: Array<{ uid: string; passwordHash: string; updatedAt: string }>;
    };
    if (!Array.isArray(data.updates) || data.updates.length === 0) return;
    const accounts = loadLocalAccounts();
    let changed = false;
    const next = accounts.map((acc) => {
      const match = data.updates?.find((u) => u.uid === acc.uid);
      if (match && match.passwordHash !== acc.passwordHash) {
        changed = true;
        return { ...acc, passwordHash: match.passwordHash, updatedAt: match.updatedAt };
      }
      return acc;
    });
    if (changed) {
      writeJson(ACCOUNTS_KEY, next);
    }
  } catch {
    // Non-fatal
  }
}
