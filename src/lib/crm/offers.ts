import { resolveCanonicalProductName } from '../products/catalog.ts';

export type CommercialSegment = 'B2C' | 'B2B' | 'Both';

export interface OfferScheme {
  id: string;
  product: string;
  code: string;
  title: string;
  segment: CommercialSegment;
  planTier: string;
  discountSummary: string;
  cohortEligibility: string[];
  b2bMinSeats?: number;
  b2bMaxSeats?: number;
  validFrom?: string;
  validTo?: string;
  checkoutUrl?: string;
  scriptTalkingPoint: string;
  terms: string;
  active: boolean;
  isDefault?: boolean;
}

export interface VerifiedOffersResult {
  approvedOffers: OfferScheme[];
  blockedOffers: Array<{ offer: OfferScheme; reason: string }>;
}

export const DEFAULT_OFFER_SCHEMES: OfferScheme[] = [
  {
    id: 'default-et-b2c-renew',
    product: 'ET',
    code: 'ET-RENEW',
    title: 'ET Prime Multi-Year Continuity Scheme',
    segment: 'B2C',
    planTier: '1-Year / 2-Years / 3-Years',
    discountSummary: 'Verified multi-year continuity slab — confirm live slab in ET Pricing KB before quoting final rupee figure.',
    cohortEligibility: ['Expired Users', 'Renewal', 'Loyalty & Retention', 'Payment Dropoff'],
    checkoutUrl: 'https://economictimes.indiatimes.com/plans.cms',
    scriptTalkingPoint: 'Lock in uninterrupted ET Prime access including Stock Reports Plus, ad-lite reading, and daily ePaper briefings on a multi-year continuity plan.',
    terms: 'Applies to eligible individual subscribers; verify active rate card on economictimes.indiatimes.com/plans.cms.',
    active: true,
    isDefault: true,
  },
  {
    id: 'default-et-b2c-recovery',
    product: 'ET',
    code: 'ET-RECOVERY',
    title: 'Assisted Checkout Dropoff Recovery',
    segment: 'B2C',
    planTier: '1-Year / 2-Years',
    discountSummary: 'Direct verified checkout link + side-by-side plan walkthrough with zero extra fee.',
    cohortEligibility: ['Payment Dropoff', 'Plan Page Dropoff', 'Paywall Dropoff'],
    checkoutUrl: 'https://economictimes.indiatimes.com/plans.cms',
    scriptTalkingPoint: 'I can send you the official ET Prime checkout link right now on WhatsApp or email so you can complete your membership in under a minute.',
    terms: 'No ad-hoc discounts beyond published ET Prime rate card.',
    active: true,
    isDefault: true,
  },
  {
    id: 'default-et-b2b-corp',
    product: 'ET',
    code: 'ET-B2B-CORP',
    title: 'ET Prime Corporate & Leadership Team Licensing',
    segment: 'B2B',
    planTier: 'Corporate Multi-Seat Annual (GST Invoice)',
    discountSummary: 'Volume seat slabs for 10+, 50+, and 200+ leadership/analyst seats with centralized billing and GST invoicing.',
    cohortEligibility: ['Business Owners', 'Corporate Executives', 'Financial Analysts', 'New Prospect Outreach', 'Inbound Enquiry'],
    b2bMinSeats: 5,
    checkoutUrl: 'https://economictimes.indiatimes.com/plans.cms',
    scriptTalkingPoint: 'For teams of 5 or more leaders or analysts, we offer corporate seat licensing with a single GST invoice, dedicated onboarding, and volume slab pricing.',
    terms: 'Requires company name, seat count, GSTIN for formal quote approval.',
    active: true,
    isDefault: true,
  },
  {
    id: 'default-toi-b2c-annual',
    product: 'TOI',
    code: 'TOI-ANNUAL',
    title: 'TOI+ Annual Reader Upgrade',
    segment: 'B2C',
    planTier: '1-Year',
    discountSummary: 'Lowest effective monthly cost vs Monthly billing with full ad-lite TOI+ & ePaper access.',
    cohortEligibility: ['Paywall Dropoff', 'Payment Dropoff', 'Expired Users', 'Young Professionals', 'Students'],
    checkoutUrl: 'https://timesofindia.indiatimes.com/toi-plus/faq',
    scriptTalkingPoint: 'Switching from monthly to the annual TOI+ plan brings down your effective monthly cost while keeping 200+ monthly exclusives and digital ePaper ad-lite.',
    terms: 'Quote verified plan pricing from official TOI+ page only.',
    active: true,
    isDefault: true,
  },
  {
    id: 'default-toi-b2b-campus',
    product: 'TOI',
    code: 'TOI-B2B-INST',
    title: 'TOI+ Institutional & Campus Bulk Access',
    segment: 'B2B',
    planTier: 'Institutional Annual Bulk License',
    discountSummary: 'Institutional domain/bulk licensing for universities, libraries, and corporate newsrooms.',
    cohortEligibility: ['Students', 'New Prospect Outreach', 'Inbound Enquiry'],
    b2bMinSeats: 25,
    checkoutUrl: 'https://timesofindia.indiatimes.com/toi-plus/faq',
    scriptTalkingPoint: 'For universities and institutions with 25+ readers, TOI+ provides bulk digital newsroom and ePaper access under a single annual institutional agreement.',
    terms: 'Subject to institutional verification and approved B2B proposal.',
    active: true,
    isDefault: true,
  },
  {
    id: 'default-th-b2c-yoga-bundle',
    product: 'timeshealth',
    code: 'TH-YOGA-BUNDLE',
    title: 'Times Health+ 2+1 & 6+6 Continuity Bundles',
    segment: 'B2C',
    planTier: '2+1 Months / 6+6 Months / 1-Year',
    discountSummary: 'Bonus continuity months on 2+1 and 6+6 yoga & preventive wellness bundles (includes live Mindful Monday sessions).',
    cohortEligibility: ['Plan Page Dropoff', 'Payment Dropoff', 'Paywall Dropoff', 'Renewal', 'New Prospect Outreach', 'Consented Cross-sell'],
    checkoutUrl: 'https://timeshealthplus.com/TH/plans',
    scriptTalkingPoint: 'With Times Health+, our 2+1 and 6+6 continuity bundles give you bonus months alongside live Mindful Monday yoga, nutrition guidance, and full portal tracking.',
    terms: 'Verify current bundle eligibility on timeshealthplus.com/TH/plans.',
    active: true,
    isDefault: true,
  },
  {
    id: 'default-th-b2b-wellness',
    product: 'timeshealth',
    code: 'TH-B2B-WELLNESS',
    title: 'Times Health+ Corporate Employee Wellness Program',
    segment: 'B2B',
    planTier: 'Corporate Wellness & Live Yoga Cohort (Quarterly / Annual)',
    discountSummary: 'Employee wellness memberships with live guided yoga sessions, preventive nutrition workshops, and HR engagement dashboards.',
    cohortEligibility: ['Corporate Executives', 'Business Owners', 'New Prospect Outreach', 'Inbound Enquiry'],
    b2bMinSeats: 15,
    checkoutUrl: 'https://timeshealthplus.com/TH/plans',
    scriptTalkingPoint: 'HR and leadership teams can enroll 15+ employees in Times Health+ with live guided yoga, desk-posture sessions, and preventive nutrition workshops under one corporate plan.',
    terms: 'Corporate proposal generated after confirming headcount and billing cycle.',
    active: true,
    isDefault: true,
  },
  {
    id: 'default-marathon-b2c',
    product: 'times-marathon',
    code: 'TM-RACE-REG',
    title: 'Times Marathon Individual Race Registration',
    segment: 'B2C',
    planTier: '5K Run / 10K Run / Half Marathon',
    discountSummary: 'Official race bib, timing chip, finisher medal, route hydration, and pre-race conditioning plan.',
    cohortEligibility: ['Plan Page Dropoff', 'Payment Dropoff', 'New Prospect Outreach', 'Consented Cross-sell'],
    checkoutUrl: 'https://timeshealthplus.com/times-events/marathon',
    scriptTalkingPoint: 'Your Times Marathon slot includes official timing chip, race kit, pace groups, route medical support, and finisher medal across 5K, 10K, or Half Marathon.',
    terms: 'Verify active city edition dates & slot availability on official marathon page.',
    active: true,
    isDefault: true,
  },
  {
    id: 'default-marathon-b2b',
    product: 'times-marathon',
    code: 'TM-B2B-CORP',
    title: 'Times Marathon Corporate Team & Bulk Bib Registration',
    segment: 'B2B',
    planTier: 'Corporate Group Registration (10+ Runners)',
    discountSummary: 'Unified team registration, consolidated GST invoice, and single-point race kit pickup for corporate squads.',
    cohortEligibility: ['Business Owners', 'Corporate Executives', 'New Prospect Outreach', 'Inbound Enquiry', 'Consented Cross-sell'],
    b2bMinSeats: 10,
    checkoutUrl: 'https://timeshealthplus.com/times-events/marathon',
    scriptTalkingPoint: 'For corporate teams of 10 or more runners, we simplify registration with a single consolidated invoice and unified bib/kit pickup for your entire office.',
    terms: 'Minimum 10 runners for corporate group coordination.',
    active: true,
    isDefault: true,
  },
  {
    id: 'default-parwah-b2c',
    product: 'parwah',
    code: 'PARWAH-FAMILY',
    title: 'Parwah Family & Extended Parents Plan',
    segment: 'B2C',
    planTier: 'Family Monthly / Family Annual',
    discountSummary: 'Centralized family care reminders and multi-caregiver coordination for parents and households.',
    cohortEligibility: ['Plan Page Dropoff', 'Payment Dropoff', 'Renewal', 'Consented Cross-sell', 'New Prospect Outreach'],
    checkoutUrl: 'https://parwah-hq.anchit-tandon.com/',
    scriptTalkingPoint: 'Parwah keeps parents’ appointments, medication reminders, and caregiver follow-ups organized across cities in one calm, shared timeline.',
    terms: 'Never reference sensitive medical conditions; position strictly as care administration & coordination.',
    active: true,
    isDefault: true,
  },
  {
    id: 'default-loosenup-both',
    product: 'loosenup',
    code: 'LOOSENUP-WELLBEING',
    title: 'LoosenUp Everyday & Workplace Well-being Plans',
    segment: 'Both',
    planTier: 'Monthly / Quarterly / Annual / Workplace Cohort',
    discountSummary: '5–10 minute guided decompression and breathwork tracks for individuals and workplace teams.',
    cohortEligibility: ['Plan Page Dropoff', 'Payment Dropoff', 'Renewal', 'Consented Cross-sell', 'New Prospect Outreach'],
    checkoutUrl: 'https://timeshealthplus.com/',
    scriptTalkingPoint: 'LoosenUp fits short 5-to-10 minute guided breathwork and decompression resets right into busy workdays without requiring clinical commitments.',
    terms: 'Non-clinical mental well-being guidance only; strict privacy and empathy rules apply.',
    active: true,
    isDefault: true,
  },
];

export function mergeOffersWithDefaults(stored: OfferScheme[]): OfferScheme[] {
  const map = new Map<string, OfferScheme>();
  for (const def of DEFAULT_OFFER_SCHEMES) {
    const key = `${resolveCanonicalProductName(def.product).toLowerCase()}::${def.code.trim().toLowerCase()}`;
    map.set(key, { ...def, product: resolveCanonicalProductName(def.product) });
  }
  for (const item of stored || []) {
    if (!item?.code || !item?.product) continue;
    const canonicalProduct = resolveCanonicalProductName(item.product);
    const key = `${canonicalProduct.toLowerCase()}::${item.code.trim().toLowerCase()}`;
    map.set(key, { ...item, product: canonicalProduct });
  }
  return Array.from(map.values());
}

export function getVerifiedOffersForContext(params: {
  offers?: OfferScheme[];
  product: string;
  segment?: 'B2C' | 'B2B';
  cohort?: string;
  seats?: number;
  nowMs?: number;
}): VerifiedOffersResult {
  const {
    offers = DEFAULT_OFFER_SCHEMES,
    product,
    segment,
    cohort,
    seats,
    nowMs = Date.now(),
  } = params;

  const canonicalProduct = resolveCanonicalProductName(product).toLowerCase();
  const approvedOffers: OfferScheme[] = [];
  const blockedOffers: Array<{ offer: OfferScheme; reason: string }> = [];

  for (const offer of offers) {
    const offerProd = resolveCanonicalProductName(offer.product).toLowerCase();
    if (canonicalProduct && canonicalProduct !== 'general' && offerProd !== canonicalProduct) {
      continue;
    }

    if (!offer.active) {
      blockedOffers.push({ offer, reason: 'Offer is marked inactive.' });
      continue;
    }

    if (offer.validFrom) {
      const startMs = Date.parse(offer.validFrom);
      if (!Number.isNaN(startMs) && startMs > nowMs) {
        blockedOffers.push({ offer, reason: `Offer starts on ${offer.validFrom}.` });
        continue;
      }
    }

    if (offer.validTo) {
      const endMs = Date.parse(offer.validTo);
      if (!Number.isNaN(endMs) && endMs < nowMs) {
        blockedOffers.push({ offer, reason: `Offer expired on ${offer.validTo}.` });
        continue;
      }
    }

    if (segment && offer.segment !== 'Both' && offer.segment !== segment) {
      blockedOffers.push({
        offer,
        reason: `Offer is restricted to ${offer.segment} calling segment.`,
      });
      continue;
    }

    if (
      segment === 'B2B' &&
      typeof seats === 'number' &&
      Number.isFinite(seats) &&
      seats > 0
    ) {
      if (offer.b2bMinSeats && seats < offer.b2bMinSeats) {
        blockedOffers.push({
          offer,
          reason: `Requires at least ${offer.b2bMinSeats} B2B seats.`,
        });
        continue;
      }
      if (offer.b2bMaxSeats && seats > offer.b2bMaxSeats) {
        blockedOffers.push({
          offer,
          reason: `Applies up to ${offer.b2bMaxSeats} seats; use enterprise tier.`,
        });
        continue;
      }
    }

    if (
      cohort &&
      cohort.trim() &&
      offer.cohortEligibility?.length > 0 &&
      !offer.cohortEligibility.some(
        (c) => c.toLowerCase() === cohort.trim().toLowerCase() || c.toLowerCase() === 'all'
      )
    ) {
      // Soft match: still allow General/Inbound/New Prospect offers if no exact cohort matched later,
      // but record cohort mismatch cleanly
      blockedOffers.push({
        offer,
        reason: `Targeted for cohorts: ${offer.cohortEligibility.join(', ')}.`,
      });
      continue;
    }

    approvedOffers.push(offer);
  }

  // Fallback: if strict cohort filtering left 0 offers, include segment-eligible active offers for this product
  if (approvedOffers.length === 0 && cohort) {
    const remaining: Array<{ offer: OfferScheme; reason: string }> = [];
    for (const item of blockedOffers) {
      if (item.reason.startsWith('Targeted for cohorts:')) {
        approvedOffers.push(item.offer);
      } else {
        remaining.push(item);
      }
    }
    return { approvedOffers, blockedOffers: remaining };
  }

  return { approvedOffers, blockedOffers };
}

export function formatVerifiedOffersForPrompt(offers: OfferScheme[]): string {
  if (!offers.length) {
    return 'No specific promotional scheme active; quote only verified standard plans from the Knowledge Base and never invent prices or discounts.';
  }
  return offers
    .map(
      (o) =>
        `- [${o.code} | ${o.segment}] ${o.title} (${o.planTier}): ${o.discountSummary}${
          o.b2bMinSeats ? ` | Min seats: ${o.b2bMinSeats}` : ''
        }${o.validTo ? ` | Valid until: ${o.validTo}` : ''}${
          o.checkoutUrl ? ` | Verified URL: ${o.checkoutUrl}` : ''
        } | Talking point: ${o.scriptTalkingPoint} | Guardrail: ${o.terms}`
    )
    .join('\n');
}
