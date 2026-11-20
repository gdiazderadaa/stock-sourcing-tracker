import { createSessionToken, getSessionFromRequest } from '../api-lib/auth.js';
import type { UserRole } from '../api-lib/auth.js';

async function handler(req: any, res: any) {
  const { action } = req.query;

  // Check authentication status
  if (action === 'check') {
    const user = await getSessionFromRequest(req);
    if (user) {
      return res.status(200).json({ authenticated: true, user });
    }
    return res.status(401).json({ authenticated: false });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (action === 'logout') {
    return res.status(200).json({ success: true });
  }

  // Default action: login
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const adminEmail = process.env.ADMIN_EMAIL || 'admin@example.com';
    const adminPassword = process.env.ADMIN_PASSWORD || 'changeme';
    const resellerEmail = process.env.RESELLER_EMAIL;
    const resellerPassword = process.env.RESELLER_PASSWORD;

    let role: UserRole | null = null;
    if (email === adminEmail && password === adminPassword) {
      role = 'admin';
    } else if (
      resellerEmail &&
      resellerPassword &&
      email === resellerEmail &&
      password === resellerPassword
    ) {
      role = 'viewer';
    }

    if (!role) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = createSessionToken({ email, role });

    console.log(`Login successful for ${email} as ${role}`);

    return res.status(200).json({ success: true, token, user: { email, role } });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

export default handler;
