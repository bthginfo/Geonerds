import { useSettings } from "@/store/settings";

/** The small sounds of the wreath, made on the spot. Melodies for right and wrong come from lib/sound. */
let context: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined" || !useSettings.getState().sound) return null;
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") void context.resume();
    return context;
  } catch { return null; }
}

/** A plucked string: it starts at once and fades away. */
function pluck(pitch: number, seconds: number, loud: number, type: OscillatorType = "sine", bend = 1) {
  const ac = audio(); if (!ac) return;
  const start = ac.currentTime, tone = ac.createOscillator(), gain = ac.createGain();
  tone.type = type;
  tone.frequency.setValueAtTime(pitch, start);
  if (bend !== 1) tone.frequency.exponentialRampToValueAtTime(pitch * bend, start + seconds);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(loud, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  tone.connect(gain).connect(ac.destination);
  tone.start(start);
  tone.stop(start + seconds + 0.02);
}

/** Five notes that sound well in any order; a summer day climbs over them. */
const SCALE = [0, 2, 4, 7, 9];
const note = (step: number) => 392 * 2 ** ((SCALE[((step % 5) + 5) % 5] + 12 * Math.floor(step / 5)) / 12);

export const wreathSound = {
  /** A full hour while turning: a dry tick, brighter the longer the day. */
  hour: (hour: number) => pluck(620 + hour * 22, 0.045, 0.05, "triangle"),
  /** Night falls before the real day begins. */
  dusk: () => pluck(330, 0.5, 0.035, "sine", 0.55),
  /** A flower opens. */
  bloom: (count: number) => pluck(note(Math.floor(count / 2)), 0.42, 0.045),
};
