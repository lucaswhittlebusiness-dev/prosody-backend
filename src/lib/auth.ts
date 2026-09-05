import { NextRequest } from 'next/server';
import { jwtVerify } from 'jose';

/**
 * No fallback here on purpose. This used to default to the literal string
 * from Supabase's own quick-start docs when the env var was unset — meaning
 * a misconfigured deploy would silently accept a JWT anyone could forge
 * against that publicly-known secret, as any user id they chose. Missing
 * config should 500 every request, not open a hole.
 */
const JWT_SECRET = process.env.SUPABASE_JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error('SUPABASE_JWT_SECRET is not set — refusing to start.');
}
const secret = new TextEncoder().encode(JWT_SECRET);

export async function getUserIdFromToken(request: NextRequest): Promise<string | null> {
  try {
    const authHeader = request.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return null;
    }

    const token = authHeader.slice(7);
    const verified = await jwtVerify(token, secret);
    return verified.payload.sub as string;
  } catch {
    return null;
  }
}
