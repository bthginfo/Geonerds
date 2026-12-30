import { useSettings } from "@/store/settings";

/** The noises of the parade, made on the spot. Melodies for right and wrong come from lib/sound. */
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
  gain.gain.exponentialRampToValueAtTime(loud, start + 0.012);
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
  filter.Q.value = 0.9;
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + seconds);
  gain.gain.setValueAtTime(loud, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  noise.connect(filter).connect(gain).connect(ac.destination);
  noise.start(start, Math.random() * 0.4, seconds + 0.05);
}

/** One peep; every chick has its own pitch. */
const peep = (voice: number, delay = 0, loud = 0.07) => { const tone = 2100 * 2 ** (((voice * 5) % 12) / 12 / 1.6); glide(tone, tone * 1.32, 0.07, loud, delay, "triangle"); glide(tone * 1.3, tone * 0.98, 0.08, loud * 0.8, delay + 0.075, "triangle"); };

export const paradeSound = {
  hatch: (voice: number) => { rustle(3800, 1500, 0.09, 0.16); rustle(4600, 2100, 0.06, 0.12, 0.09); peep(voice, 0.2); peep(voice, 0.4, 0.05); },
  bonk: () => { glide(260, 120, 0.16, 0.16, 0, "triangle"); },
  splash: () => { rustle(1500, 380, 0.34, 0.14); glide(420, 160, 0.14, 0.05, 0.03); },
  crunch: () => { rustle(2600, 1600, 0.06, 0.18); rustle(2200, 1300, 0.07, 0.16, 0.1); glide(330, 990, 0.24, 0.05, 0.12); },
  fox: () => { glide(620, 980, 0.09, 0.08, 0, "sawtooth"); glide(880, 420, 0.16, 0.07, 0.11, "sawtooth"); },
  snatch: () => { peep(9, 0, 0.09); peep(11, 0.15, 0.09); glide(900, 300, 0.25, 0.05, 0.1, "triangle"); },
  choir: (count: number) => { for (let i = 0; i < Math.min(12, count + 1); i++) peep(i, i * 0.11, 0.06); },
};
