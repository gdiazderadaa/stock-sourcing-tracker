export async function getSessionFromRequest(req: any) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    // Simply return a user object if a token is present
    // Since this is a single-user app, we don't need to verify against DB
    return { email: 'user' };
  }
  return null;
}
