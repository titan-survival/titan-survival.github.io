import * as THREE from 'three';

/** Fully procedural WebAudio sound design: SFX, spatial creature sounds, ambience and generative music. */
export class AudioEngine {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.listener = { pos: new THREE.Vector3(), right: new THREE.Vector3(1, 0, 0) };
    this.tension = 0;
    this.tensionLevel = 0;
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);
    this.sfx = ctx.createGain(); this.sfx.connect(this.master);
    this.music = ctx.createGain(); this.music.connect(this.master);
    this.amb = ctx.createGain(); this.amb.connect(this.master);
    // reverb-ish delay for music
    this.delay = ctx.createDelay(1.5); this.delay.delayTime.value = 0.45;
    const fb = ctx.createGain(); fb.gain.value = 0.35;
    const dl = ctx.createBiquadFilter(); dl.type = 'lowpass'; dl.frequency.value = 2000;
    this.delay.connect(fb).connect(dl).connect(this.delay);
    this.delay.connect(this.music);
    this.makeBuffers();
    this.applyVolumes();
    this.startAmbience();
    this.musicT = 1; this.chordIdx = 0; this.beatT = 0;
  }
  applyVolumes() {
    if (!this.ctx) return;
    const s = this.settings;
    this.master.gain.value = s.get('masterVolume');
    this.music.gain.value = s.get('musicVolume') * 0.55;
    this.sfx.gain.value = s.get('sfxVolume');
    this.amb.gain.value = s.get('sfxVolume') * 0.8;
  }
  makeBuffers() {
    const ctx = this.ctx, len = ctx.sampleRate * 2;
    const white = ctx.createBuffer(1, len, ctx.sampleRate), brown = ctx.createBuffer(1, len, ctx.sampleRate), pink = ctx.createBuffer(1, len, ctx.sampleRate);
    const w = white.getChannelData(0), b = brown.getChannelData(0), p = pink.getChannelData(0);
    let last = 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const r = Math.random() * 2 - 1;
      w[i] = r;
      last = (last + 0.02 * r) / 1.02; b[i] = last * 3.5;
      b0 = 0.99765 * b0 + r * 0.099; b1 = 0.963 * b1 + r * 0.2965; b2 = 0.57 * b2 + r * 1.0526;
      p[i] = (b0 + b1 + b2 + r * 0.1848) * 0.18;
    }
    this.buf = { white, brown, pink };
  }

  // ------------------------------------------------ primitives
  spatial(pos, ref = 15, maxD = 250) {
    if (!pos) return { gain: 1, lp: 20000, pan: 0 };
    const d = pos.distanceTo(this.listener.pos);
    if (d > maxD) return null;
    const gain = Math.min(1, ref / Math.max(ref, d)) * (1 - d / maxD);
    const lp = 18000 / (1 + d / 25);
    const dir = pos.clone().sub(this.listener.pos).normalize();
    const pan = THREE.MathUtils.clamp(dir.dot(this.listener.right), -1, 1) * 0.8;
    return { gain, lp: Math.max(250, lp), pan };
  }
  out(sp, bus = this.sfx) {
    const ctx = this.ctx;
    let node = bus;
    if (sp && sp.pan) { const pn = ctx.createStereoPanner(); pn.pan.value = sp.pan; pn.connect(node); node = pn; }
    if (sp && sp.lp < 18000) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = sp.lp; f.connect(node); node = f; }
    return node;
  }
  env(g, t, a, peak, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.01, dur));
  }
  tone({ f = 440, f2, dur = 0.2, type = 'sine', gain = 0.3, a = 0.005, pos, ref, maxD, delay = 0, bus, vib = 0 }) {
    if (!this.ctx) return;
    const sp = pos ? this.spatial(pos, ref, maxD) : null;
    if (pos && !sp) return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(1, f2), t + dur);
    if (vib) {
      const l = ctx.createOscillator(); l.frequency.value = 6; const lg = ctx.createGain(); lg.gain.value = vib;
      l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + dur + 0.1);
    }
    const g = ctx.createGain();
    this.env(g, t, a, gain * (sp ? sp.gain : 1), dur);
    o.connect(g).connect(this.out(sp, bus));
    o.start(t); o.stop(t + dur + 0.05);
  }
  noise({ dur = 0.2, f = 1000, f2, q = 1, type = 'bandpass', gain = 0.3, a = 0.005, pos, ref, maxD, delay = 0, src = 'white', bus, rate = 1 }) {
    if (!this.ctx) return;
    const sp = pos ? this.spatial(pos, ref, maxD) : null;
    if (pos && !sp) return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const s = ctx.createBufferSource(); s.buffer = this.buf[src]; s.playbackRate.value = rate;
    s.loop = true;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f, t);
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = ctx.createGain();
    this.env(g, t, a, gain * (sp ? sp.gain : 1), dur);
    s.connect(fl).connect(g).connect(this.out(sp, bus));
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  // ------------------------------------------------ sfx
  play(name) {
    if (!this.ctx) return;
    const T = (o) => this.tone(o), N = (o) => this.noise(o);
    switch (name) {
      case 'click': T({ f: 900, f2: 700, dur: 0.05, type: 'square', gain: 0.06 }); break;
      case 'error': T({ f: 220, f2: 140, dur: 0.18, type: 'square', gain: 0.08 }); break;
      case 'pickup': T({ f: 600, f2: 1200, dur: 0.09, gain: 0.15 }); T({ f: 900, f2: 1600, dur: 0.1, gain: 0.1, delay: 0.05 }); break;
      case 'loot': [523, 659, 784].forEach((f, i) => T({ f, dur: 0.15, type: 'triangle', gain: 0.12, delay: i * 0.06 })); N({ dur: 0.2, f: 2500, gain: 0.08 }); break;
      case 'craft': N({ dur: 0.07, f: 2500, q: 3, gain: 0.3 }); N({ dur: 0.07, f: 2200, q: 3, gain: 0.3, delay: 0.16 }); T({ f: 660, f2: 880, dur: 0.25, type: 'triangle', gain: 0.12, delay: 0.3 }); break;
      case 'build': N({ dur: 0.2, f: 300, type: 'lowpass', gain: 0.5 }); T({ f: 130, f2: 60, dur: 0.25, gain: 0.4 }); N({ dur: 0.08, f: 1800, q: 4, gain: 0.2, delay: 0.12 }); break;
      case 'break': N({ dur: 0.45, f: 900, f2: 300, q: 1, gain: 0.5 }); T({ f: 90, f2: 40, dur: 0.4, gain: 0.4 }); break;
      case 'chop': N({ dur: 0.09, f: 1300, q: 3, gain: 0.45 }); T({ f: 320, f2: 180, dur: 0.08, type: 'triangle', gain: 0.25 }); break;
      case 'mine': T({ f: 1900, f2: 1700, dur: 0.12, type: 'triangle', gain: 0.18 }); N({ dur: 0.06, f: 3500, q: 2, gain: 0.3 }); break;
      case 'pluck': N({ dur: 0.08, f: 3000, type: 'highpass', gain: 0.15 }); break;
      case 'treefall': N({ dur: 0.8, f: 600, f2: 150, q: 1, gain: 0.45, delay: 0.1 }); T({ f: 80, f2: 35, dur: 0.6, gain: 0.5, delay: 0.5 }); break;
      case 'swing': N({ dur: 0.2, f: 500, f2: 2600, q: 2.5, gain: 0.25 }); break;
      case 'swingLight': N({ dur: 0.12, f: 700, f2: 1800, q: 2, gain: 0.15 }); break;
      case 'hit': N({ dur: 0.12, f: 600, type: 'lowpass', gain: 0.5 }); T({ f: 160, f2: 70, dur: 0.12, gain: 0.35 }); break;
      case 'hitFlesh': N({ dur: 0.18, f: 400, q: 1.5, gain: 0.55 }); T({ f: 110, f2: 60, dur: 0.15, gain: 0.35 }); break;
      case 'hitArmor': T({ f: 1300, f2: 1100, dur: 0.06, type: 'square', gain: 0.12 }); T({ f: 2600, dur: 0.4, gain: 0.1 }); N({ dur: 0.1, f: 4000, q: 3, gain: 0.25 }); break;
      case 'critical': N({ dur: 0.25, f: 350, q: 1, gain: 0.7 }); T({ f: 420, f2: 160, dur: 0.3, type: 'sawtooth', gain: 0.15 }); T({ f: 1800, f2: 2400, dur: 0.35, gain: 0.08, delay: 0.05 }); N({ dur: 0.9, f: 3000, type: 'highpass', gain: 0.2, delay: 0.1 }); break;
      case 'hurt': T({ f: 320, f2: 140, dur: 0.22, type: 'sawtooth', gain: 0.12 }); N({ dur: 0.15, f: 500, gain: 0.3 }); break;
      case 'death': T({ f: 300, f2: 50, dur: 1.4, type: 'sawtooth', gain: 0.15 }); T({ f: 150, f2: 40, dur: 1.6, gain: 0.3 }); break;
      case 'jump': N({ dur: 0.08, f: 500, type: 'lowpass', gain: 0.15 }); break;
      case 'eat': for (let i = 0; i < 3; i++) N({ dur: 0.06, f: 800 + Math.random() * 600, q: 2, gain: 0.25, delay: i * 0.14 }); break;
      case 'drink': for (let i = 0; i < 4; i++) T({ f: 300 + Math.random() * 300, f2: 500 + Math.random() * 300, dur: 0.07, gain: 0.12, delay: i * 0.12 }); break;
      case 'heal': [523, 659, 784, 1047].forEach((f, i) => T({ f, dur: 0.25, gain: 0.08, delay: i * 0.07 })); break;
      case 'equip': T({ f: 1200, f2: 900, dur: 0.06, type: 'square', gain: 0.07 }); N({ dur: 0.1, f: 3000, q: 2, gain: 0.15, delay: 0.03 }); break;
      case 'grappleFire': N({ dur: 0.18, f: 1500, f2: 5000, q: 2, gain: 0.3 }); T({ f: 1600, f2: 400, dur: 0.18, type: 'square', gain: 0.05 }); break;
      case 'grappleHit': T({ f: 2200, dur: 0.05, type: 'square', gain: 0.1 }); N({ dur: 0.1, f: 1500, q: 3, gain: 0.3 }); break;
      case 'grappleRelease': T({ f: 700, f2: 1300, dur: 0.08, type: 'triangle', gain: 0.08 }); break;
      case 'dryfire': T({ f: 400, dur: 0.04, type: 'square', gain: 0.06 }); break;
      case 'burst': N({ dur: 0.4, f: 1800, f2: 900, q: 0.8, gain: 0.35 }); break;
      case 'throw': N({ dur: 0.15, f: 600, f2: 1600, q: 2, gain: 0.2 }); break;
      case 'smoke': N({ dur: 0.9, f: 1200, f2: 400, q: 0.6, gain: 0.3 }); break;
      case 'trap': T({ f: 1600, f2: 400, dur: 0.15, type: 'square', gain: 0.12 }); N({ dur: 0.2, f: 2000, q: 2, gain: 0.3 }); break;
      case 'door': T({ f: 180, f2: 240, dur: 0.4, type: 'sawtooth', gain: 0.05, vib: 20 }); N({ dur: 0.1, f: 400, type: 'lowpass', gain: 0.2, delay: 0.35 }); break;
      case 'page': N({ dur: 0.12, f: 4000, type: 'highpass', gain: 0.12 }); N({ dur: 0.1, f: 3500, type: 'highpass', gain: 0.1, delay: 0.15 }); break;
      case 'levelup': [523, 659, 784, 1047, 1319].forEach((f, i) => T({ f, dur: 0.35, type: 'triangle', gain: 0.12, delay: i * 0.09 })); break;
      case 'achievement': [784, 988, 1175].forEach((f, i) => T({ f, dur: 0.5, type: 'triangle', gain: 0.1, delay: i * 0.12 })); N({ dur: 0.8, f: 6000, type: 'highpass', gain: 0.05, delay: 0.3 }); break;
      case 'mission': T({ f: 220, dur: 0.9, type: 'sawtooth', gain: 0.07, a: 0.08 }); T({ f: 330, dur: 0.9, type: 'sawtooth', gain: 0.05, a: 0.08 }); T({ f: 294, dur: 1.2, type: 'sawtooth', gain: 0.06, a: 0.08, delay: 0.5 }); break;
      case 'missionComplete': [262, 330, 392, 523].forEach((f, i) => T({ f, dur: 1.4, type: 'triangle', gain: 0.1, a: 0.05, delay: i * 0.12 })); break;
      case 'objective': T({ f: 880, dur: 0.18, type: 'triangle', gain: 0.1 }); T({ f: 1320, dur: 0.3, type: 'triangle', gain: 0.1, delay: 0.12 }); break;
      case 'splash': N({ dur: 0.3, f: 1000, q: 0.8, gain: 0.2 }); break;
      case 'block': T({ f: 600, f2: 450, dur: 0.2, type: 'square', gain: 0.12 }); N({ dur: 0.15, f: 2500, q: 2, gain: 0.3 }); break;
      case 'whoosh': N({ dur: 1.2, f: 200, f2: 800, q: 1.2, gain: 0.35 }); break;
      case 'shatter': N({ dur: 0.6, f: 5000, type: 'highpass', gain: 0.35 }); for (let i = 0; i < 6; i++) T({ f: 1500 + Math.random() * 3000, dur: 0.3, gain: 0.05, delay: Math.random() * 0.2 }); break;
      default: break;
    }
  }
  footstep(surface, sprint) {
    if (!this.ctx) return;
    const g = sprint ? 0.16 : 0.1;
    if (surface === 'stone') { this.noise({ dur: 0.06, f: 2400, q: 1.5, gain: g }); this.tone({ f: 180, f2: 120, dur: 0.05, gain: g * 0.6 }); }
    else if (surface === 'wood') { this.noise({ dur: 0.07, f: 900, q: 2, gain: g }); this.tone({ f: 220, f2: 150, dur: 0.06, type: 'triangle', gain: g * 0.7 }); }
    else if (surface === 'sand') this.noise({ dur: 0.1, f: 2500, type: 'highpass', gain: g * 0.6 });
    else if (surface === 'water') this.noise({ dur: 0.18, f: 900, q: 1, gain: g * 1.2 });
    else this.noise({ dur: 0.08, f: 1400, q: 0.8, gain: g * 0.8, src: 'pink' });
  }
  colossalStep(pos, def) {
    const s = def.height / 13;
    this.tone({ f: 55 / Math.sqrt(s), f2: 28, dur: 0.5, gain: 0.55 * s, pos, ref: 20, maxD: 180 });
    this.noise({ dur: 0.35, f: 160, type: 'lowpass', gain: 0.4 * s, pos, ref: 20, maxD: 150, src: 'brown' });
  }
  colossalRoar(pos, def, intensity = 1, death = false) {
    const v = def.voice || 1;
    const dur = death ? 3 : 2.2;
    const base = 90 * v;
    this.tone({ f: base * 1.3, f2: death ? base * 0.4 : base * 0.8, dur, type: 'sawtooth', gain: 0.32 * intensity, a: 0.2, pos, ref: 40, maxD: 300, vib: 8 });
    this.tone({ f: base * 1.95, f2: base * 1.1, dur: dur * 0.9, type: 'sawtooth', gain: 0.16 * intensity, a: 0.25, pos, ref: 40, maxD: 300, vib: 12 });
    this.noise({ dur, f: 500 * v, f2: 250 * v, q: 1.5, gain: 0.45 * intensity, a: 0.2, pos, ref: 40, maxD: 300, src: 'pink' });
  }
  colossalGroan(pos, def) {
    const v = def.voice || 1;
    this.tone({ f: 70 * v, f2: 55 * v, dur: 1.6, type: 'sawtooth', gain: 0.18, a: 0.3, pos, ref: 25, maxD: 200, vib: 4 });
    this.noise({ dur: 1.4, f: 300 * v, q: 2, gain: 0.15, a: 0.3, pos, ref: 25, maxD: 200, src: 'pink' });
  }
  colossalGrunt(pos, def) {
    const v = def.voice || 1;
    this.tone({ f: 110 * v, f2: 70 * v, dur: 0.5, type: 'sawtooth', gain: 0.22, a: 0.05, pos, ref: 25, maxD: 160 });
  }
  colossalImpact(pos, def, mult = 1) {
    const s = (def.height || 13) / 13;
    this.tone({ f: 60, f2: 25, dur: 0.8, gain: 0.7 * mult, pos, ref: 25, maxD: 200 });
    this.noise({ dur: 0.7, f: 400, f2: 100, type: 'lowpass', gain: 0.6 * Math.min(1.5, s) * mult, pos, ref: 25, maxD: 200, src: 'brown' });
  }
  explosion(pos, size = 1) {
    this.tone({ f: 80, f2: 25, dur: 1.2 * size, gain: 0.8, pos, ref: 30, maxD: 300 });
    this.noise({ dur: 1.0 * size, f: 1200, f2: 120, type: 'lowpass', gain: 0.9, pos, ref: 30, maxD: 300 });
    this.noise({ dur: 0.3, f: 3000, type: 'highpass', gain: 0.3, pos, ref: 30, maxD: 300 });
  }
  thunder(dist) {
    if (!this.ctx) return;
    const g = Math.max(0.15, 1 - dist / 900);
    this.noise({ dur: 3, f: 300, f2: 60, type: 'lowpass', gain: 0.9 * g, a: 0.05, src: 'brown' });
    this.tone({ f: 50, f2: 30, dur: 2.5, gain: 0.4 * g });
  }
  flare(pos) {
    this.tone({ f: 1800, f2: 2400, dur: 2.5, type: 'square', gain: 0.06, pos, ref: 20, maxD: 200, vib: 80 });
    this.noise({ dur: 2.5, f: 3000, q: 2, gain: 0.2, pos, ref: 20, maxD: 200 });
  }

  // ------------------------------------------------ ambience
  loop(src, filters, bus = this.amb) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = this.buf[src]; s.loop = true;
    let node = s;
    for (const [type, f, q] of filters) { const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q || 0.7; node.connect(fl); node = fl; }
    const g = ctx.createGain(); g.gain.value = 0;
    node.connect(g).connect(bus);
    s.start(0, Math.random() * 2);
    return g;
  }
  startAmbience() {
    this.loops = {
      wind: this.loop('brown', [['lowpass', 500]]),
      rain: this.loop('white', [['highpass', 900], ['lowpass', 7000]]),
      water: this.loop('brown', [['bandpass', 700, 0.6]]),
      murmur: this.loop('pink', [['bandpass', 450, 1.2]]),
      cave: this.loop('brown', [['lowpass', 120]]),
      reel: this.loop('white', [['bandpass', 1100, 3]], this.sfx),
    };
    this.ambT = { bird: 2, cricket: 1, clink: 3 };
  }
  setReel(v) { if (this.loops) this.loops.reel.gain.setTargetAtTime(v * 0.12, this.ctx.currentTime, 0.05); }
  setTension(t) { this.tensionLevel = t; }

  update(dt, s, camera) {
    if (!this.ctx || !this.loops) return;
    camera.getWorldPosition(this.listener.pos);
    this.listener.right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    const t = this.ctx.currentTime, L = this.loops;
    const set = (g, v) => g.gain.setTargetAtTime(v, t, 0.6);
    const under = s.underground;
    set(L.wind, under ? 0 : 0.08 + s.altitude * 0.003 + s.cloud * 0.12 + s.speed * 0.006);
    set(L.rain, under ? 0 : s.rain * 0.22);
    set(L.water, under ? 0 : s.nearWater * 0.18);
    set(L.murmur, s.inHaven ? 0.1 : 0);
    set(L.cave, under ? 0.35 : 0);
    // birds & crickets & settlement clinks
    for (const k in this.ambT) this.ambT[k] -= dt;
    if (!under && s.day > 0.5 && s.rain < 0.3 && this.ambT.bird <= 0) {
      this.ambT.bird = 1 + Math.random() * (s.forest ? 2.5 : 6);
      const f = 2000 + Math.random() * 2500;
      const n = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) this.tone({ f, f2: f * (0.8 + Math.random() * 0.5), dur: 0.07, gain: 0.025, delay: i * 0.09, bus: this.amb });
    }
    if (!under && s.day < 0.3 && this.ambT.cricket <= 0) {
      this.ambT.cricket = 0.6 + Math.random() * 1.5;
      for (let i = 0; i < 6; i++) this.tone({ f: 4300, dur: 0.025, gain: 0.015, delay: i * 0.05, bus: this.amb });
    }
    if (s.inHaven && this.ambT.clink <= 0) {
      this.ambT.clink = 2 + Math.random() * 5;
      this.tone({ f: 1800 + Math.random() * 400, dur: 0.15, type: 'triangle', gain: 0.03, bus: this.amb });
      if (Math.random() < 0.3) this.tone({ f: 600, dur: 1.5, gain: 0.025, delay: 0.2, bus: this.amb });
    }
    this.updateMusic(dt);
  }

  updateMusic(dt) {
    const ctx = this.ctx;
    this.musicT -= dt;
    const chords = [[220, 261.6, 329.6], [174.6, 220, 261.6], [261.6, 329.6, 392], [196, 246.9, 293.7], [146.8, 174.6, 220], [164.8, 207.7, 246.9]];
    if (this.musicT <= 0) {
      this.musicT = 7;
      const ch = chords[this.chordIdx++ % chords.length];
      const t = ctx.currentTime;
      for (const f of ch) {
        for (const det of [-3, 3]) {
          const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f / 2; o.detune.value = det;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.045, t + 2.5); g.gain.linearRampToValueAtTime(0.0001, t + 8.5);
          const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
          o.connect(lp).connect(g); g.connect(this.music); g.connect(this.delay);
          o.start(t); o.stop(t + 9);
        }
      }
      if (Math.random() < 0.6) {
        const f = ch[Math.floor(Math.random() * 3)] * 2;
        for (let i = 0; i < 3; i++) this.tone({ f: f * [1, 1.5, 1.25][i], dur: 1.6, type: 'sine', gain: 0.03, a: 0.3, delay: 1 + i * 1.6, bus: this.delay });
      }
    }
    // tension drums
    const target = this.tensionLevel;
    this.tension += (target - this.tension) * Math.min(1, dt * 0.8);
    if (this.tension > 0.05) {
      this.beatT -= dt;
      const bpm = this.tensionLevel >= 2 ? 130 : 100;
      if (this.beatT <= 0) {
        this.beatT += 60 / bpm;
        this.beat = (this.beat || 0) + 1;
        const g = this.tension;
        const t = ctx.currentTime;
        const accent = this.beat % 4 === 0;
        const o = ctx.createOscillator(); o.type = 'sine';
        o.frequency.setValueAtTime(accent ? 90 : 70, t); o.frequency.exponentialRampToValueAtTime(35, t + 0.35);
        const gg = ctx.createGain(); this.env(gg, t, 0.005, (accent ? 0.5 : 0.3) * g, 0.4);
        o.connect(gg).connect(this.music); o.start(t); o.stop(t + 0.45);
        if (this.beat % 2 === 1) this.noise({ dur: 0.08, f: 3000, type: 'highpass', gain: 0.08 * g, bus: this.music });
        if (this.tensionLevel >= 2 && this.beat % 2 === 0) this.tone({ f: [220, 233, 196, 207][(this.beat / 2) % 4 | 0], dur: 0.25, type: 'sawtooth', gain: 0.05 * g, bus: this.music });
      }
    }
  }
}
