import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { SESSION_COOKIE, sessionSecret, verifySessionToken } from '@/lib/auth/session';
import { getCrmDb } from '@/lib/crm/db';
import { detectOperationalAnomalies, type CrmLeadRecord } from '@/lib/crm/intelligence';
import { dispatchAlertNotification } from '@/lib/alerts/notifier';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function access(req: NextRequest) {
  return verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value, sessionSecret());
}

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(req: NextRequest) {
  const owner = await access(req);
  if (!owner) return reply({ error: 'Sign in required' }, 401);

  try {
    const q = await getCrmDb();
    const [leadRows, configRows, alertRows, callStatsRows, failedJobRows] = await Promise.all([
      q`select id, name, phone, product, source, consent, stage, notes, details, archived_at, created_at, updated_at from ats_crm_leads where owner_id=${owner}`,
      q`select * from ats_alert_configs where owner_id=${owner} limit 1`,
      q`select * from ats_crm_alerts where owner_id=${owner} order by created_at desc limit 100`,
      q`select count(*)::int as recent_count, max(created_at) as last_call_at from ats_automation_jobs where owner_id=${owner} and created_at >= now() - interval '24 hours'`,
      q`select count(*)::int as failed_count from ats_automation_jobs where owner_id=${owner} and status='failed' and created_at >= now() - interval '24 hours'`,
    ]);

    const config = configRows[0] || {
      email_recipients: [],
      whatsapp_recipients: [],
      stagnation_hours: 24,
      alert_on_wrong_leads: true,
      alert_on_missing_fields: true,
      alert_on_dialer_stagnation: true,
      alert_on_ingestion_failure: true,
    };

    const anomalies = detectOperationalAnomalies({
      leads: leadRows as unknown as CrmLeadRecord[],
      recentCallCount24h: Number(callStatsRows[0]?.recent_count || 0),
      failedIngestionJobs24h: Number(failedJobRows[0]?.failed_count || 0),
      lastCallAt: (callStatsRows[0]?.last_call_at as string | null) ?? null,
      stagnationHoursThreshold: Number(config.stagnation_hours || 24),
    });

    return reply({ config, anomalies, alerts: alertRows });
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
      await q`update ats_crm_alerts set status='resolved', resolved_at=now() where owner_id=${owner} and id=${parsed.data.alertId}`;
      return reply({ ok: true });
    }

    const [leadRows, configRows, callStatsRows, failedJobRows] = await Promise.all([
      q`select id, name, phone, product, source, consent, stage, notes, details, archived_at, created_at, updated_at from ats_crm_leads where owner_id=${owner}`,
      q`select * from ats_alert_configs where owner_id=${owner} limit 1`,
      q`select count(*)::int as recent_count, max(created_at) as last_call_at from ats_automation_jobs where owner_id=${owner} and created_at >= now() - interval '24 hours'`,
      q`select count(*)::int as failed_count from ats_automation_jobs where owner_id=${owner} and status='failed' and created_at >= now() - interval '24 hours'`,
    ]);

    const config = configRows[0] || {
      email_recipients: [],
      whatsapp_recipients: [],
      stagnation_hours: 24,
      alert_on_wrong_leads: true,
      alert_on_missing_fields: true,
      alert_on_dialer_stagnation: true,
      alert_on_ingestion_failure: true,
    };

    const rawAnomalies = detectOperationalAnomalies({
      leads: leadRows as unknown as CrmLeadRecord[],
      recentCallCount24h: Number(callStatsRows[0]?.recent_count || 0),
      failedIngestionJobs24h: Number(failedJobRows[0]?.failed_count || 0),
      lastCallAt: (callStatsRows[0]?.last_call_at as string | null) ?? null,
      stagnationHoursThreshold: Number(config.stagnation_hours || 24),
    });

    const filteredAnomalies = rawAnomalies.filter((a) => {
      if (a.category === 'wrong_lead' && config.alert_on_wrong_leads === false) return false;
      if (a.category === 'missing_lead_info' && config.alert_on_missing_fields === false) return false;
      if (a.category === 'dialer_stagnation' && config.alert_on_dialer_stagnation === false) return false;
      if (a.category === 'ingestion_failure' && config.alert_on_ingestion_failure === false) return false;
      return true;
    });

    const emailRecipients = Array.isArray(config.email_recipients)
      ? (config.email_recipients as string[])
      : [];
    const whatsappRecipients = Array.isArray(config.whatsapp_recipients)
      ? (config.whatsapp_recipients as string[])
      : [];

    if (filteredAnomalies.length === 0) {
      return reply({
        anomaliesDetected: 0,
        dispatchResults: [],
        message: 'No active data or dialer anomalies detected.',
      });
    }

    const summaryLines = filteredAnomalies.map(
      (a, idx) => `${idx + 1}. [${a.severity.toUpperCase()}] ${a.title} — ${a.description}`
    );
    const subject = `[AI-TeleSuite Alert] ${filteredAnomalies.length} CRM / Dialer Issue(s) Detected`;
    const body = `Operational & Data Quality Scan:\n\n${summaryLines.join('\n\n')}`;

    const dispatchResults = await dispatchAlertNotification({
      subject,
      message: body,
      emailRecipients,
      whatsappRecipients,
    });

    for (const anomaly of filteredAnomalies) {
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
      anomaliesDetected: filteredAnomalies.length,
      dispatchResults,
    });
  } catch {
    return reply({ error: 'Alert scan failed' }, 503);
  }
}
