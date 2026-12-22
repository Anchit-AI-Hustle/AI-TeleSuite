import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizedUserId } from '@/lib/auth/require-auth';
import { getCrmDb, type NeonQueryFn } from '@/lib/crm/db';
import { detectOperationalAnomalies, type CrmLeadRecord } from '@/lib/crm/intelligence';
import { dispatchAlertNotification } from '@/lib/alerts/notifier';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function access(req: NextRequest) {
  return authorizedUserId(req, 'agent');
}

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

const DEFAULT_CONFIG = {
  email_recipients: [],
  whatsapp_recipients: [],
  stagnation_hours: 24,
  alert_on_wrong_leads: true,
  alert_on_missing_fields: true,
  alert_on_dialer_stagnation: true,
  alert_on_ingestion_failure: true,
};

/** One scan for both the page and "scan and notify", so they can never disagree. */
async function scanOperations(q: NeonQueryFn, owner: string) {
  const [leadRows, configRows, callRows, failedJobRows] = await Promise.all([
    q`select id, name, phone, product, source, consent, stage, notes, details, archived_at, created_at, updated_at from ats_crm_leads where owner_id=${owner}`,
    q`select * from ats_alert_configs where owner_id=${owner} limit 1`,
    // Calls are the call log plus recordings still waiting for a log entry. The
    // last call is looked up over all time: a 24-hour window would turn every
    // longer threshold into "no calls yet".
    q`
      select count(*) filter (where at >= now() - interval '24 hours')::int as recent_count, max(at) as last_call_at
      from (
        select created_at as at from ats_call_logs where owner_id=${owner}
        union all
        select j.created_at from ats_automation_jobs j
        where j.owner_id=${owner}
          and not exists (select 1 from ats_call_logs c where c.owner_id=j.owner_id and c.automation_job_id=j.id)
      ) calls
    `,
    q`select count(*)::int as failed_count from ats_automation_jobs where owner_id=${owner} and status='failed' and created_at >= now() - interval '24 hours'`,
  ]);

  const config = configRows[0] || DEFAULT_CONFIG;
  const detected = detectOperationalAnomalies({
    leads: leadRows as unknown as CrmLeadRecord[],
    recentCallCount24h: Number(callRows[0]?.recent_count || 0),
    failedIngestionJobs24h: Number(failedJobRows[0]?.failed_count || 0),
    lastCallAt: callRows[0]?.last_call_at ? new Date(String(callRows[0].last_call_at)).toISOString() : null,
    stagnationHoursThreshold: Number(config.stagnation_hours || 24),
  });
  const anomalies = detected.filter((a) => {
    if (a.category === 'wrong_lead') return config.alert_on_wrong_leads !== false;
    if (a.category === 'missing_lead_info') return config.alert_on_missing_fields !== false;
    if (a.category === 'dialer_stagnation') return config.alert_on_dialer_stagnation !== false;
    if (a.category === 'ingestion_failure') return config.alert_on_ingestion_failure !== false;
    return true;
  });
  return { config, detected, anomalies };
}

export async function GET(req: NextRequest) {
  const owner = await access(req);
  if (!owner) return reply({ error: 'Sign in required' }, 401);

  try {
    const q = await getCrmDb();
    const [{ config, anomalies }, alerts] = await Promise.all([
      scanOperations(q, owner),
      q`select * from ats_crm_alerts where owner_id=${owner} order by created_at desc limit 100`,
    ]);
    return reply({ config, anomalies, alerts });
  } catch {
    return reply({ error: 'Alerts database unavailable' }, 503);
  }
}

const configSchema = z.object({
  emailRecipients: z.array(z.string().email().max(254)).max(20),
  whatsappRecipients: z.array(z.string().min(8).max(20)).max(20),
  stagnationHours: z.number().int().min(1).max(168).default(24),
  alertOnWrongLeads: z.boolean().default(true),
  alertOnMissingFields: z.boolean().default(true),
  alertOnDialerStagnation: z.boolean().default(true),
  alertOnIngestionFailure: z.boolean().default(true),
});

export async function PUT(req: NextRequest) {
  const owner = await access(req);
  if (!owner) return reply({ error: 'Sign in required' }, 401);
  if (req.headers.get('origin') !== req.nextUrl.origin) {
    return reply({ error: 'Invalid origin' }, 403);
  }

  const parsed = configSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return reply(
      { error: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') },
      400
    );
  }
  const d = parsed.data;

  try {
    const q = await getCrmDb();
    await q`
      insert into ats_alert_configs (
        owner_id, email_recipients, whatsapp_recipients, stagnation_hours,
        alert_on_wrong_leads, alert_on_missing_fields, alert_on_dialer_stagnation, alert_on_ingestion_failure
      ) values (
        ${owner}, ${JSON.stringify(d.emailRecipients)}::jsonb, ${JSON.stringify(d.whatsappRecipients)}::jsonb, ${d.stagnationHours},
        ${d.alertOnWrongLeads}, ${d.alertOnMissingFields}, ${d.alertOnDialerStagnation}, ${d.alertOnIngestionFailure}
      )
      on conflict (owner_id) do update set
        email_recipients = ${JSON.stringify(d.emailRecipients)}::jsonb,
        whatsapp_recipients = ${JSON.stringify(d.whatsappRecipients)}::jsonb,
        stagnation_hours = ${d.stagnationHours},
        alert_on_wrong_leads = ${d.alertOnWrongLeads},
        alert_on_missing_fields = ${d.alertOnMissingFields},
        alert_on_dialer_stagnation = ${d.alertOnDialerStagnation},
        alert_on_ingestion_failure = ${d.alertOnIngestionFailure},
        updated_at = now()
    `;
    return reply({ ok: true });
  } catch {
    return reply({ error: 'Failed to save alert settings' }, 503);
  }
}

const postSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('scan_and_notify') }),
  z.object({ action: z.literal('resolve'), alertId: z.string().uuid() }),
]);

export async function POST(req: NextRequest) {
  const owner = await access(req);
  if (!owner) return reply({ error: 'Sign in required' }, 401);
  if (req.headers.get('origin') !== req.nextUrl.origin) {
    return reply({ error: 'Invalid origin' }, 403);
  }

  const parsed = postSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return reply({ error: 'Invalid action' }, 400);

  try {
    const q = await getCrmDb();

    if (parsed.data.action === 'resolve') {
      const rows = await q`update ats_crm_alerts set status='resolved', resolved_at=now() where owner_id=${owner} and id=${parsed.data.alertId} returning id`;
      if (!rows.length) return reply({ error: 'Alert not found' }, 404);
      return reply({ ok: true });
    }

    const { config, detected, anomalies } = await scanOperations(q, owner);

    // Close alerts whose cause has gone, so "open" always means "still true".
    await q`
      update ats_crm_alerts set status='resolved', resolved_at=now()
      where owner_id=${owner} and status='open'
        and category not in (select jsonb_array_elements_text(${JSON.stringify(detected.map((a) => a.category))}::jsonb))
    `;

    const emailRecipients = Array.isArray(config.email_recipients)
      ? (config.email_recipients as string[])
      : [];
    const whatsappRecipients = Array.isArray(config.whatsapp_recipients)
      ? (config.whatsapp_recipients as string[])
      : [];

    if (anomalies.length === 0) {
      return reply({
        anomaliesDetected: 0,
        dispatchResults: [],
        message: 'No active data or dialer anomalies detected.',
      });
    }

    const summaryLines = anomalies.map(
      (a, idx) => `${idx + 1}. [${a.severity.toUpperCase()}] ${a.title} — ${a.description}`
    );
    const subject = `[AI-TeleSuite Alert] ${anomalies.length} CRM / Dialer Issue(s) Detected`;
    const body = `Operational & Data Quality Scan:\n\n${summaryLines.join('\n\n')}`;

    const dispatchResults = await dispatchAlertNotification({
      subject,
      message: body,
      emailRecipients,
      whatsappRecipients,
    });

    for (const anomaly of anomalies) {
      // One open alert per problem: a repeat scan refreshes it.
      const refreshed = await q`
        update ats_crm_alerts set severity=${anomaly.severity}, title=${anomaly.title}, description=${anomaly.description},
          affected_count=${anomaly.affectedCount}, affected_ids=${JSON.stringify(anomaly.affectedIds)}::jsonb,
          dispatch_log=${JSON.stringify(dispatchResults)}::jsonb
        where owner_id=${owner} and category=${anomaly.category} and status='open'
        returning id
      `;
      if (refreshed.length) continue;
      await q`
        insert into ats_crm_alerts (
          owner_id, severity, category, title, description, affected_count, affected_ids, status, dispatch_log
        ) values (
          ${owner}, ${anomaly.severity}, ${anomaly.category}, ${anomaly.title}, ${anomaly.description},
          ${anomaly.affectedCount}, ${JSON.stringify(anomaly.affectedIds)}::jsonb, 'open', ${JSON.stringify(dispatchResults)}::jsonb
        )
      `;
    }

    return reply({
      anomaliesDetected: anomalies.length,
      dispatchResults,
    });
  } catch {
    return reply({ error: 'Alert scan failed' }, 503);
  }
}
