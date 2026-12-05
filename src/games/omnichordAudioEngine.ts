import { OmnichordDistortionMode, buildWaveShaperCurve } from './omnichordChords';
import { DrumGenreId, getDrumGenrePattern } from './omnichordSequencer';

interface HarpVoiceSlot {
  osc1: OscillatorNode;
  osc2: OscillatorNode;
  gain: GainNode;
  g2: GainNode;
}

const MAX_CONCURRENT_HARP_VOICES = 18;

/**
 * Autonomous, zero-lag studio Web Audio engine dedicated strictly to the Omnichord modal.
 *
 * Key design choices for instant smartphone playback:
 * 1. Completely independent from the global game mute switch — always unlocks & plays when used.
 * 2. Single persistent master graph (one AudioContext, one shared WaveShaperNode, one tone
 *    lowpass filter, one chorus delay/LFO, one persistent chord warm filter, one soft limiter).
 *    NEVER recreates AudioContext, filters, or WaveShaperNode per strummed note.
 * 3. Pre-allocated white-noise AudioBuffer reused across all synthesized drum hits.
 * 4. Voice stealing cap on rapid multi-finger Strumplate glissandos to prevent mobile crackle.
 */
export class OmnichordAudioEngine {
  private ctx: AudioContext | null = null;
  private synthBus: GainNode | null = null;
  private chordWarmFilter: BiquadFilterNode | null = null;
  private preGain: GainNode | null = null;
  private shaper: WaveShaperNode | null = null;
  private toneFilter: BiquadFilterNode | null = null;
  private chorusLfo: OscillatorNode | null = null;
  private chorusWet: GainNode | null = null;
  private synthOutGain: GainNode | null = null;
  private drumBus: GainNode | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private activeChordOscs: OscillatorNode[] = [];
  private activeChordGain: GainNode | null = null;
  private fadeTimeouts = new Set<number>();
  private harpVoices: HarpVoiceSlot[] = [];

  private fxMode: OmnichordDistortionMode = 'clean';
  private fxDrive = 0.45;
  private fxTone = 0.72;
  private drumVolume = 0.72;
  private lastCurveKey = '';
  private disposed = false;

  public totalHarpNotesPlayed = 0;
  public totalDrumStepsPlayed = 0;
  public totalChordStarts = 0;

  public get currentTime(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  public get activeChordVoiceCount(): number {
    return this.activeChordOscs.length;
  }

  public get isReady(): boolean {
    return this.ctx !== null && !this.disposed;
  }

  public get contextState(): AudioContextState | 'uninitialized' {
    return this.ctx ? this.ctx.state : 'uninitialized';
  }

  /**
   * Lazily initializes the single master audio graph and immediately resumes suspended contexts
   * (including silent buffer unlock for strict iOS Safari gesture policies).
   */
  public unlock(): AudioContext | null {
    if (this.disposed || typeof window === 'undefined') return null;

    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    let ctx: AudioContext;
    try {
      ctx = new AudioCtx({ latencyHint: 'interactive' });
    } catch {
      ctx = new AudioCtx();
    }

    // Master safety compressor so chords + 14-string glissando + drums never digitally clip
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 14;
    limiter.ratio.value = 4.5;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.14;
    limiter.connect(ctx.destination);

    // Synth bus (chords + strumplate harp + melodic piano -> single shared WaveShaperNode FX chain)
    const synthBus = ctx.createGain();
    synthBus.gain.value = 1.0;

    // Persistent warm filter for organ chord voices (reused across all chord changes!)
    const chordWarmFilter = ctx.createBiquadFilter();
    chordWarmFilter.type = 'lowpass';
    chordWarmFilter.frequency.value = 1480;
    chordWarmFilter.Q.value = 0.78;
    chordWarmFilter.connect(synthBus);

    const preGain = ctx.createGain();
    const shaper = ctx.createWaveShaper();
    shaper.oversample = '2x';

    const toneFilter = ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    toneFilter.Q.value = 0.85;

    const synthOutGain = ctx.createGain();
    synthOutGain.gain.value = 0.94;

    // Modulated Space Chorus parallel branch
    const chorusDelay = ctx.createDelay(0.1);
    chorusDelay.delayTime.value = 0.019;
    const chorusLfo = ctx.createOscillator();
    chorusLfo.type = 'sine';
    chorusLfo.frequency.value = 0.52;
    const chorusDepth = ctx.createGain();
    chorusDepth.gain.value = 0.0055;
    const chorusWet = ctx.createGain();
    chorusWet.gain.value = 0;

    chorusLfo.connect(chorusDepth);
    chorusDepth.connect(chorusDelay.delayTime);
    chorusLfo.start();

    synthBus.connect(preGain);
    preGain.connect(shaper);
    shaper.connect(toneFilter);
    toneFilter.connect(synthOutGain);

    toneFilter.connect(chorusDelay);
    chorusDelay.connect(chorusWet);
    chorusWet.connect(synthOutGain);
    synthOutGain.connect(limiter);

    // Independent crisp Drum Machine bus (bypasses distortion so rhythm stays punchy & clean)
    const drumBus = ctx.createGain();
    drumBus.gain.value = this.drumVolume;
    drumBus.connect(limiter);

    // Pre-allocate shared 1-second white-noise buffer once for all snare/hat/clap/shaker hits
    const sampleRate = ctx.sampleRate || 44100;
    const noiseLen = Math.floor(sampleRate * 1.0);
    const noiseBuffer = ctx.createBuffer(1, noiseLen, sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    // Silent 1-sample unlock ping for iOS Safari
    try {
      const silent = ctx.createBuffer(1, 1, sampleRate);
      const src = ctx.createBufferSource();
      src.buffer = silent;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // ignore
    }

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    this.ctx = ctx;
    this.synthBus = synthBus;
    this.chordWarmFilter = chordWarmFilter;
    this.preGain = preGain;
    this.shaper = shaper;
    this.toneFilter = toneFilter;
    this.chorusLfo = chorusLfo;
    this.chorusWet = chorusWet;
    this.synthOutGain = synthOutGain;
    this.drumBus = drumBus;
    this.masterLimiter = limiter;
    this.noiseBuffer = noiseBuffer;

    this.lastCurveKey = '';
    this.applyFxParams();
    return ctx;
  }

  public setFxParams(mode: OmnichordDistortionMode, drive01: number, tone01: number): void {
    this.fxMode = mode;
    this.fxDrive = Math.max(0, Math.min(1, drive01));
    this.fxTone = Math.max(0, Math.min(1, tone01));
    this.applyFxParams();
  }

  private applyFxParams(): void {
    if (!this.ctx || !this.shaper || !this.preGain || !this.toneFilter || !this.synthOutGain || !this.chorusWet) {
      return;
    }
    const mode = this.fxMode;
    const drive = this.fxDrive;
    const tone = this.fxTone;
    const t = this.ctx.currentTime;

    // Only rebuild Float32Array transfer curve when mode or quantized drive actually changed
    const curveKey = `${mode}:${Math.round(drive * 100)}`;
    if (curveKey !== this.lastCurveKey) {
      this.shaper.curve = buildWaveShaperCurve(mode, drive);
      this.lastCurveKey = curveKey;
    }

    const preVal =
      mode === 'clean'
        ? 1.0
        : mode === 'chorus'
          ? 1.05
          : mode === 'overdrive'
            ? 1.15 + drive * 0.85
            : mode === 'fuzz'
              ? 1.3 + drive * 1.1
              : 1.1 + drive * 0.4;

    const outVal =
      mode === 'fuzz' ? 0.62 : mode === 'overdrive' ? 0.78 : mode === 'bitcrush' ? 0.72 : 0.94;

    this.preGain.gain.setTargetAtTime(preVal, t, 0.02);
    this.synthOutGain.gain.setTargetAtTime(outVal, t, 0.02);

    const minCutoff = mode === 'fuzz' || mode === 'overdrive' ? 720 : 950;
    const maxCutoff = mode === 'bitcrush' ? 6800 : 7600;
    const cutoff = minCutoff * Math.pow(maxCutoff / minCutoff, tone);
    this.toneFilter.frequency.setTargetAtTime(cutoff, t, 0.025);

    const chorusMix = mode === 'chorus' ? 0.58 + drive * 0.35 : 0;
    this.chorusWet.gain.setTargetAtTime(chorusMix, t, 0.03);
  }

  public setDrumVolume(volume01: number): void {
    this.drumVolume = Math.max(0, Math.min(1, volume01));
    if (this.ctx && this.drumBus) {
      this.drumBus.gain.setTargetAtTime(this.drumVolume, this.ctx.currentTime, 0.015);
    }
  }

  public stopChord(immediate = false, whenSec?: number): void {
    const oldOscs = this.activeChordOscs;
    const oldGain = this.activeChordGain;
    this.activeChordOscs = [];
    this.activeChordGain = null;

    if (!oldGain && oldOscs.length === 0) return;

    const cleanupNodes = () => {
      for (let i = 0; i < oldOscs.length; i++) {
        try {
          oldOscs[i].stop();
          oldOscs[i].disconnect();
        } catch {
          // ignore
        }
      }
      try {
        oldGain?.disconnect();
      } catch {
        // ignore
      }
    };

    if (immediate || !this.ctx) {
      cleanupNodes();
      return;
    }

    const now = whenSec !== undefined ? Math.max(this.ctx.currentTime, whenSec) : this.ctx.currentTime;
    if (oldGain) {
      try {
        oldGain.gain.cancelScheduledValues(now);
        oldGain.gain.setValueAtTime(Math.max(0.0001, oldGain.gain.value || 0.16), now);
        oldGain.gain.setTargetAtTime(0.0001, now, 0.008);
      } catch {
        // ignore
      }
    }

    const delayMs = Math.max(45, Math.ceil((now - this.ctx.currentTime) * 1000) + 55);
    const tid = window.setTimeout(() => {
      this.fadeTimeouts.delete(tid);
      cleanupNodes();
    }, delayMs);
    this.fadeTimeouts.add(tid);
  }

  /**
   * Starts a sustained Suzuki-style warm organ chord routed through the single shared FX bus.
   * Accepts an optional hardware-clock `whenSec` for rock-solid sequencer transitions.
   */
  public startChord(chordFreqs: readonly number[], whenSec?: number): number {
    const ctx = this.unlock();
    if (!ctx || !this.chordWarmFilter || chordFreqs.length === 0) return 0;

    const startT = whenSec !== undefined ? Math.max(ctx.currentTime, whenSec) : ctx.currentTime;
    this.stopChord(false, startT);

    const chordGain = ctx.createGain();
    chordGain.gain.setValueAtTime(0.0001, startT);
    chordGain.gain.setTargetAtTime(0.18, startT, 0.024);
    chordGain.connect(this.chordWarmFilter);

    const oscs: OscillatorNode[] = [];

    // Warm sub-root octave anchor
    const subOsc = ctx.createOscillator();
    subOsc.type = 'triangle';
    subOsc.frequency.setValueAtTime(chordFreqs[0] * 0.5, startT);
    const subGain = ctx.createGain();
    subGain.gain.value = 0.34;
    subOsc.connect(subGain);
    subGain.connect(chordGain);
    subOsc.start(startT);
    oscs.push(subOsc);

    for (let idx = 0; idx < chordFreqs.length; idx++) {
      const f = chordFreqs[idx];
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(f, startT);
      osc.detune.setValueAtTime(idx % 2 === 0 ? -4.5 : 4.5, startT);
      const voiceGain = ctx.createGain();
      voiceGain.gain.value = idx === 0 ? 0.38 : 0.23;
      osc.connect(voiceGain);
      voiceGain.connect(chordGain);
      osc.start(startT);
      oscs.push(osc);
    }

    this.activeChordOscs = oscs;
    this.activeChordGain = chordGain;
    this.totalChordStarts++;
    return oscs.length;
  }

  /**
   * Ultra-low-latency Strumplate harp chime routed straight through the shared master FX chain.
   * Never recreates filters, context, or WaveShaperNode.
   */
  public playHarpNote(freq: number): void {
    const ctx = this.unlock();
    if (!ctx || !this.synthBus) return;

    const t = ctx.currentTime;
    const dur = 0.78;

    // Smooth voice stealing if player swipes rapidly across all 14 strings repeatedly
    if (this.harpVoices.length >= MAX_CONCURRENT_HARP_VOICES) {
      const oldest = this.harpVoices.shift();
      if (oldest) {
        try {
          oldest.gain.gain.cancelScheduledValues(t);
          oldest.gain.gain.setTargetAtTime(0.0001, t, 0.005);
          oldest.osc1.stop(t + 0.025);
          oldest.osc2.stop(t + 0.025);
        } catch {
          // ignore
        }
      }
    }

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const g2 = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, t);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, t);

    g2.gain.setValueAtTime(0.32, t);
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.16);

    gain.gain.setValueAtTime(0.0008, t);
    gain.gain.linearRampToValueAtTime(0.125, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc1.connect(gain);
    osc2.connect(g2);
    g2.connect(gain);
    gain.connect(this.synthBus);

    const slot: HarpVoiceSlot = { osc1, osc2, gain, g2 };
    this.harpVoices.push(slot);

    osc1.onended = () => {
      const idx = this.harpVoices.indexOf(slot);
      if (idx !== -1) this.harpVoices.splice(idx, 1);
      try {
        osc1.disconnect();
        osc2.disconnect();
        g2.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + dur + 0.015);
    osc2.stop(t + 0.18);
    this.totalHarpNotesPlayed++;
  }

  /**
   * Autonomous melodic key note (ignores global game mute, shares Omnichord FX bus).
   */
  public playPianoNote(freq: number): void {
    const ctx = this.unlock();
    if (!ctx || !this.synthBus) return;

    const t = ctx.currentTime;
    const dur = 0.55;
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const gain = ctx.createGain();
    const og = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2, t);

    og.gain.setValueAtTime(0.24, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

    gain.gain.setValueAtTime(0.0008, t);
    gain.gain.linearRampToValueAtTime(0.14, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(gain);
    overtone.connect(og);
    og.connect(gain);
    gain.connect(this.synthBus);

    osc.onended = () => {
      try {
        osc.disconnect();
        overtone.disconnect();
        og.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };

    osc.start(t);
    overtone.start(t);
    osc.stop(t + dur + 0.015);
    overtone.stop(t + 0.16);
  }

  /**
   * Synthesizes a single 16th-note step of the selected Drum Machine genre at exact Web Audio time `whenSec`.
   * Zero external audio files — pure Web Audio API oscillators + shared white-noise buffer.
   */
  public triggerDrumStep(genreId: DrumGenreId, step16: number, whenSec?: number): void {
    const ctx = this.unlock();
    if (!ctx || !this.drumBus || !this.noiseBuffer) return;

    const pat = getDrumGenrePattern(genreId);
    const idx = ((step16 % 16) + 16) % 16;
    const t = whenSec !== undefined ? Math.max(ctx.currentTime, whenSec) : ctx.currentTime;

    const kickVel = pat.steps.kick?.[idx] ?? 0;
    const snareVel = pat.steps.snare?.[idx] ?? 0;
    const rimVel = pat.steps.rim?.[idx] ?? 0;
    const clapVel = pat.steps.clap?.[idx] ?? 0;
    const hatVel = pat.steps.hihat?.[idx] ?? 0;
    const openHatVel = pat.steps.openHat?.[idx] ?? 0;
    const shakerVel = pat.steps.shaker?.[idx] ?? 0;

    if (kickVel > 0) this.synthKick(ctx, this.drumBus, t, kickVel, genreId);
    if (snareVel > 0) this.synthSnare(ctx, this.drumBus, t, snareVel, genreId);
    if (rimVel > 0) this.synthRim(ctx, this.drumBus, t, rimVel);
    if (clapVel > 0) this.synthClap(ctx, this.drumBus, t, clapVel);
    if (hatVel > 0) this.synthHat(ctx, this.drumBus, t, hatVel, false, genreId);
    if (openHatVel > 0) this.synthHat(ctx, this.drumBus, t, openHatVel, true, genreId);
    if (shakerVel > 0) this.synthShaker(ctx, this.drumBus, t, shakerVel);

    this.totalDrumStepsPlayed++;
  }

  private synthKick(
    ctx: AudioContext,
    dest: AudioNode,
    t: number,
    vel: number,
    genre: DrumGenreId
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = genre === 'lofi_hiphop' ? 'triangle' : 'sine';

    const startFreq =
      genre === 'electro_techno'
        ? 168
        : genre === 'synthpop_80s'
          ? 148
          : genre === 'bossa_nova'
            ? 96
            : 118;
    const endFreq = genre === 'bossa_nova' ? 52 : genre === 'electro_techno' ? 42 : 46;
    const decay =
      genre === 'electro_techno' ? 0.24 : genre === 'bossa_nova' ? 0.2 : genre === 'lofi_hiphop' ? 0.26 : 0.22;

    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(endFreq, t + (genre === 'bossa_nova' ? 0.055 : 0.075));

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.46 * vel, t + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + decay);

    osc.connect(gain);
    gain.connect(dest);
    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
    osc.start(t);
    osc.stop(t + decay + 0.02);
  }

  private synthSnare(
    ctx: AudioContext,
    dest: AudioNode,
    t: number,
    vel: number,
    genre: DrumGenreId
  ): void {
    if (!this.noiseBuffer) return;

    const decay = genre === 'synthpop_80s' ? 0.2 : genre === 'lofi_hiphop' ? 0.15 : 0.14;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(genre === 'lofi_hiphop' ? 1450 : 2100, t);
    filter.Q.value = genre === 'synthpop_80s' ? 0.7 : 1.05;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.28 * vel, t);
    nGain.gain.exponentialRampToValueAtTime(0.0001, t + decay);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(dest);
    noise.start(t);
    noise.stop(t + decay + 0.02);

    // Punchy snare drum shell body
    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(genre === 'lofi_hiphop' ? 170 : 205, t);
    body.frequency.exponentialRampToValueAtTime(108, t + 0.07);

    const bGain = ctx.createGain();
    bGain.gain.setValueAtTime(0.22 * vel, t);
    bGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);

    body.connect(bGain);
    bGain.connect(dest);
    body.start(t);
    body.stop(t + 0.11);
    noise.onended = () => {
      try {
        noise.disconnect();
        filter.disconnect();
        nGain.disconnect();
        body.disconnect();
        bGain.disconnect();
      } catch {
        // ignore
      }
    };
  }

  private synthRim(ctx: AudioContext, dest: AudioNode, t: number, vel: number): void {
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(920, t);
    osc.frequency.exponentialRampToValueAtTime(480, t + 0.022);
    osc2.frequency.setValueAtTime(1680, t);

    gain.gain.setValueAtTime(0.24 * vel, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.042);

    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(dest);
    osc.onended = () => {
      try {
        osc.disconnect();
        osc2.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
    osc.start(t);
    osc2.start(t);
    osc.stop(t + 0.05);
    osc2.stop(t + 0.03);
  }

  private synthClap(ctx: AudioContext, dest: AudioNode, t: number, vel: number): void {
    if (!this.noiseBuffer) return;
    const bursts = [0, 0.011, 0.022];
    bursts.forEach((offset, i) => {
      if (!this.noiseBuffer) return;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1350, t + offset);
      bp.Q.value = 1.4;
      const g = ctx.createGain();
      const tail = i === bursts.length - 1 ? 0.14 : 0.028;
      g.gain.setValueAtTime(0.24 * vel, t + offset);
      g.gain.exponentialRampToValueAtTime(0.0001, t + offset + tail);
      src.connect(bp);
      bp.connect(g);
      g.connect(dest);
      src.onended = () => {
        try {
          src.disconnect();
          bp.disconnect();
          g.disconnect();
        } catch {
          // ignore
        }
      };
      src.start(t + offset);
      src.stop(t + offset + tail + 0.015);
    });
  }

  private synthHat(
    ctx: AudioContext,
    dest: AudioNode,
    t: number,
    vel: number,
    open: boolean,
    genre: DrumGenreId
  ): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(genre === 'lofi_hiphop' ? 5400 : 7600, t);

    const dur = open ? 0.21 : genre === 'lofi_hiphop' ? 0.045 : 0.052;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime((open ? 0.14 : 0.115) * vel, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(hp);
    hp.connect(gain);
    gain.connect(dest);
    src.onended = () => {
      try {
        src.disconnect();
        hp.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
    src.start(t);
    src.stop(t + dur + 0.015);
  }

  private synthShaker(ctx: AudioContext, dest: AudioNode, t: number, vel: number): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(5900, t);
    bp.Q.value = 1.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0008, t);
    gain.gain.linearRampToValueAtTime(0.075 * vel, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.068);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(dest);
    src.onended = () => {
      try {
        src.disconnect();
        bp.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
    src.start(t);
    src.stop(t + 0.08);
  }

  public dispose(): void {
    this.disposed = true;
    this.fadeTimeouts.forEach((tid) => window.clearTimeout(tid));
    this.fadeTimeouts.clear();
    this.stopChord(true);
    for (let i = 0; i < this.harpVoices.length; i++) {
      try {
        this.harpVoices[i].osc1.stop();
        this.harpVoices[i].osc2.stop();
      } catch {
        // ignore
      }
    }
    this.harpVoices = [];
    try {
      this.chorusLfo?.stop();
    } catch {
      // ignore
    }
    try {
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.synthBus = null;
    this.chordWarmFilter = null;
    this.preGain = null;
    this.shaper = null;
    this.toneFilter = null;
    this.chorusLfo = null;
    this.chorusWet = null;
    this.synthOutGain = null;
    this.drumBus = null;
    this.masterLimiter = null;
    this.noiseBuffer = null;
  }
}
