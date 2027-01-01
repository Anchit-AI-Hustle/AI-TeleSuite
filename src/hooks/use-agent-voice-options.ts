'use client';

import { useCallback, useEffect, useState } from 'react';
import { GOOGLE_PRESET_VOICES } from './use-voice-samples';
import { ensureVoicesLoaded, getTtsAvailability } from '@/lib/device-speech';
import { GNANI_CLONE_VOICE_ID, GNANI_TIMBRE_V3_VOICES } from '@/lib/gnani-voice';
import {
  browserVoiceId,
  getVoiceLocale,
  inferVoiceGender,
  PORTABLE_DEVICE_PROFILES,
  resolveBrowserVoice,
  type VoiceGender,
} from '@/lib/voice-profile';

const VOICE_STORAGE_KEY = 'ai-telesuite:agent-voice-id';
const VOICE_GENDER_STORAGE_KEY = 'ai-telesuite:agent-voice-gender';
const DEFAULT_AGENT_GENDER: VoiceGender = 'female';

const MAYA2_LANGUAGES: Array<[string, string]> = [
  ['hi', 'Hindi'], ['en', 'Indian English'], ['bn', 'Bengali'], ['ta', 'Tamil'],
  ['te', 'Telugu'], ['kn', 'Kannada'], ['ml', 'Malayalam'], ['mr', 'Marathi'],
  ['gu', 'Gujarati'], ['pa', 'Punjabi'], ['or', 'Odia'], ['as', 'Assamese · cross-lingual'],
];
const MAYA2_VOICES: Array<[string, string]> = [
  ['Ahana', 'Ahana · bright female'],
  ['Vaidehi', 'Vaidehi · calm female'],
  ['Anirban', 'Anirban · steady male'],
  ['Siddhant', 'Siddhant · professional male'],
];
const RELEVANT_LANGS = new Set(['en', 'hi', 'ta', 'te', 'bn', 'mr', 'kn', 'gu', 'ml', 'pa', 'or', 'ur', 'as']);
const NOVELTY_VOICE_RE = /\b(albert|bad news|bahh|bells|boing|bubbles|cellos|eddy|flo|fred|good news|grandma|grandpa|jester|junior|kathy|organ|ralph|reed|rocko|sandy|shelley|superstar|trinoids|whisper|wobble|zarvox)\b/i;

function isRelevantDeviceVoice(voice: SpeechSynthesisVoice): boolean {
  if (!voice.lang) return false;
  const baseLang = voice.lang.replace(/_/g, '-').toLowerCase().split('-')[0];
  if (!RELEVANT_LANGS.has(baseLang)) return false;
  if (NOVELTY_VOICE_RE.test(voice.name)) return false;
  return true;
}

function voiceSortRank(lang: string): number {
  const lower = lang.toLowerCase();
  if (lower.startsWith('en-in')) return 0;
  if (lower.startsWith('en')) return 1;
  if (lower.startsWith('hi')) return 2;
  if (/^(ta|te|bn|mr|kn|gu|ml|pa|or|as|ur)(?:[-_]|$)/.test(lower)) return 3;
  return 4;
}

export function useAgentVoiceOptions() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [cloud, setCloud] = useState<boolean | null>(null);
  const [gnaniTimbre, setGnaniTimbre] = useState<boolean | null>(null);
  const [gnaniVoiceClone, setGnaniVoiceClone] = useState<boolean | null>(null);
  const [maya2Native, setMaya2Native] = useState<boolean | null>(null);
  const [browserReady, setBrowserReady] = useState(false);
  const [deviceSpeechSupported, setDeviceSpeechSupported] = useState(false);
  const [choice, setChoice] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      return window.localStorage.getItem(VOICE_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [lockedGender, setLockedGender] = useState<VoiceGender>(() => {
    if (typeof window === 'undefined') return DEFAULT_AGENT_GENDER;
    try {
      const stored = window.localStorage.getItem(VOICE_GENDER_STORAGE_KEY);
      if (stored === 'male' || stored === 'female') return stored;
      const savedVoice = window.localStorage.getItem(VOICE_STORAGE_KEY) || '';
      return inferVoiceGender(savedVoice) || DEFAULT_AGENT_GENDER;
    } catch {
      return DEFAULT_AGENT_GENDER;
    }
  });

  const setVoice = useCallback((nextId: string) => {
    setChoice(nextId);
    const nextGender = inferVoiceGender(nextId);
    if (nextGender) setLockedGender(nextGender);
    if (typeof window !== 'undefined') {
      try {
        if (nextId) window.localStorage.setItem(VOICE_STORAGE_KEY, nextId);
        if (nextGender) window.localStorage.setItem(VOICE_GENDER_STORAGE_KEY, nextGender);
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    const synth = window.speechSynthesis;
    const refresh = () => { if (active && synth) setVoices(synth.getVoices()); };
    void getTtsAvailability().then((availability) => {
      if (active) {
        setCloud(availability.googleCloud);
        setGnaniTimbre(availability.gnaniTimbre);
        setGnaniVoiceClone(availability.gnaniVoiceClone);
        setMaya2Native(availability.maya2Native);
      }
    });
    if (synth) {
      setDeviceSpeechSupported(true);
      synth.addEventListener('voiceschanged', refresh);
      void ensureVoicesLoaded(synth).then(found => {
        if (active) {
          setVoices(found);
          setBrowserReady(true);
        }
      });
    } else {
      setDeviceSpeechSupported(false);
      setBrowserReady(true);
    }
    return () => {
      active = false;
      synth?.removeEventListener('voiceschanged', refresh);
    };
  }, []);

  const sortedVoices = [...voices]
    .filter(isRelevantDeviceVoice)
    .sort((a, b) => {
      const rankDiff = voiceSortRank(a.lang) - voiceSortRank(b.lang);
      if (rankDiff !== 0) return rankDiff;
      if (a.localService !== b.localService) return a.localService ? -1 : 1;
      return a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name);
    });

  // Cap per non-Indian locale (e.g., en-US, en-GB) to 2 top voices so the list stays concise
  const localeCounts = new Map<string, number>();
  const conciseDeviceVoices = sortedVoices.filter(voice => {
    const normLocale = voice.lang.replace(/_/g, '-').toLowerCase();
    const isIndian = normLocale.endsWith('-in');
    const count = localeCounts.get(normLocale) ?? 0;
    const cap = isIndian ? 4 : 2;
    if (count >= cap) return false;
    localeCounts.set(normLocale, count + 1);
    return true;
  });

  const deviceOptions = [...new Map(conciseDeviceVoices
    .map(voice => [browserVoiceId(voice), {
      id: browserVoiceId(voice),
      name: `${voice.name} (${voice.lang}) · ${voice.localService ? 'Downloaded on device' : 'Browser service'}`,
    }])).values()];

  const hasDeviceLocaleGender = (locale: string, gender?: 'female' | 'male') => {
    const target = locale.toLowerCase();
    return conciseDeviceVoices.some(v => {
      if (v.lang.replace(/_/g, '-').toLowerCase() !== target) return false;
      return gender ? inferVoiceGender(v.name) === gender : true;
    });
  };

  const portableOptions = PORTABLE_DEVICE_PROFILES
    .filter(profile => !hasDeviceLocaleGender(profile.locale, profile.gender))
    .map(profile => ({ id: profile.id, name: profile.name }));

  const indianEnglishPortable = portableOptions.filter(p => p.id.startsWith('locale:en-IN'));
  const otherPortable = portableOptions.filter(p => !p.id.startsWith('locale:en-IN'));

  const maya2Options = maya2Native
    ? MAYA2_LANGUAGES.flatMap(([language, label]) => MAYA2_VOICES.map(([voice, voiceLabel]) => ({
        id: `maya2:${language}:${voice}`,
        name: `Maya 2 Native · ${label} · ${voiceLabel}`,
      })))
    : [];

  // Natural human-sounding Gnani Timbre v3.0 voices (matching locked gender first) + Anchit Voice Clone option.
  const gnaniTimbreOptions = gnaniTimbre
    ? [...GNANI_TIMBRE_V3_VOICES]
        .sort((a, b) => (a.gender === lockedGender ? -1 : 1) - (b.gender === lockedGender ? -1 : 1))
        .map(v => ({ id: v.id, name: v.label }))
    : [];
  const gnaniCloneOptions = gnaniVoiceClone
    ? [{ id: GNANI_CLONE_VOICE_ID, name: 'Anchit Voice Clone · Gnani Native (Vachana VC v1)' }]
    : [];

  const options = [
    ...gnaniTimbreOptions,
    ...gnaniCloneOptions,
    ...(cloud ? GOOGLE_PRESET_VOICES.map(voice => ({ ...voice, name: `${voice.name} · Google Cloud` })) : []),
    ...maya2Options,
    ...(deviceSpeechSupported ? indianEnglishPortable : []),
    ...deviceOptions,
    ...(deviceSpeechSupported ? otherPortable : []),
  ];

  const loading = cloud === null || gnaniTimbre === null || gnaniVoiceClone === null || maya2Native === null || !browserReady;

  // Strict gender-consistent resolution: keep the exact voice and locked gender
  // across turns/devices until the user explicitly changes voice profile or gender.
  const resolvedChoice = (() => {
    if (!choice) return '';
    if (options.some(option => option.id === choice)) return choice;
    const desiredGender = inferVoiceGender(choice) || lockedGender;
    const sameGenderOption = options.find(option => inferVoiceGender(option.id) === desiredGender);
    if (sameGenderOption) return sameGenderOption.id;
    const matchedDeviceVoice = resolveBrowserVoice(sortedVoices, choice);
    if (matchedDeviceVoice && options.some(o => o.id === browserVoiceId(matchedDeviceVoice))) {
      return browserVoiceId(matchedDeviceVoice);
    }
    const locale = getVoiceLocale(choice);
    const genderedLocaleId = `locale:${locale}:${desiredGender}`;
    if (options.some(option => option.id === genderedLocaleId)) return genderedLocaleId;
    const fallbackLocaleId = `locale:${locale}`;
    if (options.some(option => option.id === fallbackLocaleId)) return fallbackLocaleId;
    return '';
  })();

  const defaultForGender = options.find(option => inferVoiceGender(option.id) === lockedGender)?.id || options[0]?.id || '';
  const selectedVoiceId = resolvedChoice || (loading ? '' : defaultForGender);
  return { options, selectedVoiceId, lockedGender, setVoice, loading, canUseVoice: options.some(voice => voice.id === selectedVoiceId) };
}
