'use client';

import { useEffect, useState } from 'react';
import { GOOGLE_PRESET_VOICES } from './use-voice-samples';
import { ensureVoicesLoaded, isCloudTtsAvailable } from '@/lib/device-speech';
import { browserVoiceId } from '@/lib/voice-profile';

export function useAgentVoiceOptions() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [cloud, setCloud] = useState<boolean | null>(null);
  const [browserReady, setBrowserReady] = useState(false);
  const [choice, setVoice] = useState('');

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

  const options = [...new Map(voices
    .filter(voice => /^(en|hi)(?:[-_]|$)/i.test(voice.lang))
    .map(voice => [browserVoiceId(voice), {
      id: browserVoiceId(voice),
      name: `${voice.name} (${voice.lang}) · ${voice.localService ? 'On device' : 'Browser service'}`,
    }])).values()];
  if (cloud) options.unshift(...GOOGLE_PRESET_VOICES.map(voice => ({ ...voice, name: `${voice.name} · Cloud` })));

  const loading = cloud === null || !browserReady;
  const selectedVoiceId = choice || (loading ? '' : options[0]?.id || '');
  return { options, selectedVoiceId, setVoice, loading, canUseVoice: options.some(voice => voice.id === selectedVoiceId) };
}
