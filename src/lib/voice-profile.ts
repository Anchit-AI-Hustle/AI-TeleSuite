export interface BrowserVoiceIdentity {
  voiceURI: string;
  name: string;
  lang: string;
  localService: boolean;
}

export type VoiceGender = 'female' | 'male';

export interface PortableVoiceProfile {
  id: string;
  locale: string;
  name: string;
  gender?: VoiceGender;
}

export const PORTABLE_DEVICE_PROFILES: PortableVoiceProfile[] = [
  { id: 'locale:en-IN:female', locale: 'en-IN', gender: 'female', name: 'English (India) - Female · Cross-device' },
  { id: 'locale:en-IN:male', locale: 'en-IN', gender: 'male', name: 'English (India) - Male · Cross-device' },
  { id: 'locale:hi-IN', locale: 'hi-IN', name: 'Hindi (India) · Cross-device' },
  { id: 'locale:ta-IN', locale: 'ta-IN', name: 'Tamil (India) · Cross-device' },
  { id: 'locale:te-IN', locale: 'te-IN', name: 'Telugu (India) · Cross-device' },
  { id: 'locale:bn-IN', locale: 'bn-IN', name: 'Bengali (India) · Cross-device' },
  { id: 'locale:mr-IN', locale: 'mr-IN', name: 'Marathi (India) · Cross-device' },
  { id: 'locale:kn-IN', locale: 'kn-IN', name: 'Kannada (India) · Cross-device' },
  { id: 'locale:gu-IN', locale: 'gu-IN', name: 'Gujarati (India) · Cross-device' },
  { id: 'locale:ml-IN', locale: 'ml-IN', name: 'Malayalam (India) · Cross-device' },
  { id: 'locale:pa-IN', locale: 'pa-IN', name: 'Punjabi (India) · Cross-device' },
  { id: 'locale:en-US', locale: 'en-US', name: 'English (US) · Cross-device' },
  { id: 'locale:en-GB', locale: 'en-GB', name: 'English (UK) · Cross-device' },
];

const FEMALE_VOICE_HINTS = /\b(female|woman|veena|sangeeta|isha|kavya|heera|neerja|aditi|raveena|kajal|lekha|priya|vani|shruti|swara|tara|samantha|karen|victoria|moira|tessa|fiona|serena|kate|zira|aria|jenny|sonia|libby)\b/i;
const MALE_VOICE_HINTS = /\b(male|man|rishi|prabhat|ravi|hemant|madhur|arjun|kabir|daniel|alex|oliver|george|ryan|arthur|david|mark|guy|christopher)\b/i;

export function inferVoiceGender(nameOrId: string): VoiceGender | undefined {
  const lower = nameOrId.toLowerCase();
  if (lower.startsWith('gnani:v3:')) {
    const speaker = lower.slice('gnani:v3:'.length);
    if (['sohini', 'priyasharm', 'sunaina', 'shivani', 'anitasingh', 'chetana', 'kalpana', 'lakshmi', 'lakshmidevi', 'neelam', 'rajni', 'rekha', 'riyaa', 'shruthi', 'sneha', 'swathi', 'tarika', 'vasudha'].includes(speaker)) return 'female';
    if (['arko', 'prakash', 'mahendra', 'vikramdasu', 'avinash', 'devansh', 'harshad', 'manjunath', 'nitin', 'rahulmehta', 'rajeev', 'rakesh', 'santosh', 'shubham', 'vinod', 'yashraj'].includes(speaker)) return 'male';
  }
  if (lower.startsWith('gnani:')) return 'male';
  if (lower.startsWith('maya2:')) {
    const voice = lower.split(':')[2] || '';
    if (['ahana', 'vaidehi', 'malini', 'charvi', 'jahnavi', 'nivedita', 'ishwari', 'vrinda', 'kayal', 'tanushree'].includes(voice)) return 'female';
    if (['anirban', 'nakul', 'vasant', 'siddhant', 'satvik', 'abhay', 'ritvik', 'sreekar', 'shaunak', 'akshat'].includes(voice)) return 'male';
  }
  if (lower.endsWith(':female')) return 'female';
  if (lower.endsWith(':male')) return 'male';
  if (FEMALE_VOICE_HINTS.test(lower)) return 'female';
  if (MALE_VOICE_HINTS.test(lower)) return 'male';
  return undefined;
}

const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  hi: 'Hindi',
  ta: 'Tamil',
  te: 'Telugu',
  bn: 'Bengali',
  mr: 'Marathi',
  kn: 'Kannada',
  gu: 'Gujarati',
  ml: 'Malayalam',
  pa: 'Punjabi',
  or: 'Odia',
  ur: 'Urdu',
  as: 'Assamese',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  it: 'Italian',
  pt: 'Portuguese',
  ja: 'Japanese',
  ko: 'Korean',
  zh: 'Chinese',
  ar: 'Arabic',
};

const PREVIEW_TEXTS: Record<string, string> = {
  hi: 'नमस्ते, यह आपके चुने हुए स्वर का उदाहरण है।',
  ta: 'வணக்கம், இது நீங்கள் தேர்ந்தெடுத்த குரலின் மாதிரி.',
  te: 'నమస్కారం, ఇది మీరు ఎంచుకున్న వాయిస్ నమూనా.',
  bn: 'নমস্কার, এটি আপনার নির্বাচিত কণ্ঠস্বরের একটি নমুনা।',
  mr: 'नमस्कार, हे तुम्ही निवडलेल्या आवाजाचे उदाहरण आहे.',
  kn: 'ನಮಸ್ಕಾರ, ಇದು ನೀವು ಆಯ್ಕೆ ಮಾಡಿದ ಧ್ವನಿಯ ಮಾದರಿಯಾಗಿದೆ.',
  gu: 'નમસ્તે, આ તમે પસંદ કરેલા અવાજનો નમૂનો છે.',
  ml: 'നമസ്കാരം, ഇത് നിങ്ങൾ തിരഞ്ഞെടുത്ത ശബ്ദത്തിന്റെ മാതൃകയാണ്.',
  pa: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ, ਇਹ ਤੁਹਾਡੇ ਚੁਣੇ ਹੋਏ ਸਵਰ ਦਾ ਨਮੂਨਾ ਹੈ।',
  es: 'Hola, esta es una muestra de la voz que seleccionaste.',
  fr: 'Bonjour, ceci est un aperçu de la voix que vous avez sélectionnée.',
  de: 'Hallo, dies ist eine Vorschau der von Ihnen ausgewählten Stimme.',
  it: 'Ciao, questa è un’anteprima della voce che hai selezionato.',
  pt: 'Olá, esta é uma amostra da voz que você selezionou.',
  ja: 'こんにちは、これは選択した音声のサンプルです。',
  ko: '안녕하세요, 선택하신 음성의 미리 듣기입니다.',
  zh: '你好，这是您所选声音的示例。',
  ar: 'مرحباً، هذه عينة من الصوت الذي اخترته.',
};

export function getVoiceLocale(profile: string): string {
  if (profile.startsWith('gnani:')) return 'en-IN';
  if (profile.startsWith('maya2:')) {
    const language = profile.split(':')[1] || 'hi';
    return language.toLowerCase().replace(/_/g, '-');
  }
  return (profile.replace(/^(?:browser|locale):/, '').match(/^[a-z]{2,3}(?:[-_][a-z]{2,4})?/i)?.[0] || 'en-IN').replace(/_/g, '-');
}

export function getVoiceLanguage(profile: string): string {
  const base = getVoiceLocale(profile).split('-')[0]?.toLowerCase();
  return base || 'en';
}

export function getVoiceLanguageName(profileOrLang: string): string {
  const code = profileOrLang.includes(':') || profileOrLang.includes('-') || profileOrLang.includes('_')
    ? getVoiceLanguage(profileOrLang)
    : profileOrLang.toLowerCase();
  if (LANGUAGE_NAMES[code]) return LANGUAGE_NAMES[code];
  try {
    const display = new Intl.DisplayNames(['en'], { type: 'language' }).of(code);
    if (display) return display;
  } catch {
    // Fallback below
  }
  return 'English';
}

export function getVoicePreviewText(profile: string): string {
  const lang = getVoiceLanguage(profile);
  return PREVIEW_TEXTS[lang] || 'Hello, this is a preview of the voice you selected.';
}

export function browserVoiceId(voice: BrowserVoiceIdentity): string {
  return `browser:${voice.lang}:${voice.voiceURI}`;
}

export function findBrowserVoice<T extends BrowserVoiceIdentity>(voices: readonly T[], id: string): T | undefined {
  return voices.find(voice => browserVoiceId(voice) === id);
}

/**
 * Resolves a voice profile across devices:
 * 1. Exact browserVoiceId match on the current device.
 * 2. Downloaded/on-device voice matching the exact locale (and gender if specified).
 * 3. Any voice matching the exact locale (and gender if specified).
 * 4. Downloaded/on-device voice matching the base language (e.g. hi, en, ta).
 * 5. Any voice matching the base language.
 */
export function resolveBrowserVoice<T extends BrowserVoiceIdentity>(voices: readonly T[], profile: string): T | undefined {
  const exact = findBrowserVoice(voices, profile);
  if (exact) return exact;

  const targetLocale = getVoiceLocale(profile).toLowerCase();
  const targetLang = getVoiceLanguage(profile).toLowerCase();
  const targetGender = inferVoiceGender(profile);

  const pickBest = (candidates: readonly T[]): T | undefined => {
    if (candidates.length === 0) return undefined;
    if (targetGender) {
      const genderMatched = candidates.filter(v => inferVoiceGender(v.name) === targetGender);
      if (genderMatched.length > 0) {
        return genderMatched.find(v => v.localService) ?? genderMatched[0];
      }
    }
    return candidates.find(v => v.localService) ?? candidates[0];
  };

  const sameLocale = voices.filter(v => v.lang.replace(/_/g, '-').toLowerCase() === targetLocale);
  const localeMatch = pickBest(sameLocale);
  if (localeMatch) return localeMatch;

  const sameLang = voices.filter(v => v.lang.replace(/_/g, '-').toLowerCase().split('-')[0] === targetLang);
  return pickBest(sameLang);
}
