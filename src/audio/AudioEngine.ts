export type MusicContextMode = 'title' | 'exploration' | 'combat' | 'boss' | 'cosmic';
export type GroundSurfaceType = 'stone' | 'grass' | 'water' | 'snow';

class ProceduralAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private volume = 0.45;
  private ambientActive = false;
  private ambientNodes: Array<{ osc: OscillatorNode; gain: GainNode }> = [];
  private musicMode: MusicContextMode = 'exploration';
  private listenerPos = { x: 0, y: 0, z: 0 };

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public updateListener(
    pos: { x: number; y: number; z: number },
    forward: { x: number; y: number; z: number },
  ) {
    this.listenerPos = pos;
    if (!this.ctx) return;
    const l = this.ctx.listener;
    const now = this.ctx.currentTime;
    try {
      if (l.positionX) {
        l.positionX.setTargetAtTime(pos.x, now, 0.04);
        l.positionY.setTargetAtTime(pos.y, now, 0.04);
        l.positionZ.setTargetAtTime(pos.z, now, 0.04);
        l.forwardX.setTargetAtTime(forward.x, now, 0.04);
        l.forwardY.setTargetAtTime(forward.y, now, 0.04);
        l.forwardZ.setTargetAtTime(forward.z, now, 0.04);
        l.upX.setValueAtTime(0, now);
        l.upY.setValueAtTime(1, now);
        l.upZ.setValueAtTime(0, now);
      }
    } catch {
      // ignore older WebAudio listener implementations
    }
  }

  private createSpatialDestination(worldPos?: { x: number; y: number; z: number }): AudioNode | null {
    if (!this.ctx || !this.masterGain) return null;
    if (!worldPos) return this.masterGain;
    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 4;
    panner.maxDistance = 95;
    panner.rolloffFactor = 1.1;
    panner.positionX.value = worldPos.x;
    panner.positionY.value = worldPos.y;
    panner.positionZ.value = worldPos.z;
    panner.connect(this.masterGain);
    return panner;
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.05);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
  }

  public playUiClick(pitch = 620) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.35, now + 0.06);
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  public playFootstep(surface: GroundSurfaceType, worldPos?: { x: number; y: number; z: number }) {
    const ctx = this.ensureContext();
    const dest = this.createSpatialDestination(worldPos);
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();

    if (surface === 'water') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(120, now + 0.09);
      g.gain.setValueAtTime(0.07, now);
    } else if (surface === 'stone') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(160 + Math.random() * 25, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.05);
      g.gain.setValueAtTime(0.06, now);
    } else if (surface === 'snow') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(90, now + 0.07);
      g.gain.setValueAtTime(0.045, now);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(115, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.06);
      g.gain.setValueAtTime(0.04, now);
    }
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playSpellCast(schoolId: string, worldPos?: { x: number; y: number; z: number }) {
    const ctx = this.ensureContext();
    const dest = this.createSpatialDestination(worldPos);
    if (!ctx || !dest) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const g = ctx.createGain();

    let baseFreq = 320;
    let wave: OscillatorType = 'sine';

    if (['fuego', 'lava', 'infernal', 'apocalipsis'].includes(schoolId)) {
      baseFreq = 190;
      wave = 'sawtooth';
    } else if (['rayo', 'sonido', 'energia_cosmica'].includes(schoolId)) {
      baseFreq = 580;
      wave = 'square';
    } else if (['hielo', 'agua', 'cristal', 'luz', 'celestial'].includes(schoolId)) {
      baseFreq = 680;
      wave = 'triangle';
    } else if (['vacio', 'oscuridad', 'gravitatoria', 'dimensional'].includes(schoolId)) {
      baseFreq = 140;
      wave = 'sawtooth';
    }

    osc.type = wave;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.8, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.65, now + 0.28);

    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(baseFreq * 1.5, now);
    osc2.frequency.exponentialRampToValueAtTime(baseFreq * 2.2, now + 0.24);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

    osc.connect(g);
    osc2.connect(g);
    g.connect(dest);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.33);
    osc2.stop(now + 0.33);
  }

  public playImpact(heavy = false, worldPos?: { x: number; y: number; z: number }) {
    const ctx = this.ensureContext();
    const dest = this.createSpatialDestination(worldPos);
    if (!ctx || !dest) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = heavy ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(heavy ? 130 : 220, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + (heavy ? 0.28 : 0.14));

    g.gain.setValueAtTime(heavy ? 0.35 : 0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.3 : 0.15));

    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + (heavy ? 0.32 : 0.16));
  }

  public playParry() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    [980, 1470].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.02);
      g.gain.setValueAtTime(0.2, now + i * 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + i * 0.02);
      osc.stop(now + 0.36);
    });
  }

  public playUltimate(ultimateId: string, worldPos?: { x: number; y: number; z: number }) {
    const ctx = this.ensureContext();
    const dest = this.createSpatialDestination(worldPos || this.listenerPos);
    if (!ctx || !dest) return;
    const now = ctx.currentTime;

    const notes =
      ultimateId === 'chronos_break'
        ? [523.25, 493.88, 392.0, 261.63]
        : [110, 220, 329.63, 440, 659.25];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.07);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.96, now + 1.4);
      g.gain.setValueAtTime(0.001, now + idx * 0.07);
      g.gain.linearRampToValueAtTime(0.18, now + idx * 0.07 + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.6);
      osc.connect(g);
      g.connect(dest);
      osc.start(now + idx * 0.07);
      osc.stop(now + 1.65);
    });
  }

  public playLevelUp() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const chord = [440, 554.37, 659.25, 880];
    chord.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.08);
      g.gain.setValueAtTime(0.18, now + idx * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.55);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.6);
    });
  }

  public setMusicContext(mode: MusicContextMode) {
    if (this.musicMode === mode) return;
    this.musicMode = mode;
    if (!this.ctx || !this.ambientActive) return;

    const now = this.ctx.currentTime;
    const chordMap: Record<MusicContextMode, number[]> = {
      title: [110, 164.81, 220],
      exploration: [130.81, 196.0, 261.63],
      combat: [98.0, 146.83, 233.08],
      boss: [73.42, 110.0, 155.56],
      cosmic: [146.83, 220.0, 329.63],
    };
    const targetFreqs = chordMap[mode];
    this.ambientNodes.forEach((n, idx) => {
      n.osc.frequency.setTargetAtTime(targetFreqs[idx % targetFreqs.length], now, 0.85);
      n.gain.gain.setTargetAtTime(mode === 'boss' ? 0.032 : mode === 'combat' ? 0.028 : 0.02, now, 0.6);
    });
  }

  public getMusicContext(): MusicContextMode {
    return this.musicMode;
  }

  public startAmbientPad() {
    if (this.ambientActive) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    this.ambientActive = true;
    const droneFreqs = [130.81, 196.0, 261.63];
    droneFreqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.value = f;
      g.gain.value = 0.02;
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start();
      this.ambientNodes.push({ osc, gain: g });
    });
  }

  public stopAmbientPad() {
    this.ambientNodes.forEach(({ osc }) => {
      try {
        osc.stop();
      } catch {
        // ignore
      }
    });
    this.ambientNodes = [];
    this.ambientActive = false;
  }
}

export const audioEngine = new ProceduralAudioEngine();
