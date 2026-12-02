/**
 * Procedural retro C64 SID-inspired Web Audio synthesizer for Space Pizza.
 * Zero external audio assets; all sounds are synthesized on the fly.
 */
export class RetroAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private thrusterGain: GainNode | null = null;
  private thrusterFilter: BiquadFilterNode | null = null;
  private rumbleOsc: OscillatorNode | null = null;
  private rumbleGain: GainNode | null = null;
  private lastWarningBeep = 0;
  private lastRefuelBeep = 0;
  private lastSirenPulse = 0;
  private sirenHigh = false;

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();

    // Create looping white noise buffer for retro thruster wash
    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noiseSrc = this.ctx.createBufferSource();
    noiseSrc.buffer = noiseBuffer;
    noiseSrc.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 260;
    filter.Q.value = 1.4;

    const gain = this.ctx.createGain();
    gain.gain.value = 0;

    noiseSrc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noiseSrc.start();

    // Subtle SID-like sawtooth rumble layered under thruster
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 54;
    const oscGain = this.ctx.createGain();
    oscGain.gain.value = 0;
    osc.connect(oscGain);
    oscGain.connect(this.ctx.destination);
    osc.start();

    this.thrusterFilter = filter;
    this.thrusterGain = gain;
    this.rumbleOsc = osc;
    this.rumbleGain = oscGain;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted && this.thrusterGain && this.rumbleGain && this.ctx) {
      this.thrusterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
      this.rumbleGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public updateThruster(intensity: number): void {
    if (!this.ctx || !this.thrusterGain || !this.thrusterFilter || !this.rumbleGain || !this.rumbleOsc) {
      return;
    }
    const now = this.ctx.currentTime;
    const clamped = this.muted ? 0 : Math.max(0, Math.min(1, intensity));
    this.thrusterGain.gain.setTargetAtTime(clamped * 0.13, now, 0.05);
    this.thrusterFilter.frequency.setTargetAtTime(180 + clamped * 440, now, 0.05);
    this.rumbleGain.gain.setTargetAtTime(clamped * 0.045, now, 0.05);
    this.rumbleOsc.frequency.setTargetAtTime(48 + clamped * 46, now, 0.05);
  }

  public playGearToggle(deployed: boolean): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(deployed ? 240 : 420, now);
    osc.frequency.exponentialRampToValueAtTime(deployed ? 440 : 210, now + 0.09);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playTouchdown(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(170, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.14);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playPickupChime(): void {
    if (this.muted || !this.ctx) return;
    const notes = [523.25, 659.25, 783.99];
    this.playArpeggio(notes, 0.075, 'square', 0.065);
  }

  public playDeliveryFanfare(): void {
    if (this.muted || !this.ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    this.playArpeggio(notes, 0.09, 'square', 0.08);
  }

  public playShiftFanfare(): void {
    if (this.muted || !this.ctx) return;
    const notes = [392.0, 523.25, 659.25, 783.99, 1046.5, 1318.5];
    this.playArpeggio(notes, 0.085, 'triangle', 0.1);
  }

  public playUpgradeChime(): void {
    if (this.muted || !this.ctx) return;
    const notes = [587.33, 739.99, 880.0, 1174.66];
    this.playArpeggio(notes, 0.065, 'square', 0.075);
  }

  public playRefuelTick(nowMs: number, fuelRatio: number): void {
    if (this.muted || !this.ctx) return;
    if (nowMs - this.lastRefuelBeep < 180) return;
    this.lastRefuelBeep = nowMs;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const freq = 340 + fuelRatio * 420;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.15, now + 0.06);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playBump(severity: number): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140 + severity * 40, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.22);
    gain.gain.setValueAtTime(Math.min(0.22, 0.1 + severity * 0.1), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playCrash(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [240, 175, 118, 62];
    this.playArpeggio(notes, 0.09, 'sawtooth', 0.11);

    // Low bass hull boom
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(124, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.68);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.74);

    // Crunchy C64 white-noise explosion burst
    const bufSize = Math.floor(this.ctx.sampleRate * 0.65);
    const buffer = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufSize, 1.4);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(920, now);
    filter.frequency.exponentialRampToValueAtTime(140, now + 0.62);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.24, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.64);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.ctx.destination);
    noise.start(now);
  }

  public playStarLost(): void {
    if (this.muted || !this.ctx) return;
    // Comical retro descending "1-star review" wah-wah
    this.playArpeggio([370, 349, 311, 247], 0.11, 'square', 0.085);
  }

  public playRespawn(): void {
    if (this.muted || !this.ctx) return;
    this.playArpeggio([330, 440, 587], 0.075, 'triangle', 0.09);
  }

  public playTimerWarning(nowMs: number): void {
    if (this.muted || !this.ctx) return;
    if (nowMs - this.lastWarningBeep < 950) return;
    this.lastWarningBeep = nowMs;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(880, now);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playCarHorn(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Dual-tone angry Fifth-Element taxi honk ("Huuup-Huuup!")
    for (const freq of [370, 466]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.065, now);
      gain.gain.setValueAtTime(0.001, now + 0.12);
      gain.gain.setValueAtTime(0.07, now + 0.16);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);
    }
  }

  public playPoliceSirenPulse(nowMs: number): void {
    if (this.muted || !this.ctx) return;
    if (nowMs - this.lastSirenPulse < 420) return;
    this.lastSirenPulse = nowMs;
    this.sirenHigh = !this.sirenHigh;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    // Classic European Tatü-Tata (A4 <-> D5) with slight sci-fi glide
    const f = this.sirenHigh ? 587.3 : 440;
    osc.frequency.setValueAtTime(f * 0.96, now);
    osc.frequency.linearRampToValueAtTime(f, now + 0.06);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  public playPoliceTicket(): void {
    if (this.muted || !this.ctx) return;
    // Official brisk citation alert + fine deduction tone
    this.playArpeggio([587, 440, 587, 349, 294], 0.08, 'square', 0.08);
  }

  public playGoodieChime(): void {
    if (this.muted || !this.ctx) return;
    // Sparkly arcade coin/power-up chime
    this.playArpeggio([659.25, 880, 1174.66, 1567.98], 0.055, 'triangle', 0.09);
  }

  private playArpeggio(
    freqs: number[],
    stepSec: number,
    type: OscillatorType,
    volume: number
  ): void {
    if (!this.ctx) return;
    const base = this.ctx.currentTime;
    freqs.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      const start = base + idx * stepSec;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + stepSec * 1.4);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + stepSec * 1.5);
    });
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
