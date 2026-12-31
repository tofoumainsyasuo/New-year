const SOUND_KEY = 'missedyou_sound';

const PENTATONIC_FREQS = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled: boolean;

  constructor() {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(SOUND_KEY);
      this.enabled = saved === null ? true : saved === 'on';
    } else {
      this.enabled = true;
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(next: boolean): void {
    this.enabled = next;
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(SOUND_KEY, next ? 'on' : 'off');
    }
  }

  ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** OurSky's exact two-note sine chime (523.25Hz / 784Hz) */
  playChime(): void {
    if (!this.enabled) return;
    const ac = this.ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    [523.25, 784.0].forEach((freq, i) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.085, now + 0.02 + i * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.1 + i * 0.05);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now + i * 0.05);
      osc.stop(now + 1.25 + i * 0.05);
    });
  }

  /** Soft pentatonic bell note for 2026 chronological sky replay */
  playPentatonicBell(stepIndex: number): void {
    if (!this.enabled) return;
    const ac = this.ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const freq = PENTATONIC_FREQS[Math.abs(stepIndex) % PENTATONIC_FREQS.length];
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.76);
  }

  /** Gentle filtered paper-whoosh for Polaroid 3D flips and origami letter unfolds */
  playPaperWhoosh(): void {
    if (!this.enabled) return;
    const ac = this.ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const bufferSize = Math.floor(ac.sampleRate * 0.22);
    const buffer = ac.createBuffer(1, bufferSize, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.sin((i / bufferSize) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.35;
    }

    const noise = ac.createBufferSource();
    noise.buffer = buffer;

    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(700, now);
    filter.frequency.exponentialRampToValueAtTime(1600, now + 0.14);
    filter.Q.value = 1.6;

    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    noise.start(now);
  }

  /** Tactile soft chime for bucket list check / uncheck */
  playBucketTick(checked: boolean): void {
    if (!this.enabled) return;
    const ac = this.ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const notes = checked ? [587.33, 880.0] : [440.0];
    notes.forEach((freq, i) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, now + i * 0.045);
      gain.gain.linearRampToValueAtTime(0.06, now + i * 0.045 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.045 + 0.42);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.46);
    });
  }

  /** Subtle ascending harmonic shimmer during portal hold */
  playChargePulse(progress: number): void {
    if (!this.enabled) return;
    const ac = this.ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(360 + progress * 360, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.035, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  /** Warm harmonic chord swell for igniting 2027 and lighting the First 2027 Star */
  playFinaleChord(): void {
    if (!this.enabled) return;
    const ac = this.ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const freqs = [261.63, 392.0, 493.88, 587.33, 659.25, 783.99];
    freqs.forEach((freq, idx) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = idx < 2 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      gain.gain.setValueAtTime(0, now + idx * 0.055);
      gain.gain.linearRampToValueAtTime(idx < 2 ? 0.045 : 0.052, now + idx * 0.055 + 0.16);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.055 + 2.6);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 2.75);
    });
  }

  /** Crisp mechanical camera shutter click for Highlights darkroom frames */
  playShutterClick(): void {
    if (!this.enabled) return;
    const ac = this.ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const len = Math.floor(ac.sampleRate * 0.045);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      data[i] = (Math.random() * 2 - 1) * Math.exp(-t * 28) * 0.4;
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    const hp = ac.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(ac.destination);
    src.start(now);
  }

  /** Bespoke subtle acoustic signature for synchronized celestial chapter transits */
  playChapterTransit(chapter: 'hub' | 'wrapped' | 'highlights' | 'bucketlist' | 'letter'): void {
    if (!this.enabled) return;
    if (chapter === 'highlights') {
      this.playShutterClick();
      return;
    }
    const ac = this.ensureContext();
    if (!ac) return;
    const now = ac.currentTime;

    // Gentle filtered air sweep
    const len = Math.floor(ac.sampleRate * 0.28);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.16;
    }
    const noise = ac.createBufferSource();
    noise.buffer = buf;
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(chapter === 'hub' ? 1100 : 560, now);
    bp.frequency.exponentialRampToValueAtTime(chapter === 'hub' ? 520 : 1480, now + 0.26);
    bp.Q.value = 1.9;
    const nGain = ac.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.045, now + 0.09);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(ac.destination);
    noise.start(now);

    // Chapter-tuned pure harmonic bell
    const chordMap: Record<typeof chapter, number[]> = {
      hub: [392.0, 587.33],
      wrapped: [587.33, 880.0],
      bucketlist: [440.0, 659.25],
      letter: [523.25, 659.25],
    };
    const freqs = chordMap[chapter];
    freqs.forEach((f, idx) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.045);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.045);
      gain.gain.linearRampToValueAtTime(0.036, now + idx * 0.045 + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.045 + 0.68);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.72);
    });
  }

  /** Generative nocturnal celesta + subtle analog vinyl warmth when turntable spins without an MP3 */
  private vinylTimer: number | null = null;
  private vinylMaster: GainNode | null = null;
  private vinylAnalyser: AnalyserNode | null = null;
  private vinylCrackle: AudioBufferSourceNode | null = null;
  private vinylStep = 0;
  private vinylMuted = false;

  startAmbientVinyl(muted = false): void {
    this.stopAmbientVinyl();
    this.vinylMuted = muted;
    if (!this.enabled) return;
    const ac = this.ensureContext();
    if (!ac) return;

    const master = ac.createGain();
    master.gain.setValueAtTime(muted ? 0.0001 : 0.22, ac.currentTime);

    const lowpass = ac.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 2400;
    lowpass.Q.value = 0.7;

    const analyser = ac.createAnalyser();
    analyser.fftSize = 128;

    lowpass.connect(master);
    master.connect(analyser);
    analyser.connect(ac.destination);

    this.vinylMaster = master;
    this.vinylAnalyser = analyser;

    // Gentle looping vinyl surface warmth / faint dust pops
    const crackleLen = Math.floor(ac.sampleRate * 3);
    const crackleBuf = ac.createBuffer(1, crackleLen, ac.sampleRate);
    const cData = crackleBuf.getChannelData(0);
    for (let i = 0; i < crackleLen; i++) {
      const dust = Math.random() < 0.00055 ? (Math.random() * 2 - 1) * 0.28 : 0;
      cData[i] = (Math.random() * 2 - 1) * 0.009 + dust;
    }
    const crackleSrc = ac.createBufferSource();
    crackleSrc.buffer = crackleBuf;
    crackleSrc.loop = true;
    const crackleGain = ac.createGain();
    crackleGain.gain.value = 0.35;
    crackleSrc.connect(crackleGain);
    crackleGain.connect(lowpass);
    crackleSrc.start();
    this.vinylCrackle = crackleSrc;

    // Nocturnal Debussy-inspired progression (Dmaj9 -> Bm9 -> Gmaj7 -> A6/9)
    const chords: number[][] = [
      [293.66, 369.99, 440.0, 554.37, 659.25], // Dmaj9
      [246.94, 369.99, 440.0, 493.88, 554.37], // Bm9
      [196.0, 293.66, 369.99, 493.88, 587.33], // Gmaj7
      [220.0, 329.63, 369.99, 493.88, 554.37], // A6/9
    ];

    const triggerNote = () => {
      if (!this.vinylMaster || !this.ctx) return;
      const now = this.ctx.currentTime;
      const chord = chords[Math.floor(this.vinylStep / 4) % chords.length];
      const noteIdx = [0, 2, 4, 3][this.vinylStep % 4];
      const freq = chord[noteIdx];

      // Warm electric-piano / celesta bell voice
      const osc = this.ctx.createOscillator();
      const overtone = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      overtone.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      overtone.frequency.setValueAtTime(freq * 2, now);

      const ovGain = this.ctx.createGain();
      ovGain.gain.value = 0.14;

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.18, now + 0.045);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);

      osc.connect(env);
      overtone.connect(ovGain);
      ovGain.connect(env);
      env.connect(lowpass);

      osc.start(now);
      overtone.start(now);
      osc.stop(now + 2.5);
      overtone.stop(now + 2.5);

      // Soft warm bass pad on beat 0 of each bar
      if (this.vinylStep % 4 === 0) {
        const bass = this.ctx.createOscillator();
        const bEnv = this.ctx.createGain();
        bass.type = 'sine';
        bass.frequency.setValueAtTime(chord[0] / 2, now);
        bEnv.gain.setValueAtTime(0.0001, now);
        bEnv.gain.linearRampToValueAtTime(0.14, now + 0.35);
        bEnv.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);
        bass.connect(bEnv);
        bEnv.connect(lowpass);
        bass.start(now);
        bass.stop(now + 3.3);
      }

      this.vinylStep += 1;
    };

    triggerNote();
    this.vinylTimer = window.setInterval(triggerNote, 820);
  }

  setAmbientVinylMuted(muted: boolean): void {
    this.vinylMuted = muted;
    if (this.vinylMaster && this.ctx) {
      this.vinylMaster.gain.setTargetAtTime(muted ? 0.0001 : 0.22, this.ctx.currentTime, 0.08);
    }
  }

  getAmbientVinylSpectrum(bins: number): number[] | null {
    if (!this.vinylAnalyser || this.vinylMuted) return null;
    const raw = new Uint8Array(this.vinylAnalyser.frequencyBinCount);
    this.vinylAnalyser.getByteFrequencyData(raw);
    const out: number[] = [];
    const step = Math.max(1, Math.floor(raw.length / bins));
    for (let i = 0; i < bins; i++) {
      const v = raw[i * step] || 0;
      out.push(8 + Math.round((v / 255) * 84));
    }
    return out;
  }

  stopAmbientVinyl(): void {
    if (this.vinylTimer !== null) {
      window.clearInterval(this.vinylTimer);
      this.vinylTimer = null;
    }
    if (this.vinylCrackle) {
      try {
        this.vinylCrackle.stop();
      } catch {
        // ignore if already stopped
      }
      this.vinylCrackle.disconnect();
      this.vinylCrackle = null;
    }
    if (this.vinylMaster) {
      this.vinylMaster.disconnect();
      this.vinylMaster = null;
    }
    if (this.vinylAnalyser) {
      this.vinylAnalyser.disconnect();
      this.vinylAnalyser = null;
    }
  }
}

export const soundEngine = new SoundEngine();
