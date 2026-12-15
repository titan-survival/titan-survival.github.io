import * as THREE from 'three';

const CELL = 8;
const key = (ix, iz) => (ix + 1000) * 4000 + (iz + 1000);

/**
 * Static/dynamic axis-aligned boxes in a spatial hash, plus terrain-aware raycasting.
 * box: { minX,minY,minZ,maxX,maxY,maxZ, type, ref, solid, enabled }
 */
export class CollisionWorld {
  constructor(gen) {
    this.gen = gen;
    this.map = new Map();
    this.stamp = 1;
    this.count = 0;
  }
  addBox(minX, minY, minZ, maxX, maxY, maxZ, type = 'static', ref = null) {
    const b = { minX, minY, minZ, maxX, maxY, maxZ, type, ref, enabled: true, solid: type !== 'ladder' && type !== 'trigger', _s: 0, cells: [] };
    this.insert(b);
    return b;
  }
  insert(b) {
    const x0 = Math.floor(b.minX / CELL), x1 = Math.floor(b.maxX / CELL);
    const z0 = Math.floor(b.minZ / CELL), z1 = Math.floor(b.maxZ / CELL);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const k = key(ix, iz);
      let arr = this.map.get(k);
      if (!arr) { arr = []; this.map.set(k, arr); }
      arr.push(b);
      b.cells.push(k);
    }
    this.count++;
  }
  remove(b) {
    if (!b) return;
    for (const k of b.cells) {
      const arr = this.map.get(k);
      if (!arr) continue;
      const i = arr.indexOf(b);
      if (i >= 0) arr.splice(i, 1);
    }
    b.cells.length = 0;
    this.count--;
  }
  query(minX, minZ, maxX, maxZ, out = []) {
    out.length = 0;
    const s = ++this.stamp;
    const x0 = Math.floor(minX / CELL), x1 = Math.floor(maxX / CELL);
    const z0 = Math.floor(minZ / CELL), z1 = Math.floor(maxZ / CELL);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const arr = this.map.get(key(ix, iz));
      if (!arr) continue;
      for (const b of arr) {
        if (b._s === s || !b.enabled) continue;
        b._s = s;
        if (b.maxX < minX || b.minX > maxX || b.maxZ < minZ || b.minZ > maxZ) continue;
        out.push(b);
      }
    }
    return out;
  }
  pointInBox(x, y, z, solidOnly = true) {
    const arr = this.map.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!arr) return null;
    for (const b of arr) {
      if (!b.enabled || (solidOnly && !b.solid)) continue;
      if (x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY && z >= b.minZ && z <= b.maxZ) return b;
    }
    return null;
  }
  /** Highest solid surface at (x,z) not above maxY. */
  terrainAt(x, y, z) { return y > -50 && y <= this.gen.getHeight(x, z); }
  surfaceAt(x, z, maxY = 1e9) {
    let h = maxY < -50 ? -1e9 : this.gen.getHeight(x, z);
    const arr = this.map.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (arr) for (const b of arr) {
      if (!b.enabled || !b.solid) continue;
      if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && b.maxY <= maxY && b.maxY > h) h = b.maxY;
    }
    return h;
  }
  /**
   * March a ray. spheres: optional array of {pos, r, owner, part} for creature hit tests.
   * Returns { point, dist, normalHint, box, sphere, terrain } or null.
   */
  raycast(origin, dir, maxDist, spheres = null, step = 0.35) {
    let best = null;
    const p = new THREE.Vector3();
    let prevT = 0;
    for (let t = step; t <= maxDist; t += step) {
      p.copy(origin).addScaledVector(dir, t);
      let hit = null;
      if (this.terrainAt(p.x, p.y, p.z)) hit = { terrain: true };
      else {
        const b = this.pointInBox(p.x, p.y, p.z, true);
        if (b) hit = { box: b };
      }
      if (hit) {
        // refine
        let lo = prevT, hi = t;
        for (let k = 0; k < 6; k++) {
          const mid = (lo + hi) / 2;
          p.copy(origin).addScaledVector(dir, mid);
          const inside = this.terrainAt(p.x, p.y, p.z) || !!this.pointInBox(p.x, p.y, p.z, true);
          if (inside) hi = mid; else lo = mid;
        }
        p.copy(origin).addScaledVector(dir, hi);
        best = { point: p.clone(), dist: hi, ...hit };
        break;
      }
      prevT = t;
    }
    if (spheres) {
      const limit = best ? best.dist : maxDist;
      const oc = new THREE.Vector3();
      let sBest = null;
      for (const s of spheres) {
        oc.subVectors(origin, s.pos);
        const b = oc.dot(dir);
        const c = oc.lengthSq() - s.r * s.r;
        const disc = b * b - c;
        if (disc < 0) continue;
        const tt = -b - Math.sqrt(disc);
        if (tt <= 0 || tt >= limit) continue;
        // weak points win over body parts they sit against
        const score = tt - (s.kind === 'nape' || s.kind === 'core' ? 2.5 : 0);
        if (!sBest || score < sBest.score) sBest = { score, tt, s };
      }
      if (sBest && (!best || sBest.tt < best.dist)) best = { point: origin.clone().addScaledVector(dir, sBest.tt), dist: sBest.tt, sphere: sBest.s };
    }
    return best;
  }
}
