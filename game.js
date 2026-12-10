/*
  © 2026 مصطفي هاني شردي (Mustafa Hany Sherdy) — كل الحقوق محفوظة.
  هذا الملف مِلك صاحبه، ومحمي بملف LICENSE في جذر المستودع.
*/
/* ============================================================
   جري المترو — endless runner
   Pure canvas 2D, no assets, no network, no dependencies.
   ============================================================ */
(() => {
  'use strict';

  /* ---------------------------------------------------------- utils */
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const ri = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
  const hash = (n) => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const fmt = (n) => String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  const LS = {
    get(k, d) {
      try {
        const v = localStorage.getItem(k);
        return v === null ? d : JSON.parse(v);
      } catch (e) {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, JSON.stringify(v));
      } catch (e) {}
    },
  };

  /* ---------------------------------------------------------- audio */
  const Sfx = {
    ctx: null,
    master: null,
    muted: LS.get('metro.muted', false) === true,
    init() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch (e) {
        return;
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.55;
      this.master.connect(this.ctx.destination);
    },
    unlock() {
      this.init();
      const c = this.ctx;
      if (!c) return;
      if (c.state !== 'running') {
        try {
          const pr = c.resume();
          if (pr && pr.catch) pr.catch(() => {});
        } catch (e) {}
      }
      // iOS keeps the audio hardware asleep until a buffer has actually played
      // inside the gesture, so play one silent sample the first time
      if (!this._primed) {
        try {
          const b = c.createBuffer(1, 1, c.sampleRate || 44100);
          const src = c.createBufferSource();
          src.buffer = b;
          src.connect(c.destination);
          src.start(0);
          this._primed = true;
        } catch (e) {}
      }
    },
    // called on every later interaction and when the page comes back; it never
    // creates the context itself, because only a real gesture may do that
    wake() {
      if (!this.ctx) return;
      if (this.ctx.state !== 'running') {
        try {
          const pr = this.ctx.resume();
          if (pr && pr.catch) pr.catch(() => {});
        } catch (e) {}
      }
    },
    setMuted(m) {
      this.muted = !!m;
      LS.set('metro.muted', this.muted);
      if (this.master) this.master.gain.value = this.muted ? 0 : 0.55;
    },
    tone(freq, dur, o) {
      o = o || {};
      if (!this.ctx || this.muted) return;
      if (this.ctx.state !== 'running') {
        try {
          const pr = this.ctx.resume();
          if (pr && pr.catch) pr.catch(() => {});
        } catch (e) {}
      }
      const t0 = this.ctx.currentTime + (o.delay || 0);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur);
      const peak = o.gain == null ? 0.22 : o.gain;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    },
    noise(dur, o) {
      o = o || {};
      if (!this.ctx || this.muted) return;
      if (this.ctx.state !== 'running') {
        try {
          const pr = this.ctx.resume();
          if (pr && pr.catch) pr.catch(() => {});
        } catch (e) {}
      }
      const t0 = this.ctx.currentTime + (o.delay || 0);
      const sr = this.ctx.sampleRate;
      const n = Math.max(1, Math.floor(sr * dur));
      const buf = this.ctx.createBuffer(1, n, sr);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = o.q || 1;
      bp.frequency.setValueAtTime(o.f0 || 1200, t0);
      bp.frequency.exponentialRampToValueAtTime(Math.max(40, o.f1 || 400), t0 + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(o.gain || 0.2, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.master);
      src.start(t0);
      src.stop(t0 + dur + 0.03);
    },
    coin() {
      if (!this.ctx || this.muted) return;
      // a tight metallic stab at 1.25 kHz with a fifth above it, gone in about 60 ms,
      // the same shape as the pickup tick in the reference recording
      const now = this.ctx.currentTime;
      if (now - (this._lastCoin == null ? -9 : this._lastCoin) > 1.0) this._coinN = 0;
      else this._coinN = Math.min((this._coinN || 0) + 1, 3);
      this._lastCoin = now;
      const semi = Math.pow(2, (this._coinN || 0) / 12);
      this.tone(1250 * semi, 0.075, { type: 'triangle', gain: 0.2 });
      this.tone(1867 * semi, 0.06, { type: 'triangle', gain: 0.1, delay: 0.002 });
      this.tone(2500 * semi, 0.045, { type: 'sine', gain: 0.05, delay: 0.004 });
    },
    jump() {
      this.tone(430, 0.07, { type: 'sine', gain: 0.1, to: 880 });
      this.noise(0.07, { gain: 0.05, f0: 700, f1: 2400, q: 1.1 });
    },
    land() {
      this.tone(430, 0.09, { type: 'sine', gain: 0.15, to: 260 });
      this.noise(0.06, { gain: 0.05, f0: 420, f1: 140 });
    },
    slide() {
      this.noise(0.18, { gain: 0.07, f0: 1900, f1: 380, q: 0.8 });
    },
    lane() {
      this.tone(1250, 0.035, { type: 'triangle', gain: 0.05 });
    },
    crash() {
      // low body plus a short bright crack: heavy, but over in a third of a second
      this.tone(148, 0.3, { type: 'sawtooth', gain: 0.2, to: 40 });
      this.tone(72, 0.26, { type: 'sine', gain: 0.24, to: 36 });
      this.tone(430, 0.16, { type: 'sine', gain: 0.14, to: 180 });
      this.noise(0.3, { gain: 0.26, f0: 1400, f1: 60, q: 0.6 });
      this.noise(0.09, { gain: 0.18, f0: 3200, f1: 1100, q: 1.2 });
      this.tone(1867, 0.09, { type: 'triangle', gain: 0.07, to: 900 });
    },
    revive() {
      [625, 834, 1250, 1668].forEach((f, i) =>
        this.tone(f, 0.14, { type: 'triangle', gain: 0.12, delay: i * 0.055 })
      );
      this.noise(0.3, { gain: 0.09, f0: 400, f1: 2600, q: 0.8 });
    },
    fanfare() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
        this.tone(f, 0.2, { type: 'triangle', gain: 0.13, delay: i * 0.085 })
      );
    },
    power(kind) {
      // four tight ticks climbing, in a different key per power-up, same voice as the coin
      const root = kind === 'fly' ? 1250 : kind === 'magnet' ? 834 : kind === 'shield' ? 1000 : 1480;
      [1, 1.25, 1.5, 2].forEach((m, i) =>
        this.tone(root * m, 0.07, { type: 'triangle', gain: 0.1, delay: i * 0.045 })
      );
      this.tone(root * 1.5, 0.1, { type: 'sine', gain: 0.05, delay: 0.19 });
    },
    puEnd() {
      this.tone(1250, 0.06, { type: 'triangle', gain: 0.06, to: 834 });
      this.tone(625, 0.09, { type: 'sine', gain: 0.05, to: 415, delay: 0.05 });
    },
    block() {
      // the shield soaking a hit: metallic clang, no crash
      this.tone(1867, 0.1, { type: 'triangle', gain: 0.09, to: 1250 });
      this.tone(1250, 0.13, { type: 'square', gain: 0.05, to: 834 });
      this.noise(0.1, { gain: 0.07, f0: 2600, f1: 900, q: 1.2 });
    },
  };

  // iOS Safari only starts audio inside a real gesture, so wake it on the first
  // touch or click anywhere on the page, then keep it awake on every later one
  const wakeAudio = () => Sfx.unlock();
  ['touchstart', 'touchend', 'pointerdown', 'mousedown', 'click', 'keydown'].forEach((ev) =>
    document.addEventListener(ev, wakeAudio, { capture: true, passive: true })
  );
  const keepAudio = () => Sfx.wake();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) keepAudio();
  });
  window.addEventListener('pageshow', keepAudio);
  window.addEventListener('focus', keepAudio);

  /* ----------------------------------------------------- canvas/view */
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', { alpha: false });

  const view = { w: 0, h: 0, dpr: 1, focal: 0, horizon: 0, cx: 0 };
  const CAM_H = 4.35;
  const CAM_BACK = 5.2;
  const LANE_W = 1.75;
  const TRACK_HALF = 4.3;
  const FAR = 150;

  let perfQuality = 1;
  const glowSprites = {};

  function makeGlow(c0, c1, c2) {
    const size = 96;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grd.addColorStop(0, c0);
    grd.addColorStop(0.32, c1);
    grd.addColorStop(1, c2);
    g.fillStyle = grd;
    g.fillRect(0, 0, size, size);
    return c;
  }

  function buildGlows() {
    glowSprites.warm = makeGlow('rgba(255,232,190,0.95)', 'rgba(255,198,128,0.38)', 'rgba(255,190,120,0)');
    glowSprites.gold = makeGlow('rgba(255,214,120,0.55)', 'rgba(255,196,90,0.16)', 'rgba(255,196,90,0)');
    glowSprites.red = makeGlow('rgba(255,90,70,0.75)', 'rgba(255,70,60,0.24)', 'rgba(255,70,60,0)');
  }

  function drawGlow(kind, x, y, r, alpha) {
    const sp = glowSprites[kind];
    if (!sp) return;
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.drawImage(sp, x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 1;
  }

  function resize() {
    const w = Math.max(1, Math.round(window.innerWidth));
    const h = Math.max(1, Math.round(window.innerHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * perfQuality;
    view.w = w;
    view.h = h;
    view.dpr = dpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    view.cx = w / 2;
    view.focal = Math.min(w * 0.96, h * 0.68);
    view.horizon = Math.round(h * 0.355);
    skyCache.clear();
    buildGlows();
    buildShades();
  }

  function proj(x, y, z) {
    const d = z + CAM_BACK;
    const s = view.focal / (d < 0.55 ? 0.55 : d);
    return {
      x: view.cx + (x - cam.x) * s,
      y: view.horizon + (CAM_H - y) * s,
      s: s,
      d: d,
    };
  }

  /* ---------------------------------------------------- environments */
  const ENVS = [
    {
      id: 'sunset',
      name: 'الغروب',
      skyTop: '#070a18',
      skyMid: '#3a2352',
      skyLow: '#c05b46',
      skyGlow: '#f0a05a',
      stars: 0.55,
      moon: 0.9,
      sun: 0,
      sunY: 0.5,
      far: '#181d3d',
      near: '#0d1128',
      win: 0.3,
      groundFar: '#343b58',
      bed: '#2b3350',
      wall: '#232a42',
      wallTop: '#333d59',
      pillar: '#3b4563',
      cityTop: '#252d4b',
      cityFront: '#1b2237',
      citySide: '#131829',
      sleeper: '#39415c',
      rail: '#4b5573',
      railTop: '#b6c6e2',
      tint: '#ff8a4a',
      tintA: 0.04,
      fog: 0.35,
      rain: 0,
      lamp: 1,
      style: 'towers',
    },
    {
      id: 'night',
      name: 'الليل',
      skyTop: '#04060f',
      skyMid: '#0a1030',
      skyLow: '#18274c',
      skyGlow: '#2b3f6b',
      stars: 1,
      moon: 1,
      sun: 0,
      sunY: 0.5,
      far: '#0c1330',
      near: '#060a17',
      win: 0.85,
      groundFar: '#1d2337',
      bed: '#191e2e',
      wall: '#131829',
      wallTop: '#20273c',
      pillar: '#252c40',
      cityTop: '#161d33',
      cityFront: '#101524',
      citySide: '#090d18',
      sleeper: '#242a3c',
      rail: '#39415c',
      railTop: '#93a6c8',
      tint: '#20305e',
      tintA: 0.12,
      fog: 0.3,
      rain: 0,
      lamp: 1,
      style: 'dense',
    },
    {
      id: 'dawn',
      name: 'الفجر',
      skyTop: '#1b2148',
      skyMid: '#6b4a7a',
      skyLow: '#f0a58c',
      skyGlow: '#ffd2ab',
      stars: 0.22,
      moon: 0,
      sun: 0.85,
      sunY: 0.66,
      far: '#3a3458',
      near: '#241f3d',
      win: 0.35,
      groundFar: '#585a74',
      bed: '#474459',
      wall: '#3a3450',
      wallTop: '#514a63',
      pillar: '#463f5c',
      cityTop: '#443c5c',
      cityFront: '#332c4a',
      citySide: '#221d36',
      sleeper: '#4f4a63',
      rail: '#6f6885',
      railTop: '#dcd4e6',
      tint: '#ffb08a',
      tintA: 0.05,
      fog: 0.55,
      rain: 0,
      lamp: 0.55,
      style: 'lowrise',
    },
    {
      id: 'day',
      name: 'النهار',
      skyTop: '#2f6fc4',
      skyMid: '#79aee2',
      skyLow: '#cfe3f5',
      skyGlow: '#eef6ff',
      stars: 0,
      moon: 0,
      sun: 1,
      sunY: 0.2,
      far: '#a3b7cd',
      near: '#7e91a8',
      win: 0.04,
      groundFar: '#7d8798',
      bed: '#646d80',
      wall: '#9aa4b4',
      wallTop: '#c2ccda',
      pillar: '#8f99aa',
      cityTop: '#c3d1e2',
      cityFront: '#a7b6c8',
      citySide: '#8b9aad',
      sleeper: '#525b6f',
      rail: '#6d7688',
      railTop: '#ffffff',
      tint: '#d8ecff',
      tintA: 0.0,
      fog: 0.42,
      rain: 0,
      lamp: 0.12,
      style: 'towers',
    },
    {
      id: 'rain',
      name: 'المطر',
      skyTop: '#0e141d',
      skyMid: '#242f3d',
      skyLow: '#485565',
      skyGlow: '#68757f',
      stars: 0,
      moon: 0,
      sun: 0,
      sunY: 0.5,
      far: '#28313e',
      near: '#1a2130',
      win: 0.4,
      groundFar: '#3b4451',
      bed: '#2e3641',
      wall: '#252d39',
      wallTop: '#343d4a',
      pillar: '#2d3643',
      cityTop: '#2d3642',
      cityFront: '#232b36',
      citySide: '#171d25',
      sleeper: '#333c49',
      rail: '#4b5664',
      railTop: '#adbac8',
      tint: '#5f7a95',
      tintA: 0.16,
      fog: 0.7,
      rain: 1,
      lamp: 0.9,
      style: 'industrial',
    },
    {
      id: 'fog',
      name: 'الضباب',
      skyTop: '#4d5768',
      skyMid: '#7f8b9c',
      skyLow: '#b9c4d0',
      skyGlow: '#dbe3ea',
      stars: 0,
      moon: 0,
      sun: 0.45,
      sunY: 0.36,
      far: '#8e9aa8',
      near: '#77838f',
      win: 0.12,
      groundFar: '#7d8794',
      bed: '#717b88',
      wall: '#5f6874',
      wallTop: '#7a848f',
      pillar: '#6a737f',
      cityTop: '#8c97a4',
      cityFront: '#78828f',
      citySide: '#606975',
      sleeper: '#626a76',
      rail: '#808a97',
      railTop: '#d8e0e8',
      tint: '#c9d6e2',
      tintA: 0.18,
      fog: 1,
      rain: 0,
      lamp: 0.35,
      style: 'lowrise',
    },
    {
      id: 'paris',
      name: 'باريس',
      skyTop: '#101632',
      skyMid: '#3b2a5a',
      skyLow: '#a05a72',
      skyGlow: '#f0a06a',
      stars: 0.35,
      moon: 0.3,
      sun: 0,
      sunY: 0.5,
      far: '#2a2440',
      near: '#191430',
      win: 0.34,
      groundFar: '#3a3552',
      bed: '#2d2a45',
      wall: '#272440',
      wallTop: '#3a3559',
      pillar: '#332e4e',
      cityTop: '#2c2748',
      cityFront: '#221e3c',
      citySide: '#171430',
      sleeper: '#2e2a48',
      rail: '#4a4468',
      railTop: '#cfc6e8',
      tint: '#ffd0b0',
      tintA: 0.05,
      fog: 0.26,
      rain: 0,
      lamp: 0.6,
      style: 'haussmann',
      landmark: '#332a4e',
      landmarkLit: '#ffd07a',
    },
    {
      id: 'giza',
      name: 'الأهرامات',
      skyTop: '#1b1a3a',
      skyMid: '#5c3b52',
      skyLow: '#d9803f',
      skyGlow: '#ffcf8a',
      stars: 0.16,
      moon: 0,
      sun: 1,
      sunY: 0.34,
      far: '#4a3242',
      near: '#2e2130',
      win: 0.16,
      groundFar: '#8a6a4a',
      bed: '#6f5438',
      wall: '#7a5c40',
      wallTop: '#9a7a56',
      pillar: '#6a4f36',
      cityTop: '#6a4a3c',
      cityFront: '#543a30',
      citySide: '#3d2a24',
      sleeper: '#4a3828',
      rail: '#8a7050',
      railTop: '#ffe0b0',
      tint: '#ffd9a0',
      tintA: 0.1,
      fog: 0.34,
      rain: 0,
      lamp: 0.16,
      style: 'dunes',
      landmark: '#3a2a34',
      landmarkLit: '#ffca7a',
    },
    {
      id: 'london',
      name: 'لندن',
      skyTop: '#060a18',
      skyMid: '#16203a',
      skyLow: '#2e3d5c',
      skyGlow: '#54637f',
      stars: 0.5,
      moon: 0.5,
      sun: 0,
      sunY: 0.5,
      far: '#1c2438',
      near: '#111827',
      win: 0.5,
      groundFar: '#2a3245',
      bed: '#232a3a',
      wall: '#1e2434',
      wallTop: '#2b3346',
      pillar: '#252c3e',
      cityTop: '#242c40',
      cityFront: '#1a2132',
      citySide: '#101625',
      sleeper: '#2a3245',
      rail: '#455066',
      railTop: '#c8d4e8',
      tint: '#8fa8c8',
      tintA: 0.06,
      fog: 0.3,
      rain: 0.08,
      lamp: 0.9,
      style: 'dense',
      landmark: '#39455f',
      landmarkLit: '#ffd27a',
    },
    {
      id: 'dubai',
      name: 'دبي',
      skyTop: '#0a0e24',
      skyMid: '#2a2050',
      skyLow: '#7a3f6a',
      skyGlow: '#e08a6a',
      stars: 0.4,
      moon: 0.25,
      sun: 0,
      sunY: 0.5,
      far: '#1e2038',
      near: '#121426',
      win: 0.45,
      groundFar: '#2e3048',
      bed: '#252740',
      wall: '#20223a',
      wallTop: '#2e3150',
      pillar: '#272a44',
      cityTop: '#282c46',
      cityFront: '#1e2136',
      citySide: '#141628',
      sleeper: '#2a2e46',
      rail: '#4a4f6c',
      railTop: '#d6dcf0',
      tint: '#ffd0b8',
      tintA: 0.05,
      fog: 0.24,
      rain: 0,
      lamp: 0.7,
      style: 'towers',
      landmark: '#3d4566',
      landmarkLit: '#bfe8ff',
    },
  ];

  const PAL_KEYS = [
    'groundFar', 'bed', 'wall', 'wallTop', 'pillar',
    'cityTop', 'cityFront', 'citySide', 'sleeper', 'rail', 'railTop', 'tint', 'skyGlow',
  ];

  const env = { prev: 0, cur: 0, t: 1, index: 0 };
  let cityChipT = 0;

  function announceCity(i) {
    const el = document.getElementById('cityName');
    const chip = document.getElementById('cityChip');
    if (!el || !chip) return;
    el.textContent = ENVS[i].name || '';
    chip.classList.add('show');
    cityChipT = 3.2;
  }

  function hideCity() {
    const chip = document.getElementById('cityChip');
    if (chip) chip.classList.remove('show');
    cityChipT = 0;
  }

  function hexArr(hex) {
    const h = hex.replace('#', '');
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16),
    ];
  }

  for (let i = 0; i < ENVS.length; i++) {
    const e = ENVS[i];
    e.arr = {};
    for (let k = 0; k < PAL_KEYS.length; k++) e.arr[PAL_KEYS[k]] = hexArr(e[PAL_KEYS[k]]);
  }

  function mixRgb(a, b, t) {
    return (
      'rgb(' +
      Math.round(a[0] + (b[0] - a[0]) * t) + ',' +
      Math.round(a[1] + (b[1] - a[1]) * t) + ',' +
      Math.round(a[2] + (b[2] - a[2]) * t) + ')'
    );
  }

  let pal = null;
  function currentPalette() {
    const A = ENVS[env.prev];
    const B = ENVS[env.cur];
    const t = env.t;
    const p = {};
    for (let k = 0; k < PAL_KEYS.length; k++) {
      const key = PAL_KEYS[k];
      p[key] = t >= 0.999 ? B[key] : t <= 0.001 ? A[key] : mixRgb(A.arr[key], B.arr[key], t);
    }
    p.fog = lerp(A.fog, B.fog, t);
    p.rain = lerp(A.rain, B.rain, t);
    p.tintA = lerp(A.tintA, B.tintA, t);
    p.lamp = lerp(A.lamp, B.lamp, t);
    p.style = t < 0.5 ? A.style : B.style;
    p.groundNear = t >= 0.999 ? A.groundFar : p.groundFar;
    return p;
  }

  function startEnv(i, instant) {
    if (instant) {
      env.prev = i;
      env.cur = i;
      env.t = 1;
      env.index = i;
      pal = currentPalette();
      return;
    }
    env.prev = env.cur;
    env.cur = i;
    env.t = 0;
  }

  const ENV_EVERY = 200;
  const ENV_FADE = 3.4;
  let nextEnvDist = ENV_EVERY;

  const CITY_CYCLE = ['paris', 'giza', 'london', 'dubai'];
  const ENV_WALK = ['paris', 'sunset', 'giza', 'night', 'london', 'rain', 'dubai', 'fog', 'dawn', 'day'];

  // Each run opens in the next city of the cycle, so two runs in a row never look the same.
  // cityIdx is the city the current run (or the menu behind it) is playing; peekCity only looks.
  let cityIdx = -1;

  function peekCity() {
    const n = CITY_CYCLE.length;
    const last = LS.get('metro.city', -1);
    return typeof last === 'number' && last >= 0 && last < n ? (last + 1) % n : 0;
  }

  function cityEnvIndex(k) {
    const i = ENVS.findIndex((e) => e.id === CITY_CYCLE[k]);
    return i < 0 ? 0 : i;
  }

  function envReset() {
    if (cityIdx < 0) cityIdx = peekCity();
    startEnv(cityEnvIndex(cityIdx), true);
    nextEnvDist = ENV_EVERY;
    announceCity(env.cur);
  }

  function updateEnv(dt) {
    if (env.t < 1) {
      env.t = Math.min(1, env.t + dt / ENV_FADE);
      if (env.t >= 1) {
        env.prev = env.cur;
        // the sky is fully this place now, so the pill can name it
        announceCity(env.cur);
      }
    }
    if (G.dist >= nextEnvDist) {
      nextEnvDist = G.dist + ENV_EVERY + rand(-25, 25);
      // walk a fixed route so a city is always followed by a different mood and city
      const wi = ENV_WALK.indexOf(ENVS[env.cur].id);
      const nid = ENV_WALK[(wi + 1) % ENV_WALK.length];
      const ni = ENVS.findIndex((e) => e.id === nid);
      startEnv(ni < 0 ? (env.cur + 1) % ENVS.length : ni, false);
      // the two skylines are cross-fading, so no name is true right now
      hideCity();
    }
  }

  /* ------------------------------------------------------------ sky */
  const skyCache = new Map();

  function skyFor(e) {
    const key = e.id + '|' + view.w + 'x' + view.h;
    let c = skyCache.get(key);
    if (c) {
      skyCache.delete(key);
      skyCache.set(key, c);
      return c;
    }
    c = buildSkyCanvas(e);
    skyCache.set(key, c);
    while (skyCache.size > 3) skyCache.delete(skyCache.keys().next().value);
    return c;
  }

  function buildSkyCanvas(e) {
    const w = view.w;
    const hz = view.horizon;
    const c = document.createElement('canvas');
    c.width = Math.max(1, w);
    c.height = Math.max(1, Math.round(hz + 2));
    const g = c.getContext('2d');

    const grd = g.createLinearGradient(0, 0, 0, hz);
    grd.addColorStop(0, e.skyTop);
    grd.addColorStop(0.42, e.skyMid);
    grd.addColorStop(0.78, e.skyLow);
    grd.addColorStop(1, e.skyGlow);
    g.fillStyle = grd;
    g.fillRect(0, 0, w, hz + 2);

    // stars
    if (e.stars > 0.02) {
      for (let i = 0; i < 90; i++) {
        const sx = hash(i * 3.1) * w;
        const sy = hash(i * 7.7) * hz * 0.6;
        const a = (0.15 + hash(i * 11.3) * 0.65) * e.stars;
        const r = 0.5 + hash(i * 5.5) * 0.9;
        g.globalAlpha = a;
        g.fillStyle = '#dfe8ff';
        g.beginPath();
        g.arc(sx, sy, r, 0, TAU);
        g.fill();
      }
      g.globalAlpha = 1;
    }

    // sun
    if (e.sun > 0.02) {
      const sx = w * 0.5;
      const sy = hz * 0.28;
      const sr = Math.max(13, w * 0.045);
      const glow = g.createRadialGradient(sx, sy, sr * 0.5, sx, sy, sr * 6);
      glow.addColorStop(0, 'rgba(255,248,226,' + 0.42 * e.sun + ')');
      glow.addColorStop(0.45, 'rgba(255,236,196,' + 0.14 * e.sun + ')');
      glow.addColorStop(1, 'rgba(255,236,196,0)');
      g.fillStyle = glow;
      g.fillRect(sx - sr * 6, sy - sr * 6, sr * 12, sr * 12);
      g.fillStyle = 'rgba(255,253,245,' + (0.55 + 0.45 * e.sun) + ')';
      g.beginPath();
      g.arc(sx, sy, sr, 0, TAU);
      g.fill();
    }

    // moon
    if (e.moon > 0.02) {
      const mx = w * 0.5;
      const my = hz * 0.28;
      const mr = Math.max(11, w * 0.036);
      const glow = g.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 4.2);
      glow.addColorStop(0, 'rgba(255,246,224,' + 0.34 * e.moon + ')');
      glow.addColorStop(0.4, 'rgba(255,232,190,' + 0.11 * e.moon + ')');
      glow.addColorStop(1, 'rgba(255,232,190,0)');
      g.fillStyle = glow;
      g.fillRect(mx - mr * 4.2, my - mr * 4.2, mr * 8.4, mr * 8.4);
      g.globalAlpha = e.moon;
      const mg = g.createRadialGradient(mx - mr * 0.3, my - mr * 0.35, mr * 0.2, mx, my, mr);
      mg.addColorStop(0, '#fffdf4');
      mg.addColorStop(1, '#f2ddb4');
      g.fillStyle = mg;
      g.beginPath();
      g.arc(mx, my, mr, 0, TAU);
      g.fill();
      g.globalAlpha = 1;
    }

    drawSkyline(g, w, hz, 0.9, e.far, 0, 0, e.style, 0);
    if (e.landmark) drawLandmark(g, w, hz, e);
    drawSkyline(g, w, hz, 1.35, e.near, 1, 1, e.style, e.win);

    return c;
  }

  /* --------- landmark silhouettes: the thing that names the city --------- */
  function drawLandmark(g, w, hz, e) {
    const col = e.landmark || e.near;
    const lit = e.landmarkLit || '#ffd27a';
    const litA = 0.35 + 0.55 * (e.lamp || 0);
    g.save();

    if (e.id === 'paris') {
      // Eiffel Tower, centred, with its arch
      const cx = w * 0.5;
      const H = hz * 0.75;
      const W = w * 0.245;
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(cx - W * 0.5, hz + 2);
      g.quadraticCurveTo(cx - W * 0.3, hz - H * 0.34, cx - W * 0.115, hz - H * 0.6);
      g.quadraticCurveTo(cx - W * 0.072, hz - H * 0.8, cx - W * 0.036, hz - H * 0.94);
      g.lineTo(cx - W * 0.012, hz - H);
      g.lineTo(cx + W * 0.012, hz - H);
      g.lineTo(cx + W * 0.036, hz - H * 0.94);
      g.quadraticCurveTo(cx + W * 0.072, hz - H * 0.8, cx + W * 0.115, hz - H * 0.6);
      g.quadraticCurveTo(cx + W * 0.3, hz - H * 0.34, cx + W * 0.5, hz + 2);
      g.lineTo(cx + W * 0.29, hz + 2);
      g.quadraticCurveTo(cx + W * 0.15, hz - H * 0.22, cx + W * 0.1, hz - H * 0.44);
      g.quadraticCurveTo(cx, hz - H * 0.54, cx - W * 0.1, hz - H * 0.44);
      g.quadraticCurveTo(cx - W * 0.15, hz - H * 0.22, cx - W * 0.29, hz + 2);
      g.closePath();
      g.fill();
      // the two decks
      g.fillRect(cx - W * 0.155, hz - H * 0.61, W * 0.31, Math.max(2, H * 0.018));
      g.fillRect(cx - W * 0.085, hz - H * 0.79, W * 0.17, Math.max(1.6, H * 0.014));
      // warm rim light up both legs
      g.strokeStyle = lit;
      g.globalAlpha = 0.22 + 0.42 * litA;
      g.lineWidth = Math.max(1, w * 0.0035);
      g.beginPath();
      g.moveTo(cx - W * 0.5, hz + 2);
      g.quadraticCurveTo(cx - W * 0.3, hz - H * 0.34, cx - W * 0.115, hz - H * 0.6);
      g.quadraticCurveTo(cx - W * 0.072, hz - H * 0.8, cx - W * 0.012, hz - H);
      g.moveTo(cx + W * 0.5, hz + 2);
      g.quadraticCurveTo(cx + W * 0.3, hz - H * 0.34, cx + W * 0.115, hz - H * 0.6);
      g.quadraticCurveTo(cx + W * 0.072, hz - H * 0.8, cx + W * 0.012, hz - H);
      g.stroke();
      g.globalAlpha = 1;
      g.fillStyle = lit;
      g.globalAlpha = 0.55 + 0.4 * litA;
      g.beginPath();
      g.arc(cx, hz - H * 0.995, Math.max(1.6, w * 0.006), 0, TAU);
      g.fill();
      g.globalAlpha = 1;
    } else if (e.id === 'giza') {
      // three pyramids on the sand
      const pyr = (ax, halfW, Hh, shift) => {
        g.fillStyle = col;
        g.beginPath();
        g.moveTo(ax - halfW, hz + 2);
        g.lineTo(ax, hz - Hh);
        g.lineTo(ax + halfW, hz + 2);
        g.closePath();
        g.fill();
        // sunlit face
        g.fillStyle = lit;
        g.globalAlpha = 0.16 + 0.1 * litA;
        g.beginPath();
        g.moveTo(ax, hz - Hh);
        g.lineTo(ax + halfW, hz + 2);
        g.lineTo(ax + halfW * 0.06 + shift, hz + 2);
        g.closePath();
        g.fill();
        g.globalAlpha = 1;
      };
      pyr(w * 0.34, w * 0.235, hz * 0.52, 0);
      pyr(w * 0.72, w * 0.15, hz * 0.36, 0);
      pyr(w * 0.12, w * 0.085, hz * 0.22, 0);
    } else if (e.id === 'london') {
      // Big Ben
      const bx = w * 0.3;
      const bw = Math.max(10, w * 0.072);
      const bh = hz * 0.56;
      g.fillStyle = col;
      g.fillRect(bx - bw * 0.5, hz - bh, bw, bh + 2);
      // clock stage
      g.fillRect(bx - bw * 0.62, hz - bh - hz * 0.1, bw * 1.24, hz * 0.1);
      // spire
      g.beginPath();
      g.moveTo(bx - bw * 0.62, hz - bh - hz * 0.1);
      g.lineTo(bx, hz - bh - hz * 0.26);
      g.lineTo(bx + bw * 0.62, hz - bh - hz * 0.1);
      g.closePath();
      g.fill();
      g.fillRect(bx - 1.2, hz - bh - hz * 0.3, 2.4, hz * 0.05);
      // clock face
      const cy = hz - bh - hz * 0.05;
      const cr = Math.max(3.2, bw * 0.3);
      g.fillStyle = lit;
      g.globalAlpha = 0.5 + 0.45 * litA;
      g.beginPath();
      g.arc(bx, cy, cr, 0, TAU);
      g.fill();
      g.globalAlpha = 1;
      g.strokeStyle = col;
      g.lineWidth = Math.max(1, cr * 0.22);
      g.beginPath();
      g.moveTo(bx, cy);
      g.lineTo(bx, cy - cr * 0.62);
      g.moveTo(bx, cy);
      g.lineTo(bx + cr * 0.46, cy + cr * 0.2);
      g.stroke();
      // London Eye
      const ex = w * 0.72;
      const ey = hz - hz * 0.34;
      const er = Math.max(16, w * 0.155);
      g.strokeStyle = col;
      g.lineWidth = Math.max(2.4, w * 0.011);
      g.beginPath();
      g.arc(ex, ey, er, 0, TAU);
      g.stroke();
      g.lineWidth = Math.max(1, w * 0.004);
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        g.moveTo(ex, ey);
        g.lineTo(ex + Math.cos(a) * er, ey + Math.sin(a) * er);
      }
      g.stroke();
      // capsules
      g.fillStyle = lit;
      g.globalAlpha = 0.35 + 0.4 * litA;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        g.beginPath();
        g.arc(ex + Math.cos(a) * er, ey + Math.sin(a) * er, Math.max(1.1, er * 0.055), 0, TAU);
        g.fill();
      }
      g.globalAlpha = 1;
      // legs
      g.strokeStyle = col;
      g.lineWidth = Math.max(2, w * 0.008);
      g.beginPath();
      g.moveTo(ex - er * 0.42, hz + 2);
      g.lineTo(ex, ey);
      g.lineTo(ex + er * 0.42, hz + 2);
      g.stroke();
    } else if (e.id === 'dubai') {
      // Burj Khalifa: stepped spire
      const cx = w * 0.54;
      const H = hz * 0.9;
      const steps = [
        [0.088, 0.34],
        [0.066, 0.55],
        [0.048, 0.72],
        [0.03, 0.87],
        [0.016, 0.96],
      ];
      g.fillStyle = col;
      for (let i = 0; i < steps.length; i++) {
        const halfW = w * steps[i][0];
        const topY = hz - H * steps[i][1];
        const botY = i === 0 ? hz + 2 : hz - H * steps[i - 1][1];
        g.fillRect(cx - halfW, topY, halfW * 2, botY - topY);
      }
      // needle spire
      g.fillRect(cx - 1.1, hz - H * 1.0, 2.2, H * 0.1);
      // lit bands up the shaft
      g.fillStyle = lit;
      g.globalAlpha = 0.18 + 0.26 * litA;
      for (let i = 0; i < 22; i++) {
        const h2 = hash(i * 4.7);
        const yy = hz - H * (0.1 + h2 * 0.74);
        const ww = w * (0.062 - 0.042 * h2);
        if (hash(i * 9.3) > 0.4) g.fillRect(cx - ww, yy, ww * 2, 1.5);
      }
      // beacon at the tip
      const by = hz - H * 1.0;
      const bg2 = g.createRadialGradient(cx, by, 0.5, cx, by, Math.max(9, w * 0.05));
      bg2.addColorStop(0, 'rgba(191,232,255,' + (0.55 + 0.35 * litA).toFixed(3) + ')');
      bg2.addColorStop(1, 'rgba(191,232,255,0)');
      g.globalAlpha = 1;
      g.fillStyle = bg2;
      g.fillRect(cx - w * 0.05, by - w * 0.05, w * 0.1, w * 0.1);
      g.fillStyle = '#eaf8ff';
      g.beginPath();
      g.arc(cx, by, Math.max(1.3, w * 0.0045), 0, TAU);
      g.fill();
      g.globalAlpha = 1;
    }

    g.restore();
  }

  function drawSkyline(g, w, hz, scale, color, seedOff, winLayer, style, winAlpha) {
    const prof = {
      towers: [0.045, 0.075, 0.1, 0.34],
      dense: [0.03, 0.045, 0.13, 0.38],
      lowrise: [0.08, 0.09, 0.03, 0.13],
      industrial: [0.06, 0.08, 0.05, 0.17],
      haussmann: [0.05, 0.05, 0.045, 0.085],
      dunes: [0.15, 0.14, 0.008, 0.028],
    }[style] || [0.045, 0.075, 0.1, 0.34];

    let x = -40;
    let i = 0;
    while (x < w + 40) {
      const iw = (prof[0] + hash(i * 2.7 + seedOff) * prof[1]) * w;
      const ih = (prof[2] + hash(i * 4.3 + seedOff) * prof[3]) * hz * scale;
      const y = hz - ih;
      g.fillStyle = color;
      g.fillRect(x, y, iw, ih + 4);

      const r = hash(i * 9.1 + seedOff);
      if (r > 0.8) {
        g.fillRect(x + iw * 0.5 - 1, y - ih * 0.22, 2, ih * 0.22);
      }
      if (style === 'industrial' && r > 0.55) {
        // chimney
        const cw = Math.max(3, iw * 0.12);
        g.fillRect(x + iw * 0.7, y - ih * 0.45, cw, ih * 0.45);
      }

      if (winLayer === 1 && winAlpha > 0.02) {
        const cols = Math.max(1, Math.floor(iw / 9));
        const rows = Math.max(1, Math.floor(ih / 11));
        for (let cx = 0; cx < cols; cx++) {
          for (let cy = 0; cy < rows; cy++) {
            const hv = hash(i * 31 + cx * 7.3 + cy * 13.7);
            if (hv > 0.72) {
              g.fillStyle = hv > 0.9
                ? 'rgba(255,214,140,' + 0.85 * winAlpha + ')'
                : 'rgba(255,214,140,' + 0.35 * winAlpha + ')';
              g.fillRect(x + 4 + cx * 9, y + 5 + cy * 11, 3, 4);
            }
          }
        }
        g.fillStyle = color;
      }
      x += iw + 2 + hash(i * 6.1 + seedOff) * 10;
      i++;
    }
  }

  /* ---------------------------------------------------------- state */
  const SPEED_START = 15;
  const SPEED_MAX = 41;
  const GRAV = 27;
  const JUMP_V = 9.6;
  const LANES = [-LANE_W, 0, LANE_W];

  const cam = { x: 0 };

  /* ------------------------------------------------------- power-ups */
  // he named flying and the magnet; the other two are mine: a shield and double coins
  const PU = {
    fly: { id: 'fly', name: 'طيران', dur: 7.5, col: '#5cd0ff', colD: '#1d6f96', glyph: 'fly' },
    magnet: { id: 'magnet', name: 'مغناطيس', dur: 10, col: '#ff6b5e', colD: '#9c2a22', glyph: 'magnet' },
    shield: { id: 'shield', name: 'درع', dur: 12, col: '#6fe3b4', colD: '#237f60', glyph: 'shield' },
    double: { id: 'double', name: 'عملات ×٢', dur: 10, col: '#ffc33d', colD: '#a9741a', glyph: 'double' },
  };
  const PU_ORDER = ['fly', 'magnet', 'shield', 'double'];
  const puT = { fly: 0, magnet: 0, shield: 0, double: 0 };
  const FLY_Y = 2.7;

  function puActive(k) {
    return puT[k] > 0;
  }

  function givePower(k, quiet) {
    if (!PU[k]) return;
    puT[k] = PU[k].dur;
    if (!quiet) {
      Sfx.power(k);
      const p = { x: P.x, y: P.y + 1.1, z: 0 };
      for (let i = 0; i < 14; i++) {
        const a = rand(0, TAU);
        addParticle(
          p.x, p.y, p.z,
          Math.cos(a) * rand(0.5, 2.2), rand(0.4, 2.6), Math.sin(a) * rand(0.2, 1),
          rand(0.3, 0.7), i % 3 === 0 ? '#ffffff' : PU[k].col, rand(0.05, 0.11), 3
        );
      }
    }
    UI.syncPower();
  }

  function clearPowers() {
    for (let i = 0; i < PU_ORDER.length; i++) puT[PU_ORDER[i]] = 0;
    if (typeof UI !== 'undefined' && UI.syncPower) UI.syncPower();
  }

  const G = {
    state: 'menu', // menu | play | paused | over
    time: 0,
    dist: 0,
    speed: SPEED_START,
    coins: 0,
    score: 0,
    best: LS.get('metro.best', 0),
    bestCoins: LS.get('metro.bestCoins', 0),
    runs: LS.get('metro.runs', 0),
    obstacles: [],
    coinsArr: [],
    particles: [],
    pickups: [],
    nextPuDist: 0,
    nextSpawnZ: 0,
    shake: 0,
    flash: 0,
    hitAt: 0,
    hintT: 0,
    started: false,
    runToken: 0,
  };

  const P = {
    lane: 1,
    x: 0,
    y: 0,
    vy: 0,
    air: false,
    slide: 0,
    phase: 0,
    tilt: 0,
    land: 0,
  };

  function resetPlayer() {
    P.lane = 1;
    P.x = 0;
    P.y = 0;
    P.vy = 0;
    P.air = false;
    P.slide = 0;
    P.phase = 0;
    P.tilt = 0;
    P.land = 0;
  }

  function resetRun() {
    G.dist = 0;
    G.speed = SPEED_START;
    G.coins = 0;
    G.score = 0;
    G.obstacles.length = 0;
    G.coinsArr.length = 0;
    G.particles.length = 0;
    G.pickups.length = 0;
    G.nextPuDist = 55;
    clearPowers();
    G.nextSpawnZ = 42;
    G.shake = 0;
    G.flash = 0;
    G.time = 0;
    G.invuln = 0;
    contCount = 0;
    G.hintT = 2.6;
    cam.x = 0;
    resetPlayer();
    envReset();
  }

  /* --------------------------------------------------------- spawns */
  function laneX(l) {
    return LANES[l];
  }

  function addTrain(lane, z, len, seed) {
    G.obstacles.push({
      type: 'train',
      lane: lane,
      x: laneX(lane),
      w: 1.56,
      y0: 0.14,
      y1: 2.28,
      z: z,
      len: len,
      color: ['#d94848', '#3f74d6', '#e2a63b', '#2f9e72'][seed % 4],
      seed: seed,
    });
  }

  function addBarrier(lane, z) {
    G.obstacles.push({
      type: 'barrier',
      lane: lane,
      x: laneX(lane),
      w: 1.5,
      y0: 0,
      y1: 0.86,
      z: z,
      len: 0.55,
    });
  }

  function addGantry(lane, z) {
    G.obstacles.push({
      type: 'gantry',
      lane: lane,
      x: laneX(lane),
      w: 1.56,
      y0: 1.24,
      y1: 2.5,
      z: z,
      len: 0.7,
    });
  }

  function addCoin(x, y, z) {
    G.coinsArr.push({ x: x, y: y, z: z, spin: rand(0, TAU), taken: false });
  }

  function coinLine(lane, z, n) {
    for (let i = 0; i < n; i++) addCoin(laneX(lane), 1.02, z + i * 1.9);
  }

  function coinArc(lane, z, n) {
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      addCoin(laneX(lane), 1.02 + Math.sin(t * Math.PI) * 1.55, z + i * 1.9);
    }
  }

  function spawnPattern(z) {
    const diff = clamp((G.speed - SPEED_START) / (SPEED_MAX - SPEED_START), 0, 1);
    const r = Math.random();
    const freeLane = ri(0, 2);
    const others = [0, 1, 2].filter((l) => l !== freeLane);
    const seed = (Math.random() * 4) | 0;

    if (r < 0.1 + (1 - diff) * 0.35) {
      // one train, coins in a clear lane
      addTrain(freeLane === 0 ? 2 : 0, z, rand(11, 19), seed);
      coinLine(freeLane, z + 1, 5);
    } else if (r < 0.42) {
      // two trains, one lane open
      others.forEach((l, i) => addTrain(l, z + i * rand(0, 3), rand(9, 16), (seed + i) % 4));
      coinLine(freeLane, z, 6);
    } else if (r < 0.6) {
      // barrier wall: jump it
      others.forEach((l) => addBarrier(l, z));
      addBarrier(freeLane, z);
      coinArc(freeLane, z - 3, 6);
    } else if (r < 0.75) {
      // low gantry: slide under
      others.forEach((l) => addGantry(l, z));
      coinLine(freeLane, z + 2, 4);
    } else if (r < 0.88) {
      // train + barrier mix
      addTrain(others[0], z, rand(10, 16), seed);
      addBarrier(others[1], z + rand(0, 2));
      coinLine(freeLane, z + 1, 5);
    } else {
      // breather with coins
      coinArc(ri(0, 2), z, 7);
    }

    // a power-up now and then, always in the lane that is clear in this pattern
    if (Math.random() < (G.dist < 260 ? 0.5 : 0.22)) {
      spawnPickup(null, freeLane, z + 3.5);
    }
  }

  /* ----------------------------------------------------------- input */
  let tStart = null;
  let tSwiped = false;

  function swipeThreshold() {
    return Math.max(16, Math.min(view.w, view.h) * 0.032);
  }

  function onTouchStart(e) {
    Sfx.unlock();
    if (e.touches.length > 1) return;
    const t = e.touches[0];
    tStart = { x: t.clientX, y: t.clientY };
    tSwiped = false;
  }

  function onTouchMove(e) {
    if (!tStart || tSwiped) {
      if (e.cancelable) e.preventDefault();
      return;
    }
    const t = e.touches[0];
    const dx = t.clientX - tStart.x;
    const dy = t.clientY - tStart.y;
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    const th = swipeThreshold();
    if (ax > th || ay > th) {
      if (ax > ay) moveLane(dx > 0 ? 1 : -1);
      else if (dy < 0) doJump();
      else doSlide();
      tSwiped = true;
    }
    if (e.cancelable) e.preventDefault();
  }

  function onTouchEnd(e) {
    tStart = null;
    if (e.cancelable) e.preventDefault();
  }

  canvas.addEventListener('touchstart', onTouchStart, { passive: true });
  canvas.addEventListener('touchmove', onTouchMove, { passive: false });
  canvas.addEventListener('touchend', onTouchEnd, { passive: false });
  canvas.addEventListener('touchcancel', onTouchEnd, { passive: false });

  // desktop drag
  let mouseDown = false;
  let mStart = null;
  canvas.addEventListener('mousedown', (e) => {
    Sfx.unlock();
    mouseDown = true;
    mStart = { x: e.clientX, y: e.clientY };
    tSwiped = false;
  });
  window.addEventListener('mousemove', (e) => {
    if (!mouseDown || tSwiped) return;
    const dx = e.clientX - mStart.x;
    const dy = e.clientY - mStart.y;
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    if (ax > 28 || ay > 28) {
      if (ax > ay) moveLane(dx > 0 ? 1 : -1);
      else if (dy < 0) doJump();
      else doSlide();
      tSwiped = true;
    }
  });
  window.addEventListener('mouseup', () => {
    mouseDown = false;
  });

  window.addEventListener(
    'keydown',
    (e) => {
      const k = e.key;
      if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        moveLane(1);
        e.preventDefault();
      } else if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        moveLane(-1);
        e.preventDefault();
      } else if (k === 'ArrowUp' || k === 'w' || k === 'W' || k === ' ') {
        doJump();
        e.preventDefault();
      } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
        doSlide();
        e.preventDefault();
      } else if (k === 'Enter' && G.state === 'menu') {
        startRun();
      } else if (k === 'p' || k === 'P') {
        if (G.state === 'play') pause();
        else if (G.state === 'paused') resume();
      }
    },
    { passive: false }
  );

  /* ------------------------------------------------------- actions */
  function moveLane(dir) {
    if (G.state === 'play') {
      const next = clamp(P.lane + dir, 0, 2);
      if (next !== P.lane) {
        P.lane = next;
        Sfx.lane();
      }
    }
  }

  function doJump() {
    if (G.state === 'menu') {
      startRun();
      return;
    }
    if (G.state !== 'play') return;
    if (!P.air) {
      P.vy = JUMP_V;
      P.air = true;
      P.slide = 0;
      Sfx.jump();
      for (let i = 0; i < 5; i++) {
        addParticle(P.x + rand(-0.2, 0.2), 0.06, rand(-0.2, 0.2), rand(-0.6, 0.6), rand(0.6, 1.6), rand(-0.4, 0.4), 0.5, '#c9d3ea', rand(0.04, 0.09), 4);
      }
    }
  }

  function doSlide() {
    if (G.state !== 'play') return;
    if (P.air) {
      // fast drop
      P.vy = Math.min(P.vy, -12);
      P.slide = 0.62;
    } else {
      P.slide = 0.62;
      Sfx.slide();
    }
  }

  /* ------------------------------------------------------ particles */
  function addParticle(x, y, z, vx, vy, vz, life, color, size, grav) {
    if (G.particles.length > 220) return;
    G.particles.push({
      x: x,
      y: y,
      z: z,
      vx: vx,
      vy: vy,
      vz: vz,
      life: life,
      max: life,
      color: color,
      size: size,
      grav: grav == null ? 9 : grav,
    });
  }

  function sparkleAt(c) {
    for (let i = 0; i < 9; i++) {
      const a = rand(0, TAU);
      addParticle(
        c.x, c.y, c.z,
        Math.cos(a) * rand(0.4, 1.7),
        rand(0.6, 2.4),
        Math.sin(a) * rand(0.2, 0.9),
        rand(0.32, 0.6),
        i % 3 === 0 ? '#fff6d2' : '#ffc857',
        rand(0.04, 0.1),
        5
      );
    }
  }

  function smashObstacle(i, o) {
    const bz = Math.max(0.3, o.z + 0.4);
    for (let n = 0; n < 18; n++) {
      const a = rand(0, TAU);
      addParticle(
        o.x + rand(-0.45, 0.45), rand(0.5, 1.9), bz,
        Math.cos(a) * rand(1, 3.6), rand(1, 3.6), rand(0.2, 1.2),
        rand(0.3, 0.7),
        n % 3 === 0 ? '#bff6e2' : n % 3 === 1 ? '#6fe3b4' : '#ffffff',
        rand(0.05, 0.12), 9
      );
    }
    G.obstacles.splice(i, 1);
    G.shake = Math.max(G.shake, 0.45);
    Sfx.block();
    if (navigator.vibrate) {
      try {
        navigator.vibrate(24);
      } catch (e) {}
    }
  }

  function crashBurst() {
    for (let i = 0; i < 26; i++) {
      const a = rand(0, TAU);
      addParticle(
        P.x + rand(-0.3, 0.3),
        rand(0.4, 1.5),
        rand(-0.3, 0.3),
        Math.cos(a) * rand(1, 4),
        rand(1.5, 5),
        Math.sin(a) * rand(0.3, 1.5),
        rand(0.4, 0.9),
        i % 4 === 0 ? '#ffd166' : i % 3 === 0 ? '#ff7a2f' : '#e6ecff',
        rand(0.05, 0.13),
        12
      );
    }
  }

  /* --------------------------------------------------------- update */
  function spawnGap() {
    return 17 + G.speed * 0.42 + rand(0, 7);
  }

  function spawnPickup(type, lane, z) {
    const kind = type || PU_ORDER[ri(0, PU_ORDER.length - 1)];
    const l = lane == null ? 1 : lane;
    G.pickups.push({ pu: true, type: kind, x: laneX(l), y: 1.02, z: z, spin: rand(0, TAU) });
    return kind;
  }

  function hit() {
    if (G.state !== 'play') return;
    G.state = 'over';
    G.shake = 1;
    G.flash = 0.9;
    G.hitAt = G.time;
    Sfx.crash();
    crashBurst();
    if (navigator.vibrate) {
      try {
        navigator.vibrate(55);
      } catch (e) {}
    }
    const finalScore = G.score;
    const finalCoins = G.coins;
    const earned = finalCoins + Math.floor(G.dist / 5);
    G.earned = earned;
    setWallet(wallet() + earned);
    let record = false;
    if (finalScore > G.best) {
      G.best = finalScore;
      LS.set('metro.best', G.best);
      record = true;
    }
    if (finalCoins > G.bestCoins) {
      G.bestCoins = finalCoins;
      LS.set('metro.bestCoins', G.bestCoins);
    }
    G.runs++;
    LS.set('metro.runs', G.runs);
    const token = G.runToken;
    setTimeout(() => {
      if (G.runToken !== token) return;
      UI.showOver(finalScore, finalCoins, record, earned);
    }, 640);
  }

  // the price climbs with every continue inside the same run: 10, 40, 100, 190, 310 ...
  let contCount = 0;

  function continueCost() {
    const n = contCount;
    return 15 * n * n + 15 * n + 10;
  }

  function canContinue() {
    return G.state === 'over' && wallet() >= continueCost();
  }

  function continueRun() {
    if (G.state !== 'over') return false;
    const price = continueCost();
    if (wallet() < price) return false;
    setWallet(wallet() - price);
    contCount++;
    G.obstacles.length = 0;
    G.coinsArr.length = 0;
    G.particles.length = 0;
    G.nextSpawnZ = G.dist + 58;
    G.shake = 0;
    G.flash = 0;
    G.invuln = 2.6;
    P.lane = 1;
    P.x = laneX(1);
    P.y = 0;
    P.vy = 0;
    P.air = false;
    P.slide = 0;
    P.land = 0;
    P.tilt = 0;
    G.runToken++;
    G.state = 'play';
    UI.hideAll();
    UI.hud(true);
    UI.lastScore = -1;
    UI.lastCoins = -1;
    UI.syncHud();
    Sfx.revive();
    return true;
  }

  function updateParticles(dt) {
    const sp = G.state === 'menu' ? 0 : G.speed;
    for (let i = G.particles.length - 1; i >= 0; i--) {
      const p = G.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        G.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt - sp * dt;
      p.vy -= p.grav * dt;
      if (p.y < 0) {
        p.y = 0;
        p.vy *= -0.35;
        p.vx *= 0.6;
      }
    }
  }

  function step(dt) {
    G.time += dt;
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 2.2);
    if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 2.6);

    if (G.state === 'menu') {
      G.dist += 13 * dt;
      updateEnv(dt);
      P.phase += dt * 12.5;
      P.tilt = Math.sin(G.time * 1.1) * 0.02;
      updateParticles(dt);
      return;
    }

    if (G.state === 'paused') return;

    if (G.state === 'over') {
      // let the crash settle, keep the world frozen
      updateParticles(dt);
      P.phase += dt * 2;
      return;
    }

    // --- playing ---
    if (G.frozen) return;
    G.speed = SPEED_START + (SPEED_MAX - SPEED_START) * (1 - Math.exp(-G.dist / 900));
    G.dist += G.speed * dt;
    G.score = Math.floor(G.dist) + G.coins * 10;
    updateEnv(dt);

    // power-up timers
    let puChanged = false;
    for (let i = 0; i < PU_ORDER.length; i++) {
      const k = PU_ORDER[i];
      if (puT[k] > 0) {
        puT[k] = Math.max(0, puT[k] - dt);
        puChanged = true;
        if (puT[k] === 0) {
          Sfx.puEnd();
          if (k === 'fly') P.vy = Math.min(P.vy, 0);
        }
      }
    }
    if (puChanged) UI.syncPower();

    if (G.hintT > 0) G.hintT -= dt;
    if (cityChipT > 0) {
      cityChipT -= dt;
      if (cityChipT <= 0) {
        const chip = document.getElementById('cityChip');
        if (chip) chip.classList.remove('show');
      }
    }

    // lane movement
    const targetX = laneX(P.lane);
    const k = 1 - Math.exp(-17 * dt);
    P.x = lerp(P.x, targetX, k);
    if (Math.abs(P.x - targetX) < 0.004) P.x = targetX;
    P.tilt = clamp((targetX - P.x) * 0.16, -0.16, 0.16);

    // vertical: flying lifts him over everything, otherwise normal gravity
    if (puActive('fly')) {
      P.vy = 0;
      P.air = false;
      P.y = lerp(P.y, FLY_Y, 1 - Math.exp(-6 * dt));
      P.slide = 0;
      if (Math.random() < 0.5) {
        addParticle(P.x + rand(-0.2, 0.2), P.y + 0.1, rand(-0.2, 0.2),
          rand(-0.4, 0.4), rand(-2.6, -1.2), rand(-0.3, 0.3),
          rand(0.18, 0.36), '#9fe6ff', rand(0.03, 0.07), 0);
      }
    } else if (P.air || P.y > 0) {
      P.vy -= GRAV * dt;
      P.y += P.vy * dt;
      if (P.y <= 0) {
        P.y = 0;
        P.vy = 0;
        P.air = false;
        P.land = 0.16;
        Sfx.land();
        for (let i = 0; i < 6; i++) {
          addParticle(P.x + rand(-0.25, 0.25), 0.05, rand(-0.3, 0.3), rand(-1.1, 1.1), rand(0.4, 1.3), rand(-0.5, 0.5), 0.42, '#b9c4dc', rand(0.04, 0.08), 6);
        }
      }
    }
    if (P.land > 0) P.land = Math.max(0, P.land - dt);
    if (P.slide > 0) P.slide = Math.max(0, P.slide - dt);

    // slide dust
    if (P.slide > 0.06 && !P.air) {
      G.dustAcc = (G.dustAcc || 0) + dt;
      if (G.dustAcc > 0.035) {
        G.dustAcc = 0;
        addParticle(P.x + rand(-0.34, 0.34), 0.05, rand(-0.45, -0.05), rand(-1.6, 1.6), rand(0.3, 1.2), -0.9, rand(0.25, 0.45), '#cfd8ea', rand(0.03, 0.07), 3);
      }
    }

    // run cycle
    P.phase += dt * (7 + G.speed * 0.42);

    // camera follow
    cam.x = lerp(cam.x, P.x * 0.22, 1 - Math.exp(-9 * dt));

    // world
    for (const o of G.obstacles) o.z -= G.speed * dt;
    for (const c of G.coinsArr) {
      c.z -= G.speed * dt;
      c.spin += dt * 4.2;
    }
    for (const pk of G.pickups) {
      pk.z -= G.speed * dt;
      pk.spin += dt * 2.4;
    }
    updateParticles(dt);

    // spawn ahead
    let guard = 0;
    while (G.nextSpawnZ - G.dist < FAR && guard++ < 6) {
      spawnPattern(Math.max(24, G.nextSpawnZ - G.dist));
      G.nextSpawnZ += spawnGap();
    }

    // cull
    for (let i = G.obstacles.length - 1; i >= 0; i--) {
      const o = G.obstacles[i];
      if (o.z + o.len < -CAM_BACK - 1) G.obstacles.splice(i, 1);
    }
    for (let i = G.coinsArr.length - 1; i >= 0; i--) {
      const c = G.coinsArr[i];
      if (c.taken || c.z < -CAM_BACK - 1) G.coinsArr.splice(i, 1);
    }
    for (let i = G.pickups.length - 1; i >= 0; i--) {
      if (G.pickups[i].z < -CAM_BACK - 1) G.pickups.splice(i, 1);
    }

    // the magnet reels every coin near him straight in
    if (puActive('magnet')) {
      const kk = 1 - Math.exp(-7 * dt);
      for (const c of G.coinsArr) {
        if (c.taken || c.z < -1.2 || c.z > 16) continue;
        c.x = lerp(c.x, P.x, kk);
        c.y = lerp(c.y, P.y + 0.85, kk);
        if (c.z > 0.6) c.z = lerp(c.z, 0.6, kk * 0.55);
      }
    }

    // up in the air, or inside the bubble, coins lift up to him instead of
    // sliding underneath, so a power-up never costs him the payout
    if (puActive('fly') || puActive('shield')) {
      const ky = 1 - Math.exp(-6 * dt);
      const liftX = puActive('fly') ? 1.5 : 1.15;
      for (const c of G.coinsArr) {
        if (c.taken || c.z < -1.6 || c.z > 8) continue;
        if (Math.abs(P.x - c.x) > liftX) continue;
        c.y = lerp(c.y, P.y + 0.85, ky);
      }
    }

    // double coins keeps a little gold trail on him
    if (puActive('double') && Math.random() < 0.35) {
      addParticle(P.x + rand(-0.35, 0.35), rand(0.3, 1.9), rand(-0.3, 0.3),
        rand(-0.5, 0.5), rand(0.4, 1.4), rand(-0.3, 0.3),
        rand(0.25, 0.5), '#ffd766', rand(0.03, 0.07), 1);
    }

    // collisions
    if (G.invuln > 0) G.invuln = Math.max(0, G.invuln - dt);
    if (!puActive('fly')) {
      for (let i = G.obstacles.length - 1; i >= 0; i--) {
        const o = G.obstacles[i];
        if (o.z > 0.75 || o.z + o.len < -0.75) continue;
        if (Math.abs(P.x - o.x) > o.w / 2 + 0.3) continue;
        let bad = false;
        if (o.type === 'train') bad = true;
        else if (o.type === 'barrier') bad = P.y < o.y1 - 0.14;
        else if (o.type === 'gantry') {
          const headY = P.y + (P.slide > 0 ? 0.9 : 1.78);
          bad = headY > o.y0 + 0.05 && P.y < o.y1 - 0.1;
        }
        if (!bad || G.invuln > 0) continue;
        if (puActive('shield')) {
          smashObstacle(i, o);
          continue;
        }
        hit();
        return;
      }
    }

    for (let i = 0; i < G.coinsArr.length; i++) {
      const c = G.coinsArr[i];
      if (c.taken) continue;
      if (c.z > 1.15 || c.z < -1.15) continue;
      const liftX = puActive('fly') ? 1.1 : 0.8;
      const liftY = puActive('fly') ? 1.5 : puActive('shield') ? 1.35 : 1.1;
      if (Math.abs(P.x - c.x) > liftX) continue;
      if (Math.abs(c.y - (P.y + 0.85)) > liftY) continue;
      c.taken = true;
      G.coins += puActive('double') ? 2 : 1;
      Sfx.coin();
      sparkleAt(c);
    }

    // power-up pickups
    for (let i = G.pickups.length - 1; i >= 0; i--) {
      const pk = G.pickups[i];
      if (pk.z > 1.5 || pk.z < -1.5) continue;
      if (Math.abs(P.x - pk.x) > 1.0) continue;
      const reach = puActive('fly') ? 2.8 : 1.5;
      if (Math.abs(pk.y - (P.y + 0.85)) > reach) continue;
      G.pickups.splice(i, 1);
      givePower(pk.type);
    }

    UI.syncHud();
  }

  /* ---------------------------------------------------- draw helpers */
  function poly(pts, fill) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
  }

  const rgbCache = {};
  function rgb(hex) {
    if (rgbCache[hex]) return rgbCache[hex];
    const h = hex.replace('#', '');
    const v = [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16),
    ];
    rgbCache[hex] = v;
    return v;
  }
  function shade(hex, f) {
    const c = rgb(hex);
    return (
      'rgb(' +
      clamp(Math.round(c[0] * f), 0, 255) + ',' +
      clamp(Math.round(c[1] * f), 0, 255) + ',' +
      clamp(Math.round(c[2] * f), 0, 255) + ')'
    );
  }
  function rgba(hex, a) {
    const c = rgb(hex);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  }

  function qpoint(q, u, v) {
    const tx = lerp(q[0].x, q[1].x, u);
    const ty = lerp(q[0].y, q[1].y, u);
    const bx = lerp(q[3].x, q[2].x, u);
    const by = lerp(q[3].y, q[2].y, u);
    return { x: lerp(tx, bx, v), y: lerp(ty, by, v) };
  }

  function qrect(q, u0, v0, u1, v1, fill) {
    poly(
      [qpoint(q, u0, v0), qpoint(q, u1, v0), qpoint(q, u1, v1), qpoint(q, u0, v1)],
      fill
    );
  }

  function box3(x0, x1, y0, y1, z0, z1, topCol, frontCol, sideCol) {
    const zA = Math.max(z0, -CAM_BACK + 0.75);
    const zB = Math.min(z1, 240);
    if (zB <= zA + 0.05) return null;
    const nTL = proj(x0, y1, zA);
    const nTR = proj(x1, y1, zA);
    const nBR = proj(x1, y0, zA);
    const nBL = proj(x0, y0, zA);
    const fTL = proj(x0, y1, zB);
    const fTR = proj(x1, y1, zB);
    const fBR = proj(x1, y0, zB);
    const fBL = proj(x0, y0, zB);
    if (topCol) poly([fTL, fTR, nTR, nTL], topCol);
    if (sideCol) {
      if (cam.x < x0) poly([nTL, fTL, fBL, nBL], sideCol);
      else if (cam.x > x1) poly([nTR, fTR, fBR, nBR], sideCol);
    }
    if (frontCol) poly([nTL, nTR, nBR, nBL], frontCol);
    return { nTL, nTR, nBR, nBL, fTL, fTR, fBR, fBL, front: [nTL, nTR, nBR, nBL] };
  }

  function sideQuad(x, y0, y1, z0, z1) {
    return [proj(x, y1, z0), proj(x, y1, z1), proj(x, y0, z1), proj(x, y0, z0)];
  }

  /* ------------------------------------------------------- backdrop */
  let shadeGround = null;
  let shadeBed = null;
  let shadeWall = null;
  let rainDrops = [];

  function buildShades() {
    shadeGround = ctx.createLinearGradient(0, view.horizon, 0, view.h);
    shadeGround.addColorStop(0, 'rgba(0,0,0,0)');
    shadeGround.addColorStop(1, 'rgba(0,0,0,0.55)');
    shadeBed = ctx.createLinearGradient(0, view.horizon, 0, view.h);
    shadeBed.addColorStop(0, 'rgba(0,0,0,0)');
    shadeBed.addColorStop(1, 'rgba(0,0,0,0.34)');
    shadeWall = ctx.createLinearGradient(0, view.horizon - view.h * 0.06, 0, view.h);
    shadeWall.addColorStop(0, 'rgba(0,0,0,0.1)');
    shadeWall.addColorStop(1, 'rgba(0,0,0,0.62)');
    buildRain();
  }

  function buildRain() {
    const base = Math.round((view.w * view.h) / 5200);
    const n = clamp(Math.round(base * (perfQuality < 1 ? 0.55 : 1)), 40, 260);
    rainDrops = [];
    for (let i = 0; i < n; i++) {
      rainDrops.push({
        x: Math.random() * view.w,
        y: Math.random() * view.h,
        l: 9 + Math.random() * 15,
        s: 0.6 + Math.random() * 0.55,
      });
    }
  }

  function frameTones() {
    const A = ENVS[env.prev].arr;
    const B = ENVS[env.cur].arr;
    const t = env.t;
    const mul = (key, f) => {
      const a = A[key];
      const b = B[key];
      return (
        'rgb(' +
        clamp(Math.round(lerp(a[0], b[0], t) * f), 0, 255) + ',' +
        clamp(Math.round(lerp(a[1], b[1], t) * f), 0, 255) + ',' +
        clamp(Math.round(lerp(a[2], b[2], t) * f), 0, 255) + ')'
      );
    };
    pal.pillarSide = mul('pillar', 0.74);
    pal.pillarDark = mul('pillar', 0.56);
    pal.wallDark = mul('wall', 0.78);
    pal.cityTopHi = mul('cityTop', 1.14);
    pal.citySideDark = mul('citySide', 0.8);
    pal.tintFill = 'rgba(' + pal.tint.slice(4, -1) + ',' + pal.tintA.toFixed(3) + ')';
    const bl = pal.bed.slice(4, -1).split(',');
    pal.bright = (Number(bl[0]) * 0.3 + Number(bl[1]) * 0.6 + Number(bl[2]) * 0.1) / 255;
    const gl = (k, w2) => lerp(lerp(A[k][0], B[k][0], t), lerp(A.groundFar[0], B.groundFar[0], t), w2);
    const gl1 = (k, w2) => lerp(lerp(A[k][1], B[k][1], t), lerp(A.groundFar[1], B.groundFar[1], t), w2);
    const gl2 = (k, w2) => lerp(lerp(A[k][2], B[k][2], t), lerp(A.groundFar[2], B.groundFar[2], t), w2);
    pal.hazeRgb =
      Math.round(gl('skyGlow', 0.5)) + ',' +
      Math.round(gl1('skyGlow', 0.5)) + ',' +
      Math.round(gl2('skyGlow', 0.5));
  }

  function drawSky() {
    const a = ENVS[env.prev];
    const b = ENVS[env.cur];
    const t = env.t;
    const sa = skyFor(a);
    if (t <= 0.002 || a === b) {
      ctx.drawImage(sa, 0, 0, view.w, sa.height);
    } else {
      ctx.drawImage(sa, 0, 0, view.w, sa.height);
      ctx.globalAlpha = clamp(t, 0, 1);
      ctx.drawImage(skyFor(b), 0, 0, view.w, sa.height);
      ctx.globalAlpha = 1;
    }
  }

  function drawGround() {
    const zN = -CAM_BACK + 0.75;
    const a = proj(-16, 0, zN);
    const b = proj(16, 0, zN);
    const c = proj(16, 0, FAR);
    const d = proj(-16, 0, FAR);
    poly([a, b, c, d], pal.groundFar);
    if (shadeGround) {
      ctx.fillStyle = shadeGround;
      ctx.fill();
    }

    // track bed
    const t1 = proj(-TRACK_HALF, 0.01, zN);
    const t2 = proj(TRACK_HALF, 0.01, zN);
    const t3 = proj(TRACK_HALF, 0.01, FAR);
    const t4 = proj(-TRACK_HALF, 0.01, FAR);
    poly([t1, t2, t3, t4], pal.bed);
    if (shadeBed) {
      ctx.fillStyle = shadeBed;
      ctx.fill();
    }
  }

  function drawTrack() {
    const zN = -CAM_BACK + 0.8;
    const SLEEP = 2.35;
    const off = G.dist % SLEEP;

    // sleepers
    for (let i = 0; i < 52; i++) {
      const z = i * SLEEP - off - 3.2;
      if (z < zN) continue;
      if (z > FAR) break;
      const fade = 1 - clamp((z - 45) / 105, 0, 0.9);
      ctx.globalAlpha = fade;
      const p1 = proj(-TRACK_HALF + 0.35, 0.05, z);
      const p2 = proj(TRACK_HALF - 0.35, 0.05, z);
      const p3 = proj(TRACK_HALF - 0.35, 0.05, z + 0.8);
      const p4 = proj(-TRACK_HALF + 0.35, 0.05, z + 0.8);
      poly([p1, p2, p3, p4], pal.sleeper);
      if (z < 22) {
        const s1 = proj(-TRACK_HALF + 0.35, 0.055, z + 0.62);
        const s2 = proj(TRACK_HALF - 0.35, 0.055, z + 0.62);
        const s3 = proj(TRACK_HALF - 0.35, 0.055, z + 0.8);
        const s4 = proj(-TRACK_HALF + 0.35, 0.055, z + 0.8);
        poly([s1, s2, s3, s4], 'rgba(255,255,255,0.06)');
      }
    }
    ctx.globalAlpha = 1;

    // rails
    for (let l = 0; l < 3; l++) {
      for (let s = -1; s <= 1; s += 2) {
        const x = LANES[l] + s * 0.62;
        const zF = 62;
        const a = proj(x - 0.055, 0.15, zN);
        const b = proj(x + 0.055, 0.15, zN);
        const c = proj(x + 0.055, 0.15, zF);
        const d = proj(x - 0.055, 0.15, zF);
        poly([a, b, c, d], pal.rail);
        const a2 = proj(x - 0.022, 0.16, zN);
        const b2 = proj(x + 0.022, 0.16, zN);
        const c2 = proj(x + 0.022, 0.16, zF);
        const d2 = proj(x - 0.022, 0.16, zF);
        poly([a2, b2, c2, d2], pal.railTop);
      }
    }
  }

  function drawWalls() {
    const zN = -CAM_BACK + 0.8;
    for (let side = -1; side <= 1; side += 2) {
      const x = side * TRACK_HALF;
      const wall = [proj(x, 3.15, zN), proj(x, 3.15, FAR), proj(x, 0, FAR), proj(x, 0, zN)];
      poly(wall, pal.wall);
      if (shadeWall) {
        ctx.fillStyle = shadeWall;
        ctx.fill();
      }

      // top rail
      const top = [proj(x, 3.32, zN), proj(x, 3.32, FAR), proj(x, 3.15, FAR), proj(x, 3.15, zN)];
      poly(top, pal.wallTop);

      // warm light strip along the wall
      const band = [proj(x, 2.18, zN), proj(x, 2.18, FAR), proj(x, 2.02, FAR), proj(x, 2.02, zN)];
      poly(band, 'rgba(255,198,138,' + (0.1 * pal.lamp).toFixed(3) + ')');

      // tiled base
      const base = [proj(x, 0.62, zN), proj(x, 0.62, FAR), proj(x, 0, FAR), proj(x, 0, zN)];
      poly(base, 'rgba(255,255,255,0.03)');
    }
  }

  function drawWallProps() {
    // pillars
    const PG = 6.5;
    const poff = G.dist % PG;
    for (let i = 0; i < 18; i++) {
      const z = i * PG - poff - 2;
      if (z < -CAM_BACK + 1.2) continue;
      if (z > 88) break;
      const fade = 1 - clamp((z - 38) / 72, 0, 0.92);
      ctx.globalAlpha = fade;
      for (let side = -1; side <= 1; side += 2) {
        const x = side * (TRACK_HALF - 0.16);
        box3(x - 0.15, x + 0.15, 0, 3.34, z, z + 0.32, pal.pillar, pal.pillarSide, pal.pillarDark);
      }
      ctx.globalAlpha = 1;
    }

    // lamps
    const LG = 11;
    const loff = G.dist % LG;
    const lampA = pal.lamp;
    for (let i = 0; i < 12; i++) {
      const z = i * LG - loff - 1;
      if (z < -CAM_BACK + 2.5) continue;
      if (z > 100) break;
      for (let side = -1; side <= 1; side += 2) {
        const x = side * (TRACK_HALF - 0.1);
        const lx = x - side * 0.55;
        box3(
          Math.min(x, lx), Math.max(x, lx), 2.96, 3.06, z, z + 0.16,
          pal.wallTop, pal.pillarSide, pal.pillarDark
        );
        const p = proj(lx, 2.86, z + 0.08);
        if (p.d > 1.5 && p.d < 62 && lampA > 0.03) {
          const r = Math.max(5, p.s * 1.15);
          drawGlow('warm', p.x, p.y, r, 0.85 * lampA);
          ctx.fillStyle = 'rgba(255,238,203,' + clamp(lampA + 0.15, 0, 1).toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(1.2, p.s * 0.085), 0, TAU);
          ctx.fill();
        }
      }
    }
  }

  function drawCity() {
    const BG = 9;
    const off = G.dist % BG;
    const style = pal.style;
    const hMin = style === 'dense' ? 7 : style === 'lowrise' ? 3.5 : style === 'industrial' ? 4.5
      : style === 'haussmann' ? 2.8 : style === 'dunes' ? 2.2 : 5;
    const hVar = style === 'dense' ? 17 : style === 'lowrise' ? 6 : style === 'industrial' ? 8
      : style === 'haussmann' ? 4.5 : style === 'dunes' ? 3.4 : 13;
    for (let i = 0; i < 17; i++) {
      const z = i * BG - off;
      if (z < -CAM_BACK + 2.5) continue;
      if (z > 128) break;
      const idx = Math.round((G.dist + z) / BG);
      for (let side = -1; side <= 1; side += 2) {
        const seed = idx * 3.7 + (side > 0 ? 11.3 : 0);
        const h1 = hash(seed);
        const h2 = hash(seed * 1.7 + 5.1);
        const w = 3.4 + h1 * 5.5;
        const h = hMin + h2 * hVar;
        const xIn = side * (TRACK_HALF + 2.6 + h1 * 2.2);
        const xOut = xIn + side * w;
        const fog = 1 - clamp((z - 25) / 85, 0, 1);
        ctx.globalAlpha = 0.3 + fog * 0.7;
        box3(
          Math.min(xIn, xOut),
          Math.max(xIn, xOut),
          0,
          h,
          z,
          z + 4 + h1 * 5,
          pal.cityTop,
          pal.cityFront,
          pal.citySide
        );
        ctx.globalAlpha = 1;
      }
    }
  }

  /* --------------------------------------------------------- weather */
  let hazeKey = '';
  let hazeGrad = null;

  function ensureHaze() {
    const key = pal.hazeRgb + '|' + view.horizon + '|' + view.h;
    if (key === hazeKey && hazeGrad) return hazeGrad;
    hazeKey = key;
    const top = view.horizon - view.h * 0.15;
    const bot = view.horizon + view.h * 0.13;
    const g = ctx.createLinearGradient(0, top, 0, bot);
    g.addColorStop(0, 'rgba(' + pal.hazeRgb + ',0)');
    g.addColorStop(0.46, 'rgba(' + pal.hazeRgb + ',0.9)');
    g.addColorStop(0.62, 'rgba(' + pal.hazeRgb + ',0.5)');
    g.addColorStop(1, 'rgba(' + pal.hazeRgb + ',0)');
    hazeGrad = g;
    return g;
  }

  function drawWeather(dt) {
    if (pal.fog > 0.02) {
      const g = ensureHaze();
      ctx.globalAlpha = clamp(pal.fog * 0.92, 0, 0.95);
      ctx.fillStyle = g;
      ctx.fillRect(0, view.horizon - view.h * 0.15, view.w, view.h * 0.28);
      ctx.globalAlpha = 1;
      if (pal.fog > 0.6) {
        ctx.fillStyle = 'rgba(' + pal.hazeRgb + ',' + ((pal.fog - 0.6) * 0.22).toFixed(3) + ')';
        ctx.fillRect(0, 0, view.w, view.h);
      }
    }

    if (pal.rain > 0.02) {
      const n = Math.round(rainDrops.length * pal.rain);
      const fall = view.h * 1.5 * dt;
      ctx.strokeStyle = 'rgba(216,234,255,0.62)';
      ctx.lineWidth = 1.15;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const d = rainDrops[i];
        d.y += d.s * fall;
        d.x += d.s * fall * 0.17;
        if (d.y - d.l > view.h) {
          d.y = -d.l - Math.random() * view.h * 0.3;
          d.x = Math.random() * view.w;
        }
        if (d.x > view.w + 20) d.x -= view.w + 40;
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - d.l * 0.17, d.y - d.l);
      }
      ctx.globalAlpha = 0.55;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    if (pal.tintA > 0.005) {
      ctx.fillStyle = pal.tintFill;
      ctx.fillRect(0, 0, view.w, view.h);
    }
  }

  /* ------------------------------------------------------- obstacles */
  function drawTrain(o) {
    const x0 = o.x - o.w / 2;
    const x1 = o.x + o.w / 2;
    const base = o.color;
    const zA = Math.max(o.z, -CAM_BACK + 0.8);
    const zB = Math.min(o.z + o.len, 200);
    if (zB <= zA + 0.15) return;

    // contact shadow
    const shp = proj(o.x, 0.015, Math.min(zB, zA + 6));
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#05070e';
    ctx.beginPath();
    ctx.ellipse(shp.x, shp.y, shp.s * o.w * 0.62, shp.s * 0.16, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;

    const q = box3(x0, x1, o.y0, o.y1, o.z, zB, shade(base, 1.3), base, shade(base, 0.58));
    if (!q) return;

    // roof cap
    qrect(q.front, 0, 0, 1, 0.045, shade(base, 1.55));
    qrect(q.front, 0, 0.045, 1, 0.085, shade(base, 1.15));

    // rear glass band
    const gl = ctx.createLinearGradient(0, q.front[0].y, 0, q.front[3].y);
    gl.addColorStop(0, '#0b1322');
    gl.addColorStop(1, '#22344f');
    qrect(q.front, 0.07, 0.11, 0.93, 0.40, gl);
    qrect(q.front, 0.09, 0.13, 0.40, 0.37, 'rgba(150,200,255,0.12)');
    qrect(q.front, 0.5, 0.11, 0.507, 0.40, shade(base, 0.7));

    // taillights
    qrect(q.front, 0.055, 0.46, 0.15, 0.56, '#ff5a4d');
    qrect(q.front, 0.85, 0.46, 0.945, 0.56, '#ff5a4d');
    qrect(q.front, 0.075, 0.485, 0.13, 0.535, '#fff1ec');
    qrect(q.front, 0.87, 0.485, 0.925, 0.535, '#fff1ec');

    // livery stripe
    qrect(q.front, 0, 0.62, 1, 0.68, shade(base, 1.6));

    // bumper, coupler and skirt
    qrect(q.front, 0, 0.84, 1, 0.9, '#1b2130');
    qrect(q.front, 0.4, 0.9, 0.6, 0.99, '#2a3244');
    qrect(q.front, 0.455, 0.93, 0.545, 0.99, '#171d2b');

    // taillight glow
    if (zA < 42) {
      [0.1, 0.9].forEach((u) => {
        const p = qpoint(q.front, u, 0.51);
        const r = Math.max(3, Math.abs(q.front[0].y - q.front[3].y) * 0.3);
        drawGlow('red', p.x, p.y, r * 2.2, 0.9);
      });
    }

    // roof units
    if (zB - zA > 3) {
      for (let k = 0; k < 2; k++) {
        const rz = zA + (zB - zA) * (0.3 + k * 0.34);
        box3(x0 + 0.25, x1 - 0.25, o.y1, o.y1 + 0.18, rz, rz + 1.1, '#6f7893', '#5b647d', '#454d63');
      }
    }

    // side windows
    const sideX = cam.x < x0 ? x0 : cam.x > x1 ? x1 : null;
    if (sideX !== null && zB - zA > 1.2) {
      poly(sideQuad(sideX, 1.42, 2.06, zA + 0.35, zB - 0.35), 'rgba(14,23,39,0.9)');
      poly(sideQuad(sideX, 0.9, 1.08, zA + 0.2, zB - 0.2), shade(base, 1.5));
      // window dividers
      const stepZ = 1.9;
      for (let zz = zA + 0.35 + stepZ; zz < zB - 0.4; zz += stepZ) {
        const a = proj(sideX, 2.06, zz);
        const b = proj(sideX, 1.42, zz);
        ctx.strokeStyle = shade(base, 0.75);
        ctx.lineWidth = Math.max(1, a.s * 0.05);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
  }

  function hazardClip(q, col) {
    ctx.save();
    poly(q.front, col);
    ctx.clip();
    const f = q.front;
    const minX = Math.min(f[0].x, f[3].x);
    const maxX = Math.max(f[1].x, f[2].x);
    const minY = Math.min(f[0].y, f[1].y);
    const maxY = Math.max(f[2].y, f[3].y);
    const w = maxX - minX;
    const h = maxY - minY;
    if (w < 2 || h < 2) {
      ctx.restore();
      return;
    }
    ctx.strokeStyle = 'rgba(28,30,40,0.92)';
    ctx.lineWidth = Math.max(1.5, h * 0.26);
    const step = Math.max(5, w * 0.26);
    ctx.beginPath();
    for (let x = minX - h; x < maxX + h; x += step) {
      ctx.moveTo(x, maxY);
      ctx.lineTo(x + h, minY);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawBarrier(o) {
    const x0 = o.x - o.w / 2;
    const x1 = o.x + o.w / 2;
    const q = box3(x0, x1, 0.06, o.y1, o.z, o.z + o.len, '#ffd166', '#f5bd3c', '#b8860f');
    if (!q) return;
    hazardClip(q, '#f5bd3c');
    qrect(q.front, 0, 0, 1, 0.09, 'rgba(255,255,255,0.28)');
    qrect(q.front, 0, 0.93, 1, 1, 'rgba(0,0,0,0.25)');
    // feet
    const footL = proj(x0 + 0.12, 0, o.z + 0.2);
    const footR = proj(x1 - 0.12, 0, o.z + 0.2);
    ctx.fillStyle = '#3b4152';
    ctx.beginPath();
    ctx.ellipse(footL.x, footL.y, footL.s * 0.1, footL.s * 0.05, 0, 0, TAU);
    ctx.ellipse(footR.x, footR.y, footR.s * 0.1, footR.s * 0.05, 0, 0, TAU);
    ctx.fill();
  }

  function drawGantry(o) {
    const x0 = o.x - o.w / 2 - 0.14;
    const x1 = o.x + o.w / 2 + 0.14;
    box3(x0, x0 + 0.15, 0, o.y1, o.z, o.z + o.len, '#4d5878', '#3a4360', '#272d42');
    box3(x1 - 0.15, x1, 0, o.y1, o.z, o.z + o.len, '#4d5878', '#3a4360', '#272d42');
    const q = box3(x0, x1, o.y0, o.y1, o.z, o.z + o.len, '#ffd166', '#f5bd3c', '#b8860f');
    if (q) {
      hazardClip(q, '#f5bd3c');
      qrect(q.front, 0, 0, 1, 0.09, 'rgba(255,255,255,0.3)');
      qrect(q.front, 0, 0.92, 1, 1, 'rgba(0,0,0,0.22)');
      // warning lamp on the beam
      const lp = qpoint(q.front, 0.5, 0.5);
      const r = Math.max(3, (q.front[1].x - q.front[0].x) * 0.1);
      drawGlow('red', lp.x, lp.y, r * 2.6, 0.9);
    }
  }

  function drawCoin(c) {
    const p = proj(c.x, c.y, c.z);
    if (p.d < 1.2) return;
    const r = p.s * 0.33;
    if (r < 0.7) return;
    const spin = Math.abs(Math.cos(c.spin));
    const w = r * (0.2 + 0.8 * spin);

    drawGlow('gold', p.x, p.y, r * 2.2, 0.9);

    if (pal.bright > 0.2) {
      ctx.fillStyle = 'rgba(16,21,34,' + (0.5 * Math.min(1, pal.bright)).toFixed(3) + ')';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, Math.max(0.8, w) + r * 0.12, r * 1.12, 0, 0, TAU);
      ctx.fill();
    }

    const g2 = ctx.createLinearGradient(p.x - w, p.y - r, p.x + w, p.y + r);
    g2.addColorStop(0, '#fff6d0');
    g2.addColorStop(0.45, '#ffc857');
    g2.addColorStop(1, '#c07c12');
    ctx.fillStyle = g2;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, Math.max(0.6, w), r, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(110,64,0,0.5)';
    ctx.lineWidth = Math.max(0.8, r * 0.1);
    ctx.stroke();
    if (w > 4) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = Math.max(0.8, r * 0.09);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, w * 0.52, r * 0.52, 0, 0, TAU);
      ctx.stroke();
    }
  }

  function puGlyph(kind, x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (kind === 'fly') {
      // a little plane, nose up, wings swept back
      ctx.fillStyle = 'rgba(255,255,255,0.96)';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.72);
      ctx.lineTo(r * 0.13, -r * 0.08);
      ctx.lineTo(r * 0.66, r * 0.34);
      ctx.lineTo(r * 0.11, r * 0.2);
      ctx.lineTo(0, r * 0.66);
      ctx.lineTo(-r * 0.11, r * 0.2);
      ctx.lineTo(-r * 0.66, r * 0.34);
      ctx.lineTo(-r * 0.13, -r * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(24,80,112,0.55)';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.16, r * 0.07, r * 0.2, 0, 0, TAU);
      ctx.fill();
    } else if (kind === 'magnet') {
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = Math.max(1.2, r * 0.34);
      ctx.beginPath();
      ctx.arc(0, -r * 0.06, r * 0.44, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.44, -r * 0.06);
      ctx.lineTo(-r * 0.44, r * 0.56);
      ctx.moveTo(r * 0.44, -r * 0.06);
      ctx.lineTo(r * 0.44, r * 0.56);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,236,120,0.95)';
      ctx.lineWidth = Math.max(1.2, r * 0.34);
      ctx.beginPath();
      ctx.moveTo(-r * 0.44, r * 0.34);
      ctx.lineTo(-r * 0.44, r * 0.56);
      ctx.moveTo(r * 0.44, r * 0.34);
      ctx.lineTo(r * 0.44, r * 0.56);
      ctx.stroke();
    } else if (kind === 'shield') {
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.62);
      ctx.lineTo(r * 0.48, -r * 0.34);
      ctx.lineTo(r * 0.48, r * 0.1);
      ctx.quadraticCurveTo(r * 0.42, r * 0.52, 0, r * 0.66);
      ctx.quadraticCurveTo(-r * 0.42, r * 0.52, -r * 0.48, r * 0.1);
      ctx.lineTo(-r * 0.48, -r * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(30,120,92,0.9)';
      ctx.lineWidth = Math.max(1, r * 0.12);
      ctx.beginPath();
      ctx.moveTo(-r * 0.2, r * 0.02);
      ctx.lineTo(-r * 0.02, r * 0.22);
      ctx.lineTo(r * 0.24, -r * 0.18);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(40,28,4,0.9)';
      ctx.font = 'bold ' + Math.max(7, Math.round(r * 0.95)) + 'px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('x2', 0, r * 0.02);
    }
    ctx.restore();
  }

  function drawPickup(pk) {
    const p = proj(pk.x, pk.y, pk.z);
    if (p.d < 1.2) return;
    const r = p.s * 0.42;
    if (r < 1.1) return;
    const def = PU[pk.type];
    const g0 = proj(pk.x, 0.02, pk.z);
    const pulse = 0.5 + 0.5 * Math.sin(pk.spin * 1.7);

    if (p.y > g0.y) {
      const beam = ctx.createLinearGradient(p.x, p.y, g0.x, g0.y);
      beam.addColorStop(0, rgba(def.col, 0.42));
      beam.addColorStop(1, rgba(def.col, 0));
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(p.x - r * 0.66, p.y);
      ctx.lineTo(p.x + r * 0.66, p.y);
      ctx.lineTo(g0.x + r * 1.1, g0.y);
      ctx.lineTo(g0.x - r * 1.1, g0.y);
      ctx.closePath();
      ctx.fill();
    }

    ctx.strokeStyle = rgba(def.col, 0.34 + 0.2 * pulse);
    ctx.lineWidth = Math.max(1, r * 0.09);
    ctx.beginPath();
    ctx.ellipse(g0.x, g0.y, r * 0.92, r * 0.3, 0, 0, TAU);
    ctx.stroke();

    const halo = ctx.createRadialGradient(p.x, p.y, r * 0.2, p.x, p.y, r * 2.6);
    halo.addColorStop(0, rgba(def.col, 0.5));
    halo.addColorStop(0.5, rgba(def.col, 0.16));
    halo.addColorStop(1, rgba(def.col, 0));
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 2.6, 0, TAU);
    ctx.fill();

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(pk.spin);
    ctx.strokeStyle = rgba('#ffffff', 0.6);
    ctx.lineWidth = Math.max(1, r * 0.1);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.24, (i / 3) * TAU, (i / 3) * TAU + 0.7);
      ctx.stroke();
    }
    ctx.restore();

    const og = ctx.createLinearGradient(p.x - r, p.y - r, p.x + r, p.y + r);
    og.addColorStop(0, shade(def.col, 1.45));
    og.addColorStop(0.45, def.col);
    og.addColorStop(1, def.colD);
    ctx.fillStyle = og;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = rgba('#ffffff', 0.55);
    ctx.lineWidth = Math.max(1, r * 0.1);
    ctx.stroke();
    if (r > 6) puGlyph(def.glyph, p.x, p.y, r);
  }

  /* ---------------------------------------------------------- player */
  const CHARS = [
    {
      id: 'sami',
      name: 'سامي',
      price: 0,
      top: '#ff6a3d', topD: '#cf421c', topL: '#ff9068',
      pant: '#3b4f8c', pantD: '#293a6c',
      skin: '#f3c49b', skinD: '#dda57a', skinL: '#e9b78c',
      pack: '#26c6a6', packD: '#128e77',
      hair: '#2b1e16',
      head: 'cap', cap: '#22304e', capD: '#1a2540',
      shoe: '#f8faff', shoeD: '#c9d1e0',
      gear: 'pack', lower: 'pants',
      torso: 1, legW: 0.17, armW: 0.108, shoulder: 0.205, hipX: 0.12,
    },
    {
      id: 'samia',
      name: 'سامية',
      price: 0,
      top: '#e8467c', topD: '#b02c5b', topL: '#ff86ac',
      pant: '#3b3568', pantD: '#2a2750',
      skin: '#f6cba4', skinD: '#e0ad83', skinL: '#f0bd94',
      pack: '#2fd0b4', packD: '#128e77',
      hair: '#241a15',
      head: 'pony', tie: '#2fd0b4',
      shoe: '#ffffff', shoeD: '#d7d9e8',
      gear: 'belt', lower: 'pants',
      torso: 0.88, legW: 0.148, armW: 0.096, shoulder: 0.182, hipX: 0.107,
    },
    {
      id: 'samida',
      name: 'صميدة',
      price: 300,
      top: '#7ec242', topD: '#4d8c1c', topL: '#a6dd6c',
      pant: '#f0a92b', pantD: '#c07f14',
      skin: '#8d5a3b', skinD: '#6f452c', skinL: '#a06b48',
      pack: '#ffd166', packD: '#c99a2c',
      hair: '#22150f',
      head: 'afro', tie: '#ffd166',
      shoe: '#f8faff', shoeD: '#c9d1e0',
      gear: 'none', lower: 'wide',
      torso: 1.02, legW: 0.225, armW: 0.112, shoulder: 0.208, hipX: 0.122,
    },
    {
      id: 'abdeen',
      name: 'عابدين',
      price: 500,
      top: '#efe6d2', topD: '#cdc0a4', topL: '#fbf6ea',
      pant: '#efe6d2', pantD: '#cdc0a4',
      skirt: '#efe6d2', skirtD: '#d6c9ac',
      skin: '#c98f5f', skinD: '#a06f45', skinL: '#d9a072',
      hair: '#1b1512',
      head: 'tarboosh', cap: '#b3242a', capD: '#7d161b', tie: '#141018',
      shoe: '#4a3324', shoeD: '#2e2016',
      gear: 'vest', vest: '#2f3450', vestD: '#1c2038',
      lower: 'robe',
      torso: 1.07, legW: 0.17, armW: 0.112, shoulder: 0.218, hipX: 0.121,
    },
    {
      id: 'hanim',
      name: 'الفت هانم',
      price: 700,
      top: '#2f6b6b', topD: '#1d4b4b', topL: '#3f8787',
      pant: '#2f6b6b', pantD: '#1d4b4b',
      skirt: '#2f6b6b', skirtD: '#1d4b4b',
      skin: '#f0c39c', skinD: '#d9a67c', skinL: '#f7d3b1',
      pack: '#d8b45a', packD: '#a5832f',
      hair: '#2a1c16',
      head: 'hanim', cap: '#c9a24a', capD: '#9c7a2c', tie: '#efe3c8',
      shoe: '#8a2f3f', shoeD: '#631f2c',
      gear: 'bag', lower: 'dress',
      torso: 0.86, legW: 0.145, armW: 0.094, shoulder: 0.18, hipX: 0.104,
    },
    {
      id: 'felfel',
      name: 'فلفل',
      price: 1000,
      top: '#e8442e', topD: '#b32a18', topL: '#ff6b4f',
      pant: '#2b3350', pantD: '#1d2338',
      skin: '#c98a5c', skinD: '#a06a41', skinL: '#d99c6c',
      pack: '#ffd166', packD: '#c99a2c',
      hair: '#191110',
      head: 'spike', cap: '#191110', capD: '#0f0a09',
      shoe: '#ffffff', shoeD: '#cdd4e4',
      gear: 'none', lower: 'pants',
      torso: 1.16, legW: 0.208, armW: 0.122, shoulder: 0.218, hipX: 0.126,
    },
    {
      id: 'shalabi',
      name: 'شلبي',
      price: 1500,
      top: '#38507a', topD: '#22334f', topL: '#4c6b9e',
      pant: '#d9d3c2', pantD: '#b3ac99',
      skirt: '#38507a', skirtD: '#22334f',
      skin: '#e8b98e', skinD: '#c2936a', skinL: '#f2c9a1',
      pack: '#8f2a35', packD: '#631c24',
      hair: '#241a14',
      head: 'taqiyya', cap: '#2a2f42', capD: '#1a1e2c',
      shoe: '#2a2018', shoeD: '#181209',
      gear: 'none', lower: 'coat',
      torso: 0.92, legW: 0.132, armW: 0.086, shoulder: 0.174, hipX: 0.098,
    },
    {
      id: 'farfour',
      name: 'فرفور',
      price: 2500,
      top: '#d23a3a', topD: '#8f1f2a', topL: '#f06a5a',
      pant: '#1f2740', pantD: '#141a2c',
      skin: '#d9a06a', skinD: '#b07a48', skinL: '#e8b47e',
      pack: '#ffc33d', packD: '#c9962a',
      cape: '#8f1f2a', capeD: '#5e1119', capeL: '#ffc33d',
      hair: '#17110e',
      head: 'band', cap: '#ffc33d', capD: '#c9962a', tie: '#8f1f2a',
      shoe: '#ffd45e', shoeD: '#c9962a',
      gear: 'hero', lower: 'pants',
      torso: 1.1, legW: 0.182, armW: 0.116, shoulder: 0.225, hipX: 0.122,
    },
    {
      id: 'lulu',
      name: 'لولو',
      price: 3000,
      top: '#f0bb3c', topD: '#b8830f', topL: '#ffd873',
      pant: '#f0bb3c', pantD: '#b8830f',
      skirt: '#f0bb3c', skirtD: '#c08d16',
      skin: '#f3c9a2', skinD: '#d9a67c', skinL: '#fbdcbc',
      pack: '#ffe9a8', packD: '#c9962a',
      cape: '#ffcf4d', capeD: '#c08d16', capeL: '#fff0c0',
      hair: '#e8b53a', hairD: '#a9741a',
      head: 'longhair', cap: '#ffe9a8', capD: '#c9962a', tie: '#fff0c0',
      shoe: '#ffd45e', shoeD: '#b8830f',
      gear: 'cape', lower: 'skirt',
      capeTop: -1.33, capeBot: -0.8, capeW: 0.238, capeSh: 0.2,
      sparkle: '#fff6cf',
      torso: 0.9, legW: 0.142, armW: 0.092, shoulder: 0.184, hipX: 0.102,
    },
    {
      id: 'kahraman',
      name: 'كهرمان',
      price: 10000,
      top: '#ffd45e', topD: '#c9962a', topL: '#ffe9a8',
      pant: '#f2b93d', pantD: '#b8830f',
      skirt: '#3a1a52', skirtD: '#260f38',
      skin: '#e8b98e', skinD: '#c2936a', skinL: '#f2c9a1',
      pack: '#ffd45e', packD: '#c9962a',
      cape: '#4a1f6b', capeD: '#2a0f42', capeL: '#ffd45e',
      hair: '#1d1410',
      head: 'crown', cap: '#ffd45e', capD: '#c9962a', tie: '#b8342c',
      shoe: '#ffd45e', shoeD: '#b8830f',
      gear: 'legend', lower: 'coat', aura: '#ffd45e', armor: '#ffd45e', armorD: '#c9962a',
      torso: 1.04, legW: 0.168, armW: 0.108, shoulder: 0.212, hipX: 0.116,
    },
    {
      id: 'almaz',
      name: 'الماظ باشا',
      price: 15000,
      top: '#eaf7ff', topD: '#a9d3e8', topL: '#ffffff',
      pant: '#dff2fb', pantD: '#a9d3e8',
      skirt: '#eaf7ff', skirtD: '#b9dcee',
      skin: '#f0c9a4', skinD: '#d3a077', skinL: '#fbdcbb',
      pack: '#bfe9ff', packD: '#7fb8d8',
      cape: '#bfe6f7', capeD: '#7fb8d8', capeL: '#ffffff',
      hair: '#cfe9f6', hairD: '#8fbcd4',
      head: 'tiara', cap: '#dff4ff', capD: '#8fc4dd', tie: '#7fd4ff',
      shoe: '#eaf8ff', shoeD: '#a9d3e8',
      gear: 'legend', lower: 'robe', aura: '#9fe8ff', armor: '#e6f8ff', armorD: '#9fc9de',
      torso: 0.97, legW: 0.156, armW: 0.1, shoulder: 0.196, hipX: 0.11,
    },
    {
      id: 'moallem',
      name: 'المعلم',
      price: 20000,
      top: '#2b3350', topD: '#171d2e', topL: '#4a5578',
      pant: '#232a42', pantD: '#141926',
      skirt: '#2b3350', skirtD: '#171d2e',
      skin: '#d9a06a', skinD: '#b07a48', skinL: '#e8b47e',
      pack: '#ffd45e', packD: '#c9962a',
      cape: '#8c1f2a', capeD: '#5c1119', capeL: '#ffd45e',
      hair: '#cfd3dd', hairD: '#9aa0b0',
      head: 'bald', cap: '#ffd45e', capD: '#c9962a', tie: '#b8342c',
      shoe: '#2b2118', shoeD: '#17110c',
      gear: 'master', lower: 'coat', seal: '#ffd766',
      torso: 1.08, legW: 0.162, armW: 0.106, shoulder: 0.218, hipX: 0.116,
    },
  ];

  let activeChar = CHARS[0];
  let pctx = null;

  function charById(id) {
    for (let i = 0; i < CHARS.length; i++) if (CHARS[i].id === id) return CHARS[i];
    return CHARS[0];
  }

  /* ---- coin wallet + unlocked characters (saved on the device) ---- */
  function wallet() {
    const v = LS.get('metro.wallet', 0);
    return typeof v === 'number' && isFinite(v) && v > 0 ? Math.floor(v) : 0;
  }

  function setWallet(v) {
    const val = Math.max(0, Math.floor(v || 0));
    LS.set('metro.wallet', val);
    if (typeof UI !== 'undefined' && UI.syncWallet) UI.syncWallet();
    return val;
  }

  function ownedList() {
    const out = [];
    for (let i = 0; i < CHARS.length; i++) if (CHARS[i].price === 0) out.push(CHARS[i].id);
    const saved = LS.get('metro.owned', null);
    if (Array.isArray(saved)) {
      for (let i = 0; i < saved.length; i++) {
        const id = saved[i];
        if (typeof id === 'string' && out.indexOf(id) < 0 && charById(id) !== CHARS[0]) out.push(id);
      }
    }
    return out;
  }

  function isOwned(id) {
    return ownedList().indexOf(id) >= 0;
  }

  function setChar(id, persist) {
    const c = charById(id);
    if (!isOwned(c.id)) return activeChar; // a locked character can never be equipped
    activeChar = c;
    if (persist !== false) LS.set('metro.char', activeChar.id);
    if (typeof UI !== 'undefined' && UI.syncChars) UI.syncChars();
    return activeChar;
  }

  function drawPreview(cv, ch, phase) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(cv.clientWidth));
    const h = Math.max(1, Math.round(cv.clientHeight));
    const bw = Math.round(w * dpr);
    const bh = Math.round(h * dpr);
    if (cv.width !== bw || cv.height !== bh) {
      cv.width = bw;
      cv.height = bh;
    }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);

    const k = h / 2.06;
    g.save();
    g.translate(w / 2, h * 0.955);
    g.scale(k, k);
    g.fillStyle = 'rgba(4,6,12,0.38)';
    g.beginPath();
    g.ellipse(0, 0.02, 0.44, 0.115, 0, 0, TAU);
    g.fill();

    const prev = pctx;
    pctx = g;
    try {
      drawRunner(false, false, phase, 0, ch);
    } finally {
      pctx = prev;
    }
    g.restore();
  }

  function rrPath(x, y, w, h, r) {
    const g = pctx || ctx;
    const rr = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + rr, y);
    g.lineTo(x + w - rr, y);
    g.quadraticCurveTo(x + w, y, x + w, y + rr);
    g.lineTo(x + w, y + h - rr);
    g.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    g.lineTo(x + rr, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - rr);
    g.lineTo(x, y + rr);
    g.quadraticCurveTo(x, y, x + rr, y);
    g.closePath();
  }

  function drawPlayer() {
    const g = proj(P.x, 0, 0);
    const u = g.s;
    const air = P.y > 0.002;
    const slide = P.slide > 0;

    // ground shadow
    const shScale = 1 - clamp(P.y / 4, 0, 0.55);
    ctx.save();
    ctx.globalAlpha = 0.42 * shScale;
    ctx.fillStyle = '#04060c';
    ctx.beginPath();
    ctx.ellipse(g.x, g.y, u * 0.52 * shScale, u * 0.18 * shScale, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(g.x, g.y - P.y * u);
    ctx.scale(u * 1.14, u * 1.14);
    ctx.rotate(P.tilt);
    drawRunner(air, slide, P.phase, P.land, activeChar);
    ctx.restore();

    if (G.invuln > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(G.time * 16);
      ctx.save();
      ctx.globalAlpha = 0.28 + 0.3 * pulse;
      ctx.strokeStyle = '#ffd45e';
      ctx.lineWidth = Math.max(1.6, u * 0.055);
      ctx.beginPath();
      ctx.ellipse(g.x, g.y - P.y * u - u * 0.92, u * 0.62, u * 1.02, 0, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 0.14 + 0.14 * pulse;
      ctx.fillStyle = '#ffd45e';
      ctx.fill();
      ctx.restore();
    }

    const cy = g.y - P.y * u - u * 0.9;

    if (activeChar.seal) {
      // a rotating gold seal on the track under him, his alone
      const rot = G.time * 0.85;
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.strokeStyle = 'rgba(255,215,102,0.5)';
      ctx.lineWidth = Math.max(1, u * 0.028);
      ctx.beginPath();
      ctx.ellipse(0, 0, u * 0.9, u * 0.31, 0, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,236,168,0.42)';
      ctx.beginPath();
      ctx.ellipse(0, 0, u * 0.64, u * 0.22, 0, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,215,102,0.55)';
      for (let i = 0; i < 8; i++) {
        const a = rot + (i / 8) * TAU;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * u * 0.7, Math.sin(a) * u * 0.24);
        ctx.lineTo(Math.cos(a) * u * 0.94, Math.sin(a) * u * 0.33);
        ctx.stroke();
      }
      ctx.restore();
    }

    // fly: jet flame under his feet and a cyan glow around him
    if (puActive('fly')) {
      const fl = u * (0.78 + 0.14 * Math.sin(G.time * 24));
      const fy = g.y - P.y * u + u * 0.05;
      const fgl = ctx.createRadialGradient(g.x, cy, u * 0.15, g.x, cy, u * 1.25);
      fgl.addColorStop(0, 'rgba(140,225,255,0.3)');
      fgl.addColorStop(0.6, 'rgba(92,208,255,0.12)');
      fgl.addColorStop(1, 'rgba(92,208,255,0)');
      ctx.fillStyle = fgl;
      ctx.beginPath();
      ctx.arc(g.x, cy, u * 1.25, 0, TAU);
      ctx.fill();
      // three jets: one under each foot, one long centre flame
      for (let i = -1; i <= 1; i++) {
        const jx = g.x + i * u * 0.19;
        const len = i === 0 ? fl : fl * 0.62;
        const fg = ctx.createLinearGradient(jx, fy, jx, fy + len);
        fg.addColorStop(0, 'rgba(255,255,255,0.98)');
        fg.addColorStop(0.28, 'rgba(190,244,255,0.92)');
        fg.addColorStop(0.62, 'rgba(92,208,255,0.55)');
        fg.addColorStop(1, 'rgba(92,208,255,0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(jx - u * (i === 0 ? 0.16 : 0.1), fy);
        ctx.quadraticCurveTo(jx, fy + len * 1.35, jx + u * (i === 0 ? 0.16 : 0.1), fy);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(190,244,255,0.75)';
      ctx.lineWidth = Math.max(1, u * 0.02);
      ctx.beginPath();
      ctx.moveTo(g.x - u * 0.36, fy + u * 0.06);
      ctx.lineTo(g.x + u * 0.36, fy + u * 0.06);
      ctx.stroke();
    }

    // magnet: a red field ring spinning round him
    if (puActive('magnet')) {
      const sp = G.time * 2.4;
      ctx.save();
      ctx.translate(g.x, cy);
      ctx.rotate(sp);
      ctx.strokeStyle = 'rgba(255,107,94,0.5)';
      ctx.lineWidth = Math.max(1.2, u * 0.035);
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.ellipse(0, 0, u * (0.62 + i * 0.1), u * (0.3 + i * 0.06), 0, i, i + 1.15);
        ctx.stroke();
      }
      ctx.restore();
    }

    // shield: a glassy bubble he can see himself through
    if (puActive('shield')) {
      const pulse = 0.5 + 0.5 * Math.sin(G.time * 5.5);
      const r = u * 0.98;
      const bg = ctx.createRadialGradient(g.x - r * 0.3, cy - r * 0.35, r * 0.15, g.x, cy, r);
      bg.addColorStop(0, 'rgba(214,255,240,0.12)');
      bg.addColorStop(0.68, 'rgba(111,227,180,0.12)');
      bg.addColorStop(1, 'rgba(111,227,180,' + (0.34 + 0.14 * pulse).toFixed(3) + ')');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(g.x, cy, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(180,255,228,' + (0.45 + 0.25 * pulse).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1.2, u * 0.028);
      ctx.beginPath();
      ctx.arc(g.x, cy, r * 0.97, 0, TAU);
      ctx.stroke();
    }
  }

  function drawRunner(air, slide, phase, land, ch) {
    const g = pctx || ctx;
    const c = ch || activeChar;
    const ph = phase == null ? P.phase : phase;
    const landT = land == null ? P.land : land;
    const sw = Math.sin(ph);
    const bounce = air ? 0 : Math.abs(Math.cos(ph)) * 0.022;

    const HOOD = c.top;
    const HOOD_D = c.topD;
    const HOOD_L = c.topL;
    const PANT = c.pant;
    const PANT_D = c.pantD;
    const SKIN = c.skin;
    const PACK = c.pack;
    const PACK_D = c.packD;
    const HAIR = c.hair;
    const TW = c.torso;

    g.save();
    g.translate(0, -bounce);
    if (landT > 0) {
      const l = landT / 0.16;
      g.translate(0, 0.03 * l);
      g.scale(1 + 0.06 * l, 1 - 0.07 * l);
    }
    if (slide) {
      g.translate(0, 0.05);
      g.rotate(-0.09);
      g.scale(1.22, 0.44);
    }
    g.lineCap = 'round';
    g.lineJoin = 'round';

    if (c.aura) {
      const pulse = 0.5 + 0.5 * Math.sin((P.phase || 0) * 2.2);
      const ag = g.createRadialGradient(0, -1.0, 0.12, 0, -1.0, 1.08);
      ag.addColorStop(0, c.aura);
      ag.addColorStop(0.5, c.aura);
      ag.addColorStop(1, 'rgba(0,0,0,0)');
      g.save();
      g.globalAlpha = 0.22 + 0.12 * pulse;
      g.fillStyle = ag;
      g.beginPath();
      g.arc(0, -1.0, 1.08, 0, TAU);
      g.fill();
      g.restore();
    }

    if (c.sparkle) {
      // glitter orbiting the runner
      const n = 7;
      g.save();
      for (let i = 0; i < n; i++) {
        const t = (P.phase || 0) * 0.9 + i * 2.4;
        const rr = 0.42 + 0.16 * Math.sin(t * 1.3 + i);
        const sx = Math.sin(t + i * 1.7) * rr * 1.15;
        const sy = -0.95 + Math.cos(t * 1.1 + i * 2.1) * 0.5;
        const sz = 0.035 + 0.022 * Math.abs(Math.sin(t * 2 + i));
        g.globalAlpha = 0.42 + 0.36 * Math.abs(Math.sin(t * 1.6 + i));
        g.fillStyle = c.sparkle;
        g.beginPath();
        g.moveTo(sx, sy - sz * 2.1);
        g.quadraticCurveTo(sx + sz * 0.32, sy - sz * 0.32, sx + sz * 2.1, sy);
        g.quadraticCurveTo(sx + sz * 0.32, sy + sz * 0.32, sx, sy + sz * 2.1);
        g.quadraticCurveTo(sx - sz * 0.32, sy + sz * 0.32, sx - sz * 2.1, sy);
        g.quadraticCurveTo(sx - sz * 0.32, sy - sz * 0.32, sx, sy - sz * 2.1);
        g.fill();
      }
      g.restore();
    }

    /* ---------------- legs / lower garment ---------------- */
    const liftL = air ? 0.46 : Math.max(0, sw) * 0.18;
    const liftR = air ? 0.32 : Math.max(0, -sw) * 0.18;

    const drawShoe = (x, footY, shoeCol) => {
      g.save();
      g.translate(x, footY);
      g.fillStyle = shoeCol;
      rrPath(-0.085, -0.045, 0.17, 0.095, 0.045);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.75)';
      rrPath(-0.085, -0.045, 0.17, 0.032, 0.016);
      g.fill();
      g.fillStyle = 'rgba(20,26,44,0.55)';
      rrPath(-0.085, 0.03, 0.17, 0.022, 0.011);
      g.fill();
      g.restore();
    };

    const drawLeg = (x, lift, col, shoeCol) => {
      const hipY = -0.82;
      const footY = -Math.max(0.045, lift);
      const midY = (hipY + footY) / 2;
      g.strokeStyle = col;
      g.lineWidth = c.legW;
      g.beginPath();
      g.moveTo(x, hipY);
      g.quadraticCurveTo(x * (air ? 1.75 : 1.14), midY, x * (air ? 1.1 : 1.02), footY);
      g.stroke();
      drawShoe(x * 1.02, footY, shoeCol);
    };

    if (c.lower === 'robe' || c.lower === 'dress' || c.lower === 'coat' || c.lower === 'skirt') {
      const robe = c.lower === 'robe';
      const coat = c.lower === 'coat';
      const skirt = c.lower === 'skirt';
      const hem = robe ? -0.145 : coat ? -0.44 : skirt ? -0.4 : -0.35;
      const flare = robe ? 0.29 : coat ? 0.235 : skirt ? 0.265 : 0.3;
      const waist = robe ? 0.205 : coat ? 0.19 : skirt ? 0.172 : 0.185;
      const sway = Math.sin(ph) * 0.017;
      const gg = g.createLinearGradient(-flare * TW, -0.95, flare * TW, hem);
      gg.addColorStop(0, c.skirtD || c.pantD);
      gg.addColorStop(0.5, c.skirt || c.pant);
      gg.addColorStop(1, c.skirtD || c.pantD);
      g.beginPath();
      g.moveTo(-waist * TW, -0.97);
      g.lineTo(waist * TW, -0.97);
      g.quadraticCurveTo((waist + 0.03) * TW, -0.62, flare * TW + sway, hem);
      g.lineTo(-flare * TW + sway, hem);
      g.quadraticCurveTo(-(waist + 0.03) * TW, -0.62, -waist * TW, -0.97);
      g.closePath();
      g.fillStyle = gg;
      g.fill();
      // hem band + centre fold
      g.fillStyle = 'rgba(0,0,0,0.15)';
      rrPath(-flare * TW + sway, hem - 0.05, flare * 2 * TW, 0.05, 0.024);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.14)';
      g.lineWidth = 0.013;
      g.beginPath();
      g.moveTo(sway * 0.5, -0.9);
      g.lineTo(sway, hem + 0.03);
      g.stroke();
      if (skirt) {
        // pleats
        g.strokeStyle = 'rgba(0,0,0,0.16)';
        g.lineWidth = 0.014;
        for (let i = -2; i <= 2; i++) {
          g.beginPath();
          g.moveTo(i * 0.062 * TW, -0.92);
          g.lineTo(i * 0.088 * TW + sway, hem + 0.02);
          g.stroke();
        }
        g.fillStyle = 'rgba(255,255,255,0.22)';
        rrPath(-flare * TW + sway, hem - 0.03, flare * 2 * TW, 0.03, 0.014);
        g.fill();
      }
      if (coat) {
        // coat vent + lapel shading
        g.strokeStyle = 'rgba(0,0,0,0.22)';
        g.lineWidth = 0.016;
        g.beginPath();
        g.moveTo(0, -0.94);
        g.lineTo(sway * 0.4, hem + 0.04);
        g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.10)';
        rrPath(-flare * TW + sway, hem, flare * 0.55 * TW, 0.03, 0.014);
        g.fill();
      }
      if (!robe) {
        g.strokeStyle = c.skinD;
        g.lineWidth = c.legW * 0.92;
        g.beginPath();
        g.moveTo(-c.hipX, hem + 0.03);
        g.lineTo(-c.hipX * 1.02, -Math.max(0.05, liftL * 0.55));
        g.moveTo(c.hipX, hem + 0.03);
        g.lineTo(c.hipX * 1.02, -Math.max(0.05, liftR * 0.55));
        g.stroke();
      }
      drawShoe(-c.hipX * 1.02, -Math.max(0.05, liftL * 0.55), c.shoeD);
      drawShoe(c.hipX * 1.02, -Math.max(0.05, liftR * 0.55), c.shoe);
    } else {
      drawLeg(-c.hipX, liftL * 0.55, PANT_D, c.shoeD);
      drawLeg(c.hipX, liftR, PANT, c.shoe);
    }

    /* ---------------- torso ---------------- */
    const tg = g.createLinearGradient(-0.26 * TW, -1.38, 0.24 * TW, -0.78);
    tg.addColorStop(0, HOOD_L);
    tg.addColorStop(0.45, HOOD);
    tg.addColorStop(1, HOOD_D);
    g.beginPath();
    g.moveTo(-0.235 * TW, -1.36);
    g.quadraticCurveTo(-0.265 * TW, -1.05, -0.195 * TW, -0.80);
    g.lineTo(0.195 * TW, -0.80);
    g.quadraticCurveTo(0.265 * TW, -1.05, 0.235 * TW, -1.36);
    g.quadraticCurveTo(0, -1.42, -0.235 * TW, -1.36);
    g.closePath();
    g.fillStyle = tg;
    g.fill();

    // hem shadow
    g.fillStyle = 'rgba(90,20,0,0.22)';
    rrPath(-0.2 * TW, -0.87, 0.4 * TW, 0.07, 0.035);
    g.fill();

    /* ---------------- arms ---------------- */
    const swing = air ? 0.42 : sw * 0.5;
    const drawArm = (x, sgn, col) => {
      const sy = -1.30;
      const ex = x + sgn * 0.025 + swing * 0.04;
      const ey = -1.08;
      const hx = x + sgn * 0.035 + swing * 0.14;
      const hy = -0.88 - Math.abs(swing) * 0.05;
      g.strokeStyle = col;
      g.lineWidth = c.armW;
      g.beginPath();
      g.moveTo(x, sy);
      g.quadraticCurveTo(ex, ey, hx, hy);
      g.stroke();
      g.fillStyle = SKIN;
      g.beginPath();
      g.arc(hx, hy, 0.05, 0, TAU);
      g.fill();
    };
    drawArm(-c.shoulder, -1, HOOD_D);
    drawArm(c.shoulder, 1, HOOD);

    /* ---------------- gear ---------------- */
    if (c.gear === 'legend') {
      const fl = Math.sin(ph * 1.5) * 0.03 + (air ? 0.08 : 0);
      const capeTop = -1.36;
      const capeBot = -0.34 + fl;
      const cw = 0.34;
      const cg = g.createLinearGradient(-cw * TW, capeTop, cw * TW, capeBot);
      cg.addColorStop(0, c.capeD);
      cg.addColorStop(0.42, c.cape);
      cg.addColorStop(1, c.capeD);
      g.beginPath();
      g.moveTo(-0.225 * TW, capeTop);
      g.quadraticCurveTo(-cw * TW - 0.03, -0.95, -cw * TW + fl * 0.7, capeBot);
      g.quadraticCurveTo(0, capeBot + 0.1, cw * TW + fl * 0.7, capeBot);
      g.quadraticCurveTo(cw * TW + 0.03, -0.95, 0.225 * TW, capeTop);
      g.closePath();
      g.fillStyle = cg;
      g.fill();
      g.strokeStyle = c.capeL || '#ffd45e';
      g.lineWidth = 0.026;
      g.stroke();
      const ARM = c.armor || '#ffd45e';
      const ARMD = c.armorD || '#c9962a';
      g.fillStyle = ARM;
      rrPath(-0.262 * TW, -1.375, 0.092 * TW, 0.125, 0.036);
      g.fill();
      rrPath(0.17 * TW, -1.375, 0.092 * TW, 0.125, 0.036);
      g.fill();
      g.fillStyle = ARMD;
      rrPath(-0.258 * TW, -1.29, 0.084 * TW, 0.022, 0.011);
      g.fill();
      rrPath(0.174 * TW, -1.29, 0.084 * TW, 0.022, 0.011);
      g.fill();
      g.fillStyle = ARM;
      g.beginPath();
      g.arc(0, -1.15, 0.072, 0, TAU);
      g.fill();
      g.fillStyle = c.tie || '#f5911f';
      g.beginPath();
      g.arc(0, -1.15, 0.042, 0, TAU);
      g.fill();
      g.fillStyle = ARMD;
      g.beginPath();
      g.arc(0, -1.15, 0.02, 0, TAU);
      g.fill();
      g.strokeStyle = ARM;
      g.lineWidth = 0.014;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        g.beginPath();
        g.moveTo(Math.cos(a) * 0.078, -1.15 + Math.sin(a) * 0.078);
        g.lineTo(Math.cos(a) * 0.108, -1.15 + Math.sin(a) * 0.108);
        g.stroke();
      }
    } else if (c.gear === 'cape' || c.gear === 'hero') {
      const hero = c.gear === 'hero';
      const fl = Math.sin(ph * 1.7) * 0.028 + (air ? 0.07 : 0);
      const capeTop = c.capeTop != null ? c.capeTop : -1.35;
      const capeBot = (c.capeBot != null ? c.capeBot : (hero ? -0.5 : -0.44)) + fl;
      const cw = c.capeW != null ? c.capeW : (hero ? 0.315 : 0.275);
      const capeSh = c.capeSh != null ? c.capeSh : 0.215;
      const cg = g.createLinearGradient(-cw * TW, capeTop, cw * TW, capeBot);
      cg.addColorStop(0, c.capeD);
      cg.addColorStop(0.4, c.cape);
      cg.addColorStop(1, c.capeD);
      g.beginPath();
      g.moveTo(-capeSh * TW, capeTop);
      g.quadraticCurveTo(-cw * TW - 0.02, -0.98, -cw * TW + fl * 0.6, capeBot);
      g.quadraticCurveTo(0, capeBot + 0.085, cw * TW + fl * 0.6, capeBot);
      g.quadraticCurveTo(cw * TW + 0.02, -0.98, capeSh * TW, capeTop);
      g.closePath();
      g.fillStyle = cg;
      g.fill();
      g.strokeStyle = c.capeL || 'rgba(255,255,255,0.3)';
      g.lineWidth = 0.02;
      g.stroke();
      // collar roll
      g.fillStyle = c.capeD;
      rrPath(-0.238 * TW, -1.4, 0.476 * TW, 0.078, 0.036);
      g.fill();
      if (hero) {
        // gold shoulder guards + medallion
        g.fillStyle = '#ffd45e';
        rrPath(-0.252 * TW, -1.365, 0.082 * TW, 0.115, 0.032);
        g.fill();
        rrPath(0.17 * TW, -1.365, 0.082 * TW, 0.115, 0.032);
        g.fill();
        g.fillStyle = '#ffd45e';
        g.beginPath();
        g.arc(0, -1.17, 0.055, 0, TAU);
        g.fill();
        g.fillStyle = c.capeD;
        g.beginPath();
        g.arc(0, -1.17, 0.028, 0, TAU);
        g.fill();
      } else {
        // big bow at the waist
        g.fillStyle = c.capeL || '#f6e3c0';
        g.beginPath();
        g.moveTo(0, -1.02);
        g.quadraticCurveTo(-0.11, -1.11, -0.115, -0.99);
        g.quadraticCurveTo(-0.11, -0.9, 0, -1.0);
        g.quadraticCurveTo(0.11, -0.9, 0.115, -0.99);
        g.quadraticCurveTo(0.11, -1.11, 0, -1.02);
        g.closePath();
        g.fill();
        g.fillStyle = c.capeD;
        g.beginPath();
        g.arc(0, -1.0, 0.026, 0, TAU);
        g.fill();
      }
    } else if (c.gear === 'none') {
      // plain top, no bag: the silhouette comes from the garment
    } else if (c.gear === 'master') {
      // long teacher's coat: gold collar and centre trim, red sash, wooden pointer in his hand
      g.strokeStyle = '#8a5a2b';
      g.lineWidth = 0.042;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(0.15, -0.72);
      g.lineTo(0.47, -1.74);
      g.stroke();
      g.strokeStyle = '#f3e7cc';
      g.lineWidth = 0.03;
      g.beginPath();
      g.moveTo(0.445, -1.67);
      g.lineTo(0.475, -1.79);
      g.stroke();
      const cg2 = g.createLinearGradient(-0.24, -1.36, 0.24, -0.84);
      cg2.addColorStop(0, c.topD);
      cg2.addColorStop(0.5, c.top);
      cg2.addColorStop(1, c.topD);
      g.fillStyle = cg2;
      g.beginPath();
      g.moveTo(-0.215 * TW, -1.36);
      g.quadraticCurveTo(-0.252 * TW, -1.05, -0.202 * TW, -0.8);
      g.lineTo(0.202 * TW, -0.8);
      g.quadraticCurveTo(0.252 * TW, -1.05, 0.215 * TW, -1.36);
      g.closePath();
      g.fill();
      g.fillStyle = c.cap || '#ffd45e';
      rrPath(-0.198 * TW, -1.395, 0.396 * TW, 0.048, 0.024);
      g.fill();
      g.strokeStyle = c.cap || '#ffd45e';
      g.lineWidth = 0.02;
      g.beginPath();
      g.moveTo(0, -1.35);
      g.lineTo(0, -0.82);
      g.stroke();
      g.strokeStyle = c.cape || '#8c1f2a';
      g.lineWidth = 0.06;
      g.beginPath();
      g.moveTo(-0.168 * TW, -1.3);
      g.lineTo(0.158 * TW, -0.865);
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.2)';
      g.lineWidth = 0.015;
      g.beginPath();
      g.moveTo(-0.168 * TW, -1.3);
      g.lineTo(0.158 * TW, -0.865);
      g.stroke();
    } else if (c.gear === 'vest') {
      // dark waistcoat over a galabeya, sash across the back
      const vg = g.createLinearGradient(-0.24, -1.34, 0.24, -0.84);
      vg.addColorStop(0, c.vestD);
      vg.addColorStop(0.55, c.vest);
      vg.addColorStop(1, c.vestD);
      g.fillStyle = vg;
      g.beginPath();
      g.moveTo(-0.2 * TW, -1.35);
      g.quadraticCurveTo(-0.238 * TW, -1.08, -0.176 * TW, -0.84);
      g.lineTo(-0.024, -0.84);
      g.lineTo(-0.032, -1.37);
      g.closePath();
      g.fill();
      g.beginPath();
      g.moveTo(0.2 * TW, -1.35);
      g.quadraticCurveTo(0.238 * TW, -1.08, 0.176 * TW, -0.84);
      g.lineTo(0.024, -0.84);
      g.lineTo(0.032, -1.37);
      g.closePath();
      g.fill();
      g.strokeStyle = '#8f2a35';
      g.lineWidth = 0.052;
      g.beginPath();
      g.moveTo(-0.205 * TW, -0.905);
      g.lineTo(0.205 * TW, -0.905);
      g.stroke();
    } else if (c.gear === 'bag') {
      // gold clasp bag on a strap + a cream shawl over the shoulders
      g.strokeStyle = '#c9a24a';
      g.lineWidth = 0.022;
      g.beginPath();
      g.moveTo(-0.17, -1.33);
      g.quadraticCurveTo(-0.265, -1.05, -0.222, -0.94);
      g.stroke();
      g.fillStyle = c.pack;
      rrPath(-0.278, -0.995, 0.118, 0.104, 0.032);
      g.fill();
      g.fillStyle = c.packD;
      rrPath(-0.278, -0.995, 0.118, 0.026, 0.013);
      g.fill();
      g.fillStyle = 'rgba(232,220,192,0.94)';
      g.beginPath();
      g.moveTo(-0.238 * TW, -1.36);
      g.quadraticCurveTo(0, -1.275, 0.238 * TW, -1.36);
      g.quadraticCurveTo(0.17 * TW, -1.19, 0, -1.21);
      g.quadraticCurveTo(-0.17 * TW, -1.19, -0.238 * TW, -1.36);
      g.closePath();
      g.fill();
    } else if (c.gear === 'pack') {
      const pg = g.createLinearGradient(-0.16, -1.3, 0.16, -0.9);
      pg.addColorStop(0, '#3fe0bf');
      pg.addColorStop(1, PACK_D);
      rrPath(-0.155, -1.28, 0.31, 0.40, 0.085);
      g.fillStyle = pg;
      g.fill();
      // flap
      g.fillStyle = PACK;
      rrPath(-0.14, -1.26, 0.28, 0.13, 0.055);
      g.fill();
      // front pocket
      g.fillStyle = 'rgba(9,32,28,0.18)';
      rrPath(-0.115, -1.05, 0.23, 0.12, 0.05);
      g.fill();
      // zip line
      g.strokeStyle = 'rgba(8,30,26,0.35)';
      g.lineWidth = 0.014;
      g.beginPath();
      g.moveTo(-0.15, -1.115);
      g.lineTo(0.15, -1.115);
      g.stroke();
      // straps over the shoulders
      g.strokeStyle = '#b8371a';
      g.lineWidth = 0.05;
      g.beginPath();
      g.moveTo(-0.175, -1.34);
      g.lineTo(-0.21, -1.06);
      g.moveTo(0.175, -1.34);
      g.lineTo(0.21, -1.06);
      g.stroke();
    } else {
      // slim waist pouch
      const bg = g.createLinearGradient(-0.15, -0.96, 0.15, -0.78);
      bg.addColorStop(0, PACK);
      bg.addColorStop(1, PACK_D);
      g.fillStyle = bg;
      rrPath(-0.132 * TW, -0.968, 0.264 * TW, 0.128, 0.058);
      g.fill();
      g.fillStyle = 'rgba(9,32,28,0.22)';
      rrPath(-0.132 * TW, -0.90, 0.264 * TW, 0.03, 0.014);
      g.fill();
      // belt strap across the back
      g.strokeStyle = PACK_D;
      g.lineWidth = 0.026;
      g.beginPath();
      g.moveTo(-0.215 * TW, -0.925);
      g.lineTo(0.215 * TW, -0.925);
      g.stroke();
      // shoulder seam highlights
      g.strokeStyle = 'rgba(255,255,255,0.16)';
      g.lineWidth = 0.02;
      g.beginPath();
      g.moveTo(-0.19 * TW, -1.30);
      g.quadraticCurveTo(-0.2 * TW, -1.1, -0.16 * TW, -0.95);
      g.moveTo(0.19 * TW, -1.30);
      g.quadraticCurveTo(0.2 * TW, -1.1, 0.16 * TW, -0.95);
      g.stroke();
    }

    /* ---------------- neck + head ---------------- */
    g.fillStyle = c.skinD;
    rrPath(-0.048, -1.48, 0.096, 0.13, 0.035);
    g.fill();

    if (c.head === 'pony') {
      // hair mass behind the head
      g.fillStyle = HAIR;
      g.beginPath();
      g.ellipse(0, -1.548, 0.152, 0.164, 0, 0, TAU);
      g.fill();
      // ears
      g.fillStyle = c.skinL;
      g.beginPath();
      g.arc(-0.145, -1.548, 0.024, 0, TAU);
      g.arc(0.145, -1.548, 0.024, 0, TAU);
      g.fill();
      // side locks tucked close to the head
      g.fillStyle = HAIR;
      rrPath(-0.168, -1.60, 0.042, 0.15, 0.021);
      g.fill();
      rrPath(0.126, -1.60, 0.042, 0.15, 0.021);
      g.fill();
      // ponytail: tapered strand swinging with the stride
      const sway = Math.sin(ph * 0.85) * 0.045;
      g.beginPath();
      g.moveTo(-0.058, -1.655);
      g.quadraticCurveTo(-0.082 + sway, -1.44, -0.048 + sway * 1.8, -1.20);
      g.quadraticCurveTo(-0.014 + sway * 1.8, -1.155, 0.014 + sway * 1.8, -1.20);
      g.quadraticCurveTo(0.056 + sway, -1.44, 0.056, -1.655);
      g.closePath();
      g.fillStyle = HAIR;
      g.fill();
      // strand highlight
      g.strokeStyle = 'rgba(255,255,255,0.09)';
      g.lineWidth = 0.016;
      g.beginPath();
      g.moveTo(-0.018, -1.63);
      g.quadraticCurveTo(-0.03 + sway, -1.45, -0.014 + sway * 1.8, -1.24);
      g.stroke();
      // hair tie
      g.fillStyle = c.tie || PACK;
      rrPath(-0.046, -1.672, 0.092, 0.042, 0.021);
      g.fill();
    } else if (c.head === 'crown') {
      g.fillStyle = HAIR;
      g.beginPath();
      g.arc(0, -1.552, 0.144, 0, TAU);
      g.fill();
      g.fillStyle = c.skinL;
      g.beginPath();
      g.arc(-0.141, -1.548, 0.026, 0, TAU);
      g.arc(0.141, -1.548, 0.026, 0, TAU);
      g.fill();
      const cg2 = g.createLinearGradient(-0.16, -1.86, 0.16, -1.6);
      cg2.addColorStop(0, '#ffe9a8');
      cg2.addColorStop(0.45, c.cap);
      cg2.addColorStop(1, c.capD);
      g.fillStyle = cg2;
      g.beginPath();
      g.moveTo(-0.15, -1.6);
      g.lineTo(-0.15, -1.72);
      g.lineTo(-0.098, -1.665);
      g.lineTo(-0.05, -1.79);
      g.lineTo(0, -1.67);
      g.lineTo(0.05, -1.79);
      g.lineTo(0.098, -1.665);
      g.lineTo(0.15, -1.72);
      g.lineTo(0.15, -1.6);
      g.closePath();
      g.fill();
      g.fillStyle = c.capD;
      rrPath(-0.152, -1.625, 0.304, 0.032, 0.016);
      g.fill();
      g.fillStyle = c.tie || '#b8342c';
      g.beginPath();
      g.arc(0, -1.612, 0.026, 0, TAU);
      g.arc(-0.09, -1.612, 0.018, 0, TAU);
      g.arc(0.09, -1.612, 0.018, 0, TAU);
      g.fill();
    } else if (c.head === 'tiara') {
      // crystal tiara
      g.fillStyle = HAIR;
      g.beginPath();
      g.arc(0, -1.552, 0.143, 0, TAU);
      g.fill();
      g.fillStyle = c.skinL;
      g.beginPath();
      g.arc(-0.14, -1.548, 0.026, 0, TAU);
      g.arc(0.14, -1.548, 0.026, 0, TAU);
      g.fill();
      g.fillStyle = c.cap;
      rrPath(-0.148, -1.63, 0.296, 0.03, 0.015);
      g.fill();
      const gems = [[-0.1, -1.672, 0.036], [0, -1.726, 0.05], [0.1, -1.672, 0.036]];
      for (let i = 0; i < gems.length; i++) {
        const gx = gems[i][0];
        const gy = gems[i][1];
        const gr = gems[i][2];
        g.fillStyle = i === 1 ? '#ffffff' : c.cap;
        g.beginPath();
        g.moveTo(gx, gy - gr);
        g.lineTo(gx + gr * 0.72, gy);
        g.lineTo(gx, gy + gr);
        g.lineTo(gx - gr * 0.72, gy);
        g.closePath();
        g.fill();
        g.strokeStyle = c.capD;
        g.lineWidth = 0.012;
        g.stroke();
      }
      g.fillStyle = 'rgba(127,212,255,0.75)';
      g.beginPath();
      g.arc(0, -1.726, 0.016, 0, TAU);
      g.fill();
    } else if (c.head === 'longhair') {
      // long wavy hair with a gold band
      const swayH = Math.sin(ph * 0.9) * 0.02;
      g.fillStyle = HAIR;
      g.beginPath();
      g.moveTo(-0.155, -1.63);
      g.quadraticCurveTo(-0.2, -1.42, -0.165 + swayH, -1.16);
      g.quadraticCurveTo(-0.09, -1.1, 0, -1.12);
      g.quadraticCurveTo(0.09, -1.1, 0.165 + swayH, -1.16);
      g.quadraticCurveTo(0.2, -1.42, 0.155, -1.63);
      g.quadraticCurveTo(0, -1.74, -0.155, -1.63);
      g.closePath();
      g.fill();
      if (c.hairD) {
        g.strokeStyle = c.hairD;
        g.lineWidth = 0.018;
        g.stroke();
      }
      g.fillStyle = 'rgba(255,255,255,0.09)';
      g.beginPath();
      g.moveTo(-0.06, -1.66);
      g.quadraticCurveTo(-0.11, -1.4, -0.09 + swayH, -1.2);
      g.quadraticCurveTo(-0.05, -1.4, -0.02, -1.66);
      g.closePath();
      g.fill();
      // gold band
      g.fillStyle = c.cap || '#ffd45e';
      rrPath(-0.158, -1.645, 0.316, 0.036, 0.018);
      g.fill();
      g.fillStyle = '#b8342c';
      g.beginPath();
      g.arc(0, -1.627, 0.024, 0, TAU);
      g.fill();
    } else if (c.head === 'bald') {
      // shiny bald crown, grey hair round the sides, ears poking out
      g.fillStyle = c.hairD || '#9aa0b0';
      g.beginPath();
      g.ellipse(-0.118, -1.585, 0.062, 0.088, -0.18, 0, TAU);
      g.fill();
      g.beginPath();
      g.ellipse(0.118, -1.585, 0.062, 0.088, 0.18, 0, TAU);
      g.fill();
      g.fillStyle = c.hair || '#cfd3dd';
      rrPath(-0.138, -1.5, 0.276, 0.075, 0.035);
      g.fill();
      const dome = g.createLinearGradient(0, -1.71, 0, -1.44);
      dome.addColorStop(0, c.skinL || '#e8b47e');
      dome.addColorStop(0.7, c.skin || '#d9a06a');
      dome.addColorStop(1, c.skinD || '#b07a48');
      g.fillStyle = dome;
      g.beginPath();
      g.arc(0, -1.552, 0.148, 0, TAU);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.34)';
      g.beginPath();
      g.ellipse(-0.05, -1.645, 0.052, 0.03, -0.55, 0, TAU);
      g.fill();
      g.fillStyle = c.skinL || '#e8b47e';
      g.beginPath();
      g.arc(-0.142, -1.548, 0.027, 0, TAU);
      g.arc(0.142, -1.548, 0.027, 0, TAU);
      g.fill();
    } else if (c.head === 'band') {
      // short hair with a golden headband whose tails fly back
      g.fillStyle = HAIR;
      g.beginPath();
      g.arc(0, -1.552, 0.145, 0, TAU);
      g.fill();
      g.fillStyle = c.skinL;
      g.beginPath();
      g.arc(-0.142, -1.548, 0.027, 0, TAU);
      g.arc(0.142, -1.548, 0.027, 0, TAU);
      g.fill();
      g.fillStyle = c.cap || '#ffc33d';
      rrPath(-0.15, -1.622, 0.3, 0.042, 0.02);
      g.fill();
      // tails
      const tw2 = Math.sin(ph * 1.5) * 0.03;
      g.strokeStyle = c.tie || '#8f1f2a';
      g.lineWidth = 0.028;
      g.beginPath();
      g.moveTo(-0.145, -1.612);
      g.quadraticCurveTo(-0.235, -1.6 + tw2, -0.28, -1.53 + tw2);
      g.moveTo(0.145, -1.612);
      g.quadraticCurveTo(0.235, -1.6 - tw2, 0.28, -1.53 - tw2);
      g.stroke();
    } else if (c.head === 'spike') {
      // spiky hair: a jagged crown, widest at the tips
      g.fillStyle = HAIR;
      g.beginPath();
      g.arc(0, -1.552, 0.146, 0, TAU);
      g.fill();
      const spikes = [
        [-0.142, -1.60, 0.062], [-0.096, -1.68, 0.07], [-0.036, -1.73, 0.075],
        [0.03, -1.74, 0.075], [0.092, -1.69, 0.07], [0.142, -1.61, 0.062],
      ];
      for (let i = 0; i < spikes.length; i++) {
        const sx = spikes[i][0];
        const sy = spikes[i][1];
        const sw2 = spikes[i][2];
        g.beginPath();
        g.moveTo(sx - sw2, -1.60);
        g.lineTo(sx + sw2 * 0.12, sy - 0.055);
        g.lineTo(sx + sw2, -1.60);
        g.closePath();
        g.fill();
      }
      g.fillStyle = c.skinL;
      g.beginPath();
      g.arc(-0.142, -1.548, 0.027, 0, TAU);
      g.arc(0.142, -1.548, 0.027, 0, TAU);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.10)';
      g.beginPath();
      g.arc(-0.03, -1.64, 0.055, 0, TAU);
      g.fill();
    } else if (c.head === 'taqiyya') {
      // flat wool cap (طاقية), close-cropped hair under it
      g.fillStyle = HAIR;
      g.beginPath();
      g.arc(0, -1.552, 0.142, 0, TAU);
      g.fill();
      g.fillStyle = c.skinL;
      g.beginPath();
      g.arc(-0.14, -1.548, 0.026, 0, TAU);
      g.arc(0.14, -1.548, 0.026, 0, TAU);
      g.fill();
      g.fillStyle = c.cap;
      g.beginPath();
      g.ellipse(0, -1.638, 0.172, 0.082, 0, 0, TAU);
      g.fill();
      g.fillStyle = c.capD;
      rrPath(-0.172, -1.638, 0.344, 0.032, 0.016);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.13)';
      g.beginPath();
      g.ellipse(-0.045, -1.665, 0.072, 0.03, 0, 0, TAU);
      g.fill();
    } else if (c.head === 'afro') {
      // big curly volume: the widest silhouette of the cast
      g.fillStyle = HAIR;
      const curls = [
        [0, -1.6, 0.152], [-0.148, -1.6, 0.086], [0.148, -1.6, 0.086],
        [-0.104, -1.712, 0.088], [0.104, -1.712, 0.088], [0, -1.75, 0.09],
        [-0.168, -1.486, 0.078], [0.168, -1.486, 0.078],
        [-0.132, -1.408, 0.062], [0.132, -1.408, 0.062],
      ];
      for (let i = 0; i < curls.length; i++) {
        g.beginPath();
        g.arc(curls[i][0], curls[i][1], curls[i][2], 0, TAU);
        g.fill();
      }
      // highlight on the crown
      g.fillStyle = 'rgba(255,255,255,0.10)';
      g.beginPath();
      g.arc(-0.045, -1.7, 0.07, 0, TAU);
      g.fill();
      // headband
      g.fillStyle = c.tie || '#ffd166';
      rrPath(-0.128, -1.632, 0.256, 0.05, 0.025);
      g.fill();
      g.fillStyle = 'rgba(0,0,0,0.18)';
      rrPath(-0.128, -1.6, 0.256, 0.018, 0.009);
      g.fill();
    } else if (c.head === 'tarboosh') {
      // close-cropped hair, then a red tarboosh with a black tassel
      g.fillStyle = HAIR;
      g.beginPath();
      g.arc(0, -1.555, 0.142, 0, TAU);
      g.fill();
      g.fillStyle = c.skinL;
      g.beginPath();
      g.arc(-0.14, -1.55, 0.027, 0, TAU);
      g.arc(0.14, -1.55, 0.027, 0, TAU);
      g.fill();
      const tbg = g.createLinearGradient(-0.13, -1.88, 0.13, -1.6);
      tbg.addColorStop(0, '#d8483f');
      tbg.addColorStop(0.55, c.cap);
      tbg.addColorStop(1, c.capD);
      g.fillStyle = tbg;
      g.beginPath();
      g.moveTo(-0.128, -1.618);
      g.lineTo(0.128, -1.618);
      g.lineTo(0.108, -1.86);
      g.quadraticCurveTo(0, -1.902, -0.108, -1.86);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(0,0,0,0.2)';
      rrPath(-0.128, -1.64, 0.256, 0.028, 0.013);
      g.fill();
      // tassel swinging with the stride
      const tw = Math.sin(ph * 0.9) * 0.018;
      g.strokeStyle = '#151018';
      g.lineWidth = 0.017;
      g.beginPath();
      g.moveTo(0.015, -1.888);
      g.quadraticCurveTo(0.105, -1.905 + tw, 0.14, -1.838 + tw);
      g.stroke();
      g.fillStyle = '#151018';
      g.beginPath();
      g.arc(0.142, -1.828 + tw, 0.028, 0, TAU);
      g.fill();
    } else if (c.head === 'hanim') {
      // elegant tarha: smooth wrap, gold band, drape over the shoulders
      g.fillStyle = HAIR;
      g.beginPath();
      g.arc(0, -1.555, 0.14, 0, TAU);
      g.fill();
      g.fillStyle = 'rgba(239,227,200,0.96)';
      g.beginPath();
      g.moveTo(-0.168, -1.62);
      g.quadraticCurveTo(-0.176, -1.40, -0.132, -1.30);
      g.lineTo(0.132, -1.30);
      g.quadraticCurveTo(0.176, -1.40, 0.168, -1.62);
      g.closePath();
      g.fill();
      const hg = g.createLinearGradient(-0.16, -1.73, 0.16, -1.5);
      hg.addColorStop(0, '#f6eed9');
      hg.addColorStop(0.55, c.tie);
      hg.addColorStop(1, '#ded0ae');
      g.fillStyle = hg;
      g.beginPath();
      g.ellipse(0, -1.578, 0.172, 0.178, 0, Math.PI * 0.84, Math.PI * 2.16);
      g.closePath();
      g.fill();
      // gold band + jewel
      g.fillStyle = c.cap;
      rrPath(-0.172, -1.638, 0.344, 0.032, 0.016);
      g.fill();
      g.fillStyle = '#b8342c';
      g.beginPath();
      g.arc(0, -1.622, 0.024, 0, TAU);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.5)';
      g.beginPath();
      g.arc(-0.007, -1.629, 0.008, 0, TAU);
      g.fill();
      // drape folds
      g.strokeStyle = 'rgba(255,255,255,0.35)';
      g.lineWidth = 0.012;
      g.beginPath();
      g.moveTo(-0.09, -1.34);
      g.quadraticCurveTo(-0.1, -1.44, -0.086, -1.5);
      g.moveTo(0.09, -1.34);
      g.quadraticCurveTo(0.1, -1.44, 0.086, -1.5);
      g.stroke();
    } else {
      // hair (back of the head)
      g.fillStyle = HAIR;
      g.beginPath();
      g.arc(0, -1.555, 0.142, 0, TAU);
      g.fill();

      // ears
      g.fillStyle = c.skinL;
      g.beginPath();
      g.arc(-0.138, -1.552, 0.028, 0, TAU);
      g.arc(0.138, -1.552, 0.028, 0, TAU);
      g.fill();

      // cap dome (covers most of the head, rear view)
      g.fillStyle = c.cap || HOOD_D;
      g.beginPath();
      g.arc(0, -1.548, 0.152, Math.PI * 0.94, Math.PI * 2.06);
      g.closePath();
      g.fill();
      // cap band
      g.fillStyle = c.capD || '#1a2540';
      rrPath(-0.152, -1.585, 0.304, 0.042, 0.02);
      g.fill();
      // cap highlight
      g.fillStyle = 'rgba(255,255,255,0.14)';
      g.beginPath();
      g.arc(0, -1.548, 0.152, Math.PI * 1.12, Math.PI * 1.52);
      g.closePath();
      g.fill();
      // button
      g.fillStyle = '#ffc857';
      g.beginPath();
      g.arc(0, -1.70, 0.024, 0, TAU);
      g.fill();
    }

    // rim light on the shoulders
    g.strokeStyle = 'rgba(255,206,150,0.35)';
    g.lineWidth = 0.022;
    g.beginPath();
    g.moveTo(-0.225 * TW, -1.34);
    g.quadraticCurveTo(0, -1.4, 0.225 * TW, -1.34);
    g.stroke();

    g.restore();
  }

  /* -------------------------------------------------------- effects */
  function drawParticles() {
    for (let i = 0; i < G.particles.length; i++) {
      const p = G.particles[i];
      const pr = proj(p.x, p.y, p.z);
      if (pr.d < 0.9) continue;
      const a = clamp(p.life / p.max, 0, 1);
      const r = Math.max(0.8, pr.s * p.size);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  let vignette = null;
  function buildVignette() {
    const g = ctx.createRadialGradient(
      view.cx,
      view.h * 0.55,
      Math.min(view.w, view.h) * 0.35,
      view.cx,
      view.h * 0.55,
      Math.max(view.w, view.h) * 0.78
    );
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.55)');
    vignette = g;
  }

  function drawFx() {
    // speed streaks
    const t = clamp((G.speed - SPEED_START * 1.3) / (SPEED_MAX - SPEED_START), 0, 1);
    if (t > 0.02 && G.state !== 'over') {
      ctx.save();
      ctx.globalAlpha = t * 0.14;
      ctx.strokeStyle = '#d6e4ff';
      ctx.lineWidth = 1.6;
      const cy = view.horizon + view.h * 0.16;
      const tt = G.time * 1.4;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU + hash(i * 1.7) * 0.5;
        const r0 = view.w * (0.3 + hash(i * 3.3) * 0.14) + Math.sin(tt + i) * 8;
        const r1 = r0 + view.w * (0.16 + t * 0.2);
        ctx.beginPath();
        ctx.moveTo(view.cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.75);
        ctx.lineTo(view.cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * 0.75);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (vignette) {
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, view.w, view.h);
    }

    if (G.flash > 0.01) {
      ctx.fillStyle = 'rgba(255,64,48,' + (G.flash * 0.42).toFixed(3) + ')';
      ctx.fillRect(0, 0, view.w, view.h);
    }
  }

  function drawActors() {
    const list = [];
    for (let i = 0; i < G.obstacles.length; i++) list.push({ z: G.obstacles[i].z, o: G.obstacles[i] });
    for (let i = 0; i < G.coinsArr.length; i++) {
      if (!G.coinsArr[i].taken) list.push({ z: G.coinsArr[i].z, o: G.coinsArr[i] });
    }
    for (let i = 0; i < G.pickups.length; i++) {
      list.push({ z: G.pickups[i].z, o: G.pickups[i] });
    }
    list.sort((a, b) => b.z - a.z);

    let drewPlayer = false;
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (!drewPlayer && it.z < 0) {
        drawPlayer();
        drewPlayer = true;
      }
      if (it.o.pu) {
        drawPickup(it.o);
      } else if (it.o.type) {
        if (it.o.type === 'train') drawTrain(it.o);
        else if (it.o.type === 'barrier') drawBarrier(it.o);
        else drawGantry(it.o);
      } else {
        drawCoin(it.o);
      }
    }
    if (!drewPlayer) drawPlayer();
  }

  function draw(dt) {
    pal = currentPalette();
    frameTones();
    ctx.save();
    if (G.shake > 0.01) {
      const m = G.shake * G.shake * 16;
      ctx.translate(rand(-m, m), rand(-m, m));
    }
    drawSky();
    drawGround();
    drawTrack();
    drawCity();
    drawWalls();
    drawWallProps();
    drawActors();
    drawParticles();
    ctx.restore();
    drawWeather(dt || 0.016);
    drawFx();
  }

  /* ------------------------------------------------------------- UI */
  const UI = {
    el: {},
    lastScore: -1,
    lastCoins: -1,
    init() {
      const ids = [
        'scoreValue', 'coinValue', 'muteBtn', 'menuSound', 'menuSoundState', 'hud', 'menuScreen', 'playBtn',
        'menuBest', 'pauseScreen', 'resumeBtn', 'quitBtn', 'overScreen',
        'overScore', 'overBest', 'overCoins', 'recordTag', 'againBtn',
        'menuBtn', 'toast', 'overBadge', 'overWallet',
        'shopBtn', 'barName', 'barCoins', 'shopScreen', 'shopGrid',
        'shopCoins', 'shopBack', 'continueBtn', 'contCost',
      ];
      ids.forEach((id) => (this.el[id] = document.getElementById(id)));

      // power-up chips, built from the definitions so the names and colours never drift
      this.puEls = {};
      const bar = document.getElementById('puBar');
      if (bar) {
        const icons = {
          fly: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.6l9.2 19.2L12 16.4 2.8 20.8z" fill="currentColor"/></svg>',
          magnet: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h4v8a2 2 0 004 0V3h4v8a6 6 0 01-12 0z" fill="currentColor"/><path d="M6 8h4M14 8h4" stroke="rgba(0,0,0,0.45)" stroke-width="2.2"/></svg>',
          shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8 3v6c0 5-3.4 9-8 11-4.6-2-8-6-8-11V5z" fill="currentColor"/><path d="M8.4 12.2l2.4 2.4 4.6-5" fill="none" stroke="rgba(0,0,0,0.45)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
          double: '<b>&times;2</b>',
        };
        for (let i = 0; i < PU_ORDER.length; i++) {
          const k = PU_ORDER[i];
          const d = document.createElement('div');
          d.className = 'pu-chip';
          d.setAttribute('data-pu', k);
          d.style.setProperty('--pu', PU[k].col);
          d.innerHTML = '<span class="pu-ico">' + icons[k] + '</span><span class="pu-sec">0</span><i class="pu-fill"></i>';
          bar.appendChild(d);
          this.puEls[k] = { el: d, sec: d.querySelector('.pu-sec'), fill: d.querySelector('.pu-fill'), last: -1 };
        }
      }

      this.el.playBtn.addEventListener('click', (e) => {
        e.preventDefault();
        startRun();
      });
      this.el.continueBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        Sfx.unlock();
        if (!canContinue()) {
          this.toast('ناقصك ' + fmt(Math.max(0, continueCost() - wallet())) + ' عملة');
          return;
        }
        continueRun();
      });
      this.el.againBtn.addEventListener('click', (e) => {
        e.preventDefault();
        startRun();
      });
      this.el.menuBtn.addEventListener('click', (e) => {
        e.preventDefault();
        goMenu();
      });
      this.el.resumeBtn.addEventListener('click', (e) => {
        e.preventDefault();
        resume();
      });
      this.el.quitBtn.addEventListener('click', (e) => {
        e.preventDefault();
        goMenu();
      });
      const toggleMute = (e) => {
        e.preventDefault();
        e.stopPropagation();
        Sfx.unlock();
        Sfx.setMuted(!Sfx.muted);
        this.syncMute();
        // on the start screen the switch says its own state under it, so no toast
        // there: a toast would land on the swipe hints at the bottom of the card
        if (e.currentTarget !== this.el.menuSound) {
          this.toast(Sfx.muted ? 'الصوت مقفول' : 'الصوت شغال');
        }
      };
      this.el.muteBtn.addEventListener('click', toggleMute);
      if (this.el.menuSound) this.el.menuSound.addEventListener('click', toggleMute);

      this.el.shopBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        Sfx.unlock();
        this.showShop();
      });
      this.el.shopBack.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.showMenu();
      });

      this.buildShop();
      this.syncMute();
      this.syncChars();
      this.syncWallet();
      this.el.menuBest.textContent = fmt(G.best);
    },
    syncMute() {
      if (this.el.menuSoundState) {
        this.el.menuSoundState.textContent = Sfx.muted ? 'مقفول' : 'شغال';
      }
      [this.el.muteBtn, this.el.menuSound].forEach((btn) => {
        if (!btn) return;
        btn.classList.toggle('muted', Sfx.muted);
        btn.setAttribute('aria-pressed', Sfx.muted ? 'true' : 'false');
        btn.setAttribute('aria-label', Sfx.muted ? 'الصوت مقفول' : 'الصوت شغال');
      });
    },
    syncChars() {
      if (this.el.barName) this.el.barName.textContent = activeChar.name;
      this.tickPreviews(0.35);
    },
    syncWallet() {
      const b = fmt(wallet());
      if (this.el.barCoins) this.el.barCoins.textContent = b;
      if (this.el.shopCoins) this.el.shopCoins.textContent = b;
      if (this.el.overWallet) this.el.overWallet.textContent = b;
    },
    tickPreviews(t) {
      const nodes = document.querySelectorAll('.pv');
      for (let i = 0; i < nodes.length; i++) {
        const cv = nodes[i];
        const host = cv.closest('[data-char]') || cv.parentNode;
        if (!cv || !host || !host.offsetParent) continue;
        const id = host.getAttribute('data-char') || activeChar.id;
        drawPreview(cv, charById(id), t * 9 + i * 0.7);
      }
    },
    buildShop() {
      const grid = this.el.shopGrid;
      if (!grid) return;
      grid.innerHTML = '';
      this.cards = [];
      for (let i = 0; i < CHARS.length; i++) {
        const c = CHARS[i];
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'shop-card';
        card.setAttribute('data-char', c.id);
        const cv = document.createElement('canvas');
        cv.className = 'cv pv';
        cv.setAttribute('aria-hidden', 'true');
        const nm = document.createElement('span');
        nm.className = 'nm';
        nm.textContent = c.name;
        const pr = document.createElement('span');
        pr.className = 'pr';
        const ic = document.createElement('span');
        ic.className = 'coin-ico';
        ic.setAttribute('aria-hidden', 'true');
        ic.appendChild(document.createElement('i'));
        const amt = document.createElement('span');
        amt.className = 'amt';
        pr.appendChild(ic);
        pr.appendChild(amt);
        card.appendChild(cv);
        card.appendChild(nm);
        card.appendChild(pr);
        card.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          Sfx.unlock();
          this.onCard(c);
        });
        grid.appendChild(card);
        this.cards.push({ ch: c, el: card, amt: amt });
      }
      this.syncShop();
    },
    syncShop() {
      if (!this.cards) return;
      const owned = ownedList();
      const bal = wallet();
      for (let i = 0; i < this.cards.length; i++) {
        const k = this.cards[i];
        const c = k.ch;
        const has = owned.indexOf(c.id) >= 0;
        const sel = activeChar.id === c.id;
        k.el.classList.toggle('owned', has);
        k.el.classList.toggle('locked', !has);
        k.el.classList.toggle('sel', sel && has);
        k.el.classList.remove('confirm');
        if (has) {
          k.amt.textContent = sel ? 'مختارة' : 'مملوكة';
          k.el.querySelector('.pr').classList.remove('short');
        } else {
          k.amt.textContent = fmt(c.price);
          k.el.querySelector('.pr').classList.toggle('short', bal < c.price);
        }
      }
      if (this.el.shopCoins) this.el.shopCoins.textContent = fmt(bal);
    },
    onCard(c) {
      const bal = wallet();
      const has = isOwned(c.id);
      if (has) {
        if (activeChar.id !== c.id) {
          setChar(c.id);
          Sfx.coin();
          this.toast(c.name + ' اتلبست');
        }
        this.syncChars();
        this.syncShop();
        return;
      }
      const k = this.cards ? this.cards.find((x) => x.ch.id === c.id) : null;
      if (bal < c.price) {
        Sfx.crash();
        this.toast('ناقصك ' + fmt(c.price - bal) + ' عملة');
        if (k) {
          k.el.classList.remove('confirm');
          k.el.querySelector('.pr').classList.add('short');
        }
        return;
      }
      if (this._buyId !== c.id) {
        this._buyId = c.id;
        clearTimeout(this._buyT);
        this._buyT = setTimeout(() => {
          this._buyId = null;
          this.syncShop();
        }, 3200);
        if (k) {
          k.amt.textContent = 'تأكيد؟';
          k.el.classList.add('confirm');
        }
        Sfx.lane();
        return;
      }
      this._buyId = null;
      clearTimeout(this._buyT);
      const owned = ownedList();
      owned.push(c.id);
      LS.set('metro.owned', owned);
      setWallet(bal - c.price);
      setChar(c.id);
      Sfx.fanfare();
      this.toast('مبروك! ' + c.name + ' اتفتحت');
      this.syncChars();
      this.syncShop();
      this.syncWallet();
    },
    showShop() {
      this.el.shopScreen.classList.add('show');
      this.syncWallet();
      this.syncShop();
      this.tickPreviews(0.4);
    },
    hud(on) {
      this.el.hud.classList.toggle('on', !!on);
    },
    hideAll() {
      ['menuScreen', 'pauseScreen', 'overScreen', 'shopScreen'].forEach((k) =>
        this.el[k].classList.remove('show')
      );
    },
    showMenu() {
      this.hideAll();
      this.el.menuBest.textContent = fmt(G.best);
      this.el.menuScreen.classList.add('show');
      this.syncChars();
      this.syncWallet();
      this.hud(false);
    },
    showPause() {
      this.el.pauseScreen.classList.add('show');
    },
    showOver(score, coins, record, earned) {
      this.el.overScore.textContent = fmt(score);
      this.el.overBest.textContent = fmt(G.best);
      this.el.overCoins.textContent = '+' + fmt(earned == null ? coins : earned);
      this.syncWallet();
      this.el.overBadge.textContent = 'خبطت!';
      this.el.recordTag.hidden = !record;
      this.syncContinue();
      this.el.overScreen.classList.add('show');
      if (record) Sfx.fanfare();
    },
    syncContinue() {
      const b = this.el.continueBtn;
      if (!b) return;
      const price = continueCost();
      if (this.el.contCost) this.el.contCost.textContent = fmt(price);
      const ok = wallet() >= price;
      b.classList.toggle('short', !ok);
      b.setAttribute('aria-disabled', ok ? 'false' : 'true');
    },
    syncHud() {
      if (G.score !== this.lastScore) {
        this.lastScore = G.score;
        this.el.scoreValue.textContent = fmt(G.score);
      }
      if (G.coins !== this.lastCoins) {
        this.lastCoins = G.coins;
        this.el.coinValue.textContent = fmt(G.coins);
      }
    },
    syncPower() {
      if (!this.puEls) return;
      for (let i = 0; i < PU_ORDER.length; i++) {
        const k = PU_ORDER[i];
        const o = this.puEls[k];
        if (!o) continue;
        const t = puT[k];
        const on = t > 0.001;
        if (o.on !== on) {
          o.on = on;
          o.el.classList.toggle('on', on);
          if (!on) o.last = -1;
        }
        if (!on) continue;
        o.fill.style.transform = 'scaleX(' + Math.max(0, Math.min(1, t / PU[k].dur)).toFixed(3) + ')';
        const sec = Math.ceil(t);
        if (sec !== o.last) {
          o.last = sec;
          o.sec.textContent = sec;
        }
      }
    },
    toast(msg) {
      const t = this.el.toast;
      t.textContent = msg;
      t.classList.add('show');
      clearTimeout(this._tt);
      this._tt = setTimeout(() => t.classList.remove('show'), 1400);
    },
  };

  /* --------------------------------------------------------- control */
  function startRun() {
    Sfx.unlock();
    cityIdx = peekCity();
    LS.set('metro.city', cityIdx);
    resetRun();
    G.state = 'play';
    UI.hideAll();
    UI.hud(true);
    UI.lastScore = -1;
    UI.lastCoins = -1;
    UI.syncHud();
  }

  function goMenu() {
    G.state = 'menu';
    resetRun();
    UI.showMenu();
  }

  function pause() {
    if (G.state !== 'play') return;
    G.state = 'paused';
    UI.showPause();
  }

  function resume() {
    if (G.state !== 'paused') return;
    G.state = 'play';
    UI.hideAll();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && G.state === 'play') pause();
  });
  window.addEventListener('blur', () => {
    if (G.state === 'play') pause();
  });

  /* ------------------------------------------------------------ loop */
  let lastT = 0;
  let acc = 0;
  let fpsAcc = 0;
  let fpsN = 0;
  let fps = 60;
  let perfLow = 0;
  const FIXED = 1 / 120;

  function frame(ts) {
    if (!lastT) lastT = ts;
    let dt = (ts - lastT) / 1000;
    lastT = ts;
    if (dt > 0.12) dt = 0.12;
    if (dt < 0) dt = 0;

    fpsAcc += dt;
    fpsN++;
    if (fpsAcc >= 0.5) {
      fps = fpsN / fpsAcc;
      fpsAcc = 0;
      fpsN = 0;
      // adaptive render scale: step down once on slow devices
      if (G.state === 'play') {
        if (fps < 45) perfLow++;
        else perfLow = Math.max(0, perfLow - 1);
        if (perfLow >= 3 && perfQuality > 0.7) {
          perfQuality = Math.max(0.7, perfQuality - 0.15);
          perfLow = 0;
          resize();
        }
      }
    }

    acc += dt;
    let guard = 0;
    while (acc >= FIXED && guard < 14) {
      step(FIXED);
      acc -= FIXED;
      guard++;
    }
    if (guard >= 14) acc = 0;

    draw(dt);
    if (G.state === 'menu') UI.tickPreviews(G.time);
    requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------ boot */
  let resizeTimer = 0;
  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resize();
      buildVignette();
    }, 90);
  }

  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);

  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });

  // keep iOS audio alive after interruptions
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) Sfx.unlock();
  });

  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol === 'file:') return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }

  function boot() {
    registerSW();
    resize();
    buildVignette();
    UI.init();
    setChar(LS.get('metro.char', 'sami'), false);
    resetRun();
    G.state = 'menu';
    UI.showMenu();

    // branded splash, dismissed once the menu is ready
    const splash = document.getElementById('splash');
    if (splash) {
      setTimeout(() => {
        splash.classList.add('hide');
        setTimeout(() => {
          if (splash.parentNode) splash.parentNode.removeChild(splash);
        }, 620);
      }, 950);
    }

    requestAnimationFrame(frame);
  }

  // small debug surface used by the automated playtest
  window.__metro = {
    get state() {
      return G.state;
    },
    get score() {
      return G.score;
    },
    get coins() {
      return G.coins;
    },
    get best() {
      return G.best;
    },
    get speed() {
      return G.speed;
    },
    get fps() {
      return fps;
    },
    get obstacles() {
      return G.obstacles.length;
    },
    get player() {
      return { x: P.x, y: P.y, lane: P.lane, slide: P.slide, air: P.air };
    },
    start: startRun,
    menu: goMenu,
    hit: hit,
    setSpeed(v) {
      G.speed = v;
    },
    setDist(v) {
      G.dist = v;
    },
    freeze(v) {
      G.frozen = !!v;
    },
    setPlayer(o) {
      if (o.lane != null) {
        P.lane = o.lane;
        P.x = laneX(o.lane);
      }
      if (o.y != null) {
        P.y = o.y;
        P.air = o.y > 0.02;
        P.vy = 0;
      }
      if (o.slide != null) P.slide = o.slide;
      if (o.tilt != null) P.tilt = o.tilt;
    },
    addTrain: addTrain,
    addBarrier: addBarrier,
    addGantry: addGantry,
    snapshot() {
      return {
        state: G.state,
        score: G.score,
        coins: G.coins,
        speed: G.speed,
        player: { lane: P.lane, x: P.x, y: P.y, slide: P.slide, air: P.air },
        obstacles: G.obstacles.map((o) => ({ type: o.type, lane: o.lane, z: o.z, len: o.len })),
      };
    },
    setEnv(id, t) {
      const i = typeof id === 'number' ? id : ENVS.findIndex((e) => e.id === id);
      if (i < 0) return null;
      startEnv(i, true);
      if (t != null) {
        env.prev = i;
        env.cur = i;
        env.t = t;
      }
      pal = currentPalette();
      announceCity(i);
      return ENVS[i].id;
    },
    fadeEnv(id, t) {
      const i = typeof id === 'number' ? id : ENVS.findIndex((e) => e.id === id);
      if (i < 0) return null;
      startEnv(i, false);
      env.t = t == null ? 0.5 : t;
      hideCity();
      return ENVS[i].id;
    },
    get env() {
      return {
        id: ENVS[env.cur].id,
        prev: ENVS[env.prev].id,
        t: env.t,
        dist: G.dist,
        next: nextEnvDist,
      };
    },
    envs: ENVS.map((e) => e.id),
    cities: CITY_CYCLE.slice(),
    get city() {
      return ENVS[env.cur].id;
    },
    get cityName() {
      return ENVS[env.cur].name;
    },
    get cityChip() {
      const chip = document.getElementById('cityChip');
      return {
        shown: !!(chip && chip.classList.contains('show')),
        text: (document.getElementById('cityName') || {}).textContent || '',
      };
    },
    get fadeT() {
      return env.t;
    },
    chars: CHARS.map((c) => c.id),
    get wallet() {
      return wallet();
    },
    get owned() {
      return ownedList();
    },
    setWallet: setWallet,
    buy(id) {
      const c = charById(id);
      const owned = ownedList();
      if (owned.indexOf(c.id) >= 0) return owned;
      if (wallet() < c.price) return owned;
      owned.push(c.id);
      LS.set('metro.owned', owned);
      setWallet(wallet() - c.price);
      return ownedList();
    },
    shop() {
      UI.showShop();
    },
    continueRun: continueRun,
    canContinue: canContinue,
    get continueCost() {
      return continueCost();
    },
    get continues() {
      return contCount;
    },
    get invuln() {
      return G.invuln;
    },
    shopCards() {
      return Array.prototype.map.call(document.querySelectorAll('.shop-card'), (n) => ({
        id: n.getAttribute('data-char'),
        text: n.textContent.trim(),
        cls: n.className,
      }));
    },
    get char() {
      return activeChar.id;
    },
    setChar(id) {
      setChar(id);
      return activeChar.id;
    },
    addCoin: addCoin,
    coinLine: coinLine,
    coinArc: coinArc,
    spawnPu(type, lane, z) {
      return spawnPickup(type, lane == null ? 1 : lane, z == null ? 12 : z);
    },
    givePu(k) {
      givePower(k);
      return puT[k];
    },
    get pu() {
      return { fly: puT.fly, magnet: puT.magnet, shield: puT.shield, double: puT.double };
    },
    get puDefs() {
      return PU_ORDER.map((k) => ({ id: k, name: PU[k].name, dur: PU[k].dur }));
    },
    get pickups() {
      return G.pickups.map((p) => ({ type: p.type, lane: Math.round(p.x / LANE_W) + 1, z: +p.z.toFixed(1) }));
    },
    clearPu() {
      clearPowers();
    },
    get audio() {
      return {
        state: Sfx.ctx ? Sfx.ctx.state : null,
        primed: !!Sfx._primed,
        muted: Sfx.muted,
      };
    },
    wakeAudio() {
      Sfx.wake();
      return this.audio;
    },
    clearWorld() {
      G.obstacles.length = 0;
      G.coinsArr.length = 0;
      G.nextSpawnZ = G.dist + 9999;
    },
    version: '1.0.0',
  };

  boot();
})();
