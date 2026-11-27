export type AmbientTrackId = 'off' | 'rain' | 'brown' | 'wind';

class AmbientSoundEngine {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private source: AudioBufferSourceNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private currentTrack: AmbientTrackId = 'off';

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  start(track: AmbientTrackId, volume = 0.25) {
    this.stop();
    this.currentTrack = track;
    if (track === 'off') return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const length = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      if (track === 'brown') {
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut * 3.2;
      } else if (track === 'rain') {
        lastOut = (lastOut + 0.08 * white) / 1.08;
        data[i] = lastOut * 1.6 + white * 0.14;
      } else {
        lastOut = (lastOut + 0.03 * white) / 1.03;
        data[i] = lastOut * 2.1;
      }
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = track === 'rain' ? 'bandpass' : 'lowpass';
    filter.frequency.value = track === 'rain' ? 1100 : track === 'brown' ? 280 : 480;
    filter.Q.value = track === 'rain' ? 0.6 : 0.9;

    const gain = ctx.createGain();
    gain.gain.value = Math.max(0, Math.min(1, volume)) * 0.45;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    this.source = src;
    this.filter = filter;
    this.gain = gain;
  }

  setVolume(volume: number) {
    if (this.gain && this.ctx) {
      this.gain.gain.setTargetAtTime(Math.max(0, Math.min(1, volume)) * 0.45, this.ctx.currentTime, 0.05);
    }
  }

  stop() {
    if (this.source) {
      try {
        this.source.stop();
        this.source.disconnect();
      } catch {
        // Ignore already stopped source
      }
      this.source = null;
    }
    if (this.filter) {
      this.filter.disconnect();
      this.filter = null;
    }
    if (this.gain) {
      this.gain.disconnect();
      this.gain = null;
    }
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

  getTrack(): AmbientTrackId {
    return this.currentTrack;
  }
}

export const ambientAudio = new AmbientSoundEngine();
