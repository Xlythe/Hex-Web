import { useState, useEffect, useCallback, useRef } from 'react';
import { safeStorageJson, safeStorageSet } from '../storage';

const MUSIC_STORAGE_KEY = 'hexGameMusicEnabledV1';
const MUSIC_URL = new URL('../audio/board.mp3', import.meta.url).href;
const MUSIC_VOLUME = 0.3;

export const useBackgroundMusic = () => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fadeFrame = useRef(0);
  const shouldPlay = useRef(false);
  const pendingPlay = useRef(false);
  const [isMusicEnabled, setMusicEnabled] = useState(() => safeStorageJson(MUSIC_STORAGE_KEY, true));

  useEffect(() => {
    const audio = new Audio(MUSIC_URL);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = 0;
    audioRef.current = audio;
    return () => {
      cancelAnimationFrame(fadeFrame.current);
      shouldPlay.current = false;
      pendingPlay.current = false;
      audio.pause();
      audioRef.current = null;
    };
  }, []);

  const fadeTo = useCallback((audio: HTMLAudioElement, volume: number, duration: number) => {
    cancelAnimationFrame(fadeFrame.current);
    const from = audio.volume;
    const started = performance.now();
    const step = (now: number) => {
      const progress = Math.max(0, Math.min((now - started) / duration, 1));
      audio.volume = from + (volume - from) * progress;
      if (progress < 1) fadeFrame.current = requestAnimationFrame(step);
      else if (volume === 0) audio.pause();
    };
    fadeFrame.current = requestAnimationFrame(step);
  }, []);

  const startBackgroundMusic = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || (shouldPlay.current && !audio.paused)) return;
    shouldPlay.current = true;
    if (pendingPlay.current) return;
    pendingPlay.current = true;
    cancelAnimationFrame(fadeFrame.current);
    void audio.play().then(() => {
      if (audioRef.current !== audio) return;
      pendingPlay.current = false;
      if (shouldPlay.current) fadeTo(audio, MUSIC_VOLUME, 400);
      else audio.pause();
    }).catch(() => {
      if (audioRef.current === audio) pendingPlay.current = false;
    });
  }, [fadeTo]);

  const stopBackgroundMusic = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !shouldPlay.current) return;
    shouldPlay.current = false;
    fadeTo(audio, 0, 320);
  }, [fadeTo]);

  const toggleMusicPreference = useCallback(() => {
    setMusicEnabled(value => !value);
  }, []);

  useEffect(() => {
    safeStorageSet(MUSIC_STORAGE_KEY, JSON.stringify(isMusicEnabled));
  }, [isMusicEnabled]);

  return { isMusicEnabled, toggleMusicPreference, startBackgroundMusic, stopBackgroundMusic };
};
