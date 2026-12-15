import * as THREE from 'three';
import { GRID, CELL, HALF } from './Locations.js';
import { BIOME_COLORS, BIOME } from './WorldGen.js';

const CHUNK = 32; // cells per chunk side
const AO = [1, 0.8, 0.68, 0.58];

export class Terrain {
  constructor(game, gen, material) {
    this.game = game;
    this.gen = gen;
    this.material = material;
    this.group = new THREE.Group();
    this.chunks = [];
    this.build();
  }

  build() {
    const gen = this.gen;
    const H = gen.heights;
    const B = gen.biome;
    const n = GRID / CHUNK;
    const ctop = new THREE.Color(), cside = new THREE.Color(), tint = new THREE.Color();
    const hAt = (i, j) => (i < 0 || j < 0 || i >= GRID || j >= GRID ? 0 : H[j * GRID + i]);
    for (let cj = 0; cj < n; cj++) {
      for (let ci = 0; ci < n; ci++) {
        const pos = [], nrm = [], col = [], uv = [], idx = [];
        let v = 0;
        const quad = (p, nx, ny, nz, colors, uvs) => {
          for (let k = 0; k < 4; k++) {
            pos.push(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]);
            nrm.push(nx, ny, nz);
            col.push(colors[k * 3], colors[k * 3 + 1], colors[k * 3 + 2]);
            uv.push(uvs[k * 2], uvs[k * 2 + 1]);
          }
          idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
          v += 4;
        };
        for (let j = cj * CHUNK; j < (cj + 1) * CHUNK; j++) {
          for (let i = ci * CHUNK; i < (ci + 1) * CHUNK; i++) {
            const h = H[j * GRID + i];
            const b = B[j * GRID + i];
            const x0 = -HALF + i * CELL, z0 = -HALF + j * CELL, x1 = x0 + CELL, z1 = z0 + CELL;
            const jit = 0.93 + gen.jitter(i, j) * 0.14;
            ctop.setHex(BIOME_COLORS[b][0]);
            if (b === BIOME.GRASS || b === BIOME.FOREST || b === BIOME.MEADOW) {
              const t = gen.n2.noise(i * 0.05, j * 0.05) * 0.5 + 0.5;
              tint.setHex(0x8fa040);
              ctop.lerp(tint, t * 0.25);
            }
            ctop.multiplyScalar(jit);
            cside.setHex(BIOME_COLORS[b][1]).multiplyScalar(jit);
            // top face AO per corner
            const ao = (sx, sz) => {
              let c = 0;
              if (hAt(i + sx, j) > h) c++;
              if (hAt(i, j + sz) > h) c++;
              if (hAt(i + sx, j + sz) > h) c++;
              return AO[c];
            };
            const a0 = ao(-1, 1), a1 = ao(1, 1), a2 = ao(1, -1), a3 = ao(-1, -1);
            quad(
              [x0, h, z1, x1, h, z1, x1, h, z0, x0, h, z0], 0, 1, 0,
              [ctop.r * a0, ctop.g * a0, ctop.b * a0, ctop.r * a1, ctop.g * a1, ctop.b * a1,
                ctop.r * a2, ctop.g * a2, ctop.b * a2, ctop.r * a3, ctop.g * a3, ctop.b * a3],
              [x0, z1, x1, z1, x1, z0, x0, z0],
            );
            // sides
            const sides = [
              [1, 0, hAt(i + 1, j)], [-1, 0, hAt(i - 1, j)], [0, 1, hAt(i, j + 1)], [0, -1, hAt(i, j - 1)],
            ];
            for (const [dx, dz, hn] of sides) {
              if (hn >= h) continue;
              const lo = Math.max(hn, 0);
              const top = 0.92, bot = h - lo > 3 ? 0.5 : 0.62;
              // grass lip: top strip uses top colour when drop is small
              const tc = h - lo <= 2 && (b === BIOME.GRASS || b === BIOME.MEADOW || b === BIOME.FOREST) ? ctop : cside;
              const cs = [cside.r * bot, cside.g * bot, cside.b * bot, cside.r * bot, cside.g * bot, cside.b * bot,
                tc.r * top, tc.g * top, tc.b * top, tc.r * top, tc.g * top, tc.b * top];
              let p, u;
              if (dx === 1) { p = [x1, lo, z1, x1, lo, z0, x1, h, z0, x1, h, z1]; u = [z1, lo, z0, lo, z0, h, z1, h]; }
              else if (dx === -1) { p = [x0, lo, z0, x0, lo, z1, x0, h, z1, x0, h, z0]; u = [z0, lo, z1, lo, z1, h, z0, h]; }
              else if (dz === 1) { p = [x0, lo, z1, x1, lo, z1, x1, h, z1, x0, h, z1]; u = [x0, lo, x1, lo, x1, h, x0, h]; }
              else { p = [x1, lo, z0, x0, lo, z0, x0, h, z0, x1, h, z0]; u = [x1, lo, x0, lo, x0, h, x1, h]; }
              quad(p, dx, 0, dz, cs, u);
            }
          }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.setIndex(v > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
        g.computeBoundingSphere();
        const mesh = new THREE.Mesh(g, this.material);
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        mesh.userData.center = new THREE.Vector3(-HALF + (ci + 0.5) * CHUNK * CELL, 15, -HALF + (cj + 0.5) * CHUNK * CELL);
        this.group.add(mesh);
        this.chunks.push(mesh);
      }
    }
  }

  updateVisibility(camPos, viewDist) {
    const r = viewDist + CHUNK * CELL * 0.75;
    for (const c of this.chunks) {
      const d = Math.hypot(c.userData.center.x - camPos.x, c.userData.center.z - camPos.z);
      c.visible = d < r;
    }
  }
}
