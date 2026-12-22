import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { optionalTimestamp } from '@/lib/api/fields';
import { getCrmDb } from '@/lib/crm/db';
import { requireAuthSession } from '@/lib/auth/require-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = await requireAuthSession(req, 'agent');
  if (!auth.ok) return auth.response;

  try {
    const q = await getCrmDb();
    const campaigns = await q`
      select * from ats_campaigns
      where owner_id = ${auth.auth.userId}::uuid
      order by updated_at desc
      limit 100
    `;
    return NextResponse.json({ ok: true, campaigns });
  } catch {
    return NextResponse.json({ ok: false, error: 'Campaigns database unavailable' }, { status: 503 });
  }
}

const createCampaignSchema = z.object({
  name: z.string().trim().min(1).max(160),
  product: z.string().trim().min(1).max(100),
  cohort: z.string().trim().min(1).max(120).default('General'),
  channel: z.enum(['call', 'whatsapp', 'email', 'sms']).default('whatsapp'),
  objective: z.string().trim().max(400).default(''),
  offerCode: z.string().trim().max(80).default(''),
  frequencyCap24h: z.number().int().min(1).max(10).default(2),
  scheduledAt: optionalTimestamp,
});

export async function POST(req: NextRequest) {
  const auth = await requireAuthSession(req, 'agent');
  if (!auth.ok) return auth.response;

  const parsed = createCampaignSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues.map((i) => i.message).join('; ') },
      { status: 400 }
    );
  }

  const d = parsed.data;
  try {
    const q = await getCrmDb();
    const rows = await q`
      insert into ats_campaigns (
        owner_id, name, product, cohort, channel, objective, offer_code, frequency_cap_24h, scheduled_at
      ) values (
        ${auth.auth.userId}::uuid, ${d.name}, ${d.product}, ${d.cohort}, ${d.channel},
        ${d.objective}, ${d.offerCode}, ${d.frequencyCap24h}, ${d.scheduledAt}
      )
      returning *
    `;
    return NextResponse.json({ ok: true, campaign: rows[0] }, { status: 201 });
  } catch {
    return NextResponse.json({ ok: false, error: 'Failed to create campaign' }, { status: 503 });
  }
}

const patchCampaignSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(['draft', 'active', 'paused', 'completed']),
});

export async function PATCH(req: NextRequest) {
  const auth = await requireAuthSession(req, 'agent');
  if (!auth.ok) return auth.response;

  const parsed = patchCampaignSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid campaign status update' }, { status: 400 });
  }

  try {
    const q = await getCrmDb();
    const rows = await q`
      update ats_campaigns
      set status = ${parsed.data.status}, updated_at = now()
      where owner_id = ${auth.auth.userId}::uuid and id = ${parsed.data.id}
      returning id
    `;
    if (!rows.length) return NextResponse.json({ ok: false, error: 'Campaign not found' }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: 'Failed to update campaign' }, { status: 503 });
  }
}
