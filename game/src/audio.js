// Every sound is synthesized at run time with the Web Audio API: no audio files.
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.ready = false;
  }

  unlock() {
    if (this.ready) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.34;
    this.master.connect(this.ctx.destination);
    this.ready = true;
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.34;
    return this.muted;
  }

  tone(freq, start, dur, type = 'sine', volume = 0.2) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + start;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, volume = 0.18, start = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + start;
    const length = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
  }

  chime() {
    if (!this.ready) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => this.tone(f, i * 0.075, 0.55, 'triangle', 0.16));
    this.tone(1567.98, 0.3, 0.8, 'sine', 0.08);
  }

  thock() {
    if (!this.ready) return;
    this.noise(0.12, 0.16);
    this.tone(92, 0, 0.16, 'sine', 0.22);
    this.tone(148, 0, 0.08, 'square', 0.06);
  }

  place() {
    if (!this.ready) return;
    this.tone(190, 0, 0.07, 'square', 0.07);
    this.noise(0.07, 0.08);
  }

  rumble() {
    if (!this.ready) return;
    this.noise(1.9, 0.24);
    this.tone(54, 0, 1.7, 'sawtooth', 0.12);
    this.tone(36, 0.2, 1.5, 'sine', 0.14);
  }

  win() {
    if (!this.ready) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => this.tone(f, i * 0.13, 0.9, 'triangle', 0.16));
  }

  lose() {
    if (!this.ready) return;
    const notes = [392, 329.63, 261.63, 196];
    notes.forEach((f, i) => this.tone(f, i * 0.16, 0.9, 'sine', 0.16));
  }
}
