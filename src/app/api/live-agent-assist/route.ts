import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizedUserId } from '@/lib/auth/require-auth';
import { ai } from '@/ai/genkit';
import { AI_MODELS } from '@/ai/config/models';
import { rateLimiter, RATE_LIMITS } from '@/lib/rate-limiter';
import { retrieveServerRagContext } from '@/lib/knowledge-base/server-rag';
import { getCrmDb } from '@/lib/crm/db';
import {
  formatVerifiedOffersForPrompt,
  getVerifiedOffersForContext,
  mergeOffersWithDefaults,
  type OfferScheme,
} from '@/lib/crm/offers';
import { analyzeLiveTranscriptSignals } from '@/lib/crm/live-assist';
import { DEFAULT_PRODUCTS, resolveCanonicalProductName } from '@/lib/products/catalog';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

async function access(req: NextRequest) {
  return authorizedUserId(req, 'agent');
}

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

const assistRequestSchema = z.object({
  action: z.enum(['rebuttal', 'wrap_up']).default('rebuttal'),
  product: z.string().trim().min(1).max(100),
  callingMode: z.enum(['B2C', 'B2B']).default('B2C'),
  language: z.enum(['English', 'Hindi', 'Hinglish']).default('English'),
  customerName: z.string().trim().max(120).optional(),
  customerCohort: z.string().trim().max(120).optional(),
  companyName: z.string().trim().max(160).optional(),
  seats: z.number().int().min(1).max(100000).optional(),
  transcript: z.string().max(25000).default(''),
  latestCustomerUtterance: z.string().max(2000).default(''),
});

const rebuttalOutputSchema = z.object({
  detectedIntent: z.string().min(1).max(120),
  rebuttalOptions: z.array(z.string().min(1).max(400)).min(1).max(3),
  nextBestQuestion: z.string().min(1).max(240),
  recommendedOfferCode: z.string().max(60).optional().default(''),
  complianceNotes: z.array(z.string().max(240)).max(5).optional().default([]),
});

const wrapUpOutputSchema = z.object({
  summary: z.string().min(1).max(1200),
  suggestedDisposition: z.string().min(1).max(120),
  extractedObjections: z.array(z.string().max(200)).max(6).default([]),
  nextAction: z.string().min(1).max(300),
  followUpMessage: z.string().min(1).max(1000),
});

async function loadOwnerOffers(ownerId: string): Promise<OfferScheme[]> {
  try {
    const q = await getCrmDb();
    const rows = (await q`
      select * from ats_product_offers where owner_id=${ownerId} limit 200
    `) as Array<Record<string, unknown>>;
    const stored: OfferScheme[] = rows.map((r) => ({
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
    return mergeOffersWithDefaults(stored);
  } catch {
    return mergeOffersWithDefaults([]);
  }
}

export async function POST(req: NextRequest) {
  const owner = await access(req);
  if (!owner) return reply({ error: 'Sign in required' }, 401);
  if (req.headers.get('origin') !== req.nextUrl.origin) {
    return reply({ error: 'Invalid origin' }, 403);
  }

  const parsed = assistRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return reply(
      { error: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') },
      400
    );
  }

  if (
    !(
      await rateLimiter.checkDistributed({
        identifier: 'live-assist:' + owner,
        maxRequests: Math.max(RATE_LIMITS.MODERATE.maxRequests, 90),
        windowMs: RATE_LIMITS.MODERATE.windowMs,
      })
    ).allowed
  ) {
    return reply({ error: 'Live assist rate limit reached; retry shortly.' }, 429);
  }

  const d = parsed.data;
  const canonicalProduct = resolveCanonicalProductName(d.product);
  const productMeta = DEFAULT_PRODUCTS.find((p) => p.name === canonicalProduct);
  const productDisplayName = productMeta?.displayName || canonicalProduct;

  const [allOffers, ragContext] = await Promise.all([
    loadOwnerOffers(owner),
    retrieveServerRagContext({
      userId: owner,
      product: canonicalProduct,
      productDisplayName,
      brandName: productMeta?.brandName,
      customerCohort: d.customerCohort,
      query: `${d.latestCustomerUtterance} ${d.transcript.slice(-600)} ${d.callingMode} rebuttal offer`,
      maxChars: 7000,
    }).catch(() => ''),
  ]);

  const verifiedOffers = getVerifiedOffersForContext({
    offers: allOffers,
    product: canonicalProduct,
    segment: d.callingMode,
    cohort: d.customerCohort,
    seats: d.seats,
  });

  const signals = analyzeLiveTranscriptSignals(
    `${d.transcript}\nCustomer: ${d.latestCustomerUtterance}`.trim(),
    d.callingMode,
    productDisplayName
  );

  const offersPromptBlock = formatVerifiedOffersForPrompt(verifiedOffers.approvedOffers);

  if (d.action === 'wrap_up') {
    try {
      const result = await ai.generate<z.infer<typeof wrapUpOutputSchema>>({
        model: AI_MODELS.COST_EFFICIENT,
        prompt: `You are an internal CRM call analyst summarizing a live ${d.callingMode} call for ${productDisplayName}.
Customer: ${d.customerName || 'Caller'} ${d.companyName ? `(Company: ${d.companyName})` : ''} | Cohort: ${d.customerCohort || 'General'} | Language for follow-up: ${d.language}

Verified Active Offers (ONLY cite facts from here or KB):
${offersPromptBlock}

Product Knowledge Base:
${ragContext || 'Use strictly verified facts.'}

Live Call Transcript:
${d.transcript || d.latestCustomerUtterance || 'Short call with no transcript captured.'}

Return JSON with:
- summary: a factual, concise 2-4 sentence CRM note: customer goal, material questions/objections, what the agent actually explained, and the outcome. Never invent agreement, purchase intent or a commitment.
- suggestedDisposition: choose the single best match from ['Sale Completed','Interested','Callback Requested','Follow-up Required','Wants More Information','Price Too High','Already Subscribed','Not Interested','Busy','No Answer','DNC - Do Not Call']. Select DNC only when the customer explicitly requests no further contact.
- extractedObjections: distinct objections actually expressed by the customer; empty when none were expressed.
- nextAction: one specific, owner-actionable next step consistent with what the customer agreed to. For DNC, suppress future outreach immediately.
- followUpMessage: a polished, concise, respectful WhatsApp/Email recap in ${d.language}. Send only when the customer has consented to that channel. Use only verified benefits, current approved offers and official links; never imply a purchase or appointment that was not agreed.`,
        output: { format: 'json', schema: wrapUpOutputSchema },
      });
      const wrapUp = wrapUpOutputSchema.parse(result.output);
      return reply({
        wrapUp,
        signals,
        approvedOffers: verifiedOffers.approvedOffers,
      });
    } catch {
      const hasDnc = signals.detectedObjections.some((o) => o.type === 'dnc');
      const hasPrice = signals.detectedObjections.some((o) => o.type === 'price');
      return reply({
        source: 'rules',
        wrapUp: {
          summary: `Live ${d.callingMode} call for ${productDisplayName}. Detected topics: ${
            signals.detectedObjections.map((o) => o.label).join(', ') || 'General inquiry'
          }.`,
          suggestedDisposition: hasDnc
            ? 'DNC - Do Not Call'
            : hasPrice
              ? 'Price Too High'
              : 'Follow-up Required',
          extractedObjections: signals.detectedObjections.map((o) => o.label),
          nextAction: hasDnc
            ? 'Mark contact as opted-out immediately and suppress future outreach.'
            : 'Send verified product summary and schedule consented follow-up.',
          followUpMessage: `Thank you for speaking with us about ${productDisplayName}. Here is the official link for your reference: ${
            verifiedOffers.approvedOffers[0]?.checkoutUrl || productMeta?.brandUrl || ''
          }`.trim(),
        },
        signals,
        approvedOffers: verifiedOffers.approvedOffers,
      });
    }
  }

  // Real-time rebuttal & next-best-response generation
  try {
    const result = await ai.generate<z.infer<typeof rebuttalOutputSchema>>({
      model: AI_MODELS.COST_EFFICIENT,
      prompt: `You are a real-time AI Sales Copilot assisting a live calling agent during an active ${d.callingMode} phone call for ${productDisplayName}.
Language for spoken responses: ${d.language} (for Hinglish/Hindi write natural Romanized phone Hindi/Hinglish so the agent can read it smoothly aloud).
Customer: ${d.customerName || 'Customer'} ${d.companyName ? `| Company: ${d.companyName}` : ''} ${d.seats ? `| Est. Seats: ${d.seats}` : ''} | Cohort: ${d.customerCohort || 'General'}

Verified Active ${d.callingMode} Offers & Schemes (ONLY quote offers listed here; NEVER invent prices or unapproved discounts):
${offersPromptBlock}

Product Knowledge Base:
${ragContext || 'Use strictly verified benefits from catalog.'}

Live Call Transcript So Far:
${d.transcript || '(Call just started)'}

Latest Customer Statement / Objection:
"${d.latestCustomerUtterance || 'Customer is listening; suggest strong value continuation.'}"

Return valid JSON with these fields:
- detectedIntent: a precise, customer-friendly label for the latest customer intent or objection.
- rebuttalOptions: exactly 2 distinct, ready-to-say responses, each under 45 words. Option 1 should directly answer the customer's latest statement. Option 2 should offer a genuinely different helpful angle or next step. Each response must acknowledge the customer's point before responding, sound like a polished and empathetic human professional, use natural ${d.language} suitable for a live phone conversation, and be easy to say in one breath. Avoid robotic openings, filler, pressure, exaggerated claims, repeated wording, jargon and unsupported promises. Use Romanized Hindi/Hinglish when requested. Ground every product, benefit, price and offer statement strictly in verified product facts and eligible ${d.callingMode} offers above. If evidence is missing, say so plainly rather than improvising.
- nextBestQuestion: one concise, open-ended question that logically follows the response and advances discovery without pressuring the customer. Do not ask for information already provided in the transcript.
- recommendedOfferCode: exact code of the single best matching eligible offer from the Verified Active Offers list above, or an empty string when no offer clearly fits. Never recommend a blocked, expired, ineligible or unverified offer.
- complianceNotes: only immediate, actionable guardrails. Include DNC/consent requirements when applicable; do not add generic boilerplate.`,
      output: { format: 'json', schema: rebuttalOutputSchema },
    });
    const assist = rebuttalOutputSchema.parse(result.output);
    return reply({
      assist,
      signals,
      approvedOffers: verifiedOffers.approvedOffers,
      blockedOffers: verifiedOffers.blockedOffers,
    });
  } catch (error) {
    // The agent is mid-call: verified offers and rules beat an error, but say which it is.
    console.error('Live assist fell back to rules:', error instanceof Error ? error.message.slice(0, 300) : error);
    const topOffer = verifiedOffers.approvedOffers[0];
    return reply({
      source: 'rules',
      assist: {
        detectedIntent: signals.detectedObjections[0]?.label || 'Live Call Guidance',
        rebuttalOptions: [
          topOffer
            ? topOffer.scriptTalkingPoint
            : `I completely understand. With ${productDisplayName}, you get verified benefits tailored to your needs without unnecessary clutter.`,
          d.callingMode === 'B2B'
            ? `Happy to share a formal ${productDisplayName} corporate proposal with GST invoicing once we confirm your team seat count.`
            : `If you'd like, I can share the official ${productDisplayName} link right now so you can review the verified plan at your convenience.`,
        ],
        nextBestQuestion:
          d.callingMode === 'B2B'
            ? 'Roughly how many team members or seats would you like to cover?'
            : 'Which part of the plan matters most to you right now?',
        recommendedOfferCode: topOffer?.code || '',
        complianceNotes: signals.complianceAlerts,
      },
      signals,
      approvedOffers: verifiedOffers.approvedOffers,
      blockedOffers: verifiedOffers.blockedOffers,
    });
  }
}
