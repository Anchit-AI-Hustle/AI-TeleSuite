import { NextRequest, NextResponse } from 'next/server';
import { getCrmDb } from '@/lib/crm/db';
import { SESSION_COOKIE, sessionSecret, verifySessionToken } from '@/lib/auth/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const reply = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

function sanitizeDbError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  // Strip any accidental connection string credentials while preserving SQL/schema error details
  return msg.replace(/postgres(?:ql)?:\/\/[^\s]+/gi, '[database-url]').slice(0, 220);
}

export async function GET(req: NextRequest) {
  const owner = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value, sessionSecret());
  if (!owner) return reply({ error: 'Sign in required' }, 401);

  const product = req.nextUrl.searchParams.get('product') || null;
  const days = Number(req.nextUrl.searchParams.get('days') || 30);
  if (![1, 7, 30, 90, 365].includes(days)) {
    return reply({ error: 'Unsupported date range' }, 400);
  }

  try {
    const q = await getCrmDb();
    const since = new Date(Date.now() - days * 86400000).toISOString();
    const results = await Promise.allSettled([
      q`select count(*)::int total,count(*) filter(where consent and stage not in ('won','lost','opted-out'))::int consented_open,count(*) filter(where not consent or stage='opted-out')::int suppressed,count(*) filter(where stage='won')::int won,count(*) filter(where stage='lost')::int lost,count(*) filter(where created_at>=${since}::timestamptz)::int new_leads from ats_crm_leads where owner_id=${owner} and archived_at is null and (${product}::text is null or product=${product})`,
      q`select agent_name,count(*)::int calls,count(*) filter(where call_status in ('connected','completed') and duration_seconds>0)::int connected,count(*) filter(where call_status='no-answer')::int unanswered,count(*) filter(where call_status='busy')::int busy,count(*) filter(where call_status='failed')::int failed,count(*) filter(where disposition='Sale Completed')::int reported_sales,count(*) filter(where disposition='Callback Requested')::int callbacks,count(distinct lead_id)::int distinct_leads,coalesce(sum(duration_seconds),0)::bigint duration_seconds,count(*) filter(where recording_url<>'')::int recordings from ats_call_logs where owner_id=${owner} and created_at>=${since}::timestamptz and (${product}::text is null or product=${product}) group by agent_name order by calls desc`,
      q`select call_status,count(*)::int count from ats_call_logs where owner_id=${owner} and created_at>=${since}::timestamptz and (${product}::text is null or product=${product}) group by call_status order by count desc`,
      q`select to_char(created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') day,count(*)::int calls,count(*) filter(where call_status in ('connected','completed') and duration_seconds>0)::int connected,count(*) filter(where disposition='Sale Completed')::int reported_sales from ats_call_logs where owner_id=${owner} and created_at>=${since}::timestamptz and (${product}::text is null or product=${product}) group by 1 order by 1 desc`,
    ]);

    const sections = ['leads', 'agents', 'statuses', 'days'] as const;
    const unavailable: string[] = [];
    const sectionErrors: Record<string, string> = {};

    results.forEach((result, i) => {
      if (result.status === 'rejected') {
        const name = sections[i];
        unavailable.push(name);
        const detail = sanitizeDbError(result.reason);
        sectionErrors[name] = detail;
        console.error(`[Telecalling MIS] Section "${name}" query failed:`, detail);
      }
    });

    const rows = (i: number) => {
      const result = results[i];
      return result.status === 'fulfilled' ? result.value : null;
    };

    if (unavailable.length === sections.length) {
      return reply(
        {
          error: 'All MIS queries failed. Check CRM database configuration and schema.',
          sectionErrors,
        },
        503
      );
    }

    return reply({
      leads: rows(0)?.[0] ?? null,
      agents: rows(1) ?? [],
      statuses: rows(2) ?? [],
      days: rows(3) ?? [],
      unavailable,
      ...(unavailable.length > 0 ? { sectionErrors } : {}),
      since,
      asOf: new Date().toISOString(),
    });
  } catch (err) {
    const detail = sanitizeDbError(err);
    console.error('[Telecalling MIS] Database connection/initialization failed:', detail);
    return reply(
      {
        error: `MIS data unavailable: ${detail}`,
      },
      503
    );
  }
}
