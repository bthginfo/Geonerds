import { useSettings } from "@/store/settings";

/** The voices of the ghosts, made on the spot. Melodies for right and wrong come from lib/sound. */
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

/** A hollow voice: a soft tone that glides over a few pitches and trembles a little. */
function voice(pitches: readonly number[], seconds: number, loud: number, delay = 0, tremble = 5.5) {
  const ac = audio(); if (!ac) return;
  const start = ac.currentTime + delay, tone = ac.createOscillator(), second = ac.createOscillator(), wobble = ac.createOscillator(), depth = ac.createGain(), gain = ac.createGain(), soft = ac.createGain();
  tone.type = "sine"; second.type = "triangle"; soft.gain.value = 0.22;
  for (const [osc, times] of [[tone, 1], [second, 2]] as const) {
    osc.frequency.setValueAtTime(pitches[0] * times, start);
    pitches.slice(1).forEach((pitch, i) => osc.frequency.exponentialRampToValueAtTime(pitch * times, start + (seconds * (i + 1)) / (pitches.length - 1)));
  }
  wobble.frequency.value = tremble; depth.gain.value = pitches[0] * 0.018;
  wobble.connect(depth); depth.connect(tone.frequency);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(loud, start + seconds * 0.28);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  tone.connect(gain); second.connect(soft).connect(gain); gain.connect(ac.destination);
  for (const osc of [tone, second, wobble]) { osc.start(start); osc.stop(start + seconds + 0.03); }
}

/** Breath: filtered noise that swells and fades. */
function breath(from: number, to: number, seconds: number, loud: number, delay = 0) {
  const ac = audio(); if (!ac || !hiss) return;
  const start = ac.currentTime + delay, noise = ac.createBufferSource(), filter = ac.createBiquadFilter(), gain = ac.createGain();
  noise.buffer = hiss;
  filter.type = "bandpass"; filter.Q.value = 1.4;
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + seconds);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(loud, start + seconds * 0.3);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  noise.connect(filter).connect(gain).connect(ac.destination);
  noise.start(start, Math.random() * 0.4, seconds + 0.05);
}

export const ghostSound = {
  /** "Hoo?" */
  appear: (big: boolean) => { if (big) { voice([196, 262, 233, 175], 0.9, 0.05); breath(500, 260, 0.9, 0.03); } else voice([294, 349, 330], 0.5, 0.035); },
  /** One country of several was found: higher every time. */
  piece: (count: number) => { const pitch = 440 * 2 ** ((count * 2) / 12); voice([pitch, pitch * 1.26], 0.26, 0.055, 0, 0.1); voice([pitch * 1.5, pitch * 1.5], 0.3, 0.03, 0.08, 0.1); },
  /** A gasp. */
  fright: () => { voice([330, 494, 392], 0.24, 0.05, 0, 11); breath(900, 2100, 0.2, 0.05); },
  /** A long sigh of relief. */
  sigh: () => { breath(1300, 380, 0.85, 0.07, 0.55); voice([392, 440, 330, 262], 0.85, 0.035, 0.55); },
  /** The flame goes out. */
  out: () => { breath(1800, 300, 0.5, 0.08); voice([262, 196, 147], 0.8, 0.035, 0.15); },
  giggle: () => { for (let i = 0; i < 3; i++) voice([523 + i * 60, 660 + i * 60], 0.1, 0.04, i * 0.1, 0.1); },
};
