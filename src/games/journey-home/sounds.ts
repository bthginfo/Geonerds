import { useSettings } from "@/store/settings";

/** The noises of the journey, made on the spot. Melodies for right and wrong come from lib/sound. */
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

/** A struck string: quick on, slowly fading. */
function pluck(pitch: number, seconds: number, loud: number, delay = 0, type: OscillatorType = "triangle") {
  const ac = audio(); if (!ac) return;
  const start = ac.currentTime + delay, tone = ac.createOscillator(), gain = ac.createGain();
  tone.type = type;
  tone.frequency.setValueAtTime(pitch, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(loud, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  tone.connect(gain).connect(ac.destination);
  tone.start(start);
  tone.stop(start + seconds + 0.02);
}

/** Filtered noise, swelling and dying away. */
function breath(from: number, to: number, seconds: number, loud: number, delay = 0, swell = 0.3) {
  const ac = audio(); if (!ac || !hiss) return;
  const start = ac.currentTime + delay, noise = ac.createBufferSource(), filter = ac.createBiquadFilter(), gain = ac.createGain();
  noise.buffer = hiss;
  filter.type = "bandpass";
  filter.Q.value = 0.8;
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + seconds);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(loud, start + seconds * swell);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  noise.connect(filter).connect(gain).connect(ac.destination);
  noise.start(start, Math.random() * 0.4, seconds + 0.05);
}

/** Five tones, like a guzheng: with everyone who comes home the tune climbs one further. */
const SCALE = [392, 440, 523.25, 587.33, 659.25, 783.99, 880];

export const journeySound = {
  depart: () => { breath(500, 1500, 0.45, 0.05); pluck(98, 0.12, 0.05, 0, "sine"); },
  /** Somebody is home; the how manieth of this journey. */
  home: (nth: number) => { const pitch = SCALE[Math.min(SCALE.length - 1, nth)]; pluck(pitch, 0.9, 0.07, 0.12); pluck(pitch * 2, 0.6, 0.025, 0.13, "sine"); pluck(pitch * 1.5, 0.8, 0.035, 0.24); },
  /** Everybody made it: a run over the strings, a drum and a string of firecrackers. */
  feast: () => {
    SCALE.forEach((pitch, i) => pluck(pitch, 0.7, 0.05, i * 0.07));
    pluck(82, 0.3, 0.16, 0.5, "sine"); pluck(82, 0.3, 0.13, 0.68, "sine"); pluck(74, 0.5, 0.18, 0.86, "sine");
    for (let i = 0; i < 14; i++) breath(2400 + (i % 5) * 500, 1500, 0.05, 0.06 + (i % 3) * 0.02, 0.9 + i * 0.055 + (i % 4) * 0.012, 0.08);
  },
  ask: () => { pluck(330, 0.16, 0.04, 0, "sine"); pluck(415, 0.22, 0.04, 0.09, "sine"); },
};
