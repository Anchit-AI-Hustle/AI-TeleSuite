'use client';

import { useCallback, useEffect, useState } from 'react';
import { GOOGLE_PRESET_VOICES } from './use-voice-samples';
import { ensureVoicesLoaded, isCloudTtsAvailable } from '@/lib/device-speech';
import {
  browserVoiceId,
  getVoiceLocale,
  PORTABLE_DEVICE_PROFILES,
  resolveBrowserVoice,
} from '@/lib/voice-profile';

const VOICE_STORAGE_KEY = 'ai-telesuite:agent-voice-id';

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
  const [browserReady, setBrowserReady] = useState(false);
  const [choice, setChoice] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      return window.localStorage.getItem(VOICE_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  const setVoice = useCallback((nextId: string) => {
    setChoice(nextId);
    if (typeof window !== 'undefined') {
      try {
        if (nextId) window.localStorage.setItem(VOICE_STORAGE_KEY, nextId);
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    const synth = window.speechSynthesis;
    const refresh = () => { if (active && synth) setVoices(synth.getVoices()); };
    void isCloudTtsAvailable().then(available => { if (active) setCloud(available); });
    if (synth) {
      synth.addEventListener('voiceschanged', refresh);
      void ensureVoicesLoaded(synth).then(found => {
        if (active) {
          setVoices(found);
          setBrowserReady(true);
        }
      });
    } else {
      setBrowserReady(true);
    }
    return () => {
      active = false;
      synth?.removeEventListener('voiceschanged', refresh);
    };
  }, []);

  const sortedVoices = [...voices]
    .filter(voice => Boolean(voice.lang))
    .sort((a, b) => {
      const rankDiff = voiceSortRank(a.lang) - voiceSortRank(b.lang);
      if (rankDiff !== 0) return rankDiff;
      if (a.localService !== b.localService) return a.localService ? -1 : 1;
      return a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name);
    });

  const deviceOptions = [...new Map(sortedVoices
    .map(voice => [browserVoiceId(voice), {
      id: browserVoiceId(voice),
      name: `${voice.name} (${voice.lang}) · ${voice.localService ? 'Downloaded on device' : 'Browser service'}`,
    }])).values()];

  const deviceLocales = new Set(sortedVoices.map(v => v.lang.replace(/_/g, '-').toLowerCase()));
  const portableOptions = PORTABLE_DEVICE_PROFILES
    .filter(profile => !deviceLocales.has(profile.locale.toLowerCase()))
    .map(profile => ({ id: profile.id, name: profile.name }));

  const options = [
    ...(cloud ? GOOGLE_PRESET_VOICES.map(voice => ({ ...voice, name: `${voice.name} · Cloud` })) : []),
    ...deviceOptions,
    ...portableOptions,
  ];

  const loading = cloud === null || !browserReady;

  // Cross-device resolution: if a saved voice ID came from another device, map it to
  // the matching downloaded/browser voice on this device or its portable locale profile.
  const resolvedChoice = (() => {
    if (!choice) return '';
    if (options.some(option => option.id === choice)) return choice;
    const matchedDeviceVoice = resolveBrowserVoice(sortedVoices, choice);
    if (matchedDeviceVoice) return browserVoiceId(matchedDeviceVoice);
    const fallbackLocaleId = `locale:${getVoiceLocale(choice)}`;
    if (options.some(option => option.id === fallbackLocaleId)) return fallbackLocaleId;
    return '';
  })();

  const selectedVoiceId = resolvedChoice || (loading ? '' : options[0]?.id || '');
  return { options, selectedVoiceId, setVoice, loading, canUseVoice: options.some(voice => voice.id === selectedVoiceId) };
}
