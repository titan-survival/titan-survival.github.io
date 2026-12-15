import * as THREE from 'three';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
export const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
export const angleDiff = (a, b) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

// Seeded RNG (mulberry32)
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function hash2(x, z, seed = 0) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(seed | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const _c = new THREE.Color();
const _m = new THREE.Matrix4();
const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);

// Face definitions for a unit box centred at origin (corners in -0.5..0.5)
const FACES = [
  { n: [1, 0, 0], c: [[0.5, -0.5, 0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5]], uv: 'zy' },
  { n: [-1, 0, 0], c: [[-0.5, -0.5, -0.5], [-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5]], uv: 'zy' },
  { n: [0, 1, 0], c: [[-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5]], uv: 'xz' },
  { n: [0, -1, 0], c: [[-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [-0.5, -0.5, 0.5]], uv: 'xz' },
  { n: [0, 0, 1], c: [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]], uv: 'xy' },
  { n: [0, 0, -1], c: [[0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5]], uv: 'xy' },
];

/**
 * Accumulates coloured boxes into a single merged BufferGeometry.
 * box(cx, y0, cz, w, h, d, color, opts) — x/z centred, y from bottom.
 */
export class BoxBuilder {
  constructor() {
    this.pos = []; this.nrm = []; this.col = []; this.uv = []; this.idx = [];
    this.v = 0;
  }
  box(cx, y0, cz, w, h, d, color, opts = {}) {
    const ao = opts.ao !== false;
    const jitter = opts.jitter ?? 0.05;
    _c.set(color);
    const j = 1 + (Math.random() - 0.5) * 2 * jitter;
    const r = _c.r * j, g = _c.g * j, b = _c.b * j;
    const hasRot = opts.rx || opts.ry || opts.rz;
    if (hasRot) {
      _e.set(opts.rx || 0, opts.ry || 0, opts.rz || 0);
      _q.setFromEuler(_e);
      _m.compose(_v.set(cx, y0 + h / 2, cz), _q, _s);
    }
    const uvs = opts.uvScale ?? 1;
    for (const f of FACES) {
      if (opts.skip && opts.skip.includes(f.uv + f.n.join(''))) continue;
      if (opts.noBottom && f.n[1] === -1) continue;
      const base = this.v;
      for (let k = 0; k < 4; k++) {
        const c = f.c[k];
        let x = c[0] * w, y = c[1] * h, z = c[2] * d;
        // world-aligned uv using local coords offset by centre
        let u, vv;
        const lx = x + cx, ly = y + y0 + h / 2, lz = z + cz;
        if (f.uv === 'zy') { u = lz; vv = ly; }
        else if (f.uv === 'xz') { u = lx; vv = lz; }
        else { u = lx; vv = ly; }
        if (hasRot) {
          _v.set(x, y, z).applyMatrix4(_m);
          x = _v.x; y = _v.y; z = _v.z;
        } else { x += cx; y += y0 + h / 2; z += cz; }
        this.pos.push(x, y, z);
        let shade = 1;
        if (ao && f.n[1] === 0 && c[1] < 0) shade = 0.72;
        if (f.n[1] === -1) shade = 0.6;
        this.col.push(r * shade, g * shade, b * shade);
        this.uv.push(u * uvs, vv * uvs);
      }
      if (hasRot) { _n.set(f.n[0], f.n[1], f.n[2]).applyQuaternion(_q); }
      else _n.set(f.n[0], f.n[1], f.n[2]);
      for (let k = 0; k < 4; k++) this.nrm.push(_n.x, _n.y, _n.z);
      this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      this.v += 4;
    }
    return this;
  }
  get empty() { return this.v === 0; }
  toGeometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.v > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

function makeCanvasTexture(size, draw, nearest = true) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  draw(ctx, size);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  if (nearest) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; }
  t.anisotropy = 2;
  return t;
}

// Voxel block texture: noisy surface with subtle block edge lines.
export function createBlockTexture() {
  return makeCanvasTexture(16, (ctx, s) => {
    const img = ctx.createImageData(s, s);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      let v = 215 + Math.random() * 40;
      if (Math.random() < 0.08) v -= 35;
      if (x === 0 || y === 0) v *= 0.82;
      if (x === s - 1 || y === s - 1) v *= 0.9;
      const i = (y * s + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  });
}

export function createSkinTexture() {
  return makeCanvasTexture(16, (ctx, s) => {
    const img = ctx.createImageData(s, s);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      let v = 225 + Math.random() * 30;
      if ((x + y * 3) % 7 === 0) v -= 18;
      const i = (y * s + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  });
}

export function createWaterTexture() {
  return makeCanvasTexture(32, (ctx, s) => {
    const img = ctx.createImageData(s, s);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const w = Math.sin((x / s) * Math.PI * 4) * 0.5 + Math.sin(((x + y) / s) * Math.PI * 6) * 0.5;
      let v = 200 + w * 25 + Math.random() * 20;
      const i = (y * s + x) * 4;
      img.data[i] = v * 0.85; img.data[i + 1] = v * 0.95; img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  });
}

export function formatTime(hours) {
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours % 1) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
