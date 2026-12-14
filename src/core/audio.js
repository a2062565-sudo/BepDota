// Процедурный звук и музыка через Web Audio API. Никаких внешних файлов —
// всё синтезируется на месте, поэтому звук гарантированно работает на GitHub Pages.

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

export class AudioEngine {
  constructor(settings) {
    this.ctx = null;
    this.settings = settings?.audio || { master: 0.8, music: 0.45, sfx: 0.8, ui: 0.6, ambience: 0.5 };
    this.enabled = false;
    this.musicMode = null;
    this.musicTimer = null;
    this.ambient = null;
    this.listener = { x: 0, z: 0, yaw: 0 };
    this.lastPlayed = new Map();
    this.volume = this.settings;
    this._boundUnlock = () => this.unlock();
    window.addEventListener('pointerdown', this._boundUnlock, { once: true });
    window.addEventListener('keydown', this._boundUnlock, { once: true });
  }

  async unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') await this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      this.enabled = true;
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume.master ?? 0.8;
      this.master.connect(this.ctx.destination);
      this.buses = {};
      for (const name of ['music', 'sfx', 'ui', 'ambience']) {
        const g = this.ctx.createGain();
        g.gain.value = this.volume[name] ?? 0.7;
        g.connect(this.master);
        this.buses[name] = g;
      }
      this.reverb = this.ctx.createConvolver();
      this.reverb.buffer = this._makeImpulse(2.4, 2.4);
      this.reverbGain = this.ctx.createGain();
      this.reverbGain.gain.value = 0.18;
      this.reverb.connect(this.reverbGain).connect(this.master);
      this.noiseBuffer = this._makeNoise(2.2);
      if (this._pendingMusic) { const m = this._pendingMusic; this._pendingMusic = null; this.startMusic(m); }
    } catch (e) { console.warn('Аудио недоступно', e); }
  }

  _makeNoise(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  _makeImpulse(duration, decay) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * duration);
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  setVolumes(v) {
    this.volume = { ...this.volume, ...v };
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(this.volume.master ?? 0.8, this.ctx.currentTime, 0.05);
    for (const name of ['music', 'sfx', 'ui', 'ambience']) {
      if (this.buses[name]) this.buses[name].gain.setTargetAtTime(this.volume[name] ?? 0.7, this.ctx.currentTime, 0.05);
    }
  }

  setListener(pos, yaw = 0) { this.listener.x = pos.x; this.listener.z = pos.z; this.listener.yaw = yaw; }

  _spatial(name, pos) {
    if (!pos) return { gain: 1, pan: 0 };
    const dx = pos.x - this.listener.x, dz = pos.z - this.listener.z;
    const dist = Math.hypot(dx, dz);
    const gain = Math.max(0.04, 1 - dist / 62);
    const pan = Math.max(-0.85, Math.min(0.85, dx / 26));
    return { gain, pan };
  }

  _tone({ freq = 440, type = 'sine', dur = 0.2, gain = 0.2, attack = 0.005, slideTo = null, bus = 'sfx', pan = 0, filter = null, delay = 0, vibrato = 0 }) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    if (vibrato) {
      const lfo = this.ctx.createOscillator();
      const lg = this.ctx.createGain();
      lfo.frequency.value = vibrato;
      lg.gain.value = freq * 0.015;
      lfo.connect(lg).connect(o.frequency);
      lfo.start(t); lfo.stop(t + dur + 0.1);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = o;
    if (filter) {
      const f = this.ctx.createBiquadFilter();
      f.type = filter.type || 'lowpass';
      f.frequency.value = filter.freq || 1000;
      f.Q.value = filter.q || 0.8;
      node.connect(f);
      node = f;
    }
    node.connect(g);
    const p = this.ctx.createStereoPanner();
    p.pan.value = pan;
    g.connect(p);
    p.connect(this.buses[bus] || this.buses.sfx);
    if (bus !== 'ui') { p.connect(this.reverb); }
    o.start(t); o.stop(t + dur + 0.05);
  }

  _noise({ dur = 0.2, gain = 0.2, freq = 800, type = 'lowpass', q = 0.8, bus = 'sfx', pan = 0, delay = 0, slideTo = null }) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = 0.7 + Math.random() * 0.6;
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (slideTo) f.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g);
    const p = this.ctx.createStereoPanner();
    p.pan.value = pan;
    g.connect(p); p.connect(this.buses[bus] || this.buses.sfx);
    src.start(t); src.stop(t + dur + 0.02);
  }

  play(name, opts = {}) {
    if (!this.enabled) return;
    const now = performance.now();
    const throttle = opts.throttle ?? 0;
    if (throttle) {
      const last = this.lastPlayed.get(name) || 0;
      if (now - last < throttle) return;
      this.lastPlayed.set(name, now);
    }
    const sp = this._spatial(name, opts.pos);
    const vol = (opts.volume ?? 1) * sp.gain;
    const pan = opts.pan ?? sp.pan;
    const pitch = opts.pitch ?? 1;
    const bus = opts.bus || 'sfx';
    if (bus === 'ui' && sp.gain < 0.99) return;
    if (vol <= 0.015) return;
    switch (name) {
      case 'ui_hover': this._tone({ freq: 1050, slideTo: 1350, dur: 0.05, gain: 0.035 * vol, type: 'sine', bus: 'ui', pan }); break;
      case 'ui_click': this._tone({ freq: 600, slideTo: 420, dur: 0.09, gain: 0.1 * vol, type: 'triangle', bus: 'ui', pan }); this._noise({ dur: 0.05, gain: 0.04 * vol, freq: 2400, type: 'highpass', bus: 'ui', pan }); break;
      case 'ui_back': this._tone({ freq: 420, slideTo: 280, dur: 0.13, gain: 0.08 * vol, type: 'sine', bus: 'ui', pan }); break;
      case 'ui_tab': this._tone({ freq: 330, slideTo: 660, dur: 0.16, gain: 0.06 * vol, type: 'triangle', bus: 'ui', pan }); break;
      case 'error': this._tone({ freq: 170, slideTo: 110, dur: 0.16, gain: 0.12 * vol, type: 'square', bus: 'ui', pan }); break;
      case 'coins': this._tone({ freq: 1320, dur: 0.09, gain: 0.08 * vol, type: 'sine', bus: 'ui', pan }); this._tone({ freq: 1760, dur: 0.13, gain: 0.07 * vol, type: 'sine', bus: 'ui', pan, delay: 0.07 }); break;
      case 'buy': this._noise({ dur: 0.08, gain: 0.08 * vol, freq: 3000, type: 'bandpass', bus: 'ui', pan }); this._tone({ freq: 880, dur: 0.12, gain: 0.08 * vol, type: 'triangle', bus: 'ui', pan }); break;
      case 'sell': this._tone({ freq: 660, slideTo: 330, dur: 0.16, gain: 0.07 * vol, type: 'triangle', bus: 'ui', pan }); break;
      case 'last_hit': this._tone({ freq: 1100, slideTo: 1500, dur: 0.1, gain: 0.08 * vol, type: 'sine', bus: 'sfx', pan }); this._tone({ freq: 1650, dur: 0.14, gain: 0.05 * vol, type: 'sine', pan, delay: 0.06 }); break;
      case 'deny': this._tone({ freq: 500, slideTo: 260, dur: 0.16, gain: 0.08 * vol, type: 'square', pan }); break;
      case 'levelup': [523, 659, 784, 1047].forEach((f, i) => this._tone({ freq: f, dur: 0.28, gain: 0.075 * vol, type: 'triangle', delay: i * 0.08, pan })); break;
      case 'attack': this._noise({ dur: 0.1, gain: 0.12 * vol, freq: 1200, type: 'bandpass', q: 1.2, pan }); break;
      case 'attack_ranged': this._tone({ freq: 780, slideTo: 260, dur: 0.09, gain: 0.07 * vol, type: 'sawtooth', filter: { freq: 1600 }, pan }); break;
      case 'hit': this._noise({ dur: 0.09, gain: 0.14 * vol, freq: 420, type: 'lowpass', pan }); this._tone({ freq: 120, slideTo: 70, dur: 0.11, gain: 0.08 * vol, type: 'sine', pan }); break;
      case 'hit_heavy': this._noise({ dur: 0.16, gain: 0.2 * vol, freq: 300, type: 'lowpass', pan }); this._tone({ freq: 90, slideTo: 45, dur: 0.22, gain: 0.14 * vol, type: 'sine', pan }); break;
      case 'cast': this._tone({ freq: 330, slideTo: 880, dur: 0.22, gain: 0.07 * vol, type: 'sine', filter: { freq: 2200 }, pan }); break;
      case 'cast_fire': this._noise({ dur: 0.5, gain: 0.18 * vol, freq: 600, slideTo: 1300, type: 'lowpass', pan }); this._tone({ freq: 220, slideTo: 520, dur: 0.4, gain: 0.08 * vol, type: 'sawtooth', pan }); break;
      case 'cast_ice': [1200, 1800, 2400].forEach((f, i) => this._tone({ freq: f, slideTo: f * 1.15, dur: 0.45, gain: 0.045 * vol, type: 'sine', pan, delay: i * 0.04 })); this._noise({ dur: 0.35, gain: 0.06 * vol, freq: 4000, type: 'highpass', pan }); break;
      case 'cast_lightning': this._noise({ dur: 0.28, gain: 0.16 * vol, freq: 2400, type: 'highpass', pan }); this._tone({ freq: 110, slideTo: 70, dur: 0.35, gain: 0.1 * vol, type: 'sawtooth', pan }); break;
      case 'cast_void': this._tone({ freq: 180, slideTo: 80, dur: 0.7, gain: 0.1 * vol, type: 'sawtooth', filter: { freq: 500 }, pan, vibrato: 5 }); break;
      case 'cast_holy': [523, 659, 784].forEach((f, i) => this._tone({ freq: f, dur: 0.7, gain: 0.05 * vol, type: 'sine', pan, delay: i * 0.05 })); break;
      case 'cast_nature': this._noise({ dur: 0.4, gain: 0.07 * vol, freq: 1500, type: 'bandpass', pan }); this._tone({ freq: 440, slideTo: 550, dur: 0.4, gain: 0.05 * vol, type: 'sine', pan }); break;
      case 'explosion': this._noise({ dur: 0.8, gain: 0.28 * vol, freq: 700, slideTo: 80, type: 'lowpass', pan }); this._tone({ freq: 80, slideTo: 35, dur: 0.8, gain: 0.18 * vol, type: 'sine', pan }); break;
      case 'stun': this._tone({ freq: 1600, slideTo: 800, dur: 0.22, gain: 0.08 * vol, type: 'triangle', pan }); break;
      case 'heal': [660, 880, 990].forEach((f, i) => this._tone({ freq: f, dur: 0.5, gain: 0.04 * vol, type: 'sine', delay: i * 0.06, pan })); break;
      case 'teleport': this._tone({ freq: 300, slideTo: 1200, dur: 1.4, gain: 0.08 * vol, type: 'sine', vibrato: 7, pan }); this._noise({ dur: 1.4, gain: 0.06 * vol, freq: 1800, type: 'bandpass', pan }); break;
      case 'death': this._tone({ freq: 220, slideTo: 60, dur: 0.5, gain: 0.09 * vol, type: 'sawtooth', filter: { freq: 700 }, pan }); break;
      case 'hero_death': this._tone({ freq: 160, slideTo: 40, dur: 1.2, gain: 0.13 * vol, type: 'sawtooth', filter: { freq: 500 }, pan }); this._noise({ dur: 0.8, gain: 0.08 * vol, freq: 500, type: 'lowpass', pan }); break;
      case 'tower_fall': this._noise({ dur: 1.6, gain: 0.28 * vol, freq: 500, slideTo: 60, type: 'lowpass', pan }); [80, 60, 40].forEach((f, i) => this._tone({ freq: f, slideTo: 25, dur: 1.1, gain: 0.16 * vol, type: 'sine', delay: i * 0.15, pan })); break;
      case 'roshan': this._tone({ freq: 70, slideTo: 45, dur: 1.4, gain: 0.2 * vol, type: 'sawtooth', filter: { freq: 250 }, vibrato: 3 }); this._noise({ dur: 1.2, gain: 0.12 * vol, freq: 280, type: 'lowpass' }); break;
      case 'rune': [880, 1175, 1568].forEach((f, i) => this._tone({ freq: f, dur: 0.45, gain: 0.07 * vol, type: 'sine', delay: i * 0.07 })); break;
      case 'victory': [392, 523, 659, 784, 1047].forEach((f, i) => this._tone({ freq: f, dur: 0.9, gain: 0.08 * vol, type: 'triangle', delay: i * 0.14 })); this._noise({ dur: 1.4, gain: 0.06 * vol, freq: 3000, type: 'highpass' }); break;
      case 'defeat': [440, 392, 330, 262].forEach((f, i) => this._tone({ freq: f, dur: 1.1, gain: 0.08 * vol, type: 'sawtooth', filter: { freq: 900 }, delay: i * 0.2 })); break;
      case 'deny_hero': this._tone({ freq: 300, slideTo: 180, dur: 0.6, gain: 0.08 * vol, type: 'square' }); break;
      case 'streak': [660, 880, 1100].forEach((f, i) => this._tone({ freq: f, dur: 0.35, gain: 0.06 * vol, type: 'triangle', delay: i * 0.09 })); break;
      case 'regen': this._noise({ dur: 0.25, gain: 0.03 * vol, freq: 2500, type: 'bandpass' }); break;
      default: this._tone({ freq: 500, dur: 0.1, gain: 0.05 * vol, type: 'sine', pan }); break;
    }
  }

  castSound(ability, pos) {
    const icon = ability?.icon || '';
    const color = ability?.color || '';
    let kind = 'cast';
    if (/fire|flame|phoenix|meteor|sun|dawn/.test(icon) || /#f|#e[0-9a-f]/.test(color)) kind = 'cast_fire';
    if (/ice|frost|snow|freeze|winter|blizzard/.test(icon)) kind = 'cast_ice';
    if (/bolt|lightning|storm|chain|thunder|spark/.test(icon)) kind = 'cast_lightning';
    if (/void|chaos|dark|shadow|soul|curse|hex/.test(icon)) kind = 'cast_void';
    if (/heal|holy|bless|dawn|star|moon|light|fate/.test(icon)) kind = 'cast_holy';
    if (/root|leaf|nature|forest|bear|spider|web|poison|plague/.test(icon)) kind = 'cast_nature';
    this.play(kind, { pos, volume: 0.9 });
    if (ability?.ult) this.play('rune', { pos, volume: 0.5 });
  }

  startMusic(mode = 'menu') {
    if (!this.enabled) { this._pendingMusic = mode; return; }
    if (this.musicMode === mode) return;
    this.stopMusic();
    this.musicMode = mode;
    this._musicStep = 0;
    const bar = mode === 'match' ? 3.2 : 4.8;
    this.musicTimer = setInterval(() => this._scheduleBar(mode), bar * 1000);
    this._scheduleBar(mode);
  }

  stopMusic() {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
    this.musicMode = null;
  }

  _scheduleBar(mode) {
    if (!this.enabled || !this.ctx) return;
    const match = mode === 'match';
    const roots = match ? [45, 41, 43, 38] : [45, 48, 41, 43];
    const root = roots[(this._musicStep++) % roots.length];
    const t = this.ctx.currentTime + 0.06;
    const playPad = (note, gain, dur, delay = 0) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = match ? 900 : 650; f.Q.value = 0.4;
      o.type = match ? 'triangle' : 'sine';
      o.frequency.value = NOTE(note);
      g.gain.setValueAtTime(0.0001, t + delay);
      g.gain.linearRampToValueAtTime(gain, t + delay + 1.1);
      g.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur);
      o.connect(f).connect(g).connect(this.buses.music);
      g.connect(this.reverb);
      o.start(t + delay); o.stop(t + delay + dur + 0.1);
    };
    const padGain = match ? 0.035 : 0.045;
    playPad(root, padGain, match ? 3.6 : 5.4);
    playPad(root + 7, padGain * 0.75, match ? 3.4 : 5.2, 0.1);
    playPad(root + 12, padGain * 0.6, match ? 3.2 : 5.0, 0.2);
    if (match) {
      // Низкий пульс и редкие удары
      for (let i = 0; i < 4; i++) {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(70, t + i * 0.8);
        o.frequency.exponentialRampToValueAtTime(35, t + i * 0.8 + 0.25);
        g.gain.setValueAtTime(0.0001, t + i * 0.8);
        g.gain.linearRampToValueAtTime(0.07, t + i * 0.8 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.8 + 0.5);
        o.connect(g).connect(this.buses.music);
        o.start(t + i * 0.8); o.stop(t + i * 0.8 + 0.6);
      }
      this._noise({ dur: 0.4, gain: 0.02, freq: 5000, type: 'highpass', bus: 'music' });
    } else {
      // Меню: редкие колокольчики и шёпот
      const notes = [root + 24, root + 19, root + 31, root + 26];
      for (let i = 0; i < 2; i++) {
        const f = NOTE(notes[Math.floor(Math.random() * notes.length)]);
        this._tone({ freq: f, dur: 2.2, gain: 0.012, type: 'sine', bus: 'music', delay: i * 1.6, vibrato: 3 });
      }
    }
  }

  startAmbience() {
    if (!this.enabled || this.ambient) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 480; f.Q.value = 0.7;
    const g = this.ctx.createGain(); g.gain.value = 0.045;
    src.connect(f).connect(g).connect(this.buses.ambience);
    src.start();
    this.ambient = { src, g };
  }

  stopAmbience() {
    if (!this.ambient) return;
    try { this.ambient.src.stop(); } catch { /* */ }
    this.ambient = null;
  }

  victorySound(win) { this.play(win ? 'victory' : 'defeat', { bus: 'sfx', volume: 1 }); }
  dispose() {
    this.stopMusic();
    this.stopAmbience();
    window.removeEventListener('pointerdown', this._boundUnlock);
    window.removeEventListener('keydown', this._boundUnlock);
    if (this.ctx) { try { this.ctx.close(); } catch { /* */ } this.ctx = null; this.enabled = false; }
  }
}
