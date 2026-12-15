import 'dotenv/config';
import crypto from 'crypto';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import type { Request, Response } from 'express';
import nodemailer from 'nodemailer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface LocalServerOperator {
  uid: string;
  displayName: string;
  email?: string;
  contactEmail?: string;
  phoneNumber?: string;
  loginId?: string;
  role: 'Admin' | 'Unit Manager' | 'Accountant';
  unitId: string;
  unitApprovalStatus: 'Approved' | 'Pending' | 'Terminated';
  passwordHash: string;
  updatedAt: string;
}

interface LocalResetTokenRecord {
  uid: string;
  channel: 'email' | 'sms';
  expiresAtMs: number;
  used: boolean;
  createdAt: string;
  usedAt?: string;
}

const localOperatorsByUid = new Map<string, LocalServerOperator>();
const localResetTokensByHash = new Map<string, LocalResetTokenRecord>();
const pendingPasswordUpdates = new Map<
  string,
  { uid: string; passwordHash: string; updatedAt: string }
>();

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizePhoneForDispatch(raw: string): string | null {
  const cleaned = raw.trim().replace(/[\s()-]/g, '');
  if (!cleaned) return null;
  let e164 = '';
  if (cleaned.startsWith('+')) {
    e164 = `+${cleaned.slice(1).replace(/\D/g, '')}`;
  } else {
    const digits = cleaned.replace(/\D/g, '').replace(/^0+/, '');
    if (digits.length === 10) {
      e164 = `+91${digits}`;
    } else if (digits.length >= 7 && digits.length <= 15) {
      e164 = `+${digits}`;
    }
  }
  return /^\+[1-9]\d{6,14}$/.test(e164) ? e164 : null;
}

async function dispatchEmailCredentials(params: {
  recipientEmail: string;
  staffName: string;
  role: string;
  unitLabel: string;
  loginId: string;
  password: string;
  portalUrl: string;
}): Promise<{ attempted: boolean; sent: boolean; providerConfigured: boolean; message: string }> {
  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  const smtpFrom = process.env.SMTP_FROM?.trim() || smtpUser || 'no-reply@srkidney.in';
  const resendApiKey = process.env.RESEND_API_KEY?.trim();

  const subject = `SR Kidney Care Login Credentials (${params.role})`;
  const textBody = [
    `Hello ${params.staffName},`,
    '',
    `Your ${params.role} login credentials for SR Kidney Care Dialysis Network (${params.unitLabel}) are ready:`,
    `Portal Role: ${params.role}`,
    `Assigned Unit: ${params.unitLabel}`,
    `Login ID: ${params.loginId}`,
    `Password: ${params.password}`,
    params.portalUrl ? `Login URL: ${params.portalUrl}` : '',
    '',
    'Please keep these credentials confidential.',
  ]
    .filter(Boolean)
    .join('\n');

  const htmlBody = `
    <div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#0f172a">
      <h2 style="margin:0 0 8px;color:#0f4c81">SR Kidney Care Dialysis Network</h2>
      <p style="margin:0 0 16px;font-size:14px">Hello <strong>${escapeHtml(params.staffName)}</strong>,</p>
      <p style="margin:0 0 12px;font-size:14px">Your <strong>${escapeHtml(params.role)}</strong> login account for <strong>${escapeHtml(params.unitLabel)}</strong> has been created by Admin:</p>
      <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:14px;font-size:14px">
        <p style="margin:0 0 6px"><strong>Portal Role:</strong> ${escapeHtml(params.role)}</p>
        <p style="margin:0 0 6px"><strong>Assigned Unit:</strong> ${escapeHtml(params.unitLabel)}</p>
        <p style="margin:0 0 6px"><strong>Staff Login ID:</strong> <code>${escapeHtml(params.loginId)}</code></p>
        <p style="margin:0"><strong>Password:</strong> <code>${escapeHtml(params.password)}</code></p>
      </div>
      ${
        params.portalUrl
          ? `<p style="margin:16px 0 0;font-size:13px">Login Portal: <a href="${escapeHtml(params.portalUrl)}">${escapeHtml(params.portalUrl)}</a></p>`
          : ''
      }
    </div>
  `;

  if (smtpHost && smtpUser && smtpPass) {
    try {
      const port = Number(process.env.SMTP_PORT || '587');
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port,
        secure: port === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });
      await transporter.sendMail({
        from: smtpFrom,
        to: params.recipientEmail,
        subject,
        text: textBody,
        html: htmlBody,
      });
      return {
        attempted: true,
        sent: true,
        providerConfigured: true,
        message: `Credentials emailed to ${params.recipientEmail}.`,
      };
    } catch (error) {
      return {
        attempted: true,
        sent: false,
        providerConfigured: true,
        message: error instanceof Error ? error.message : 'SMTP email dispatch failed.',
      };
    }
  }

  if (resendApiKey) {
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: process.env.SMTP_FROM?.trim() || 'SR Kidney Care <onboarding@resend.dev>',
          to: [params.recipientEmail],
          subject,
          text: textBody,
          html: htmlBody,
        }),
      });
      if (!resp.ok) {
        const errText = await resp.text();
        return {
          attempted: true,
          sent: false,
          providerConfigured: true,
          message: `Email gateway error (${resp.status}): ${errText.slice(0, 120)}`,
        };
      }
      return {
        attempted: true,
        sent: true,
        providerConfigured: true,
        message: `Credentials emailed to ${params.recipientEmail}.`,
      };
    } catch (error) {
      return {
        attempted: true,
        sent: false,
        providerConfigured: true,
        message: error instanceof Error ? error.message : 'Email gateway request failed.',
      };
    }
  }

  return {
    attempted: false,
    sent: false,
    providerConfigured: false,
    message:
      'Server email gateway not configured (set SMTP_HOST/SMTP_USER/SMTP_PASS or RESEND_API_KEY in Secrets). Use Send via Email App or Copy below.',
  };
}

async function dispatchSmsCredentials(params: {
  recipientPhone: string;
  staffName: string;
  role: string;
  unitLabel: string;
  loginId: string;
  password: string;
  portalUrl: string;
}): Promise<{ attempted: boolean; sent: boolean; providerConfigured: boolean; message: string }> {
  const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const twilioToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const twilioFrom = process.env.TWILIO_FROM_NUMBER?.trim();
  const fast2SmsKey = process.env.FAST2SMS_API_KEY?.trim();

  const smsText = [
    `SR Kidney Care (${params.role} - ${params.unitLabel})`,
    `Hi ${params.staffName},`,
    `Login ID: ${params.loginId}`,
    `Password: ${params.password}`,
    params.portalUrl ? `Portal: ${params.portalUrl}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  if (twilioSid && twilioToken && twilioFrom) {
    try {
      const formBody = new URLSearchParams({
        To: params.recipientPhone,
        From: twilioFrom,
        Body: smsText,
      });
      const basicAuth = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
      const resp = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basicAuth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: formBody.toString(),
        }
      );
      if (!resp.ok) {
        const errText = await resp.text();
        return {
          attempted: true,
          sent: false,
          providerConfigured: true,
          message: `SMS gateway error (${resp.status}): ${errText.slice(0, 120)}`,
        };
      }
      return {
        attempted: true,
        sent: true,
        providerConfigured: true,
        message: `Credentials SMS sent to ${params.recipientPhone}.`,
      };
    } catch (error) {
      return {
        attempted: true,
        sent: false,
        providerConfigured: true,
        message: error instanceof Error ? error.message : 'SMS gateway request failed.',
      };
    }
  }

  if (fast2SmsKey) {
    try {
      const indianNumber = params.recipientPhone.replace(/^\+91/, '').replace(/\D/g, '');
      const resp = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          authorization: fast2SmsKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          route: 'q',
          message: smsText,
          numbers: indianNumber,
        }),
      });
      if (!resp.ok) {
        const errText = await resp.text();
        return {
          attempted: true,
          sent: false,
          providerConfigured: true,
          message: `Fast2SMS error (${resp.status}): ${errText.slice(0, 120)}`,
        };
      }
      return {
        attempted: true,
        sent: true,
        providerConfigured: true,
        message: `Credentials SMS sent to ${params.recipientPhone}.`,
      };
    } catch (error) {
      return {
        attempted: true,
        sent: false,
        providerConfigured: true,
        message: error instanceof Error ? error.message : 'Fast2SMS request failed.',
      };
    }
  }

  return {
    attempted: false,
    sent: false,
    providerConfigured: false,
    message:
      'Server SMS gateway not configured (set TWILIO_* or FAST2SMS_API_KEY in Secrets). Use Send via SMS App or Copy below.',
  };
}

const NEUTRAL_RESET_MESSAGE =
  'If an active (non-terminated) account matches those details, a secure password reset link has been sent to its registered email or SMS.';
const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;
const RESET_WINDOW_MS = 10 * 60 * 1000;
const resetIdentifierHits = new Map<string, number[]>();
const resetIpHits = new Map<string, number[]>();

function isEmailGatewayConfigured(): boolean {
  return Boolean(
    (process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim()) ||
      process.env.RESEND_API_KEY?.trim()
  );
}

function isSmsGatewayConfigured(): boolean {
  return Boolean(
    (process.env.TWILIO_ACCOUNT_SID?.trim() &&
      process.env.TWILIO_AUTH_TOKEN?.trim() &&
      process.env.TWILIO_FROM_NUMBER?.trim()) ||
      process.env.FAST2SMS_API_KEY?.trim()
  );
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  const firstForwarded = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === 'string'
    ? forwarded.split(',')[0]
    : '';
  return (firstForwarded || req.ip || req.socket.remoteAddress || 'unknown').trim().slice(0, 64);
}

function recordHitWithinLimit(
  store: Map<string, number[]>,
  key: string,
  maxHits: number
): boolean {
  const now = Date.now();
  const cutoff = now - RESET_WINDOW_MS;
  if (store.size > 1000) {
    for (const [k, timestamps] of store.entries()) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) store.delete(k);
      else store.set(k, fresh);
    }
  }
  const existing = (store.get(key) || []).filter((ts) => ts > cutoff);
  if (existing.length >= maxHits) {
    store.set(key, existing);
    return false;
  }
  existing.push(now);
  store.set(key, existing);
  return true;
}

function checkResetRateLimit(ip: string, identifierKey?: string): boolean {
  const ipOk = recordHitWithinLimit(resetIpHits, `ip:${ip}`, 15);
  if (!ipOk) return false;
  if (identifierKey) {
    return recordHitWithinLimit(resetIdentifierHits, `id:${identifierKey}`, 5);
  }
  return true;
}

function resolveResetBaseOrigin(req: Request): string | null {
  const configuredUrl = process.env.APP_URL?.trim();
  if (configuredUrl && configuredUrl !== 'MY_APP_URL') {
    try {
      const parsed = new URL(configuredUrl);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // Fallback to validated request host header
    }
  }

  const forwardedHostRaw = req.get('x-forwarded-host') || req.get('host') || '';
  const candidateHost = forwardedHostRaw.split(',')[0]?.trim() || '';
  if (!/^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(candidateHost)) {
    return null;
  }
  const protoHeader = (req.get('x-forwarded-proto') || '').split(',')[0]?.trim().toLowerCase();
  const protocol =
    protoHeader === 'http' || protoHeader === 'https'
      ? protoHeader
      : candidateHost.startsWith('localhost') || candidateHost.startsWith('127.0.0.1')
      ? 'http'
      : 'https';
  return `${protocol}://${candidateHost}`;
}

async function dispatchPasswordResetEmail(params: {
  recipientEmail: string;
  staffName: string;
  resetUrl: string;
}): Promise<{ sent: boolean; error?: string }> {
  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  const smtpFrom = process.env.SMTP_FROM?.trim() || smtpUser || 'no-reply@srkidney.in';
  const resendApiKey = process.env.RESEND_API_KEY?.trim();

  const subject = 'SR Kidney Care Password Reset Link';
  const textBody = [
    `Hello ${params.staffName},`,
    '',
    'We received a request to reset your SR Kidney Care Dialysis Network password.',
    `Reset Password Link (valid for 15 minutes): ${params.resetUrl}`,
    '',
    'If you did not request this, you can safely ignore this message.',
  ].join('\n');

  const htmlBody = `
    <div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#0f172a">
      <h2 style="margin:0 0 8px;color:#0f4c81">SR Kidney Care Dialysis Network</h2>
      <p style="margin:0 0 14px;font-size:14px">Hello <strong>${escapeHtml(params.staffName)}</strong>,</p>
      <p style="margin:0 0 16px;font-size:14px">Use the secure button below to set a new portal password. This single-use link expires in <strong>15 minutes</strong>.</p>
      <p style="margin:0 0 18px">
        <a href="${escapeHtml(params.resetUrl)}" style="display:inline-block;background:#0f4c81;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 20px;border-radius:10px">Reset Portal Password</a>
      </p>
      <p style="margin:0 0 8px;font-size:12px;color:#475569">Or open this link directly:</p>
      <p style="margin:0;font-size:12px;word-break:break-all;color:#0f172a">${escapeHtml(params.resetUrl)}</p>
    </div>
  `;

  if (smtpHost && smtpUser && smtpPass) {
    try {
      const port = Number(process.env.SMTP_PORT || '587');
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port,
        secure: port === 465,
        auth: { user: smtpUser, pass: smtpPass },
      });
      await transporter.sendMail({
        from: smtpFrom,
        to: params.recipientEmail,
        subject,
        text: textBody,
        html: htmlBody,
      });
      return { sent: true };
    } catch (error) {
      return {
        sent: false,
        error: error instanceof Error ? error.message : 'SMTP reset email failed.',
      };
    }
  }

  if (resendApiKey) {
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: process.env.SMTP_FROM?.trim() || 'SR Kidney Care <onboarding@resend.dev>',
          to: [params.recipientEmail],
          subject,
          text: textBody,
          html: htmlBody,
        }),
      });
      if (!resp.ok) {
        return { sent: false, error: `Resend HTTP ${resp.status}` };
      }
      return { sent: true };
    } catch (error) {
      return {
        sent: false,
        error: error instanceof Error ? error.message : 'Resend reset email failed.',
      };
    }
  }

  return { sent: false, error: 'Email gateway unconfigured.' };
}

async function dispatchPasswordResetSms(params: {
  recipientPhone: string;
  staffName: string;
  resetUrl: string;
}): Promise<{ sent: boolean; error?: string }> {
  const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const twilioToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const twilioFrom = process.env.TWILIO_FROM_NUMBER?.trim();
  const fast2SmsKey = process.env.FAST2SMS_API_KEY?.trim();

  const smsText = `SR Kidney Care: Hi ${params.staffName}, reset your password within 15 min: ${params.resetUrl}`;

  if (twilioSid && twilioToken && twilioFrom) {
    try {
      const formBody = new URLSearchParams({
        To: params.recipientPhone,
        From: twilioFrom,
        Body: smsText,
      });
      const basicAuth = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
      const resp = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basicAuth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: formBody.toString(),
        }
      );
      if (!resp.ok) {
        return { sent: false, error: `Twilio HTTP ${resp.status}` };
      }
      return { sent: true };
    } catch (error) {
      return {
        sent: false,
        error: error instanceof Error ? error.message : 'Twilio SMS reset failed.',
      };
    }
  }

  if (fast2SmsKey) {
    try {
      const indianNumber = params.recipientPhone.replace(/^\+91/, '').replace(/\D/g, '');
      const resp = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          authorization: fast2SmsKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          route: 'q',
          message: smsText,
          numbers: indianNumber,
        }),
      });
      if (!resp.ok) {
        return { sent: false, error: `Fast2SMS HTTP ${resp.status}` };
      }
      return { sent: true };
    } catch (error) {
      return {
        sent: false,
        error: error instanceof Error ? error.message : 'Fast2SMS reset failed.',
      };
    }
  }

  return { sent: false, error: 'SMS gateway unconfigured.' };
}

function findLocalOperatorForReset(rawIdentifier: string): {
  uid: string;
  displayName: string;
  isTerminated: boolean;
  targetEmail: string | null;
  targetPhone: string | null;
} | null {
  const trimmed = rawIdentifier.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  const normalizedPhone = normalizePhoneForDispatch(trimmed);

  let matched: LocalServerOperator | undefined;
  for (const op of localOperatorsByUid.values()) {
    if (
      (op.loginId && op.loginId.toLowerCase() === lower) ||
      (op.contactEmail && op.contactEmail.toLowerCase() === lower) ||
      (op.email && op.email.toLowerCase() === lower) ||
      (normalizedPhone && op.phoneNumber && normalizePhoneForDispatch(op.phoneNumber) === normalizedPhone)
    ) {
      matched = op;
      break;
    }
  }
  if (!matched) return null;

  const isDeliverableEmail = (candidate?: string): string | null => {
    if (!candidate) return null;
    const clean = candidate.trim().toLowerCase();
    if (!clean || clean.endsWith('@staff.srkidney.in')) return null;
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) ? clean : null;
  };

  return {
    uid: matched.uid,
    displayName: matched.displayName || 'Staff Member',
    isTerminated: matched.unitApprovalStatus === 'Terminated',
    targetEmail: isDeliverableEmail(matched.contactEmail) || isDeliverableEmail(matched.email),
    targetPhone: matched.phoneNumber ? normalizePhoneForDispatch(matched.phoneNumber) : null,
  };
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '64kb' }));

  app.post('/api/local-auth/sync-operators', (req: Request, res: Response) => {
    const body = (req.body || {}) as { operators?: unknown[] };
    if (!Array.isArray(body.operators)) {
      res.status(400).json({ error: 'Invalid operators payload.' });
      return;
    }
    localOperatorsByUid.clear();
    for (const raw of body.operators) {
      if (!raw || typeof raw !== 'object') continue;
      const op = raw as Record<string, unknown>;
      const uid = typeof op.uid === 'string' ? op.uid.trim() : '';
      const displayName = typeof op.displayName === 'string' ? op.displayName.trim() : '';
      const role =
        op.role === 'Admin' || op.role === 'Unit Manager' || op.role === 'Accountant'
          ? op.role
          : null;
      const unitApprovalStatus =
        op.unitApprovalStatus === 'Terminated' || op.unitApprovalStatus === 'Pending'
          ? op.unitApprovalStatus
          : 'Approved';
      if (!uid || !role) continue;
      localOperatorsByUid.set(uid, {
        uid,
        displayName: displayName || 'Operator',
        email: typeof op.email === 'string' ? op.email : undefined,
        contactEmail: typeof op.contactEmail === 'string' ? op.contactEmail : undefined,
        phoneNumber: typeof op.phoneNumber === 'string' ? op.phoneNumber : undefined,
        loginId: typeof op.loginId === 'string' ? op.loginId : undefined,
        role,
        unitId: typeof op.unitId === 'string' ? op.unitId : '',
        unitApprovalStatus,
        passwordHash: typeof op.passwordHash === 'string' ? op.passwordHash : '',
        updatedAt: new Date().toISOString(),
      });
    }
    res.json({ synced: localOperatorsByUid.size });
  });

  app.get('/api/local-auth/password-updates', (_req: Request, res: Response) => {
    res.json({ updates: Array.from(pendingPasswordUpdates.values()) });
  });

  app.post('/api/staff/send-credentials', async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const staffName = typeof body.staffName === 'string' ? body.staffName.trim().slice(0, 120) : '';
    const role =
      body.role === 'Unit Manager' || body.role === 'Accountant' ? body.role : '';
    const unitLabel = typeof body.unitLabel === 'string' ? body.unitLabel.trim().slice(0, 140) : '';
    const loginId = typeof body.loginId === 'string' ? body.loginId.trim().slice(0, 80) : '';
    const password = typeof body.password === 'string' ? body.password.slice(0, 128) : '';
    const recipientEmailRaw =
      typeof body.recipientEmail === 'string' ? body.recipientEmail.trim().toLowerCase() : '';
    const recipientPhoneRaw =
      typeof body.recipientPhone === 'string' ? body.recipientPhone.trim() : '';

    if (!staffName || !role || !unitLabel || !loginId || !password) {
      res.status(400).json({ error: 'Missing required credential delivery fields.' });
      return;
    }

    const validEmail =
      recipientEmailRaw && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmailRaw)
        ? recipientEmailRaw.slice(0, 160)
        : '';
    const validPhone = recipientPhoneRaw ? normalizePhoneForDispatch(recipientPhoneRaw) : null;

    if (!validEmail && !validPhone) {
      res.status(400).json({
        error: 'Provide a valid recipient email address or mobile number.',
      });
      return;
    }

    const portalUrl = (process.env.APP_URL || '').trim();

    const [emailResult, smsResult] = await Promise.all([
      validEmail
        ? dispatchEmailCredentials({
            recipientEmail: validEmail,
            staffName,
            role,
            unitLabel,
            loginId,
            password,
            portalUrl,
          })
        : Promise.resolve({
            attempted: false,
            sent: false,
            providerConfigured: isEmailGatewayConfigured(),
            message: 'No recipient email provided.',
          }),
      validPhone
        ? dispatchSmsCredentials({
            recipientPhone: validPhone,
            staffName,
            role,
            unitLabel,
            loginId,
            password,
            portalUrl,
          })
        : Promise.resolve({
            attempted: false,
            sent: false,
            providerConfigured: isSmsGatewayConfigured(),
            message: 'No recipient mobile number provided.',
          }),
    ]);

    res.json({
      email: emailResult,
      sms: smsResult,
    });
  });

  app.post('/api/auth/forgot-password', async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const identifier =
      typeof body.identifier === 'string' ? body.identifier.trim().slice(0, 160) : '';
    const channel = body.channel === 'sms' ? 'sms' : body.channel === 'email' ? 'email' : null;

    if (!identifier || !channel) {
      res.status(400).json({
        error: 'Enter your Staff Login ID, Email, or Mobile Number and select Email or SMS.',
      });
      return;
    }

    const clientIp = getClientIp(req);
    if (!checkResetRateLimit(clientIp, identifier.toLowerCase())) {
      res.status(429).json({
        error: 'Too many password reset attempts. Please wait a few minutes and try again.',
      });
      return;
    }

    const hasCustomEmail = isEmailGatewayConfigured();
    const hasSms = isSmsGatewayConfigured();

    if (channel === 'sms' && !hasSms) {
      res.status(503).json({
        error:
          'SMS password reset gateway is not configured on the server (set TWILIO_* or FAST2SMS_API_KEY). Try Email or ask your Admin.',
      });
      return;
    }

    if (channel === 'email' && !hasCustomEmail) {
      res.status(503).json({
        error:
          'Email password reset gateway is not configured on the server (set SMTP_* or RESEND_API_KEY). Ask your Admin.',
      });
      return;
    }

    const baseOrigin = resolveResetBaseOrigin(req);
    if (!baseOrigin) {
      res.status(400).json({ error: 'Unable to determine a valid application origin.' });
      return;
    }

    const operator = findLocalOperatorForReset(identifier);
    if (!operator || operator.isTerminated) {
      res.json({ message: NEUTRAL_RESET_MESSAGE });
      return;
    }

    if (channel === 'sms') {
      if (!operator.targetPhone) {
        res.json({ message: NEUTRAL_RESET_MESSAGE });
        return;
      }
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      localResetTokensByHash.set(tokenHash, {
        uid: operator.uid,
        channel: 'sms',
        expiresAtMs: Date.now() + RESET_TOKEN_TTL_MS,
        used: false,
        createdAt: new Date().toISOString(),
      });
      await dispatchPasswordResetSms({
        recipientPhone: operator.targetPhone,
        staffName: operator.displayName,
        resetUrl: `${baseOrigin}/?resetToken=${rawToken}`,
      });
      res.json({ message: NEUTRAL_RESET_MESSAGE });
      return;
    }

    if (!operator.targetEmail) {
      res.json({ message: NEUTRAL_RESET_MESSAGE });
      return;
    }
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    localResetTokensByHash.set(tokenHash, {
      uid: operator.uid,
      channel: 'email',
      expiresAtMs: Date.now() + RESET_TOKEN_TTL_MS,
      used: false,
      createdAt: new Date().toISOString(),
    });
    await dispatchPasswordResetEmail({
      recipientEmail: operator.targetEmail,
      staffName: operator.displayName,
      resetUrl: `${baseOrigin}/?resetToken=${rawToken}`,
    });
    res.json({ message: NEUTRAL_RESET_MESSAGE });
  });

  app.get('/api/auth/verify-reset-token', (req: Request, res: Response) => {
    const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    if (!/^[a-f0-9]{64}$/.test(token)) {
      res.status(400).json({ error: 'This password reset link is invalid or malformed.' });
      return;
    }

    const clientIp = getClientIp(req);
    if (!checkResetRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Too many verification attempts. Please wait a few minutes and try again.',
      });
      return;
    }

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const tokenData = localResetTokensByHash.get(tokenHash);
    if (!tokenData || tokenData.used || tokenData.expiresAtMs <= Date.now()) {
      res.status(400).json({ error: 'This password reset link is invalid, expired, or used.' });
      return;
    }

    const operator = localOperatorsByUid.get(tokenData.uid);
    if (!operator || operator.unitApprovalStatus === 'Terminated') {
      tokenData.used = true;
      tokenData.usedAt = new Date().toISOString();
      res.status(403).json({
        error:
          'This staff account has been terminated by the Admin and cannot reset its password.',
      });
      return;
    }

    res.json({ valid: true, channel: tokenData.channel });
  });

  app.post('/api/auth/complete-password-reset', (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

    if (!/^[a-f0-9]{64}$/.test(token)) {
      res.status(400).json({ error: 'Invalid or missing password reset token.' });
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 6 and 128 characters long.' });
      return;
    }

    const clientIp = getClientIp(req);
    if (!checkResetRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Too many password reset attempts. Please wait a few minutes and try again.',
      });
      return;
    }

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const tokenData = localResetTokensByHash.get(tokenHash);
    if (!tokenData || tokenData.used || tokenData.expiresAtMs <= Date.now()) {
      res.status(400).json({
        error: 'This password reset link is invalid, expired, or has already been used.',
      });
      return;
    }

    const operator = localOperatorsByUid.get(tokenData.uid);
    if (!operator || operator.unitApprovalStatus === 'Terminated') {
      tokenData.used = true;
      tokenData.usedAt = new Date().toISOString();
      res.status(403).json({
        error:
          'This staff account has been terminated by the Admin and cannot reset its password.',
      });
      return;
    }

    tokenData.used = true;
    tokenData.usedAt = new Date().toISOString();
    const passwordHash = crypto.createHash('sha256').update(newPassword).digest('hex');
    const updatedAt = new Date().toISOString();
    operator.passwordHash = passwordHash;
    operator.updatedAt = updatedAt;
    pendingPasswordUpdates.set(operator.uid, { uid: operator.uid, passwordHash, updatedAt });

    res.json({
      reset: true,
      uid: operator.uid,
      passwordHash,
      message: 'Password updated successfully. You can now sign in with your new password.',
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
