import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { z } from 'zod';
import { authorizedUserId } from '@/lib/auth/require-auth';
import { getCrmDb } from '@/lib/crm/db';
import { normalizeCrmPhone } from '@/lib/crm-phone';
import { scoreLeadPriority, type CrmLeadRecord } from '@/lib/crm/intelligence';
import { optionalTimestamp } from '@/lib/api/fields';
import { isDoNotCall } from '@/lib/compliance/disposition';
import { isSafePublicHttpsUrl } from '@/lib/security/public-url';
import { processSingleRecordingJob, releaseInterruptedJobs } from '@/app/api/call-automation/route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 180;

async function access(req: NextRequest) {
  return authorizedUserId(req, 'agent');
}

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(req: NextRequest) {
  const owner = await access(req);
  if (!owner) return reply({ error: 'Sign in required' }, 401);

  try {
    const q = await getCrmDb();
    await releaseInterruptedJobs(q, owner);
    const [dialers, agents, callLogs, leads, attemptRows, agentCallRows, agentScoreRows] = await Promise.all([
      q`select * from ats_dialer_configs where owner_id=${owner} order by created_at desc limit 20`,
      q`select * from ats_agent_roster where owner_id=${owner} order by agent_name asc limit 100`,
      q`select c.*, d.id as engagement_draft_id from ats_call_logs c left join ats_engagement_drafts d on d.owner_id=c.owner_id and d.call_log_id=c.id where c.owner_id=${owner} order by c.created_at desc limit 200`,
      q`select id, name, phone, product, source, consent, stage, notes, details, archived_at, created_at, updated_at from ats_crm_leads where owner_id=${owner} and archived_at is null order by updated_at desc limit 500`,
      // Totals are counted by the database over every call. Counting the 200 most
      // recent rows would under-report attempts and agents on a busy day.
      q`select lead_id, count(*)::int as attempts, max(created_at) as last_called_at from ats_call_logs where owner_id=${owner} and lead_id is not null group by lead_id`,
      q`
        select agent_name, count(*)::int as total,
          count(*) filter (where call_status in ('completed','connected') and duration_seconds > 0)::int as connected,
          coalesce(sum(duration_seconds), 0)::bigint as duration_seconds,
          count(*) filter (where disposition = 'Sale Completed')::int as sales,
          count(*) filter (where disposition in ('Callback Requested','Follow-up Required','Interested'))::int as follow_ups
        from ats_call_logs where owner_id=${owner} group by agent_name
      `,
      q`
        select agent_name, count(*)::int as scored, sum(overall_score) as score_sum
        from ats_automation_jobs
        where owner_id=${owner} and agent_name <> '' and overall_score is not null
        group by agent_name
      `,
    ]);

    // Compute retry & cooldown stats per lead from ats_call_logs + active dialer policy
    const activeDialer = (dialers as Array<{ max_retry_attempts?: number; cooldown_minutes?: number }>)[0];
    const maxRetryAttempts = Number(activeDialer?.max_retry_attempts || 3);
    const cooldownMinutes = Number(activeDialer?.cooldown_minutes || 120);
    const nowMs = Date.now();

    const callStatsByLead = new Map(
      (attemptRows as Array<{ lead_id: string; attempts: number; last_called_at: string }>).map((r) => [
        r.lead_id,
        { attempts: Number(r.attempts), lastCalledMs: new Date(r.last_called_at).getTime() || 0 },
      ])
    );

    // Build prioritized smart dial queue (consented, non-won/non-lost/non-opted-out)
    const prioritizedQueue = (leads as unknown as CrmLeadRecord[])
      .filter((l) => l.consent && !['won', 'lost', 'opted-out'].includes(l.stage))
      .map((l) => {
        const stats = callStatsByLead.get(l.id) || { attempts: 0, lastCalledMs: 0 };
        const minutesSinceLast = stats.lastCalledMs > 0 ? (nowMs - stats.lastCalledMs) / 60000 : Infinity;
        const cooldownRemainingMinutes =
          minutesSinceLast < cooldownMinutes ? Math.ceil(cooldownMinutes - minutesSinceLast) : 0;
        const maxRetriesReached = stats.attempts >= maxRetryAttempts;
        return {
          lead: l,
          intelligence: scoreLeadPriority(l),
          attemptsCount: stats.attempts,
          lastCalledAt: stats.lastCalledMs > 0 ? new Date(stats.lastCalledMs).toISOString() : null,
          cooldownRemainingMinutes,
          maxRetriesReached,
          eligibleToDialNow: cooldownRemainingMinutes === 0 && !maxRetriesReached,
        };
      })
      .sort((a, b) => {
        if (a.eligibleToDialNow !== b.eligibleToDialNow) return a.eligibleToDialNow ? -1 : 1;
        return b.intelligence.score - a.intelligence.score;
      });

    // Aggregate real agent-wise performance from ats_call_logs + ats_automation_jobs
    const agentStatsMap = new Map<
      string,
      {
        agentName: string;
        totalCalls: number;
        connectedCalls: number;
        salesClosed: number;
        followUps: number;
        totalDurationSeconds: number;
        scoredCalls: number;
        totalAiScore: number;
      }
    >();

    const ensureAgent = (name: string) => {
      const key = name.trim() || 'Unassigned';
      if (!agentStatsMap.has(key)) {
        agentStatsMap.set(key, {
          agentName: key,
          totalCalls: 0,
          connectedCalls: 0,
          salesClosed: 0,
          followUps: 0,
          totalDurationSeconds: 0,
          scoredCalls: 0,
          totalAiScore: 0,
        });
      }
      return agentStatsMap.get(key)!;
    };

    for (const a of agents) {
      ensureAgent(String(a.agent_name));
    }

    for (const r of agentCallRows) {
      const stat = ensureAgent(String(r.agent_name));
      stat.totalCalls += Number(r.total);
      stat.connectedCalls += Number(r.connected);
      stat.totalDurationSeconds += Number(r.duration_seconds);
      stat.salesClosed += Number(r.sales);
      stat.followUps += Number(r.follow_ups);
    }

    for (const r of agentScoreRows) {
      const stat = ensureAgent(String(r.agent_name));
      stat.scoredCalls += Number(r.scored);
      stat.totalAiScore += Number(r.score_sum);
    }

    const agentLeaderboard = Array.from(agentStatsMap.values()).map((s) => ({
      ...s,
      connectRatePct: s.totalCalls > 0 ? Math.round((s.connectedCalls / s.totalCalls) * 100) : 0,
      avgDurationSeconds: s.totalCalls > 0 ? Math.round(s.totalDurationSeconds / s.totalCalls) : 0,
      avgAiScore: s.scoredCalls > 0 ? Number((s.totalAiScore / s.scoredCalls).toFixed(2)) : null,
    }));

    return reply({ dialers, agents, callLogs, prioritizedQueue, agentLeaderboard });
  } catch {
    return reply({ error: 'Dialer database unavailable' }, 503);
  }
}

const createDialerSchema = z.object({
  action: z.literal('save_dialer'),
  name: z.string().trim().min(1).max(120),
  provider: z.enum(['exotel', 'knowlarity', 'ozonetel', 'tatatele', 'ameyo', 'twilio', 'custom_rest']),
  apiEndpoint: z.string().trim().max(500).default(''),
  callerId: z.string().trim().max(40).default(''),
  maxRetryAttempts: z.number().int().min(1).max(10).default(3),
  cooldownMinutes: z.number().int().min(5).max(1440).default(120),
});

const upsertAgentSchema = z.object({
  action: z.literal('upsert_agent'),
  agentName: z.string().trim().min(1).max(120),
  agentPhone: z.string().trim().max(30).default(''),
  extension: z.string().trim().max(20).default(''),
  assignedProducts: z.array(z.string().max(100)).default([]),
  languages: z.array(z.string().max(60)).default(['English', 'Hindi']),
  availability: z.enum(['online', 'on-call', 'wrap-up', 'break', 'offline']).default('online'),
  dailyCallTarget: z.number().int().min(1).max(500).default(50),
});

const logCallSchema = z.object({
  action: z.literal('log_call'),
  leadId: z.string().uuid().optional().nullable(),
  dialerConfigId: z.string().uuid().optional().nullable(),
  product: z.string().trim().min(1).max(100),
  agentName: z.string().trim().min(1).max(120),
  customerPhone: z.string().trim().min(4).max(30),
  direction: z.enum(['outbound', 'inbound']).default('outbound'),
  callStatus: z.enum(['ringing', 'connected', 'completed', 'failed', 'no-answer', 'busy']).default('completed'),
  disposition: z.string().trim().min(1).max(120),
  durationSeconds: z.number().int().min(0).max(36000).default(0),
  recordingUrl: z.string().trim().max(2048).default(''),
  externalCallId: z.string().trim().max(160).optional(),
  notes: z.string().trim().max(2000).default(''),
  callbackAt: optionalTimestamp,
});

const triggerDialSchema = z.object({
  action: z.literal('click_to_call'),
  dialerConfigId: z.string().uuid().optional().nullable(),
  leadId: z.string().uuid(),
  agentName: z.string().trim().min(1).max(120),
  customerPhone: z.string().trim().min(4).max(30),
  product: z.string().trim().min(1).max(100),
  dialingMode: z.enum(['manual','preview','progressive','power','predictive']).default('preview'),
});

const hangupCallSchema = z.object({
  action: z.literal('hangup_call'),
  externalCallId: z.string().uuid(),
  dialerConfigId: z.string().uuid(),
});

const postSchema = z.discriminatedUnion('action', [
  createDialerSchema,
  upsertAgentSchema,
  logCallSchema,
  triggerDialSchema,
  hangupCallSchema,
]);

export async function POST(req: NextRequest) {
  const owner = await access(req);
  if (!owner) return reply({ error: 'Sign in required' }, 401);
  if (req.headers.get('origin') !== req.nextUrl.origin) {
    return reply({ error: 'Invalid origin' }, 403);
  }

  const parsed = postSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return reply(
      { error: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') },
      400
    );
  }

  const d = parsed.data;
  try {
    const q = await getCrmDb();

    if (d.action === 'save_dialer') {
      const secret = crypto.randomBytes(16).toString('hex');
      const rows = await q`
        insert into ats_dialer_configs (
          owner_id, name, provider, api_endpoint, caller_id, webhook_secret, max_retry_attempts, cooldown_minutes
        ) values (
          ${owner}, ${d.name}, ${d.provider}, ${d.apiEndpoint}, ${d.callerId}, ${secret}, ${d.maxRetryAttempts}, ${d.cooldownMinutes}
        )
        returning *
      `;
      return reply({ dialer: rows[0] }, 201);
    }

    if (d.action === 'upsert_agent') {
      const rows = await q`
        insert into ats_agent_roster (
          owner_id, agent_name, agent_phone, extension, assigned_products, languages, availability, daily_call_target
        ) values (
          ${owner}, ${d.agentName}, ${d.agentPhone}, ${d.extension}, ${JSON.stringify(d.assignedProducts)}::jsonb,
          ${JSON.stringify(d.languages)}::jsonb, ${d.availability}, ${d.dailyCallTarget}
        )
        on conflict (owner_id, agent_name) do update set
          agent_phone = ${d.agentPhone},
          extension = ${d.extension},
          assigned_products = ${JSON.stringify(d.assignedProducts)}::jsonb,
          languages = ${JSON.stringify(d.languages)}::jsonb,
          availability = ${d.availability},
          daily_call_target = ${d.dailyCallTarget},
          updated_at = now()
        returning *
      `;
      return reply({ agent: rows[0] }, 201);
    }

    if (d.action === 'hangup_call') {
      const callRows = await q`
        select id, provider_call_id, call_status, dialer_config_id
        from ats_call_logs
        where owner_id=${owner} and external_call_id=${d.externalCallId}
          and dialer_config_id=${d.dialerConfigId}
        limit 1
      `;
      const call = callRows[0];
      if (!call) return reply({ error: 'Call record not found for this dialer.' }, 404);
      if (!call.provider_call_id) return reply({ error: 'The provider has not returned a call ID; this call cannot be remotely hung up.' }, 409);
      if (['completed','failed','busy','missed','no-answer'].includes(String(call.call_status))) {
        return reply({ error: 'The provider already marked this call as terminal.', status: String(call.call_status) }, 409);
      }

      const dialerRows = await q`
        select * from ats_dialer_configs where owner_id=${owner} and id=${d.dialerConfigId} limit 1
      `;
      const dialer = dialerRows[0];
      if (!dialer) return reply({ error: 'Dialer configuration not found.' }, 404);
      const provider = String(dialer.provider || '').toLowerCase();
      const providerCallId = String(call.provider_call_id);

      try {
        if (provider.includes('exotel')) {
          const accountSid = process.env.EXOTEL_ACCOUNT_SID || '';
          const apiKey = process.env.EXOTEL_API_KEY || '';
          const apiToken = process.env.EXOTEL_API_TOKEN || '';
          const host = (process.env.EXOTEL_API_HOST || 'api.in.exotel.com').toLowerCase();
          if (!accountSid || !apiKey || !apiToken || !['api.in.exotel.com','api.exotel.com'].includes(host)) {
            return reply({ error: 'Exotel hangup credentials are not configured.' }, 503);
          }
          const auth = 'Basic ' + Buffer.from(apiKey + ':' + apiToken).toString('base64');
          const base = `https://${host}/v1/Accounts/${encodeURIComponent(accountSid)}/Calls/${encodeURIComponent(providerCallId)}`;
          const activeResponse = await fetch(base + '/ActiveLegs.json', {
            headers: { Authorization: auth },
            signal: AbortSignal.timeout(10000),
            redirect: 'error',
          });
          const activeData = await activeResponse.json().catch(() => null) as {
            ActiveLegs?: Array<{ Sid?: string; LegSid?: string; sid?: string }>;
            Legs?: Array<{ Sid?: string; LegSid?: string; sid?: string }>;
          } | null;
          if (!activeResponse.ok) {
            return reply({ error: 'Exotel could not return active call legs.', detail: activeData }, 502);
          }
          const rawActiveLegs = activeData?.ActiveLegs || activeData?.Legs || [];
          const activeLegs = Array.isArray(rawActiveLegs)
            ? rawActiveLegs
            : Array.isArray((rawActiveLegs as { ActiveLeg?: Array<{ Sid?: string; LegSid?: string; sid?: string }> }).ActiveLeg)
              ? (rawActiveLegs as { ActiveLeg: Array<{ Sid?: string; LegSid?: string; sid?: string }> }).ActiveLeg
              : [];
          const legIds = activeLegs.map((leg) => String(leg.Sid || leg.LegSid || leg.sid || '')).filter(Boolean);
          if (!legIds.length) {
            return reply({ error: 'Exotel returned no active leg IDs. The call may already have ended; wait for the terminal callback.' }, 409);
          }
          const results = await Promise.all(legIds.map(async (legId) => {
            const response = await fetch(base + `/Legs/${encodeURIComponent(legId)}.json`, {
              method: 'PUT',
              headers: { Authorization: auth, 'Content-Type': 'application/x-www-form-urlencoded' },
              body: new URLSearchParams({ Action: 'hangup' }),
              signal: AbortSignal.timeout(10000),
              redirect: 'error',
            });
            return response.ok;
          }));
          if (results.some((ok) => !ok)) return reply({ error: 'Exotel could not hang up every active leg.' }, 502);
        } else {
          const endpoint = typeof dialer.api_endpoint === 'string' ? dialer.api_endpoint : '';
          let target: URL;
          try { target = new URL(endpoint); } catch { return reply({ error: 'This provider has no hangup endpoint configured.' }, 409); }
          const allowed = (process.env.DIALER_ALLOWED_HOSTS || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
          if (target.protocol !== 'https:' || target.username || target.password || target.port || !allowed.includes(target.hostname.toLowerCase())) {
            return reply({ error: 'Provider hangup endpoint is not on the server-approved HTTPS host list.' }, 403);
          }
          const response = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'hangup', clientCallId: d.externalCallId, providerCallId }),
            signal: AbortSignal.timeout(10000),
            redirect: 'error',
          });
          if (!response.ok) return reply({ error: `Provider hangup failed with HTTP ${response.status}.` }, 502);
        }

        await q`
          update ats_call_logs set
            call_status='ending',
            disposition='Hangup requested by agent',
            notes=case when coalesce(notes,'')='' then 'Hangup requested through provider API' else notes || E'\nHangup requested through provider API' end
          where owner_id=${owner} and id=${call.id}
        `;
        return reply({ ok: true, status: 'ending', externalCallId: d.externalCallId, providerCallId });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Provider hangup request failed';
        return reply({ error: message }, 502);
      }
    }

    if (d.action === 'click_to_call') {
      const leads = await q`
        select id, consent, stage, phone, product from ats_crm_leads
        where owner_id=${owner} and id=${d.leadId} and archived_at is null limit 1
      `;
      const lead = leads[0];
      if (!lead || !lead.consent || ['opted-out','won','lost'].includes(String(lead.stage))) {
        return reply({ error: 'Cannot dial: contact lacks active consent or is opted out.' }, 403);
      }
      if (String(lead.phone) !== d.customerPhone || String(lead.product) !== d.product) {
        return reply({ error: 'Call destination and product must match the selected CRM lead.' }, 400);
      }

      let dialer: Record<string, unknown> | undefined;
      if (d.dialerConfigId) {
        const dialers = await q`
          select * from ats_dialer_configs where owner_id=${owner} and id=${d.dialerConfigId} limit 1
        `;
        dialer = dialers[0] as Record<string, unknown> | undefined;
        if (!dialer) return reply({ error: 'Dialer configuration not found' }, 404);
      }

      const automatedModes = ['progressive', 'power', 'predictive'];
      const endpoint = typeof dialer?.api_endpoint === 'string' ? dialer.api_endpoint : '';
      const provider = String(dialer?.provider || '').toLowerCase();
      const isExotel = provider.includes('exotel');
      if (automatedModes.includes(d.dialingMode) && (isExotel || !endpoint)) {
        return reply({
          error: isExotel
            ? 'Exotel single-call Connect API is configured for manual/preview calls. Progressive, power and predictive pacing require a campaign adapter with capacity controls.'
            : `${d.dialingMode} dialing requires a connected campaign-capable provider adapter. Manual/preview handoff remains available.`,
          code: 'DIALER_MODE_NOT_CONFIGURED',
        }, 409);
      }

      const externalCallId = crypto.randomUUID();
      const saveAttempt = async (status: string, disposition: string, note: string) => {
        const rows = await q`
          insert into ats_call_logs (
            owner_id, external_call_id, lead_id, dialer_config_id, product, agent_name,
            customer_phone, phone, direction, call_status, disposition, duration_seconds,
            recording_url, notes, call_intelligence_status
          ) values (
            ${owner}, ${externalCallId}, ${d.leadId}, ${d.dialerConfigId ?? null}, ${d.product},
            ${d.agentName}, ${d.customerPhone}, ${d.customerPhone}, 'outbound', ${status},
            ${disposition}, 0, '', ${note}, ${status === 'failed' ? 'not_scoreable' : 'awaiting_recording'}
          )
          returning id
        `;
        return String(rows[0].id);
      };

      if (isExotel) {
        const accountSid = process.env.EXOTEL_ACCOUNT_SID || '';
        const apiKey = process.env.EXOTEL_API_KEY || '';
        const apiToken = process.env.EXOTEL_API_TOKEN || '';
        const callerId = String(dialer?.caller_id || process.env.EXOTEL_CALLER_ID || '');
        const configuredAgentRows = await q`
          select agent_phone from ats_agent_roster
          where owner_id=${owner} and agent_name=${d.agentName}
          limit 1
        `;
        const agentPhone = normalizeCrmPhone(String(configuredAgentRows[0]?.agent_phone || process.env.EXOTEL_AGENT_PHONE || ''));
        const host = (process.env.EXOTEL_API_HOST || 'api.in.exotel.com').toLowerCase();
        if (!accountSid || !apiKey || !apiToken || !callerId || !agentPhone) {
          return reply({
            error: 'Exotel is selected but its server-side credentials, caller ID or agent phone are not configured.',
            required: ['EXOTEL_ACCOUNT_SID', 'EXOTEL_API_KEY', 'EXOTEL_API_TOKEN', 'EXOTEL_CALLER_ID or dialer caller ID', 'Agent Roster agent phone or EXOTEL_AGENT_PHONE'],
          }, 503);
        }
        if (!['api.in.exotel.com', 'api.exotel.com'].includes(host)) {
          return reply({ error: 'EXOTEL_API_HOST must be api.in.exotel.com or api.exotel.com.' }, 400);
        }
        const callLogId = await saveAttempt('ringing', 'Exotel request initiated', 'Waiting for Exotel call acceptance and status callbacks.');
        try {
          let webhookSecret = String(dialer?.webhook_secret || '');
          if (!webhookSecret) {
            const candidateSecret = crypto.randomUUID() + crypto.randomUUID().replace(/-/g, '');
            const secretRows = await q`
              update ats_dialer_configs
              set webhook_secret=coalesce(nullif(webhook_secret,''), ${candidateSecret}), updated_at=now()
              where owner_id=${owner} and id=${d.dialerConfigId}
              returning webhook_secret
            `;
            webhookSecret = String(secretRows[0]?.webhook_secret || candidateSecret);
          }
          const callToken = crypto.createHmac('sha256', webhookSecret).update(externalCallId).digest('hex');
          const callback = new URL('/api/dialer/webhook', req.nextUrl.origin);
          callback.searchParams.set('dialerId', String(d.dialerConfigId));
          callback.searchParams.set('callToken', callToken);
          const form = new URLSearchParams();
          form.set('From', agentPhone);
          form.set('To', d.customerPhone);
          form.set('CallerId', callerId);
          form.set('Record', 'true');
          form.set('RecordingChannels', 'dual');
          form.set('TimeLimit', '14400');
          form.set('StatusCallback', callback.toString());
          form.set('StatusCallbackContentType', 'application/json');
          form.append('StatusCallbackEvents[]', 'answered');
          form.append('StatusCallbackEvents[]', 'terminal');
          form.set('CustomField', JSON.stringify({ c: externalCallId, l: d.leadId }));

          const auth = Buffer.from(apiKey + ':' + apiToken).toString('base64');
          const response = await fetch(`https://${host}/v1/Accounts/${encodeURIComponent(accountSid)}/Calls/connect.json`, {
            method: 'POST',
            headers: { Authorization: 'Basic ' + auth, 'Content-Type': 'application/x-www-form-urlencoded' },
            body: form,
            signal: AbortSignal.timeout(20000),
            redirect: 'error',
          });
          const responseData = await response.json().catch(() => null) as {
            Call?: { Sid?: string; Status?: string };
            RestException?: { Message?: string };
          } | null;
          if (!response.ok || !responseData?.Call?.Sid) {
            const message = responseData?.RestException?.Message || `Exotel returned HTTP ${response.status} without a call SID.`;
            await q`
              update ats_call_logs set call_status='failed', disposition='Exotel request failed',
                call_intelligence_status='not_scoreable', call_intelligence_error=${message.slice(0, 500)},
                notes=${message.slice(0, 500)}
              where owner_id=${owner} and id=${callLogId}
            `;
            return reply({ mode: 'dialer_error', callLogId, externalCallId, error: message }, 502);
          }
          const providerCallId = responseData.Call.Sid;
          const providerStatus = String(responseData.Call.Status || 'queued').toLowerCase();
          const callStatus = providerStatus === 'in-progress' ? 'ringing'
            : ['completed', 'failed', 'busy'].includes(providerStatus) ? providerStatus
            : providerStatus === 'no-answer' ? 'missed' : 'ringing';
          await q`
            update ats_call_logs set
              provider_call_id=${providerCallId},
              call_status=${callStatus},
              disposition=${'Exotel ' + providerStatus},
              notes=${'Exotel call accepted. Provider SID: ' + providerCallId}
            where owner_id=${owner} and id=${callLogId}
          `;
          await q`update ats_dialer_configs set last_heartbeat_at=now(), updated_at=now() where owner_id=${owner} and id=${d.dialerConfigId}`;
          return reply({ mode: 'exotel_connected', ok: true, externalCallId, providerCallId, callLogId, status: callStatus });
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Exotel API request failed';
          await q`
            update ats_call_logs set call_status='failed', disposition='Exotel request failed',
              call_intelligence_status='not_scoreable', call_intelligence_error=${message.slice(0, 500)}
            where owner_id=${owner} and id=${callLogId}
          `;
          return reply({ mode: 'dialer_error', callLogId, externalCallId, error: message }, 502);
        }
      }

      if (endpoint) {
        let target: URL;
        try { target = new URL(endpoint); } catch { return reply({ error: 'Invalid dialer endpoint' }, 400); }
        const allowed = (process.env.DIALER_ALLOWED_HOSTS || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
        if (target.protocol !== 'https:' || target.username || target.password || target.port || !allowed.includes(target.hostname.toLowerCase())) {
          return reply({ error: 'Dialer endpoint is not on the server-approved HTTPS host list.' }, 403);
        }
        const callLogId = await saveAttempt('ringing', 'Dialer request initiated', `Dialing mode: ${d.dialingMode}`);
        try {
          const res = await fetch(endpoint, {
            method: 'POST',
            redirect: 'error',
            signal: AbortSignal.timeout(15000),
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              clientCallId: externalCallId,
              callerId: dialer?.caller_id || '',
              to: d.customerPhone,
              agentName: d.agentName,
              product: d.product,
              leadId: d.leadId,
              dialingMode: d.dialingMode,
            }),
          });
          const responseData = await res.json().catch(() => null) as Record<string, unknown> | null;
          if (!res.ok) {
            const message = typeof responseData?.error === 'string' ? responseData.error : `Provider returned HTTP ${res.status}`;
            await q`
              update ats_call_logs set call_status='failed', disposition='Dialer request failed',
                call_intelligence_status='not_scoreable', call_intelligence_error=${message.slice(0, 500)}
              where owner_id=${owner} and id=${callLogId}
            `;
            return reply({ mode: 'dialer_error', callLogId, externalCallId, error: message }, 502);
          }
          const providerCallId = String(responseData?.providerCallId || responseData?.callId || responseData?.id || '');
          await q`
            update ats_call_logs set
              provider_call_id=${providerCallId},
              disposition='Dialer accepted',
              notes=${`Dialing mode: ${d.dialingMode}. Provider acknowledged the attempt.`}
            where owner_id=${owner} and id=${callLogId}
          `;
          await q`update ats_dialer_configs set last_heartbeat_at=now(), updated_at=now() where owner_id=${owner} and id=${d.dialerConfigId}`;
          return reply({ mode: 'dialer_api_connected', ok: true, externalCallId, providerCallId: providerCallId || null, callLogId });
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Dialer endpoint unreachable';
          await q`
            update ats_call_logs set call_status='failed', disposition='Dialer request failed',
              call_intelligence_status='not_scoreable', call_intelligence_error=${message.slice(0, 500)}
            where owner_id=${owner} and id=${callLogId}
          `;
          return reply({ mode: 'dialer_error', callLogId, externalCallId, error: message }, 502);
        }
      }

      const callLogId = await saveAttempt('ringing', 'Softphone handoff initiated', `Dialing mode: ${d.dialingMode}`);
      return reply({
        mode: 'softphone_handoff',
        telUri: `tel:${d.customerPhone}`,
        callLogId,
        externalCallId,
      });
    }

    if (d.leadId) {
      const leads = await q`select id from ats_crm_leads where owner_id=${owner} and id=${d.leadId} and phone=${d.customerPhone} and product=${d.product} and archived_at is null`;
      if (!leads.length) return reply({error:'Call record does not match an active CRM lead'},400);
    }
    if (d.dialerConfigId) {
      const configs = await q`select id from ats_dialer_configs where owner_id=${owner} and id=${d.dialerConfigId}`;
      if (!configs.length) return reply({error:'Dialer configuration not found'},404);
    }
    // log_call: Persist call log, update CRM lead stage/consent if DNC, log event, and create callback task
    const externalCallId = d.externalCallId || crypto.randomUUID();
    if (d.recordingUrl && !isSafePublicHttpsUrl(d.recordingUrl)) {
      return reply({ error: 'Recording URL must be a public HTTPS link without credentials or a private-network destination.' }, 400);
    }
    const safeRecordingUrl = d.recordingUrl ? new URL(d.recordingUrl).toString() : '';
    const existingCallRows = d.externalCallId
      ? await q`select id from ats_call_logs where owner_id=${owner} and external_call_id=${externalCallId} order by created_at asc limit 1`
      : [];
    const existingCall = existingCallRows[0] as { id: string } | undefined;
    const rows = existingCall
      ? await q`
          update ats_call_logs set
            lead_id=${d.leadId ?? null},
            dialer_config_id=${d.dialerConfigId ?? null},
            product=${d.product},
            agent_name=${d.agentName},
            customer_phone=${d.customerPhone},
            phone=${d.customerPhone},
            direction=${d.direction},
            call_status=${d.callStatus},
            disposition=${d.disposition},
            duration_seconds=${d.durationSeconds},
            recording_url=case when ${safeRecordingUrl} <> '' then ${safeRecordingUrl} else recording_url end,
            notes=${d.notes},
            callback_at=${d.callbackAt},
            call_intelligence_status=case
              when ${safeRecordingUrl} <> '' then 'queued'
              when ${['failed','no-answer','busy'].includes(d.callStatus)} then 'not_scoreable'
              else call_intelligence_status
            end
          where owner_id=${owner} and id=${existingCall.id}
          returning *
        `
      : await q`
          insert into ats_call_logs (
            owner_id, external_call_id, lead_id, dialer_config_id, product, agent_name,
            customer_phone, phone, direction, call_status, disposition, duration_seconds,
            recording_url, notes, callback_at, call_intelligence_status
          ) values (
            ${owner}, ${externalCallId}, ${d.leadId ?? null}, ${d.dialerConfigId ?? null},
            ${d.product}, ${d.agentName}, ${d.customerPhone}, ${d.customerPhone},
            ${d.direction}, ${d.callStatus}, ${d.disposition}, ${d.durationSeconds},
            ${safeRecordingUrl}, ${d.notes}, ${d.callbackAt},
            ${safeRecordingUrl ? 'queued' : (['failed','no-answer','busy'].includes(d.callStatus) ? 'not_scoreable' : 'awaiting_recording')}
          )
          returning *
        `;
    const callLog = rows[0];
    let intelligenceStatus = String(callLog.call_intelligence_status || 'awaiting_recording');
    let queuedJobId: string | null = null;
    let overallScore: number | null = null;

    if (safeRecordingUrl) {
      const result = await processSingleRecordingJob({
        q,
        ownerId: owner,
        sourceId: null,
        product: d.product,
        recording: {
          externalFileId: externalCallId,
          fileName: `manual_call_${externalCallId}.audio`,
          audioUrl: safeRecordingUrl,
          callerPhone: d.customerPhone,
          agentName: d.agentName,
        },
        autoScore: true,
        autoCreateTask: false,
      });
      queuedJobId = result.jobId || null;
      intelligenceStatus = result.status || 'queued';
      if (queuedJobId) {
        const jobRows = await q`
          select status, overall_score, call_categorisation, disposition, conversion_readiness,
                 transcript, error_message, analysis_json
          from ats_automation_jobs where owner_id=${owner} and id=${queuedJobId} limit 1
        `;
        const job = jobRows[0];
        if (job) {
          intelligenceStatus = String(job.status || intelligenceStatus);
          overallScore = job.overall_score === null || job.overall_score === undefined ? null : Number(job.overall_score);
          const analysis = job.analysis_json && typeof job.analysis_json === 'object'
            ? job.analysis_json as Record<string, unknown>
            : {};
          const qaAreas = Array.isArray(analysis.areasForImprovement) ? analysis.areasForImprovement : [];
          const redFlags = Array.isArray(analysis.redFlags) ? analysis.redFlags : [];
          if (analysis.needsQaReview === true || qaAreas.length > 0 || redFlags.length > 0) {
            await q`
              insert into ats_crm_tasks (owner_id, lead_id, product, title, description, priority, assigned_agent, source)
              values (
                ${owner}, ${d.leadId ?? null}, ${d.product},
                ${'QA Coaching: ' + d.agentName + ' · ' + externalCallId.slice(0, 12)},
                ${String(analysis.summary || 'Review the scored call and address the coaching actions.') + ' ' + [...qaAreas, ...redFlags].slice(0, 5).join(' · ')},
                ${analysis.needsQaReview === true || redFlags.length > 0 ? 'high' : 'medium'},
                ${d.agentName}, 'qa_coaching'
              )
            `;
          }
          const aiFollowUp = ['Callback Requested','Follow-up Required','Wants More Information','Interested','Busy'].includes(String(job.disposition || ''));
          const agentFollowUp = ['Callback Requested','Follow-up Required','Interested'].includes(d.disposition);
          if (d.leadId && aiFollowUp && !agentFollowUp) {
            await q`
              insert into ats_crm_tasks (owner_id, lead_id, product, title, description, priority, assigned_agent, source)
              values (
                ${owner}, ${d.leadId}, ${d.product},
                ${'AI follow-up: ' + String(job.disposition)},
                ${String(analysis.summary || 'AI call analysis identified a follow-up opportunity.')},
                ${String(job.conversion_readiness) === 'High' ? 'high' : 'medium'},
                ${d.agentName}, 'call_automation'
              )
            `;
          }
          await q`
            update ats_call_logs set
              automation_job_id=${queuedJobId},
              call_intelligence_status=${intelligenceStatus},
              call_intelligence_error=${String(job.error_message || '').slice(0,500)},
              transcript=${String(job.transcript || '')},
              overall_score=${job.overall_score ?? null},
              call_categorisation=${String(job.call_categorisation || '')},
              conversion_readiness=${String(job.conversion_readiness || '')}
            where owner_id=${owner} and id=${callLog.id}
          `;
        }
      }
    }

    if (d.leadId) {
      await q`
        insert into ats_crm_events (owner_id, lead_id, kind, detail)
        values (
          ${owner}, ${d.leadId}, 'dialer_call_logged',
          ${JSON.stringify({
            agentName: d.agentName,
            disposition: d.disposition,
            durationSeconds: d.durationSeconds,
            callStatus: d.callStatus,
          })}::jsonb
        )
      `;

      // Auto-sync CRM stage & consent based on disposition
      if (d.disposition === 'Sale Completed') {
        // A disposition is not payment confirmation. Keep the existing stage until reconciliation.
      } else if (['Callback Requested', 'Follow-up Required', 'Interested'].includes(d.disposition)) {
        await q`
          update ats_crm_leads set stage='follow-up', updated_at=now()
          where owner_id=${owner} and id=${d.leadId} and consent and stage <> 'won'
        `;
        await q`
          insert into ats_crm_tasks (owner_id, lead_id, product, title, description, priority, assigned_agent, due_at, source)
          values (
            ${owner}, ${d.leadId}, ${d.product},
            ${`${d.disposition}: ${d.customerPhone}`},
            ${d.notes || `Follow-up scheduled from dialer disposition (${d.disposition})`},
            ${d.disposition === 'Interested' ? 'high' : 'medium'},
            ${d.agentName},
            ${d.callbackAt},
            'dialer'
          )
        `;
      } else if (d.callStatus === 'completed') {
        await q`
          update ats_crm_leads set stage=case when stage='new' then 'contacted' else stage end, updated_at=now()
          where owner_id=${owner} and id=${d.leadId} and consent
        `;
      }
    }

    // Applies with or without a linked lead, and to every product the person is
    // listed under: the request is about the person.
    if (isDoNotCall(d.disposition)) {
      await q`
        update ats_crm_leads set consent=false, stage='opted-out', updated_at=now()
        where owner_id=${owner} and (id=${d.leadId ?? null}::uuid or phone=${normalizeCrmPhone(d.customerPhone) || d.customerPhone})
      `;
    }

    return reply({ callLog, externalCallId, queuedJobId, intelligenceStatus, overallScore }, 201);
  } catch {
    return reply({ error: 'Dialer operation failed' }, 503);
  }
}
