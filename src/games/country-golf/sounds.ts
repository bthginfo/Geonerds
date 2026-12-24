import { useSettings } from "@/store/settings";

/** The noises of the course, made on the spot. Melodies for right and wrong come from lib/sound. */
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
function knock(from: number, to: number, seconds: number, loud: number, delay = 0, type: OscillatorType = "sine") {
  const ac = audio(); if (!ac) return;
  const start = ac.currentTime + delay, tone = ac.createOscillator(), gain = ac.createGain();
  tone.type = type;
  tone.frequency.setValueAtTime(from, start);
  tone.frequency.exponentialRampToValueAtTime(to, start + seconds);
  gain.gain.setValueAtTime(loud, start);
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
  gain.gain.setValueAtTime(loud, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  noise.connect(filter).connect(gain).connect(ac.destination);
  noise.start(start, Math.random() * 0.4, seconds + 0.05);
}

export const golfSound = {
  putt: (power: number) => { knock(520 + 260 * power, 210, 0.07, 0.1 + 0.12 * power, 0, "triangle"); rustle(2600, 900, 0.06, 0.06 + 0.1 * power); },
  fence: () => { knock(340, 170, 0.08, 0.13, 0, "triangle"); knock(560, 300, 0.05, 0.05, 0.01, "square"); },
  splash: () => { rustle(1500, 320, 0.45, 0.24); knock(420, 120, 0.18, 0.08, 0.04); rustle(900, 260, 0.35, 0.1, 0.16); },
  cup: () => { knock(720, 260, 0.09, 0.14); knock(430, 190, 0.08, 0.1, 0.1); knock(360, 170, 0.07, 0.07, 0.18); knock(300, 150, 0.06, 0.05, 0.25); },
};
