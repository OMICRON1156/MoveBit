// Multi-layered Acoustic Web Audio Chime Engine + Optional Windows zh-CN SpeechSynthesis Coach
import type { SoundProfile } from '../types/models';

// Tuned D Major Pentatonic scale (Hz): warm, uplifting, never jarring
const PENTATONIC_HZ = [
  587.33, // D5
  659.25, // E5
  739.99, // F#5
  880.0,  // A5
  987.77, // B5
  1174.66, // D6
  1318.51, // E6
  1479.98  // F#6
];

interface VoiceNoteOptions {
  freq: number;
  durationSec: number;
  gain: number;
  delaySec?: number;
  pan?: number;
  profile?: SoundProfile;
  reverbMix?: number;
}

interface AudioGraph {
  ctx: AudioContext;
  master: GainNode;
  reverb: GainNode;
  noise: AudioBuffer;
}

class AudioCoach {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private preferredVoice: SpeechSynthesisVoice | null = null;
  private activeProfile: SoundProfile = 'marimba';
  private repPanToggle = false;

  public setProfile(profile: SoundProfile): void {
    this.activeProfile = profile;
  }

  /** Pre-warm AudioContext & impulse response right when workout overlay mounts */
  public warmup(): void {
    const graph = this.ensureGraph();
    if (graph && graph.ctx.state === 'suspended') {
      void graph.ctx.resume().catch(() => {});
    }
  }

  private ensureGraph(): AudioGraph | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new AudioCtx();
      this.masterGain = null;
      this.reverbSend = null;
      this.noiseBuffer = null;
    }

    if (!this.masterGain || !this.reverbSend || !this.noiseBuffer) {
      const ctx = this.ctx;
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-10, ctx.currentTime);
      compressor.knee.setValueAtTime(16, ctx.currentTime);
      compressor.ratio.setValueAtTime(2.6, ctx.currentTime);
      compressor.attack.setValueAtTime(0.005, ctx.currentTime);
      compressor.release.setValueAtTime(0.14, ctx.currentTime);

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.95, ctx.currentTime);
      master.connect(compressor);
      compressor.connect(ctx.destination);

      // Soft algorithmic stereo room impulse response (~0.88s warm damped decay)
      const convolver = ctx.createConvolver();
      convolver.buffer = this.buildRoomImpulse(ctx, 0.88, 2.8);

      const reverbFilter = ctx.createBiquadFilter();
      reverbFilter.type = 'lowpass';
      reverbFilter.frequency.setValueAtTime(3400, ctx.currentTime);

      const reverbSend = ctx.createGain();
      reverbSend.gain.setValueAtTime(0.30, ctx.currentTime);

      reverbSend.connect(convolver);
      convolver.connect(reverbFilter);
      reverbFilter.connect(master);

      // Short white noise buffer for tactile mallet/pluck strike transients
      const noiseLen = Math.floor(ctx.sampleRate * 0.05);
      const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < noiseLen; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (noiseLen * 0.28));
      }

      this.masterGain = master;
      this.reverbSend = reverbSend;
      this.noiseBuffer = noiseBuf;
    }

    return {
      ctx: this.ctx,
      master: this.masterGain,
      reverb: this.reverbSend,
      noise: this.noiseBuffer
    };
  }

  /**
   * Ensures AudioContext is genuinely 'running' before scheduling notes on its
   * live audio clock so automatic / HUD-only workouts never lose chimes to a
   * suspended AudioContext.
   */
  private withRunningGraph(fn: (graph: AudioGraph) => void): void {
    const graph = this.ensureGraph();
    if (!graph) return;
    if (graph.ctx.state === 'running') {
      try {
        fn(graph);
      } catch {
        // Ignore transient audio device glitches
      }
      return;
    }
    void graph.ctx
      .resume()
      .then(() => {
        const fresh = this.ensureGraph();
        if (fresh && fresh.ctx.state === 'running') {
          try {
            fn(fresh);
          } catch {
            // Ignore transient audio device glitches
          }
        }
      })
      .catch(() => {});
  }

  private buildRoomImpulse(ctx: AudioContext, durationSec: number, decayPower: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const impulse = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const channel = impulse.getChannelData(ch);
      let lp = 0;
      const earlyTaps = ch === 0 ? [0.017, 0.031, 0.051] : [0.021, 0.037, 0.058];
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decayPower);
        const raw = (Math.random() * 2 - 1) * env;
        lp = lp * 0.62 + raw * 0.38;
        channel[i] = lp * 0.48;
      }
      for (let k = 0; k < earlyTaps.length; k++) {
        const idx = Math.floor(earlyTaps[k] * sampleRate);
        if (idx < length) {
          channel[idx] += (k % 2 === 0 ? 1 : -1) * (0.28 - k * 0.06);
        }
      }
    }
    return impulse;
  }

  private createPanner(
    ctx: AudioContext,
    pan: number,
    master: GainNode,
    reverb: GainNode,
    reverbMix: number
  ): { out: GainNode; cleanup: () => void } {
    const out = ctx.createGain();
    const nodes: AudioNode[] = [out];
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, pan)), ctx.currentTime);
      out.connect(panner);
      panner.connect(master);
      const wet = ctx.createGain();
      wet.gain.setValueAtTime(reverbMix, ctx.currentTime);
      panner.connect(wet);
      wet.connect(reverb);
      nodes.push(panner, wet);
    } else {
      out.connect(master);
      const wet = ctx.createGain();
      wet.gain.setValueAtTime(reverbMix, ctx.currentTime);
      out.connect(wet);
      wet.connect(reverb);
      nodes.push(wet);
    }
    return {
      out,
      cleanup: () => {
        for (const n of nodes) {
          try {
            n.disconnect();
          } catch {
            // Already disconnected
          }
        }
      }
    };
  }

  private scheduleNote(graph: AudioGraph, opts: VoiceNoteOptions): void {
    const { ctx, master, reverb, noise } = graph;
    const profile = opts.profile || this.activeProfile;
    const start = ctx.currentTime + Math.max(0, opts.delaySec || 0);
    const dur = Math.max(0.08, opts.durationSec);
    const freq = Math.max(80, Math.min(4200, opts.freq));
    const peak = Math.max(0.01, Math.min(0.45, opts.gain));
    const reverbMix = opts.reverbMix ?? (profile === 'crystal' ? 1.15 : 0.8);

    const { out: bus, cleanup } = this.createPanner(ctx, opts.pan || 0, master, reverb, reverbMix);

    // Dynamic low-pass filter sweep: opens brightly at strike, warms smoothly during decay
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(profile === 'crystal' ? 1.1 : 0.7, start);
    const openCutoff = Math.min(7600, Math.max(1200, freq * (profile === 'crystal' ? 6.2 : 4.8)));
    const warmCutoff = Math.min(openCutoff - 80, Math.max(760, freq * (profile === 'crystal' ? 2.1 : 1.45)));
    filter.frequency.setValueAtTime(openCutoff, start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(200, warmCutoff), start + dur * 0.78);
    filter.connect(bus);

    // Release Web Audio graph nodes cleanly after tail finishes so long workouts never accumulate zombie nodes
    const totalLifetimeMs = Math.ceil(((opts.delaySec || 0) + dur * 1.4 + 0.35) * 1000);
    window.setTimeout(() => {
      try {
        filter.disconnect();
      } catch {
        // Ignore
      }
      cleanup();
    }, totalLifetimeMs);

    if (profile === 'marimba') {
      const fOsc = ctx.createOscillator();
      const fGain = ctx.createGain();
      fOsc.type = 'sine';
      fOsc.frequency.setValueAtTime(freq, start);
      fGain.gain.setValueAtTime(0.0001, start);
      fGain.gain.linearRampToValueAtTime(peak, start + 0.005);
      fGain.gain.exponentialRampToValueAtTime(peak * 0.34, start + dur * 0.32);
      fGain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      fOsc.connect(fGain);
      fGain.connect(filter);
      fOsc.start(start);
      fOsc.stop(start + dur + 0.03);

      const h2Osc = ctx.createOscillator();
      const h2Gain = ctx.createGain();
      h2Osc.type = 'triangle';
      h2Osc.frequency.setValueAtTime(freq * 2.0, start);
      h2Gain.gain.setValueAtTime(0.0001, start);
      h2Gain.gain.linearRampToValueAtTime(peak * 0.22, start + 0.004);
      h2Gain.gain.exponentialRampToValueAtTime(0.0001, start + dur * 0.38);
      h2Osc.connect(h2Gain);
      h2Gain.connect(filter);
      h2Osc.start(start);
      h2Osc.stop(start + dur * 0.42 + 0.02);

      const barOsc = ctx.createOscillator();
      const barGain = ctx.createGain();
      barOsc.type = 'sine';
      barOsc.frequency.setValueAtTime(freq * 3.98, start);
      barGain.gain.setValueAtTime(0.0001, start);
      barGain.gain.linearRampToValueAtTime(peak * 0.14, start + 0.002);
      barGain.gain.exponentialRampToValueAtTime(0.0001, start + Math.min(0.085, dur * 0.25));
      barOsc.connect(barGain);
      barGain.connect(filter);
      barOsc.start(start);
      barOsc.stop(start + Math.min(0.11, dur * 0.3));

      this.triggerStrikeNoise(ctx, noise, filter, start, Math.min(3200, Math.max(1200, freq * 2.3)), peak * 0.22, 0.014);
    } else if (profile === 'crystal') {
      const fOsc = ctx.createOscillator();
      const fGain = ctx.createGain();
      fOsc.type = 'sine';
      fOsc.frequency.setValueAtTime(freq, start);
      fGain.gain.setValueAtTime(0.0001, start);
      fGain.gain.linearRampToValueAtTime(peak * 0.88, start + 0.007);
      fGain.gain.exponentialRampToValueAtTime(0.0001, start + dur * 1.25);
      fOsc.connect(fGain);
      fGain.connect(filter);
      fOsc.start(start);
      fOsc.stop(start + dur * 1.3);

      for (const detuneRatio of [1.997, 2.004]) {
        const sOsc = ctx.createOscillator();
        const sGain = ctx.createGain();
        sOsc.type = 'sine';
        sOsc.frequency.setValueAtTime(freq * detuneRatio, start);
        sGain.gain.setValueAtTime(0.0001, start);
        sGain.gain.linearRampToValueAtTime(peak * 0.2, start + 0.01);
        sGain.gain.exponentialRampToValueAtTime(0.0001, start + dur * 0.9);
        sOsc.connect(sGain);
        sGain.connect(filter);
        sOsc.start(start);
        sOsc.stop(start + dur * 0.95);
      }

      const bOsc = ctx.createOscillator();
      const bGain = ctx.createGain();
      bOsc.type = 'sine';
      bOsc.frequency.setValueAtTime(freq * 3.01, start);
      bGain.gain.setValueAtTime(0.0001, start);
      bGain.gain.linearRampToValueAtTime(peak * 0.12, start + 0.003);
      bGain.gain.exponentialRampToValueAtTime(0.0001, start + dur * 0.45);
      bOsc.connect(bGain);
      bGain.connect(filter);
      bOsc.start(start);
      bOsc.stop(start + dur * 0.5);
    } else {
      // 'kalimba' - intimate plucked acoustic thumb piano
      const fOsc = ctx.createOscillator();
      const fGain = ctx.createGain();
      fOsc.type = 'triangle';
      fOsc.frequency.setValueAtTime(freq * 1.014, start);
      fOsc.frequency.exponentialRampToValueAtTime(freq, start + 0.018);
      fGain.gain.setValueAtTime(0.0001, start);
      fGain.gain.linearRampToValueAtTime(peak * 0.92, start + 0.003);
      fGain.gain.exponentialRampToValueAtTime(peak * 0.3, start + dur * 0.36);
      fGain.gain.exponentialRampToValueAtTime(0.0001, start + dur * 1.05);
      fOsc.connect(fGain);
      fGain.connect(filter);
      fOsc.start(start);
      fOsc.stop(start + dur * 1.1);

      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(freq * 0.5, start);
      subGain.gain.setValueAtTime(0.0001, start);
      subGain.gain.linearRampToValueAtTime(peak * 0.16, start + 0.008);
      subGain.gain.exponentialRampToValueAtTime(0.0001, start + dur * 0.48);
      subOsc.connect(subGain);
      subGain.connect(filter);
      subOsc.start(start);
      subOsc.stop(start + dur * 0.52);

      const tineOsc = ctx.createOscillator();
      const tineGain = ctx.createGain();
      tineOsc.type = 'sine';
      tineOsc.frequency.setValueAtTime(freq * 2.92, start);
      tineGain.gain.setValueAtTime(0.0001, start);
      tineGain.gain.linearRampToValueAtTime(peak * 0.17, start + 0.002);
      tineGain.gain.exponentialRampToValueAtTime(0.0001, start + Math.min(0.11, dur * 0.28));
      tineOsc.connect(tineGain);
      tineGain.connect(filter);
      tineOsc.start(start);
      tineOsc.stop(start + Math.min(0.13, dur * 0.32));

      this.triggerStrikeNoise(ctx, noise, filter, start, Math.min(3800, Math.max(1500, freq * 2.8)), peak * 0.18, 0.009);
    }
  }

  private triggerStrikeNoise(
    ctx: AudioContext,
    buffer: AudioBuffer,
    dest: AudioNode,
    start: number,
    centerHz: number,
    gainPeak: number,
    durSec: number
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(centerHz, start);
    bp.Q.setValueAtTime(2.4, start);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(gainPeak, start + 0.0015);
    g.gain.exponentialRampToValueAtTime(0.0001, start + durSec);

    src.connect(bp);
    bp.connect(g);
    g.connect(dest);
    src.start(start);
    src.stop(start + durSec + 0.01);
  }

  /** Soft wooden countdown tick or hold rhythm marker */
  public playTick(enabled: boolean, countdownStep?: number): void {
    if (!enabled) return;
    this.withRunningGraph(({ ctx, master, reverb, noise }) => {
      const start = ctx.currentTime;
      const baseHz = countdownStep === 1 ? 659.25 : countdownStep === 2 ? 587.33 : 523.25;
      const { out: bus, cleanup } = this.createPanner(ctx, 0, master, reverb, 0.4);

      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseHz * 1.12, start);
      osc.frequency.exponentialRampToValueAtTime(baseHz, start + 0.016);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.14, start + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.095);

      osc.connect(g);
      g.connect(bus);
      osc.start(start);
      osc.stop(start + 0.11);

      this.triggerStrikeNoise(ctx, noise, bus, start, 1900, 0.08, 0.01);
      window.setTimeout(cleanup, 360);
    });
  }

  /** Expressive pentatonic acoustic chime for every completed rep */
  public playRepDing(enabled: boolean, progressRatio = 0.5, profile?: SoundProfile): void {
    if (!enabled) return;
    const clamped = Math.max(0, Math.min(1, progressRatio));
    const idx = Math.min(PENTATONIC_HZ.length - 1, Math.floor(clamped * PENTATONIC_HZ.length));
    const freq = PENTATONIC_HZ[idx];
    this.repPanToggle = !this.repPanToggle;
    const pan = this.repPanToggle ? -0.14 : 0.14;

    this.withRunningGraph((graph) => {
      this.scheduleNote(graph, {
        freq,
        durationSec: 0.34,
        gain: 0.19,
        pan,
        profile
      });

      if (clamped >= 0.99) {
        this.scheduleNote(graph, {
          freq: Math.min(2400, freq * 1.498),
          durationSec: 0.44,
          gain: 0.12,
          delaySec: 0.055,
          pan: -pan,
          profile
        });
      }
    });
  }

  /** Warm inviting two-note motif when starting an exercise */
  public playStartCue(enabled: boolean, profile?: SoundProfile): void {
    if (!enabled) return;
    this.withRunningGraph((graph) => {
      this.scheduleNote(graph, { freq: 587.33, durationSec: 0.34, gain: 0.16, delaySec: 0, pan: -0.16, profile });
      this.scheduleNote(graph, { freq: 880.0, durationSec: 0.44, gain: 0.18, delaySec: 0.085, pan: 0.16, profile });
    });
  }

  /** Distinct celebratory ascending cadence whenever an individual exercise completes */
  public playExerciseComplete(enabled: boolean, profile?: SoundProfile): void {
    if (!enabled) return;
    this.withRunningGraph((graph) => {
      this.scheduleNote(graph, { freq: 587.33, durationSec: 0.36, gain: 0.18, delaySec: 0, pan: -0.18, profile });
      this.scheduleNote(graph, { freq: 739.99, durationSec: 0.38, gain: 0.19, delaySec: 0.08, pan: -0.05, profile });
      this.scheduleNote(graph, { freq: 880.0, durationSec: 0.44, gain: 0.20, delaySec: 0.16, pan: 0.08, profile });
      this.scheduleNote(graph, { freq: 1174.66, durationSec: 0.62, gain: 0.22, delaySec: 0.25, pan: 0.2, profile, reverbMix: 1.15 });
    });
  }

  /** Calm resolving cadence between exercises (e.g. manual skip / rest transition) */
  public playTransition(enabled: boolean, profile?: SoundProfile): void {
    if (!enabled) return;
    this.withRunningGraph((graph) => {
      this.scheduleNote(graph, { freq: 293.66, durationSec: 0.62, gain: 0.10, delaySec: 0, pan: 0, profile });
      this.scheduleNote(graph, { freq: 739.99, durationSec: 0.38, gain: 0.16, delaySec: 0, pan: -0.2, profile });
      this.scheduleNote(graph, { freq: 880.0, durationSec: 0.42, gain: 0.17, delaySec: 0.10, pan: 0, profile });
      this.scheduleNote(graph, { freq: 1174.66, durationSec: 0.56, gain: 0.18, delaySec: 0.21, pan: 0.2, profile });
    });
  }

  /** Lush D Major 9 harmonic cascade when finishing the whole workout */
  public playCompleteChord(enabled: boolean, profile?: SoundProfile): void {
    if (!enabled) return;
    const notes: Array<[number, number, number, number, number]> = [
      [293.66, 0.0, 0.95, 0.14, -0.25],   // D4 warm foundation
      [440.0, 0.075, 0.85, 0.15, -0.12],  // A4
      [659.25, 0.15, 0.82, 0.17, 0.04],   // E5 (9th color)
      [739.99, 0.225, 0.84, 0.18, 0.16],  // F#5
      [880.0, 0.31, 0.92, 0.18, -0.1],    // A5
      [1174.66, 0.40, 1.18, 0.21, 0.24]   // D6 bright serene resolve
    ];
    this.withRunningGraph((graph) => {
      for (const [freq, delaySec, durationSec, gain, pan] of notes) {
        this.scheduleNote(graph, { freq, delaySec, durationSec, gain, pan, profile, reverbMix: 1.2 });
      }
    });
  }

  /** Subtle Fluent-style two-chord pre-alert notification chime */
  public playPreAlert(enabled: boolean, profile?: SoundProfile): void {
    if (!enabled) return;
    this.withRunningGraph((graph) => {
      this.scheduleNote(graph, { freq: 440.0, durationSec: 0.42, gain: 0.14, delaySec: 0, pan: -0.15, profile });
      this.scheduleNote(graph, { freq: 659.25, durationSec: 0.45, gain: 0.15, delaySec: 0.03, pan: 0.15, profile });
      this.scheduleNote(graph, { freq: 493.88, durationSec: 0.52, gain: 0.15, delaySec: 0.18, pan: -0.15, profile });
      this.scheduleNote(graph, { freq: 739.99, durationSec: 0.58, gain: 0.17, delaySec: 0.21, pan: 0.15, profile });
    });
  }

  /** Audition button preview in Settings */
  public playPreview(profile?: SoundProfile): void {
    const p = profile || this.activeProfile;
    this.withRunningGraph((graph) => {
      this.scheduleNote(graph, { freq: 587.33, durationSec: 0.34, gain: 0.17, delaySec: 0, pan: -0.2, profile: p });
      this.scheduleNote(graph, { freq: 739.99, durationSec: 0.36, gain: 0.18, delaySec: 0.11, pan: 0, profile: p });
      this.scheduleNote(graph, { freq: 880.0, durationSec: 0.42, gain: 0.19, delaySec: 0.22, pan: 0.18, profile: p });
      this.scheduleNote(graph, { freq: 1174.66, durationSec: 0.62, gain: 0.20, delaySec: 0.34, pan: -0.06, profile: p, reverbMix: 1.15 });
    });
  }

  private resolveZhVoice(): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    if (this.preferredVoice) return this.preferredVoice;
    const voices = window.speechSynthesis.getVoices();
    const zh = voices.filter((v) => v.lang.toLowerCase().startsWith('zh'));
    this.preferredVoice =
      zh.find((v) => /xiaoxiao|yunxi|natural|online/i.test(v.name)) ||
      zh.find((v) => /huihui|yaoyao|microsoft/i.test(v.name)) ||
      zh[0] ||
      null;
    return this.preferredVoice;
  }

  public speak(text: string, voiceEnabled: boolean): void {
    if (!voiceEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'zh-CN';
      u.rate = 1.02;
      u.pitch = 1.04;
      u.volume = 0.85;
      const v = this.resolveZhVoice();
      if (v) u.voice = v;
      window.speechSynthesis.speak(u);
    } catch {
      // Non-critical speech fallback
    }
  }

  public stopSpeech(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }
}

export const audioCoach = new AudioCoach();
