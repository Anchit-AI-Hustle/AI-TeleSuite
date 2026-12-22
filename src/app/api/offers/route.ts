import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizedUserId } from '@/lib/auth/require-auth';
import { optionalDate } from '@/lib/api/fields';
import { getCrmDb } from '@/lib/crm/db';
import {
  DEFAULT_OFFER_SCHEMES,
  getVerifiedOffersForContext,
  mergeOffersWithDefaults,
  type OfferScheme,
} from '@/lib/crm/offers';
import { resolveCanonicalProductName } from '@/lib/products/catalog';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function access(req: NextRequest) {
  return authorizedUserId(req, 'agent');
}

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

function rowToOffer(r: Record<string, unknown>): OfferScheme {
  return {
    id: String(r.id),
    product: resolveCanonicalProductName(String(r.product || 'General')),
    code: String(r.code || ''),
    title: String(r.title || ''),
    segment: (r.segment === 'B2B' || r.segment === 'Both' ? r.segment : 'B2C') as OfferScheme['segment'],
    planTier: String(r.plan_tier || ''),
    discountSummary: String(r.discount_summary || ''),
    cohortEligibility: Array.isArray(r.cohort_eligibility)
      ? r.cohort_eligibility.map((x) => String(x))
      : [],
    b2bMinSeats: r.b2b_min_seats != null ? Number(r.b2b_min_seats) : undefined,
    b2bMaxSeats: r.b2b_max_seats != null ? Number(r.b2b_max_seats) : undefined,
    validFrom: r.valid_from ? String(r.valid_from).slice(0, 10) : undefined,
    validTo: r.valid_to ? String(r.valid_to).slice(0, 10) : undefined,
    checkoutUrl: String(r.checkout_url || ''),
    scriptTalkingPoint: String(r.script_talking_point || ''),
    terms: String(r.terms || ''),
    active: r.active !== false,
  };
}

export async function GET(req: NextRequest) {
  const owner = await access(req);
  if (!owner) return reply({ error: 'Sign in required' }, 401);

  const productParam = req.nextUrl.searchParams.get('product') || '';
  const segmentParam = req.nextUrl.searchParams.get('segment');
  const cohortParam = req.nextUrl.searchParams.get('cohort') || '';
  const seatsParam = Number(req.nextUrl.searchParams.get('seats') || '0');

  let stored: OfferScheme[] = [];
  try {
    const q = await getCrmDb();
    const rows = (await q`
      select * from ats_product_offers
      where owner_id=${owner}
      order by updated_at desc
      limit 200
    `) as Array<Record<string, unknown>>;
    stored = rows.map(rowToOffer);
  } catch {
    stored = [];
  }

  const allOffers = mergeOffersWithDefaults(stored);
  const segment =
    segmentParam === 'B2B' || segmentParam === 'B2C' ? segmentParam : undefined;
  const verified = getVerifiedOffersForContext({
    offers: allOffers,
    product: productParam || 'General',
    segment,
    cohort: cohortParam || undefined,
    seats: seatsParam > 0 ? seatsParam : undefined,
  });

  return reply({
    offers: allOffers,
    approvedOffers: verified.approvedOffers,
    blockedOffers: verified.blockedOffers,
    defaultsCount: DEFAULT_OFFER_SCHEMES.length,
  });
}

const upsertOfferSchema = z.object({
  product: z.string().trim().min(1).max(100),
  code: z.string().trim().min(2).max(60),
  title: z.string().trim().min(2).max(160),
  segment: z.enum(['B2C', 'B2B', 'Both']).default('B2C'),
  planTier: z.string().trim().max(160).default(''),
  discountSummary: z.string().trim().min(3).max(500),
  cohortEligibility: z.array(z.string().trim().max(100)).max(25).default([]),
  b2bMinSeats: z.number().int().min(1).max(100000).optional().nullable(),
  b2bMaxSeats: z.number().int().min(1).max(100000).optional().nullable(),
  validFrom: optionalDate,
  validTo: optionalDate,
  checkoutUrl: z.string().trim().max(2048).default(''),
  scriptTalkingPoint: z.string().trim().max(600).default(''),
  terms: z.string().trim().max(500).default(''),
  active: z.boolean().default(true),
});

export async function POST(req: NextRequest) {
  const owner = await access(req);
  if (!owner) return reply({ error: 'Sign in required' }, 401);
  if (req.headers.get('origin') !== req.nextUrl.origin) {
    return reply({ error: 'Invalid origin' }, 403);
  }

  const parsed = upsertOfferSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return reply(
      { error: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') },
      400
    );
  }

  const d = parsed.data;
  if (d.validFrom && d.validTo && d.validTo < d.validFrom) {
    return reply({ error: 'validTo must be on or after validFrom.' }, 400);
  }
  const canonicalProduct = resolveCanonicalProductName(d.product);
  const normalizedCode = d.code.toUpperCase().replace(/\s+/g, '-');

  if (d.checkoutUrl) {
    try {
      const u = new URL(d.checkoutUrl);
      if (u.protocol !== 'https:') throw new Error('HTTPS required');
    } catch {
      return reply({ error: 'checkoutUrl must be a valid HTTPS URL.' }, 400);
    }
  }

  try {
    const q = await getCrmDb();
    const rows = (await q`
      insert into ats_product_offers (
        owner_id, product, code, title, segment, plan_tier, discount_summary,
        cohort_eligibility, b2b_min_seats, b2b_max_seats, valid_from, valid_to,
        checkout_url, script_talking_point, terms, active
      ) values (
        ${owner}, ${canonicalProduct}, ${normalizedCode}, ${d.title}, ${d.segment},
        ${d.planTier}, ${d.discountSummary}, ${JSON.stringify(d.cohortEligibility)}::jsonb,
        ${d.b2bMinSeats ?? null}, ${d.b2bMaxSeats ?? null},
        ${d.validFrom}, ${d.validTo},
        ${d.checkoutUrl}, ${d.scriptTalkingPoint}, ${d.terms}, ${d.active}
      )
      on conflict (owner_id, product, code) do update set
        title = excluded.title,
        segment = excluded.segment,
        plan_tier = excluded.plan_tier,
        discount_summary = excluded.discount_summary,
        cohort_eligibility = excluded.cohort_eligibility,
        b2b_min_seats = excluded.b2b_min_seats,
        b2b_max_seats = excluded.b2b_max_seats,
        valid_from = excluded.valid_from,
        valid_to = excluded.valid_to,
        checkout_url = excluded.checkout_url,
        script_talking_point = excluded.script_talking_point,
        terms = excluded.terms,
        active = excluded.active,
        updated_at = now()
      returning *
    `) as Array<Record<string, unknown>>;

    return reply({ offer: rowToOffer(rows[0]) }, 201);
  } catch {
    return reply({ error: 'Failed to save product offer' }, 503);
  }
}

export async function DELETE(req: NextRequest) {
  const owner = await access(req);
  if (!owner) return reply({ error: 'Sign in required' }, 401);
  if (req.headers.get('origin') !== req.nextUrl.origin) {
    return reply({ error: 'Invalid origin' }, 403);
  }

  const parsed = z
    .object({ id: z.string().uuid() })
    .safeParse(await req.json().catch(() => null));
  if (!parsed.success) return reply({ error: 'Invalid offer id' }, 400);

  try {
    const q = await getCrmDb();
    await q`delete from ats_product_offers where owner_id=${owner} and id=${parsed.data.id}`;
    return reply({ ok: true });
  } catch {
    return reply({ error: 'Failed to delete offer' }, 503);
  }
}
