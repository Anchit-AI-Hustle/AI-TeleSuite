export interface BrowserVoiceIdentity {
  voiceURI: string;
  name: string;
  lang: string;
  localService: boolean;
}

export function getVoiceLocale(profile: string): string {
  return (profile.replace(/^browser:/, '').match(/^[a-z]{2}(?:[-_][a-z]{2})?/i)?.[0] || 'en-IN').replace('_', '-');
}

export function getVoiceLanguage(profile: string): 'en' | 'hi' {
  return getVoiceLocale(profile).toLowerCase().startsWith('hi') ? 'hi' : 'en';
}

export function getVoicePreviewText(profile: string): string {
  return getVoiceLanguage(profile) === 'hi'
    ? 'नमस्ते, यह आपके चुने हुए स्वर का उदाहरण है।'
    : 'Hello, this is a preview of the voice you selected.';
}

export function browserVoiceId(voice: BrowserVoiceIdentity): string {
  return `browser:${voice.lang}:${voice.voiceURI}`;
}

export function findBrowserVoice<T extends BrowserVoiceIdentity>(voices: readonly T[], id: string): T | undefined {
  return voices.find(voice => browserVoiceId(voice) === id);
}
