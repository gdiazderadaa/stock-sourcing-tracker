import { prisma } from './prisma';
import crypto from 'crypto';

export async function verifySession(token: string) {
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!session || session.expiresAt < new Date()) {
    return null;
  }

  return session.user;
}

export async function getSessionFromRequest(req: any) {
  const token = req.cookies.session;
  if (!token) return null;

  return verifySession(token);
}
