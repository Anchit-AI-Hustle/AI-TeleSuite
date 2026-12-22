import { after, NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { getCrmDb } from '@/lib/crm/db';
import { normalizeCrmPhone } from '@/lib/crm-phone';
import { normalizeProductIdentity } from '@/lib/products/catalog';
import { isUuid } from '@/lib/api/fields';
import { isDoNotCall, isFollowUp, resolveCallStatus, resolveDisposition } from '@/lib/compliance/disposition';
import { isSafePublicHttpsUrl } from '@/lib/security/public-url';
import { processSingleRecordingJob } from '@/app/api/call-automation/route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 180;

function stringValue(...values: unknown[]): string {
  // Phone numbers and call ids arrive as JSON numbers from some providers.
  const value = values.find((item) => (typeof item === 'string' && item.trim()) || Number.isFinite(item));
  return value === undefined ? '' : String(value).trim();
}

function normaliseStatus(value: string): string {
  const status = value.toLowerCase().replace(/[ _-]+/g, '');
  if (['ringing', 'initiated', 'queued', 'dialing'].includes(status)) return 'ringing';
  if (['connected', 'answered', 'inprogress', 'incall'].includes(status)) return 'connected';
  if (['missed', 'noanswer', 'unanswered'].includes(status)) return 'missed';
  if (status === 'busy') return 'busy';
  if (['failed', 'cancelled', 'canceled', 'rejected'].includes(status)) return 'failed';
  return 'completed';
}

function parseStartedAt(body: Record<string, unknown>): Date {
  const raw = stringValue(body.startedAt, body.startTime, body.start_time, body.StartTime, body.DateCreated, body.createdAt, body.timestamp);
  const parsed = raw ? new Date(raw) : new Date();
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function safeRecordingUrl(value: string): string {
  return isSafePublicHttpsUrl(value) ? new URL(value).toString() : '';
}

type ExistingCall = {
  id: string; external_call_id: string; automation_job_id: string | null;
  lead_id: string | null; product: string; agent_name: string; call_status: string; disposition: string;
};

export async function POST(req: NextRequest) {
  try {
    const dialerId = req.nextUrl.searchParams.get('dialerId')?.trim();
    const headerSecret = req.headers.get('x-webhook-secret')?.trim();
    const rawBody = await req.text();
    let body: Record<string, unknown> | null = null;
    try {
      const parsed = JSON.parse(rawBody);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) body = parsed as Record<string, unknown>;
    } catch {
      const form = new URLSearchParams(rawBody);
      const values = Object.fromEntries(form.entries());
      body = Object.keys(values).length ? values : null;
    }
    if (!dialerId || !body) {
      return NextResponse.json({ error: 'dialerId and a JSON or form-encoded payload are required.' }, { status: 400 });
    }

    if (!isUuid(dialerId)) {
      return NextResponse.json({ error: 'Unknown dialer configuration' }, { status: 401 });
    }

    const customField = stringValue(body.CustomField, body.customField);
    let customMetadata: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(customField);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) customMetadata = parsed as Record<string, unknown>;
    } catch {
      // Non-JSON provider custom fields are allowed; they simply cannot carry
      // the signed local call-attempt ID.
    }
    const customClientCallId = stringValue(customMetadata.c, customMetadata.clientCallId);
    const bodySecret = typeof body.secret === 'string' ? body.secret.trim() : '';
    const querySecret = req.nextUrl.searchParams.get('secret')?.trim() || '';
    const callToken = req.nextUrl.searchParams.get('callToken')?.trim() || '';
    const suppliedSecret = headerSecret || bodySecret || querySecret;

    const q = await getCrmDb();
    const dialers = await q`
      select * from ats_dialer_configs
      where id = ${dialerId}
      limit 1
    `;
    const dialer = dialers[0];
    if (!dialer) {
      return NextResponse.json({ error: 'Unknown dialer configuration' }, { status: 401 });
    }

    const storedSecret = String(dialer.webhook_secret || '');
    const validStaticSecret = Boolean(suppliedSecret && storedSecret && suppliedSecret === storedSecret);
    let validCallToken = false;
    if (!validStaticSecret && callToken && customClientCallId && storedSecret) {
      const expectedToken = crypto.createHmac('sha256', storedSecret).update(customClientCallId).digest('hex');
      const expectedBuffer = Buffer.from(expectedToken);
      const suppliedBuffer = Buffer.from(callToken);
      validCallToken = expectedBuffer.length === suppliedBuffer.length && crypto.timingSafeEqual(expectedBuffer, suppliedBuffer);
    }
    if (!validStaticSecret && !validCallToken) {
      return NextResponse.json({ error: 'Invalid dialer webhook authentication' }, { status: 401 });
    }

    const clientCallId = stringValue(body.clientCallId, body.client_call_id, customClientCallId);
    const localCallRows = clientCallId ? await q`
      select agent_name, product, lead_id
      from ats_call_logs
      where owner_id=${String(dialer.owner_id)} and external_call_id=${clientCallId}
      limit 1
    ` : [];
    const localCall = localCallRows[0] as { agent_name?: string; product?: string; lead_id?: string | null } | undefined;

    const rawDirection = stringValue(body.direction, body.Direction, body.callDirection, body.CallDirection).toLowerCase();
    const direction = rawDirection === 'in' || rawDirection.includes('inbound') || rawDirection.includes('incoming') ? 'inbound' : 'outbound';
    const explicitCustomerPhone = stringValue(
      body.customerPhone, body.customer_phone, body.customerNumber, body.CustomerNumber, body.phone, body.customer
    );
    const fromPhone = stringValue(body.From, body.from);
    const toPhone = stringValue(body.To, body.to);
    const fromCanonical = fromPhone ? normalizeCrmPhone(fromPhone) : '';
    const toCanonical = toPhone ? normalizeCrmPhone(toPhone) : '';
    const configuredCallerId = normalizeCrmPhone(stringValue(
      dialer.caller_id, body.CallerId, body.callerId, body.virtual_number, body.virtualNumber
    ));
    // Providers disagree on whether From or To is the customer leg. Prefer
    // explicit customer fields, then compare the provider's caller ID, and
    // only then fall back to direction-specific conventions.
    const rawPhone = explicitCustomerPhone ||
      (configuredCallerId && fromCanonical === configuredCallerId ? toPhone : '') ||
      (configuredCallerId && toCanonical === configuredCallerId ? fromPhone : '') ||
      (direction === 'inbound' ? fromPhone || toPhone : toPhone || fromPhone);
    const canonicalPhone = normalizeCrmPhone(rawPhone);
    const reportedAgent = stringValue(body.agentName, body.agent_name, body.AgentName, body.agent) || String(localCall?.agent_name || '');
    let agentName = reportedAgent || 'Dialer Agent';
    let callStatus = normaliseStatus(stringValue(body.callStatus, body.status, body.CallStatus));
    const reportedDisposition = stringValue(body.disposition, body.Disposition);
    const fallbackDisposition = stringValue(body.hangupCause, body.HangupCause) || 'Completed';
    let disposition = reportedDisposition || fallbackDisposition;
    const durationSeconds = Math.max(0, Math.min(86400, Number(body.durationSeconds || body.duration_seconds || body.duration || body.DialCallDuration || body.Duration || body.ConversationDuration || 0) || 0));
    const recordingUrl = safeRecordingUrl(stringValue(body.recordingUrl, body.recording_url, body.RecordingUrl, body.RecordingURL, body.recording));
    const notes = stringValue(body.notes, body.summary).slice(0, 2000);
    const productHint = stringValue(body.product, body.productName);
    const startedAt = parseStartedAt(body);

    if (!canonicalPhone) {
      return NextResponse.json({ error: 'A valid customer phone number is required in the CDR payload.' }, { status: 400 });
    }

    const matchedLeads = await q`
      select id, product, consent, stage
      from ats_crm_leads
      where owner_id = ${String(dialer.owner_id)}
        and phone = ${canonicalPhone}
        and archived_at is null
      order by updated_at desc
      limit 25
    `;
    const leadCandidates = matchedLeads as Array<{ id: string; product: string; consent: boolean; stage: string }>;
    const productKey = normalizeProductIdentity(productHint);
    let matchedLead = (productKey
      ? leadCandidates.find((lead) => normalizeProductIdentity(lead.product) === productKey)
      : undefined) || leadCandidates[0];
    let resolvedProduct = matchedLead?.product || productHint || 'General';

    const providerCallId = stringValue(body.callId, body.CallSid, body.call_id, body.call_sid, body.uuid, body.id);
    const stableCallId = clientCallId || providerCallId || crypto.createHash('sha256')
      .update([dialer.id, canonicalPhone, agentName, startedAt.toISOString()].join('|'))
      .digest('hex');
    let externalCallId = stableCallId.slice(0, 160);

    const existingRows = await q`
      select id, external_call_id, automation_job_id, lead_id, product, agent_name, call_status, disposition
      from ats_call_logs
      where owner_id = ${String(dialer.owner_id)}
        and (
          external_call_id = ${externalCallId}
          or (${providerCallId} <> '' and provider_call_id = ${providerCallId})
        )
      order by created_at asc limit 1
    `;
    let existing = existingRows[0] as ExistingCall | undefined;

    // Some providers do not echo the clientCallId. Correlate their first
    // webhook to the recent pending attempt using the phone and agent while
    // preserving our local ID for the agent's eventual wrap-up.
    if (!existing && providerCallId && !clientCallId) {
      const pendingRows = await q`
        select id, external_call_id, automation_job_id, lead_id, product, agent_name, call_status, disposition
        from ats_call_logs
        where owner_id = ${String(dialer.owner_id)}
          and customer_phone = ${canonicalPhone}
          and (${agentName} = 'Dialer Agent' or agent_name = ${agentName})
          and call_status in ('ringing','connected')
          and created_at >= now() - interval '15 minutes'
        order by created_at desc limit 1
      `;
      const pending = pendingRows[0] as ExistingCall | undefined;
      if (pending) {
        existing = pending;
        externalCallId = pending.external_call_id;
      }
    }

    if (existing) {
      // What we already know about this call beats a guess from the phone number.
      const linkedId = existing.lead_id;
      if (!productKey && linkedId) {
        matchedLead = leadCandidates.find((lead) => lead.id === linkedId) || matchedLead;
      }
      resolvedProduct = matchedLead?.product || productHint || existing.product || 'General';
      agentName = reportedAgent || existing.agent_name || agentName;
      callStatus = resolveCallStatus(existing.call_status, callStatus);
      disposition = resolveDisposition(existing.disposition, reportedDisposition, fallbackDisposition);
    }

    let callLogId: string;
    if (existing) {
      const updated = await q`
        update ats_call_logs set
          provider_call_id = case when ${providerCallId} <> '' then ${providerCallId} else provider_call_id end,
          lead_id = coalesce(${matchedLead?.id ?? null}, lead_id),
          dialer_config_id = ${dialer.id},
          product = ${resolvedProduct},
          agent_name = ${agentName},
          customer_phone = ${canonicalPhone},
          phone = ${canonicalPhone},
          direction = ${direction},
          call_status = ${callStatus},
          disposition = ${disposition},
          duration_seconds = greatest(duration_seconds, ${durationSeconds}),
          recording_url = case when ${recordingUrl} <> '' then ${recordingUrl} else recording_url end,
          notes = case when ${notes} <> '' then ${notes} else notes end,
          started_at = least(started_at, ${startedAt.toISOString()}::timestamptz)
        where owner_id = ${String(dialer.owner_id)} and id = ${existing.id}
        returning id
      `;
      callLogId = String(updated[0]?.id || existing.id);
    } else {
      const inserted = await q`
        insert into ats_call_logs (
          owner_id, external_call_id, provider_call_id, lead_id, dialer_config_id, product, agent_name,
          customer_phone, phone, direction, call_status, disposition, duration_seconds,
          recording_url, notes, started_at
        ) values (
          ${String(dialer.owner_id)}, ${externalCallId}, ${providerCallId}, ${matchedLead?.id ?? null},
          ${dialer.id}, ${resolvedProduct}, ${agentName}, ${canonicalPhone}, ${canonicalPhone},
          ${direction}, ${callStatus}, ${disposition}, ${durationSeconds},
          ${recordingUrl}, ${notes}, ${startedAt.toISOString()}
        )
        returning id
      `;
      callLogId = String(inserted[0].id);
    }

    await q`update ats_dialer_configs set last_heartbeat_at = now(), updated_at = now() where id = ${dialer.id}`;

    if (matchedLead) {
      // One event per call and status, so provider retries do not repeat it.
      await q`
        insert into ats_crm_events (owner_id, lead_id, kind, detail)
        select ${String(dialer.owner_id)}::uuid, ${matchedLead.id}::uuid, 'dialer_webhook_cdr',
          ${JSON.stringify({externalCallId, agentName, disposition, durationSeconds, callStatus, recordingAvailable: !!recordingUrl})}::jsonb
        where not exists (
          select 1 from ats_crm_events
          where owner_id = ${String(dialer.owner_id)}::uuid and lead_id = ${matchedLead.id}::uuid
            and kind = 'dialer_webhook_cdr'
            and detail->>'externalCallId' = ${externalCallId}
            and detail->>'callStatus' = ${callStatus}
        )
      `;
    }
    if (isDoNotCall(disposition)) {
      // The request is about the person, so it covers every product they are listed under.
      await q`
        update ats_crm_leads set consent = false, stage = 'opted-out', updated_at = now()
        where owner_id = ${String(dialer.owner_id)} and phone = ${canonicalPhone}
          and (consent or stage <> 'opted-out')
      `;
    } else if (matchedLead && isFollowUp(disposition)) {
      // A dialer disposition is never payment confirmation, so nothing here sets
      // or removes "won"; revenue is reconciled separately.
      await q`
        update ats_crm_leads set stage = 'follow-up', updated_at = now()
        where owner_id = ${String(dialer.owner_id)} and id = ${matchedLead.id} and consent and stage <> 'won'
      `;
    }

    let queuedJobId = existing?.automation_job_id ? String(existing.automation_job_id) : null;
    let intelligenceStatus = 'awaiting_recording';
    let intelligenceError = '';

    if (recordingUrl && !queuedJobId) {
      const jobResult = await processSingleRecordingJob({
        q,
        ownerId: String(dialer.owner_id),
        sourceId: null,
        product: resolvedProduct,
        recording: {
          externalFileId: externalCallId,
          fileName: stringValue(body.fileName, body.recordingName) || `dialer_${externalCallId}.audio`,
          audioUrl: recordingUrl,
          callerPhone: canonicalPhone,
          agentName,
        },
        autoScore: false,
        autoCreateTask: true,
      });
      queuedJobId = jobResult.jobId || null;
      intelligenceStatus = jobResult.status || (jobResult.skipped ? 'duplicate' : 'queued');
      intelligenceError = jobResult.error || '';
    }

    // Always hydrate the call record from its linked intelligence job. This
    // also makes duplicate webhook retries return the actual latest score.
    if (queuedJobId) {
      const jobRows = await q`
        select status, overall_score, call_categorisation, disposition, conversion_readiness,
               transcript, error_message
        from ats_automation_jobs
        where owner_id = ${String(dialer.owner_id)} and id = ${queuedJobId}
        limit 1
      `;
      const job = jobRows[0];
      if (job) {
        intelligenceStatus = String(job.status || intelligenceStatus);
        intelligenceError = String(job.error_message || intelligenceError);
        await q`
          update ats_call_logs set
            automation_job_id = ${queuedJobId},
            call_intelligence_status = ${intelligenceStatus},
            call_intelligence_error = ${intelligenceError.slice(0, 500)},
            transcript = ${String(job.transcript || '')},
            overall_score = ${job.overall_score ?? null},
            call_categorisation = ${String(job.call_categorisation || '')},
            disposition = case when ${String(job.disposition || '')} <> '' then ${String(job.disposition || '')} else disposition end,
            conversion_readiness = ${String(job.conversion_readiness || '')}
          where owner_id = ${String(dialer.owner_id)} and id = ${callLogId}
        `;
      }
    } else if (recordingUrl) {
      intelligenceStatus = 'failed';
      await q`
        update ats_call_logs set
          call_intelligence_status = 'failed',
          call_intelligence_error = ${intelligenceError || 'Recording was received but no scoring job was created.'}
        where owner_id = ${String(dialer.owner_id)} and id = ${callLogId}
      `;
    } else if (['missed', 'busy', 'failed'].includes(callStatus)) {
      intelligenceStatus = 'not_scoreable';
      await q`
        update ats_call_logs set call_intelligence_status = 'not_scoreable'
        where owner_id = ${String(dialer.owner_id)} and id = ${callLogId}
      `;
    } else {
      await q`
        update ats_call_logs set call_intelligence_status = ${intelligenceStatus}
        where owner_id = ${String(dialer.owner_id)} and id = ${callLogId}
          and automation_job_id is null
      `;
    }

    if (recordingUrl && queuedJobId && ['queued', 'failed'].includes(intelligenceStatus)) {
      const backgroundJobId = queuedJobId;
      const backgroundRecording = {
        externalFileId: externalCallId,
        fileName: stringValue(body.fileName, body.recordingName) || `dialer_${externalCallId}.audio`,
        audioUrl: recordingUrl,
        callerPhone: canonicalPhone,
        agentName,
      };
      after(async () => {
        try {
          const backgroundQ = await getCrmDb();
          await processSingleRecordingJob({
            q: backgroundQ,
            ownerId: String(dialer.owner_id),
            sourceId: null,
            product: resolvedProduct,
            recording: backgroundRecording,
            autoScore: true,
            autoCreateTask: true,
          });
        } catch (error) {
          console.error('Background call scoring failed:', {
            jobId: backgroundJobId,
            message: error instanceof Error ? error.message : 'Unknown background scoring error',
          });
        }
      });
    }

    return NextResponse.json({
      ok: true,
      callLogId,
      externalCallId,
      providerCallId: providerCallId || null,
      matchedLeadId: matchedLead?.id || null,
      queuedJobId,
      intelligenceStatus,
      duplicateEvent: !!existing,
    });
  } catch (err) {
    console.error('POST /api/dialer/webhook failed:', err);
    return NextResponse.json({ error: 'Dialer webhook processing failed' }, { status: 500 });
  }
}
