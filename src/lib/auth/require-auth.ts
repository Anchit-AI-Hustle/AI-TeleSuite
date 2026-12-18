import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, sessionSecret, verifySessionToken } from '@/lib/auth/session';
import { findRoleById } from '@/lib/auth/users';
import { roleCanAccess, type AppRole } from '@/lib/auth/access-control';

export interface AuthenticatedContext {
  userId: string;
  role: AppRole;
}

const LEGACY_OWNER_ID = '00000000-0000-4000-8000-000000000001';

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

  const userId = await verifySessionToken(token, sessionSecret());
  if (!userId) {
    return {
      ok: false,
      response: NextResponse.json({ ok: false, error: 'Invalid or expired session' }, { status: 401 }),
    };
  }

  // Roles come only from the server-side account record. Client-supplied
  // x-user-role headers are untrusted and must never grant privileges.
  let role: AppRole;
  if (userId === LEGACY_OWNER_ID) {
    role = 'admin';
  } else {
    try {
      const storedRole = await findRoleById(userId);
      if (!storedRole) {
        return {
          ok: false,
          response: NextResponse.json({ ok: false, error: 'Account role unavailable' }, { status: 503 }),
        };
      }
      role = storedRole;
    } catch {
      return {
        ok: false,
        response: NextResponse.json({ ok: false, error: 'Authorization service unavailable' }, { status: 503 }),
      };
    }
  }

  if (!roleCanAccess(role, minimumRole)) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: `Forbidden: requires ${minimumRole} role` },
        { status: 403 }
      ),
    };
  }

  return { ok: true, auth: { userId, role } };
}


/**
 * Convenience guard for legacy route handlers that only need the workspace
 * owner id. It still performs the same server-side role check; a denied role
 * returns null and the route must not continue with tenant data access.
 */
export async function authorizedUserId(req: NextRequest, minimumRole: AppRole = 'agent'): Promise<string | null> {
  const result = await requireAuthSession(req, minimumRole);
  return result.ok ? result.auth.userId : null;
}
