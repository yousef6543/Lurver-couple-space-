import {
  EIGHT_D_OPTIONS,
  REVERB_ROOMS,
  THREE_D_OPTIONS,
  bassBoostPercentToDb,
  clampRemixSpeed,
  type RemixSettings,
  type ReverbRoomId,
} from './audioRemixLogic';

/**
 * Real-time Web Audio API DSP graph for local audio files & direct audio streams:
 * HTMLAudioElement -> MediaElementAudioSourceNode -> BassBoost (lowshelf) ->
 * [Dry Gain + ConvolverNode Wet Gain] -> StereoPannerNode (8D) -> PannerNode HRTF (3D) -> Master Gain -> Destination
 */
class AudioRemixEngine {
  private ctx: AudioContext | null = null;
  private attachedEl: HTMLAudioElement | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private bassFilter: BiquadFilterNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private stereoPanner: StereoPannerNode | null = null;
  private panner3D: PannerNode | null = null;
  private masterGain: GainNode | null = null;
  private impulseCache = new Map<ReverbRoomId, AudioBuffer>();
  private currentReverb: ReverbRoomId = 'off';
  private rafId: number | null = null;
  private activeSettings: RemixSettings | null = null;

  public attach(audioEl: HTMLAudioElement): void {
    if (typeof window === 'undefined') return;
    if (this.attachedEl === audioEl && this.ctx) return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }

    try {
      this.attachedEl = audioEl;
      this.sourceNode = this.ctx.createMediaElementSource(audioEl);
      this.bassFilter = this.ctx.createBiquadFilter();
      this.bassFilter.type = 'lowshelf';
      this.bassFilter.frequency.value = 88;
      this.bassFilter.gain.value = 0;

      this.dryGain = this.ctx.createGain();
      this.dryGain.gain.value = 1;

      this.wetGain = this.ctx.createGain();
      this.wetGain.gain.value = 0;

      this.convolver = this.ctx.createConvolver();

      this.stereoPanner = this.ctx.createStereoPanner();
      this.stereoPanner.pan.value = 0;

      this.panner3D = this.ctx.createPanner();
      this.panner3D.panningModel = 'HRTF';
      this.panner3D.distanceModel = 'inverse';
      this.panner3D.refDistance = 1;
      this.panner3D.maxDistance = 12;
      this.panner3D.rolloffFactor = 0.65;
      this.setPannerPosition(0, 0, -1);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 1;

      // Wire graph
      this.sourceNode.connect(this.bassFilter);

      // Dry path
      this.bassFilter.connect(this.dryGain);
      this.dryGain.connect(this.stereoPanner);

      // Wet reverb path
      this.bassFilter.connect(this.convolver);
      this.convolver.connect(this.wetGain);
      this.wetGain.connect(this.stereoPanner);

      // Spatial path -> Destination
      this.stereoPanner.connect(this.panner3D);
      this.panner3D.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      if (this.activeSettings) {
        this.applySettings(this.activeSettings);
      }
    } catch {
      // If browser rejects cross-origin audio capture, HTMLAudioElement still plays natively
    }
  }

  public resume(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setVolume(linear01: number): void {
    const safe = Math.max(0, Math.min(1, linear01));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(safe, this.ctx.currentTime, 0.03);
    } else if (this.attachedEl) {
      this.attachedEl.volume = safe;
    }
  }

  public applySettings(settings: RemixSettings): void {
    this.activeSettings = settings;
    const speed = clampRemixSpeed(settings.speed);

    // 1. Speed & Turntable Pitch Coupling on HTMLAudioElement
    if (this.attachedEl) {
      // When pitch is unlinked and shifted manually, apply gentle effective rate fallback only if linked
      const linkedRate = settings.linkPitchToSpeed
        ? speed
        : speed;
      this.attachedEl.playbackRate = linkedRate;
      const mediaWithPitch = this.attachedEl as HTMLAudioElement & {
        preservesPitch?: boolean;
        mozPreservesPitch?: boolean;
        webkitPreservesPitch?: boolean;
      };
      const preserve = !settings.linkPitchToSpeed;
      if ('preservesPitch' in mediaWithPitch) mediaWithPitch.preservesPitch = preserve;
      if ('mozPreservesPitch' in mediaWithPitch) mediaWithPitch.mozPreservesPitch = preserve;
      if ('webkitPreservesPitch' in mediaWithPitch) mediaWithPitch.webkitPreservesPitch = preserve;
    }

    if (!this.ctx) return;

    // 2. Bass Boost (lowshelf EQ)
    if (this.bassFilter) {
      const db = bassBoostPercentToDb(settings.bassBoost);
      this.bassFilter.gain.setTargetAtTime(db, this.ctx.currentTime, 0.04);
    }

    // 3. Reverb Convolver (procedural stereo impulse response)
    if (this.convolver && this.dryGain && this.wetGain) {
      const room = REVERB_ROOMS.find((r) => r.id === settings.reverb) ?? REVERB_ROOMS[0];
      if (room.id === 'off' || room.wetMix <= 0) {
        this.dryGain.gain.setTargetAtTime(1, this.ctx.currentTime, 0.05);
        this.wetGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      } else {
        if (this.currentReverb !== room.id) {
          this.convolver.buffer = this.getOrCreateImpulse(room.id, room.seconds, room.decay);
          this.currentReverb = room.id;
        }
        this.dryGain.gain.setTargetAtTime(1 - room.wetMix * 0.35, this.ctx.currentTime, 0.05);
        this.wetGain.gain.setTargetAtTime(room.wetMix, this.ctx.currentTime, 0.05);
      }
    }

    // 4. 8D Circular Panning & 3D Spherical Orbit LFO
    this.syncSpatialLoop(settings);
  }

  private getOrCreateImpulse(id: ReverbRoomId, seconds: number, decay: number): AudioBuffer {
    const cached = this.impulseCache.get(id);
    if (cached) return cached;
    const ctx = this.ctx!;
    const sampleRate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * seconds));
    const buffer = ctx.createBuffer(2, length, sampleRate);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = buffer.getChannelData(ch);
      let seed = ch === 0 ? 1337 : 7331;
      for (let i = 0; i < length; i += 1) {
        // Deterministic fast PRNG for clean stereo decorrelated tail
        seed = (seed * 16807) % 2147483647;
        const white = (seed / 2147483647) * 2 - 1;
        const env = Math.pow(1 - i / length, decay);
        data[i] = white * env * 0.65;
      }
    }
    this.impulseCache.set(id, buffer);
    return buffer;
  }

  private setPannerPosition(x: number, y: number, z: number): void {
    if (!this.panner3D || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.panner3D.positionX) {
      this.panner3D.positionX.setTargetAtTime(x, now, 0.04);
      this.panner3D.positionY.setTargetAtTime(y, now, 0.04);
      this.panner3D.positionZ.setTargetAtTime(z, now, 0.04);
    } else if (typeof this.panner3D.setPosition === 'function') {
      this.panner3D.setPosition(x, y, z);
    }
  }

  private syncSpatialLoop(settings: RemixSettings): void {
    const need8D = settings.eightD !== 'off';
    const need3D = settings.threeD !== 'off';

    if (!need8D && this.stereoPanner && this.ctx) {
      this.stereoPanner.pan.setTargetAtTime(0, this.ctx.currentTime, 0.06);
    }
    if (!need3D) {
      this.setPannerPosition(0, 0, -1);
    }

    if (!need8D && !need3D) {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      return;
    }

    if (this.rafId !== null) return;

    const tick = () => {
      const current = this.activeSettings;
      if (!current || (current.eightD === 'off' && current.threeD === 'off')) {
        this.rafId = null;
        return;
      }
      const nowSec = performance.now() / 1000;

      if (current.eightD !== 'off' && this.stereoPanner && this.ctx) {
        const opt = EIGHT_D_OPTIONS.find((o) => o.id === current.eightD);
        if (opt && opt.periodSec > 0) {
          const panVal = Math.sin((nowSec * Math.PI * 2) / opt.periodSec) * 0.92;
          this.stereoPanner.pan.setTargetAtTime(panVal, this.ctx.currentTime, 0.04);
        }
      }

      if (current.threeD !== 'off' && this.panner3D && this.ctx) {
        const opt = THREE_D_OPTIONS.find((o) => o.id === current.threeD);
        if (opt && opt.periodSec > 0) {
          const angle = (nowSec * Math.PI * 2) / opt.periodSec;
          const x = Math.sin(angle) * opt.radius;
          const z = -Math.cos(angle) * opt.radius;
          const y = Math.sin(angle * 0.5) * opt.elevationAmp;
          this.setPannerPosition(x, y, z);
        }
      }

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }
}

export const audioRemixEngine = new AudioRemixEngine();
