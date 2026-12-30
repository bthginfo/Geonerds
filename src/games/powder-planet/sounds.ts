import { useSettings } from "@/store/settings";

/** The noises of powder, made on the spot. The tunes for right and wrong come from lib/sound. */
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

/** Filtered noise that swells and dies away. */
function rush(type: BiquadFilterType, from: number, to: number, swell: number, seconds: number, loud: number) {
  const ac = audio();
  if (!ac || !hiss) return;
  const start = ac.currentTime, noise = ac.createBufferSource(), filter = ac.createBiquadFilter(), gain = ac.createGain();
  noise.buffer = hiss;
  filter.type = type;
  filter.Q.value = type === "bandpass" ? 1.1 : 0.6;
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + seconds);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(loud, start + swell);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  noise.connect(filter).connect(gain).connect(ac.destination);
  noise.start(start, Math.random() * 0.3, seconds + 0.05);
}

function thump(from: number, to: number, seconds: number, loud: number) {
  const ac = audio();
  if (!ac) return;
  const start = ac.currentTime, tone = ac.createOscillator(), gain = ac.createGain();
  tone.frequency.setValueAtTime(from, start);
  tone.frequency.exponentialRampToValueAtTime(to, start + seconds);
  gain.gain.setValueAtTime(loud, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  tone.connect(gain).connect(ac.destination);
  tone.start(start);
  tone.stop(start + seconds + 0.02);
}

/** Steps of a five-note scale: every hit from the same view sounds one higher. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];

export const powderSound = {
  take: () => rush("bandpass", 3200, 2100, 0.02, 0.1, 0.05),
  fly: () => rush("bandpass", 500, 2400, 0.2, 0.36, 0.09),
  burst: () => { rush("lowpass", 2600, 220, 0.012, 0.55, 0.22); thump(150, 52, 0.22, 0.16); },
  row: (hits: number) => {
    const ac = audio();
    if (!ac) return;
    const note = 784 * 2 ** (SCALE[Math.min(SCALE.length, hits - 1) - 1] / 12);
    [0, 0.09].forEach((late, i) => {
      const start = ac.currentTime + 0.16 + late, tone = ac.createOscillator(), gain = ac.createGain();
      tone.type = "triangle";
      tone.frequency.value = note * (i ? 1.5 : 1);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.06, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.3);
      tone.connect(gain).connect(ac.destination);
      tone.start(start);
      tone.stop(start + 0.32);
    });
  },
};
