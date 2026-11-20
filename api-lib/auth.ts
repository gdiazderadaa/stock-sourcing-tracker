import crypto from 'crypto';

export type UserRole = 'admin' | 'viewer';

export interface SessionUser {
  email: string;
  role: UserRole;
}

// Tokens expire after 30 days
const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const getSecret = () =>
  process.env.AUTH_SECRET || process.env.ADMIN_PASSWORD || 'dev-insecure-secret';

const sign = (data: string) =>
  crypto.createHmac('sha256', getSecret()).update(data).digest('base64url');

export function createSessionToken(user: SessionUser): string {
  const payload = Buffer.from(
    JSON.stringify({ ...user, exp: Date.now() + TOKEN_TTL_MS }),
  ).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function verifySessionToken(token: string): SessionUser | null {
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;

  const expected = Buffer.from(sign(payload));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !crypto.timingSafeEqual(expected, received)) {
    return null;
  }

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (!data.exp || data.exp < Date.now()) return null;
    if (data.role !== 'admin' && data.role !== 'viewer') return null;
    return { email: data.email, role: data.role };
  } catch {
    return null;
  }
}

export async function getSessionFromRequest(req: any): Promise<SessionUser | null> {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return verifySessionToken(authHeader.slice(7));
  }
  return null;
}

// Returns the session user, or sends 401/403 and returns null.
// Use for endpoints (or methods) that only admins may access.
export async function requireAdmin(req: any, res: any): Promise<SessionUser | null> {
  const user = await getSessionFromRequest(req);
  if (!user) {
    res.status(401).json({ error: 'Unauthorized' });
    return null;
  }
  if (user.role !== 'admin') {
    res.status(403).json({ error: 'Forbidden' });
    return null;
  }
  return user;
}
