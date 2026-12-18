export interface AgentEfficiencyInput {
  agentName: string;
  totalCalls: number;
  connectedCalls: number;
  connectRatePct: number;
  avgDurationSeconds: number;
  salesClosed: number;
  followUps: number;
  scoredCalls: number;
  avgAiScore: number | null;
}

export interface AgentCoachingCard {
  agentName: string;
  conversionRatePct: number;
  efficiencyTier: 'Top Performer' | 'Steady' | 'Needs Coaching' | 'Insufficient Data';
  primaryFocus: string;
  actionableSuggestions: string[];
}

export function buildTeamCoachingGuide(agents: AgentEfficiencyInput[]): AgentCoachingCard[] {
  return agents.map((a) => {
    const conversionRatePct =
      a.connectedCalls > 0 ? Math.round((a.salesClosed / a.connectedCalls) * 100) : 0;

    if (a.totalCalls < 3) {
      return {
        agentName: a.agentName,
        conversionRatePct,
        efficiencyTier: 'Insufficient Data',
        primaryFocus: 'Build baseline call volume',
        actionableSuggestions: [
          'Complete at least 5 logged dialer calls with Live Copilot enabled to establish coaching benchmarks.',
        ],
      };
    }

    const suggestions: string[] = [];

    if (a.connectRatePct < 35) {
      suggestions.push(
        `Connect rate is ${a.connectRatePct}% — prioritize Hot Payment/Plan Dropoff leads first and schedule retries across morning (10–12 IST) and evening (17–19 IST) windows.`
      );
    }

    if (a.connectedCalls >= 3 && conversionRatePct < 15) {
      suggestions.push(
        `Sales-per-connected is ${conversionRatePct}% — use the Live Agent Copilot objection chips mid-call to counter price/timing pushback with verified offers before closing.`
      );
    }

    if (a.connectedCalls >= 3 && a.avgDurationSeconds < 45) {
      suggestions.push(
        `Average talk time is ${a.avgDurationSeconds}s — slow down the opening, ask a permission check, and lead with a tailored discovery question instead of pitching immediately.`
      );
    } else if (a.avgDurationSeconds > 420 && conversionRatePct < 20) {
      suggestions.push(
        `Long calls (${Math.round(a.avgDurationSeconds / 60)} min avg) with low close rate — tighten value pitch to 2–3 key benefits and confirm next step/payment link earlier.`
      );
    }

    if (a.avgAiScore !== null && a.avgAiScore < 3.5) {
      suggestions.push(
        `AI QA score is ${a.avgAiScore}/5 — run through the 6-stage Script Tracker during live calls and practice 2 roleplay rounds in AI Voice Sales Agent.`
      );
    }

    if (a.followUps > 0 && a.salesClosed === 0) {
      suggestions.push(
        `${a.followUps} follow-up(s) logged with 0 closures — send verified Creative Studio / Post-Call WhatsApp recaps immediately after each call to improve callback conversion.`
      );
    }

    let efficiencyTier: AgentCoachingCard['efficiencyTier'] = 'Steady';
    if (
      conversionRatePct >= 25 &&
      a.connectRatePct >= 45 &&
      (a.avgAiScore === null || a.avgAiScore >= 4)
    ) {
      efficiencyTier = 'Top Performer';
    } else if (suggestions.length >= 2 || (a.avgAiScore !== null && a.avgAiScore < 3.2)) {
      efficiencyTier = 'Needs Coaching';
    }

    if (suggestions.length === 0) {
      suggestions.push(
        'Strong all-round execution — review top converting transcripts and share winning opening & rebuttal phrasing with the wider calling team.'
      );
    }

    return {
      agentName: a.agentName,
      conversionRatePct,
      efficiencyTier,
      primaryFocus:
        efficiencyTier === 'Top Performer'
          ? 'Mentor peers & expand consented cross-sell'
          : suggestions[0].split('—')[0].trim(),
      actionableSuggestions: suggestions,
    };
  });
}
