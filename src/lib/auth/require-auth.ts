import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, sessionSecret, verifySessionToken } from '@/lib/auth/session';

export type AppRole = 'admin' | 'manager' | 'agent';

export interface AuthenticatedContext {
  userId: string;
  role: AppRole;
}

const ROLE_RANK: Record<AppRole, number> = {
  agent: 1,
  manager: 2,
  admin: 3,
};

export async function requireAuthSession(
  req: NextRequest,
  minimumRole: AppRole = 'agent'
): Promise<{ ok: true; auth: AuthenticatedContext } | { ok: false; response: NextResponse }> {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) {
    return {
      ok: false,
      response: NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 }),
    };
  }

  const session = await verifySessionToken(token, sessionSecret());
  if (!session?.userId) {
    return {
      ok: false,
      response: NextResponse.json({ ok: false, error: 'Invalid or expired session' }, { status: 401 }),
    };
  }

  // Default role is 'admin' for primary workspace owner until multi-seat roles are assigned
  const roleHeader = req.headers.get('x-user-role')?.toLowerCase();
  const role: AppRole =
    roleHeader === 'agent' || roleHeader === 'manager' || roleHeader === 'admin'
      ? roleHeader
      : 'admin';

  if (ROLE_RANK[role] < ROLE_RANK[minimumRole]) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: `Forbidden: requires ${minimumRole} role` },
        { status: 403 }
      ),
    };
  }

  return { ok: true, auth: { userId: session.userId, role } };
}
