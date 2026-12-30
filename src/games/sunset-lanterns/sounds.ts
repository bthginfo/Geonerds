import { useSettings } from "@/store/settings";

/** Glass and small bells, made on the spot. Melodies for right and wrong come from lib/sound. */
let context: AudioContext | null = null;
function audio(): AudioContext | null {
  if (typeof window === "undefined" || !useSettings.getState().sound) return null;
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") void context.resume();
    return context;
  } catch { return null; }
}

/** A struck glass: a tone and its two quieter overtones, which die away faster. */
function bell(pitch: number, loud: number, seconds: number, delay = 0) {
  const ac = audio();
  if (!ac) return;
  const start = ac.currentTime + delay;
  for (const [ratio, share, hold] of [[1, 1, 1], [2.76, 0.28, 0.45], [5.4, 0.1, 0.2]]) {
    const tone = ac.createOscillator(), gain = ac.createGain();
    tone.frequency.value = pitch * ratio;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(loud * share, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds * hold);
    tone.connect(gain).connect(ac.destination);
    tone.start(start);
    tone.stop(start + seconds * hold + 0.03);
  }
}

/** Five notes that sound well in any order. */
const NOTES = [0, 2, 4, 7, 9].map((step) => 440 * 2 ** (step / 12));
const note = (index: number) => NOTES[index % NOTES.length] * 2 ** Math.floor(index / NOTES.length);

export const lanternSound = {
  /** The line passes a city on its way. */
  spark: (index: number) => bell(note(index % NOTES.length) * 2, 0.012, 0.5),
  /** The lantern of the question lights up, a step higher for every one before it. */
  light: (index: number) => { bell(note(index % 10) / 2, 0.05, 1.6); bell(note(index % 10), 0.035, 1.3, 0.07); },
  /** Every lantern burns. */
  finale: () => [0, 2, 4, 5, 7, 9].forEach((step, i) => bell(note(step), 0.032, 2.2, i * 0.16)),
};
