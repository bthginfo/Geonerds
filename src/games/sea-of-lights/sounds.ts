import { useSettings } from "@/store/settings";

/** Small bells for lamps that are lit and a breath for those that go out, made on the spot. */
let context: AudioContext | null = null;
let hiss: AudioBuffer | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined" || !useSettings.getState().sound) return null;
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") void context.resume();
    if (!hiss) {
      hiss = context.createBuffer(1, context.sampleRate / 2, context.sampleRate);
      const data = hiss.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    return context;
  } catch { return null; }
}

/** Five notes that always sound well together. */
const STEPS = [0, 2, 4, 7, 9];
const pitch = (note: number) => 392 * 2 ** ((STEPS[note % 5] + 12 * Math.floor(note / 5)) / 12);

function bell(note: number, delay: number, loud: number, seconds: number) {
  const ac = audio(); if (!ac) return;
  const start = ac.currentTime + delay;
  for (const [ratio, share, length] of [[1, 1, 1], [2.01, 0.34, 0.6], [3.98, 0.12, 0.3]]) {
    const tone = ac.createOscillator(), gain = ac.createGain();
    tone.frequency.value = pitch(note) * ratio;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(loud * share, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds * length);
    tone.connect(gain).connect(ac.destination);
    tone.start(start);
    tone.stop(start + seconds * length + 0.02);
  }
}

function puff(delay: number) {
  const ac = audio(); if (!ac || !hiss) return;
  const start = ac.currentTime + delay, air = ac.createBufferSource(), filter = ac.createBiquadFilter(), gain = ac.createGain();
  air.buffer = hiss;
  filter.type = "bandpass"; filter.Q.value = 0.7;
  filter.frequency.setValueAtTime(1100, start); filter.frequency.exponentialRampToValueAtTime(320, start + 0.14);
  gain.gain.setValueAtTime(0.0001, start); gain.gain.exponentialRampToValueAtTime(0.055, start + 0.015); gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);
  air.connect(filter).connect(gain).connect(ac.destination);
  air.start(start, Math.random() * 0.25, 0.2);
}

export const lampSound = {
  /** Browsers only allow sound after a touch: called on the first one. */
  wake: () => { audio(); },
  /** One after the other, `step` seconds apart. The more lamps already burn, the higher the bells. */
  turn(states: readonly boolean[], burning: number, step: number) {
    let note = burning;
    states.forEach((lit, index) => { if (lit) bell(Math.min(14, note++), index * step, 0.05, 0.42); else puff(index * step); });
  },
  feast(delay: number) { [5, 7, 9, 10, 12, 14].forEach((note, index) => bell(note, delay + index * 0.09, 0.055, 1.1 + index * 0.12)); bell(0, delay, 0.05, 1.8); },
};
