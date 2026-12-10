import { useCallback, useEffect, useRef, type SyntheticEvent } from 'react';
import { CLICK_SOUND_URL } from '../Constants';

const stone = { url: CLICK_SOUND_URL, volume: 1.8 };
const chat = { url: new URL('../audio/chat.mp3', import.meta.url).href, volume: 0.6 };
const victory = { url: new URL('../audio/victory.wav', import.meta.url).href, volume: 1.7 };

interface SoundPlayer {
  context: AudioContext;
  buffers: Map<string, Promise<AudioBuffer | null>>;
  ready?: Promise<void>;
}

function loadSound(context: AudioContext, buffers: Map<string, Promise<AudioBuffer | null>>, url: string) {
  const existing = buffers.get(url);
  if (existing) return existing;

  const buffer = fetch(url).then(response => {
    if (!response.ok) throw new Error(`Sound request returned ${response.status}`);
    return response.arrayBuffer();
  }).then(bytes => context.decodeAudioData(bytes)).catch(error => {
    buffers.delete(url);
    console.warn('Unable to load Hex sound effect:', error);
    return null;
  });
  buffers.set(url, buffer);
  return buffer;
}

export function useSoundEffects() {
  const player = useRef<SoundPlayer | null>(null);

  const unlockSounds = useCallback((event: SyntheticEvent) => {
    if (!event.isTrusted || typeof AudioContext === 'undefined') return;
    try {
      // Unlock during a trusted input event, before the move or its server response.
      const audio: SoundPlayer = player.current ??= { context: new AudioContext(), buffers: new Map() };
      if (audio.context.state !== 'running') audio.ready = audio.context.resume().catch(() => {});
      for (const effect of [stone, chat, victory]) void loadSound(audio.context, audio.buffers, effect.url);
    } catch (error) {
      console.warn('Unable to start Hex sound effects:', error);
    }
  }, []);

  useEffect(() => () => {
    const audio = player.current;
    player.current = null;
    if (audio) void audio.context.close().catch(() => {});
  }, []);

  const play = useCallback((effect: typeof stone, delay = 0) => {
    const audio = player.current;
    if (!audio) return;
    const { context, buffers } = audio;
    void Promise.all([loadSound(context, buffers, effect.url), audio.ready]).then(([buffer]) => {
      if (!buffer || player.current !== audio || context.state !== 'running') return;
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      gain.gain.value = effect.volume;
      source.connect(gain).connect(context.destination);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
      };
      source.start(context.currentTime + delay);
    });
  }, []);

  const playClickSound = useCallback(() => play(stone), [play]);
  const playVictorySound = useCallback(() => play(victory, 0.1), [play]);
  const playMessageChimeSound = useCallback(() => play(chat), [play]);

  return { unlockSounds, playClickSound, playVictorySound, playMessageChimeSound };
}
