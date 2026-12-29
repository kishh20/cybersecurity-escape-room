/**
 * Procedural Web Audio synthesizer for Room 2 atmosphere & SFX.
 * Zero external audio files required; supports clean mute/unmute.
 */

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = true;
    this.ambientNodes = null;
  }

  _ensureCtx() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) {
      this._stopAmbient();
    } else {
      this._startAmbient();
      this.beep(660, 0.06, "sine", 0.04);
    }
    return this.muted;
  }

  _startAmbient() {
    const ctx = this._ensureCtx();
    if (!ctx || this.ambientNodes) return;

    // Low server-room hum + subtle filtered air noise
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 1400;

    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.018;
    noise.connect(filter).connect(noiseGain).connect(ctx.destination);
    noise.start();

    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.value = 62;
    const humGain = ctx.createGain();
    humGain.gain.value = 0.016;

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.45;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.008;
    lfo.connect(lfoGain).connect(humGain.gain);

    osc.connect(humGain).connect(ctx.destination);
    osc.start();
    lfo.start();

    this.ambientNodes = { noise, osc, lfo };
  }

  _stopAmbient() {
    if (!this.ambientNodes) return;
    try {
      this.ambientNodes.noise.stop();
      this.ambientNodes.osc.stop();
      this.ambientNodes.lfo.stop();
    } catch {
      // Ignore already stopped
    }
    this.ambientNodes = null;
  }

  beep(freq = 880, duration = 0.07, type = "triangle", gainVal = 0.05) {
    if (this.muted) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(gainVal, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  interact() {
    this.beep(520, 0.05, "sine", 0.04);
  }

  pageTurn() {
    this.beep(1250, 0.045, "triangle", 0.035);
  }

  slide() {
    if (this.muted) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(110, ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(68, ctx.currentTime + 0.45);
    gain.gain.setValueAtTime(0.035, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.48);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.5);
  }

  success() {
    this.beep(523, 0.09, "sine", 0.05);
    setTimeout(() => this.beep(659, 0.09, "sine", 0.05), 85);
    setTimeout(() => this.beep(784, 0.16, "sine", 0.06), 170);
  }

  error() {
    this.beep(220, 0.14, "sawtooth", 0.05);
    setTimeout(() => this.beep(165, 0.22, "sawtooth", 0.05), 110);
  }
}

export const sfx = new SoundEngine();
