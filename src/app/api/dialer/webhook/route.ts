import { NextRequest, NextResponse } from 'next/server';
import { getCrmDb } from '@/lib/crm/db';
import { normalizeCrmPhone } from '@/lib/crm-phone';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Public webhook receiver for cloud dialer CDR events (Exotel, Knowlarity, Ozonetel,
 * Tata Tele, Ameyo, Twilio, or custom REST dialers).
 * Authenticates via dialerId + webhook_secret.
 */
export async function POST(req: NextRequest) {
  try {
    const dialerId = req.nextUrl.searchParams.get('dialerId')?.trim();
    const headerSecret = req.headers.get('x-webhook-secret')?.trim();
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const bodySecret = typeof body?.secret === 'string' ? body.secret.trim() : '';
    const secret = headerSecret || bodySecret;

    if (!dialerId || !secret || !body) {
      return NextResponse.json(
        { error: 'dialerId, webhook secret, and JSON payload are required.' },
        { status: 400 }
      );
    }

    const q = await getCrmDb();
    const dialers = await q`
      select * from ats_dialer_configs
      where id = ${dialerId} and webhook_secret = ${secret}
      limit 1
    `;
    const dialer = dialers[0];
    if (!dialer) {
      return NextResponse.json({ error: 'Invalid dialerId or webhook secret' }, { status: 401 });
    }

    const ownerId = String(dialer.owner_id);
    const rawPhone = String(
      body.customerPhone || body.customer_phone || body.From || body.To || body.phone || ''
    ).trim();
    const canonicalPhone = normalizeCrmPhone(rawPhone) || rawPhone;
    const agentName = String(
      body.agentName || body.agent_name || body.AgentName || body.agent || 'Dialer Agent'
    ).trim();
    const direction = String(body.direction || 'outbound').toLowerCase() === 'inbound' ? 'inbound' : 'outbound';
    const callStatus = String(body.callStatus || body.status || 'completed').toLowerCase();
    const disposition = String(body.disposition || body.Disposition || 'Completed').trim();
    const durationSeconds = Math.max(0, Number(body.durationSeconds || body.duration || body.DialCallDuration || 0) || 0);
    const recordingUrl = String(body.recordingUrl || body.recording_url || body.RecordingUrl || '').trim();
    const notes = String(body.notes || '').trim();
    const productHint = String(body.product || '').trim();

    if (!canonicalPhone) {
      return NextResponse.json({ error: 'Customer phone is missing from CDR payload' }, { status: 400 });
    }

    // Match CRM lead by canonical phone
    const matchedLeads = await q`
      select id, product, consent, stage
      from ats_crm_leads
      where owner_id = ${ownerId} and phone = ${canonicalPhone} and archived_at is null
      order by updated_at desc
      limit 1
    `;
    const matchedLead = matchedLeads[0] as
      | { id: string; product: string; consent: boolean; stage: string }
      | undefined;

    const resolvedProduct = productHint || matchedLead?.product || 'General';

    const insertedLogs = await q`
      insert into ats_call_logs (
        owner_id, lead_id, dialer_config_id, product, agent_name, customer_phone,
        direction, call_status, disposition, duration_seconds, recording_url, notes
      ) values (
        ${ownerId}, ${matchedLead?.id ?? null}, ${dialer.id}, ${resolvedProduct}, ${agentName},
        ${canonicalPhone}, ${direction}, ${callStatus}, ${disposition}, ${durationSeconds},
        ${recordingUrl}, ${notes}
      )
      returning id
    `;

    await q`update ats_dialer_configs set last_heartbeat_at = now(), updated_at = now() where id = ${dialer.id}`;

    if (matchedLead) {
      await q`
        insert into ats_crm_events (owner_id, lead_id, kind, detail)
        values (
          ${ownerId}, ${matchedLead.id}, 'dialer_webhook_cdr',
          ${JSON.stringify({
            agentName,
            disposition,
            durationSeconds,
            callStatus,
            recordingUrl: recordingUrl || undefined,
          })}::jsonb
        )
      `;

      if (disposition.toLowerCase().includes('dnc') || disposition.toLowerCase().includes('do not call')) {
        await q`
          update ats_crm_leads set consent = false, stage = 'opted-out', updated_at = now()
          where owner_id = ${ownerId} and id = ${matchedLead.id}
        `;
      } else if (disposition === 'Sale Completed') {
        await q`
          update ats_crm_leads set stage = 'won', updated_at = now()
          where owner_id = ${ownerId} and id = ${matchedLead.id} and consent
        `;
      } else if (['Callback Requested', 'Follow-up Required', 'Interested'].includes(disposition)) {
        await q`
          update ats_crm_leads set stage = 'follow-up', updated_at = now()
          where owner_id = ${ownerId} and id = ${matchedLead.id} and consent
        `;
      }
    }

    // If a recording URL was pushed, queue an automation job for Call Intelligence
    let queuedJobId: string | null = null;
    if (recordingUrl.startsWith('http://') || recordingUrl.startsWith('https://')) {
      const extId = String(body.callId || body.CallSid || insertedLogs[0]?.id || recordingUrl);
      const jobRows = await q`
        insert into ats_automation_jobs (
          owner_id, external_file_id, file_name, audio_url, caller_phone, agent_name,
          product, status, matched_lead_id
        ) values (
          ${ownerId}, ${extId}, ${`dialer_${extId}.mp3`}, ${recordingUrl},
          ${canonicalPhone}, ${agentName}, ${resolvedProduct}, 'queued', ${matchedLead?.id ?? null}
        )
        returning id
      `;
      queuedJobId = jobRows[0]?.id ? String(jobRows[0].id) : null;
    }

    return NextResponse.json({
      ok: true,
      callLogId: insertedLogs[0]?.id,
      matchedLeadId: matchedLead?.id || null,
      queuedJobId,
    });
  } catch (err) {
    console.error('POST /api/dialer/webhook failed:', err);
    return NextResponse.json({ error: 'Dialer webhook processing failed' }, { status: 500 });
  }
}
