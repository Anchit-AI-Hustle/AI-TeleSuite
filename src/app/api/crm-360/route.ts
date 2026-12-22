import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizedUserId } from '@/lib/auth/require-auth';
import { optionalDate, optionalTimestamp } from '@/lib/api/fields';
import { getCrmDb } from '@/lib/crm/db';
import { normalizeCrmPhone } from '@/lib/crm-phone';
import { computeClosedLoopMetrics, type CrmLeadRecord, type ClosedLoopEventRecord, type ClosedLoopJobRecord } from '@/lib/crm/intelligence';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function access(req: NextRequest) {
  return authorizedUserId(req, 'agent');
}

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(req: NextRequest) {
  const owner = await access(req);
  if (!owner) return reply({ error: 'Sign in required' }, 401);

  const leadId = req.nextUrl.searchParams.get('leadId');
  if (leadId !== null && !z.string().uuid().safeParse(leadId).success) {
    return reply({ error: 'Invalid contact identifier' }, 400);
  }
  const includeMetrics = req.nextUrl.searchParams.get('includeMetrics') !== 'false';

  try {
    const q = await getCrmDb();
    if (leadId) {
      const [contact] = await q`select id from ats_crm_leads where owner_id=${owner} and id=${leadId} and archived_at is null`;
      if (!contact) return reply({ error: 'Contact not found' }, 404);
    }
    const [accounts, opportunities, subscriptions, tasks, events, cases, leads, jobs, revenueEvents] = await Promise.all([
      leadId ? Promise.resolve([]) : q`select * from ats_crm_accounts where owner_id=${owner} order by updated_at desc limit 200`,
      leadId
        ? q`select * from ats_crm_opportunities where owner_id=${owner} and lead_id=${leadId} order by updated_at desc limit 100`
        : q`select * from ats_crm_opportunities where owner_id=${owner} order by updated_at desc limit 300`,
      leadId
        ? q`select * from ats_crm_subscriptions where owner_id=${owner} and lead_id=${leadId} order by updated_at desc limit 100`
        : q`select * from ats_crm_subscriptions where owner_id=${owner} order by updated_at desc limit 300`,
      leadId
        ? q`select * from ats_crm_tasks where owner_id=${owner} and lead_id=${leadId} order by created_at desc limit 100`
        : q`select * from ats_crm_tasks where owner_id=${owner} order by created_at desc limit 300`,
      leadId
        ? q`select * from ats_crm_events where owner_id=${owner} and lead_id=${leadId} order by created_at desc limit 100`
        : q`select * from ats_crm_events where owner_id=${owner} order by created_at desc limit 200`,
      leadId
        ? q`select * from ats_crm_cases where owner_id=${owner} and lead_id=${leadId} order by created_at desc limit 100`
        : q`select * from ats_crm_cases where owner_id=${owner} order by created_at desc limit 200`,
      includeMetrics ? q`select id, name, phone, product, source, consent, stage, notes, archived_at, details from ats_crm_leads where owner_id=${owner}` : Promise.resolve([]),
      includeMetrics ? q`select overall_score, jsonb_build_object('needsQaReview', analysis_json->'needsQaReview') as analysis_json from ats_automation_jobs where owner_id=${owner} and overall_score is not null` : Promise.resolve([]),
      // Money totals read every order, not the 200 latest timeline events.
      includeMetrics ? q`select lead_id, kind, detail from ats_crm_events where owner_id=${owner} and kind in ('order','renewal','refund')` : Promise.resolve([]),
    ]);

    const closedLoopMetrics = includeMetrics ? computeClosedLoopMetrics({
      leads: leads as CrmLeadRecord[],
      events: revenueEvents as ClosedLoopEventRecord[],
      jobs: jobs as ClosedLoopJobRecord[],
    }) : undefined;

    return reply({ accounts, opportunities, subscriptions, tasks, events, cases, closedLoopMetrics });
  } catch {
    return reply({ error: 'CRM 360 database unavailable' }, 503);
  }
}

const accountInput = z.object({
  kind: z.literal('account'),
  name: z.string().trim().min(1).max(160),
  accountType: z.enum(['individual', 'household', 'corporate']).default('individual'),
  industry: z.string().trim().max(120).default(''),
  city: z.string().trim().max(100).default(''),
  website: z.string().trim().max(200).default(''),
  notes: z.string().trim().max(1000).default(''),
});

const opportunityInput = z.object({
  kind: z.literal('opportunity'),
  leadId: z.string().uuid(),
  accountId: z.string().uuid().optional().nullable(),
  product: z.string().trim().min(1).max(100),
  title: z.string().trim().min(1).max(160),
  dealValue: z.number().min(0).max(100000000).default(0),
  currency: z.string().trim().max(10).default('INR'),
  probability: z.number().int().min(0).max(100).default(30),
  stage: z
    .enum(['discovery', 'proposal', 'negotiation', 'closed-won', 'closed-lost'])
    .default('discovery'),
  isCrossSell: z.boolean().default(false),
  expectedCloseDate: optionalDate,
});

const subscriptionInput = z.object({
  kind: z.literal('subscription'),
  leadId: z.string().uuid(),
  product: z.string().trim().min(1).max(100),
  planName: z.string().trim().min(1).max(120),
  status: z.enum(['active', 'expiring', 'expired', 'cancelled']).default('active'),
  amount: z.number().min(0).max(100000000).default(0),
  currency: z.string().trim().max(10).default('INR'),
  startedAt: optionalDate,
  renewalDate: optionalDate,
  externalSubscriptionId: z.string().trim().max(120).default(''),
});

const taskInput = z.object({
  kind: z.literal('task'),
  leadId: z.string().uuid().optional().nullable(),
  product: z.string().trim().min(1).max(100).default('General'),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(1000).default(''),
  priority: z.enum(['high', 'medium', 'low']).default('medium'),
  assignedAgent: z.string().trim().max(120).default(''),
  dueAt: optionalTimestamp,
});

const bulkLeadsInput = z.object({
  kind: z.literal('bulk_leads'),
  product: z.string().trim().min(1).max(100),
  rows: z
    .array(
      z.object({
        name: z.string().trim().default(''),
        phone: z.string().trim().default(''),
        source: z.string().trim().default('CSV Import'),
        consent: z.boolean().default(false),
        email: z.string().trim().default(''),
        city: z.string().trim().default(''),
        language: z.string().trim().default(''),
        cohort: z.string().trim().default(''),
        plan: z.string().trim().default(''),
        company: z.string().trim().default(''),
        profession: z.string().trim().default(''),
      })
    )
    .min(1)
    .max(500),
});

const mergeLeadsInput = z.object({
  kind: z.literal('merge_leads'),
  primaryLeadId: z.string().uuid(),
  duplicateLeadIds: z.array(z.string().uuid()).min(1).max(10),
});

const lifecycleEventInput = z.object({
  kind: z.literal('lifecycle_event'),
  leadId: z.string().uuid(),
  eventType: z.enum(['order', 'refund', 'renewal']),
  product: z.string().trim().min(1).max(100),
  amount: z.number().min(0).max(100000000),
  currency: z.string().trim().max(10).default('INR'),
  externalOrderId: z.string().trim().max(120).default(''),
});

const supportCaseInput = z.object({
  kind: z.literal('case'),
  leadId: z.string().uuid(),
  product: z.string().trim().min(1).max(100),
  subject: z.string().trim().min(2).max(200),
  description: z.string().trim().max(2000).default(''),
  severity: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  assignedAgent: z.string().trim().max(120).default(''),
  slaDueAt: optionalTimestamp,
});

const postSchema = z.discriminatedUnion('kind', [
  accountInput,
  opportunityInput,
  subscriptionInput,
  taskInput,
  bulkLeadsInput,
  lifecycleEventInput,
  mergeLeadsInput,
  supportCaseInput,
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

    if (d.kind === 'case') {
      const rows = await q`
        insert into ats_crm_cases (owner_id, lead_id, product, subject, description, severity, status, assigned_agent, sla_due_at)
        select ${owner}, lead.id, lead.product, ${d.subject}, ${d.description}, ${d.severity}, 'open', ${d.assignedAgent}, ${d.slaDueAt}::timestamptz
        from ats_crm_leads lead
        where lead.owner_id=${owner} and lead.id=${d.leadId} and lead.archived_at is null and lead.product=${d.product}
        returning *
      `;
      if (!rows.length) return reply({ error: 'Active contact not found for the selected product' }, 404);
      await q`
        insert into ats_crm_events (owner_id, lead_id, kind, detail)
        values (${owner}, ${d.leadId}, 'support_case_opened', ${JSON.stringify({ subject: d.subject, severity: d.severity })}::jsonb)
      `;
      return reply({ supportCase: rows[0] }, 201);
    }

    if (d.kind === 'account') {
      const rows = await q`
        insert into ats_crm_accounts (owner_id, name, account_type, industry, city, website, notes)
        values (${owner}, ${d.name}, ${d.accountType}, ${d.industry}, ${d.city}, ${d.website}, ${d.notes})
        returning *
      `;
      return reply({ account: rows[0] }, 201);
    }

    if (d.kind === 'opportunity') {
      const rows = await q`
        with new_opportunity as (
          insert into ats_crm_opportunities (owner_id, lead_id, account_id, product, title, deal_value, currency, probability, stage, is_cross_sell, expected_close_date)
          select ${owner}, lead.id, ${d.accountId ?? null}, lead.product, ${d.title}, ${d.dealValue}, ${d.currency}, ${d.probability}, ${d.stage}, ${d.isCrossSell}, ${d.expectedCloseDate}::date
          from ats_crm_leads lead
          where lead.owner_id=${owner} and lead.id=${d.leadId} and lead.product=${d.product} and lead.archived_at is null
            and (${d.accountId ?? null}::uuid is null or exists (
              select 1 from ats_crm_accounts where owner_id=${owner} and id=${d.accountId ?? null}
            ))
          returning *
        ), new_event as (
          insert into ats_crm_events (owner_id, lead_id, kind, detail)
          select owner_id, lead_id, 'opportunity_created',
            jsonb_build_object('title', title, 'product', product, 'dealValue', deal_value, 'isCrossSell', is_cross_sell)
          from new_opportunity
        )
        select * from new_opportunity
      `;
      if (!rows.length) return reply({ error: 'The active contact or linked account is no longer available.' }, 404);
      return reply({ opportunity: rows[0] }, 201);
    }

    if (d.kind === 'subscription') {
      const rows = await q`
        insert into ats_crm_subscriptions (owner_id, lead_id, product, plan_name, status, amount, currency, started_at, renewal_date, external_subscription_id)
        select ${owner}, lead.id, ${d.product}, ${d.planName}, ${d.status}, ${d.amount}, ${d.currency}, ${d.startedAt}::date, ${d.renewalDate}::date, ${d.externalSubscriptionId}
        from ats_crm_leads lead where lead.owner_id=${owner} and lead.id=${d.leadId} and lead.archived_at is null
        returning *
      `;
      if (!rows.length) return reply({ error: 'Active contact not found' }, 404);
      await q`
        insert into ats_crm_events (owner_id, lead_id, kind, detail)
        values (${owner}, ${d.leadId}, 'subscription_recorded', ${JSON.stringify({ product: d.product, planName: d.planName, status: d.status })}::jsonb)
      `;
      return reply({ subscription: rows[0] }, 201);
    }

    if (d.kind === 'task') {
      if (d.leadId) {
        const owned = await q`select id from ats_crm_leads where owner_id=${owner} and id=${d.leadId} and archived_at is null`;
        if (!owned.length) return reply({ error: 'Active contact not found' }, 404);
      }
      const rows = await q`
        insert into ats_crm_tasks (owner_id, lead_id, product, title, description, priority, assigned_agent, due_at, source)
        values (${owner}, ${d.leadId ?? null}, ${d.product}, ${d.title}, ${d.description}, ${d.priority}, ${d.assignedAgent}, ${d.dueAt}, 'manual')
        returning *
      `;
      if (d.leadId) {
        await q`
          insert into ats_crm_events (owner_id, lead_id, kind, detail)
          values (${owner}, ${d.leadId}, 'task_created', ${JSON.stringify({ title: d.title, priority: d.priority })}::jsonb)
        `;
      }
      return reply({ task: rows[0] }, 201);
    }

    if (d.kind === 'lifecycle_event') {
      const leadRows = await q`
        select id, consent from ats_crm_leads
        where owner_id=${owner} and id=${d.leadId}
        limit 1
      `;
      if (!leadRows.length || !leadRows[0].consent) {
        return reply(
          { error: 'Closed-loop order/refund/renewal events require a consented lead identifier.' },
          400
        );
      }
      const rows = await q`
        insert into ats_crm_events (owner_id, lead_id, kind, detail)
        values (
          ${owner},
          ${d.leadId},
          ${d.eventType},
          ${JSON.stringify({
            eventType: d.eventType,
            product: d.product,
            amount: d.amount,
            currency: d.currency,
            externalOrderId: d.externalOrderId,
          })}::jsonb
        )
        returning *
      `;
      return reply({ event: rows[0] }, 201);
    }

    if (d.kind === 'merge_leads') {
      const duplicateIds = [...new Set(d.duplicateLeadIds)].filter(id => id !== d.primaryLeadId);
      if (!duplicateIds.length) return reply({ error: 'Select at least one distinct duplicate contact.' }, 400);
      const ids = [d.primaryLeadId, ...duplicateIds];
      const records = await Promise.all(ids.map(id => q`
        select id, name, phone, product, consent, stage, notes, details, archived_at
        from ats_crm_leads where owner_id=${owner} and id=${id} and archived_at is null limit 1
      `));
      const selected = records.flat() as Array<{id:string;name:string;phone:string;product:string;consent:boolean;stage:string;notes:string;details:Record<string,unknown>|null;archived_at:string|null}>;
      if (selected.length !== ids.length) return reply({ error: 'One or more contacts are missing, archived, or inaccessible.' }, 404);
      const primary = selected.find(row => row.id === d.primaryLeadId)!;
      const canonicalPhone = normalizeCrmPhone(primary.phone);
      if (!canonicalPhone || selected.some(row => row.product !== primary.product || normalizeCrmPhone(row.phone) !== canonicalPhone)) {
        return reply({ error: 'Merge is restricted to contacts with the same verified phone number and product. Cross-product records must remain separate.' }, 409);
      }
      const mergedDetails = Object.assign({}, ...selected.filter(row => row.id !== primary.id).map(row => row.details || {}), primary.details || {});
      const mergedNotes = [...new Set(selected.map(row => String(row.notes || '').trim()).filter(Boolean))].join('\n\n').slice(0, 2000);
      // Consent is deliberately conservative: one opt-out keeps the merged identity suppressed.
      const mergedConsent = selected.every(row => row.consent === true);
      const mergedStage = selected.some(row => row.stage === 'opted-out') ? 'opted-out' : (!mergedConsent ? 'new' : primary.stage);
      const statements = [
        q`update ats_crm_leads set details=${JSON.stringify(mergedDetails)}::jsonb, notes=${mergedNotes}, consent=${mergedConsent}, stage=${mergedStage}, updated_at=now() where owner_id=${owner} and id=${primary.id}`,
        ...duplicateIds.flatMap(id => [
          q`update ats_call_logs set lead_id=${primary.id} where owner_id=${owner} and lead_id=${id}`,
          q`update ats_crm_opportunities set lead_id=${primary.id} where owner_id=${owner} and lead_id=${id}`,
          q`update ats_crm_subscriptions set lead_id=${primary.id} where owner_id=${owner} and lead_id=${id}`,
          q`update ats_crm_tasks set lead_id=${primary.id} where owner_id=${owner} and lead_id=${id}`,
          q`update ats_crm_events set lead_id=${primary.id} where owner_id=${owner} and lead_id=${id}`,
          q`update ats_engagement_drafts set lead_id=${primary.id} where owner_id=${owner} and lead_id=${id}`,
          q`update ats_creative_assets set lead_id=${primary.id} where owner_id=${owner} and lead_id=${id}`,
          q`update ats_crm_leads set archived_at=now(), updated_at=now() where owner_id=${owner} and id=${id} and archived_at is null`,
        ]),
        q`insert into ats_crm_events (owner_id, lead_id, kind, detail) values (${owner}, ${primary.id}, 'contacts_merged', ${JSON.stringify({ mergedLeadIds: duplicateIds, mergedCount: duplicateIds.length, consentPreserved: mergedConsent, product: primary.product })}::jsonb)`,
      ];
      await q.transaction(statements);
      return reply({ ok: true, primaryLeadId: primary.id, mergedCount: duplicateIds.length, consent: mergedConsent, stage: mergedStage });
    }

    // Bulk lead import with strict phone validation & deduplication
    const errors: Array<{ row: number; name: string; phone: string; reason: string }> = [];
    const valid: Array<Record<string, unknown>> = [];

    d.rows.forEach((row, i) => {
      const canonical = normalizeCrmPhone(row.phone);
      if (row.name.length < 2) {
        errors.push({ row: i + 1, name: row.name, phone: row.phone, reason: 'Missing or invalid name' });
      } else if (!canonical) {
        errors.push({ row: i + 1, name: row.name, phone: row.phone, reason: 'Invalid phone number' });
      } else {
        const { name, phone: _phone, source, consent, ...details } = row;
        valid.push({ name, phone: canonical, source: source || 'CSV Import', consent, details });
      }
    });

    // One statement for the whole file: a query per row is 500 round trips.
    const insertedRows = valid.length
      ? await q`
          insert into ats_crm_leads (owner_id, name, phone, product, source, consent, stage, details)
          select ${owner}::uuid, r.name, r.phone, ${d.product}, r.source, r.consent, 'new', r.details
          from jsonb_to_recordset(${JSON.stringify(valid)}::jsonb) as r(name text, phone text, source text, consent boolean, details jsonb)
          on conflict (owner_id, phone, product) do nothing
          returning id
        `
      : [];
    const inserted = insertedRows.length;
    const duplicates = valid.length - inserted;

    return reply({ inserted, duplicates, errors }, 201);
  } catch {
    return reply({ error: 'CRM 360 operation failed' }, 503);
  }
}

const patchSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('task'),
    id: z.string().uuid(),
    status: z.enum(['open', 'in-progress', 'completed', 'cancelled']),
  }),
  z.object({
    kind: z.literal('opportunity'),
    id: z.string().uuid(),
    stage: z.enum(['discovery', 'proposal', 'negotiation', 'closed-won', 'closed-lost']),
    probability: z.number().int().min(0).max(100).optional(),
  }),
  z.object({
    kind: z.literal('archive_lead'),
    id: z.string().uuid(),
    archived: z.boolean(),
  }),
  z.object({
    kind: z.literal('assign_leads'),
    leadIds: z.array(z.string().uuid()).min(1).max(200),
    assignedAgent: z.string().trim().min(1).max(120),
  }),
  z.object({
    kind: z.literal('update_lead_stage'),
    id: z.string().uuid(),
    stage: z.enum(['new', 'contacted', 'qualified', 'follow-up', 'won', 'lost', 'opted-out']),
  }),
  z.object({
    kind: z.literal('case'),
    id: z.string().uuid(),
    status: z.enum(['open', 'in_progress', 'pending_customer', 'escalated', 'resolved', 'closed']),
    resolutionNotes: z.string().trim().max(2000).optional(),
  }),
]);

export async function PATCH(req: NextRequest) {
  const owner = await access(req);
  if (!owner) return reply({ error: 'Sign in required' }, 401);
  if (req.headers.get('origin') !== req.nextUrl.origin) {
    return reply({ error: 'Invalid origin' }, 403);
  }

  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return reply({ error: 'Invalid update payload' }, 400);

  const d = parsed.data;
  try {
    const q = await getCrmDb();
    if (d.kind === 'case') {
      const rows = await q`
        update ats_crm_cases
        set status=${d.status}, resolution_notes=coalesce(${d.resolutionNotes ?? null}, resolution_notes), updated_at=now()
        where owner_id=${owner} and id=${d.id}
        returning id
      `;
      if (!rows.length) return reply({ error: 'Support case not found' }, 404);
      return reply({ ok: true });
    }
    if (d.kind === 'task') {
      const rows = await q`update ats_crm_tasks set status=${d.status}, updated_at=now() where owner_id=${owner} and id=${d.id} returning id`;
      if (!rows.length) return reply({ error: 'Task not found' }, 404);
      return reply({ ok: true });
    }
    if (d.kind === 'opportunity') {
      const rows = await q`
        update ats_crm_opportunities
        set stage=${d.stage}, probability=coalesce(${d.probability ?? null}, probability), updated_at=now()
        where owner_id=${owner} and id=${d.id}
        returning id
      `;
      if (!rows.length) return reply({ error: 'Opportunity not found' }, 404);
      return reply({ ok: true });
    }
    if (d.kind === 'assign_leads') {
      // One statement: the event and the count cover only contacts that were changed.
      const rows = await q`
        with assigned as (
          update ats_crm_leads
          set details = jsonb_set(coalesce(details, '{}'::jsonb), '{assignedAgent}', to_jsonb(${d.assignedAgent}::text), true),
              updated_at = now()
          where owner_id=${owner}
            and id in (select value::uuid from jsonb_array_elements_text(${JSON.stringify(d.leadIds)}::jsonb))
          returning id
        )
        insert into ats_crm_events (owner_id, lead_id, kind, detail)
        select ${owner}::uuid, id, 'lead_reassigned', jsonb_build_object('assignedAgent', ${d.assignedAgent}::text) from assigned
        returning lead_id
      `;
      if (!rows.length) return reply({ error: 'None of these contacts were found' }, 404);
      return reply({ ok: true, count: rows.length });
    }
    if (d.kind === 'update_lead_stage') {
      const rows = await q`
        update ats_crm_leads
        set stage=${d.stage},
            consent=case when ${d.stage}='opted-out' then false else consent end,
            updated_at=now()
        where owner_id=${owner} and id=${d.id} and (consent or ${d.stage} in ('new','opted-out'))
        returning id
      `;
      if (!rows.length) return reply({ error: 'Lead not found or consent required' }, 400);
      await q`
        insert into ats_crm_events (owner_id, lead_id, kind, detail)
        values (${owner}, ${d.id}, 'stage_changed', ${JSON.stringify({ stage: d.stage })}::jsonb)
      `;
      return reply({ ok: true });
    }
    const rows = await q`
      update ats_crm_leads
      set archived_at=${d.archived ? new Date().toISOString() : null}, updated_at=now()
      where owner_id=${owner} and id=${d.id}
      returning id
    `;
    if (!rows.length) return reply({ error: 'Contact not found' }, 404);
    return reply({ ok: true });
  } catch {
    return reply({ error: 'Update failed' }, 503);
  }
}
