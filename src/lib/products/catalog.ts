import type { ProductObject } from '@/types';

export const GENERAL_COHORTS = [
  'New Prospect Outreach',
  'Inbound Enquiry',
  'Payment Dropoff',
  'Paywall Dropoff',
  'Plan Page Dropoff',
  'Follow-up',
  'Expired Users',
  'Renewal',
  'Loyalty & Retention',
  'Consented Cross-sell',
  'Customer Support',
  'Other / General Enquiry',
];

export const DEFAULT_PRODUCTS: ProductObject[] = [
  {
    name: 'ET',
    displayName: 'ET Prime',
    vertical: 'Business & Finance',
    description:
      'The Economic Times / ET Prime — Premium business news, market intelligence, stock analysis, and exclusive executive briefings.',
    brandName: 'The Economic Times',
    brandUrl: 'https://buy.indiatimes.com/ET/plans',
    brandIdentity: {
      primaryColor: '#8B1E24',
      accentColor: '#D97706',
      tone: 'Authoritative, analytical, executive-ready',
      tagline: 'Business Intelligence for Decision Makers',
    },
    customerCohorts: [
      'Payment Dropoff',
      'Paywall Dropoff',
      'Plan Page Dropoff',
      'Expired Users',
      'Business Owners',
      'Financial Analysts',
      'Active Investors',
      'Corporate Executives',
      'Consented Cross-sell',
    ],
    salesPlans: ['See current plans on the official ET Prime subscription page'],
    specialPlanConfigurations: ['Current official offers and eligible durations are maintained on the live ET Prime subscription page; verify before quoting.'],
    approvedBenefits: [
      'Unrestricted access to ET Prime deep-dive industry & market stories',
      'Stock Reports Plus & investment screening tools',
      'Ad-lite reading experience across web and app',
      'ET ePaper and Wealth Edition, with current bundle inclusions verified on the official plan page',
    ],
    eligibleOffers: [
      {
        code: 'ET-RENEW',
        title: 'Multi-Year Renewal Continuity',
        eligibility: 'Existing or expired ET Prime subscribers',
        discountSummary: 'Verify active multi-year renewal slab in Pricing KB before quoting',
      },
      {
        code: 'ET-RECOVERY',
        title: 'Assisted Checkout Completion',
        eligibility: 'Payment Dropoff & Plan Page Dropoff cohort',
        discountSummary: 'Assisted payment link + verified plan comparison',
      },
    ],
    crossSellTargets: [
      {
        targetProduct: 'times-marathon',
        useCase: 'Executive Fitness & Corporate Networking',
        triggerSignals: ['marathon', 'running', 'fitness', 'corporate event', 'bangalore', 'mumbai', 'delhi'],
        pitchAngle: 'Connect high-performing ET Prime leaders with Times Marathon community & corporate wellness runs.',
        suppressionRule: 'Suppress if customer has an unresolved billing complaint or opted out of event outreach.',
      },
      {
        targetProduct: 'timeshealth',
        useCase: 'Executive Preventive Health & Longevity',
        triggerSignals: ['health', 'stress', 'wellness', 'preventive', 'checkup'],
        pitchAngle: 'Pair financial & business intelligence with curated executive health and lifestyle guidance from Times Health+.',
        suppressionRule: 'Suppress if customer declined wellness add-ons or has active Times Health+ membership.',
      },
    ],
  },
  {
    name: 'TOI',
    displayName: 'TOI+',
    vertical: 'News & Journalism',
    description:
      'The Times of India / TOI+ — In-depth national, global, city journalism, expert opinions, and ad-free digital reading.',
    brandName: 'The Times of India',
    brandUrl: 'https://buy.indiatimes.com/TOI/plans',
    brandIdentity: {
      primaryColor: '#B91C1C',
      accentColor: '#1E293B',
      tone: 'Credible, engaging, accessible',
      tagline: 'Trusted Journalism, Deeper Perspectives',
    },
    customerCohorts: [
      'Payment Dropoff',
      'Paywall Dropoff',
      'Expired Users',
      'New Prospect Outreach',
      'Young Professionals',
      'Students',
      'Consented Cross-sell',
    ],
    salesPlans: ['See current plans on the official TOI+ subscription page'],
    specialPlanConfigurations: ['Current official offers and eligible durations are maintained on the live TOI+ subscription page; verify before quoting.'],
    approvedBenefits: [
      '300+ exclusive stories every month',
      'Six weekly newsletters and subscriber-exclusive events',
      'Complimentary subscriptions; higher plans may include TOI ePaper and ET Prime access',
    ],
    eligibleOffers: [
      {
        code: 'TOI-ANNUAL',
        title: 'Annual Reader Upgrade',
        eligibility: 'Paywall Dropoff & Monthly readers',
        discountSummary: 'Annual plan savings verified from TOI Pricing KB',
      },
    ],
    crossSellTargets: [
      {
        targetProduct: 'timeshealth-yoga',
        useCase: 'Morning Routine: News + Guided Yoga',
        triggerSignals: ['yoga', 'morning', 'mindfulness', 'fitness', 'wellness', 'stress'],
        pitchAngle: 'Complement morning TOI+ reading with guided Mindful Monday & daily yoga sessions by TimesHealth+.',
        suppressionRule: 'Suppress if customer already holds Yoga by TimesHealth+ or opted out.',
      },
      {
        targetProduct: 'ET',
        useCase: 'Career & Market Upgrade',
        triggerSignals: ['stocks', 'business', 'career', 'investing', 'finance', 'startup'],
        pitchAngle: 'Upgrade readers interested in markets and business into ET Prime for deep equity & industry coverage.',
        suppressionRule: 'Suppress if customer already has an active ET Prime subscription.',
      },
    ],
  },
  {
    name: 'timeshealth-yoga',
    displayName: 'Yoga by TimesHealth+',
    vertical: 'Fitness & Yoga',
    description:
      'Guided yoga, mindfulness, and wellness journey curated by TimesHealth+ with live sessions, Mindful Monday classes, and the TimesHealth+ portal.',
    brandName: 'TimesHealth+',
    brandUrl: 'https://timeshealthplus.com/TH/dashboard',
    brandIdentity: {
      primaryColor: '#0F766E',
      accentColor: '#F59E0B',
      tone: 'Warm, encouraging, mindful, clear',
      tagline: 'Guided Yoga & Mindfulness for Everyday Balance',
    },
    customerCohorts: [
      'Payment Dropoff',
      'Paywall Dropoff',
      'Plan Page Dropoff',
      'Expired Users',
      'Business Owners',
      'Financial Analysts',
      'Active Investors',
      'Corporate Executives',
      'New Prospect Outreach',
      'Young Professionals',
      'Students',
      'Loyalty & Retention',
      'Consented Cross-sell',
    ],
    salesPlans: ['1 Month', '2+1 Months', '6+6 Months'],
    specialPlanConfigurations: [
      '1, 3 and 12 month plans',
      '1, 2+1 and 6+6 month bundles',
    ],
    approvedBenefits: [
      'Live guided yoga & breathwork sessions with certified experts',
      'Mindful Monday interactive community classes',
      'On-demand session library via TimesHealth+ dashboard',
    ],
    eligibleOffers: [
      {
        code: 'YOGA-BUNDLE',
        title: '2+1 & 6+6 Month Continuity Bundles',
        eligibility: 'New & renewing Yoga by TimesHealth+ members',
        discountSummary: 'Bonus month bundle structure per TimesHealth+ Yoga Pricing KB',
      },
    ],
    crossSellTargets: [
      {
        targetProduct: 'timeshealth',
        useCase: 'Full Preventive Health Ecosystem',
        triggerSignals: ['nutrition', 'diet', 'checkup', 'wellness', 'holistic'],
        pitchAngle: 'Expand from guided yoga into broader Times Health+ wellness programs and curated health resources.',
        suppressionRule: 'Suppress if customer has an unresolved support ticket or declined wellness outreach.',
      },
      {
        targetProduct: 'loosenup',
        useCase: 'Mindfulness & Mental Well-being',
        triggerSignals: ['sleep', 'anxiety', 'stress', 'meditation', 'mental'],
        pitchAngle: 'Introduce LoosenUp mental well-being sessions alongside physical yoga practice (only when explicitly requested).',
        suppressionRule: 'Do not use sensitive health details to pressure; only offer if customer asks for stress/sleep support.',
      },
    ],
  },
  {
    name: 'timeshealth',
    displayName: 'Times Health+',
    vertical: 'Health & Wellness',
    description:
      'Times Health+ — Holistic preventive health, nutrition, and curated wellness memberships.',
    brandName: 'Times Health+',
    brandUrl: 'https://timeshealthplus.com/',
    brandIdentity: {
      primaryColor: '#047857',
      accentColor: '#0EA5E9',
      tone: 'Empathetic, trustworthy, evidence-grounded',
      tagline: 'Everyday Preventive Health & Wellness',
    },
    customerCohorts: [
      'Plan Page Dropoff',
      'Payment Dropoff',
      'Renewal',
      'Consented Cross-sell',
      'New Prospect Outreach',
    ],
    salesPlans: ['Quarterly', '1-Year'],
    specialPlanConfigurations: ['1, 2 and 3 year plans'],
    approvedBenefits: [
      'Curated preventive health, nutrition, and lifestyle guidance',
      'Access to TimesHealth+ digital wellness portal and events',
    ],
    eligibleOffers: [],
    crossSellTargets: [
      {
        targetProduct: 'timeshealth-yoga',
        useCase: 'Daily Guided Movement & Yoga',
        triggerSignals: ['yoga', 'flexibility', 'posture', 'back pain', 'exercise'],
        pitchAngle: 'Add live Yoga by TimesHealth+ sessions for structured daily practice.',
        suppressionRule: 'Suppress if already enrolled in Yoga by TimesHealth+.',
      },
      {
        targetProduct: 'parwah',
        useCase: 'Family Care Coordination',
        triggerSignals: ['parents', 'family', 'elderly', 'caregiver', 'records'],
        pitchAngle: 'For members managing parents or family care, share Parwah family healthcare coordination.',
        suppressionRule: 'Never pressure using sensitive health details; offer only on explicit family-care interest.',
      },
    ],
  },
  {
    name: 'times-marathon',
    displayName: 'Times Marathon',
    vertical: 'Sports & Events',
    description:
      'Times Marathon — Flagship city running events, race registrations, training plans, and community runs.',
    brandName: 'Times Marathon',
    brandUrl: 'https://timeshealthplus.com/times-events/marathon',
    brandIdentity: {
      primaryColor: '#EA580C',
      accentColor: '#1D4ED8',
      tone: 'Energetic, motivating, community-driven',
      tagline: 'Run Together. Finish Stronger.',
    },
    customerCohorts: [
      'Plan Page Dropoff',
      'Payment Dropoff',
      'Renewal',
      'Consented Cross-sell',
      'New Prospect Outreach',
    ],
    salesPlans: ['5K Run', '10K Run', 'Half Marathon'],
    specialPlanConfigurations: ['Individual & Corporate Group Registrations'],
    approvedBenefits: [
      'Official race bib, timing chip, and finisher medal',
      'Pre-race conditioning tips and community pace groups',
      'Event-day hydration, medical support, and digital certificate',
    ],
    eligibleOffers: [],
    crossSellTargets: [
      {
        targetProduct: 'timeshealth-yoga',
        useCase: 'Runner Recovery & Mobility',
        triggerSignals: ['recovery', 'stretching', 'injury', 'stamina', 'mobility'],
        pitchAngle: 'Help runners improve flexibility, breath control, and post-run recovery with Yoga by TimesHealth+.',
        suppressionRule: 'Suppress if customer opted out of wellness cross-sell.',
      },
    ],
  },
  {
    name: 'parwah',
    displayName: 'Parwah (proposed)',
    vertical: 'Family Healthcare',
    description:
      'Parwah — Family healthcare administration, appointment coordination, and caregiver peace of mind.',
    brandName: 'Parwah (proposed)',
    brandUrl: 'https://parwah-hq.anchit-tandon.com/',
    brandIdentity: {
      primaryColor: '#0369A1',
      accentColor: '#10B981',
      tone: 'Respectful, reassuring, practical, family-first',
      tagline: 'Coordinated Care for the People You Love',
    },
    customerCohorts: [
      'Plan Page Dropoff',
      'Payment Dropoff',
      'Renewal',
      'Consented Cross-sell',
      'New Prospect Outreach',
    ],
    salesPlans: ['Family Monthly', 'Family Annual'],
    specialPlanConfigurations: ['Single Family & Extended Parents Plans'],
    approvedBenefits: [
      'Centralized family health coordination and reminder workflows',
      'Structured caregiver follow-ups and appointment organization',
    ],
    eligibleOffers: [],
    crossSellTargets: [
      {
        targetProduct: 'timeshealth',
        useCase: 'Preventive Wellness for Caregivers',
        triggerSignals: ['wellness', 'nutrition', 'preventive', 'caregiver'],
        pitchAngle: 'Support primary caregivers with Times Health+ preventive wellness resources.',
        suppressionRule: 'Strict health-data privacy: never use sensitive medical history for sales pressure.',
      },
    ],
  },
  {
    name: 'loosenup',
    displayName: 'LoosenUp (proposed)',
    vertical: 'Mental Well-being',
    description:
      'LoosenUp — Guided stress-relief, mindfulness, and everyday mental well-being engagement.',
    brandName: 'LoosenUp (proposed)',
    brandUrl: 'https://timeshealthplus.com/',
    brandIdentity: {
      primaryColor: '#6D28D9',
      accentColor: '#14B8A6',
      tone: 'Calm, non-judgmental, supportive',
      tagline: 'Breathe Easier, Every Day',
    },
    customerCohorts: [
      'Plan Page Dropoff',
      'Payment Dropoff',
      'Renewal',
      'Consented Cross-sell',
      'New Prospect Outreach',
    ],
    salesPlans: ['Monthly', 'Quarterly', 'Annual'],
    specialPlanConfigurations: ['Individual & Workplace Well-being'],
    approvedBenefits: [
      'Guided mindfulness, decompression, and breathwork routines',
      'Flexible micro-sessions designed for busy schedules',
    ],
    eligibleOffers: [],
    crossSellTargets: [
      {
        targetProduct: 'timeshealth-yoga',
        useCase: 'Mind-Body Movement Continuity',
        triggerSignals: ['yoga', 'movement', 'posture', 'morning routine'],
        pitchAngle: 'Pair mental relaxation with gentle guided yoga sessions on Yoga by TimesHealth+.',
        suppressionRule: 'Strict mental-health sensitivity: never pressure or infer clinical conditions.',
      },
    ],
  },
  {
    name: 'General',
    displayName: 'General',
    vertical: 'Cross-Vertical',
    description: 'Configurable general-purpose workspace across products, cohorts, and workflows.',
    brandName: '',
    brandUrl: '',
    brandIdentity: {
      primaryColor: '#334155',
      accentColor: '#2563EB',
      tone: 'Clear, professional, helpful',
      tagline: 'Unified Revenue Operations',
    },
    customerCohorts: [...GENERAL_COHORTS],
    salesPlans: ['Monthly', 'Quarterly', '1-Year'],
    specialPlanConfigurations: ['1, 2 and 3 year plans'],
    approvedBenefits: [],
    eligibleOffers: [],
    crossSellTargets: [],
  },
];

export const DEFAULT_PRODUCT_NAMES = DEFAULT_PRODUCTS.map((p) => p.name);

// Product identity must not depend on a display label or legacy slug. The
// aliases below collapse historical naming variants to one canonical record.
const PRODUCT_IDENTITY_ALIASES: Record<string, string> = {
  et: 'et',
  etprime: 'et',
  etetprime: 'et',
  theeconomictimes: 'et',
  toi: 'toi',
  toiplus: 'toi',
  toitoi: 'toi',
  timesofindia: 'toi',
  timeshealth: 'timeshealth',
  timeshealthplus: 'timeshealth',
  th: 'timeshealth',
  timesmarathon: 'timesmarathon',
  marathon: 'timesmarathon',
  timeshealthyoga: 'timeshealthyoga',
  timeshealthplusyoga: 'timeshealthyoga',
  yogabytimeshealth: 'timeshealthyoga',
  yoga: 'timeshealthyoga',
  parwah: 'parwah',
  loosenup: 'loosenup',
  general: 'general',
};

export function normalizeProductIdentity(value: string): string {
  const compact = value.normalize('NFKC').toLocaleLowerCase().replace(/[^a-z0-9]/g, '');
  return PRODUCT_IDENTITY_ALIASES[compact] || compact;
}

export function productIdentityKey(product: Pick<ProductObject, 'name' | 'displayName'>): string {
  const nameKey = normalizeProductIdentity(product.name || '');
  const displayKey = normalizeProductIdentity(product.displayName || '');
  const known = new Set(Object.values(PRODUCT_IDENTITY_ALIASES));
  if (known.has(nameKey)) return nameKey;
  if (known.has(displayKey)) return displayKey;
  return nameKey || displayKey;
}

function mergeProductRecords(base: ProductObject, incoming: ProductObject, mergeCollections = false): ProductObject {
  const unique = <T,>(values: T[] | undefined) => Array.from(new Set(values || []));
  return {
    ...base,
    ...incoming,
    // Keep the canonical key and its stable display label for known products.
    name: base.name,
    displayName: incoming.displayName?.trim() || base.displayName,
    description: incoming.description?.trim() || base.description,
    vertical: incoming.vertical?.trim() || base.vertical,
    brandName: incoming.brandName?.trim() || base.brandName,
    brandUrl: incoming.brandUrl?.trim() || base.brandUrl,
    brandIdentity: { ...(base.brandIdentity || {}), ...(incoming.brandIdentity || {}) } as NonNullable<ProductObject['brandIdentity']>,
    customerCohorts: mergeCollections ? unique([...(base.customerCohorts || []), ...(incoming.customerCohorts || [])]) : incoming.customerCohorts?.length ? unique(incoming.customerCohorts) : unique(base.customerCohorts),
    salesPlans: mergeCollections ? unique([...(base.salesPlans || []), ...(incoming.salesPlans || [])]) : incoming.salesPlans?.length ? unique(incoming.salesPlans) : unique(base.salesPlans),
    specialPlanConfigurations: mergeCollections ? unique([...(base.specialPlanConfigurations || []), ...(incoming.specialPlanConfigurations || [])]) : incoming.specialPlanConfigurations?.length ? unique(incoming.specialPlanConfigurations) : unique(base.specialPlanConfigurations),
    approvedBenefits: mergeCollections ? unique([...(base.approvedBenefits || []), ...(incoming.approvedBenefits || [])]) : incoming.approvedBenefits?.length ? unique(incoming.approvedBenefits) : unique(base.approvedBenefits),
    eligibleOffers: mergeCollections ? unique([...(base.eligibleOffers || []), ...(incoming.eligibleOffers || [])]) : incoming.eligibleOffers?.length ? unique(incoming.eligibleOffers) : unique(base.eligibleOffers),
    crossSellTargets: mergeCollections ? unique([...(base.crossSellTargets || []), ...(incoming.crossSellTargets || [])]) : incoming.crossSellTargets?.length ? unique(incoming.crossSellTargets) : unique(base.crossSellTargets),
  };
}

export function mergeWithDefaultProducts(stored: ProductObject[]): ProductObject[] {
  const productMap = new Map<string, ProductObject>();
  const storedKeys = new Set<string>();

  // Defaults establish canonical IDs and labels first.
  for (const product of DEFAULT_PRODUCTS) {
    productMap.set(productIdentityKey(product), { ...product });
  }

  // Merge persisted products by canonical identity, not raw name. This also
  // collapses legacy IDs such as "Times Marathon" and "times-marathon".
  for (const product of stored || []) {
    if (!product || typeof product.name !== 'string' || typeof product.displayName !== 'string') continue;
    const key = productIdentityKey(product);
    if (!key) continue;
    const existing = productMap.get(key);
    if (existing) {
      productMap.set(key, mergeProductRecords(existing, product, storedKeys.has(key)));
    } else {
      productMap.set(key, { ...product });
    }
    storedKeys.add(key);
  }

  return Array.from(productMap.values());
}

export interface CrossSellSuggestion {
  targetProduct: string;
  targetDisplayName: string;
  useCase: string;
  pitchAngle: string;
  matchedSignals: string[];
  suppressed: boolean;
  suppressionReason?: string;
}

export function getCrossSellRecommendations(
  productName: string,
  context: {
    consent?: boolean;
    stage?: string;
    notes?: string;
    interests?: string;
    requirements?: string;
    existingProducts?: string[];
    hasUnresolvedSupportIssue?: boolean;
  } = {},
  catalog: ProductObject[] = DEFAULT_PRODUCTS
): CrossSellSuggestion[] {
  const source = catalog.find((p) => p.name === productName);
  if (!source || !source.crossSellTargets?.length) return [];

  const textBlob = [context.notes, context.interests, context.requirements]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const existingSet = new Set((context.existingProducts || []).map((p) => p.toLowerCase()));

  return source.crossSellTargets.map((target) => {
    const targetObj = catalog.find((p) => p.name === target.targetProduct);
    const matchedSignals = target.triggerSignals.filter((sig) =>
      textBlob.includes(sig.toLowerCase())
    );

    let suppressed = false;
    let suppressionReason: string | undefined;

    if (context.consent === false || context.stage === 'opted-out') {
      suppressed = true;
      suppressionReason = 'Customer has opted out or lacks active outreach consent.';
    } else if (context.hasUnresolvedSupportIssue) {
      suppressed = true;
      suppressionReason = 'Resolve open support issue before pitching a cross-sell.';
    } else if (existingSet.has(target.targetProduct.toLowerCase())) {
      suppressed = true;
      suppressionReason = 'Customer already holds an active subscription for this product.';
    }

    return {
      targetProduct: target.targetProduct,
      targetDisplayName: targetObj?.displayName || target.targetProduct,
      useCase: target.useCase,
      pitchAngle: target.pitchAngle,
      matchedSignals,
      suppressed,
      suppressionReason,
    };
  });
}

export interface OfferValidationItem {
  code: string;
  title: string;
  status: 'approved' | 'blocked';
  reason?: string;
  sourceTimestamp: string;
}

export function validateProductOffers(
  product: ProductObject,
  nowMs: number = Date.now()
): {
  approvedOffers: OfferValidationItem[];
  blockedOffers: OfferValidationItem[];
  sourceTimestamp: string;
} {
  const sourceTimestamp =
    (product as unknown as { updatedAt?: string }).updatedAt || '2026-12-01T00:00:00.000Z';
  const offers = product.eligibleOffers || [];
  const approvedOffers: OfferValidationItem[] = [];
  const blockedOffers: OfferValidationItem[] = [];
  const seenEligibility = new Set<string>();

  for (const offer of offers) {
    const ext = offer as unknown as {
      expiresAt?: string;
      conflictsWith?: string[];
      active?: boolean;
      sourceTimestamp?: string;
    };
    const ts = ext.sourceTimestamp || sourceTimestamp;
    let blockedReason: string | undefined;

    if (ext.active === false) {
      blockedReason = 'Offer marked inactive.';
    } else if (ext.expiresAt) {
      const expMs = new Date(ext.expiresAt).getTime();
      if (!Number.isNaN(expMs) && expMs < nowMs) {
        blockedReason = `Offer expired on ${ext.expiresAt}.`;
      }
    }

    if (!blockedReason && Array.isArray(ext.conflictsWith)) {
      const conflictingApproved = approvedOffers.find((a) =>
        ext.conflictsWith!.includes(a.code)
      );
      if (conflictingApproved) {
        blockedReason = `Conflicts with active offer ${conflictingApproved.code}.`;
      }
    }

    const eligKey = `${offer.eligibility.toLowerCase()}::${offer.code.toLowerCase()}`;
    if (!blockedReason && seenEligibility.has(eligKey)) {
      blockedReason = 'Duplicate/conflicting offer code for the same eligibility cohort.';
    }
    seenEligibility.add(eligKey);

    if (blockedReason) {
      blockedOffers.push({
        code: offer.code,
        title: offer.title,
        status: 'blocked',
        reason: blockedReason,
        sourceTimestamp: ts,
      });
    } else {
      approvedOffers.push({
        code: offer.code,
        title: offer.title,
        status: 'approved',
        sourceTimestamp: ts,
      });
    }
  }

  return { approvedOffers, blockedOffers, sourceTimestamp };
}
