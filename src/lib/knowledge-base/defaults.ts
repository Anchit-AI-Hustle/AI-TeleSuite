import type { KnowledgeFile } from '@/types';
import { resolveCanonicalProductName } from '../products/catalog.ts';

const DEFAULT_UPLOAD_DATE = '2026-12-01T00:00:00.000Z';

function makeEntry(
  id: string,
  product: string,
  category: string,
  name: string,
  textContent: string
): KnowledgeFile {
  return {
    id,
    name,
    type: 'text/plain',
    size: textContent.length,
    product,
    category,
    uploadDate: DEFAULT_UPLOAD_DATE,
    textContent,
    isTextEntry: true,
  };
}

export const DEFAULT_KNOWLEDGE_BASE: KnowledgeFile[] = [
  // --- ET (ET Prime) ---
  makeEntry(
    'default-et-desc',
    'ET',
    'Product Description',
    'ET - Core Product Description',
    "ET Prime is the premium subscription service from The Economic Times, India's most respected business publication. It offers members exclusive access to deeply researched, investigative stories, and sharp, insightful analysis across more than 20 sectors. Key features include an ad-lite reading experience on all platforms, Stock Reports Plus, daily stock reports, exclusive ePaper, and curated sectoral newsletters designed for business leaders, professionals, and serious investors."
  ),
  makeEntry(
    'default-et-pitch',
    'ET',
    'Pitch',
    'ET - Standard Sales Pitch & Discovery',
    "Hello {{userName}}, this is {{agentName}} calling from The Economic Times. I noticed you explored our ET Prime market intelligence recently. An ET Prime membership unlocks Stock Reports Plus, 20+ sector deep-dives, and executive morning briefings so you can spot market shifts faster. Are you currently tracking specific sectors or equities where deeper research would help?"
  ),
  makeEntry(
    'default-et-pricing',
    'ET',
    'Pricing',
    'ET Prime - Official Pricing & Plan Tiers',
    'Use the live official plan page https://buy.indiatimes.com/ET/plans as the source of truth for available durations, prices, discounts, billing totals, and inclusions. Offers can vary by campaign and eligibility. Never quote a cached or assumed price/duration. Current plan-page benefits include Harvard Business Review exclusives, exclusive insights, investment ideas, ET & TOI ePaper, Wealth Edition, Alpha Trades, Stock Reports Plus, complimentary TOI+ and Docubay, and a TimesHealth+ Yoga offer where shown. Confirm the exact inclusion and eligibility on the live page before quoting.'
  ),
  makeEntry(
    'default-et-rebuttals',
    'ET',
    'Rebuttals',
    'ET - Common Objections & Rebuttals',
    "Objection: It's too expensive.\nRebuttal: Many members treat ET Prime as a portfolio tool rather than a news expense—one actionable insight from Stock Reports Plus or sector deep-dives often outweighs the annual fee.\n\nObjection: I don't have time to read.\nRebuttal: Our curated executive morning briefings and concise sector newsletters summarize key market moves in under 5 minutes a day."
  ),
  makeEntry(
    'default-et-training',
    'ET',
    'Training Material',
    'ET - Complete Agent Training Playbook',
    "Module 1: Brand Positioning — Position ET Prime as decision-grade business & market intelligence for leaders and investors.\nModule 2: Discovery Questions — Ask about sectors tracked, equity/portfolio tools used, and whether they hit paywalls or dropped off at checkout.\nModule 3: Value Anchoring — Lead with Stock Reports Plus, sector deep-dives, and ad-lite ePaper before quoting multi-year plans.\nModule 4: Cross-Sell Triggers — When a consented ET Prime buyer mentions fitness, marathons, or executive stress, introduce Times Marathon or Times Health+.\nModule 5: Compliance — Never guarantee stock returns; quote only verified Pricing KB slabs."
  ),

  // --- TOI (TOI+) ---
  makeEntry(
    'default-toi-desc',
    'TOI',
    'Product Description',
    'TOI+ - Core Product Description',
    'TOI+ is the premium digital subscription from The Times of India, offering exclusive in-depth articles, investigative journalism, explainers, city editions, and expert opinions in an ad-lite reading experience across web and app.'
  ),
  makeEntry(
    'default-toi-pitch',
    'TOI',
    'Pitch',
    'TOI - Standard Sales Pitch & Discovery',
    "Hello {{userName}}, I'm {{agentName}} from The Times of India. I saw you enjoy our daily coverage and wanted to introduce TOI+, our ad-lite digital membership with 200+ exclusive stories each month, weekend explainers, and digital ePaper access. Do you prefer reading on mobile or desktop ePaper?"
  ),
  makeEntry(
    'default-toi-pricing',
    'TOI',
    'Pricing',
    'TOI+ - Official Pricing & Plan Tiers',
    'Use the live official plan page https://buy.indiatimes.com/TOI/plans as the source of truth for current offer names, durations, prices, discounts, billing totals, and inclusions. Offers vary by campaign and acquisition source; never quote a cached or assumed price/duration. TOI+ membership includes 300+ exclusive stories each month, subscriber-exclusive events, six weekly newsletters, and eligible complimentary subscriptions. TOI ePaper and ET Prime access depend on the selected higher-tier plan; do not imply they are included in every TOI+ plan.'
  ),
  makeEntry(
    'default-toi-rebuttals',
    'TOI',
    'Rebuttals',
    'TOI - Common Objections & Rebuttals',
    "Objection: I get all my news for free.\nRebuttal: Breaking headlines are free, but TOI+ gives you verified, ad-lite investigative reporting, explainers, and context behind the headlines without clutter.\n\nObjection: I already subscribe to a print paper.\nRebuttal: TOI+ complements print with instant mobile alerts, searchable archives, and exclusive digital-first stories while travelling."
  ),
  makeEntry(
    'default-toi-training',
    'TOI',
    'Training Material',
    'TOI+ - Complete Agent Training Playbook',
    "Module 1: Reader Segments — Paywall dropoffs, mobile app readers, students, and loyal print/ePaper families.\nModule 2: Hook — Contrast cluttered free feeds with TOI+ ad-lite depth and 200+ monthly exclusives.\nModule 3: Annual Upgrade Path — Convert Monthly/Paywall dropoffs to Annual with ePaper value.\nModule 4: Cross-Sell Triggers — Morning routine/wellness interest → Times Health+; business/markets interest → ET Prime."
  ),

  // --- Times Health+ (Preventive Health, Nutrition & Guided Yoga) ---
  makeEntry(
    'default-yoga-desc',
    'timeshealth',
    'Product Description',
    'Times Health+ - Guided Yoga & Mindful Monday Overview',
    "Times Health+ includes a guided yoga and mindfulness journey curated with TimesHealth+ coaching teams. Members get access to the TimesHealth+ dashboard (https://timeshealthplus.com/TH/dashboard), structured plans (https://timeshealthplus.com/TH/plans), and live 'Mindful Monday' classes (https://timeshealthplus.com/TH/mindful-monday-yoga) with 15-20 minute weekday flows."
  ),
  makeEntry(
    'default-yoga-pitch',
    'timeshealth',
    'Pitch',
    'Times Health+ - Guided Yoga Sales Pitch & Discovery',
    "Hello {{userName}}, this is {{agentName}} from Times Health+. Our Yoga & Wellness Journey pairs live Mindful Monday classes with short 15-minute guided flows on the TimesHealth+ portal so busy professionals stay consistent without needing 60 minutes a day. Are you looking for flexibility, stress relief, or a consistent morning routine?"
  ),
  makeEntry(
    'default-yoga-pricing',
    'timeshealth',
    'Pricing',
    'Times Health+ - Yoga Continuity Bundles & Pricing',
    'Times Health+ guided yoga plans are available in 1 Month, 2+1 Months, and 6+6 Months continuity bundles (plus 1, 3, and 12 month corporate/individual plans). All plans include Mindful Monday live sessions and full dashboard tracking.'
  ),
  makeEntry(
    'default-yoga-rebuttal',
    'timeshealth',
    'Rebuttals',
    'Times Health+ - Yoga Objections & Rebuttals',
    "Objection: I already follow free YouTube yoga videos.\nRebuttal: Free videos don't adapt to your schedule or keep you accountable. Times Health+ gives you live cohort Mindful Monday sessions, streak tracking, and structured progressions.\n\nObjection: I don't have 60 minutes daily.\nRebuttal: Most guided flows are 15-20 minutes designed for work breaks, with on-demand replays if you miss a live session."
  ),
  makeEntry(
    'default-yoga-training',
    'timeshealth',
    'Training Material',
    'Times Health+ - Guided Yoga Training Playbook',
    "Module 1: Core Promise — Consistency in 15 minutes a day with live Mindful Monday accountability.\nModule 2: Discovery — Identify desk posture stiffness, morning routine goals, or dropoff at plan selection.\nModule 3: Bundle Framing — Highlight 2+1 and 6+6 bonus-month bundles for habit formation.\nModule 4: Cross-Sell & Sensitivity — Combine with Times Health+ preventive nutrition plans; only mention LoosenUp if the caller explicitly asks for stress/sleep support."
  ),

  // --- Times Health+ Preventive Wellness ---
  makeEntry(
    'default-timeshealth-desc',
    'timeshealth',
    'Product Description',
    'Times Health+ - Core Product Description',
    'Times Health+ is a holistic preventive health, nutrition, and curated wellness membership offering evidence-grounded lifestyle guidance, expert wellness workshops, and access to the TimesHealth+ digital wellness portal (https://timeshealthplus.com/).'
  ),
  makeEntry(
    'default-timeshealth-pitch',
    'timeshealth',
    'Pitch',
    'Times Health+ - Standard Sales Pitch & Discovery',
    "Hello {{userName}}, this is {{agentName}} calling from Times Health+. You recently checked our preventive health and nutrition plans. Times Health+ brings trusted nutrition playbooks, preventive wellness guidance, and live expert sessions together in one portal. What wellness goal is top of mind for you this quarter?"
  ),
  makeEntry(
    'default-timeshealth-pricing',
    'timeshealth',
    'Pricing',
    'Times Health+ - Pricing & Plan Tiers',
    'Times Health+ offers Quarterly and 1-Year plans (along with 1, 2, and 3 year family/individual options). Annual plans provide uninterrupted access to wellness workshops, nutrition resources, and partner event invites.'
  ),
  makeEntry(
    'default-timeshealth-rebuttals',
    'timeshealth',
    'Rebuttals',
    'Times Health+ - Common Objections & Rebuttals',
    "Objection: I already have a gym membership or doctor.\nRebuttal: Times Health+ doesn't replace clinical care—it bridges the daily gap between doctor visits with practical nutrition, habit tracking, and preventive routines.\n\nObjection: I'll think about it later.\nRebuttal: We can start with the Quarterly plan so you can experience the portal and workshops immediately with low commitment."
  ),
  makeEntry(
    'default-timeshealth-training',
    'timeshealth',
    'Training Material',
    'Times Health+ - Complete Agent Training Playbook',
    "Module 1: Positioning — Everyday preventive health, nutrition, and guided yoga backed by TimesHealth+ editorial & expert panels.\nModule 2: Compliance Guardrail — Never give medical diagnoses or clinical claims; position as preventive lifestyle & wellness education.\nModule 3: Conversion — Convert Plan Page and Payment Dropoffs with assisted checkout links.\nModule 4: Cross-Sell — Offer Parwah for explicit family/elderly care coordination or LoosenUp when stress/sleep support is requested."
  ),

  // --- Times Marathon ---
  makeEntry(
    'default-marathon-desc',
    'times-marathon',
    'Product Description',
    'Times Marathon - Core Product Description',
    'Times Marathon features flagship city running events (5K, 10K, Half Marathon) with official race bibs, timing chips, finisher medals, pre-race conditioning tips, pace groups, event-day hydration, medical support, and digital finisher certificates.'
  ),
  makeEntry(
    'default-marathon-pitch',
    'times-marathon',
    'Pitch',
    'Times Marathon - Standard Sales Pitch & Discovery',
    "Hello {{userName}}, this is {{agentName}} from Times Marathon! We noticed you started looking at our upcoming city run registrations. Whether you're aiming for the 5K community run, 10K, or Half Marathon, your entry includes an official timing chip, race kit, pace groups, and full route hydration support. Which distance are you targeting?"
  ),
  makeEntry(
    'default-marathon-pricing',
    'times-marathon',
    'Pricing',
    'Times Marathon - Race Categories & Group Pricing',
    'Times Marathon offers 5K Run, 10K Run, and Half Marathon registrations, with Individual and Corporate Group Registration slabs. Early-bird and corporate team slots carry group coordination benefits.'
  ),
  makeEntry(
    'default-marathon-rebuttals',
    'times-marathon',
    'Rebuttals',
    'Times Marathon - Common Objections & Rebuttals',
    "Objection: I'm not sure I'm fit enough for a marathon.\nRebuttal: Our 5K category is built for first-time runners and walkers, and we include pre-race conditioning plans and friendly pace groups so you finish comfortably.\n\nObjection: I want to register with colleagues/friends.\nRebuttal: We have Corporate & Group registration options so your whole team can run together with unified kit pickup."
  ),
  makeEntry(
    'default-marathon-training',
    'times-marathon',
    'Training Material',
    'Times Marathon - Complete Agent Training Playbook',
    "Module 1: Energy & Tone — Keep calls energetic, motivating, and community-driven.\nModule 2: Category Matching — Recommend 5K for beginners/corporate teams, 10K for regular joggers, Half Marathon for seasoned runners.\nModule 3: Payment Dropoff Recovery — Walk through bib/kit inclusions and send direct checkout link.\nModule 4: Cross-Sell — Pitch Times Health+ guided yoga and preventive wellness for runner mobility, breath control, and post-run recovery."
  ),

  // --- Parwah (proposed) ---
  makeEntry(
    'default-parwah-desc',
    'parwah',
    'Product Description',
    'Parwah - Core Product Description',
    'Parwah is a family healthcare administration and caregiver coordination platform designed to help families organize appointments, reminders, records, and follow-ups for parents and loved ones with peace of mind.'
  ),
  makeEntry(
    'default-parwah-pitch',
    'parwah',
    'Pitch',
    'Parwah - Standard Sales Pitch & Discovery',
    "Hello {{userName}}, this is {{agentName}} calling regarding Parwah. Managing parents' and family appointments, follow-ups, and care schedules across cities can be overwhelming. Parwah keeps every family member's care reminders and coordination in one calm, organized place. Are you currently coordinating care for parents or family members?"
  ),
  makeEntry(
    'default-parwah-pricing',
    'parwah',
    'Pricing',
    'Parwah - Family Plans & Pricing',
    'Parwah offers Family Monthly and Family Annual plans, plus Single Family and Extended Parents configurations so multiple caregivers can stay synced on one household account.'
  ),
  makeEntry(
    'default-parwah-rebuttals',
    'parwah',
    'Rebuttals',
    'Parwah - Common Objections & Rebuttals',
    "Objection: We already manage things on WhatsApp groups.\nRebuttal: Family WhatsApp chats bury prescription dates and appointment reminders under daily messages. Parwah gives you a dedicated, searchable care timeline everyone in the family can trust.\n\nObjection: My parents aren't tech-savvy.\nRebuttal: You or another caregiver can manage everything on their behalf, while parents receive simple, clear reminders."
  ),
  makeEntry(
    'default-parwah-training',
    'parwah',
    'Training Material',
    'Parwah - Complete Agent Training Playbook',
    "Module 1: Empathy & Respect — Use a calm, reassuring, practical tone.\nModule 2: Privacy Rule — Never reference sensitive medical conditions or pressure caregivers using health history.\nModule 3: Value Framing — Focus on coordination, missed-follow-up prevention, and multi-caregiver peace of mind.\nModule 4: Cross-Sell — Offer Times Health+ preventive wellness resources for caregivers when appropriate."
  ),

  // --- LoosenUp (proposed) ---
  makeEntry(
    'default-loosenup-desc',
    'loosenup',
    'Product Description',
    'LoosenUp - Core Product Description',
    'LoosenUp provides guided stress-relief, mindfulness, breathwork, and everyday mental well-being micro-sessions designed to fit into busy workdays and support calmer daily routines.'
  ),
  makeEntry(
    'default-loosenup-pitch',
    'loosenup',
    'Pitch',
    'LoosenUp - Standard Sales Pitch & Discovery',
    "Hello {{userName}}, this is {{agentName}} reaching out about LoosenUp. If you're looking for short, practical breathwork and decompression routines that fit between meetings, LoosenUp offers guided 5-to-10 minute sessions tailored to busy schedules. Would you like a quick walkthrough of how the daily routines work?"
  ),
  makeEntry(
    'default-loosenup-pricing',
    'loosenup',
    'Pricing',
    'LoosenUp - Plan Tiers & Workplace Options',
    'LoosenUp is available in Monthly, Quarterly, and Annual plans, as well as Individual and Workplace Well-being configurations.'
  ),
  makeEntry(
    'default-loosenup-rebuttals',
    'loosenup',
    'Rebuttals',
    'LoosenUp - Common Objections & Rebuttals',
    "Objection: I don't have time for meditation apps.\nRebuttal: LoosenUp is built around 5-to-10 minute micro-sessions you can do right at your desk between calls.\n\nObjection: I'm not sure it will help me.\nRebuttal: You can start with the Monthly plan to try the guided breathwork and decompression tracks with zero long-term lock-in."
  ),
  makeEntry(
    'default-loosenup-training',
    'loosenup',
    'Training Material',
    'LoosenUp - Complete Agent Training Playbook',
    "Module 1: Tone & Ethics — Calm, non-judgmental, supportive; never make clinical or therapeutic claims.\nModule 2: Privacy — Respect mental well-being privacy strictly; never infer conditions.\nModule 3: Micro-Habit Framing — Position 5-10 minute decompression resets for workday balance.\nModule 4: Cross-Sell — Pair with Times Health+ guided yoga when callers ask for gentle physical movement."
  ),

  // --- General ---
  makeEntry(
    'default-general-desc',
    'General',
    'Product Description',
    'General - Multi-Product TeleSuite Overview',
    'Unified TeleSuite workspace covering ET Prime, TOI+, Times Health+ (including Guided Yoga & Mindful Monday), Times Marathon, Parwah, and LoosenUp with synchronized CRM 360, Dialer Operations, and Lifecycle Engagement.'
  ),
  makeEntry(
    'default-general-training',
    'General',
    'Training Material',
    'General - Telecalling & CRM Excellence SOP',
    "Module 1: Pre-Call Check — Verify consent status, lead stage, and active product in the LHS product selector.\nModule 2: Call Structure — Greeting & identity confirmation → Needs discovery → Product value & verified offer → Objection handling → Clear next step / payment link.\nModule 3: Post-Call Hygiene — Log disposition, schedule follow-up within cooldown window, and trigger approved WhatsApp/Email follow-up.\nModule 4: QA & Scoring — Upload or auto-ingest call recordings (MP3, MP4, M4A, WAV, WEBM) for Roman-script diarized transcription and rubric scoring."
  ),
];

export function mergeWithDefaultKnowledgeBase(existing: KnowledgeFile[] | undefined | null): KnowledgeFile[] {
  const map = new Map<string, KnowledgeFile>();
  for (const def of DEFAULT_KNOWLEDGE_BASE) {
    map.set(def.id, def);
  }
  for (const item of existing || []) {
    if (item && item.id) {
      map.set(item.id, {
        ...item,
        product: item.product ? resolveCanonicalProductName(item.product) : item.product,
      });
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => new Date(b.uploadDate).getTime() - new Date(a.uploadDate).getTime()
  );
}
