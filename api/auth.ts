import crypto from 'crypto';

async function handler(req: any, res: any) {
  const { action } = req.query;

  // Check authentication status
  if (action === 'check') {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return res.status(200).json({ authenticated: true, user: { email: process.env.ADMIN_EMAIL } });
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

    console.log('Login attempt for email:', email);
    console.log('Expected email:', process.env.ADMIN_EMAIL);
    console.log('Expected password:', process.env.ADMIN_PASSWORD);

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const validEmail = process.env.ADMIN_EMAIL || 'admin@example.com';
    const validPassword = process.env.ADMIN_PASSWORD || 'changeme';

    if (email !== validEmail || password !== validPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Simple token - just a random string
    const token = crypto.randomBytes(32).toString('hex');

    console.log('Login successful for:', email);

    return res.status(200).json({ success: true, token });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

export default handler;
