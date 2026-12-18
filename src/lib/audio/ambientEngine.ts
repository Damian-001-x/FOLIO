// Zero-dependency procedural Web Audio API soundscapes & sprint chimes (100% offline)

export type SoundscapeId = 'off' | 'rain' | 'fireplace' | 'train' | 'library' | 'brown';

export interface SoundscapeMeta {
  id: SoundscapeId;
  label: string;
  desc: string;
}

export const SOUNDSCAPES: SoundscapeMeta[] = [
  { id: 'rain', label: 'Soft Rain', desc: 'Window-pane rain & dusk hush' },
  { id: 'fireplace', label: 'Fireplace', desc: 'Warm hearth rumble & soft crackle' },
  { id: 'train', label: 'Night Train', desc: 'Gentle sleeper-car rhythm' },
  { id: 'library', label: 'Library Hum', desc: 'Quiet reading-room air & warmth' },
  { id: 'brown', label: 'Brown Noise', desc: 'Deep focus acoustic masking' },
];

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeNodes: AudioNode[] = [];
  private activeTimers: number[] = [];
  private currentId: SoundscapeId = 'off';
  private volume = 0.35;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, type: 'pink' | 'brown' | 'white', seconds = 4): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const len = sampleRate * seconds;
    const buffer = ctx.createBuffer(1, len, sampleRate);
    const out = buffer.getChannelData(0);

    if (type === 'white') {
      for (let i = 0; i < len; i++) out[i] = Math.random() * 2 - 1;
    } else if (type === 'pink') {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.07;
        b6 = w * 0.115926;
      }
    } else {
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        out[i] = (last + 0.02 * w) / 1.02;
        last = out[i];
        out[i] *= 2.8;
      }
    }
    return buffer;
  }

  private loopBuffer(ctx: AudioContext, buf: AudioBuffer): AudioBufferSourceNode {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.start();
    this.activeNodes.push(src);
    return src;
  }

  stop() {
    this.activeTimers.forEach((t) => window.clearInterval(t));
    this.activeTimers = [];
    this.activeNodes.forEach((n) => {
      try {
        if ('stop' in n && typeof (n as any).stop === 'function') (n as any).stop();
        n.disconnect();
      } catch {
        // ignore already stopped
      }
    });
    this.activeNodes = [];
    this.currentId = 'off';
  }

  setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
  }

  play(id: SoundscapeId) {
    this.stop();
    if (id === 'off') return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    this.currentId = id;

    if (id === 'brown') {
      const src = this.loopBuffer(ctx, this.createNoiseBuffer(ctx, 'brown'));
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 260;
      const g = ctx.createGain();
      g.gain.value = 0.85;
      src.connect(lpf).connect(g).connect(this.masterGain);
      this.activeNodes.push(lpf, g);
      return;
    }

    if (id === 'rain') {
      const bed = this.loopBuffer(ctx, this.createNoiseBuffer(ctx, 'pink'));
      const bpf = ctx.createBiquadFilter();
      bpf.type = 'bandpass';
      bpf.frequency.value = 1100;
      bpf.Q.value = 0.6;
      const g = ctx.createGain();
      g.gain.value = 0.9;
      bed.connect(bpf).connect(g).connect(this.masterGain);

      // Gentle gust LFO
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.14;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 320;
      lfo.connect(lfoGain).connect(bpf.frequency);
      lfo.start();
      this.activeNodes.push(bpf, g, lfo, lfoGain);
      return;
    }

    if (id === 'fireplace') {
      const rumble = this.loopBuffer(ctx, this.createNoiseBuffer(ctx, 'brown'));
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 210;
      const rg = ctx.createGain();
      rg.gain.value = 0.85;
      rumble.connect(lpf).connect(rg).connect(this.masterGain);
      this.activeNodes.push(lpf, rg);

      // Soft warm crackle pops
      const timer = window.setInterval(() => {
        if (!this.ctx || !this.masterGain || this.currentId !== 'fireplace') return;
        if (Math.random() > 0.52) return;
        const osc = this.ctx.createOscillator();
        const cg = this.ctx.createGain();
        const now = this.ctx.currentTime;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(900 + Math.random() * 1800, now);
        cg.gain.setValueAtTime(0.06 + Math.random() * 0.08, now);
        cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.03 + Math.random() * 0.04);
        osc.connect(cg).connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.08);
      }, 220);
      this.activeTimers.push(timer);
      return;
    }

    if (id === 'train') {
      const bed = this.loopBuffer(ctx, this.createNoiseBuffer(ctx, 'brown'));
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 180;
      const g = ctx.createGain();
      g.gain.value = 0.8;
      bed.connect(lpf).connect(g).connect(this.masterGain);

      // Soft rail clatter pulse every ~1.25s
      const timer = window.setInterval(() => {
        if (!this.ctx || !this.masterGain || this.currentId !== 'train') return;
        const pulse = (offset: number, peak: number) => {
          if (!this.ctx || !this.masterGain) return;
          const o = this.ctx.createOscillator();
          const pg = this.ctx.createGain();
          const t = this.ctx.currentTime + offset;
          o.type = 'sine';
          o.frequency.setValueAtTime(72, t);
          o.frequency.exponentialRampToValueAtTime(38, t + 0.09);
          pg.gain.setValueAtTime(peak, t);
          pg.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
          o.connect(pg).connect(this.masterGain);
          o.start(t);
          o.stop(t + 0.13);
        };
        pulse(0, 0.16);
        pulse(0.16, 0.11);
      }, 1320);
      this.activeTimers.push(timer);
      this.activeNodes.push(lpf, g);
      return;
    }

    if (id === 'library') {
      const air = this.loopBuffer(ctx, this.createNoiseBuffer(ctx, 'pink'));
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 420;
      const g = ctx.createGain();
      g.gain.value = 0.48;
      air.connect(lpf).connect(g).connect(this.masterGain);

      // Subtle warm room chord tone
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 110;
      const og = ctx.createGain();
      og.gain.value = 0.012;
      osc.connect(og).connect(this.masterGain);
      osc.start();
      this.activeNodes.push(lpf, g, osc, og);
    }
  }

  playChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99]; // C5 E5 G5 warm triad
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = ctx.currentTime + idx * 0.12;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.14, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.9);
    });
  }
}

export const ambientEngine = new AmbientAudioEngine();
