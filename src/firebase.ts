export const FIREBASE_DEACTIVATED = true;
export const activeFirebaseProjectId = 'local-standalone';
export const isFirebaseConfigured = false;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export function mapFirebaseAuthError(error: unknown): string {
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
  const resp = await fetch('/api/staff/send-credentials', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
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

export type PasswordResetChannel = 'email' | 'sms';

export async function requestPasswordResetViaServer(payload: {
  identifier: string;
  channel: PasswordResetChannel;
}): Promise<{ message: string }> {
  const resp = await fetch('/api/auth/forgot-password', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as { message?: string; error?: string };
  if (!resp.ok) {
    throw new Error(data.error || 'Unable to process password reset request.');
  }
  return {
    message:
      data.message ||
      'If an active (non-terminated) account matches those details, a secure password reset link has been sent to its registered email or SMS.',
  };
}

export async function verifyPasswordResetTokenViaServer(
  token: string
): Promise<{ valid: boolean; channel: PasswordResetChannel }> {
  const resp = await fetch(`/api/auth/verify-reset-token?token=${encodeURIComponent(token)}`);
  const data = (await resp.json().catch(() => ({}))) as {
    valid?: boolean;
    channel?: PasswordResetChannel;
    error?: string;
  };
  if (!resp.ok || !data.valid) {
    throw new Error(data.error || 'This password reset link is invalid or has expired.');
  }
  return {
    valid: true,
    channel: data.channel === 'sms' ? 'sms' : 'email',
  };
}

export async function completePasswordResetViaServer(payload: {
  token: string;
  newPassword: string;
}): Promise<{ reset: boolean; message: string; uid?: string; passwordHash?: string }> {
  const resp = await fetch('/api/auth/complete-password-reset', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    reset?: boolean;
    message?: string;
    uid?: string;
    passwordHash?: string;
    error?: string;
  };
  if (!resp.ok || !data.reset) {
    throw new Error(data.error || 'Unable to update password. Please request a new reset link.');
  }
  return {
    reset: true,
    message: data.message || 'Password updated successfully. You can now sign in.',
    uid: data.uid,
    passwordHash: data.passwordHash,
  };
}
