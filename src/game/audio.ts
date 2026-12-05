import { DEFAULT_AUDIO_SETTINGS } from './storage';
import { AudioSettings, ShipClassId } from './types';

export type SoundKind =
  | 'cannon'
  | 'mortar'
  | 'splash'
  | 'hit'
  | 'loot'
  | 'upgrade'
  | 'thunder'
  | 'seagull'
  | 'wood_creak'
  | 'wind_gust'
  | 'capture';

export type AudioChannelPreview = 'wind' | 'wood' | 'cannon' | 'seagull';

export interface PlaySoundOptions {
  shipClass?: ShipClassId;
  caliberTier?: number;
  intensity?: number;
}

export interface ShipAmbienceTelemetry {
  speedNorm: number; // 0..1.3
  windNorm: number; // 0..1
  sailLevel: 0 | 1 | 2;
  isStorm: boolean;
  isSquall: boolean;
  shipClass: ShipClassId;
}

export class NavalAudioEngine {
  private ctx: AudioContext | null = null;
  private brownNoiseBuf: AudioBuffer | null = null;
  private whiteNoiseBuf: AudioBuffer | null = null;

  // Gain buses for independent volume mixing
  private masterGain: GainNode | null = null;
  private windBus: GainNode | null = null;
  private woodBus: GainNode | null = null;
  private cannonBus: GainNode | null = null;
  private seagullBus: GainNode | null = null;
  private uiBus: GainNode | null = null;

  // Continuous ambient nodes
  private surfGain: GainNode | null = null;
  private surfFilter: BiquadFilterNode | null = null;
  private windHowlGain: GainNode | null = null;
  private windHowlFilterA: BiquadFilterNode | null = null;
  private windHowlFilterB: BiquadFilterNode | null = null;
  private stormGain: GainNode | null = null;

  private settings: AudioSettings = { ...DEFAULT_AUDIO_SETTINGS };
  private unlocked = false;
  private isStorm = false;
  private lastTelemetry: ShipAmbienceTelemetry = {
    speedNorm: 0.35,
    windNorm: 0.3,
    sailLevel: 2,
    isStorm: false,
    isSquall: false,
    shipClass: 'sloop',
  };

  public isEnabled(): boolean {
    return this.settings.enabled;
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  public applySettings(next: AudioSettings, unlockIfEnabled = false): void {
    this.settings = { ...next };
    if (this.settings.enabled && (unlockIfEnabled || this.unlocked)) {
      this.unlock();
    }
    this.syncBusVolumes();
    this.syncAmbience();
  }

  public unlock(): void {
    this.unlocked = true;
    if (!this.settings.enabled) return;
    this.ensureInit();
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.syncBusVolumes();
    this.syncAmbience();
  }

  private ensureInit(): void {
    if (this.ctx) return;
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;

    this.ctx = new AudioCtor();
    const sr = this.ctx.sampleRate;
    const len = sr * 3;

    // Brown noise buffer for surf, wind howl, and deep thunder
    this.brownNoiseBuf = this.ctx.createBuffer(1, len, sr);
    const brown = this.brownNoiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      brown[i] = (last + 0.03 * white) / 1.03;
      last = brown[i];
      brown[i] *= 3.2;
    }

    // Crisp white/pink noise buffer for cannon crack, wood stress & rigging hiss
    this.whiteNoiseBuf = this.ctx.createBuffer(1, sr * 2, sr);
    const whiteArr = this.whiteNoiseBuf.getChannelData(0);
    for (let i = 0; i < whiteArr.length; i++) {
      whiteArr[i] = Math.random() * 2 - 1;
    }

    // Master & category mixing buses
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0;
    this.masterGain.connect(this.ctx.destination);

    this.windBus = this.ctx.createGain();
    this.woodBus = this.ctx.createGain();
    this.cannonBus = this.ctx.createGain();
    this.seagullBus = this.ctx.createGain();
    this.uiBus = this.ctx.createGain();

    this.windBus.connect(this.masterGain);
    this.woodBus.connect(this.masterGain);
    this.cannonBus.connect(this.masterGain);
    this.seagullBus.connect(this.masterGain);
    this.uiBus.connect(this.masterGain);

    // 1. Continuous ocean hull wash & surf
    const surfSrc = this.ctx.createBufferSource();
    surfSrc.buffer = this.brownNoiseBuf;
    surfSrc.loop = true;
    this.surfFilter = this.ctx.createBiquadFilter();
    this.surfFilter.type = 'lowpass';
    this.surfFilter.frequency.value = 340;
    this.surfGain = this.ctx.createGain();
    this.surfGain.gain.value = 0;
    surfSrc.connect(this.surfFilter);
    this.surfFilter.connect(this.surfGain);
    this.surfGain.connect(this.windBus);
    surfSrc.start();

    // 2. Continuous rigging & sail wind howl (dual resonant bandpass + slow organic LFO)
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this.brownNoiseBuf;
    windSrc.loop = true;

    this.windHowlFilterA = this.ctx.createBiquadFilter();
    this.windHowlFilterA.type = 'bandpass';
    this.windHowlFilterA.frequency.value = 390;
    this.windHowlFilterA.Q.value = 5.4;

    this.windHowlFilterB = this.ctx.createBiquadFilter();
    this.windHowlFilterB.type = 'bandpass';
    this.windHowlFilterB.frequency.value = 690;
    this.windHowlFilterB.Q.value = 6.2;

    // Gentle LFO sweeping the wind howl pitch like gusts in ship shrouds
    const windLfo = this.ctx.createOscillator();
    windLfo.type = 'sine';
    windLfo.frequency.value = 0.16;
    const windLfoDepthA = this.ctx.createGain();
    windLfoDepthA.gain.value = 95;
    const windLfoDepthB = this.ctx.createGain();
    windLfoDepthB.gain.value = 140;
    windLfo.connect(windLfoDepthA);
    windLfo.connect(windLfoDepthB);
    windLfoDepthA.connect(this.windHowlFilterA.frequency);
    windLfoDepthB.connect(this.windHowlFilterB.frequency);
    windLfo.start();

    this.windHowlGain = this.ctx.createGain();
    this.windHowlGain.gain.value = 0;
    windSrc.connect(this.windHowlFilterA);
    windSrc.connect(this.windHowlFilterB);
    this.windHowlFilterA.connect(this.windHowlGain);
    this.windHowlFilterB.connect(this.windHowlGain);
    this.windHowlGain.connect(this.windBus);
    windSrc.start();

    // 3. Storm rain & gale hiss layer
    const stormSrc = this.ctx.createBufferSource();
    stormSrc.buffer = this.brownNoiseBuf;
    stormSrc.loop = true;
    const stormFilter = this.ctx.createBiquadFilter();
    stormFilter.type = 'bandpass';
    stormFilter.frequency.value = 1350;
    stormFilter.Q.value = 0.7;
    this.stormGain = this.ctx.createGain();
    this.stormGain.gain.value = 0;
    stormSrc.connect(stormFilter);
    stormFilter.connect(this.stormGain);
    this.stormGain.connect(this.windBus);
    stormSrc.start();

    this.syncBusVolumes();
  }

  public setEnabled(next: boolean): void {
    this.settings.enabled = next;
    if (next) {
      this.unlock();
    } else {
      this.syncBusVolumes();
      this.syncAmbience();
    }
  }

  public setStormMode(storm: boolean): void {
    this.isStorm = storm;
    this.lastTelemetry.isStorm = storm;
    this.syncAmbience();
  }

  public updateShipAmbience(telemetry: ShipAmbienceTelemetry): void {
    this.lastTelemetry = telemetry;
    this.isStorm = telemetry.isStorm;
    if (!this.ctx || !this.settings.enabled || !this.unlocked) return;
    this.syncAmbience();
  }

  private syncBusVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.windBus || !this.woodBus || !this.cannonBus || !this.seagullBus || !this.uiBus) {
      return;
    }
    const now = this.ctx.currentTime;
    const master = this.settings.enabled ? this.settings.masterVolume : 0;
    this.masterGain.gain.setTargetAtTime(master, now, 0.08);
    this.windBus.gain.setTargetAtTime(this.settings.windVolume, now, 0.12);
    this.woodBus.gain.setTargetAtTime(this.settings.woodCreakVolume, now, 0.08);
    this.cannonBus.gain.setTargetAtTime(this.settings.cannonVolume, now, 0.08);
    this.seagullBus.gain.setTargetAtTime(this.settings.seagullVolume, now, 0.08);
    this.uiBus.gain.setTargetAtTime(0.9, now, 0.08);
  }

  private syncAmbience(): void {
    if (!this.ctx || !this.surfGain || !this.stormGain || !this.windHowlGain || !this.surfFilter || !this.windHowlFilterA || !this.windHowlFilterB) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!this.settings.enabled) {
      this.surfGain.gain.setTargetAtTime(0, now, 0.18);
      this.windHowlGain.gain.setTargetAtTime(0, now, 0.18);
      this.stormGain.gain.setTargetAtTime(0, now, 0.2);
      return;
    }

    const t = this.lastTelemetry;
    const sailBoost = t.sailLevel === 2 ? 1.0 : t.sailLevel === 1 ? 0.68 : 0.36;
    const shipWindResonance = t.shipClass === 'galleon' ? 0.86 : t.shipClass === 'frigate' ? 0.96 : 1.08;
    const galeFactor = (t.isStorm ? 1.5 : 1.0) * (t.isSquall ? 1.35 : 1.0);

    const surfTarget = Math.min(0.32, (0.1 + t.speedNorm * 0.12) * (t.isStorm ? 1.35 : 1.0));
    const howlTarget = Math.min(
      0.24,
      (0.045 + t.windNorm * 0.075 + t.speedNorm * 0.045) * sailBoost * galeFactor,
    );
    const stormTarget = t.isStorm ? 0.11 : t.isSquall ? 0.045 : 0;

    this.surfFilter.frequency.setTargetAtTime(290 + t.speedNorm * 220 + (t.isStorm ? 140 : 0), now, 0.3);
    this.windHowlFilterA.frequency.setTargetAtTime(
      (310 + t.windNorm * 190 + t.speedNorm * 120) * shipWindResonance,
      now,
      0.35,
    );
    this.windHowlFilterB.frequency.setTargetAtTime(
      (590 + t.windNorm * 260 + t.speedNorm * 150) * shipWindResonance,
      now,
      0.35,
    );

    this.surfGain.gain.setTargetAtTime(surfTarget, now, 0.25);
    this.windHowlGain.gain.setTargetAtTime(howlTarget, now, 0.3);
    this.stormGain.gain.setTargetAtTime(stormTarget, now, 0.3);
  }

  public previewChannel(channel: AudioChannelPreview, shipClass: ShipClassId = 'sloop'): void {
    if (!this.settings.enabled) return;
    this.unlock();
    if (channel === 'wind') {
      this.play('wind_gust', { shipClass, intensity: 1 });
    } else if (channel === 'wood') {
      this.play('wood_creak', { shipClass, intensity: 1 });
    } else if (channel === 'cannon') {
      this.play('cannon', { shipClass, caliberTier: 2 });
    } else {
      this.play('seagull', { intensity: 1 });
    }
  }

  public play(kind: SoundKind, opts: PlaySoundOptions = {}): void {
    if (!this.settings.enabled) return;
    this.unlocked = true;
    this.ensureInit();
    if (!this.ctx || !this.brownNoiseBuf || !this.whiteNoiseBuf || !this.cannonBus || !this.woodBus || !this.windBus || !this.seagullBus || !this.uiBus) {
      return;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    const now = this.ctx.currentTime;
    const shipClass = opts.shipClass ?? this.lastTelemetry.shipClass;

    if (kind === 'cannon') {
      // Ship-class & caliber-aware 3-layer cannon fire (crack + sub-bass boom + rolling tail)
      const caliber = opts.caliberTier ?? 1;
      const shipPitch = shipClass === 'galleon' ? 0.78 : shipClass === 'frigate' ? 0.9 : 1.05;
      const caliberPitch = Math.max(0.72, 1 - (caliber - 1) * 0.065);
      const pMult = shipPitch * caliberPitch;

      // Layer 1: Sharp black-powder muzzle crack
      const crackSrc = this.ctx.createBufferSource();
      crackSrc.buffer = this.whiteNoiseBuf;
      const crackFlt = this.ctx.createBiquadFilter();
      crackFlt.type = 'bandpass';
      crackFlt.frequency.setValueAtTime(1480 * pMult, now);
      crackFlt.frequency.exponentialRampToValueAtTime(240 * pMult, now + 0.14);
      crackFlt.Q.value = 1.2;
      const crackGain = this.ctx.createGain();
      crackGain.gain.setValueAtTime(0.32, now);
      crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      crackSrc.connect(crackFlt);
      crackFlt.connect(crackGain);
      crackGain.connect(this.cannonBus);
      crackSrc.start(now);
      crackSrc.stop(now + 0.17);

      // Layer 2: Punchy barrel concussion thump
      const thumpOsc = this.ctx.createOscillator();
      thumpOsc.type = 'triangle';
      thumpOsc.frequency.setValueAtTime(125 * pMult, now);
      thumpOsc.frequency.exponentialRampToValueAtTime(30 * pMult, now + 0.28);
      const thumpGain = this.ctx.createGain();
      thumpGain.gain.setValueAtTime(0.46, now);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.31);
      thumpOsc.connect(thumpGain);
      thumpGain.connect(this.cannonBus);
      thumpOsc.start(now);
      thumpOsc.stop(now + 0.33);

      // Layer 3: Rolling gunpowder roar across open water
      const boomSrc = this.ctx.createBufferSource();
      boomSrc.buffer = this.brownNoiseBuf;
      const boomFlt = this.ctx.createBiquadFilter();
      boomFlt.type = 'lowpass';
      boomFlt.frequency.setValueAtTime(520 * pMult, now);
      boomFlt.frequency.exponentialRampToValueAtTime(52, now + 0.68);
      const boomGain = this.ctx.createGain();
      boomGain.gain.setValueAtTime(0.45, now);
      boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.74);
      boomSrc.connect(boomFlt);
      boomFlt.connect(boomGain);
      boomGain.connect(this.cannonBus);
      boomSrc.start(now);
      boomSrc.stop(now + 0.78);
      return;
    }

    if (kind === 'wood_creak') {
      // Ship-specific creaking oak timbers & strained hull beams
      const intensity = Math.min(1.4, Math.max(0.45, opts.intensity ?? 0.8));
      const hullPitch = shipClass === 'galleon' ? 0.76 : shipClass === 'frigate' ? 0.9 : 1.08;
      const dur = 0.55 + Math.random() * 0.45;
      const baseFreq = (74 + Math.random() * 34) * hullPitch;

      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.linearRampToValueAtTime(baseFreq * (1.28 + Math.random() * 0.18), now + dur * 0.42);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, now + dur);

      // Irregular stick-slip wood vibration LFO
      const vib = this.ctx.createOscillator();
      vib.type = 'triangle';
      vib.frequency.setValueAtTime(16 + Math.random() * 14, now);
      vib.frequency.linearRampToValueAtTime(7 + Math.random() * 6, now + dur);
      const vibGain = this.ctx.createGain();
      vibGain.gain.value = 18 * hullPitch;
      vib.connect(vibGain);
      vibGain.connect(osc.frequency);

      // Dual wooden hull resonance formants
      const formant1 = this.ctx.createBiquadFilter();
      formant1.type = 'bandpass';
      formant1.frequency.value = 230 * hullPitch;
      formant1.Q.value = 4.6;

      const formant2 = this.ctx.createBiquadFilter();
      formant2.type = 'bandpass';
      formant2.frequency.value = 540 * hullPitch;
      formant2.Q.value = 5.2;

      const creakGain = this.ctx.createGain();
      creakGain.gain.setValueAtTime(0.001, now);
      creakGain.gain.linearRampToValueAtTime(0.16 * intensity, now + dur * 0.24);
      creakGain.gain.linearRampToValueAtTime(0.08 * intensity, now + dur * 0.62);
      creakGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(formant1);
      osc.connect(formant2);
      formant1.connect(creakGain);
      formant2.connect(creakGain);
      creakGain.connect(this.woodBus);

      // Subtle dry timber snap texture
      const stressSrc = this.ctx.createBufferSource();
      stressSrc.buffer = this.whiteNoiseBuf;
      const stressFlt = this.ctx.createBiquadFilter();
      stressFlt.type = 'bandpass';
      stressFlt.frequency.value = 680 * hullPitch;
      stressFlt.Q.value = 4.0;
      const stressGain = this.ctx.createGain();
      stressGain.gain.setValueAtTime(0.001, now + dur * 0.15);
      stressGain.gain.linearRampToValueAtTime(0.045 * intensity, now + dur * 0.35);
      stressGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.85);
      stressSrc.connect(stressFlt);
      stressFlt.connect(stressGain);
      stressGain.connect(this.woodBus);

      osc.start(now);
      vib.start(now);
      stressSrc.start(now);
      osc.stop(now + dur + 0.04);
      vib.stop(now + dur + 0.04);
      stressSrc.stop(now + dur + 0.04);
      return;
    }

    if (kind === 'wind_gust') {
      // Swelling sail & rigging wind howl preview / squall gust
      const src = this.ctx.createBufferSource();
      src.buffer = this.brownNoiseBuf;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.Q.value = 5.8;
      flt.frequency.setValueAtTime(300, now);
      flt.frequency.exponentialRampToValueAtTime(640, now + 0.55);
      flt.frequency.exponentialRampToValueAtTime(280, now + 1.3);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.45);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
      src.connect(flt);
      flt.connect(gain);
      gain.connect(this.windBus);
      src.start(now);
      src.stop(now + 1.4);
      return;
    }

    if (kind === 'seagull') {
      // Multi-phrase coastal seagull call with subtle spatial panning
      const phrases = Math.random() < 0.55 ? 2 : 3;
      const panner =
        typeof this.ctx.createStereoPanner === 'function' ? this.ctx.createStereoPanner() : null;
      if (panner) {
        panner.pan.value = (Math.random() - 0.5) * 1.1;
        panner.connect(this.seagullBus);
      }
      const dest: AudioNode = panner ?? this.seagullBus;

      let offset = 0;
      for (let i = 0; i < phrases; i++) {
        const start = now + offset;
        const dur = i === 0 ? 0.34 : 0.25 + Math.random() * 0.1;
        const peak = (1950 + Math.random() * 480) * (1 - i * 0.06);

        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(peak * 0.72, start);
        osc.frequency.exponentialRampToValueAtTime(peak, start + dur * 0.32);
        osc.frequency.exponentialRampToValueAtTime(peak * 0.56, start + dur);

        const flt = this.ctx.createBiquadFilter();
        flt.type = 'bandpass';
        flt.frequency.value = peak * 0.88;
        flt.Q.value = 2.8;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.085 * (1 - i * 0.14), start + dur * 0.22);
        gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

        osc.connect(flt);
        flt.connect(gain);
        gain.connect(dest);
        osc.start(start);
        osc.stop(start + dur + 0.03);

        offset += dur + 0.08 + Math.random() * 0.06;
      }
      return;
    }

    if (kind === 'mortar' || kind === 'splash' || kind === 'hit' || kind === 'thunder') {
      const src = this.ctx.createBufferSource();
      src.buffer = this.brownNoiseBuf;
      const flt = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      if (kind === 'mortar') {
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(300, now);
        flt.frequency.exponentialRampToValueAtTime(42, now + 0.82);
        gain.gain.setValueAtTime(0.5, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.88);
        src.connect(flt);
        flt.connect(gain);
        gain.connect(this.cannonBus);
        src.start(now);
        src.stop(now + 0.92);
      } else if (kind === 'splash') {
        flt.type = 'bandpass';
        flt.frequency.value = 960;
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        src.connect(flt);
        flt.connect(gain);
        gain.connect(this.windBus);
        src.start(now);
        src.stop(now + 0.45);
      } else if (kind === 'hit') {
        flt.type = 'bandpass';
        flt.frequency.value = 340;
        gain.gain.setValueAtTime(0.36, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        src.connect(flt);
        flt.connect(gain);
        gain.connect(this.cannonBus);
        src.start(now);
        src.stop(now + 0.4);
      } else {
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(680, now);
        flt.frequency.exponentialRampToValueAtTime(52, now + 1.8);
        gain.gain.setValueAtTime(0.48, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 2.1);
        src.connect(flt);
        flt.connect(gain);
        gain.connect(this.windBus);
        src.start(now);
        src.stop(now + 2.2);
      }
      return;
    }

    if (kind === 'loot' || kind === 'upgrade' || kind === 'capture') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = kind === 'upgrade' ? 'sawtooth' : 'triangle';

      if (kind === 'loot') {
        osc.frequency.setValueAtTime(587.3, now);
        osc.frequency.setValueAtTime(880, now + 0.08);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.connect(gain);
        gain.connect(this.uiBus);
        osc.start(now);
        osc.stop(now + 0.36);
      } else if (kind === 'upgrade') {
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.setValueAtTime(659.2, now + 0.07);
        osc.frequency.setValueAtTime(880, now + 0.14);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        osc.connect(gain);
        gain.connect(this.uiBus);
        osc.start(now);
        osc.stop(now + 0.45);
      } else {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(392, now);
        osc.frequency.setValueAtTime(493.9, now + 0.12);
        osc.frequency.setValueAtTime(587.3, now + 0.24);
        osc.frequency.setValueAtTime(784, now + 0.36);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
        osc.connect(gain);
        gain.connect(this.uiBus);
        osc.start(now);
        osc.stop(now + 0.82);
      }
    }
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
