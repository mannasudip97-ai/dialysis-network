import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import type { Request, Response } from 'express';
import nodemailer from 'nodemailer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

interface DecodedFirebaseToken {
  aud?: string;
  iss?: string;
  sub?: string;
  exp?: number;
  iat?: number;
  email?: string;
  email_verified?: boolean;
}

interface CertCache {
  certs: Record<string, string>;
  expiresAtMs: number;
}

let cachedCerts: CertCache | null = null;

function readFirebaseProjectConfig(): { projectId: string; databaseId: string } {
  const envProjectId = process.env.VITE_FIREBASE_PROJECT_ID?.trim();
  const envDbId = process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID?.trim();
  if (envProjectId) {
    return { projectId: envProjectId, databaseId: envDbId || '(default)' };
  }
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    return {
      projectId: (parsed.projectId || '').trim(),
      databaseId: (parsed.firestoreDatabaseId || '(default)').trim() || '(default)',
    };
  } catch {
    return { projectId: '', databaseId: '(default)' };
  }
}

function decodeBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4;
  const padded = pad ? normalized + '='.repeat(4 - pad) : normalized;
  return Buffer.from(padded, 'base64');
}

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && now < cachedCerts.expiresAtMs) {
    return cachedCerts.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Unable to fetch Firebase verification certificates.');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = {
    certs,
    expiresAtMs: now + Math.max(60, maxAgeSec) * 1000,
  };
  return certs;
}

async function verifyAdminFirebaseToken(idToken: string): Promise<DecodedFirebaseToken> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid Firebase ID token format.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(decodeBase64Url(headerB64).toString('utf-8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf-8')) as DecodedFirebaseToken;

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token signature algorithm.');
  }

  const { projectId, databaseId } = readFirebaseProjectConfig();
  if (!projectId) {
    throw new Error('Firebase project configuration is missing on server.');
  }

  const certs = await getFirebasePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Token signing key not recognized.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const isSignatureValid = verifier.verify(certPem, decodeBase64Url(sigB64));
  if (!isSignatureValid) {
    throw new Error('Invalid Firebase ID token signature.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== projectId) {
    throw new Error('Token audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Token issuer mismatch.');
  }
  if (typeof payload.sub !== 'string' || !payload.sub) {
    throw new Error('Token subject missing.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Firebase session expired. Please refresh and try again.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Token issued-at timestamp invalid.');
  }

  const isBootstrapOwner =
    payload.email?.toLowerCase() === 'manna.sudip97@gmail.com' &&
    payload.email_verified === true;

  if (!isBootstrapOwner) {
    const adminDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(databaseId)}/documents/admins/${encodeURIComponent(
      payload.sub
    )}`;
    const adminResp = await fetch(adminDocUrl, {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (!adminResp.ok) {
      throw new Error('Admin privileges required to dispatch staff credentials.');
    }
  }

  return payload;
}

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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '32kb' }));

  app.post('/api/staff/send-credentials', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      res.status(401).json({ error: 'Missing Authorization Bearer token.' });
      return;
    }

    try {
      await verifyAdminFirebaseToken(token);
    } catch (error) {
      res.status(403).json({
        error: error instanceof Error ? error.message : 'Admin verification failed.',
      });
      return;
    }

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
            providerConfigured: Boolean(
              (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) ||
                process.env.RESEND_API_KEY
            ),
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
            providerConfigured: Boolean(
              (process.env.TWILIO_ACCOUNT_SID &&
                process.env.TWILIO_AUTH_TOKEN &&
                process.env.TWILIO_FROM_NUMBER) ||
                process.env.FAST2SMS_API_KEY
            ),
            message: 'No recipient mobile number provided.',
          }),
    ]);

    res.json({
      email: emailResult,
      sms: smsResult,
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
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
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
