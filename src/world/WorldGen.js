import { Noise2D } from './Noise.js';
import { clamp, lerp, smoothstep, hash2 } from '../core/utils.js';
import { GRID, CELL, HALF, WATER_Y, LOCATIONS, LOC, RIVER_IN, RIVER_OUT, ROADS, HAVEN } from './Locations.js';

export const BIOME = { GRASS: 0, FOREST: 1, SAND: 2, ROCK: 3, SNOW: 4, ROAD: 5, CITY: 6, BASALT: 7, BED: 8, PAVE: 9, FARM: 10, MEADOW: 11 };
export const BIOME_COLORS = {
  0: [0x5f9b3c, 0x7a5a3a], 1: [0x3f7a2e, 0x6a4a30], 2: [0xd8c78e, 0xbfa874], 3: [0x8a8a86, 0x6e6e6a],
  4: [0xeef3f6, 0x8a8a8f], 5: [0x9a7b52, 0x7a5a3a], 6: [0x8f8a80, 0x6f6a62], 7: [0x3e3636, 0x2a2424],
  8: [0x8a7b5a, 0x6a5b40], 9: [0xa39e92, 0x7a7670], 10: [0xa08f48, 0x6a4a30], 11: [0x6aa846, 0x7a5a3a],
};

function distSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  let t = l2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0;
  t = clamp(t, 0, 1);
  return { d: Math.hypot(px - (ax + t * dx), pz - (az + t * dz)), t };
}
export function distPolyline(px, pz, pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const r = distSeg(px, pz, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    if (r.d < best) best = r.d;
  }
  return best;
}

export class WorldGen {
  constructor(seed) {
    this.seed = seed;
    this.n1 = new Noise2D(seed);
    this.n2 = new Noise2D(seed + 1013);
    this.heights = new Int16Array(GRID * GRID);
    this.biome = new Uint8Array(GRID * GRID);
    this.generate();
  }

  riverDist(x, z) { return Math.min(distPolyline(x, z, RIVER_IN), distPolyline(x, z, RIVER_OUT)); }
  roadDist(x, z) {
    let best = Infinity;
    for (const r of ROADS) best = Math.min(best, distPolyline(x, z, r));
    return best;
  }
  forestDensity(x, z) {
    const woods = smoothstep(-70, -115, x) * smoothstep(-185, -150, z) * smoothstep(285, 250, z);
    const patches = smoothstep(0.25, 0.5, this.n2.fbm(x * 0.012 + 300, z * 0.012, 2));
    return clamp(Math.max(woods, patches * 0.7), 0, 1);
  }

  rawHeight(x, z) {
    const n1 = this.n1, n2 = this.n2;
    let h = 13 + n1.fbm(x * 0.0045, z * 0.0045, 4) * 7 + n2.fbm(x * 0.03, z * 0.03, 2) * 1.5;
    const m = smoothstep(-105, -230, z);
    if (m > 0) {
      const r = 1 - Math.abs(n1.noise(x * 0.012 + 50, z * 0.012));
      h += m * (14 + r * r * 34 + n2.fbm(x * 0.02, z * 0.02, 3) * 6);
    }
    const fw = smoothstep(-80, -160, x) * (1 - m);
    h += fw * n2.fbm(x * 0.01, z * 0.01, 2) * 5;
    const e = Math.max(Math.abs(x), Math.abs(z));
    if (e > 282) h += (e - 282) * 1.6;

    // canyon into The Maw
    const c = distSeg(x, z, 62, -165, 40, -228);
    if (c.d < 14) {
      const floor = lerp(22, 16, c.t);
      h = Math.min(h, floor + Math.max(0, c.d - 5) * 2.2);
    }
    // path to the caverns
    const cv = distSeg(x, z, -82, -135, -60, -172);
    if (cv.d < 12) {
      const floor = lerp(16, 18, cv.t);
      h = Math.min(h, floor + Math.max(0, cv.d - 4) * 1.8);
    }

    for (const loc of LOCATIONS) {
      if (loc.flat == null) continue;
      const d = Math.hypot(x - loc.x, z - loc.z);
      const blend = loc.id === 'maw' ? 8 : loc.id === 'caverns' ? 40 : 28;
      const inner = loc.id === 'maw' ? loc.r : loc.r * 0.85;
      if (d < inner + blend) {
        const t = smoothstep(inner + blend, inner, d);
        h = lerp(h, loc.flat, t);
      }
    }
    // river
    const dr = this.riverDist(x, z);
    if (dr < 16) h = lerp(h, 3.5, smoothstep(16, 5, dr));
    // lake
    const dl = Math.hypot(x - 60, z - 25) + n2.noise(x * 0.05, z * 0.05) * 5;
    if (dl < 44) h = lerp(h, 2, smoothstep(44, 22, dl));
    return h;
  }

  generate() {
    const H = this.heights;
    for (let j = 0; j < GRID; j++) {
      for (let i = 0; i < GRID; i++) {
        const x = -HALF + (i + 0.5) * CELL, z = -HALF + (j + 0.5) * CELL;
        H[j * GRID + i] = Math.max(1, Math.round(this.rawHeight(x, z)));
      }
    }
    // biomes
    for (let j = 0; j < GRID; j++) {
      for (let i = 0; i < GRID; i++) {
        const idx = j * GRID + i;
        const h = H[idx];
        const x = -HALF + (i + 0.5) * CELL, z = -HALF + (j + 0.5) * CELL;
        let steep = 0;
        if (i > 0) steep = Math.max(steep, Math.abs(h - H[idx - 1]));
        if (i < GRID - 1) steep = Math.max(steep, Math.abs(h - H[idx + 1]));
        if (j > 0) steep = Math.max(steep, Math.abs(h - H[idx - GRID]));
        if (j < GRID - 1) steep = Math.max(steep, Math.abs(h - H[idx + GRID]));
        let b;
        const inHaven = Math.abs(x - HAVEN.x) < HAVEN.half && Math.abs(z - HAVEN.z) < HAVEN.half;
        if (h < WATER_Y) b = BIOME.BED;
        else if (h <= 7 && (this.riverDist(x, z) < 20 || Math.hypot(x - 60, z - 25) < 50)) b = BIOME.SAND;
        else if (Math.hypot(x - LOC.maw.x, z - LOC.maw.z) < LOC.maw.r + 4) b = BIOME.BASALT;
        else if (inHaven) b = Math.hypot(x - HAVEN.x, z - HAVEN.z) < 15 || Math.abs(x) < 3 || Math.abs(z - HAVEN.z) < 3 ? BIOME.PAVE : BIOME.GRASS;
        else if (this.roadDist(x, z) < 2.6 && steep < 3) b = BIOME.ROAD;
        else if (Math.hypot(x - LOC.calder.x, z - LOC.calder.z) < LOC.calder.r && this.n2.noise(x * 0.08, z * 0.08) > -0.4) b = BIOME.CITY;
        else if (x > 190 && x < 225 && z > 140 && z < 168) b = BIOME.FARM;
        else if (h >= 46) b = BIOME.SNOW;
        else if (steep >= 3 || h >= 35) b = BIOME.ROCK;
        else if (this.forestDensity(x, z) > 0.45) b = BIOME.FOREST;
        else b = this.n1.noise(x * 0.02 + 99, z * 0.02) > 0.35 ? BIOME.MEADOW : BIOME.GRASS;
        this.biome[idx] = b;
      }
    }
  }

  cellIndex(x, z) {
    const i = clamp(Math.floor((x + HALF) / CELL), 0, GRID - 1);
    const j = clamp(Math.floor((z + HALF) / CELL), 0, GRID - 1);
    return j * GRID + i;
  }
  getHeight(x, z) {
    if (x < -HALF || x >= HALF || z < -HALF || z >= HALF) return 80;
    return this.heights[this.cellIndex(x, z)];
  }
  getBiome(x, z) { return this.biome[this.cellIndex(x, z)]; }
  isWater(x, z) { return this.getHeight(x, z) < WATER_Y; }
  nearWater(x, z, r = 2.5) {
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      if (this.isWater(x + Math.cos(ang) * r, z + Math.sin(ang) * r)) return true;
    }
    return this.isWater(x, z);
  }
  jitter(i, j) { return hash2(i, j, this.seed); }

  createMapCanvas() {
    const cv = document.createElement('canvas');
    cv.width = cv.height = GRID;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(GRID, GRID);
    const tmp = [0, 0, 0];
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
      const idx = j * GRID + i;
      const h = this.heights[idx];
      const b = this.biome[idx];
      const col = BIOME_COLORS[b][0];
      tmp[0] = (col >> 16) & 255; tmp[1] = (col >> 8) & 255; tmp[2] = col & 255;
      const hn = i > 0 && j > 0 ? this.heights[idx - GRID - 1] : h;
      let shade = 1 + (h - hn) * 0.07 + (h - 12) * 0.006;
      shade = clamp(shade, 0.6, 1.35);
      const p = idx * 4;
      if (h < WATER_Y) {
        const depth = clamp((WATER_Y - h) / 5, 0, 1);
        img.data[p] = 40 - depth * 20; img.data[p + 1] = 100 - depth * 30; img.data[p + 2] = 140 - depth * 20;
      } else {
        img.data[p] = clamp(tmp[0] * shade * 0.85, 0, 255);
        img.data[p + 1] = clamp(tmp[1] * shade * 0.85, 0, 255);
        img.data[p + 2] = clamp(tmp[2] * shade * 0.85, 0, 255);
      }
      img.data[p + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }
}
