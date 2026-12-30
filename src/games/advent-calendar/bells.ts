import { useSettings } from "@/store/settings";

/** Shutters, bells and the crunch of the snow, made on the spot. */
let context: AudioContext | null = null;
function audio(): AudioContext | null {
  if (typeof window === "undefined" || !useSettings.getState().sound) return null;
  try { context ??= new AudioContext(); if (context.state === "suspended") void context.resume(); return context; } catch { return null; }
}
/** A small glockenspiel: the note and two soft overtones. */
function bell(pitch: number, delay = 0, loud = 0.07, seconds = 1.5) {
  const ac = audio(); if (!ac) return;
  for (const [times, part, long] of [[1, 1, 1], [3.01, 0.32, 0.45], [5.4, 0.13, 0.22]]) {
    const start = ac.currentTime + delay, tone = ac.createOscillator(), gain = ac.createGain();
    tone.frequency.value = pitch * times;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(loud * part, start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds * long);
    tone.connect(gain).connect(ac.destination);
    tone.start(start); tone.stop(start + seconds * long + 0.05);
  }
}
function creak(delay = 0) {
  const ac = audio(); if (!ac) return;
  const start = ac.currentTime + delay, tone = ac.createOscillator(), gain = ac.createGain(), filter = ac.createBiquadFilter();
  tone.type = "sawtooth"; filter.type = "bandpass"; filter.frequency.value = 900; filter.Q.value = 5;
  tone.frequency.setValueAtTime(95, start); tone.frequency.linearRampToValueAtTime(150, start + 0.16); tone.frequency.linearRampToValueAtTime(118, start + 0.42);
  gain.gain.setValueAtTime(0.0001, start); gain.gain.exponentialRampToValueAtTime(0.05, start + 0.06); gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.46);
  tone.connect(filter).connect(gain).connect(ac.destination); tone.start(start); tone.stop(start + 0.5);
}
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16], BASE = 587.33;
const note = (step: number) => BASE * 2 ** (SCALE[step % SCALE.length] / 12);

export const bells = {
  /** Every door has its own little chime. */
  open: (door: number) => { creak(); bell(note(door), 0.22); bell(note(door * 3 + 2), 0.36); bell(note(door * 5 + 4), 0.5); },
  locked: () => { creak(); },
  lit: () => { bell(note(4), 0); bell(note(7), 0.1, 0.05); },
  feast: () => { [0, 2, 4, 5, 7, 5, 7].forEach((step, i) => bell(note(step), i * 0.17, 0.07, 2.2)); },
};
