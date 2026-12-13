/* ============================================================
   audio.js — 极简 WebAudio 音效（无外部文件）
   ============================================================ */
(function (H) {
  const A = {
    ctx: null, master: null, on: true, noiseBuf: null,
    init() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      // 噪声缓冲
      const len = this.ctx.sampleRate * 1.2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    },
    resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },
    setOn(v) { this.on = v; if (this.master) this.master.gain.value = v ? 0.5 : 0; },
    tone(freq, dur, type, gain, slideTo) {
      if (!this.on || !this.ctx) return;
      const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain || 0.2, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + dur + 0.02);
    },
    noise(dur, gain, filterFreq, q) {
      if (!this.on || !this.ctx || !this.noiseBuf) return;
      const t = this.ctx.currentTime;
      const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf;
      const f = this.ctx.createBiquadFilter(); f.type = 'bandpass';
      f.frequency.value = filterFreq || 900; f.Q.value = q || 0.8;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gain || 0.2, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(this.master);
      s.start(t); s.stop(t + dur + 0.02);
    },
    play(name) {
      if (!this.on) return;
      this.init(); this.resume();
      switch (name) {
        case 'click': this.tone(520, 0.06, 'triangle', 0.12, 380); break;
        case 'build': this.noise(0.16, 0.18, 320, 1.2); this.tone(160, 0.2, 'sine', 0.16, 90); break;
        case 'hit': this.noise(0.07, 0.11, 1700, 1.4); break;
        case 'arrow': this.tone(1200, 0.07, 'square', 0.05, 700); break;
        case 'boom': this.noise(0.4, 0.3, 260, 0.6); this.tone(90, 0.4, 'sine', 0.3, 40); break;
        case 'level': this.tone(523, 0.12, 'triangle', 0.16, 660); setTimeout(() => this.tone(784, 0.22, 'triangle', 0.14, 990), 90); break;
        case 'gate': this.tone(220, 0.18, 'sawtooth', 0.1, 330); this.noise(0.2, 0.12, 400, 1); break;
        case 'error': this.tone(180, 0.14, 'square', 0.09, 120); break;
        case 'wave': this.tone(110, 0.5, 'sawtooth', 0.1, 70); this.noise(0.5, 0.12, 200, 0.7); break;
        case 'win': [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.5, 'triangle', 0.16), i * 130)); break;
        case 'lose': [392, 330, 262, 196].forEach((f, i) => setTimeout(() => this.tone(f, 0.6, 'sine', 0.18), i * 180)); break;
        case 'coin': this.tone(880, 0.06, 'square', 0.06, 1320); break;
        case 'select': this.tone(660, 0.05, 'sine', 0.08, 880); break;
      }
    }
  };
  H.Audio = A;
})(window.H = window.H || {});
