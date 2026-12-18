import type { KnowledgeFile } from '@/types';
import { DEFAULT_PRODUCTS } from '../products/catalog.ts';

const SYSTEM_KB_DATE = '2026-12-01T00:00:00.000Z';

function makeSystemEntry(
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
    uploadDate: SYSTEM_KB_DATE,
    textContent,
    isTextEntry: true,
  };
}

const PRODUCT_CATALOG_TRAINING_ENTRIES: KnowledgeFile[] = DEFAULT_PRODUCTS.map((p) => {
  const lines = [
    `Product Key: ${p.name}`,
    `Display Name: ${p.displayName}`,
    `Vertical: ${p.vertical || 'General'}`,
    `Brand Name: ${p.brandName || 'N/A'}`,
    `Official URL: ${p.brandUrl || 'N/A'}`,
    `Description: ${p.description || 'N/A'}`,
    p.brandIdentity?.tone ? `Brand Tone: ${p.brandIdentity.tone}` : '',
    p.brandIdentity?.tagline ? `Tagline: ${p.brandIdentity.tagline}` : '',
    p.salesPlans?.length ? `Sales Plans: ${p.salesPlans.join(', ')}` : '',
    p.specialPlanConfigurations?.length
      ? `Special Plan Configurations: ${p.specialPlanConfigurations.join('; ')}`
      : '',
    p.customerCohorts?.length ? `Target Customer Cohorts: ${p.customerCohorts.join(', ')}` : '',
    p.approvedBenefits?.length
      ? `Approved Benefits:\n- ${p.approvedBenefits.join('\n- ')}`
      : '',
    p.eligibleOffers?.length
      ? `Eligible Offers:\n${p.eligibleOffers
          .map(
            (o) =>
              `- [${o.code}] ${o.title} (Eligibility: ${o.eligibility}) — ${o.discountSummary}`
          )
          .join('\n')}`
      : '',
    p.crossSellTargets?.length
      ? `Cross-Sell Rules:\n${p.crossSellTargets
          .map(
            (c) =>
              `- Target: ${c.targetProduct} | Use Case: ${c.useCase} | Signals: ${c.triggerSignals.join(', ')} | Pitch: ${c.pitchAngle} | Suppression: ${c.suppressionRule}`
          )
          .join('\n')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  return makeSystemEntry(
    `system-catalog:${p.name}`,
    p.name,
    'System Training & Catalog',
    `${p.displayName} — System Catalog, Plans & Cross-Sell Logic`,
    lines
  );
});

const PLATFORM_ARCHITECTURE_TRAINING_ENTRIES: KnowledgeFile[] = [
  makeSystemEntry(
    'system-platform:modules',
    'General',
    'System Training & Architecture',
    'AI-TeleSuite Platform Modules & Capabilities',
    [
      'AI-TeleSuite is an enterprise AI-native telecalling, CRM, contact-centre, lifecycle marketing, and revenue intelligence platform.',
      'Core Modules:',
      '1. Command Centre & Home: Unified operations overview and quick navigation across all verticals.',
      '2. CRM & Revenue Operations (Contacts & Sales Pipeline, Customer 360): Lead management, stage progression, priority scoring (Hot/Warm/Cool), anomaly detection (payment dropoffs, overdue follow-ups, consent mismatches), Customer 360 timeline, subscriptions, tasks, and cross-sell recommendations.',
      '3. AI Sales Copilot (Pitch Generator, Rebuttal Assistant): Product-grounded sales pitch generation and objection-handling rebuttals tailored to customer cohort, sales plan, and approved offers.',
      '4. Dialer & Contact Centre (Dialer Operations, Call Automation): Outbound/inbound call execution, webhook ingestion, disposition logging, and recording management.',
      '5. AI Voice Agents (AI Voice Sales Agent, AI Voice Support Agent, Conversation Histories): Real-time multilingual voice sales and customer support with native-script TTS pronunciation, English Roman-script transcripts, call recording, and automated post-call QA scoring.',
      '6. Call Intelligence (Call Scoring, Combined Call Analysis, Transcription, Batch Audio Downloader): Diarized Roman-script transcription, rubric-based call quality scoring, and multi-call insights.',
      '7. Lifecycle & Engagement (Engagement Studio, Creative Studio): Consent-gated WhatsApp, Email, and SMS campaign orchestration, channel contracts, and dual-brand creative rendering.',
      '8. Training & Enablement (Training Deck, Replication Generator) & Analytics (Telecalling MIS, Data Analysis): Agent enablement decks, grouped telecalling MIS reporting, and cohort funnel analytics.',
      '9. Products & Knowledge Base: Centralized RAG knowledge base combining product catalog, default playbooks, live official web sources, and user-uploaded documents.',
    ].join('\n')
  ),
  makeSystemEntry(
    'system-platform:compliance-and-grounding',
    'General',
    'System Training & Compliance Rules',
    'AI-TeleSuite Compliance, Consent & Grounding Rules',
    [
      'Mandatory Telecalling & AI Grounding Rules:',
      '1. IST Calling Window: Outbound calling and automated outreach are permitted only between 09:00 and 21:00 IST.',
      '2. Consent & Opt-Out Enforcement: Never contact or cross-sell to leads who have opted out, lack active consent, or have an unresolved support complaint.',
      '3. Zero Fabrication Policy: Never invent product pricing, discounts, benefits, commercial eligibility, or customer account data. Quote only verified Knowledge Base and Product Catalog facts.',
      '4. Support Escalation: For account-specific requests (personal expiry dates, invoices, password resets, billing adjustments), explain that a human agent must securely access their account and offer escalation.',
      '5. Cross-Sell Discipline: Recommend cross-sell products only when trigger signals match customer interest and no suppression rule applies.',
      '6. Transcript Standard: All voice transcripts and captions are normalized to readable English Roman script, while TTS audio speaks in the selected language native script.',
    ].join('\n')
  ),
];

export const SYSTEM_TRAINING_KB_ENTRIES: KnowledgeFile[] = [
  ...PRODUCT_CATALOG_TRAINING_ENTRIES,
  ...PLATFORM_ARCHITECTURE_TRAINING_ENTRIES,
];
