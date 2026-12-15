import * as THREE from 'three';
import { BoxBuilder, mulberry32 } from '../core/utils.js';
import { HALF, WATER_Y, LOC, HAVEN } from './Locations.js';
import { BIOME } from './WorldGen.js';

export const NODE_TYPES = {
  oak: { kind: 'tree', hp: 6, tool: 'axe', yield: [['wood', 4, 6], ['fiber', 0, 1]], label: 'Chop tree', respawn: 420 },
  pine: { kind: 'tree', hp: 7, tool: 'axe', yield: [['wood', 5, 7]], label: 'Chop pine', respawn: 420 },
  birch: { kind: 'tree', hp: 5, tool: 'axe', yield: [['wood', 3, 5], ['herb', 0, 1]], label: 'Chop birch', respawn: 420 },
  dead: { kind: 'tree', hp: 4, tool: 'axe', yield: [['wood', 2, 4]], label: 'Chop dead tree', respawn: 600 },
  rock: { kind: 'rock', hp: 5, tool: 'pick', yield: [['stone', 3, 5]], label: 'Mine rock', respawn: 360 },
  ore: { kind: 'rock', hp: 8, tool: 'pick', needsTool: true, yield: [['iron_ore', 2, 3], ['stone', 1, 2]], label: 'Mine iron vein', respawn: 600 },
  crystal: { kind: 'rock', hp: 7, tool: 'pick', needsTool: true, yield: [['shard', 1, 2], ['iron_ore', 1, 2]], label: 'Mine resonite crystal', respawn: 900, glow: true },
  berry: { kind: 'plant', hp: 1, yield: [['berries', 2, 4], ['fiber', 0, 1]], label: 'Pick berries', respawn: 300 },
  mushroom: { kind: 'plant', hp: 1, yield: [['mushroom', 1, 2]], label: 'Gather mushrooms', respawn: 300 },
  herb: { kind: 'plant', hp: 1, yield: [['herb', 1, 2]], label: 'Gather herbs', respawn: 300 },
  grass: { kind: 'plant', hp: 1, yield: [['fiber', 2, 3]], label: 'Cut fibrous grass', respawn: 240 },
};

const SC = 80; // super-chunk size
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

function buildGeometries() {
  const G = {};
  const mk = (fn) => { const b = new BoxBuilder(); fn(b); return b.toGeometry(); };
  G.oak = mk((b) => {
    b.box(0, 0, 0, 1, 6, 1, 0x6b4a2e, { jitter: 0 });
    b.box(0, 4.5, 0, 5, 2.5, 5, 0x4a8a32, { jitter: 0 });
    b.box(0, 7, 0, 3.4, 1.8, 3.4, 0x559a3a, { jitter: 0 });
    b.box(1.9, 5.2, 1.3, 1.6, 1.6, 1.6, 0x4e9034, { jitter: 0 });
    b.box(-1.8, 4.2, -1.1, 1.4, 1.2, 1.4, 0x468430, { jitter: 0 });
  });
  G.pine = mk((b) => {
    b.box(0, 0, 0, 0.8, 9, 0.8, 0x5a3a22, { jitter: 0 });
    [[2.5, 5], [4, 4], [5.5, 3], [7, 2], [8.5, 1]].forEach(([y, s], i) => b.box(0, y, 0, s, 1.5, s, i % 2 ? 0x2e5a34 : 0x335f38, { jitter: 0 }));
  });
  G.birch = mk((b) => {
    b.box(0, 0, 0, 0.7, 7, 0.7, 0xe8e4da, { jitter: 0 });
    for (let y = 0.8; y < 5; y += 1.3) b.box(0, y, 0, 0.72, 0.15, 0.72, 0x2a2a2a, { jitter: 0, ao: false });
    b.box(0, 4.5, 0, 3.6, 3.5, 3.6, 0x7ab04a, { jitter: 0 });
    b.box(0.9, 6.6, 0.4, 1.8, 1.4, 1.8, 0x86b852, { jitter: 0 });
  });
  G.dead = mk((b) => {
    b.box(0, 0, 0, 0.8, 6, 0.8, 0x5a5048, { jitter: 0 });
    b.box(0.9, 3.5, 0, 1.8, 0.3, 0.3, 0x5a5048, { jitter: 0, rz: 0.5 });
    b.box(-0.7, 4.6, 0.2, 1.4, 0.3, 0.3, 0x5a5048, { jitter: 0, rz: -0.6 });
    b.box(0, 5.2, -0.6, 0.3, 0.3, 1.2, 0x5a5048, { jitter: 0, rx: 0.5 });
  });
  G.rock = mk((b) => {
    b.box(0, 0, 0, 1.8, 0.9, 1.5, 0x8a8a86, { jitter: 0 });
    b.box(0.6, 0, 0.5, 1, 0.7, 1, 0x7a7a76, { jitter: 0 });
    b.box(-0.3, 0.9, -0.1, 0.9, 0.4, 0.8, 0x9a9a96, { jitter: 0 });
  });
  G.ore = mk((b) => {
    b.box(0, 0, 0, 1.8, 1.0, 1.6, 0x6e6a66, { jitter: 0 });
    b.box(-0.2, 1.0, 0.1, 1.0, 0.5, 0.9, 0x7a7672, { jitter: 0 });
    [[0.6, 0.5, 0.81], [-0.5, 0.3, 0.81], [0.91, 0.7, 0.1], [-0.91, 0.5, -0.3], [0.1, 1.3, 0.46], [0.2, 0.2, -0.81]].forEach(([x, y, z]) =>
      b.box(x, y, z, Math.abs(x) > 0.9 ? 0.06 : 0.3, 0.3, Math.abs(z) > 0.8 ? 0.06 : 0.3, 0xd08a40, { jitter: 0, ao: false }));
  });
  G.crystal = mk((b) => {
    b.box(0, 0, 0, 0.5, 2.2, 0.5, 0x60f0f0, { jitter: 0, ao: false, rz: 0.15 });
    b.box(0.5, 0, 0.2, 0.4, 1.5, 0.4, 0x50d8e8, { jitter: 0, ao: false, rz: -0.35 });
    b.box(-0.4, 0, -0.3, 0.35, 1.2, 0.35, 0xb060ff, { jitter: 0, ao: false, rx: 0.3 });
  });
  G.berry = mk((b) => {
    b.box(0, 0, 0, 1.4, 1.0, 1.4, 0x3a7a2a, { jitter: 0 });
    b.box(0.2, 0.9, -0.1, 0.9, 0.4, 0.9, 0x448a30, { jitter: 0 });
    [[0.71, 0.6, 0.3], [-0.71, 0.4, -0.2], [0.2, 0.7, 0.71], [-0.3, 0.5, -0.71], [0.4, 1.3, 0.2], [-0.4, 0.8, 0.71]].forEach(([x, y, z]) =>
      b.box(x, y, z, 0.18, 0.18, 0.18, 0xd02a3a, { jitter: 0, ao: false }));
  });
  G.mushroom = mk((b) => {
    b.box(0, 0, 0, 0.22, 0.4, 0.22, 0xe8e0d0, { jitter: 0 });
    b.box(0, 0.4, 0, 0.7, 0.22, 0.7, 0xc03a2a, { jitter: 0 });
    b.box(0.15, 0.62, 0.1, 0.12, 0.03, 0.12, 0xffffff, { jitter: 0, ao: false });
    b.box(0.45, 0, 0.35, 0.16, 0.28, 0.16, 0xe8e0d0, { jitter: 0 });
    b.box(0.45, 0.28, 0.35, 0.45, 0.16, 0.45, 0xb8342a, { jitter: 0 });
  });
  G.herb = mk((b) => {
    for (let k = 0; k < 4; k++) {
      const a = k * 1.6;
      b.box(Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2, 0.08, 0.6, 0.08, 0x3a8a4a, { jitter: 0 });
      b.box(Math.cos(a) * 0.2, 0.6, Math.sin(a) * 0.2, 0.18, 0.12, 0.18, k % 2 ? 0x90c0ff : 0xffffff, { jitter: 0, ao: false });
    }
    b.box(0, 0, 0, 0.5, 0.2, 0.5, 0x2e7040, { jitter: 0 });
  });
  G.grass = mk((b) => {
    for (let k = 0; k < 6; k++) {
      const a = k * 1.05;
      b.box(Math.cos(a) * 0.25, 0, Math.sin(a) * 0.25, 0.1, 0.9 + (k % 3) * 0.25, 0.1, k % 2 ? 0xa0a848 : 0x7a9a3a, { jitter: 0, rz: Math.cos(a) * 0.2, rx: Math.sin(a) * 0.2 });
    }
  });
  G.tuft = mk((b) => {
    b.box(0, 0, 0, 0.08, 0.45, 0.08, 0x5a9a3a, { jitter: 0, ao: false, rz: 0.2 });
    b.box(0.15, 0, 0.1, 0.08, 0.35, 0.08, 0x6aaa44, { jitter: 0, ao: false, rx: -0.2 });
    b.box(-0.1, 0, 0.15, 0.08, 0.3, 0.08, 0x4e8a34, { jitter: 0, ao: false });
  });
  G.flower = mk((b) => {
    b.box(0, 0, 0, 0.06, 0.4, 0.06, 0x4a8a3a, { jitter: 0, ao: false });
    b.box(0, 0.4, 0, 0.16, 0.12, 0.16, 0xffffff, { jitter: 0, ao: false });
  });
  return G;
}

// collider templates (local, unscaled): [minX,minY,minZ,maxX,maxY,maxZ]
const COLLIDERS = {
  oak: [[-0.5, 0, -0.5, 0.5, 4.5, 0.5], [-2.5, 4.5, -2.5, 2.5, 7.4, 2.5]],
  pine: [[-0.4, 0, -0.4, 0.4, 2.5, 0.4], [-2.2, 2.5, -2.2, 2.2, 8.5, 2.2]],
  birch: [[-0.35, 0, -0.35, 0.35, 4.5, 0.35], [-1.8, 4.5, -1.8, 1.8, 8, 1.8]],
  dead: [[-0.4, 0, -0.4, 0.4, 6, 0.4]],
  rock: [[-0.9, 0, -0.8, 0.9, 1.0, 0.8]],
  ore: [[-0.9, 0, -0.8, 0.9, 1.1, 0.8]],
};

export class Vegetation {
  constructor(game, world) {
    this.game = game;
    this.world = world;
    this.gen = world.gen;
    this.geos = buildGeometries();
    this.nodes = [];
    this.grid = new Map();
    this.chunks = new Map(); // key -> {meshes:{type:InstancedMesh}, center}
    this.material = game.materials.block;
    this.glowMat = game.materials.glow;
    this.place();
    this.buildInstances();
    this.respawnTimer = 0;
  }

  addNode(type, x, y, z, rot, scale, tint) {
    const node = { id: this.nodes.length, type, x, y, z, rot, scale, tint, hp: NODE_TYPES[type].hp, alive: true, respawnAt: 0, colliders: [] };
    this.nodes.push(node);
    const k = `${Math.floor(x / 8)},${Math.floor(z / 8)}`;
    if (!this.grid.has(k)) this.grid.set(k, []);
    this.grid.get(k).push(node);
    this.addColliders(node);
    return node;
  }
  addColliders(node) {
    const tpl = COLLIDERS[node.type];
    if (!tpl) return;
    const s = node.scale;
    for (const c of tpl) {
      node.colliders.push(this.world.collision.addBox(node.x + c[0] * s, node.y + c[1] * s, node.z + c[2] * s, node.x + c[3] * s, node.y + c[4] * s, node.z + c[5] * s, 'tree', node));
    }
  }

  place() {
    const gen = this.gen;
    const rnd = mulberry32(gen.seed + 4242);
    const col = this.world.collision;
    const avoid = [
      [HAVEN.x, HAVEN.z, HAVEN.half + 8], [LOC.outpost.x, LOC.outpost.z, 24], [LOC.millbrook.x + 10, LOC.millbrook.z + 10, 45],
      [LOC.watchtower.x, LOC.watchtower.z, 9], [LOC.wreck.x + 4, LOC.wreck.z, 24], [LOC.caverns.x, LOC.caverns.z, 12],
      [LOC.maw.x, LOC.maw.z, LOC.maw.r + 2], [LOC.shrine.x, LOC.shrine.z, 8], [LOC.grotto.x, LOC.grotto.z, 9],
      [LOC.camp_east.x, LOC.camp_east.z, 8], [LOC.camp_north.x, LOC.camp_north.z, 8], [LOC.grove.x, LOC.grove.z, 15],
    ];
    const blocked = (x, z) => {
      for (const [ax, az, r] of avoid) if ((x - ax) ** 2 + (z - az) ** 2 < r * r) return true;
      return false;
    };
    const step = 4;
    for (let z = -HALF + 6; z < HALF - 6; z += step) {
      for (let x = -HALF + 6; x < HALF - 6; x += step) {
        const px = x + rnd() * step, pz = z + rnd() * step;
        if (Math.max(Math.abs(px), Math.abs(pz)) > 284) continue;
        const h = gen.getHeight(px, pz);
        if (h < WATER_Y + 0.5) continue;
        const b = gen.getBiome(px, pz);
        if (b === BIOME.ROAD || b === BIOME.PAVE || b === BIOME.FARM || b === BIOME.BED) continue;
        if (blocked(px, pz)) continue;
        if (gen.roadDist(px, pz) < 4) continue;
        const r = rnd();
        let type = null;
        const mountain = pz < -150;
        switch (b) {
          case BIOME.FOREST:
            if (r < 0.5) { const t = rnd(); type = t < 0.45 ? 'oak' : t < 0.72 ? 'birch' : 'pine'; }
            else if (r < 0.55) type = 'berry';
            else if (r < 0.61) type = 'mushroom';
            else if (r < 0.64) type = 'herb';
            else if (r < 0.67) type = 'rock';
            else if (r < 0.7) type = 'grass';
            break;
          case BIOME.GRASS:
            if (r < (mountain ? 0.14 : 0.055)) type = mountain ? 'pine' : rnd() < 0.7 ? 'oak' : 'birch';
            else if (r < 0.085) type = 'rock';
            else if (r < 0.11) type = 'berry';
            else if (r < 0.16) type = 'grass';
            else if (r < 0.17) type = 'herb';
            break;
          case BIOME.MEADOW:
            if (r < 0.02) type = 'oak';
            else if (r < 0.1) type = 'grass';
            else if (r < 0.14) type = 'herb';
            else if (r < 0.16) type = 'berry';
            break;
          case BIOME.ROCK:
            if (r < 0.08) type = 'rock';
            else if (r < (mountain ? 0.14 : 0.1)) type = 'ore';
            else if (r < 0.18 && h < 40) type = 'pine';
            break;
          case BIOME.SNOW:
            if (r < 0.03) type = 'rock'; else if (r < 0.05) type = 'ore'; else if (r < 0.07) type = 'pine';
            break;
          case BIOME.SAND:
            if (r < 0.015) type = 'rock'; else if (r < 0.03) type = 'grass';
            break;
          case BIOME.CITY:
            if (r < 0.02) type = 'dead'; else if (r < 0.035) type = 'rock'; else if (r < 0.05) type = 'ore'; else if (r < 0.08) type = 'grass';
            break;
          default: break;
        }
        if (!type) continue;
        if (col.pointInBox(px, h + 1, pz) || col.pointInBox(px, h + 3, pz)) continue;
        const kind = NODE_TYPES[type].kind;
        const scale = kind === 'tree' ? 0.85 + rnd() * 0.55 : 0.8 + rnd() * 0.5;
        const tint = 0.85 + rnd() * 0.25;
        this.addNode(type, px, h, pz, Math.floor(rnd() * 4) * (Math.PI / 2), scale, tint);
      }
    }
    // decorative grass & flowers
    this.decor = [];
    if (this.game.settings.get('grass')) {
      for (let z = -HALF + 4; z < HALF - 4; z += 3) for (let x = -HALF + 4; x < HALF - 4; x += 3) {
        const px = x + rnd() * 3, pz = z + rnd() * 3;
        const b = gen.getBiome(px, pz);
        if (b !== BIOME.GRASS && b !== BIOME.MEADOW && b !== BIOME.FOREST) continue;
        if (rnd() > (b === BIOME.MEADOW ? 0.3 : 0.12)) continue;
        const h = gen.getHeight(px, pz);
        if (blocked(px, pz) && Math.hypot(px - HAVEN.x, pz - HAVEN.z) > 40) continue;
        if (col.pointInBox(px, h + 0.3, pz)) continue;
        const flower = b === BIOME.MEADOW && rnd() < 0.5;
        this.decor.push({ type: flower ? 'flower' : 'tuft', x: px, y: h, z: pz, rot: rnd() * 6, scale: 0.8 + rnd() * 0.6, tint: flower ? [0xffe060, 0xff7ab0, 0x9ab0ff, 0xffffff][Math.floor(rnd() * 4)] : 0.8 + rnd() * 0.4 });
      }
    }
  }

  chunkKey(x, z) { return `${Math.floor((x + HALF) / SC)},${Math.floor((z + HALF) / SC)}`; }

  buildInstances() {
    const buckets = new Map();
    const push = (key, type, item) => {
      if (!buckets.has(key)) buckets.set(key, {});
      const b = buckets.get(key);
      (b[type] ||= []).push(item);
    };
    for (const n of this.nodes) push(this.chunkKey(n.x, n.z), n.type, n);
    for (const d of this.decor) push(this.chunkKey(d.x, d.z), d.type, d);
    const shadows = this.game.settings.get('shadows') === 'high';
    const col = new THREE.Color();
    for (const [key, types] of buckets) {
      const [ci, cj] = key.split(',').map(Number);
      const chunk = { meshes: {}, center: new THREE.Vector3(-HALF + (ci + 0.5) * SC, 0, -HALF + (cj + 0.5) * SC), group: new THREE.Group() };
      for (const type in types) {
        const items = types[type];
        const mat = NODE_TYPES[type]?.glow ? this.glowMat : this.material;
        const mesh = new THREE.InstancedMesh(this.geos[type], mat, items.length);
        items.forEach((it, i) => {
          _q.setFromAxisAngle(_up, it.rot);
          _m.compose(_p.set(it.x, it.y, it.z), _q, _s.setScalar(it.scale));
          mesh.setMatrixAt(i, _m);
          if (typeof it.tint === 'number' && it.tint > 2) col.set(it.tint);
          else col.setScalar(it.tint);
          mesh.setColorAt(i, col);
          if (it.id !== undefined) { it.mesh = mesh; it.index = i; }
        });
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
        mesh.castShadow = shadows && NODE_TYPES[type]?.kind === 'tree';
        mesh.receiveShadow = true;
        chunk.meshes[type] = mesh;
        chunk.group.add(mesh);
      }
      this.game.scene.add(chunk.group);
      this.chunks.set(key, chunk);
    }
    // nodes whose state was restored as depleted are hidden in applyDepleted
  }

  /** Standalone node (e.g. inside caves), not instanced. */
  addStandalone(type, x, y, z) {
    const node = this.addNode(type, x, y, z, Math.random() * 6, 1, 1);
    const mat = NODE_TYPES[type].glow ? this.glowMat : this.material;
    const mesh = new THREE.Mesh(this.geos[type], mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = node.rot;
    this.game.scene.add(mesh);
    node.standalone = mesh;
    return node;
  }

  setNodeVisible(node, vis) {
    if (node.standalone) { node.standalone.visible = vis; return; }
    if (!node.mesh) return;
    if (vis) {
      _q.setFromAxisAngle(_up, node.rot);
      _m.compose(_p.set(node.x, node.y, node.z), _q, _s.setScalar(node.scale));
      node.mesh.setMatrixAt(node.index, _m);
    } else node.mesh.setMatrixAt(node.index, ZERO);
    node.mesh.instanceMatrix.needsUpdate = true;
  }

  findNode(pos, forward) {
    let best = null, bestScore = Infinity;
    const cx = Math.floor(pos.x / 8), cz = Math.floor(pos.z / 8);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const arr = this.grid.get(`${cx + i},${cz + j}`);
      if (!arr) continue;
      for (const n of arr) {
        if (!n.alive) continue;
        const kind = NODE_TYPES[n.type].kind;
        const reach = kind === 'tree' ? 2.4 + n.scale * 0.5 : kind === 'rock' ? 2.6 : 2.1;
        const dx = n.x - pos.x, dz = n.z - pos.z;
        const d = Math.hypot(dx, dz);
        if (d > reach || Math.abs(n.y - pos.y) > 3) continue;
        const facing = d > 0.01 ? (dx * forward.x + dz * forward.z) / d : 1;
        if (facing < 0 && d > 1.2) continue;
        const score = d - facing;
        if (score < bestScore) { bestScore = score; best = n; }
      }
    }
    return best;
  }

  harvest(node, power) {
    if (!node.alive) return null;
    const def = NODE_TYPES[node.type];
    node.hp -= power;
    if (node.hp > 0) return { done: false, def };
    this.deplete(node, def.respawn);
    return { done: true, def };
  }
  deplete(node, seconds) {
    node.alive = false;
    node.respawnAt = this.game.playTime + seconds;
    this.setNodeVisible(node, false);
    for (const c of node.colliders) c.enabled = false;
  }
  restore(node) {
    node.alive = true;
    node.hp = NODE_TYPES[node.type].hp;
    this.setNodeVisible(node, true);
    for (const c of node.colliders) c.enabled = true;
  }

  update(dt) {
    this.respawnTimer -= dt;
    if (this.respawnTimer > 0) return;
    this.respawnTimer = 5;
    const t = this.game.playTime;
    const p = this.game.player.position;
    for (const n of this.nodes) {
      if (!n.alive && t >= n.respawnAt) {
        if (Math.hypot(n.x - p.x, n.z - p.z) < 12) continue;
        this.restore(n);
      }
    }
  }

  updateVisibility(camPos, viewDist) {
    for (const c of this.chunks.values()) {
      const d = Math.hypot(c.center.x - camPos.x, c.center.z - camPos.z);
      c.group.visible = camPos.y > -50 && d < viewDist + SC * 0.7;
      if (c.group.visible && c.meshes.tuft) c.meshes.tuft.visible = d < 110;
      if (c.group.visible && c.meshes.flower) c.meshes.flower.visible = d < 110;
    }
  }

  serialize() {
    const t = this.game.playTime;
    const out = [];
    for (const n of this.nodes) if (!n.alive) out.push([n.id, Math.max(0, Math.round(n.respawnAt - t))]);
    return out;
  }
  applyDepleted(list) {
    for (const [id, remain] of list || []) {
      const n = this.nodes[id];
      if (n) this.deplete(n, remain);
    }
  }
}
