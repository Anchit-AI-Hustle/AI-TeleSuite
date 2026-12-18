import { getCrmDb } from '@/lib/crm/db';
import {
  formatVerifiedOffersForPrompt,
  getVerifiedOffersForContext,
  mergeOffersWithDefaults,
  type OfferScheme,
} from '@/lib/crm/offers';
import { resolveCanonicalProductName } from '@/lib/products/catalog';

export async function loadVerifiedOffersContext(params: {
  userId?: string | null;
  product: string;
  segment?: 'B2C' | 'B2B';
  cohort?: string;
  seats?: number;
}): Promise<{ approvedOffers: OfferScheme[]; promptBlock: string }> {
  let stored: OfferScheme[] = [];
  if (params.userId) {
    try {
      const q = await getCrmDb();
      const rows = (await q`
        select * from ats_product_offers where owner_id=${params.userId}::uuid limit 200
      `) as Array<Record<string, unknown>>;
      stored = rows.map((r) => ({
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
      }));
    } catch {
      stored = [];
    }
  }

  const allOffers = mergeOffersWithDefaults(stored);
  const { approvedOffers } = getVerifiedOffersForContext({
    offers: allOffers,
    product: params.product,
    segment: params.segment,
    cohort: params.cohort,
    seats: params.seats,
  });

  return {
    approvedOffers,
    promptBlock: formatVerifiedOffersForPrompt(approvedOffers),
  };
}
