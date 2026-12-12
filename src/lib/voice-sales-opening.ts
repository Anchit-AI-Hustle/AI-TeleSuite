export function getVoiceSalesLanguage(voiceId: string): 'en' | 'hi' {
  return voiceId.startsWith('hi-') ? 'hi' : 'en';
}

export function buildVoiceSalesOpening({
  agentName,
  userName,
  brandName,
  productDisplayName,
  language = 'en',
}: {
  agentName?: string;
  userName?: string;
  brandName?: string;
  productDisplayName: string;
  language?: 'en' | 'hi';
}): string {
  const customer = userName?.trim();
  const agent = agentName?.trim();
  const product = productDisplayName.trim();
  const brand = brandName?.trim();
  const organisation = brand && brand.toLowerCase() !== product.toLowerCase() ? brand : '';
  if (language === 'hi') {
    const speaker = agent ? `मैं ${agent} हूँ, एक एआई सहायक।` : 'मैं एक एआई सहायक हूँ।';
    const purpose = organisation ? `${organisation} की ओर से ${product} के बारे में बात करनी है।` : `${product} के बारे में बात करनी है।`;
    return `नमस्ते${customer ? ` ${customer}` : ''}, ${speaker} ${purpose} क्या अभी बात कर सकते हैं?`;
  }
  const speaker = agent ? `I'm ${agent}, an AI assistant` : "I'm an AI assistant";
  return `Hi${customer ? ` ${customer}` : ''}, ${speaker}${organisation ? ` with ${organisation}` : ''}. I'm calling about ${product}. Is now a good time to talk?`;
}
