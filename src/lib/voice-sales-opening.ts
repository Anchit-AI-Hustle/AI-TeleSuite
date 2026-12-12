import { romanizeToEnglishScript } from './romanize.ts';
export { getVoiceLanguage as getVoiceSalesLanguage } from './voice-profile.ts';

export interface VoiceSalesOpeningPair {
  /** Readable English Roman script for the call transcript */
  text: string;
  /** Native script for accurate TTS pronunciation */
  spokenText: string;
}

export function buildVoiceSalesOpeningPair({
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
  language?: string;
}): VoiceSalesOpeningPair {
  const customer = userName?.trim();
  const agent = agentName?.trim();
  const product = productDisplayName.trim();
  const brand = brandName?.trim();
  const organisation = brand && brand.toLowerCase() !== product.toLowerCase() ? brand : '';
  const lang = language.toLowerCase().split(/[-_]/)[0] || 'en';

  if (lang === 'hi') {
    const speaker = agent ? `मैं ${agent} हूँ, एक एआई सहायक।` : 'मैं एक एआई सहायक हूँ।';
    const purpose = organisation
      ? `${organisation} की ओर से ${product} के बारे में बात करनी है।`
      : `${product} के बारे में बात करनी है।`;
    const spokenText = `नमस्ते${customer ? ` ${customer}` : ''}, ${speaker} ${purpose} क्या अभी बात कर सकते हैं?`;
    const romanSpeaker = agent ? `main ${agent} hoon, ek AI sahayak.` : 'main ek AI sahayak hoon.';
    const romanPurpose = organisation
      ? `${organisation} ki ore se ${product} ke baare mein baat karni hai.`
      : `${product} ke baare mein baat karni hai.`;
    const text = `Namaste${customer ? ` ${customer}` : ''}, ${romanSpeaker} ${romanPurpose} Kya abhi baat kar sakte hain?`;
    return { text, spokenText };
  }

  if (lang === 'ta') {
    const spokenText = `வணக்கம்${customer ? ` ${customer}` : ''}, நான் ${agent || 'ஒரு AI உதவியாளர்'}. ${organisation ? `${organisation} சார்பாக ` : ''}${product} பற்றி பேச அழைத்தேன். இப்போது பேசலாமா?`;
    return { text: romanizeToEnglishScript(spokenText), spokenText };
  }

  if (lang === 'te') {
    const spokenText = `నమస్కారం${customer ? ` ${customer}` : ''}, నేను ${agent || 'AI సహాయకుడిని'}. ${organisation ? `${organisation} తరఫున ` : ''}${product} గురించి మాట్లాడటానికి కాల్ చేశాను. ఇప్పుడు మాట్లాడవచ్చా?`;
    return { text: romanizeToEnglishScript(spokenText), spokenText };
  }

  if (lang === 'bn') {
    const spokenText = `নমস্কার${customer ? ` ${customer}` : ''}, আমি ${agent || 'একজন AI সহায়ক'}। ${organisation ? `${organisation}-এর পক্ষ থেকে ` : ''}${product} নিয়ে কথা বলতে চাই। এখন কি কথা বলা যাবে?`;
    return { text: romanizeToEnglishScript(spokenText), spokenText };
  }

  if (lang === 'mr') {
    const spokenText = `नमस्कार${customer ? ` ${customer}` : ''}, मी ${agent || 'एक AI सहाय्यक'} बोलत आहे. ${organisation ? `${organisation} तर्फे ` : ''}${product} बद्दल बोलायचे आहे. आता बोलू शकतो का?`;
    return { text: romanizeToEnglishScript(spokenText), spokenText };
  }

  const speaker = agent ? `I'm ${agent}, an AI assistant` : "I'm an AI assistant";
  const english = `Hi${customer ? ` ${customer}` : ''}, ${speaker}${organisation ? ` with ${organisation}` : ''}. I'm calling about ${product}. Is now a good time to talk?`;
  return { text: english, spokenText: english };
}

export function buildVoiceSalesOpening(params: {
  agentName?: string;
  userName?: string;
  brandName?: string;
  productDisplayName: string;
  language?: string;
}): string {
  return buildVoiceSalesOpeningPair(params).spokenText;
}
