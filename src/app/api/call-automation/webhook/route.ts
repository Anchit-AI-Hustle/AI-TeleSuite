import { NextRequest, NextResponse } from 'next/server';
import { isUuid } from '@/lib/api/fields';
import { getCrmDb } from '@/lib/crm/db';
import { parseDialerFeedPayload } from '@/lib/automation/drive-parser';
import { processSingleRecordingJob } from '@/app/api/call-automation/route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const sourceId = req.nextUrl.searchParams.get('sourceId');
  const secret =
    req.headers.get('x-webhook-secret') || req.nextUrl.searchParams.get('secret') || '';

  if (!sourceId || !secret) {
    return NextResponse.json({ error: 'sourceId and secret are required' }, { status: 401 });
  }

  if (!isUuid(sourceId)) {
    return NextResponse.json({ error: 'Invalid webhook source or secret' }, { status: 403 });
  }

  try {
    const q = await getCrmDb();
    const rows = await q`
      select * from ats_ingestion_sources
      where id=${sourceId} and webhook_secret=${secret} and status='active'
      limit 1
    `;
    const source = rows[0];
    if (!source) {
      return NextResponse.json({ error: 'Invalid webhook source or secret' }, { status: 403 });
    }

    const body = await req.json().catch(() => null);
    const recordings = parseDialerFeedPayload(body);
    if (recordings.length === 0) {
      return NextResponse.json(
        { error: 'No valid recording URLs found in webhook payload' },
        { status: 400 }
      );
    }

    const results = [];
    for (const rec of recordings.slice(0, 10)) {
      const r = await processSingleRecordingJob({
        q,
        ownerId: String(source.owner_id),
        sourceId: String(source.id),
        product: String(source.product),
        recording: rec,
        autoScore: Boolean(source.auto_score),
        autoCreateTask: Boolean(source.auto_create_task),
      });
      results.push(r);
    }

    await q`update ats_ingestion_sources set last_synced_at=now(), updated_at=now() where id=${source.id}`;

    return NextResponse.json({
      ok: true,
      received: recordings.length,
      results,
    });
  } catch {
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 503 });
  }
}
