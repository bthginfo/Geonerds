import { useSettings } from "@/store/settings";

/** The breath of the burner: soft noise that swells while it burns. Everything else uses the shared sounds. */
export class Burner {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private on = false;

  set(burning: boolean) {
    const wanted = burning && useSettings.getState().sound;
    if (wanted === this.on) return;
    this.on = wanted;
    // Browsers allow sound only after the first touch, which is also the first flame.
    if (wanted && !this.ctx) this.build();
    if (!this.ctx || !this.gain) return;
    if (wanted && this.ctx.state === "suspended") void this.ctx.resume();
    this.gain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.gain.gain.setTargetAtTime(wanted ? 0.05 : 0, this.ctx.currentTime, wanted ? 0.05 : 0.12);
  }

  private build() {
    const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) return;
    const ctx = new Context(), noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), data = noise.getChannelData(0);
    let low = 0;
    for (let i = 0; i < data.length; i++) { low += (Math.random() * 2 - 1 - low) * 0.09; data[i] = low * 3.2; }
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = noise; source.loop = true; filter.type = "bandpass"; filter.frequency.value = 520; filter.Q.value = 0.5; gain.gain.value = 0;
    source.connect(filter); filter.connect(gain); gain.connect(ctx.destination); source.start();
    this.ctx = ctx; this.gain = gain;
  }

  close() { void this.ctx?.close().catch(() => undefined); this.ctx = null; this.gain = null; this.on = false; }
}
