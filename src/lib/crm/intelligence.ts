import { normalizeCrmPhone } from '../crm-phone.ts';

export interface CrmLeadRecord {
  id: string;
  name: string;
  phone: string;
  product: string;
  source: string;
  consent: boolean;
  stage: string;
  notes: string;
  created_at?: string;
  updated_at?: string;
  archived_at?: string | null;
  details?: Record<string, unknown>;
}

export interface LeadPriorityResult {
  score: number;
  tier: 'Hot' | 'Warm' | 'Nurture' | 'Suppressed';
  recommendedQueue: string;
  nextBestAction: string;
  reasons: string[];
  completenessPct: number;
  missingFields: string[];
}

const COMPLETENESS_FIELDS = [
  'email',
  'city',
  'language',
  'cohort',
  'plan',
  'profession',
  'company',
] as const;

export function scoreLeadPriority(
  lead: CrmLeadRecord,
  nowMs: number = Date.now()
): LeadPriorityResult {
  const d = (lead.details || {}) as Record<string, string | null | undefined>;
  const missingFields = COMPLETENESS_FIELDS.filter((f) => {
    const val = d[f];
    return typeof val !== 'string' || val.trim().length === 0;
  });
  const completenessPct = Math.round(
    ((COMPLETENESS_FIELDS.length - missingFields.length) / COMPLETENESS_FIELDS.length) * 100
  );

  if (!lead.consent || lead.stage === 'opted-out') {
    return {
      score: 0,
      tier: 'Suppressed',
      recommendedQueue: 'DNC / Consent Required',
      nextBestAction: 'Do not contact. Record verified consent before any sales outreach.',
      reasons: ['Customer has opted out or lacks recorded outreach consent'],
      completenessPct,
      missingFields: [...missingFields],
    };
  }

  if (lead.stage === 'won') {
    return {
      score: 45,
      tier: 'Warm',
      recommendedQueue: 'Onboarding & Cross-Sell',
      nextBestAction: 'Send onboarding welcome and evaluate eligible cross-sell after 7 days.',
      reasons: ['Converted customer — eligible for onboarding & retention'],
      completenessPct,
      missingFields: [...missingFields],
    };
  }

  if (lead.stage === 'lost') {
    return {
      score: 20,
      tier: 'Nurture',
      recommendedQueue: 'Win-back Queue',
      nextBestAction: 'Schedule low-frequency win-back check-in with updated value proposition.',
      reasons: ['Previously lost opportunity'],
      completenessPct,
      missingFields: [...missingFields],
    };
  }

  let score = 35;
  const reasons: string[] = [];
  const cohort = (d.cohort || '').toLowerCase();
  const subStatus = (d.subscriptionStatus || '').toLowerCase();
  const hasSupportIssue =
    (lead.notes || '').toLowerCase().includes('complaint') ||
    (lead.notes || '').toLowerCase().includes('refund') ||
    (lead.notes || '').toLowerCase().includes('issue');

  // High-intent cohorts
  if (cohort.includes('payment dropoff')) {
    score += 32;
    reasons.push('High intent: Payment Dropoff');
  } else if (cohort.includes('plan page dropoff') || cohort.includes('paywall')) {
    score += 24;
    reasons.push(`Active intent: ${d.cohort}`);
  } else if (cohort.includes('expired') || cohort.includes('renewal') || subStatus.includes('expir')) {
    score += 22;
    reasons.push('Renewal / Win-back window');
  } else if (cohort.includes('cross-sell')) {
    score += 18;
    reasons.push('Consented Cross-sell cohort');
  }

  // Stage progression
  if (lead.stage === 'qualified') {
    score += 18;
    reasons.push('Stage: Qualified');
  } else if (lead.stage === 'follow-up') {
    score += 15;
    reasons.push('Stage: Follow-up scheduled');
  } else if (lead.stage === 'contacted') {
    score += 8;
  }

  // Follow-up urgency
  if (d.followUpAt) {
    const dueMs = new Date(d.followUpAt).getTime();
    if (!Number.isNaN(dueMs)) {
      if (dueMs <= nowMs) {
        score += 15;
        reasons.push('Follow-up is due or overdue');
      } else if (dueMs - nowMs <= 24 * 3600 * 1000) {
        score += 10;
        reasons.push('Follow-up due within 24h');
      }
    }
  }

  // Recency boost
  if (lead.updated_at) {
    const ageHours = (nowMs - new Date(lead.updated_at).getTime()) / (1000 * 3600);
    if (ageHours >= 0 && ageHours <= 24) {
      score += 8;
      reasons.push('Updated within last 24h');
    }
  }

  // Completeness bonus
  if (completenessPct >= 70) {
    score += 5;
  }

  const clamped = Math.min(100, Math.max(1, score));
  const tier: LeadPriorityResult['tier'] =
    clamped >= 75 ? 'Hot' : clamped >= 50 ? 'Warm' : 'Nurture';

  let recommendedQueue = 'General Outbound';
  let nextBestAction = 'Run personalized discovery & pitch using Product Knowledge Base.';

  if (hasSupportIssue) {
    recommendedQueue = 'Support First';
    nextBestAction = 'Resolve open support/billing concern before pitching any sale or cross-sell.';
  } else if (cohort.includes('payment dropoff')) {
    recommendedQueue = 'Payment Recovery';
    nextBestAction = 'Call immediately to assist with checkout completion and answer plan questions.';
  } else if (cohort.includes('expired') || cohort.includes('renewal') || subStatus.includes('expir')) {
    recommendedQueue = 'Renewal Queue';
    nextBestAction = 'Present renewal continuity benefits and multi-year options.';
  } else if (d.followUpAt && new Date(d.followUpAt).getTime() <= nowMs) {
    recommendedQueue = 'Immediate Callback';
    nextBestAction = 'Execute scheduled follow-up call and send post-call WhatsApp/Email recap.';
  } else if (lead.stage === 'qualified') {
    recommendedQueue = 'Closing Queue';
    nextBestAction = 'Address remaining objections and send approved checkout/payment link.';
  }

  return {
    score: clamped,
    tier,
    recommendedQueue,
    nextBestAction,
    reasons: reasons.length ? reasons : ['Standard consented pipeline lead'],
    completenessPct,
    missingFields: [...missingFields],
  };
}

export interface DataQualityAnomaly {
  category:
    | 'wrong_lead'
    | 'missing_lead_info'
    | 'consent_mismatch'
    | 'overdue_followup'
    | 'dialer_stagnation'
    | 'ingestion_failure';
  severity: 'critical' | 'warning' | 'info';
  title: string;
  description: string;
  affectedCount: number;
  affectedIds: string[];
}

export function detectOperationalAnomalies(params: {
  leads: CrmLeadRecord[];
  recentCallCount24h: number;
  failedIngestionJobs24h: number;
  lastCallAt: string | null;
  stagnationHoursThreshold?: number;
  nowMs?: number;
}): DataQualityAnomaly[] {
  const {
    leads,
    recentCallCount24h,
    failedIngestionJobs24h,
    lastCallAt,
    stagnationHoursThreshold = 24,
    nowMs = Date.now(),
  } = params;

  const activeLeads = leads.filter((l) => !l.archived_at);
  const anomalies: DataQualityAnomaly[] = [];

  // 1. Wrong / invalid leads (bad phone, placeholder name, bad email)
  const wrongLeadIds: string[] = [];
  for (const l of activeLeads) {
    const validPhone = normalizeCrmPhone(l.phone);
    const email = typeof l.details?.email === 'string' ? l.details.email.trim() : '';
    const badEmail = email.length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    const badName = !l.name || l.name.trim().length < 2 || /^(test|na|n\/a|unknown|dummy)$/i.test(l.name.trim());
    if (!validPhone || badEmail || badName) {
      wrongLeadIds.push(l.id);
    }
  }
  if (wrongLeadIds.length > 0) {
    anomalies.push({
      category: 'wrong_lead',
      severity: 'critical',
      title: `${wrongLeadIds.length} lead(s) have invalid phone, name, or email`,
      description:
        'Detected malformed phone numbers, placeholder names, or invalid email addresses that will cause dialer/message failures.',
      affectedCount: wrongLeadIds.length,
      affectedIds: wrongLeadIds,
    });
  }

  // 2. Missing critical lead information on active pipeline leads
  const missingInfoIds: string[] = [];
  for (const l of activeLeads) {
    if (['won', 'lost', 'opted-out'].includes(l.stage)) continue;
    const d = (l.details || {});
    const hasCohort = typeof d.cohort === 'string' && d.cohort.trim().length > 0;
    const hasLangOrCity =
      (typeof d.language === 'string' && d.language.trim().length > 0) ||
      (typeof d.city === 'string' && d.city.trim().length > 0);
    if (!hasCohort || !hasLangOrCity) {
      missingInfoIds.push(l.id);
    }
  }
  if (missingInfoIds.length > 0) {
    anomalies.push({
      category: 'missing_lead_info',
      severity: 'warning',
      title: `${missingInfoIds.length} active lead(s) missing cohort, city, or language`,
      description:
        'Leads in active sales stages lack customer cohort, city, or preferred language needed for accurate routing and script personalization.',
      affectedCount: missingInfoIds.length,
      affectedIds: missingInfoIds,
    });
  }

  // 3. Consent / stage mismatch
  const consentMismatchIds = activeLeads
    .filter((l) => !l.consent && !['new', 'opted-out'].includes(l.stage))
    .map((l) => l.id);
  if (consentMismatchIds.length > 0) {
    anomalies.push({
      category: 'consent_mismatch',
      severity: 'critical',
      title: `${consentMismatchIds.length} lead(s) in active sales stage without recorded consent`,
      description: 'Outreach must be suppressed or consent evidence recorded before calling.',
      affectedCount: consentMismatchIds.length,
      affectedIds: consentMismatchIds,
    });
  }

  // 4. Overdue follow-ups
  const overdueIds = activeLeads
    .filter((l) => {
      if (['won', 'lost', 'opted-out'].includes(l.stage)) return false;
      const followUpAt = typeof l.details?.followUpAt === 'string' ? l.details.followUpAt : '';
      if (!followUpAt) return false;
      const ms = new Date(followUpAt).getTime();
      return !Number.isNaN(ms) && ms < nowMs;
    })
    .map((l) => l.id);
  if (overdueIds.length > 0) {
    anomalies.push({
      category: 'overdue_followup',
      severity: 'warning',
      title: `${overdueIds.length} scheduled follow-up(s) are overdue`,
      description: 'Leads with past-due callback windows risk conversion drop-off.',
      affectedCount: overdueIds.length,
      affectedIds: overdueIds,
    });
  }

  // 5. Dialer / Calling stagnation ("no calls going")
  const consentedActiveCount = activeLeads.filter(
    (l) => l.consent && !['won', 'lost', 'opted-out'].includes(l.stage)
  ).length;
  const lastCallAgeHours = lastCallAt
    ? (nowMs - new Date(lastCallAt).getTime()) / (1000 * 3600)
    : null;

  if (
    consentedActiveCount > 0 &&
    recentCallCount24h === 0 &&
    (lastCallAgeHours === null || lastCallAgeHours >= stagnationHoursThreshold)
  ) {
    anomalies.push({
      category: 'dialer_stagnation',
      severity: 'critical',
      title: 'No calls going: 0 calls recorded in the active monitoring window',
      description: `${consentedActiveCount} consented lead(s) are waiting in the pipeline, but no calls have been ingested or completed in the last ${stagnationHoursThreshold} hours. Check dialer connection or Drive folder trigger.`,
      affectedCount: consentedActiveCount,
      affectedIds: [],
    });
  }

  // 6. Ingestion / Dialer pipeline failures
  if (failedIngestionJobs24h > 0) {
    anomalies.push({
      category: 'ingestion_failure',
      severity: 'critical',
      title: `${failedIngestionJobs24h} call ingestion/scoring job(s) failed in the last 24h`,
      description: 'Check Call Automation logs for unreachable audio URLs, Drive permissions, or AI quota limits.',
      affectedCount: failedIngestionJobs24h,
      affectedIds: [],
    });
  }

  return anomalies;
}

export function redactSensitiveData(input: string): string {
  if (!input) return '';
  let out = input;
  // Credit/debit card numbers (13-19 digits with optional spaces/dashes)
  out = out.replace(/\b(?:\d[ -]*?){13,19}\b/g, '[REDACTED: CARD]');
  // Aadhaar-like 12-digit IDs (e.g. 1234 5678 9012)
  out = out.replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[REDACTED: GOV_ID]');
  // Indian PAN (e.g. ABCDE1234F)
  out = out.replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, '[REDACTED: PAN]');
  // OTP / CVV / PIN mentions
  out = out.replace(
    /\b(otp|cvv|pin|password|passcode)\s*[:=-]?\s*\d{3,8}\b/gi,
    '$1: [REDACTED]'
  );
  return out;
}

export interface ClosedLoopEventRecord {
  kind: string;
  lead_id?: string | null;
  detail?: Record<string, unknown>;
}

export interface ClosedLoopJobRecord {
  overall_score?: number | string | null;
  analysis_json?: Record<string, unknown> | null;
}

export interface ClosedLoopMetrics {
  consentedLeadsCount: number;
  convertedLeadsCount: number;
  conversionRatePct: number;
  ordersCount: number;
  orderRevenue: number;
  renewalsCount: number;
  renewalRevenue: number;
  refundsCount: number;
  refundAmount: number;
  netIncrementalContribution: number;
  qaCalibration: {
    rubricVersion: string;
    totalScored: number;
    needsReviewCount: number;
    avgScore: number;
  };
}

/** Calls are scored 1-5; call automation sends anything below this to QA. */
export const QA_REVIEW_BELOW = 3.5;

export function computeClosedLoopMetrics(params: {
  leads: CrmLeadRecord[];
  events: ClosedLoopEventRecord[];
  jobs?: ClosedLoopJobRecord[];
}): ClosedLoopMetrics {
  const { leads, events, jobs = [] } = params;
  const activeLeads = leads.filter((l) => !l.archived_at);
  const consentedLeadIds = new Set(activeLeads.filter((l) => l.consent).map((l) => l.id));
  const convertedLeadsCount = activeLeads.filter((l) => l.consent && l.stage === 'won').length;
  const consentedLeadsCount = consentedLeadIds.size;
  const conversionRatePct =
    consentedLeadsCount > 0 ? Math.round((convertedLeadsCount / consentedLeadsCount) * 1000) / 10 : 0;

  let ordersCount = 0;
  let orderRevenue = 0;
  let renewalsCount = 0;
  let renewalRevenue = 0;
  let refundsCount = 0;
  let refundAmount = 0;

  for (const ev of events) {
    if (ev.lead_id && !consentedLeadIds.has(ev.lead_id)) continue;
    const d = (ev.detail || {});
    const amt = Number(d.amount || 0);
    if (ev.kind === 'order' || d.eventType === 'order') {
      ordersCount++;
      orderRevenue += Number.isFinite(amt) ? amt : 0;
    } else if (ev.kind === 'renewal' || d.eventType === 'renewal') {
      renewalsCount++;
      renewalRevenue += Number.isFinite(amt) ? amt : 0;
    } else if (ev.kind === 'refund' || d.eventType === 'refund') {
      refundsCount++;
      refundAmount += Number.isFinite(amt) ? amt : 0;
    }
  }

  let totalScored = 0;
  let needsReviewCount = 0;
  let scoreSum = 0;
  for (const job of jobs) {
    const score = Number(job.overall_score);
    if (Number.isFinite(score) && score > 0) {
      totalScored++;
      scoreSum += score;
      const analysis = (job.analysis_json || {});
      if (Boolean(analysis.needsQaReview) || score < QA_REVIEW_BELOW) {
        needsReviewCount++;
      }
    }
  }

  return {
    consentedLeadsCount,
    convertedLeadsCount,
    conversionRatePct,
    ordersCount,
    orderRevenue,
    renewalsCount,
    renewalRevenue,
    refundsCount,
    refundAmount,
    netIncrementalContribution: orderRevenue + renewalRevenue - refundAmount,
    qaCalibration: {
      rubricVersion: 'v2.1-vertical-calibrated',
      totalScored,
      needsReviewCount,
      avgScore: totalScored > 0 ? Math.round((scoreSum / totalScored) * 10) / 10 : 0,
    },
  };
}
