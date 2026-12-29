import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';

export interface VerifiedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

export interface AuthedRequest extends Request {
  user?: VerifiedUser;
}

interface JwkKey {
  kid: string;
  n: string;
  e: string;
  kty: string;
  alg?: string;
}

let cachedProjectId = '';
let cachedJwks: { keys: JwkKey[]; expiresAt: number } | null = null;

function getFirebaseProjectId(): string {
  if (cachedProjectId) return cachedProjectId;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      if (typeof cfg.projectId === 'string' && cfg.projectId.trim()) {
        cachedProjectId = cfg.projectId.trim();
        return cachedProjectId;
      }
    }
  } catch {
    // ignore read failure
  }
  return process.env.FIREBASE_PROJECT_ID || '';
}

export function getAdminEmail(): string {
  return (process.env.ADMIN_EMAIL || 'wandyakaronald0@gmail.com').trim().toLowerCase();
}

async function fetchGoogleJwks(): Promise<JwkKey[]> {
  if (cachedJwks && Date.now() < cachedJwks.expiresAt) {
    return cachedJwks.keys;
  }
  const resp = await fetch(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Failed to fetch Firebase public keys');
  }
  const data = (await resp.json()) as { keys: JwkKey[] };
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const ttlSec = maxAgeMatch ? Math.min(Number(maxAgeMatch[1]), 3600) : 1800;
  cachedJwks = {
    keys: data.keys || [],
    expiresAt: Date.now() + ttlSec * 1000,
  };
  return cachedJwks.keys;
}

function base64UrlToBuffer(str: string): Buffer {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedUser | null> {
  const projectId = getFirebaseProjectId();
  if (!projectId) return null;

  const parts = idToken.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;

  try {
    const header = JSON.parse(base64UrlToBuffer(headerB64).toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;

    const payload = JSON.parse(base64UrlToBuffer(payloadB64).toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== projectId ||
      payload.iss !== `https://securetoken.google.com/${projectId}` ||
      !payload.sub ||
      !payload.exp ||
      payload.exp < nowSec - 60 ||
      (payload.iat && payload.iat > nowSec + 300)
    ) {
      return null;
    }

    const keys = await fetchGoogleJwks();
    const jwk = keys.find((k) => k.kid === header.kid);
    if (!jwk) return null;

    const publicKey = crypto.createPublicKey({
      key: jwk as unknown as crypto.JsonWebKey,
      format: 'jwk',
    });

    const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
    const signature = base64UrlToBuffer(sigB64);

    const verified = crypto.verify('RSA-SHA256', signingInput, publicKey, signature);
    if (!verified) return null;

    return {
      uid: payload.sub,
      email: (payload.email || '').toLowerCase(),
      emailVerified: Boolean(payload.email_verified),
      name: payload.name,
    };
  } catch {
    return null;
  }
}

export async function optionalAuth(
  req: AuthedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      const user = await verifyFirebaseIdToken(token);
      if (user) {
        req.user = user;
      }
    }
  }
  next();
}

export async function requireAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const user = await verifyFirebaseIdToken(token);
  if (!user) {
    res.status(401).json({ error: 'Invalid or expired sign-in session.' });
    return;
  }
  req.user = user;
  next();
}

export async function requireAdmin(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Admin sign-in required.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const user = await verifyFirebaseIdToken(token);
  if (!user) {
    res.status(401).json({ error: 'Invalid or expired sign-in session.' });
    return;
  }
  const adminEmail = getAdminEmail();
  if (!user.emailVerified || user.email !== adminEmail) {
    res.status(403).json({
      error: 'Administrator access denied. Sign in with the authorized store administrator account.',
    });
    return;
  }
  req.user = user;
  next();
}
