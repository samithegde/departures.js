import { useCallback, useEffect, useRef, useState } from "react";

export function useAirportAudio() {
  const audio = useRef<HTMLAudioElement>(null);
  const mixer = useRef<{ context: AudioContext; gain: GainNode } | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [volume, setVolume] = useState(0.65);
  const [error, setError] = useState("");

  const toggle = useCallback(async () => {
    const player = audio.current;
    if (!player) return;
    if (!player.paused) {
      player.pause();
      setEnabled(false);
      return;
    }
    try {
      if (!mixer.current) {
        const context = new AudioContext();
        const gain = context.createGain();
        const limiter = context.createDynamicsCompressor();
        limiter.threshold.value = -6;
        limiter.knee.value = 6;
        limiter.ratio.value = 12;
        context.createMediaElementSource(player).connect(gain);
        gain.connect(limiter).connect(context.destination);
        gain.gain.value = volume;
        mixer.current = { context, gain };
      }
      await mixer.current.context.resume();
      await player.play();
      setEnabled(true);
      setError("");
    } catch {
      player.pause();
      setEnabled(false);
      setError("Airport sound couldn’t start. Tap the sound button to try again.");
    }
  }, [volume]);

  const changeVolume = useCallback((value: number) => {
    const next = Math.max(0, Math.min(1, value));
    setVolume(next);
    const current = mixer.current;
    if (current) current.gain.gain.setTargetAtTime(next, current.context.currentTime, 0.08);
  }, []);

  useEffect(() => {
    const pauseWhenHidden = () => {
      if (!document.hidden) return;
      audio.current?.pause();
      setEnabled(false);
      void mixer.current?.context.suspend();
    };
    document.addEventListener("visibilitychange", pauseWhenHidden);
    return () => {
      document.removeEventListener("visibilitychange", pauseWhenHidden);
      audio.current?.pause();
      void mixer.current?.context.close();
      mixer.current = null;
    };
  }, []);

  return { audio, enabled, volume, error, toggle, changeVolume };
}
