export interface CrossSellDestinationInput {
  crossSell: boolean;
  approvedUrl?: string;
  primaryUrl?: string;
  crossSellUrl?: string;
}

function safeHttpsUrl(value: string | undefined): URL | null {
  if (!value?.trim()) return null;
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null;
    return parsed;
  } catch {
    return null;
  }
}

function canonicalHttpsUrl(url: URL): string {
  const value = url.toString();
  return url.pathname === '/' && !url.search && !url.hash ? value.replace(/\/$/, '') : value;
}

/**
 * A cross-sell destination must belong to the secondary product. A primary
 * checkout URL must never be reused for a different product's CTA.
 */
export function resolveCreativeDestination(input: CrossSellDestinationInput): {
  ok: boolean;
  url: string;
  error?: string;
} {
  if (!input.crossSell) {
    const selected = input.approvedUrl?.trim() || input.primaryUrl?.trim() || '';
    if (!selected) return { ok: true, url: '' };
    const parsed = safeHttpsUrl(selected);
    return parsed
      ? { ok: true, url: canonicalHttpsUrl(parsed) }
      : { ok: false, url: '', error: 'Use a verified HTTPS destination without credentials.' };
  }

  const secondary = safeHttpsUrl(input.crossSellUrl);
  const supplied = input.approvedUrl?.trim() || '';
  const candidate = supplied ? safeHttpsUrl(supplied) : secondary;

  // Destination URLs are optional at draft-generation time. When neither a
  // user-approved URL nor an official product URL exists, generate the copy
  // without a link and surface the missing destination as a review item.
  if (!candidate) {
    return supplied
      ? { ok: false, url: '', error: 'Use a valid HTTPS destination without credentials.' }
      : { ok: true, url: '' };
  }
  if (secondary && candidate.origin !== secondary.origin) {
    return {
      ok: false,
      url: '',
      error: 'The selected destination belongs to a different product. Use the cross-sell product URL, not the primary product checkout URL.',
    };
  }
  return { ok: true, url: canonicalHttpsUrl(candidate) };
}

function normalizeFact(value: string): string {
  return value.normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, ' ').trim();
}

/** Return one benefit independently evidenced by each product's own facts. */
export function selectVerifiedCrossSellBenefits(input: {
  primaryFacts: string;
  secondaryFacts: string;
  primaryBenefits: string[];
  secondaryBenefits: string[];
}): { primary: string; secondary: string } | null {
  const primaryContext = normalizeFact(input.primaryFacts);
  const secondaryContext = normalizeFact(input.secondaryFacts);
  const primary = input.primaryBenefits.find((benefit) => {
    const candidate = normalizeFact(benefit);
    return candidate.length > 0 && primaryContext.includes(candidate);
  });
  const secondary = input.secondaryBenefits.find((benefit) => {
    const candidate = normalizeFact(benefit);
    return candidate.length > 0 && secondaryContext.includes(candidate);
  });
  return primary && secondary ? { primary, secondary } : null;
}
