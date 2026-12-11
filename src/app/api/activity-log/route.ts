import { NextRequest, NextResponse } from 'next/server';
import { clientKey, rateLimit, rateLimited } from '@/lib/rate-limit';
import { getCrmDb } from '@/lib/crm/db';
import { requireAuthSession } from '@/lib/auth/require-auth';
import type { ActivityLogEntry } from '@/types';

export async function GET(req: NextRequest) {
  const _rl = rateLimit(clientKey(req, 'activity-log'), 60, 60_000);
  if (!_rl.ok) return rateLimited(_rl.retryAfter);

  const authResult = await requireAuthSession(req, 'agent');
  if (!authResult.ok) return authResult.response;

  try {
    const q = await getCrmDb();
    const rows = (await q`
      select id, agent_name, module, product, details, created_at
      from ats_activity_logs
      where owner_id = ${authResult.auth.userId}::uuid
      order by created_at desc
      limit 100
    `) as Array<Record<string, unknown>>;

    const activities: ActivityLogEntry[] = rows.map((r) => ({
      id: String(r.id),
      timestamp: r.created_at ? new Date(String(r.created_at)).toISOString() : new Date().toISOString(),
      agentName: r.agent_name ? String(r.agent_name) : undefined,
      module: String(r.module),
      product: String(r.product || 'General'),
      details: (r.details ?? {}) as ActivityLogEntry['details'],
    }));

    return NextResponse.json({ ok: true, activities });
  } catch (err) {
    console.error('GET /api/activity-log failed:', err);
    return NextResponse.json({ ok: false, error: 'Failed to load activity logs' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authResult = await requireAuthSession(req, 'agent');
  if (!authResult.ok) return authResult.response;

  try {
    const body = await req.json();
    const entries: ActivityLogEntry[] = Array.isArray(body?.entries)
      ? body.entries
      : body?.id && body?.module
        ? [body]
        : [];

    if (entries.length === 0) {
      return NextResponse.json({ ok: false, error: 'No activity entries provided' }, { status: 400 });
    }

    const q = await getCrmDb();
    for (const entry of entries) {
      const saved = await q`
        insert into ats_activity_logs (
          id, owner_id, agent_name, module, product, details, created_at
        ) values (
          ${String(entry.id)},
          ${authResult.auth.userId}::uuid,
          ${String(entry.agentName || '')},
          ${String(entry.module)},
          ${String(entry.product || 'General')},
          ${JSON.stringify(entry.details ?? {})}::jsonb,
          ${entry.timestamp ? new Date(entry.timestamp).toISOString() : new Date().toISOString()}::timestamptz
        )
        on conflict (id) do update set
          details = excluded.details
        where ats_activity_logs.owner_id = excluded.owner_id
        returning id
      `;
      if (!saved.length) return NextResponse.json({ok:false,error:'Activity record ownership conflict'},{status:409});
    }

    return NextResponse.json({ ok: true, count: entries.length });
  } catch (err) {
    console.error('POST /api/activity-log failed:', err);
    return NextResponse.json({ ok: false, error: 'Failed to save activity log' }, { status: 500 });
  }
}
