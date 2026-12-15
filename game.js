// The Dovecote Post v0.4.0 — 3D dawn-village pigeon-post routing
// puzzle (Three.js 0.160.0, pinned CDN, no build step).
// Flip junction perches (free), Loose the flock one hop per turn,
// deliver every letter to its matching cote before the dawn bell.
// Pure rules live in physics.js; this file is view + input + audio.
import * as THREE from 'three';
import {
  VERSION, COLOURS, ROUTES, nodeById, junctions, createState,
  applyFlip, applyLoose, applyRescue, RESCUE_COST, tipsFor,
  hawkNodeAt, gustFor, deliveredCount, scoreFor, rankFor, outgoing,
} from './physics.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const easeOutBack = (t) => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

// ---------- save ----------
const SAVE_KEY = 'dovecote-post-save-v1';
let save = { unlocked: 1, best: {}, seed: 0, tipsBanked: {}, settings: { volume: 80, shake: true, flash: true, music: true, muted: false } };
try {
  const raw = localStorage.getItem(SAVE_KEY);
  if (raw) save = { ...save, ...JSON.parse(raw), settings: { ...save.settings, ...(JSON.parse(raw).settings || {}) } };
} catch { /* fresh post book */ }
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode */ } }
const params = new URLSearchParams(location.search);
if (params.get('unlock') === '1') save.unlocked = ROUTES.length;

// ---------- audio (Web Audio, all synthesized) ----------
const Audio_ = {
  ctx: null, master: null, musicBus: null, musicTimer: null, noteIdx: 0,
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.ratio.value = 6;
      this.master.connect(comp); comp.connect(this.ctx.destination);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.9;
      this.musicBus.connect(this.master);
      this.applyVolume();
      this.startMusic();
    } catch { /* no audio in this browser */ }
  },
  applyVolume() {
    if (!this.master) return;
    this.master.gain.value = save.settings.muted ? 0 : (save.settings.volume / 100) * 0.9;
  },
  tone(freq, dur, { type = 'sine', gain = 0.16, slide = null, delay = 0, music = false } = {}) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(music && this.musicBus ? this.musicBus : this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  },
  noise(dur, { gain = 0.1, freq = 1400, delay = 0 } = {}) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const filter = this.ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.value = gain;
    src.connect(filter); filter.connect(g); g.connect(this.master);
    src.start(t0);
  },
  flip() { // wood creak -> brass swing whoosh; the settle tick lands with the spring
    this.noise(0.09, { gain: 0.1, freq: 420 });
    this.noise(0.16, { gain: 0.07, freq: 1500, delay: 0.05 });
    this.tone(340, 0.14, { type: 'triangle', gain: 0.07, slide: 520, delay: 0.04 });
  },
  settleTick() { this.tone(1240, 0.07, { type: 'triangle', gain: 0.06 }); this.noise(0.04, { gain: 0.06, freq: 2400 }); },
  denial() { this.tone(150, 0.16, { type: 'square', gain: 0.05, slide: 110 }); this.noise(0.08, { gain: 0.07, freq: 300 }); },
  takeoff(i = 0) { this.noise(0.14, { gain: 0.1, freq: 800 + i * 120 }); this.coo(i * 0.03); },
  land(i = 0) { this.noise(0.07, { gain: 0.06, freq: 500 }); this.tone(240 + i * 30, 0.1, { type: 'triangle', gain: 0.05, slide: 180 }); },
  toll() { this.tone(392, 1.4, { gain: 0.13 }); this.tone(587, 0.9, { gain: 0.05 }); this.tone(196, 1.6, { gain: 0.08 }); },
  coo(delay = 0) {
    this.tone(520, 0.16, { gain: 0.07, slide: 390, delay });
    this.tone(470, 0.2, { gain: 0.06, slide: 350, delay: delay + 0.17 });
  },
  flutter(n = 2) { for (let i = 0; i < 4 + n; i++) this.noise(0.06, { gain: 0.08, freq: 700 + i * 140, delay: i * 0.06 }); },
  duckMusic() {
    if (!this.ctx || !this.musicBus) return;
    const t = this.ctx.currentTime;
    this.musicBus.gain.cancelScheduledValues(t);
    this.musicBus.gain.setValueAtTime(this.musicBus.gain.value, t);
    this.musicBus.gain.linearRampToValueAtTime(0.28, t + 0.08);
    this.musicBus.gain.linearRampToValueAtTime(0.9, t + 1.15);
  },
  bell() {
    this.tone(1180, 0.9, { gain: 0.14 }); this.tone(1770, 0.6, { gain: 0.06 });
    this.tone(880, 1.1, { gain: 0.08, delay: 0.02 });
  },
  delivered(i = 0) {
    this.bell(); this.coo(0.1 + i * 0.12);
    [660, 880, 990, 1320].forEach((f, j) => this.tone(f, 0.24, { type: 'triangle', gain: 0.08, delay: i * 0.14 + j * 0.08 }));
  },
  wrong() { this.tone(300, 0.22, { type: 'triangle', gain: 0.1, slide: 190 }); this.coo(0.05); },
  win() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.4, { type: 'triangle', gain: 0.12, delay: i * 0.13 })); this.bell(); },
  lose() { [392, 330, 262].forEach((f, i) => this.tone(f, 0.42, { type: 'triangle', gain: 0.1, delay: i * 0.18 })); },
  hover() { this.tone(840, 0.04, { gain: 0.025 }); },
  gust() { this.noise(0.5, { gain: 0.14, freq: 900 }); this.noise(0.35, { gain: 0.1, freq: 1600, delay: 0.08 }); },
  screech() { this.tone(2100, 0.32, { type: 'sawtooth', gain: 0.05, slide: 1300 }); this.tone(2600, 0.22, { type: 'sawtooth', gain: 0.035, slide: 1700, delay: 0.1 }); },
  seed() { [1560, 1980, 2340].forEach((f, i) => this.tone(f, 0.16, { type: 'triangle', gain: 0.07, delay: i * 0.07 })); },
  startMusic() {
    if (this.musicTimer) return;
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 783.99, 659.25, 587.33];
    this.musicTimer = setInterval(() => {
      if (!save.settings.music || save.settings.muted || !this.ctx || this.ctx.state !== 'running') return;
      const lift = state ? deliveredCount(state) : 0;
      const f = scale[this.noteIdx % scale.length] * (lift >= 2 ? 1.122 : 1);
      this.noteIdx += 1;
      this.tone(f, 0.55, { type: 'triangle', gain: 0.035, music: true });
      if (this.noteIdx % 4 === 0) this.tone(f / 2, 0.9, { type: 'sine', gain: 0.03, music: true });
    }, 620);
  },
};

// ---------- renderer / scene ----------
const wrap = $('canvas-wrap');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.outputColorSpace = THREE.SRGBColorSpace;
wrap.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xf2c9a4, 34, 78);
const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 200);

const hemi = new THREE.HemisphereLight(0xffe3c2, 0x7a7f8e, 0.95);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffd9a8, 2.4);
sun.position.set(-14, 16, 9);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -17; sun.shadow.camera.right = 17;
sun.shadow.camera.top = 15; sun.shadow.camera.bottom = -15;
sun.shadow.camera.far = 55;
sun.shadow.bias = -0.0004;
scene.add(sun);
const fill = new THREE.DirectionalLight(0xbcd3e8, 0.5);
fill.position.set(12, 8, -10);
scene.add(fill);

// Dawn sky dome (peach horizon -> rose -> slate zenith).
{
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {},
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vP;
      void main(){
        float h = normalize(vP).y;
        vec3 horizon = vec3(0.99, 0.80, 0.60);
        vec3 rose = vec3(0.94, 0.62, 0.55);
        vec3 zenith = vec3(0.42, 0.52, 0.68);
        vec3 c = mix(horizon, rose, smoothstep(0.0, 0.22, h));
        c = mix(c, zenith, smoothstep(0.18, 0.65, h));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(90, 32, 18), skyMat));
  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(3.4, 40),
    new THREE.MeshBasicMaterial({ color: 0xffe9bd, fog: false, transparent: true, opacity: 0.95 }),
  );
  sunDisc.position.set(-38, 13, -52);
  sunDisc.lookAt(0, 4, 0);
  scene.add(sunDisc);
  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(7.5, 40),
    new THREE.MeshBasicMaterial({ color: 0xffd9a8, fog: false, transparent: true, opacity: 0.32 }),
  );
  glow.position.copy(sunDisc.position).add(new THREE.Vector3(0, 0, -0.5));
  glow.lookAt(0, 4, 0);
  scene.add(glow);
}

// ---------- shared materials / helpers ----------
const MAT = {
  cream: new THREE.MeshStandardMaterial({ color: 0xf3e5c8, roughness: 0.9 }),
  cream2: new THREE.MeshStandardMaterial({ color: 0xe9d3ac, roughness: 0.92 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xcbbfa5, roughness: 0.95 }),
  slate: new THREE.MeshStandardMaterial({ color: 0x4d6076, roughness: 0.82 }),
  slate2: new THREE.MeshStandardMaterial({ color: 0x5d7189, roughness: 0.82 }),
  terracotta: new THREE.MeshStandardMaterial({ color: 0xc05a33, roughness: 0.85 }),
  teal: new THREE.MeshStandardMaterial({ color: 0x17808a, roughness: 0.7 }),
  walnut: new THREE.MeshStandardMaterial({ color: 0x6e4a2f, roughness: 0.9 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xc9973f, roughness: 0.35, metalness: 0.75 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf7f3ea, roughness: 0.85 }),
  grey: new THREE.MeshStandardMaterial({ color: 0xb9bec9, roughness: 0.88 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x33415c, roughness: 0.8 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x6f8f5a, roughness: 0.95 }),
  leaf2: new THREE.MeshStandardMaterial({ color: 0x87a869, roughness: 0.95 }),
  window: new THREE.MeshStandardMaterial({ color: 0xffca7a, emissive: 0xff9d3c, emissiveIntensity: 0.85, roughness: 0.4 }),
};
function box(w, h, d, mat, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  if (shadow) { m.castShadow = true; m.receiveShadow = true; }
  return m;
}
function cyl(rt, rb, h, mat, x = 0, y = 0, z = 0, seg = 14) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
// Prism roof (ridge along z).
function prismRoof(w, h, d, mat) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0); shape.lineTo(w / 2, 0); shape.lineTo(0, h); shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
  geo.translate(0, 0, -d / 2);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function makeLabel(text, { size = 44, fg = '#33415c', bg = 'rgba(246,234,210,0.92)', scale = 1 } = {}) {
  const pad = 18;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  ctx.font = `small-caps bold ${size}px Georgia, serif`;
  c.width = Math.ceil(ctx.measureText(text).width) + pad * 2;
  c.height = size + pad * 1.5;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.strokeStyle = '#c9a86a'; g.lineWidth = 4;
  const r = 22;
  g.beginPath(); g.roundRect(3, 3, c.width - 6, c.height - 6, r); g.fill(); g.stroke();
  g.font = `small-caps bold ${size}px Georgia, serif`;
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, c.width / 2, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true }));
  const h = 0.52 * scale;
  spr.scale.set(h * (c.width / c.height), h, 1);
  return spr;
}

// Village ground with cobble speckle.
{
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#c8b995'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = ['#d0bf9f', '#bfae8d', '#d8c8a9', '#b6a582'][i % 4];
    g.beginPath();
    g.ellipse(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 8, 3 + Math.random() * 5, Math.random() * 3, 0, 7);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(13, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(64, 46),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  // Village green strips front/back.
  for (const z of [-10.5, 10.5]) {
    const green = box(64, 0.08, 7, MAT.leaf, 0, 0.03, z, false);
    green.receiveShadow = true;
    scene.add(green);
  }
}

function makeHouse(w, h, d, roofMat, wallMat = MAT.cream, detail = true) {
  const grp = new THREE.Group();
  grp.add(box(w, h, d, wallMat, 0, h / 2, 0));
  const roof = prismRoof(w + 0.5, Math.min(1.15, w * 0.42), d + 0.45, roofMat);
  roof.position.y = h;
  grp.add(roof);
  // door + warm windows + teal shutters on the south face
  grp.add(box(0.52, 0.95, 0.08, MAT.teal, 0, 0.48, d / 2 + 0.03));
  for (const sx of [-1, 1]) {
    grp.add(box(0.44, 0.52, 0.07, MAT.window, sx * w * 0.28, h * 0.58, d / 2 + 0.03, false));
    if (detail) {
      grp.add(box(0.17, 0.56, 0.06, MAT.teal, sx * w * 0.28 - 0.34, h * 0.58, d / 2 + 0.03, false));
      grp.add(box(0.17, 0.56, 0.06, MAT.teal, sx * w * 0.28 + 0.34, h * 0.58, d / 2 + 0.03, false));
    }
  }
  return grp;
}

// Background village rows + trees + lamps (static dressing).
const smokeSources = [];
{
  const dress = new THREE.Group();
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const rowZ of [-8.6, -11.5, 11.2]) {
    for (let x = -16; x <= 16; x += 3.7) {
      if (rowZ > 0 && Math.abs(x) < 8.5) continue; // keep the view open
      const h = 1.7 + rnd() * 1.5;
      const house = makeHouse(2.3 + rnd() * 0.7, h, 2.2, rnd() > 0.72 ? MAT.terracotta : (rnd() > 0.5 ? MAT.slate : MAT.slate2),
        rnd() > 0.5 ? MAT.cream : MAT.cream2, false);
      house.position.set(x + (rnd() - 0.5) * 0.7, 0, rowZ + (rnd() - 0.5) * 0.8);
      house.rotation.y = (rnd() - 0.5) * 0.16 + (rowZ > 0 ? Math.PI : 0);
      dress.add(house);
      if (rnd() > 0.55) {
        const chim = box(0.34, 0.8, 0.34, MAT.stone, house.position.x + 0.6, h + 1.05, house.position.z);
        dress.add(chim);
        if (smokeSources.length < 5 && rowZ < 0) smokeSources.push(new THREE.Vector3(chim.position.x, h + 1.55, chim.position.z));
      }
    }
  }
  for (let i = 0; i < 26; i++) {
    const x = -16 + rnd() * 32;
    const z = (rnd() > 0.5 ? 1 : -1) * (6.4 + rnd() * 5.5);
    const tree = new THREE.Group();
    tree.add(cyl(0.11, 0.16, 0.9, MAT.walnut, 0, 0.45, 0, 8));
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75 + rnd() * 0.4, 1), rnd() > 0.5 ? MAT.leaf : MAT.leaf2);
    crown.position.y = 1.55; crown.castShadow = true;
    tree.add(crown);
    tree.position.set(x, 0, z);
    dress.add(tree);
  }
  // Terracotta pots along the lane.
  for (let x = -9; x <= 8; x += 2.4) {
    for (const z of [-5.6, 5.6]) {
      const pot = cyl(0.24, 0.17, 0.42, MAT.terracotta, x + (rnd() - 0.5), 0.21, z, 10);
      dress.add(pot);
      const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 1), MAT.leaf2);
      bush.position.set(pot.position.x, 0.62, z); bush.castShadow = true;
      dress.add(bush);
    }
  }
  scene.add(dress);
}

// The dovecote tower hero (east end, behind the cotes).
{
  const tower = new THREE.Group();
  tower.add(cyl(1.55, 1.85, 5.6, MAT.cream, 0, 2.8, 0, 20));
  tower.add(cyl(1.78, 1.78, 0.34, MAT.stone, 0, 5.72, 0, 20));
  const cap = new THREE.Mesh(new THREE.ConeGeometry(2.05, 1.9, 20), MAT.terracotta);
  cap.position.y = 6.85; cap.castShadow = true;
  tower.add(cap);
  tower.add(cyl(0.05, 0.05, 1.5, MAT.walnut, 0, 8.3, 0, 6));
  const flag = box(0.85, 0.42, 0.04, MAT.teal, 0.46, 8.75, 0, false);
  tower.add(flag);
  tower.userData.flag = flag;
  // Arched cote holes in rings.
  for (let ring = 0; ring < 3; ring++) {
    const y = 3.4 + ring * 0.95;
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ring * 0.39;
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.21, 14),
        new THREE.MeshStandardMaterial({ color: 0x3a2e26, roughness: 1 }));
      const r = 1.62 - ring * 0.05;
      hole.position.set(Math.sin(a) * r, y, Math.cos(a) * r);
      hole.lookAt(Math.sin(a) * 4, y, Math.cos(a) * 4);
      tower.add(hole);
      const sill = box(0.4, 0.08, 0.22, MAT.walnut, Math.sin(a) * (r + 0.08), y - 0.27, Math.cos(a) * (r + 0.08));
      sill.rotation.y = a;
      tower.add(sill);
    }
  }
  tower.add(box(0.8, 1.5, 0.12, MAT.teal, 0, 0.75, 1.8));
  tower.position.set(8.9, 0, -0.9);
  scene.add(tower);
  scene.userData.tower = tower;
}

// Clouds: flattened white clusters drifting.
const clouds = [];
for (let i = 0; i < 7; i++) {
  const cloud = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xfff2e2, roughness: 1, transparent: true, opacity: 0.92 });
  for (let j = 0; j < 4; j++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(1 + Math.random() * 0.9, 14, 10), mat);
    puff.position.set(j * 1.25 - 1.9, Math.random() * 0.4, Math.random() * 0.7);
    puff.scale.y = 0.45;
    cloud.add(puff);
  }
  cloud.position.set(-26 + i * 8 + Math.random() * 3, 12.5 + Math.random() * 3.5, -19 - Math.random() * 7);
  scene.add(cloud);
  clouds.push(cloud);
}

// Chimney smoke sprites.
const smoke = [];
{
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,248,238,0.85)');
  grad.addColorStop(1, 'rgba(255,248,238,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  for (const src of smokeSources) {
    for (let i = 0; i < 6; i++) {
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.5, depthWrite: false }));
      spr.userData = { src, phase: i / 6 };
      scene.add(spr);
      smoke.push(spr);
    }
  }
}

// ---------- pigeons ----------
function makePigeon(colourHex) {
  const grp = new THREE.Group();
  grp.rotation.order = 'YXZ'; // yaw, then bank (x), then pitch (z)
  grp.userData.settleT = 0; grp.userData.shakeT = 0; grp.userData.crouch = 0;
  const bodyMat = MAT.white;
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 14), bodyMat);
  body.scale.set(1.25, 0.92, 0.88);
  body.castShadow = true;
  grp.add(body);
  const breast = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), MAT.grey);
  breast.position.set(0.24, -0.06, 0); breast.scale.set(1, 0.95, 0.85);
  grp.add(breast);
  const head = new THREE.Group();
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.185, 16, 12), bodyMat);
  skull.castShadow = true;
  head.add(skull);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 8),
    new THREE.MeshStandardMaterial({ color: 0xe08a3c, roughness: 0.6 }));
  beak.rotation.z = -Math.PI / 2;
  beak.position.set(0.24, -0.02, 0);
  head.add(beak);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), MAT.dark);
    eye.position.set(0.1, 0.06, s * 0.15);
    head.add(eye);
  }
  head.position.set(0.42, 0.3, 0);
  grp.add(head);
  grp.userData.head = head;
  const tail = box(0.5, 0.06, 0.34, MAT.grey, -0.52, 0.1, 0);
  tail.rotation.z = 0.38;
  grp.add(tail);
  const wings = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(0.02, 0.2, s * 0.2);
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), MAT.grey);
    wing.scale.set(1.15, 0.16, 0.62);
    wing.position.set(-0.08, 0, s * 0.34);
    wing.castShadow = true;
    pivot.add(wing);
    grp.add(pivot);
    wings.push({ pivot, side: s });
  }
  grp.userData.wings = wings;
  // Coloured letter satchel + white letter.
  const satchel = box(0.3, 0.34, 0.13,
    new THREE.MeshStandardMaterial({ color: new THREE.Color(colourHex), roughness: 0.65 }),
    -0.02, -0.08, 0.36);
  grp.add(satchel);
  const letter = box(0.24, 0.3, 0.03, new THREE.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.9 }),
    -0.02, 0.12, 0.38, false);
  letter.rotation.z = 0.16;
  grp.add(letter);
  for (const s of [-1, 1]) {
    grp.add(cyl(0.025, 0.025, 0.2, new THREE.MeshStandardMaterial({ color: 0xc65a4a, roughness: 0.7 }),
      0.05, -0.4, s * 0.11, 6));
  }
  return grp;
}

// The hawk: slate-brown raptor, hooked beak, barred tail, amber
// eyes — readable as a threat in one still frame (M4).
function makeHawk() {
  const grp = new THREE.Group();
  grp.rotation.order = 'YXZ';
  const brown = new THREE.MeshStandardMaterial({ color: 0x6b4a35, roughness: 0.85 });
  const darkBrown = new THREE.MeshStandardMaterial({ color: 0x4a3226, roughness: 0.9 });
  const creamBreast = new THREE.MeshStandardMaterial({ color: 0xe8d9b8, roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.4, 20, 14), brown);
  body.scale.set(1.3, 0.95, 0.85); body.castShadow = true;
  grp.add(body);
  const breast = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), creamBreast);
  breast.position.set(0.26, -0.1, 0); breast.scale.set(1, 0.95, 0.8);
  grp.add(breast);
  const head = new THREE.Group();
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 12), darkBrown);
  skull.castShadow = true; head.add(skull);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 8),
    new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.5 }));
  beak.rotation.z = -Math.PI / 2 - 0.5; // hooked down
  beak.position.set(0.26, -0.08, 0); head.add(beak);
  for (const sd of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xffb52e, emissive: 0x8a5200, emissiveIntensity: 0.7 }));
    eye.position.set(0.12, 0.07, sd * 0.16); head.add(eye);
    const brow = box(0.2, 0.05, 0.06, darkBrown, 0.12, 0.16, sd * 0.15, false);
    brow.rotation.x = sd * 0.5; head.add(brow);
  }
  head.position.set(0.5, 0.34, 0);
  grp.add(head);
  grp.userData.head = head;
  for (let i = 0; i < 3; i++) { // barred fan tail
    const bar = box(0.55, 0.05, 0.16, i % 2 ? creamBreast : darkBrown, -0.62, 0.08, (i - 1) * 0.17);
    bar.rotation.z = 0.32; bar.rotation.y = (i - 1) * 0.22;
    grp.add(bar);
  }
  const wings = [];
  for (const sd of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(0.02, 0.24, sd * 0.22);
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10), brown);
    wing.scale.set(1.25, 0.14, 0.7);
    wing.position.set(-0.1, 0, sd * 0.44);
    wing.castShadow = true;
    pivot.add(wing);
    const tip = box(0.5, 0.04, 0.3, darkBrown, -0.28, 0, sd * 0.85);
    pivot.add(tip);
    grp.add(pivot);
    wings.push({ pivot, side: sd });
  }
  grp.userData.wings = wings;
  for (const sd of [-1, 1]) { // yellow talons gripping the perch
    grp.add(cyl(0.03, 0.03, 0.24,
      new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.6 }),
      0.08, -0.46, sd * 0.13, 6));
  }
  return grp;
}

// Ambient circling pigeons around the tower.
const ambientBirds = [];
for (let i = 0; i < 3; i++) {
  const bird = makePigeon(['#c0392b', '#17808a', '#d98a1f'][i]);
  bird.scale.setScalar(0.85);
  scene.add(bird);
  ambientBirds.push({ bird, phase: i * 2.1, radius: 4.6 + i * 1.1, height: 7.6 + i * 0.7, speed: 0.32 + i * 0.05 });
}

// Feather burst pool.
const feathers = [];
{
  const geo = new THREE.PlaneGeometry(0.16, 0.07);
  for (let i = 0; i < 90; i++) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      color: 0xfff7e8, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false,
    }));
    m.visible = false;
    scene.add(m);
    feathers.push({ m, vel: new THREE.Vector3(), life: 0, spin: Math.random() * 9 });
  }
}
function featherBurst(pos, n = 16, tint = 0xfff7e8) {
  let used = 0;
  for (const f of feathers) {
    if (f.life > 0) continue;
    f.life = 0.9 + Math.random() * 0.5;
    f.m.visible = true;
    f.m.material.color.setHex(tint);
    f.m.position.copy(pos);
    f.vel.set((Math.random() - 0.5) * 2.6, 1.6 + Math.random() * 1.8, (Math.random() - 0.5) * 2.6);
    if (++used >= n) break;
  }
}

// Expanding ring pulses (flip settle, landing, delivery, denial).
const pulses = [];
for (let i = 0; i < 14; i++) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.045, 8, 32),
    new THREE.MeshBasicMaterial({ color: 0xd9a441, transparent: true, opacity: 0, depthWrite: false }));
  m.rotation.x = Math.PI / 2; m.visible = false;
  scene.add(m);
  pulses.push({ m, life: 0, max: 1, grow: 2.4 });
}
function spawnPulse(pos, colour = 0xd9a441, grow = 2.4, life = 0.55) {
  const p = pulses.find((x) => x.life <= 0) || pulses[0];
  p.life = life; p.max = life; p.grow = grow;
  p.m.visible = true;
  p.m.material.color.setHex(colour);
  p.m.position.copy(pos);
  p.m.scale.setScalar(0.55);
}

// ---------- route scene ----------
let route = ROUTES[0];
let state = createState(route);
let screen = 'menu'; // menu | playing | paused | complete | gameover (+ overlays)
let routeGroup = null;
let nodeViews = new Map(); // id -> {node, pos:Vector3, arrowGroup, ring, label}
let pigeonViews = new Map(); // pigeon id -> group
let laneGroup = null;
let hitMeshes = [];
let selectedJunction = null;
let busy = false;
let flights = []; // {pigeonId, points:[Vector3], t, dur, onDone, kind}
let trauma = 0;
let elapsed = 0;
const feel = { flips: 0, swings: 0, settles: 0, takeoffs: 0, landings: 0, deliveries: 0, wrongCotes: 0, denials: 0, bellTolls: 0, gusts: 0, hawkScares: 0, rescues: 0 };
let hawkView = null; // {grp, ring, label, target:Vector3}
let gustViews = []; // {gust, mat, chevrons}
// Per-route camera framing: target from route bounds, eased in pose.
const camFrame = { cx: 0.5, dist: 21, tx: 0.5, tdist: 21, push: 1 };

function nodeY(node) {
  if (node.kind === 'cote') return 3.05;
  if (node.kind === 'junction') return 2.75;
  if (node.kind === 'start') return 2.45;
  return 2.3;
}
function nodePos(node) { return new THREE.Vector3(node.x, nodeY(node), node.z); }

function buildRouteScene() {
  if (routeGroup) {
    scene.remove(routeGroup);
    routeGroup.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  }
  routeGroup = new THREE.Group();
  nodeViews = new Map();
  pigeonViews = new Map();
  hitMeshes = [];
  let seed = route.id * 131 + 17;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  for (const node of route.nodes) {
    const pos = nodePos(node);
    const view = { node, pos };
    if (node.kind === 'cote') {
      const colour = new THREE.Color(COLOURS[node.colour].hex);
      const cote = new THREE.Group();
      cote.add(box(1.5, 2.5, 1.5, MAT.cream, 0, 1.25, 0));
      const roof = prismRoof(1.95, 0.85, 1.95,
        new THREE.MeshStandardMaterial({ color: colour, roughness: 0.75 }));
      roof.position.y = 2.5;
      cote.add(roof);
      const door = new THREE.Mesh(new THREE.CircleGeometry(0.34, 18),
        new THREE.MeshStandardMaterial({ color: 0x3a2e26, roughness: 1 }));
      door.position.set(-0.76, 2.15, 0);
      door.rotation.y = -Math.PI / 2;
      cote.add(door);
      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.055, 8, 20),
        new THREE.MeshStandardMaterial({ color: colour, roughness: 0.6 }));
      trim.position.copy(door.position);
      trim.rotation.y = Math.PI / 2;
      cote.add(trim);
      cote.add(box(0.7, 0.09, 0.3, MAT.walnut, -0.95, 1.78, 0));
      cote.add(cyl(0.04, 0.04, 1.0, MAT.walnut, 0, 3.75, 0, 6));
      const flag = box(0.62, 0.34, 0.04,
        new THREE.MeshStandardMaterial({ color: colour, roughness: 0.7, side: THREE.DoubleSide }),
        0.34, 4.05, 0, false);
      cote.add(flag);
      view.flag = flag;
      view.cote = cote; view.pulseT = 0; view.flagKick = 0;
      cote.position.set(node.x, 0, node.z);
      routeGroup.add(cote);
      const label = makeLabel(node.name, { scale: 0.92, fg: COLOURS[node.colour].hex });
      label.position.set(node.x, 4.85, node.z);
      routeGroup.add(label);
      view.label = label;
    } else {
      // Rooftop house under the perch (plain perches get smaller roofs).
      const big = node.kind === 'junction' || node.kind === 'start';
      const w = big ? 2.05 : 1.45;
      const h = pos.y - (big ? 1.05 : 0.85);
      const house = makeHouse(w, h, w * 0.92,
        node.kind === 'junction' ? MAT.slate : (rnd() > 0.6 ? MAT.terracotta : MAT.slate2),
        rnd() > 0.5 ? MAT.cream : MAT.cream2, false);
      house.position.set(node.x, 0, node.z);
      routeGroup.add(house);
      // Perch post + crossbar.
      const postTop = pos.y;
      routeGroup.add(cyl(0.055, 0.07, postTop - h, MAT.walnut, node.x, (postTop + h) / 2 + 0.25, node.z, 8));
      const bar = cyl(0.045, 0.045, node.kind === 'junction' ? 0.95 : 0.7, MAT.walnut, node.x, postTop, node.z, 8);
      bar.rotation.z = Math.PI / 2;
      routeGroup.add(bar);
      if (node.kind === 'junction') {
        // Brass arrow on a pivot + coloured ring + label + hit sphere.
        const arrowGroup = new THREE.Group();
        arrowGroup.position.set(node.x, postTop + 0.42, node.z);
        const shaft = box(0.95, 0.09, 0.16, MAT.brass, 0.34, 0, 0);
        arrowGroup.add(shaft);
        const head = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.5, 4), MAT.terracotta);
        head.rotation.z = -Math.PI / 2;
        head.rotation.y = Math.PI / 4;
        head.position.set(1.02, 0, 0);
        head.castShadow = true;
        arrowGroup.add(head);
        const tailFin = box(0.3, 0.34, 0.05, MAT.teal, -0.32, 0.08, 0);
        arrowGroup.add(tailFin);
        const hub = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), MAT.brass);
        arrowGroup.add(hub);
        routeGroup.add(arrowGroup);
        view.arrowGroup = arrowGroup;
        view.arrowAngle = 0;
        view.arrowTarget = 0;
        view.arrowVel = 0; view.anticipT = 0; view.swinging = false;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.045, 8, 28),
          new THREE.MeshStandardMaterial({ color: 0xb8862f, roughness: 0.4, metalness: 0.5, emissive: 0x664d12, emissiveIntensity: 0.35 }));
        ring.rotation.x = Math.PI / 2;
        ring.position.set(node.x, postTop + 0.06, node.z);
        routeGroup.add(ring);
        view.ring = ring;
        const label = makeLabel(node.name, { scale: 0.8 });
        label.position.set(node.x, postTop + 1.15, node.z);
        routeGroup.add(label);
        view.label = label;
        const hit = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8),
          new THREE.MeshBasicMaterial({ visible: false }));
        hit.position.set(node.x, postTop + 0.25, node.z);
        hit.userData.nodeId = node.id;
        routeGroup.add(hit);
        hitMeshes.push(hit);
      }
    }
    nodeViews.set(node.id, view);
  }

  laneGroup = new THREE.Group();
  routeGroup.add(laneGroup);
  rebuildLanes();

  for (const p of state.pigeons) {
    const bird = makePigeon(COLOURS[p.colour].hex);
    bird.scale.setScalar(0.82);
    const pos = nodeViews.get(p.at).pos;
    bird.position.copy(pos).add(new THREE.Vector3(0, 0.42, 0));
    bird.rotation.y = -0.5;
    routeGroup.add(bird);
    pigeonViews.set(p.id, bird);
  }
  // M4 depth systems in the world: gust ribbons on marked lanes,
  // the hawk perched where it will sit on the next Loose.
  gustViews = [];
  const gusts = (route.systems && route.systems.wind && route.systems.wind.gusts) || [];
  for (const g of gusts) {
    const from = nodeViews.get(g.from).pos;
    const to = nodeViews.get(g.to).pos;
    const side = nodeViews.get(g.sideways).pos;
    const mat = new THREE.MeshStandardMaterial({
      color: 0x17808a, emissive: 0x0d5a62, emissiveIntensity: 0.35,
      roughness: 0.4, transparent: true, opacity: 0.75,
    });
    const tube = new THREE.Mesh(new THREE.TubeGeometry(laneCurve(from, to), 20, 0.075, 6), mat);
    routeGroup.add(tube);
    const mid = laneCurve(from, to).getPoint(0.5);
    const chevrons = [];
    for (let i = 0; i < 3; i++) {
      const chev = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.44, 4), MAT.teal);
      const p0 = mid.clone().lerp(side.clone().add(new THREE.Vector3(0, 0.42, 0)), 0.18 + i * 0.2);
      chev.position.copy(p0);
      const dir = side.clone().sub(mid).normalize();
      chev.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      routeGroup.add(chev);
      chevrons.push(chev);
    }
    const label = makeLabel(`≋ gust turns ${g.turns.join(' · ')}`, { scale: 0.78, fg: '#0d5a62' });
    label.position.set(from.x, from.y + 2.0, from.z);
    routeGroup.add(label);
    gustViews.push({ gust: g, mat, chevrons });
  }
  hawkView = null;
  if (route.systems && route.systems.hawk) {
    const grp = makeHawk();
    grp.scale.setScalar(1.18);
    routeGroup.add(grp);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.06, 8, 28),
      new THREE.MeshStandardMaterial({ color: 0xa93226, emissive: 0x6e1a10, emissiveIntensity: 0.6, roughness: 0.4 }));
    ring.rotation.x = Math.PI / 2;
    routeGroup.add(ring);
    const label = makeLabel('HAWK', { scale: 0.85, fg: '#a93226' });
    routeGroup.add(label);
    hawkView = { grp, ring, label, target: new THREE.Vector3() };
  }
  scene.add(routeGroup);
  syncArrows(true);
  syncSystemsVisual(true);
  // Frame this route: wider/taller rounds sit further back.
  const xs = route.nodes.map((n) => n.x);
  const rowZs = route.nodes.filter((n) => n.kind === 'cote' || n.kind === 'start').map((n) => n.z);
  const zSpan = Math.max(...rowZs) - Math.min(...rowZs);
  const stageCount = new Set(route.nodes
    .filter((n) => n.kind === 'junction' && !n.id.startsWith('approach'))
    .map((n) => Math.round(n.x * 10))).size;
  camFrame.tx = clamp((Math.min(...xs) + Math.max(...xs)) / 2 + 0.9, -0.5, 0.6);
  camFrame.tdist = clamp(16.4 + zSpan * 0.62 + (stageCount === 3 ? 0.9 : 0), 18.5, 23);
}

function laneCurve(a, b) {
  const mid = a.clone().add(b).multiplyScalar(0.5);
  mid.y += 0.55 + a.distanceTo(b) * 0.06;
  return new THREE.QuadraticBezierCurve3(
    a.clone().add(new THREE.Vector3(0, 0.42, 0)), mid,
    b.clone().add(new THREE.Vector3(0, 0.42, 0)));
}
function rebuildLanes() {
  while (laneGroup.children.length) {
    const child = laneGroup.children.pop();
    if (child.geometry) child.geometry.dispose();
    laneGroup.remove(child);
  }
  const faintMat = new THREE.LineBasicMaterial({ color: 0xfff2dd, transparent: true, opacity: 0.34 });
  const plainMat = new THREE.LineBasicMaterial({ color: 0xffe2b8, transparent: true, opacity: 0.55 });
  for (const node of route.nodes) {
    const from = nodeViews.get(node.id).pos;
    node.out.forEach((destId, idx) => {
      const to = nodeViews.get(destId).pos;
      const curve = laneCurve(from, to);
      const isCurrent = node.kind === 'junction' && state.arrows[node.id] === idx;
      if (isCurrent) {
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(curve, 20, 0.045, 6),
          new THREE.MeshStandardMaterial({
            color: 0xd9a441, emissive: 0x9a6a14, emissiveIntensity: 0.55, roughness: 0.4,
          }));
        laneGroup.add(tube);
        // Chevron at the destination end.
        const end = curve.getPoint(0.86);
        const tan = curve.getTangent(0.86);
        const chev = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.42, 4), MAT.terracotta);
        chev.position.copy(end);
        chev.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan.normalize());
        laneGroup.add(chev);
      } else {
        const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(18));
        laneGroup.add(new THREE.Line(geo, node.kind === 'junction' ? faintMat : plainMat));
      }
    });
  }
}

function arrowAngleFor(node) {
  const destId = outgoing(route, state, node.id);
  const dest = nodeById(route, destId);
  return Math.atan2(-(dest.z - node.z), dest.x - node.x);
}
function syncArrows(snap = false) {
  for (const j of junctions(route)) {
    const view = nodeViews.get(j.id);
    if (!view || !view.arrowGroup) continue;
    const target = arrowAngleFor(j);
    if (!snap && Math.abs(target - view.arrowTarget) > 0.001) {
      view.anticipT = 0.09; // brief counter-swing before the spring throws it
      view.swinging = true;
      feel.swings += 1;
    }
    view.arrowTarget = target;
    if (snap) {
      view.arrowAngle = view.arrowTarget;
      view.arrowVel = 0; view.swinging = false;
      view.arrowGroup.rotation.y = view.arrowAngle;
    }
  }
}

// ---- M4 system telegraphs: where the hawk sits / which lane
// gusts on the NEXT Loose. Preview of committed rules, no oracle.
function hawkNextId() { return hawkNodeAt(route, state, state.turns + 1); }
function gustActiveNext(g) { return g.turns.includes(state.turns + 1); }
function syncSystemsVisual(snap = false) {
  for (const gv of gustViews) {
    const active = gustActiveNext(gv.gust) && state.status === 'playing';
    gv.mat.emissiveIntensity = active ? 1.1 : 0.3;
    gv.mat.opacity = active ? 1 : 0.55;
    for (const c of gv.chevrons) c.scale.setScalar(active ? 1.35 : 0.9);
  }
  if (hawkView) {
    const id = hawkNextId();
    const show = !!id && state.status === 'playing';
    hawkView.grp.visible = show;
    hawkView.ring.visible = show;
    hawkView.label.visible = show;
    if (show) {
      const pos = nodeViews.get(id).pos;
      hawkView.target.copy(pos).add(new THREE.Vector3(0.42, 0.78, 0.5)); // offset so a waiting pigeon stays readable
      if (snap) hawkView.grp.position.copy(hawkView.target);
      hawkView.ring.position.copy(pos).add(new THREE.Vector3(0, 0.1, 0));
      hawkView.label.position.copy(pos).add(new THREE.Vector3(0, 2.05, 0));
    }
  }
}

// ---------- UI ----------
let toastTimer = null;
function toast(msg, ms = 2600, shake = false) {
  $('toast-text').textContent = msg;
  $('toast').classList.add('show');
  $('toast').classList.toggle('shake', shake);
  $('sr-status').textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show', 'shake'), ms);
}
function clearToast() { clearTimeout(toastTimer); $('toast').classList.remove('show', 'shake'); }
let introTimer = null;
function intro(msg) {
  $('intro-text').textContent = msg;
  $('intro').classList.add('show');
  clearTimeout(introTimer);
  introTimer = setTimeout(() => $('intro').classList.remove('show'), 1700);
}
function pop(text, worldPos, colour = '#b8862f') {
  const v = worldPos.clone().project(camera);
  const el = document.createElement('span');
  el.className = 'pop';
  el.textContent = text;
  el.style.color = colour;
  el.style.left = `${(v.x * 0.5 + 0.5) * 100}%`;
  el.style.top = `${(-v.y * 0.5 + 0.5) * 100}%`;
  $('pops').appendChild(el);
  setTimeout(() => el.remove(), 1250);
}
function flashScreen() {
  if (!save.settings.flash) return;
  const f = $('flash');
  f.classList.add('on');
  setTimeout(() => f.classList.remove('on'), 90);
}
function addTrauma(n) { if (save.settings.shake) trauma = clamp(trauma + n, 0, 1); }

function showScreen(name) {
  screen = name;
  for (const id of ['screen-menu', 'screen-how', 'screen-settings', 'screen-pause', 'screen-complete', 'screen-gameover']) {
    $(id).classList.remove('open');
  }
  const inGame = ['playing', 'paused', 'complete', 'gameover'].includes(name);
  $('hud').classList.toggle('hidden', !inGame);
  $('postcard').classList.toggle('hidden', !inGame);
  $('perchbar').classList.toggle('hidden', !inGame);
  $('controls-line').classList.toggle('hidden', !inGame);
  if (name === 'menu') { $('screen-menu').classList.add('open'); refreshMenu(); }
  if (name === 'paused') $('screen-pause').classList.add('open');
  if (name === 'complete') $('screen-complete').classList.add('open');
  if (name === 'gameover') $('screen-gameover').classList.add('open');
}

function refreshMenu() {
  const done = ROUTES.filter((r) => save.best[r.id]).length;
  $('menu-progress').textContent = done === 0
    ? 'Post book — no letters delivered yet. The flock is yours.'
    : `Post book — ${done} of ${ROUTES.length} routes delivered this morning.`;
  const takings = ROUTES.reduce((sum, r) => sum + (save.best[r.id] ? save.best[r.id].score : 0), 0);
  $('menu-stats').textContent = takings === 0
    ? `This morning's takings — the tin waits on your first delivery. Seed tin: ${save.seed}.`
    : `This morning's takings — ${takings} pts. Seed tin: ${save.seed} (fast rounds bank tips; calm a hawk for 2, an extra turn for 3).`;
  const cards = $('route-cards');
  cards.innerHTML = '';
  let lastAct = null;
  ROUTES.forEach((r) => {
    if (r.act !== lastAct) {
      lastAct = r.act;
      const head = document.createElement('p');
      head.className = 'act-head';
      head.textContent = r.act;
      cards.appendChild(head);
    }
    const locked = r.id > save.unlocked;
    const best = save.best[r.id];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'route-card';
    btn.disabled = locked;
    btn.innerHTML = `<span class="route-stamp">${locked ? '?' : r.id}</span>
      <span><span class="route-name">${locked ? 'Sealed route' : r.name}</span><br>
      <span class="route-meta">${locked
        ? 'Deliver the route before to unseal this page.'
        : `${r.pigeons.length} letters · par ${r.par} turns · budget ${r.budget}${r.systems ? ` · ${[r.systems.wind ? '≋ wind' : '', r.systems.hawk ? 'hawk' : ''].filter(Boolean).join(' + ')}` : ''}${best ? ` · best ${best.score} pts in ${best.turns}` : ''}`}</span></span>
      <span class="route-rank">${best ? best.rank : ''}</span>`;
    btn.addEventListener('click', () => { Audio_.ensure(); startLevel(r.id); });
    btn.addEventListener('mouseenter', () => Audio_.hover());
    cards.appendChild(btn);
  });
  $('btn-mute').textContent = `Sound: ${save.settings.muted ? 'off' : 'on'}`;
}

let lastTurnsShown = -1;
function refreshHUD() {
  const left = Math.max(0, state.budget - state.turns);
  const pressure = left <= 2 && state.status === 'playing';
  document.querySelector('.hud-plate').classList.toggle('pressure', pressure);
  $('vignette').classList.toggle('pressure', pressure);
  // Dawn breaks as the round runs: light lifts, then the bell looms.
  const dawn = clamp(state.turns / Math.max(1, state.budget), 0, 1);
  renderer.toneMappingExposure = 1.08 + dawn * 0.14;
  hemi.intensity = 0.9 + dawn * 0.25;
  if (state.turns !== lastTurnsShown) {
    lastTurnsShown = state.turns;
    const el = $('hud-turns-left');
    el.classList.remove('tick'); void el.offsetWidth; el.classList.add('tick');
  }
  $('hud-route').textContent = `Route ${route.id} — ${route.name}`;
  $('hud-turns-left').textContent = String(left);
  $('hud-bell').classList.toggle('low', left <= 2 && state.status === 'playing');
  $('hud-turns').textContent = `Turn ${state.turns} / ${state.budget} · par ${route.par}`;
  $('hud-delivered').textContent = `Delivered ${deliveredCount(state)}/${state.pigeons.length}`;
  $('hud-score').textContent = `${scoreFor(route, state)} pts`;
  $('hud-bar').style.width = `${clamp((state.turns / state.budget) * 100, 0, 100)}%`;
  $('hud-par-marker').style.left = `${(route.par / state.budget) * 100}%`;
  $('hint').textContent = route.hint;
  // Post card rows.
  const rows = $('card-rows');
  rows.innerHTML = '';
  for (const p of state.pigeons) {
    const row = document.createElement('div');
    row.className = 'card-row' + (p.delivered ? ' done' : '');
    const where = p.delivered ? 'home ✓' : `at ${nodeById(route, p.at).name}`;
    row.innerHTML = `<span class="satchel" style="background:${COLOURS[p.colour].hex}"></span>
      <span class="bird-name">${p.name} · ${COLOURS[p.colour].name}</span>
      <span class="where">${where}</span>${p.delivered ? '<span class="stamp">✓</span>' : ''}`;
    rows.appendChild(row);
  }
  // M4 chips: live telegraphs for the next Loose.
  const sys = route.systems || {};
  const windChip = $('chip-wind'); const hawkChip = $('chip-hawk'); const seedChip = $('chip-seed');
  if (sys.wind) {
    const g = sys.wind.gusts[0];
    windChip.textContent = gustActiveNext(g)
      ? `≋ Gust NEXT turn — ${nodeById(route, g.from).name}`
      : `≋ Wind — gusts turns ${g.turns.join('·')}`;
    windChip.className = 'chip chip-live' + (gustActiveNext(g) ? ' chip-alert' : '');
  } else { windChip.textContent = '≋ Wind — calm route'; windChip.className = 'chip'; }
  if (sys.hawk) {
    const hn = hawkNextId();
    hawkChip.textContent = state.hawkCalmTurns > 0
      ? 'Hawk — calmed for next Loose'
      : `Hawk next: ${nodeById(route, hn).name}`;
    hawkChip.className = 'chip chip-live' + (state.hawkCalmTurns > 0 ? '' : ' chip-alert');
  } else { hawkChip.textContent = 'Hawk — none here'; hawkChip.className = 'chip'; }
  seedChip.textContent = `Seed tin: ${state.seed}`;
  seedChip.className = 'chip chip-live';
  $('btn-calm').textContent = `Calm hawk · ${RESCUE_COST.calm} seed (C)`;
  $('btn-calm').classList.toggle('cant-afford', !sys.hawk || state.seed < RESCUE_COST.calm || state.hawkCalmTurns > 0);
  $('btn-extra-turn').textContent = `Extra turn · ${RESCUE_COST.turn} seed (E)`;
  $('btn-extra-turn').classList.toggle('cant-afford', state.seed < RESCUE_COST.turn);
  // Perch buttons.
  const perchRow = $('perch-row');
  perchRow.innerHTML = '';
  junctions(route).forEach((j, i) => {
    const dest = nodeById(route, outgoing(route, state, j.id));
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'perch-btn' + (selectedJunction === j.id ? ' selected' : '');
    btn.dataset.nodeId = j.id;
    let laneTag = dest.id.startsWith('cross') ? ' · cross hop'
      : dest.id.startsWith('home') ? ' · home!' : '';
    if (gustFor(route, j.id, dest.id, state.turns + 1)) laneTag += ' · ≋ GUST next!';
    if (hawkNextId() === dest.id) laneTag += ' · HAWK there!';
    const destLabel = dest.name.replace(/^Home to /, '⌂ ').replace(/^Cross to /, '⇄ ');
    btn.innerHTML = `<span class="perch-key">${i < 9 ? i + 1 : i === 9 ? 0 : '·'}</span><span class="perch-name">${j.name}</span>
      <span class="perch-dest">➤ ${destLabel}${laneTag}</span>`;
    btn.title = `${j.name} — arrow points to ${dest.name}${laneTag}`;
    btn.setAttribute('aria-label', `Flip ${j.name}, arrow now points to ${dest.name}`);
    btn.addEventListener('click', () => { Audio_.ensure(); flipJunction(j.id); });
    btn.addEventListener('mouseenter', () => { selectedJunction = j.id; refreshSelection(); Audio_.hover(); });
    perchRow.appendChild(btn);
  });
  // Loose pulses when every bird stands on a junction/perch whose
  // lane leads somewhere new — i.e. always ready; pulse only when
  // at least one bird would reach its cote this turn.
  const anyHome = state.pigeons.some((p) => !p.delivered
    && outgoing(route, state, p.at)
    && !gustFor(route, p.at, outgoing(route, state, p.at), state.turns + 1)
    && nodeById(route, outgoing(route, state, p.at)).kind === 'cote'
    && nodeById(route, outgoing(route, state, p.at)).colour === p.colour);
  $('btn-loose').classList.toggle('pulse', anyHome && state.status === 'playing');
  refreshSelection();
}
function refreshSelection() {
  document.querySelectorAll('.perch-btn').forEach((btn) => {
    btn.classList.toggle('selected', btn.dataset.nodeId === selectedJunction);
  });
  for (const j of junctions(route)) {
    const view = nodeViews.get(j.id);
    if (view && view.ring) {
      const sel = j.id === selectedJunction;
      view.ring.material.emissive.setHex(sel ? 0x0d5a62 : 0x664d12);
      view.ring.material.color.setHex(sel ? 0x17808a : 0xb8862f);
      view.ring.scale.setScalar(sel ? 1.25 : 1);
    }
  }
}

// ---------- gameplay ----------
function startLevel(id) {
  route = ROUTES.find((r) => r.id === id) || ROUTES[0];
  state = createState(route);
  state.seed = save.seed; // the tin travels with the postkeeper
  flights = [];
  busy = false;
  selectedJunction = junctions(route)[0].id;
  buildRouteScene();
  clearToast();
  lastTurnsShown = -1;
  showScreen('playing');
  refreshHUD();
  intro(`Route ${route.id} — ${route.name}`);
  Audio_.coo(0.15);
}
function restage() {
  if (screen === 'menu') return;
  startLevel(route.id);
  toast('Route restaged — arrows back to first light, flock on the rooftops.');
}
function flipJunction(nodeId) {
  if (screen !== 'playing' || busy) return { ok: false, reason: 'busy' };
  const r = applyFlip(route, state, nodeId);
  if (!r.ok) {
    feel.denials += 1;
    Audio_.denial();
    toast(r.reason, 2600, true);
    const dv = nodeViews.get(nodeId);
    if (dv) spawnPulse(dv.pos.clone().add(new THREE.Vector3(0, 0.3, 0)), 0xa93226, 1.8, 0.45);
    const btn = document.querySelector(`.perch-btn[data-node-id="${nodeId}"]`);
    if (btn) { btn.classList.remove('wiggle'); void btn.offsetWidth; btn.classList.add('wiggle'); }
    return r;
  }
  selectedJunction = nodeId;
  feel.flips += 1;
  Audio_.flip();
  syncArrows();
  rebuildLanes();
  refreshHUD();
  const view = nodeViews.get(nodeId);
  if (view) {
    pop(`➤ ${r.toName}`, view.pos.clone().add(new THREE.Vector3(0, 1.3, 0)), '#17808a');
    spawnPulse(view.pos.clone().add(new THREE.Vector3(0, 0.15, 0)), 0x17808a, 2.0, 0.5);
  }
  const btn = document.querySelector(`.perch-btn[data-node-id="${nodeId}"]`);
  if (btn) { btn.classList.remove('flipped'); void btn.offsetWidth; btn.classList.add('flipped'); }
  return r;
}
function rescue(kind) {
  if (screen !== 'playing' || busy) return { ok: false, reason: 'busy' };
  const r = applyRescue(route, state, kind);
  if (!r.ok) {
    feel.denials += 1;
    Audio_.denial();
    toast(r.reason, 2600, true);
    const btn = $(kind === 'calm' ? 'btn-calm' : 'btn-extra-turn');
    if (btn) { btn.classList.remove('wiggle'); void btn.offsetWidth; btn.classList.add('wiggle'); }
    return r;
  }
  save.seed = state.seed; // spent seed is spent, restage or not
  persist();
  feel.rescues += 1;
  Audio_.seed();
  syncSystemsVisual();
  refreshHUD();
  if (kind === 'calm') {
    toast('Seed scattered — the hawk stoops to feed and leaves the next Loose alone.');
    pop('Hawk calmed ✓', new THREE.Vector3(camFrame.cx, 6.2, 0), '#17808a');
  } else {
    toast(`Seed spent — the bell waits one more turn (budget ${state.budget}).`);
    pop('+1 turn ✓', new THREE.Vector3(camFrame.cx, 6.2, 0), '#17808a');
  }
  return r;
}
function loose() {
  if (screen !== 'playing' || busy) return { ok: false, reason: 'busy' };
  const before = new Map(state.pigeons.map((p) => [p.id, p.at]));
  const r = applyLoose(route, state);
  if (!r.ok) {
    feel.denials += 1;
    Audio_.denial();
    toast(r.reason, 2600, true);
    const lb = $('btn-loose');
    lb.classList.remove('wiggle'); void lb.offsetWidth; lb.classList.add('wiggle');
    return r;
  }
  busy = true;
  clearToast();
  Audio_.duckMusic();
  Audio_.flutter(r.events.length);
  Audio_.coo(0.05);
  const notes = [];
  flights = [];
  r.events.forEach((ev, i) => {
    const bird = pigeonViews.get(ev.pigeon);
    const fromPos = nodeViews.get(ev.from).pos.clone().add(new THREE.Vector3(0, 0.42, 0));
    const delay = i * 0.09; // the flock leaves perch by perch, not as one block
    const mk = (points, dur) => flights.push({
      bird, points, t: -delay, dur, kind: ev.type, ev, idx: i,
      tookOff: false, landed: false, trailT: 0,
      bank: clamp((points[points.length - 1].z - points[0].z) * 0.14, -0.6, 0.6),
    });
    if (ev.type === 'hop' || ev.type === 'blown' || ev.type === 'delivered') {
      const toPos = nodeViews.get(ev.to).pos.clone().add(new THREE.Vector3(0, 0.42, 0));
      mk([fromPos, toPos], clamp(0.58 + fromPos.distanceTo(toPos) * 0.055, 0.66, 1.05));
      if (ev.reason) notes.push(ev.reason);
    } else if (ev.type === 'wrong-cote' || ev.type === 'hawk') {
      const toPos = nodeViews.get(ev.to).pos.clone().add(new THREE.Vector3(0, 0.42, 0));
      mk([fromPos, toPos, fromPos.clone()], 1.05);
      notes.push(ev.reason);
    } else if (ev.type === 'stuck') {
      mk([fromPos, fromPos.clone().add(new THREE.Vector3(0, 0.35, 0)), fromPos.clone()], 0.6);
      notes.push(ev.reason);
    }
  });
  refreshHUD();
  // Resolve after flights land (checked in the animation loop).
  pendingLoose = { notes, before };
  return r;
}
let pendingLoose = null;
function finishLoose() {
  busy = false;
  const notes = pendingLoose ? pendingLoose.notes : [];
  pendingLoose = null;
  const deliveredNow = state.lastEvents.filter((e) => e.type === 'delivered');
  deliveredNow.forEach((ev, i) => {
    feel.deliveries += 1;
    const view = nodeViews.get(ev.to);
    const pos = view.pos.clone().add(new THREE.Vector3(0, 0.8, 0));
    featherBurst(pos, 20, 0xffe2b8);
    spawnPulse(view.pos.clone().add(new THREE.Vector3(0, 0.25, 0)), 0xd9a441, 3.6, 0.8);
    if (view.cote) { view.pulseT = 1; view.flagKick = 1; }
    const p = state.pigeons.find((x) => x.id === ev.pigeon);
    pop(`${p ? p.name : 'Letter'} delivered ✓`, pos.clone().add(new THREE.Vector3(0, 0.75, 0)), '#17808a');
    Audio_.delivered(i);
  });
  if (deliveredNow.length) { flashScreen(); addTrauma(0.14); }
  for (const ev of state.lastEvents.filter((e) => e.type === 'wrong-cote' || e.type === 'hawk')) {
    feel.wrongCotes += 1;
    const view = nodeViews.get(ev.to);
    spawnPulse(view.pos.clone().add(new THREE.Vector3(0, 0.3, 0)), 0xa93226, 3.0, 0.7);
    pop(ev.type === 'hawk' ? 'Hawk! ✕' : 'Wrong cote ✕',
      view.pos.clone().add(new THREE.Vector3(0, 1.35, 0)), '#a93226');
    const bird = pigeonViews.get(ev.pigeon);
    if (bird) bird.userData.shakeT = 0.55;
  }
  if (state.lastEvents.some((e) => e.type === 'wrong-cote' || e.type === 'hawk')) {
    Audio_.wrong(); addTrauma(0.1);
  }
  for (const ev of state.lastEvents.filter((e) => e.type === 'blown')) {
    feel.gusts += 1;
    const view = nodeViews.get(ev.to);
    spawnPulse(view.pos.clone().add(new THREE.Vector3(0, 0.3, 0)), 0x17808a, 3.0, 0.7);
    pop('Gust! ≋', view.pos.clone().add(new THREE.Vector3(0, 1.35, 0)), '#0d5a62');
  }
  if (state.lastEvents.some((e) => e.type === 'blown')) Audio_.gust();
  const hawkEvents = state.lastEvents.filter((e) => e.type === 'hawk');
  if (hawkEvents.length) { feel.hawkScares += hawkEvents.length; Audio_.screech(); }
  syncSystemsVisual();
  if (notes.length) toast(notes.join(' '), 3400);
  else clearToast(); // no stale refusal hanging over a clean turn
  // Dawn-bell pressure: toll as the last turns close in.
  const leftNow = state.budget - state.turns;
  if (state.status === 'playing' && leftNow <= 2) {
    feel.bellTolls += 1;
    Audio_.toll();
    pop(leftNow === 1 ? 'One turn to the bell!' : 'Two turns to the bell',
      new THREE.Vector3(camFrame.cx, 6.4, 0), '#a93226');
  }
  refreshHUD();
  if (state.status === 'won') {
    clearToast();
    const score = scoreFor(route, state);
    const rank = rankFor(route, state);
    const prevBest = save.best[route.id];
    if (!prevBest || score > prevBest.score) {
      save.best[route.id] = { score, rank, turns: state.turns };
    }
    save.unlocked = Math.max(save.unlocked, Math.min(ROUTES.length, route.id + 1));
    // Seed & tips: spare turns bank as seed, once per route per
    // improvement — replaying a mastered route cannot farm the tin.
    const tips = tipsFor(route, state);
    const alreadyBanked = save.tipsBanked[route.id] || 0;
    const banked = Math.max(0, tips - alreadyBanked);
    save.tipsBanked[route.id] = Math.max(alreadyBanked, tips);
    save.seed += banked;
    state.seed = save.seed;
    persist();
    Audio_.win();
    flashScreen();
    addTrauma(0.22);
    for (const p of state.pigeons) {
      const vp = nodeViews.get(p.at);
      featherBurst(vp.pos.clone().add(new THREE.Vector3(0, 1, 0)), 14, 0xfff7e8);
      spawnPulse(vp.pos.clone().add(new THREE.Vector3(0, 0.3, 0)), 0xd9a441, 4.2, 0.95);
      if (vp.cote) { vp.pulseT = 1; vp.flagKick = 1; }
    }
    $('complete-title').textContent = `${route.name} delivered`;
    $('complete-rank').textContent = rank;
    $('complete-text').textContent =
      `Every letter home in ${state.turns} turns (par ${route.par}, budget ${state.budget}) ` +
      `with ${state.flips} flips. Score ${score} pts${prevBest && prevBest.score >= score ? ` · best ${prevBest.score} pts` : ' · a new best for the post book!'}` +
      (banked > 0 ? ` Tips banked: +${banked} seed (tin: ${save.seed}).` : ` Seed tin: ${save.seed}.`);
    $('btn-next').textContent = route.id < ROUTES.length ? 'Next route' : 'Back to the post office';
    setTimeout(() => showScreen('complete'), 650);
  } else if (state.status === 'lost') {
    Audio_.lose();
    addTrauma(0.3);
    const left = state.pigeons.filter((p) => !p.delivered)
      .map((p) => `${p.name} (${COLOURS[p.colour].name})`).join(', ');
    $('gameover-text').textContent =
      `The dawn bell ran out after ${state.turns} turns with ${left} still out. ` +
      'Flips are free — read every arrow, then loose.';
    setTimeout(() => showScreen('gameover'), 650);
  }
}

// ---------- input ----------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
function pickJunction(ev) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(hitMeshes, false);
  return hits.length ? hits[0].object.userData.nodeId : null;
}
renderer.domElement.addEventListener('pointerdown', (ev) => {
  Audio_.ensure();
  if (screen !== 'playing') return;
  const id = pickJunction(ev);
  if (id) flipJunction(id);
});
renderer.domElement.addEventListener('pointermove', (ev) => {
  if (screen !== 'playing') return;
  const id = pickJunction(ev);
  renderer.domElement.style.cursor = id ? 'pointer' : '';
  if (id && id !== selectedJunction) { selectedJunction = id; refreshSelection(); }
});
function moveSelection(dir) {
  const js = junctions(route);
  const idx = Math.max(0, js.findIndex((j) => j.id === selectedJunction));
  selectedJunction = js[(idx + dir + js.length) % js.length].id;
  refreshSelection();
  Audio_.hover();
}
document.addEventListener('keydown', (ev) => {
  const key = ev.key;
  if (key === 'm' || key === 'M') { toggleMute(); return; }
  if (screen === 'playing') {
    if (key === ' ' || key === 'Spacebar') { ev.preventDefault(); Audio_.ensure(); loose(); }
    else if (key === 'Enter') { Audio_.ensure(); if (selectedJunction) flipJunction(selectedJunction); }
    else if (key === 'ArrowRight' || key === 'ArrowDown') { ev.preventDefault(); moveSelection(1); }
    else if (key === 'ArrowLeft' || key === 'ArrowUp') { ev.preventDefault(); moveSelection(-1); }
    else if (key === 'r' || key === 'R') restage();
    else if (key === 'c' || key === 'C') { Audio_.ensure(); rescue('calm'); }
    else if (key === 'e' || key === 'E') { Audio_.ensure(); rescue('turn'); }
    else if (key === 'p' || key === 'P' || key === 'Escape') showScreen('paused');
    else if (/^[1-9]$/.test(key)) {
      const j = junctions(route)[Number(key) - 1];
      if (j) { Audio_.ensure(); flipJunction(j.id); }
    } else if (key === '0') {
      const j = junctions(route)[9];
      if (j) { Audio_.ensure(); flipJunction(j.id); }
    }
  } else if (screen === 'paused') {
    if (key === 'p' || key === 'P' || key === 'Escape' || key === 'Enter') showScreen('playing');
    else if (key === 'r' || key === 'R') restage();
  } else if (screen === 'menu') {
    if (key === 'Enter' || key === ' ') { ev.preventDefault(); Audio_.ensure(); startLevel(Math.min(save.unlocked, ROUTES.length)); }
  }
});
function toggleMute() {
  save.settings.muted = !save.settings.muted;
  persist();
  Audio_.ensure();
  Audio_.applyVolume();
  $('btn-mute').textContent = `Sound: ${save.settings.muted ? 'off' : 'on'}`;
  toast(save.settings.muted ? 'Sound off — the village holds its breath.' : 'Sound on — coos and bells again.');
}

// Buttons.
$('btn-play').addEventListener('click', () => { Audio_.ensure(); startLevel(Math.min(save.unlocked, ROUTES.length)); });
$('btn-how').addEventListener('click', () => { $('screen-menu').classList.remove('open'); $('screen-how').classList.add('open'); });
$('btn-how-back').addEventListener('click', () => { $('screen-how').classList.remove('open'); $('screen-menu').classList.add('open'); });
$('btn-settings').addEventListener('click', () => { $('screen-menu').classList.remove('open'); $('screen-settings').classList.add('open'); syncSettings(); });
$('btn-settings-back').addEventListener('click', () => { $('screen-settings').classList.remove('open'); $('screen-menu').classList.add('open'); });
$('btn-mute').addEventListener('click', toggleMute);
$('btn-mute-hud').addEventListener('click', toggleMute);
$('btn-pause').addEventListener('click', () => { if (screen === 'playing') showScreen('paused'); });
$('btn-resume').addEventListener('click', () => showScreen('playing'));
$('btn-restage-pause').addEventListener('click', restage);
$('btn-quit-pause').addEventListener('click', () => showScreen('menu'));
$('btn-loose').addEventListener('click', () => { Audio_.ensure(); loose(); });
$('btn-next').addEventListener('click', () => {
  if (route.id < ROUTES.length) startLevel(route.id + 1);
  else showScreen('menu');
});
$('btn-replay').addEventListener('click', () => startLevel(route.id));
$('btn-menu-complete').addEventListener('click', () => showScreen('menu'));
$('btn-retry').addEventListener('click', () => startLevel(route.id));
$('btn-menu-gameover').addEventListener('click', () => showScreen('menu'));
for (const chip of ['chip-wind', 'chip-hawk', 'chip-seed']) {
  $(chip).addEventListener('click', () => {
    Audio_.ensure(); Audio_.hover();
    const sys = route.systems || {};
    let msg;
    if (chip === 'chip-wind') {
      msg = sys.wind
        ? `Wind: the teal-ribboned lane from ${nodeById(route, sys.wind.gusts[0].from).name} gusts on turns ${sys.wind.gusts[0].turns.join(', ')} — a bird flying it then is blown sideways to ${nodeById(route, sys.wind.gusts[0].sideways).name}.`
        : 'Wind: no gusts on this route — the ribbons first fly on Route 5.';
    } else if (chip === 'chip-hawk') {
      msg = sys.hawk
        ? `Hawk patrol: ${sys.hawk.patrol.map((id) => nodeById(route, id).name).join(' → ')}, one perch a turn. Landing on it scares a bird back. Calm it for ${RESCUE_COST.calm} seed (C).`
        : 'Hawk: none patrols this route — it first stoops on Route 7.';
    } else {
      msg = `Seed & tips: spare turns on a win bank as seed (tin: ${state.seed}). Spend ${RESCUE_COST.calm} to calm the hawk for a turn (C), ${RESCUE_COST.turn} for an extra turn (E).`;
    }
    toast(msg, 4200);
  });
}
$('btn-calm').addEventListener('click', () => { Audio_.ensure(); rescue('calm'); });
$('btn-extra-turn').addEventListener('click', () => { Audio_.ensure(); rescue('turn'); });
function syncSettings() {
  $('set-volume').value = save.settings.volume;
  $('set-shake').checked = save.settings.shake;
  $('set-flash').checked = save.settings.flash;
  $('set-music').checked = save.settings.music;
}
$('set-volume').addEventListener('input', (ev) => {
  save.settings.volume = Number(ev.target.value); persist(); Audio_.ensure(); Audio_.applyVolume();
});
$('set-shake').addEventListener('change', (ev) => { save.settings.shake = ev.target.checked; persist(); });
$('set-flash').addEventListener('change', (ev) => { save.settings.flash = ev.target.checked; persist(); });
$('set-music').addEventListener('change', (ev) => { save.settings.music = ev.target.checked; persist(); });

// ---------- camera / resize ----------
function layout() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.fov = camera.aspect < 0.8 ? 62 : camera.aspect < 1.3 ? 50 : 46;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', layout);
layout();
function cameraPose(t, dt = 0.016) {
  const aspect = camera.aspect;
  // Ease toward this route's framing; menu sits wide over the village.
  const wantDist = screen === 'menu' ? 21.5 : camFrame.tdist;
  const wantX = screen === 'menu' ? 0.5 : camFrame.tx;
  const k = Math.min(1, dt * 2.2);
  camFrame.dist += (wantDist - camFrame.dist) * k;
  camFrame.cx += (wantX - camFrame.cx) * k;
  camFrame.push += ((busy ? 0.965 : 1) - camFrame.push) * Math.min(1, dt * 3);
  const base = camFrame.dist * camFrame.push;
  const dist = aspect < 0.8 ? base * 1.82 : aspect < 1.3 ? base * 1.13 : base;
  const sway = screen === 'menu' ? Math.sin(t * 0.14) * 1.4 : Math.sin(t * 0.1) * 0.3;
  const shakeAmp = trauma * trauma * 0.35;
  const shX = (Math.random() - 0.5) * shakeAmp;
  const shY = (Math.random() - 0.5) * shakeAmp;
  camera.position.set(camFrame.cx + sway + shX, dist * (aspect < 0.8 ? 0.66 : 0.6) + shY, dist * 0.8);
  camera.lookAt(camFrame.cx, aspect < 0.8 ? 0.4 : 1.1, 0);
}

// ---------- animation loop ----------
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const rawDt = clock.getDelta();
  const dt = Math.min(rawDt, 0.05);
  elapsed += dt;
  const t = elapsed;
  trauma = Math.max(0, trauma - dt * 1.7);
  cameraPose(t, dt);

  // Arrow swings: anticipation counter-swing, spring throw with
  // overshoot, settle tick when it lands on the lane.
  for (const j of junctions(route)) {
    const view = nodeViews.get(j.id);
    if (!view || !view.arrowGroup) continue;
    let diff = view.arrowTarget - view.arrowAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (view.anticipT > 0) {
      view.anticipT -= Math.min(rawDt, 0.12);
      view.arrowAngle -= Math.sign(diff || 1) * Math.min(rawDt, 0.12) * 1.6; // wind up
      view.arrowVel = 0;
    } else if (view.swinging || Math.abs(diff) > 0.0005 || Math.abs(view.arrowVel) > 0.001) {
      // Substepped so the swing feels the same at any frame rate.
      let remain = Math.min(rawDt, 0.12);
      while (remain > 0) {
        const h = Math.min(remain, 1 / 60);
        let d = view.arrowTarget - view.arrowAngle;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        view.arrowVel += (d * 175 - view.arrowVel * 13.5) * h; // underdamped: overshoots
        view.arrowAngle += view.arrowVel * h;
        remain -= h;
      }
      if (view.swinging && Math.abs(diff) < 0.07 && Math.abs(view.arrowVel) < 1.0) {
        view.swinging = false;
        feel.settles += 1;
        Audio_.settleTick();
        spawnPulse(view.pos.clone().add(new THREE.Vector3(0, 0.12, 0)), 0xd9a441, 1.7, 0.42);
      }
    }
    view.arrowGroup.rotation.y = view.arrowAngle;
    const swingStretch = clamp(Math.abs(view.arrowVel) * 0.05, 0, 0.16);
    view.arrowGroup.scale.set(1 + swingStretch, 1, 1 - swingStretch * 0.5);
    if (view.ring && j.id === selectedJunction) {
      const s = 1.25 + Math.sin(t * 5) * 0.07;
      view.ring.scale.setScalar(s);
    }
  }
  // Idle pigeons: bob, peck, wing shuffle. Flying pigeons flap.
  const flying = new Set(flights.map((f) => f.bird));
  for (const [id, bird] of pigeonViews) {
    if (flying.has(bird)) continue;
    const p = state.pigeons.find((x) => x.id === id);
    const base = nodeViews.get(p.at).pos;
    let bounce = 0;
    if (bird.userData.settleT > 0) { // landing squash-and-recover
      bird.userData.settleT -= dt;
      const st = clamp(bird.userData.settleT / 0.3, 0, 1);
      bounce = Math.sin((1 - st) * Math.PI) * 0.09;
      bird.scale.set(0.82 * (1 + bounce * 0.7), 0.82 * (1 - bounce), 0.82 * (1 + bounce * 0.7));
    } else bird.scale.setScalar(0.82);
    bird.position.set(base.x, base.y + 0.42 + Math.abs(Math.sin(t * 2.2 + base.x)) * 0.035 - bounce * 0.5, base.z);
    if (bird.userData.shakeT > 0) { // wrong-cote head shake: "not mine!"
      bird.userData.shakeT -= dt;
      bird.userData.head.rotation.y = Math.sin(t * 34) * 0.5 * clamp(bird.userData.shakeT, 0, 1);
      bird.userData.head.rotation.z = 0.2;
    } else {
      bird.userData.head.rotation.y = 0;
      bird.userData.head.rotation.z = Math.max(0, Math.sin(t * 1.7 + base.z * 2)) * 0.55;
    }
    for (const w of bird.userData.wings) w.pivot.rotation.x = w.side * (0.08 + bounce * 2.2);
    bird.rotation.x = 0; bird.rotation.z = 0;
    bird.rotation.y = -0.5 + Math.sin(t * 0.6 + base.x) * 0.22;
  }
  // Flights along arcs.
  if (flights.length) {
    let allDone = true;
    for (const f of flights) {
      f.t += Math.min(rawDt, 0.3) / f.dur;
      if (f.t < 0) { // crouch anticipation on the perch before leaving
        allDone = false;
        const c = clamp(1 + f.t / 0.12, 0, 1);
        f.bird.scale.set(0.82 * (1 + c * 0.1), 0.82 * (1 - c * 0.16), 0.82 * (1 + c * 0.1));
        f.bird.position.y = f.points[0].y - c * 0.09;
        f.bird.userData.head.rotation.z = c * 0.5;
        continue;
      }
      if (!f.tookOff) {
        f.tookOff = true;
        feel.takeoffs += 1;
        f.bird.scale.setScalar(0.82);
        featherBurst(f.points[0].clone().add(new THREE.Vector3(0, -0.15, 0)), 5, 0xfff7e8);
        Audio_.takeoff(f.idx);
      }
      const ft = clamp(f.t, 0, 1);
      if (ft < 1) allDone = false;
      const segCount = f.points.length - 1;
      const segFloat = easeInOut(ft) * segCount;
      const seg = Math.min(segCount - 1, Math.floor(segFloat));
      const segT = segFloat - seg;
      const a = f.points[seg];
      const b = f.points[seg + 1];
      const pos = a.clone().lerp(b, segT);
      const arcH = 0.85 + a.distanceTo(b) * 0.11;
      pos.y += Math.sin(segT * Math.PI) * arcH;
      f.bird.position.copy(pos);
      const dir = b.clone().sub(a);
      if (dir.lengthSq() > 0.001) f.bird.rotation.y = Math.atan2(-dir.z, dir.x);
      // Pitch follows the arc: nose up leaving, nose down landing.
      f.bird.rotation.z = Math.cos(segT * Math.PI) * 0.34;
      // Bank into cross-lane travel; wrong-cote returns bank hardest.
      const bankAmp = f.kind === 'wrong-cote' || f.kind === 'hawk' ? 0.55 : f.bank;
      f.bird.rotation.x = Math.sin(segT * Math.PI) * bankAmp;
      // Wingbeat envelope: hard flaps out, glide mid-arc, flare in.
      const env = segT < 0.3 ? 1 : segT < 0.72 ? 0.32 : 0.95;
      const flap = Math.sin(t * (segT < 0.72 ? 30 : 22) + f.idx * 1.7) * 0.9 * env;
      for (const w of f.bird.userData.wings) {
        w.pivot.rotation.x = w.side * (0.18 + (env < 0.5 ? 0.34 : 0) + flap);
      }
      f.bird.userData.head.rotation.z = 0;
      f.trailT -= dt;
      if (f.trailT <= 0 && ft > 0.08 && ft < 0.92) { // shed a feather now and then
        f.trailT = 0.14;
        featherBurst(pos.clone().add(new THREE.Vector3(0, -0.2, 0)), 1, 0xfff2dd);
      }
      if (ft >= 1 && !f.landed) {
        f.landed = true;
        feel.landings += 1;
        f.bird.userData.settleT = 0.3;
        f.bird.rotation.x = 0; f.bird.rotation.z = 0;
        featherBurst(f.points[f.points.length - 1].clone().add(new THREE.Vector3(0, -0.25, 0)), 6, 0xffe2b8);
        spawnPulse(f.points[f.points.length - 1].clone().add(new THREE.Vector3(0, -0.3, 0)), 0xfff2dd, 1.9, 0.45);
        Audio_.land(f.idx);
      }
    }
    if (allDone) {
      flights = [];
      finishLoose();
    }
  }
  // Ring pulses expand and fade.
  for (const p of pulses) {
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) { p.m.visible = false; p.m.material.opacity = 0; continue; }
    const pt = 1 - p.life / p.max;
    p.m.scale.setScalar(0.55 + easeOut(pt) * p.grow);
    p.m.material.opacity = 0.85 * (1 - pt);
  }
  // Ambient birds circle the tower.
  for (const ab of ambientBirds) {
    const a = t * ab.speed + ab.phase;
    const x = 8.9 + Math.cos(a) * ab.radius;
    const z = -0.9 + Math.sin(a) * ab.radius;
    ab.bird.position.set(x, ab.height + Math.sin(t * 1.3 + ab.phase) * 0.35, z);
    ab.bird.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a)) + Math.PI;
    const flap = Math.sin(t * 15 + ab.phase) * 0.7;
    for (const w of ab.bird.userData.wings) w.pivot.rotation.x = w.side * (0.1 + flap);
  }
  // Hawk settles onto its next perch; gust ribbons breathe.
  if (hawkView && hawkView.grp.visible) {
    hawkView.grp.position.lerp(hawkView.target, Math.min(1, dt * 3.2));
    hawkView.grp.position.y += Math.sin(t * 2.2) * 0.0015;
    hawkView.grp.rotation.y = Math.sin(t * 0.7) * 0.35 - 0.4;
    if (hawkView.grp.userData.head) hawkView.grp.userData.head.rotation.y = Math.sin(t * 1.7) * 0.5;
    for (const w of hawkView.grp.userData.wings) {
      w.pivot.rotation.x = w.side * (0.14 + Math.sin(t * 2.2) * 0.06); // half-mantled
    }
    hawkView.ring.scale.setScalar(1 + Math.sin(t * 4) * 0.07);
  }
  for (const gv of gustViews) {
    if (gustActiveNext(gv.gust)) gv.mat.emissiveIntensity = 0.95 + Math.sin(t * 6) * 0.35;
  }
  // Clouds, smoke, flags, feathers.
  for (const cloud of clouds) {
    cloud.position.x += dt * 0.32;
    if (cloud.position.x > 34) cloud.position.x = -34;
  }
  for (const spr of smoke) {
    const ph = (t * 0.14 + spr.userData.phase) % 1;
    const src = spr.userData.src;
    spr.position.set(src.x + ph * 1.1, src.y + ph * 2.4, src.z + ph * 0.3);
    const s = 0.55 + ph * 1.7;
    spr.scale.set(s, s, 1);
    spr.material.opacity = 0.42 * (1 - ph);
  }
  const towerFlag = scene.userData.tower && scene.userData.tower.userData.flag;
  if (towerFlag) towerFlag.rotation.y = Math.sin(t * 3.1) * 0.28;
  for (const view of nodeViews.values()) {
    if (view.flag) {
      const kick = view.flagKick > 0 ? Math.sin((1 - view.flagKick) * Math.PI * 3) * view.flagKick * 0.9 : 0;
      view.flag.rotation.y = Math.sin(t * 3.4 + view.pos.z) * 0.3 + kick;
      if (view.flagKick > 0) view.flagKick = Math.max(0, view.flagKick - dt * 1.4);
    }
    if (view.cote && view.pulseT > 0) { // delivery bounce on the cote itself
      view.pulseT = Math.max(0, view.pulseT - dt * 1.8);
      const s = 1 + Math.sin(view.pulseT * Math.PI) * 0.045;
      view.cote.scale.set(s, 2 - s, s);
      if (view.pulseT === 0) view.cote.scale.set(1, 1, 1);
    }
  }
  for (const f of feathers) {
    if (f.life <= 0) continue;
    f.life -= dt;
    if (f.life <= 0) { f.m.visible = false; f.m.material.opacity = 0; continue; }
    f.vel.y -= dt * 2.1;
    f.vel.multiplyScalar(1 - dt * 1.4);
    f.m.position.addScaledVector(f.vel, dt);
    f.m.rotation.x += dt * f.spin;
    f.m.rotation.y += dt * f.spin * 0.7;
    f.m.material.opacity = clamp(f.life, 0, 0.95);
  }
  renderer.render(scene, camera);
}

// ---------- boot ----------
buildRouteScene();
selectedJunction = junctions(route)[0].id;
refreshMenu();
syncSettings();
const deepLevel = Number(params.get('level'));
if (deepLevel >= 1 && deepLevel <= ROUTES.length) {
  startLevel(deepLevel);
} else {
  showScreen('menu');
  refreshHUD();
}
animate();

// Test / playtest hooks (not in player-facing UI).
window.__dovecote = {
  version: VERSION,
  info() {
    return {
      version: VERSION,
      screen,
      levelId: route.id,
      routeName: route.name,
      turns: state.turns,
      flips: state.flips,
      par: route.par,
      budget: state.budget,
      status: state.status,
      delivered: deliveredCount(state),
      pigeons: state.pigeons.map((p) => ({ id: p.id, colour: p.colour, at: p.at, delivered: p.delivered })),
      arrows: { ...state.arrows },
      junctions: junctions(route).map((j) => j.id),
      score: scoreFor(route, state),
      rank: rankFor(route, state),
      busy,
      feel: { ...feel },
      cameraDist: Math.round(camFrame.dist * 10) / 10,
      cameraTargetDist: Math.round(camFrame.tdist * 10) / 10,
      selected: selectedJunction,
      settings: { ...save.settings },
      unlocked: save.unlocked,
      seed: state.seed,
      hawkNext: hawkNextId(),
      hawkCalmTurns: state.hawkCalmTurns,
      gustNext: (route.systems && route.systems.wind)
        ? route.systems.wind.gusts.some((g) => gustActiveNext(g)) : false,
      systems: route.systems ? Object.keys(route.systems) : [],
    };
  },
  startLevel(id) { startLevel(id); },
  flip(nodeId) { return flipJunction(nodeId); },
  flipIndex(i) { const j = junctions(route)[i]; return j ? flipJunction(j.id) : { ok: false }; },
  loose() { return loose(); },
  restage() { restage(); },
  rescue(kind) { return rescue(kind); },
};
