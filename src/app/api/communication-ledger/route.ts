import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { isUuid } from '@/lib/api/fields';
import { getCrmDb } from '@/lib/crm/db';
import { requireAuthSession } from '@/lib/auth/require-auth';
import { evaluateOutreachEligibility } from '@/lib/compliance/consent-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = await requireAuthSession(req, 'agent');
  if (!auth.ok) return auth.response;

  const leadId = req.nextUrl.searchParams.get('leadId');
  if (leadId && !isUuid(leadId)) {
    return NextResponse.json({ ok: false, error: 'Invalid contact identifier' }, { status: 400 });
  }
  try {
    const q = await getCrmDb();
    const entries = leadId
      ? await q`
          select * from ats_communication_ledger
          where owner_id = ${auth.auth.userId}::uuid and lead_id = ${leadId}
          order by created_at desc
          limit 100
        `
      : await q`
          select * from ats_communication_ledger
          where owner_id = ${auth.auth.userId}::uuid
          order by created_at desc
          limit 200
        `;
    return NextResponse.json({ ok: true, entries });
  } catch {
    return NextResponse.json({ ok: false, error: 'Communication ledger unavailable' }, { status: 503 });
  }
}

const createEntrySchema = z.object({
  leadId: z.string().uuid(),
  campaignId: z.string().uuid().optional().nullable(),
  product: z.string().trim().min(1).max(100),
  channel: z.enum(['call', 'whatsapp', 'email', 'sms']),
  purpose: z.string().trim().min(1).max(80).default('follow_up'),
  bodyPreview: z.string().trim().min(1).max(1000),
  approvalStatus: z.enum(['pending_review', 'approved', 'rejected']).default('pending_review'),
});

export async function POST(req: NextRequest) {
  const auth = await requireAuthSession(req, 'agent');
  if (!auth.ok) return auth.response;

  const parsed = createEntrySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues.map((i) => i.message).join('; ') },
      { status: 400 }
    );
  }

  const d = parsed.data;
  try {
    const q = await getCrmDb();
    const leads = (await q`
      select id, consent, stage from ats_crm_leads
      where owner_id = ${auth.auth.userId}::uuid and id = ${d.leadId}
      limit 1
    `) as Array<{ id: string; consent: boolean; stage: string }>;

    if (!leads.length) {
      return NextResponse.json({ ok: false, error: 'Lead not found' }, { status: 404 });
    }

    if (d.campaignId) {
      const campaigns = await q`select id from ats_campaigns where owner_id = ${auth.auth.userId}::uuid and id = ${d.campaignId}`;
      if (!campaigns.length) {
        return NextResponse.json({ ok: false, error: 'Campaign not found' }, { status: 404 });
      }
    }

    const recentRows = (await q`
      select count(*)::int as cnt from ats_communication_ledger
      where owner_id = ${auth.auth.userId}::uuid
        and lead_id = ${d.leadId}
        and created_at >= now() - interval '24 hours'
    `) as Array<{ cnt: number }>;

    const eligibility = evaluateOutreachEligibility({
      channel: d.channel,
      profile: {
        consent: Boolean(leads[0].consent),
        stage: String(leads[0].stage),
        recentContactsLast24h: Number(recentRows[0]?.cnt || 0),
      },
      enforceCallingWindow: false,
    });

    if (!eligibility.allowed) {
      return NextResponse.json(
        { ok: false, error: eligibility.reasons.join(' ') },
        { status: 400 }
      );
    }

    const contentHash = crypto
      .createHash('sha256')
      .update(`${d.channel}:${d.product}:${d.bodyPreview}`)
      .digest('hex')
      .slice(0, 16);

    const rows = await q`
      insert into ats_communication_ledger (
        owner_id, lead_id, campaign_id, product, channel, purpose, content_hash, body_preview, approval_status
      ) values (
        ${auth.auth.userId}::uuid, ${d.leadId}, ${d.campaignId ?? null}, ${d.product},
        ${d.channel}, ${d.purpose}, ${contentHash}, ${d.bodyPreview}, ${d.approvalStatus}
      )
      returning *
    `;
    return NextResponse.json({ ok: true, entry: rows[0] }, { status: 201 });
  } catch {
    return NextResponse.json({ ok: false, error: 'Failed to record communication entry' }, { status: 503 });
  }
}
