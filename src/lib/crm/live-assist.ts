export type CallingMode = 'B2C' | 'B2B';

export interface ScriptStage {
  id: 'opening' | 'consent' | 'discovery' | 'valuePitch' | 'offer' | 'closing';
  label: string;
  guidance: string;
  covered: boolean;
}

export interface LiveTranscriptSignals {
  stages: ScriptStage[];
  adherencePct: number;
  detectedObjections: Array<{ type: string; label: string }>;
  complianceAlerts: string[];
  agentTalkRatioPct: number | null;
}

const STAGE_PATTERNS: Record<ScriptStage['id'], RegExp> = {
  opening: /\b(hello|hi|namaste|good morning|good afternoon|good evening|calling from|this is)\b/i,
  consent: /\b(good time|quick minute|two minutes|permission|speak right now|baat kar|samay hai)\b/i,
  discovery: /\b(what are you looking|goal|team size|how many seats|currently using|challenge|requirement|kya dekh|company|department|distance)\b/i,
  valuePitch: /\b(benefit|include|epaper|stock reports|mindful monday|guided yoga|nutrition|timing chip|dashboard|coordination|breathwork|ad-lite|exclusive|gst invoice)\b/i,
  offer: /\b(plan|annual|quarterly|monthly|bundle|2\+1|6\+6|slab|corporate|seat|checkout|link|scheme|offer|renewal|group registration)\b/i,
  closing: /\b(send you|whatsapp|email|callback|schedule|follow up|confirm|next step|thank you|dhanyawad)\b/i,
};

const OBJECTION_PATTERNS: Array<{ type: string; label: string; regex: RegExp }> = [
  { type: 'price', label: 'Price / Budget Concern', regex: /\b(expensive|costly|price|budget|mehenga|zyada|discount|cheaper|kam karo)\b/i },
  { type: 'time', label: 'Busy / No Time', regex: /\b(busy|no time|later|call back|meeting|driving|baad mein|time nahi)\b/i },
  { type: 'send_info', label: 'Send Info on WhatsApp / Email', regex: /\b(send on whatsapp|whatsapp me|send email|send details|brochure|proposal bhej)\b/i },
  { type: 'competitor', label: 'Using Free / Competitor Option', regex: /\b(youtube|free|already have|gym|print paper|another app|competitor|whatsapp group)\b/i },
  { type: 'decision_maker', label: 'Needs Manager / Family Approval', regex: /\b(manager|boss|hr team|procurement|finance team|ask my|spouse|parents|approval)\b/i },
  { type: 'dnc', label: 'Opt-out / Do Not Call Signal', regex: /\b(do not call|stop calling|remove my number|dnc|not interested at all|unsubscribe|mat karo call)\b/i },
];

const COMPLIANCE_RULES: Array<{ regex: RegExp; alert: string }> = [
  {
    regex: /\b(guaranteed return|sure shot stock|100% profit|guaranteed profit)\b/i,
    alert: 'Compliance Risk: Never guarantee investment or stock returns.',
  },
  {
    regex: /\b(cure|diagnose|replace your doctor|medical treatment|clinical therapy)\b/i,
    alert: 'Compliance Risk: Never make clinical, medical, or therapeutic claims.',
  },
  {
    regex: /\b(do not call|stop calling|remove my number|dnc)\b/i,
    alert: 'Consent Guardrail: Customer requested opt-out — apologize politely, end pitch immediately, and log "DNC - Do Not Call".',
  },
  {
    regex: /\b(90% off|80% off|free lifetime|special personal discount)\b/i,
    alert: 'Commercial Guardrail: Quote only verified offers & slabs from the Offers Registry.',
  },
];

export function getScriptChecklist(
  callingMode: CallingMode,
  productDisplayName: string
): Omit<ScriptStage, 'covered'>[] {
  if (callingMode === 'B2B') {
    return [
      {
        id: 'opening',
        label: 'Executive Opening',
        guidance: `Introduce yourself and ${productDisplayName} clearly with business context.`,
      },
      {
        id: 'consent',
        label: 'Time Permission',
        guidance: 'Confirm 2 minutes are convenient before pitching.',
      },
      {
        id: 'discovery',
        label: 'BANT / Seat Discovery',
        guidance: 'Confirm team size (seats), current workflow/tools, decision-maker, and timeline.',
      },
      {
        id: 'valuePitch',
        label: 'ROI & Team Value',
        guidance: `Connect ${productDisplayName} benefits to team productivity, wellness, or corporate goals.`,
      },
      {
        id: 'offer',
        label: 'Verified B2B Slab / GST',
        guidance: 'Reference approved corporate seat slabs, consolidated GST invoice, and onboarding.',
      },
      {
        id: 'closing',
        label: 'Proposal / Demo Next Step',
        guidance: 'Confirm email for formal proposal/quote or lock a calendar slot with decision-maker.',
      },
    ];
  }

  return [
    {
      id: 'opening',
      label: 'Warm Brand Opening',
      guidance: `Greet naturally and introduce ${productDisplayName}.`,
    },
    {
      id: 'consent',
      label: 'Permission Check',
      guidance: 'Ask if now is a good time for a brief 1–2 minute conversation.',
    },
    {
      id: 'discovery',
      label: 'Need & Dropoff Discovery',
      guidance: 'Understand customer goal or why they dropped off at plan/payment stage.',
    },
    {
      id: 'valuePitch',
      label: 'Tailored Benefits',
      guidance: `Highlight 2–3 verified ${productDisplayName} benefits matched to stated need.`,
    },
    {
      id: 'offer',
      label: 'Verified Offer / Plan',
      guidance: 'Present only active, verified plans/continuity bundles with zero fabricated discounts.',
    },
    {
      id: 'closing',
      label: 'Checkout / Callback Close',
      guidance: 'Share verified checkout link on WhatsApp/Email or confirm exact callback time.',
    },
  ];
}

export function analyzeLiveTranscriptSignals(
  transcript: string,
  callingMode: CallingMode,
  productDisplayName: string
): LiveTranscriptSignals {
  const text = (transcript || '').trim();
  const baseStages = getScriptChecklist(callingMode, productDisplayName);

  const stages: ScriptStage[] = baseStages.map((stage) => ({
    ...stage,
    covered: text.length > 0 && STAGE_PATTERNS[stage.id].test(text),
  }));

  const coveredCount = stages.filter((s) => s.covered).length;
  const adherencePct = Math.round((coveredCount / stages.length) * 100);

  const detectedObjections = OBJECTION_PATTERNS.filter((o) => o.regex.test(text)).map((o) => ({
    type: o.type,
    label: o.label,
  }));

  const complianceAlerts = COMPLIANCE_RULES.filter((r) => r.regex.test(text)).map((r) => r.alert);

  // Estimate agent talk ratio when speaker prefixes exist
  let agentWords = 0;
  let customerWords = 0;
  for (const line of text.split(/\n+/)) {
    const trimmed = line.trim();
    if (/^agent\s*:/i.test(trimmed)) {
      agentWords += trimmed.replace(/^agent\s*:/i, '').trim().split(/\s+/).filter(Boolean).length;
    } else if (/^customer\s*:/i.test(trimmed)) {
      customerWords += trimmed.replace(/^customer\s*:/i, '').trim().split(/\s+/).filter(Boolean).length;
    }
  }
  const totalTagged = agentWords + customerWords;
  const agentTalkRatioPct = totalTagged >= 10 ? Math.round((agentWords / totalTagged) * 100) : null;
  if (agentTalkRatioPct !== null && agentTalkRatioPct > 72) {
    complianceAlerts.push(
      `Talk Ratio Alert (${agentTalkRatioPct}% agent): Pause and ask an open discovery question to engage the customer.`
    );
  }

  return {
    stages,
    adherencePct,
    detectedObjections,
    complianceAlerts,
    agentTalkRatioPct,
  };
}
