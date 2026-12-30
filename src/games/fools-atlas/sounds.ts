import { useSettings } from "@/store/settings";
import type { Kind } from "./pranks";

/** The noises of paper and pranks, made on the spot. Melodies for right and wrong come from lib/sound. */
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

/** A tone gliding from one pitch to another. */
function glide(from: number, to: number, seconds: number, loud: number, delay = 0, type: OscillatorType = "sine") {
  const ac = audio(); if (!ac) return;
  const start = ac.currentTime + delay, tone = ac.createOscillator(), gain = ac.createGain();
  tone.type = type;
  tone.frequency.setValueAtTime(from, start);
  tone.frequency.exponentialRampToValueAtTime(to, start + seconds);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(loud, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  tone.connect(gain).connect(ac.destination);
  tone.start(start);
  tone.stop(start + seconds + 0.02);
}

/** Filtered noise. */
function rustle(from: number, to: number, seconds: number, loud: number, delay = 0) {
  const ac = audio(); if (!ac || !hiss) return;
  const start = ac.currentTime + delay, noise = ac.createBufferSource(), filter = ac.createBiquadFilter(), gain = ac.createGain();
  noise.buffer = hiss;
  filter.type = "bandpass";
  filter.Q.value = 0.8;
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + seconds);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(loud, start + seconds * 0.35);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  noise.connect(filter).connect(gain).connect(ac.destination);
  noise.start(start, Math.random() * 0.4, seconds + 0.05);
}

/** A spring that swings itself out. */
const boing = (pitch: number, loud = 0.09) => { for (let i = 0; i < 5; i++) glide(pitch * (i % 2 ? 1.5 : 0.8) * (1 + i * 0.05), pitch * (i % 2 ? 0.9 : 1.35), 0.12, loud * (1 - i * 0.17), i * 0.1, "triangle"); };

export const atlasSound = {
  turn: () => { rustle(900, 3400, 0.3, 0.1); rustle(2600, 1100, 0.16, 0.07, 0.24); },
  open: () => { glide(110, 80, 0.12, 0.12, 0.04, "triangle"); rustle(700, 2600, 0.45, 0.09, 0.16); },
  /** Every kind of prank has its own way back, and its own noise. */
  spring: (kind: Kind) => {
    if (kind === "names" || kind === "capital" || kind === "flags" || kind === "title") { glide(420, 880, 0.2, 0.06, 0, "triangle"); glide(880, 520, 0.24, 0.06, 0.24, "triangle"); }
    else if (kind === "seas" || kind === "island") { rustle(500, 1500, 0.4, 0.11); rustle(1400, 480, 0.4, 0.1, 0.4); }
    else if (kind === "line") boing(180, 0.12);
    else if (kind === "compass") for (let i = 0; i < 7; i++) glide(1500, 1100, 0.035, 0.05, i * i * 0.018, "square");
    else if (kind === "twin") glide(700, 180, 0.6, 0.08, 0, "sine");
    else boing(kind === "size" ? 150 : 240);
  },
  /** A paper fish is slapped on. */
  stick: () => { rustle(2400, 900, 0.07, 0.24); glide(190, 90, 0.09, 0.14, 0, "triangle"); },
  close: () => { rustle(1800, 600, 0.3, 0.09); glide(120, 60, 0.18, 0.2, 0.28, "triangle"); },
};
