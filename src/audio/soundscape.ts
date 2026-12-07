import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'crema:sound-enabled';

type Listener = () => void;

let enabled = false;
let ctx: AudioContext | null = null;
let roomGain: GainNode | null = null;
let roomSource: AudioBufferSourceNode | null = null;
const listeners = new Set<Listener>();

try {
  if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(STORAGE_KEY) === '1') {
    enabled = true;
  }
} catch {
  // storage unavailable
}

function emit(): void {
  for (const listener of listeners) listener();
}

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) {
    try {
      ctx = new Ctor();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => undefined);
  }
  return ctx;
}

function startWarmRoomAir(audio: AudioContext): void {
  if (roomSource) return;
  try {
    const length = audio.sampleRate * 2;
    const buffer = audio.createBuffer(1, length, audio.sampleRate);
    const data = buffer.getChannelData(0);
    // Soft pink-ish filtered room air (ultra-quiet warm gelateria ambiance)
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2) * 0.18;
    }

    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;

    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.0001, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.012, audio.currentTime + 0.8);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(audio.destination);
    source.start();

    roomSource = source;
    roomGain = gain;
  } catch {
    // ignore audio graph errors in restricted environments
  }
}

function stopWarmRoomAir(): void {
  if (!ctx || !roomGain || !roomSource) return;
  try {
    const now = ctx.currentTime;
    roomGain.gain.cancelScheduledValues(now);
    roomGain.gain.setValueAtTime(Math.max(0.0001, roomGain.gain.value), now);
    roomGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
    const src = roomSource;
    roomSource = null;
    roomGain = null;
    window.setTimeout(() => {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // already stopped
      }
    }, 280);
  } catch {
    roomSource = null;
    roomGain = null;
  }
}

function playTone(
  audio: AudioContext,
  freq: number,
  duration: number,
  peakGain: number,
  type: OscillatorType = 'sine',
  delay = 0,
): void {
  const start = audio.currentTime + delay;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(peakGain, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gain);
  gain.connect(audio.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export function isSoundEnabled(): boolean {
  return enabled;
}

export function toggleSound(): boolean {
  enabled = !enabled;
  try {
    if (typeof sessionStorage !== 'undefined') {
      if (enabled) sessionStorage.setItem(STORAGE_KEY, '1');
      else sessionStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }

  if (enabled) {
    const audio = getContext();
    if (audio) {
      startWarmRoomAir(audio);
      // Warm two-note welcome interval (F4 -> A4)
      playTone(audio, 349.23, 0.22, 0.045, 'triangle', 0);
      playTone(audio, 440.0, 0.32, 0.05, 'sine', 0.07);
    }
  } else {
    stopWarmRoomAir();
  }

  emit();
  return enabled;
}

export function subscribeSound(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSoundEnabled(): boolean {
  return useSyncExternalStore(subscribeSound, isSoundEnabled, () => false);
}

/** Delicate porcelain/steel tick when hovering a tub in the vitrine. */
export function playHoverTubSound(): void {
  if (!enabled) return;
  const audio = getContext();
  if (!audio) return;
  playTone(audio, 1180, 0.045, 0.014, 'sine', 0);
}

/** Ascending harmonic chime when picking or unpicking a flavor. */
export function playPickFlavorSound(slotIndex: number, removing = false): void {
  if (!enabled) return;
  const audio = getContext();
  if (!audio) return;
  if (removing) {
    playTone(audio, 392.0, 0.14, 0.03, 'triangle', 0);
    return;
  }
  const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
  const freq = notes[Math.max(0, Math.min(notes.length - 1, slotIndex))] ?? 523.25;
  playTone(audio, freq, 0.22, 0.045, 'triangle', 0);
  playTone(audio, freq * 2, 0.12, 0.012, 'sine', 0.015);
}

/** Filtered velvety spatula whisper when dipping into fresh gelato. */
export function playScoopDipSound(): void {
  if (!enabled) return;
  const audio = getContext();
  if (!audio) return;
  try {
    const duration = 0.22;
    const len = Math.floor(audio.sampleRate * duration);
    const buf = audio.createBuffer(1, len, audio.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      const env = Math.sin((i / len) * Math.PI);
      ch[i] = (Math.random() * 2 - 1) * env * 0.25;
    }
    const src = audio.createBufferSource();
    src.buffer = buf;

    const bandpass = audio.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(520, audio.currentTime);
    bandpass.frequency.linearRampToValueAtTime(880, audio.currentTime + duration);
    bandpass.Q.value = 1.8;

    const gain = audio.createGain();
    gain.gain.value = 0.055;

    src.connect(bandpass);
    bandpass.connect(gain);
    gain.connect(audio.destination);
    src.start();
  } catch {
    // ignore
  }
}

/** Soft cushioned thud + warm overtone when setting a scoop onto the cone or cup. */
export function playScoopPlaceSound(scoopIndex: number): void {
  if (!enabled) return;
  const audio = getContext();
  if (!audio) return;
  const base = 196 + scoopIndex * 32;
  playTone(audio, base, 0.16, 0.05, 'sine', 0);
  playTone(audio, base * 2.5, 0.18, 0.024, 'triangle', 0.025);
}

/** Crisp ticket stamp + warm major chord when the order ticket is issued. */
export function playTicketReadySound(): void {
  if (!enabled) return;
  const audio = getContext();
  if (!audio) return;
  playTone(audio, 523.25, 0.36, 0.038, 'triangle', 0);
  playTone(audio, 659.25, 0.4, 0.036, 'sine', 0.06);
  playTone(audio, 783.99, 0.5, 0.04, 'sine', 0.12);
}
