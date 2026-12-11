import { NextRequest, NextResponse } from 'next/server';
import { neon } from '@neondatabase/serverless';
import { SESSION_COOKIE, sessionSecret, verifySessionToken } from '@/lib/auth/session';
import { databaseUrl } from '@/lib/auth/users';
import { z } from 'zod';
import { normalizeCrmPhone } from '@/lib/crm-phone';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const stages = ['new', 'contacted', 'qualified', 'follow-up', 'won', 'lost', 'opted-out'] as const;

const details = z
  .object({
    profession: z.string().trim().max(160).default(''),
    designation: z.string().trim().max(160).default(''),
    company: z.string().trim().max(160).default(''),
    industry: z.string().trim().max(160).default(''),
    department: z.string().trim().max(160).default(''),
    seniority: z.string().trim().max(160).default(''),
    companySize: z.string().trim().max(160).default(''),
    state: z.string().trim().max(160).default(''),
    country: z.string().trim().max(160).default(''),
    pinCode: z.string().trim().max(160).default(''),
    alternatePhone: z.string().trim().max(160).default(''),
    preferredChannel: z.string().trim().max(160).default(''),
    preferredTime: z.string().trim().max(160).default(''),
    customerType: z.string().trim().max(160).default(''),
    subscriptionStatus: z.string().trim().max(160).default(''),
    subscriptionId: z.string().trim().max(160).default(''),
    renewalDate: z.string().trim().max(160).default(''),
    interests: z.string().trim().max(500).default(''),
    requirements: z.string().trim().max(500).default(''),
    objections: z.string().trim().max(500).default(''),
    referralSource: z.string().trim().max(160).default(''),
    assignedAgent: z.string().trim().max(160).default(''),
    accountName: z.string().trim().max(160).default(''),
    decisionRole: z.string().trim().max(160).default(''),
    website: z.string().trim().max(160).default(''),
    customerSince: z.string().trim().max(160).default(''),
    email: z.union([z.literal(''), z.string().email().max(254)]).default(''),
    city: z.string().trim().max(100).default(''),
    language: z.string().trim().max(80).default(''),
    cohort: z.string().trim().max(120).default(''),
    plan: z.string().trim().max(120).default(''),
    externalId: z.string().trim().max(160).default(''),
    followUpAt: z.string().datetime({ offset: true }).nullable().default(null),
  })
  .strict();

const lead = z
  .object({
    name: z.string().trim().min(1).max(120),
    phone: z.string().transform((v, ctx) => {
      const p = normalizeCrmPhone(v);
      if (!p) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Enter a valid 10-digit Indian mobile number or international number with country code',
        });
        return z.NEVER;
      }
      return p;
    }),
    product: z.string().trim().min(1).max(100),
    source: z.string().trim().min(1).max(120),
    consent: z.boolean(),
    stage: z.enum(stages).default('new'),
    notes: z.string().max(2000).default(''),
    details: details.default({}),
  })
  .strict();

async function access(req: NextRequest) {
  return verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value, sessionSecret());
}

async function db() {
  const url = databaseUrl();
  if (!url) throw Error('Database unavailable');
  const q = neon(url);
  await q`create table if not exists ats_crm_leads (id uuid primary key default gen_random_uuid(), owner_id uuid not null, name text not null, phone text not null, product text not null, source text not null, consent boolean not null default false, stage text not null default 'new', notes text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(owner_id,phone,product))`;
  await q`alter table ats_crm_leads add column if not exists details jsonb not null default '{}'::jsonb`;
  await q`alter table ats_crm_leads add column if not exists archived_at timestamptz`;
  return q;
}

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(req: NextRequest) {
  const owner = await access(req);
  if (!owner) return reply({ error: 'Sign in required' }, 401);
  try {
    const q = await db();
    const rows = await q`select id,name,phone,product,source,consent,stage,notes,details,archived_at,created_at,updated_at from ats_crm_leads where owner_id=${owner} order by updated_at desc limit 1000`;
    return reply({ leads: rows });
  } catch {
    return reply({ error: 'CRM database unavailable' }, 503);
  }
}

export async function POST(req: NextRequest) {
  const owner = await access(req);
  if (!owner) return reply({ error: 'Sign in required' }, 401);
  if (req.headers.get('origin') !== req.nextUrl.origin) return reply({ error: 'Invalid origin' }, 403);
  const parsed = lead.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return reply({ error: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') }, 400);
  }
  const d = parsed.data;
  if (!d.consent && !['new', 'opted-out'].includes(d.stage)) {
    return reply({ error: 'Contact consent required' }, 400);
  }
  try {
    const q = await db();
    const rows = await q`insert into ats_crm_leads(owner_id,name,phone,product,source,consent,stage,notes,details) values(${owner},${d.name},${d.phone},${d.product},${d.source},${d.consent},${d.stage},${d.notes},${JSON.stringify(d.details)}::jsonb) on conflict(owner_id,phone,product) do nothing returning id`;
    if (rows.length) return reply({ id: rows[0].id }, 201);
    const existing = await q`select id from ats_crm_leads where owner_id=${owner} and phone=${d.phone} and product=${d.product} limit 1`;
    return reply(
      { error: 'This contact already exists. Edit the existing record.', existingId: existing[0]?.id },
      409
    );
  } catch {
    return reply({ error: 'CRM database unavailable' }, 503);
  }
}

export async function PATCH(req: NextRequest) {
  const owner = await access(req);
  if (!owner) return reply({ error: 'Sign in required' }, 401);
  if (req.headers.get('origin') !== req.nextUrl.origin) return reply({ error: 'Invalid origin' }, 403);
  const parsed = z
    .object({ id: z.string().uuid(), stage: z.enum(stages), notes: z.string().max(2000), details: details.optional() })
    .strict()
    .safeParse(await req.json().catch(() => null));
  if (!parsed.success) return reply({ error: 'Invalid update' }, 400);
  const d = parsed.data;
  try {
    const q = await db();
    const rows = await q`update ats_crm_leads set stage=${d.stage},notes=${d.notes},details=coalesce(${d.details ? JSON.stringify(d.details) : null}::jsonb,details),consent=case when ${d.stage}='opted-out' then false else consent end,updated_at=now() where owner_id=${owner} and id=${d.id} and (consent or ${d.stage} in ('new','opted-out')) returning id`;
    return rows.length ? reply({ ok: true }) : reply({ error: 'Lead not found or consent missing' }, 404);
  } catch {
    return reply({ error: 'CRM database unavailable' }, 503);
  }
}

// Full contact edits are separate from stage changes. A revoked or opted-out
// contact cannot be advanced to a sales stage without an explicit consent event.
export async function PUT(req: NextRequest) {
  const owner = await access(req);
  if (!owner) return reply({ error: 'Sign in required' }, 401);
  if (req.headers.get('origin') !== req.nextUrl.origin) return reply({ error: 'Invalid origin' }, 403);

  const parsed = lead
    .extend({
      id: z.string().uuid(),
      consentEvidence: z.string().trim().max(500).default(''),
    })
    .safeParse(await req.json().catch(() => null));

  if (!parsed.success) {
    return reply({ error: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') }, 400);
  }
  const d = parsed.data;

  try {
    const q = await db();
    await q`create table if not exists ats_crm_events(id uuid primary key default gen_random_uuid(),owner_id uuid not null,lead_id uuid not null,kind text not null,detail jsonb not null default '{}'::jsonb,created_at timestamptz not null default now())`;

    const existingRows = await q`select id, consent, stage from ats_crm_leads where owner_id=${owner} and id=${d.id} limit 1`;
    if (!existingRows.length) {
      return reply({ error: 'Contact not found' }, 404);
    }

    const prior = existingRows[0] as { id: string; consent: boolean; stage: string };
    if (d.consent && !prior.consent && d.consentEvidence.trim().length === 0) {
      return reply({ error: 'Consent evidence is required when granting consent for an existing contact.' }, 400);
    }

    const nextStage =
      !d.consent && (prior.consent || prior.stage === 'opted-out')
        ? 'opted-out'
        : !d.consent
          ? 'new'
          : prior.stage === 'opted-out'
            ? 'new'
            : prior.stage;

    const updated = await q`
      update ats_crm_leads
      set name=${d.name},
          phone=${d.phone},
          source=${d.source},
          product=${d.product},
          consent=${d.consent},
          stage=${nextStage},
          notes=${d.notes},
          details=coalesce(details, '{}'::jsonb) || ${JSON.stringify(d.details)}::jsonb,
          updated_at=now()
      where owner_id=${owner} and id=${d.id}
      returning id
    `;

    if (!updated.length) {
      return reply({ error: 'Contact update failed' }, 404);
    }

    await q`
      insert into ats_crm_events(owner_id, lead_id, kind, detail)
      values(
        ${owner},
        ${d.id},
        'contact_updated',
        ${JSON.stringify({
          oldConsent: prior.consent,
          consent: d.consent,
          evidence: d.consentEvidence,
        })}::jsonb
      )
    `;

    return reply({ ok: true });
  } catch (e) {
    if ((e as { code?: string }).code === '23505') {
      return reply({ error: 'A contact already exists for this number and product' }, 409);
    }
    console.error('PUT /api/revenue-crm error:', e instanceof Error ? e.message : e);
    return reply({ error: 'CRM database unavailable' }, 503);
  }
}
