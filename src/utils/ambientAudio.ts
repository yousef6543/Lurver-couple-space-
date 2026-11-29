export type AmbientTrackId =
  | 'off'
  | 'rain'
  | 'fireplace'
  | 'cafe'
  | 'ocean'
  | 'crickets'
  | 'brown'
  | 'wind';

export type AmbientLayerId = Exclude<AmbientTrackId, 'off'>;

export interface AmbientLayerMeta {
  id: AmbientLayerId;
  label: string;
  subtitle: string;
}

export const AMBIENT_LAYERS: AmbientLayerMeta[] = [
  { id: 'rain', label: 'Soft Rain', subtitle: 'Gentle window rainfall' },
  { id: 'fireplace', label: 'Fireplace', subtitle: 'Warm crackling hearth' },
  { id: 'cafe', label: 'Café Chatter', subtitle: 'Cozy coffeehouse murmur' },
  { id: 'ocean', label: 'Ocean Waves', subtitle: 'Slow coastal tide' },
  { id: 'crickets', label: 'Night Crickets', subtitle: 'Quiet summer dusk' },
  { id: 'brown', label: 'Warm Noise', subtitle: 'Deep focus hum' },
  { id: 'wind', label: 'Calm Breeze', subtitle: 'Soft evening air' },
];

interface ActiveLayerNode {
  source: AudioBufferSourceNode;
  gain: GainNode;
  nodes: AudioNode[];
  volume: number;
}

class AmbientSoundEngine {
  private ctx: AudioContext | null = null;
  private layers = new Map<AmbientLayerId, ActiveLayerNode>();
  private currentTrack: AmbientTrackId = 'off';

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private buildLayerBuffer(ctx: AudioContext, id: AmbientLayerId): AudioBuffer {
    const length = ctx.sampleRate * 6;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;

    for (let i = 0; i < length; i++) {
      const t = i / ctx.sampleRate;
      const white = Math.random() * 2 - 1;

      if (id === 'brown') {
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut * 3.2;
      } else if (id === 'rain') {
        lastOut = (lastOut + 0.08 * white) / 1.08;
        data[i] = lastOut * 1.5 + white * 0.16;
      } else if (id === 'fireplace') {
        lastOut = (lastOut + 0.03 * white) / 1.03;
        const crackle = Math.random() < 0.0007 ? (Math.random() * 2 - 1) * 0.85 : 0;
        const rumble = Math.sin(t * 2 * Math.PI * 55) * 0.06;
        data[i] = Math.max(-1, Math.min(1, lastOut * 2.2 + crackle + rumble));
      } else if (id === 'cafe') {
        // Warm layered low-mid murmur + gentle rhythmic room swell
        lastOut = (lastOut + 0.05 * white) / 1.05;
        const swell = 0.65 + 0.35 * Math.sin(t * 0.9) * Math.cos(t * 0.37);
        const clink = Math.random() < 0.00018 ? Math.sin(t * 2800) * 0.25 : 0;
        data[i] = Math.max(-1, Math.min(1, lastOut * 1.9 * swell + clink));
      } else if (id === 'ocean') {
        lastOut = (lastOut + 0.04 * white) / 1.04;
        const waveEnv = 0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin((t * 2 * Math.PI) / 6), 1.6);
        data[i] = lastOut * 2.4 * waveEnv;
      } else if (id === 'crickets') {
        // Soft dusk crickets chirp pulse over warm night floor
        lastOut = (lastOut + 0.025 * white) / 1.025;
        const pulse = Math.sin(t * 2 * Math.PI * 3.2) > 0.45 ? 1 : 0;
        const chirp = Math.sin(t * 2 * Math.PI * 4150) * 0.09 * pulse * (0.5 + 0.5 * Math.sin(t * 2 * Math.PI * 24));
        data[i] = Math.max(-1, Math.min(1, lastOut * 0.5 + chirp));
      } else {
        // wind
        lastOut = (lastOut + 0.03 * white) / 1.03;
        const gust = 0.55 + 0.45 * Math.sin((t * 2 * Math.PI) / 6);
        data[i] = lastOut * 2.1 * gust;
      }
    }
    return buffer;
  }

  setLayerVolume(id: AmbientLayerId, volume: number) {
    const clamped = Math.max(0, Math.min(1, volume));
    if (clamped <= 0.01) {
      this.stopLayer(id);
      return;
    }

    const existing = this.layers.get(id);
    if (existing && this.ctx) {
      existing.volume = clamped;
      existing.gain.gain.setTargetAtTime(clamped * 0.45, this.ctx.currentTime, 0.06);
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    const buffer = this.buildLayerBuffer(ctx, id);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    if (id === 'rain') {
      filter.type = 'bandpass';
      filter.frequency.value = 1150;
      filter.Q.value = 0.6;
    } else if (id === 'fireplace') {
      filter.type = 'lowpass';
      filter.frequency.value = 1600;
      filter.Q.value = 0.7;
    } else if (id === 'cafe') {
      filter.type = 'bandpass';
      filter.frequency.value = 620;
      filter.Q.value = 0.85;
    } else if (id === 'ocean') {
      filter.type = 'lowpass';
      filter.frequency.value = 540;
      filter.Q.value = 0.8;
    } else if (id === 'crickets') {
      filter.type = 'highpass';
      filter.frequency.value = 1400;
      filter.Q.value = 0.5;
    } else if (id === 'brown') {
      filter.type = 'lowpass';
      filter.frequency.value = 280;
      filter.Q.value = 0.9;
    } else {
      filter.type = 'lowpass';
      filter.frequency.value = 480;
      filter.Q.value = 0.9;
    }

    const gain = ctx.createGain();
    gain.gain.value = clamped * 0.45;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    this.layers.set(id, { source: src, gain, nodes: [filter], volume: clamped });
    this.currentTrack = id;
  }

  stopLayer(id: AmbientLayerId) {
    const existing = this.layers.get(id);
    if (!existing) return;
    try {
      existing.source.stop();
      existing.source.disconnect();
    } catch {
      // Ignore already stopped
    }
    existing.nodes.forEach((n) => {
      try {
        n.disconnect();
      } catch {
        // Ignore
      }
    });
    try {
      existing.gain.disconnect();
    } catch {
      // Ignore
    }
    this.layers.delete(id);
    if (this.layers.size === 0) {
      this.currentTrack = 'off';
    } else {
      this.currentTrack = Array.from(this.layers.keys())[0];
    }
  }

  getActiveLayers(): Record<AmbientLayerId, number> {
    const out: Record<AmbientLayerId, number> = {
      rain: 0,
      fireplace: 0,
      cafe: 0,
      ocean: 0,
      crickets: 0,
      brown: 0,
      wind: 0,
    };
    this.layers.forEach((v, k) => {
      out[k] = v.volume;
    });
    return out;
  }

  // Legacy single-track helpers preserved for backwards compatibility
  start(track: AmbientTrackId, volume = 0.35) {
    this.stop();
    this.currentTrack = track;
    if (track === 'off') return;
    this.setLayerVolume(track, volume);
  }

  setVolume(volume: number) {
    this.layers.forEach((_v, key) => {
      this.setLayerVolume(key, volume);
    });
  }

  stop() {
    Array.from(this.layers.keys()).forEach((k) => this.stopLayer(k));
    this.currentTrack = 'off';
  }

  playChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99];
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, now + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.12 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 0.8);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.85);
    });
  }

  /** Soft gentle double-beat warm pulse for "Thinking of You" nudge */
  playHeartbeat() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const beats = [
      { offset: 0, freq: 110, peak: 0.14 },
      { offset: 0.22, freq: 138, peak: 0.11 },
      { offset: 0.62, freq: 440, peak: 0.045 },
    ];
    beats.forEach(({ offset, freq, peak }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(peak, now + offset + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.38);
    });
  }

  getTrack(): AmbientTrackId {
    return this.currentTrack;
  }
}

export const ambientAudio = new AmbientSoundEngine();
