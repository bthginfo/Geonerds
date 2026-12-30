import { useSettings } from "@/store/settings";

/** Paper, wings and two tones that find each other, made on the spot. Melodies for right and wrong come from lib/sound. */
let context: AudioContext | null = null;
let hiss: AudioBuffer | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined" || !useSettings.getState().sound) return null;
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") void context.resume();
    if (!hiss) {
      hiss = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const data = hiss.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    return context;
  } catch { return null; }
}

/** A tone gliding from one pitch to another, swelling and fading softly. */
function glide(from: number, to: number, seconds: number, loud: number, delay = 0, attack = 0.012, type: OscillatorType = "sine") {
  const ac = audio(); if (!ac) return;
  const start = ac.currentTime + delay, tone = ac.createOscillator(), gain = ac.createGain();
  tone.type = type;
  tone.frequency.setValueAtTime(from, start);
  tone.frequency.exponentialRampToValueAtTime(to, start + seconds);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(loud, start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  tone.connect(gain).connect(ac.destination);
  tone.start(start);
  tone.stop(start + seconds + 0.02);
}

/** Filtered noise: a sheet of paper, or one beat of a paper wing. */
function rustle(from: number, to: number, seconds: number, loud: number, delay = 0) {
  const ac = audio(); if (!ac || !hiss) return;
  const start = ac.currentTime + delay, noise = ac.createBufferSource(), filter = ac.createBiquadFilter(), gain = ac.createGain();
  noise.buffer = hiss;
  filter.type = "bandpass";
  filter.Q.value = 0.8;
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + seconds);
  gain.gain.setValueAtTime(loud, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  noise.connect(filter).connect(gain).connect(ac.destination);
  noise.start(start, Math.random() * 0.4, seconds + 0.05);
}

export const heartSound = {
  /** Card on paper. */
  land: () => { rustle(1900, 700, 0.07, 0.13, 0.16); glide(210, 105, 0.13, 0.13, 0.17, 0.008, "triangle"); },
  /** Wings from both sides, and two tones a sixth apart that end on the same note. */
  fly: (seconds: number) => {
    for (let i = 0; i < Math.floor(seconds / 0.28); i++) rustle(900 + (i % 2) * 260, 420, 0.12, 0.05 + 0.03 * (i / 6), i * 0.28);
    glide(247, 440, seconds, 0.035, 0, seconds * 0.7);
    glide(784, 440, seconds, 0.028, 0, seconds * 0.7);
  },
  meet: () => { [440, 659, 880].forEach((note, i) => glide(note, note, 0.7, 0.05, i * 0.09, 0.01, "triangle")); },
  /** The heart is where it belongs. */
  beat: () => { glide(120, 62, 0.16, 0.2, 0.08); glide(108, 58, 0.18, 0.15, 0.27); },
};
