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
        targetProduct: 'timeshealth',
        useCase: 'Morning Routine: News + Guided Yoga & Wellness',
        triggerSignals: ['yoga', 'morning', 'mindfulness', 'fitness', 'wellness', 'stress'],
        pitchAngle: 'Complement morning TOI+ reading with Times Health+ guided Mindful Monday yoga and daily wellness sessions.',
        suppressionRule: 'Suppress if customer already holds Times Health+ or opted out.',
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
    name: 'timeshealth',
    displayName: 'Times Health+',
    vertical: 'Health, Fitness & Wellness',
    description:
      'Times Health+ — Holistic preventive health, nutrition, guided yoga (including live Mindful Monday sessions), and curated wellness memberships.',
    brandName: 'Times Health+',
    brandUrl: 'https://timeshealthplus.com/',
    brandIdentity: {
      primaryColor: '#047857',
      accentColor: '#0EA5E9',
      tone: 'Empathetic, warm, trustworthy, evidence-grounded',
      tagline: 'Everyday Preventive Health, Nutrition & Guided Yoga',
    },
    customerCohorts: [
      'Plan Page Dropoff',
      'Payment Dropoff',
      'Paywall Dropoff',
      'Expired Users',
      'Renewal',
      'Loyalty & Retention',
      'Consented Cross-sell',
      'New Prospect Outreach',
      'Young Professionals',
      'Corporate Executives',
      'Business Owners',
      'Students',
    ],
    salesPlans: ['1 Month', 'Quarterly', '2+1 Months', '6+6 Months', '1-Year'],
    specialPlanConfigurations: [
      '1, 2 and 3 year plans',
      '1, 3 and 12 month plans',
      '1, 2+1 and 6+6 month yoga & wellness bundles',
    ],
    approvedBenefits: [
      'Curated preventive health, nutrition, and lifestyle guidance',
      'Live guided yoga, breathwork, and Mindful Monday interactive community classes',
      'On-demand session library and wellness tracking via TimesHealth+ dashboard',
      'Access to TimesHealth+ digital wellness portal and expert workshops',
    ],
    eligibleOffers: [
      {
        code: 'TH-YOGA-BUNDLE',
        title: '2+1 & 6+6 Month Continuity Bundles',
        eligibility: 'New & renewing Times Health+ Yoga & Wellness members',
        discountSummary: 'Bonus month bundle structure per Times Health+ Pricing KB',
      },
    ],
    crossSellTargets: [
      {
        targetProduct: 'parwah',
        useCase: 'Family Care Coordination',
        triggerSignals: ['parents', 'family', 'elderly', 'caregiver', 'records'],
        pitchAngle: 'For members managing parents or family care, share Parwah family healthcare coordination.',
        suppressionRule: 'Never pressure using sensitive health details; offer only on explicit family-care interest.',
      },
      {
        targetProduct: 'loosenup',
        useCase: 'Mindfulness & Mental Well-being',
        triggerSignals: ['sleep', 'anxiety', 'stress', 'meditation', 'mental'],
        pitchAngle: 'Introduce LoosenUp mental well-being sessions alongside Times Health+ wellness & yoga routines (only when explicitly requested).',
        suppressionRule: 'Do not use sensitive health details to pressure; only offer if customer asks for stress/sleep support.',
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
        targetProduct: 'timeshealth',
        useCase: 'Runner Recovery, Mobility & Guided Yoga',
        triggerSignals: ['recovery', 'stretching', 'injury', 'stamina', 'mobility', 'yoga'],
        pitchAngle: 'Help runners improve flexibility, breath control, and post-run recovery with Times Health+ guided yoga and preventive nutrition.',
        suppressionRule: 'Suppress if customer opted out of wellness cross-sell or already holds Times Health+.',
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
        targetProduct: 'timeshealth',
        useCase: 'Mind-Body Movement Continuity',
        triggerSignals: ['yoga', 'movement', 'posture', 'morning routine'],
        pitchAngle: 'Pair mental relaxation with Times Health+ guided yoga and preventive wellness routines.',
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

export function normalizeProductToken(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
}

export function slugifyProductName(displayName: string): string {
  return displayName.trim().toLowerCase().replace(/\s+/g, '-');
}

export const LEGACY_PRODUCT_ALIASES: Record<string, string> = {
  et: 'ET',
  etprime: 'ET',
  etetprime: 'ET',
  theeconomictimes: 'ET',
  toi: 'TOI',
  toiplus: 'TOI',
  toitoi: 'TOI',
  toitoiplus: 'TOI',
  thetimesofindia: 'TOI',
  timeshealth: 'timeshealth',
  timeshealthplus: 'timeshealth',
  timeshealthyoga: 'timeshealth',
  yogabytimeshealth: 'timeshealth',
  yogabytimeshealthplus: 'timeshealth',
  timesmarathon: 'times-marathon',
  parwah: 'parwah',
  parwahproposed: 'parwah',
  loosenup: 'loosenup',
  loosenupproposed: 'loosenup',
  general: 'General',
};

export function normalizeProductIdentity(value: string): string {
  return normalizeProductToken(resolveCanonicalProductName(value));
}

export function productIdentityKey(product: Pick<ProductObject, 'name' | 'displayName'>): string {
  const nameKey = normalizeProductIdentity(product.name || '');
  const displayKey = normalizeProductIdentity(product.displayName || '');
  const known = new Set(Object.values(LEGACY_PRODUCT_ALIASES).map(normalizeProductToken));
  if (known.has(nameKey)) return nameKey;
  if (known.has(displayKey)) return displayKey;
  return nameKey || displayKey;
}

export function resolveCanonicalProductName(nameOrDisplayName: string): string {
  const trimmed = (nameOrDisplayName || '').trim();
  if (!trimmed) return trimmed;
  const exactDefault = DEFAULT_PRODUCTS.find((p) => p.name === trimmed);
  if (exactDefault) return exactDefault.name;
  const token = normalizeProductToken(trimmed);
  if (token && LEGACY_PRODUCT_ALIASES[token]) {
    return LEGACY_PRODUCT_ALIASES[token];
  }
  const ciDefault = DEFAULT_PRODUCTS.find(
    (p) =>
      p.name.toLowerCase() === trimmed.toLowerCase() ||
      normalizeProductToken(p.displayName) === token
  );
  return ciDefault ? ciDefault.name : trimmed;
}

function mergeStringArrays(primary?: string[], secondary?: string[]): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const item of [...(primary || []), ...(secondary || [])]) {
    const trimmed = typeof item === 'string' ? item.trim() : '';
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(trimmed);
    }
  }
  return merged;
}

function normalizeCrossSellTargets(
  ownerCanonicalName: string,
  targets?: ProductObject['crossSellTargets']
): ProductObject['crossSellTargets'] {
  if (!Array.isArray(targets) || targets.length === 0) return [];
  const seen = new Set<string>();
  const result: NonNullable<ProductObject['crossSellTargets']> = [];
  for (const t of targets) {
    if (!t?.targetProduct) continue;
    const canonicalTarget = resolveCanonicalProductName(t.targetProduct);
    if (!canonicalTarget || canonicalTarget.toLowerCase() === ownerCanonicalName.toLowerCase()) {
      continue;
    }
    const dedupeKey = canonicalTarget.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    result.push({ ...t, targetProduct: canonicalTarget });
  }
  return result;
}

function mergeTwoProductRecords(base: ProductObject, incoming: ProductObject): ProductObject {
  const canonicalName = resolveCanonicalProductName(base.name || incoming.name);
  const offersByCode = new Map<string, NonNullable<ProductObject['eligibleOffers']>[number]>();
  for (const offer of [...(base.eligibleOffers || []), ...(incoming.eligibleOffers || [])]) {
    if (!offer?.code) continue;
    const codeKey = offer.code.trim().toLowerCase();
    if (!offersByCode.has(codeKey)) offersByCode.set(codeKey, offer);
  }
  return {
    ...incoming,
    ...base,
    name: canonicalName,
    displayName: base.displayName || incoming.displayName,
    description: base.description || incoming.description,
    vertical: base.vertical || incoming.vertical,
    brandName: base.brandName ?? incoming.brandName,
    brandUrl: base.brandUrl ?? incoming.brandUrl,
    brandIdentity: base.brandIdentity || incoming.brandIdentity,
    customerCohorts: mergeStringArrays(base.customerCohorts, incoming.customerCohorts),
    salesPlans: mergeStringArrays(base.salesPlans, incoming.salesPlans),
    specialPlanConfigurations: mergeStringArrays(
      base.specialPlanConfigurations,
      incoming.specialPlanConfigurations
    ),
    approvedBenefits: mergeStringArrays(base.approvedBenefits, incoming.approvedBenefits),
    eligibleOffers: Array.from(offersByCode.values()),
    crossSellTargets: normalizeCrossSellTargets(canonicalName, [
      ...(base.crossSellTargets || []),
      ...(incoming.crossSellTargets || []),
    ]),
  };
}

export function findDuplicateProduct(
  products: ProductObject[],
  candidate: { name?: string; displayName: string },
  excludeOriginalName?: string
): ProductObject | undefined {
  const excludeLower = excludeOriginalName?.trim().toLowerCase();
  const candidateDisplay = (candidate.displayName || '').trim();
  const candidateName = (candidate.name || slugifyProductName(candidateDisplay)).trim();
  const candidateCanonical = resolveCanonicalProductName(candidateName).toLowerCase();
  const candidateDisplayCanonical = resolveCanonicalProductName(candidateDisplay).toLowerCase();
  const candidateNameToken = normalizeProductToken(candidateName);
  const candidateDisplayToken = normalizeProductToken(candidateDisplay);

  return products.find((p) => {
    if (excludeLower && p.name.trim().toLowerCase() === excludeLower) return false;
    const pNameLower = p.name.trim().toLowerCase();
    const pCanonical = resolveCanonicalProductName(p.name).toLowerCase();
    const pNameToken = normalizeProductToken(p.name);
    const pDisplayToken = normalizeProductToken(p.displayName || '');

    return (
      (candidateCanonical && (pCanonical === candidateCanonical || pNameLower === candidateCanonical)) ||
      (candidateDisplayCanonical && pCanonical === candidateDisplayCanonical) ||
      (candidateNameToken && (pNameToken === candidateNameToken || pDisplayToken === candidateNameToken)) ||
      (candidateDisplayToken && (pDisplayToken === candidateDisplayToken || pNameToken === candidateDisplayToken))
    );
  });
}

export function dedupeProducts(products: ProductObject[]): ProductObject[] {
  const byNameKey = new Map<string, ProductObject>();
  const displayTokenToNameKey = new Map<string, string>();

  for (const raw of products) {
    if (!raw || !raw.name?.trim()) continue;
    const canonicalName = resolveCanonicalProductName(raw.name);
    const isAliasMigration = canonicalName.toLowerCase() !== raw.name.trim().toLowerCase();
    const normalized: ProductObject = {
      ...raw,
      name: canonicalName,
      displayName: (raw.displayName || canonicalName).trim(),
      crossSellTargets: normalizeCrossSellTargets(canonicalName, raw.crossSellTargets),
    };

    const nameKey = canonicalName.toLowerCase();
    const displayToken = normalizeProductToken(normalized.displayName);
    const existingKeyByDisplay = displayToken ? displayTokenToNameKey.get(displayToken) : undefined;
    const targetKey = byNameKey.has(nameKey) ? nameKey : existingKeyByDisplay;

    if (targetKey && byNameKey.has(targetKey)) {
      const existing = byNameKey.get(targetKey)!;
      // Prefer canonical record as base when merging a migrated alias into it
      const merged = isAliasMigration
        ? mergeTwoProductRecords(existing, normalized)
        : mergeTwoProductRecords(existing, normalized);
      byNameKey.set(targetKey, merged);
      if (displayToken) displayTokenToNameKey.set(displayToken, targetKey);
    } else {
      byNameKey.set(nameKey, normalized);
      if (displayToken) displayTokenToNameKey.set(displayToken, nameKey);
    }
  }

  return Array.from(byNameKey.values());
}

export function mergeWithDefaultProducts(stored: ProductObject[]): ProductObject[] {
  const defaultByName = new Map(DEFAULT_PRODUCTS.map((d) => [d.name.toLowerCase(), d]));
  const productMap = new Map<string, ProductObject>();
  const displayTokenToKey = new Map<string, string>();

  for (const raw of stored || []) {
    if (!raw || !raw.name?.trim()) continue;
    const canonicalByName = resolveCanonicalProductName(raw.name);
    const canonicalByDisplay = raw.displayName
      ? resolveCanonicalProductName(raw.displayName)
      : canonicalByName;
    const canonicalName = defaultByName.has(canonicalByName.toLowerCase())
      ? canonicalByName
      : defaultByName.has(canonicalByDisplay.toLowerCase())
        ? canonicalByDisplay
        : canonicalByName;

    const isMigratedAlias =
      canonicalName.toLowerCase() !== raw.name.trim().toLowerCase() &&
      defaultByName.has(canonicalName.toLowerCase());
    const key = canonicalName.toLowerCase();
    const displayToken = normalizeProductToken(raw.displayName || canonicalName);

    const normalized: ProductObject = {
      ...raw,
      name: canonicalName,
      displayName: isMigratedAlias
        ? defaultByName.get(key)!.displayName
        : (raw.displayName || canonicalName).trim(),
      crossSellTargets: normalizeCrossSellTargets(canonicalName, raw.crossSellTargets),
    };

    const existingKey = productMap.has(key)
      ? key
      : displayToken
        ? displayTokenToKey.get(displayToken)
        : undefined;

    if (existingKey && productMap.has(existingKey)) {
      const existing = productMap.get(existingKey)!;
      const merged = isMigratedAlias
        ? mergeTwoProductRecords(existing, normalized)
        : mergeTwoProductRecords(normalized, existing);
      productMap.set(existingKey, merged);
    } else {
      productMap.set(key, normalized);
      if (displayToken) displayTokenToKey.set(displayToken, key);
    }
  }

  for (const def of DEFAULT_PRODUCTS) {
    const key = def.name.toLowerCase();
    const existing = productMap.get(key);
    if (!existing) {
      productMap.set(key, { ...def });
      displayTokenToKey.set(normalizeProductToken(def.displayName), key);
      continue;
    }
    const mergedDefault: ProductObject = {
      ...def,
      ...existing,
      name: def.name,
      displayName: existing.displayName || def.displayName,
      description: existing.description || def.description,
      vertical: existing.vertical || def.vertical,
      brandName: existing.brandName ?? def.brandName,
      brandUrl: existing.brandUrl ?? def.brandUrl,
      brandIdentity: existing.brandIdentity || def.brandIdentity,
      customerCohorts:
        Array.isArray(existing.customerCohorts) && existing.customerCohorts.length > 0
          ? existing.customerCohorts
          : [...(def.customerCohorts || GENERAL_COHORTS)],
      salesPlans:
        Array.isArray(existing.salesPlans) && existing.salesPlans.length > 0
          ? existing.salesPlans
          : [...(def.salesPlans || [])],
      specialPlanConfigurations:
        Array.isArray(existing.specialPlanConfigurations) && existing.specialPlanConfigurations.length > 0
          ? existing.specialPlanConfigurations
          : [...(def.specialPlanConfigurations || [])],
      approvedBenefits:
        Array.isArray(existing.approvedBenefits) && existing.approvedBenefits.length > 0
          ? existing.approvedBenefits
          : [...(def.approvedBenefits || [])],
      eligibleOffers:
        Array.isArray(existing.eligibleOffers) && existing.eligibleOffers.length > 0
          ? existing.eligibleOffers
          : [...(def.eligibleOffers || [])],
      crossSellTargets:
        Array.isArray(existing.crossSellTargets) && existing.crossSellTargets.length > 0
          ? normalizeCrossSellTargets(def.name, existing.crossSellTargets)
          : [...(def.crossSellTargets || [])],
    };
    productMap.set(key, mergedDefault);
    displayTokenToKey.set(normalizeProductToken(mergedDefault.displayName), key);
  }

  return dedupeProducts(Array.from(productMap.values()));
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
  const canonicalSourceName = resolveCanonicalProductName(productName);
  const source = catalog.find(
    (p) =>
      p.name === productName ||
      resolveCanonicalProductName(p.name).toLowerCase() === canonicalSourceName.toLowerCase()
  );
  if (!source || !source.crossSellTargets?.length) return [];

  const textBlob = [context.notes, context.interests, context.requirements]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const existingSet = new Set(
    (context.existingProducts || []).map((p) => resolveCanonicalProductName(p).toLowerCase())
  );

  return source.crossSellTargets.map((target) => {
    const canonicalTarget = resolveCanonicalProductName(target.targetProduct);
    const targetObj = catalog.find(
      (p) => resolveCanonicalProductName(p.name).toLowerCase() === canonicalTarget.toLowerCase()
    );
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
    } else if (existingSet.has(canonicalTarget.toLowerCase())) {
      suppressed = true;
      suppressionReason = 'Customer already holds an active subscription for this product.';
    }

    return {
      targetProduct: canonicalTarget,
      targetDisplayName: targetObj?.displayName || canonicalTarget,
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
