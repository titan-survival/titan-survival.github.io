import * as THREE from 'three';
import { BoxBuilder, mulberry32, hashStr } from '../core/utils.js';
import { LOC, HAVEN, ROADS, WATER_Y, UNDERGROUND } from './Locations.js';
import { createCharacter } from '../player/CharacterModel.js';

const C = {
  STONE: 0x8d8a83, STONE_D: 0x6d6a64, STONE_L: 0xa8a49a, PLANK: 0x9a7048, PLANK_D: 0x6e4c2e, TIMBER: 0x4a3220,
  ROOF_R: 0x8a3a2a, ROOF_B: 0x4a4038, ROOF_G: 0x3e5a4a, PLASTER: 0xd8ccb0, CONCRETE: 0x8e8c88, CONCRETE_D: 0x666462,
  METAL: 0x5a5e62, TEAL: 0x2a7a74, GOLD: 0xc8a040, BONE: 0xe0dccb, DARK: 0x1c1a18, LIT: 0xffc070, BASALT: 0x2e2a2a,
  CLOTH: 0x7a6a50, SAND: 0x9a8a60, LEAF: 0x3a6a2a, CRYSTAL: 0x40e0e0, PULSE: 0xb040ff, RED: 0x8a2a20,
};

export const OUTPOST_CACHES = [[-128, 208], [-152, 228], [-126, 232]];
export const SURVIVOR_SPOTS = [[160, 112], [196, 116], [168, 146]];
export const RESONANCE_SPOTS = [[-226, -52], [-204, -56], [-216, -30]];

const LOOT = {
  common: [['scrap', 1, 3, 0.6], ['cloth', 1, 2, 0.5], ['berries', 1, 3, 0.35], ['ration', 1, 1, 0.3], ['fiber', 2, 4, 0.3], ['bandage', 1, 1, 0.3], ['water_flask', 1, 1, 0.2], ['noise_flare', 1, 1, 0.15]],
  military: [['scrap', 2, 4, 0.7], ['blast_powder', 1, 3, 0.65], ['iron_ingot', 1, 2, 0.45], ['ration', 1, 2, 0.5], ['bandage', 1, 2, 0.45], ['noise_flare', 1, 2, 0.45], ['smoke_bomb', 1, 1, 0.35], ['medkit', 1, 1, 0.2]],
  city: [['scrap', 2, 5, 0.8], ['cloth', 1, 3, 0.5], ['iron_ingot', 1, 2, 0.4], ['blast_powder', 1, 2, 0.35], ['ration', 1, 1, 0.3], ['medkit', 1, 1, 0.15], ['shard', 1, 1, 0.12], ['smoke_bomb', 1, 1, 0.2]],
  rich: [['iron_ingot', 2, 4, 0.9], ['shard', 1, 2, 0.6], ['blast_powder', 2, 3, 0.6], ['medkit', 1, 1, 0.5], ['shatter_lance', 1, 1, 0.3]],
};

class LocBuilder {
  constructor(id, cx, cz, radius) {
    this.id = id; this.bb = new BoxBuilder(); this.gb = new BoxBuilder();
    this.colliders = []; this.center = new THREE.Vector3(cx, 0, cz); this.radius = radius;
  }
  solid(cx, y0, cz, w, h, d, color, opts) {
    this.bb.box(cx, y0, cz, w, h, d, color, opts);
    this.colliders.push([cx - w / 2, y0, cz - d / 2, cx + w / 2, y0 + h, cz + d / 2, opts?.type || 'static']);
  }
  deco(cx, y0, cz, w, h, d, color, opts) { this.bb.box(cx, y0, cz, w, h, d, color, opts); }
  glow(cx, y0, cz, w, h, d, color, opts = {}) { this.gb.box(cx, y0, cz, w, h, d, color, { ao: false, jitter: 0, ...opts }); }
  trigger(minX, minY, minZ, maxX, maxY, maxZ, type) { this.colliders.push([minX, minY, minZ, maxX, maxY, maxZ, type]); }
}

export class Structures {
  constructor(game, world) {
    this.game = game;
    this.world = world;
    this.gen = world.gen;
    this.groups = [];
    this.npcs = [];
    this.pendingNodes = [];
    this.crates = [];
    this.material = game.materials.block;
    this.glowMat = game.materials.glow;
    this.rng = mulberry32(world.gen.seed ^ 0x5eed);
    this.buildAll();
  }

  h(x, z) { return this.gen.getHeight(x, z); }

  finish(L, castShadow = true) {
    const group = new THREE.Group();
    if (!L.bb.empty) {
      const m = new THREE.Mesh(L.bb.toGeometry(), this.material);
      m.castShadow = castShadow; m.receiveShadow = true;
      group.add(m);
    }
    if (!L.gb.empty) group.add(new THREE.Mesh(L.gb.toGeometry(), this.glowMat));
    this.game.scene.add(group);
    for (const c of L.colliders) this.world.collision.addBox(c[0], c[1], c[2], c[3], c[4], c[5], c[6]);
    this.groups.push({ group, center: L.center, radius: L.radius });
    return group;
  }

  updateVisibility(camPos, viewDist) {
    const under = camPos.y < -50;
    for (const g of this.groups) {
      const isUnder = g.center.y < -50;
      if (isUnder !== under) { g.group.visible = false; continue; }
      const d = Math.hypot(g.center.x - camPos.x, g.center.z - camPos.z) - g.radius;
      g.group.visible = d < viewDist;
    }
  }

  // ---------- reusable pieces ----------
  house(L, x, y, z, w, d, h, o = {}) {
    const rnd = this.rng;
    const t = 0.5;
    const wallC = o.wall ?? C.PLASTER, roofC = o.roof ?? C.ROOF_R;
    L.solid(x, y - 1.2, z, w + 0.6, 1.3, d + 0.6, C.STONE_D);
    L.deco(x, y + 0.1, z, w - 0.4, 0.05, d - 0.4, C.PLANK_D);
    const door = o.door || 's';
    const walls = [
      ['n', x, z - d / 2 + t / 2, w, true], ['s', x, z + d / 2 - t / 2, w, true],
      ['w', x - w / 2 + t / 2, z, d, false], ['e', x + w / 2 - t / 2, z, d, false],
    ];
    const wy = y + 0.1;
    for (const [side, cx, cz, len, horiz] of walls) {
      const hh = o.ruined && rnd() < 0.5 ? h * (0.35 + rnd() * 0.5) : h;
      const W = (l) => (horiz ? [l, t] : [t, l]);
      if (side === door) {
        const seg = (len - 2) / 2;
        const off = 1 + seg / 2;
        const [aw, ad] = W(seg);
        L.solid(horiz ? cx - off : cx, wy, horiz ? cz : cz - off, aw, hh, ad, wallC);
        L.solid(horiz ? cx + off : cx, wy, horiz ? cz : cz + off, aw, hh, ad, wallC);
        if (hh > 2.7) { const [lw, ld] = W(2); L.solid(cx, wy + 2.6, cz, lw, hh - 2.6, ld, wallC); }
        const [fw, fd] = W(2.4);
        L.deco(cx, wy + 2.5, cz, fw, 0.2, fd + 0.1, C.TIMBER);
      } else {
        const [aw, ad] = W(len);
        L.solid(cx, wy, cz, aw, hh, ad, wallC);
        if (hh > 2.2) {
          const nWin = Math.max(1, Math.floor(len / 3.5));
          for (let k = 0; k < nWin; k++) {
            const p = -len / 2 + (k + 0.5) * (len / nWin);
            const nx = side === 'e' ? 1 : side === 'w' ? -1 : 0, nz = side === 's' ? 1 : side === 'n' ? -1 : 0;
            const wx = horiz ? cx + p : cx + nx * 0.27, wz = horiz ? cz + nz * 0.27 : cz + p;
            if (o.lit && rnd() < 0.7) L.glow(wx, wy + 1.3, wz, horiz ? 0.9 : 0.06, 0.9, horiz ? 0.06 : 0.9, C.LIT);
            else L.deco(wx, wy + 1.3, wz, horiz ? 0.9 : 0.06, 0.9, horiz ? 0.06 : 0.9, C.DARK, { ao: false });
          }
        }
      }
      // beam along top
      if (!o.ruined) { const [bw, bd] = W(len + 0.1); L.deco(cx, wy + hh - 0.3, cz, bw + (horiz ? 0 : 0.08), 0.3, bd + (horiz ? 0.08 : 0), C.TIMBER); }
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) L.solid(x + sx * (w / 2 - 0.1), wy, z + sz * (d / 2 - 0.1), 0.6, o.ruined ? h * 0.7 : h, 0.6, C.TIMBER);
    if (!o.ruined || rnd() < 0.3) {
      const layers = o.ruined ? 1 : 4;
      const ridgeX = w < d;
      for (let k = 0; k < layers; k++) {
        const f = 1 - k / 4.2;
        const rw = ridgeX ? (w + 1.2) * f : w + 1.2, rd = ridgeX ? d + 1.2 : (d + 1.2) * f;
        L.solid(x, wy + h + k * 0.7, z, rw, 0.7, rd, roofC);
      }
      if (o.chimney) L.solid(x + w / 4, wy + h, z + d / 4, 0.9, 3.4, 0.9, C.STONE_D);
    }
    if (o.ruined) {
      for (let k = 0; k < 4; k++) {
        const rx = x + (rnd() - 0.5) * (w + 4), rz = z + (rnd() - 0.5) * (d + 4);
        L.deco(rx, this.h(rx, rz), rz, 0.6 + rnd(), 0.4 + rnd() * 0.6, 0.6 + rnd(), rnd() < 0.5 ? wallC : C.TIMBER, { ry: rnd() * 3 });
      }
    }
  }

  ladder(L, x, y0, z, h, axis = 'z', dir = 1) {
    // axis: ladder rails offset along axis the ladder faces
    for (const s of [-0.4, 0.4]) L.deco(axis === 'z' ? x + s : x, y0, axis === 'z' ? z : z + s, 0.1, h, 0.1, C.PLANK_D);
    for (let k = 0.4; k < h; k += 0.5) L.deco(x, y0 + k, z, axis === 'z' ? 0.8 : 0.08, 0.08, axis === 'z' ? 0.08 : 0.8, C.PLANK);
    const pad = 0.55;
    if (axis === 'z') L.trigger(x - 0.6, y0, z - pad, x + 0.6, y0 + h + 0.6, z + pad, 'ladder');
    else L.trigger(x - pad, y0, z - 0.6, x + pad, y0 + h + 0.6, z + 0.6, 'ladder');
  }

  crate(L, x, y, z, table = 'common', id) {
    L.solid(x, y, z, 0.9, 0.8, 0.9, table === 'military' ? 0x4a5a3a : table === 'rich' ? 0x5a4a7a : C.PLANK, { jitter: 0.02 });
    L.deco(x, y + 0.35, z, 0.95, 0.1, 0.95, C.TIMBER);
    const cid = id || `${L.id}_crate_${this.crates.length}`;
    const it = this.game.interactions.add({
      x, y: y + 0.6, z, r: 2.4, label: 'Search crate', tag: 'crate', id: cid,
      onInteract: (g) => this.openCrate(it, table),
    });
    this.crates.push(it);
    return it;
  }
  openCrate(it, table) {
    const g = this.game;
    if (g.world.looted.has(it.id)) { g.ui.toast('This crate is empty.', 'info'); return; }
    g.world.looted.add(it.id);
    it.label = 'Empty crate';
    const rnd = Math.random;
    const got = [];
    for (const [id, a, b, p] of LOOT[table]) {
      if (rnd() < p) { const q = a + Math.floor(rnd() * (b - a + 1)); g.inventory.add(id, q); got.push([id, q]); }
    }
    if (!got.length) { g.inventory.add('scrap', 1); got.push(['scrap', 1]); }
    g.audio.play('loot');
    g.ui.lootToast(got);
    g.progression.addXP(8, 'Looting');
    g.events.emit('crate:looted', { id: it.id });
  }
  note(L, x, y, z, noteId) {
    L.deco(x, y, z, 0.7, 0.9, 0.5, C.PLANK_D);
    L.glow(x, y + 0.9, z, 0.5, 0.04, 0.35, 0xf0e6c8);
    return this.game.interactions.add({
      x, y: y + 0.9, z, r: 2.4, label: 'Read note', tag: 'note', noteId,
      onInteract: (g) => g.progression.readNote(noteId),
    });
  }
  npc(x, z, name, colors, lines, opts = {}) {
    const p = createCharacter({ ...colors, gear: opts.gear, cape: opts.cape, straps: opts.gear });
    const y = this.world.collision.surfaceAt(x, z, 60);
    p.root.position.set(x, y, z);
    p.root.rotation.y = opts.rot ?? 0;
    this.game.scene.add(p.root);
    const npc = { parts: p, name, baseRot: p.root.rotation.y, t: Math.random() * 10, x, z };
    this.npcs.push(npc);
    npc.interact = this.game.interactions.add({
      x, y: y + 1.2, z, r: 2.8, label: `Talk to ${name}`, tag: opts.tag || 'npc', npc,
      onInteract: (g) => (opts.onTalk ? opts.onTalk(g, npc) : g.ui.showDialogue(name, [lines[Math.floor(Math.random() * lines.length)]])),
    });
    return npc;
  }
  removeNpc(npc) {
    this.game.scene.remove(npc.parts.root);
    this.game.interactions.remove(npc.interact);
    this.npcs.splice(this.npcs.indexOf(npc), 1);
  }
  updateNpcs(dt, playerPos) {
    for (const n of this.npcs) {
      n.t += dt;
      const p = n.parts;
      p.body.position.y = Math.sin(n.t * 1.6) * 0.015;
      p.armL.rotation.x = Math.sin(n.t * 1.1) * 0.05;
      p.armR.rotation.x = -Math.sin(n.t * 1.1) * 0.05;
      const dx = playerPos.x - p.root.position.x, dz = playerPos.z - p.root.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 7) {
        const target = Math.atan2(dx, dz);
        let diff = target - p.root.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2;
        p.root.rotation.y += diff * Math.min(1, dt * 3);
      }
    }
  }

  // ---------- locations ----------
  buildAll() {
    this.buildHaven();
    this.buildOutpost();
    this.buildWatchtower();
    this.buildWreck();
    this.buildGrove();
    this.buildMillbrook();
    this.buildCalder();
    this.buildCamp(LOC.camp_east, 'ranger_letter');
    this.buildCamp(LOC.camp_north, 'camp_ledger');
    this.buildCavernEntrance();
    this.buildCaverns();
    this.buildMaw();
    this.buildShrine();
    this.buildGrotto();
    this.buildBridges();
    this.buildRoadside();
  }

  buildHaven() {
    const L = new LocBuilder('haven', HAVEN.x, HAVEN.z, 70);
    const y = HAVEN.ground, H = HAVEN.wallH, T = 4;
    const x0 = HAVEN.x - HAVEN.half, x1 = HAVEN.x + HAVEN.half, z0 = HAVEN.z - HAVEN.half, z1 = HAVEN.z + HAVEN.half;
    const GH = 8, gate = 4;
    const wallX = (xa, xb, za, zb) => L.solid((xa + xb) / 2, y - 2, (za + zb) / 2, xb - xa, H + 2, zb - za, C.STONE);
    const wallZ = wallX;
    // north (gate at x=0)
    wallX(x0, -gate, z0, z0 + T); wallX(gate, x1, z0, z0 + T);
    L.solid(0, y + GH, z0 + T / 2, gate * 2, H - GH, T, C.STONE);
    // south
    wallX(x0, x1, z1 - T, z1);
    // east (gate at z=170)
    wallZ(x1 - T, x1, z0, HAVEN.z - gate); wallZ(x1 - T, x1, HAVEN.z + gate, z1);
    L.solid(x1 - T / 2, y + GH, HAVEN.z, T, H - GH, gate * 2, C.STONE);
    // west
    wallZ(x0, x0 + T, z0, HAVEN.z - gate); wallZ(x0, x0 + T, HAVEN.z + gate, z1);
    L.solid(x0 + T / 2, y + GH, HAVEN.z, T, H - GH, gate * 2, C.STONE);
    // gate trims and portcullis
    const trim = (cx, cz, horiz) => {
      L.deco(cx, y + GH - 0.6, cz, horiz ? gate * 2 + 1 : T + 0.6, 0.8, horiz ? T + 0.6 : gate * 2 + 1, C.TIMBER);
      L.deco(cx, y + GH, cz, horiz ? gate * 2 : 0.3, 0.6, horiz ? 0.3 : gate * 2, C.METAL);
      for (let k = -3; k <= 3; k += 2) L.deco(horiz ? cx + k : cx, y + GH - 1.6, horiz ? cz : cz + k, 0.15, 1.2, 0.15, C.METAL);
    };
    trim(0, z0 + T / 2, true); trim(x1 - T / 2, HAVEN.z, false); trim(x0 + T / 2, HAVEN.z, false);
    // stone bands
    for (const [cx, cz, w, d] of [[0, z0 + T / 2, 110, T + 0.3], [0, z1 - T / 2, 110, T + 0.3], [x1 - T / 2, HAVEN.z, T + 0.3, 110], [x0 + T / 2, HAVEN.z, T + 0.3, 110]]) {
      L.deco(cx, y + H * 0.33, cz, w, 0.6, d, C.STONE_D);
      L.deco(cx, y + H * 0.7, cz, w, 0.6, d, C.STONE_D);
    }
    // merlons on outer edge
    for (let p = -54; p <= 54; p += 3) {
      L.solid(p, y + H, z0 + 0.5, 1.6, 1.6, 1, C.STONE_L);
      L.solid(p, y + H, z1 - 0.5, 1.6, 1.6, 1, C.STONE_L);
      L.solid(x1 - 0.5, y + H, HAVEN.z + p, 1, 1.6, 1.6, C.STONE_L);
      L.solid(x0 + 0.5, y + H, HAVEN.z + p, 1, 1.6, 1.6, C.STONE_L);
    }
    // buttresses
    for (let p = -48; p <= 48; p += 12) {
      if (Math.abs(p) < 8) continue;
      L.solid(p, y - 2, z0 - 1, 2.4, H * 0.8, 2, C.STONE_D);
      L.solid(p, y - 2, z1 + 1, 2.4, H * 0.8, 2, C.STONE_D);
      L.solid(x1 + 1, y - 2, HAVEN.z + p, 2, H * 0.8, 2.4, C.STONE_D);
      L.solid(x0 - 1, y - 2, HAVEN.z + p, 2, H * 0.8, 2.4, C.STONE_D);
    }
    // corner towers
    for (const cx of [x0, x1]) for (const cz of [z0, z1]) {
      L.solid(cx, y - 2, cz, 12, H + 10, 12, C.STONE_D);
      for (let k = -5; k <= 5; k += 2.5) {
        L.solid(cx + k, y + H + 8, cz - 5.5, 1.4, 1.6, 1, C.STONE_L);
        L.solid(cx + k, y + H + 8, cz + 5.5, 1.4, 1.6, 1, C.STONE_L);
        L.solid(cx - 5.5, y + H + 8, cz + k, 1, 1.6, 1.4, C.STONE_L);
        L.solid(cx + 5.5, y + H + 8, cz + k, 1, 1.6, 1.4, C.STONE_L);
      }
      L.glow(cx, y + H + 9.7, cz, 1, 1, 1, 0xffb050);
    }
    // banners on inner walls
    for (const [bx, bz, horiz] of [[-12, z0 + T + 0.1, true], [12, z0 + T + 0.1, true], [x1 - T - 0.1, HAVEN.z - 12, false], [x1 - T - 0.1, HAVEN.z + 12, false], [-20, z1 - T - 0.1, true], [20, z1 - T - 0.1, true]]) {
      L.deco(bx, y + 10, bz, horiz ? 3 : 0.1, 8, horiz ? 0.1 : 3, C.TEAL, { ao: false });
      L.deco(bx, y + 14, bz, horiz ? 1.4 : 0.12, 1.4, horiz ? 0.12 : 1.4, C.GOLD, { ao: false });
    }
    // stairs to the north wall top (inside, west of gate)
    for (let k = 0; k < H; k++) L.solid(-8 - k * 1.2, y, z0 + T + 1.5, 1.2, k + 1, 3, C.STONE_D);
    // stairs to east wall top (inside, south of gate)
    for (let k = 0; k < H; k++) L.solid(x1 - T - 1.5, y, HAVEN.z + 10 + k * 1.2, 3, k + 1, 1.2, C.STONE_D);

    // plaza: well
    L.solid(0, y, HAVEN.z, 3, 1, 3, C.STONE);
    L.deco(0, y + 0.95, HAVEN.z, 2.2, 0.1, 2.2, 0x2a5a7a);
    for (const s of [-1.2, 1.2]) L.solid(s, y + 1, HAVEN.z, 0.3, 2.2, 0.3, C.TIMBER);
    L.deco(0, y + 3.2, HAVEN.z, 3.2, 0.5, 2, C.ROOF_R);
    this.game.interactions.add({ x: 0, y: y + 1, z: HAVEN.z, r: 3, label: 'Drink from the well', tag: 'water', onInteract: (g) => g.survival.drinkWater() });

    // houses
    const houses = [
      [-42, 131, 's'], [-28, 131, 's'], [28, 131, 's'], [42, 131, 's'],
      [-42, 210, 'n'], [-28, 210, 'n'], [28, 210, 'n'], [42, 210, 'n'],
      [40, 152, 'w'], [-42, 190, 'e'], [22, 196, 'n'], [-20, 196, 'n'],
    ];
    houses.forEach(([hx, hz, door], i) => {
      const w = 8 + (i % 3), d = 7 + (i % 2);
      this.house(L, hx, y, hz, w, d, 4 + (i % 2), { door, lit: true, roof: [C.ROOF_R, C.ROOF_B, C.ROOF_G][i % 3], chimney: i % 2 === 0, wall: i % 4 === 0 ? 0xc8b898 : C.PLASTER });
    });
    // Command hall
    this.house(L, -34, y, 152, 14, 10, 6, { door: 'e', lit: true, wall: C.STONE_L, roof: C.ROOF_B });
    L.deco(-26.4, y, 146, 0.3, 9, 0.3, C.TIMBER);
    L.deco(-26.4, y + 6.5, 147.3, 0.1, 2.4, 2.4, C.TEAL, { ao: false });
    L.deco(-26.3, y + 7.3, 147.3, 0.1, 0.8, 0.8, C.GOLD, { ao: false });
    // market stalls
    const awn = [0xb04a3a, 0x3a6ab0, 0xc8a040, 0x4a8a4a];
    [[-11, 159], [11, 159], [-11, 181], [11, 181]].forEach(([sx, sz], i) => {
      L.solid(sx, y, sz, 3.2, 1, 1.6, C.PLANK);
      for (const a of [-1.5, 1.5]) for (const b of [-0.7, 0.7]) L.deco(sx + a, y, sz + b, 0.2, 2.6, 0.2, C.TIMBER);
      L.deco(sx, y + 2.6, sz, 3.6, 0.25, 2.2, awn[i], { ao: false });
      L.deco(sx - 0.6, y + 1, sz, 0.5, 0.4, 0.5, [0xc84a3a, 0xe0b040, 0x6aa04a, 0x8a5a3a][i]);
    });
    // lamp posts
    for (const [lx, lz] of [[-4, 140], [4, 140], [-4, 200], [4, 200], [-30, 166], [30, 166], [-30, 174], [30, 174], [-14, 170], [14, 170]]) {
      L.solid(lx, y, lz, 0.3, 3.5, 0.3, C.TIMBER);
      L.glow(lx, y + 3.5, lz, 0.55, 0.55, 0.55, 0xffc060);
    }
    // public workbench and forge
    L.solid(8, y, 176, 2.4, 1, 1.2, C.PLANK);
    L.deco(8.6, y + 1, 176, 0.6, 0.3, 0.4, C.METAL);
    L.solid(-8, y, 176, 1.8, 0.5, 1.8, C.STONE_D);
    L.glow(-8, y + 0.5, 176, 1, 0.35, 1, 0xff7a20);
    this.world.publicStations = [{ type: 'workbench', x: 8, z: 176 }, { type: 'campfire', x: -8, z: 176 }];
    this.game.interactions.add({ x: 8, y: y + 1, z: 176, r: 2.6, label: 'Use workbench', tag: 'station', onInteract: (g) => g.ui.openPanel('crafting') });
    this.game.interactions.add({ x: -8, y: y + 0.6, z: 176, r: 2.6, label: 'Use forge (cooking & smelting)', tag: 'station', onInteract: (g) => g.ui.openPanel('crafting', 'Survival') });
    // training dummies
    for (let k = 0; k < 3; k++) {
      L.solid(-40 + k * 4, y, 172, 0.3, 1.6, 0.3, C.TIMBER);
      L.deco(-40 + k * 4, y + 1.2, 172, 0.8, 0.9, 0.5, 0xc8b070);
      L.deco(-40 + k * 4, y + 2.1, 172, 0.5, 0.5, 0.5, 0xc8b070);
    }
    // crates & barrels
    for (const [cx, cz] of [[-5, 125], [5, 125], [47, 165], [47, 176], [-47, 160]]) L.solid(cx, y, cz, 1, 1, 1, C.PLANK);
    this.note(L, 6, y, 162, 'haven_board');
    this.finish(L);

    // NPCs
    const voss = this.npc(-25.5, 150, 'Commander Voss', { shirt: 0x2a4a48, jacket: 0x2a4a48, pants: 0x2a2a2a, hair: 0x1a1a1a, skin: 0xc89a78 }, [], {
      gear: true, cape: C.TEAL, rot: Math.PI / 2, tag: 'commander', onTalk: (g) => g.missions.talkToCommander(),
    });
    this.commander = voss;
    const lines = [
      'Keep your blades sharp and your stamina high. The rig eats both.',
      'They say the giants freeze for a heartbeat before they strike. Watch for it.',
      'The well water is clean. Fill your flask before you head out.',
      'My brother went out past the lake last spring. Never came back.',
      'Build a shelter out there if you can. Sleeping in the open is how people vanish.',
      'Hit them behind the neck. Anywhere else just makes them angry.',
      'The east gate is the weakest. Pray nothing big ever finds it.',
      'Forge is hot if you need to cook or smelt ore.',
    ];
    const folk = [
      [-6, 166, 0x8a4a3a], [7, 186, 0x4a6a8a], [-18, 140, 0x6a7a3a], [20, 140, 0x7a5a8a],
      [30, 180, 0x8a7a4a], [-30, 200, 0x5a5a6a], [12, 157, 0x9a5a3a],
    ];
    const names = ['Old Bren', 'Mara', 'Tobin', 'Quartermaster Isa', 'Hollis', 'Wren', 'Merchant Dace'];
    folk.forEach(([fx, fz, col], i) => this.npc(fx, fz, names[i], { shirt: col, jacket: col, hair: [0x3a2416, 0x8a6a3a, 0x1a1a1a, 0xa0a0a0][i % 4] }, lines, { rot: Math.random() * 6 }));
  }

  buildOutpost() {
    const loc = LOC.outpost;
    const L = new LocBuilder('outpost', loc.x, loc.z, 34);
    const y = loc.flat;
    const S = 18;
    for (let p = -S; p <= S; p += 1.2) {
      const post = (px, pz) => L.solid(px, y - 0.5, pz, 0.9, 4 + (Math.abs(p * 7) % 1.2), 0.9, C.TIMBER, { jitter: 0.1 });
      post(loc.x + p, loc.z - S); post(loc.x + p, loc.z + S); post(loc.x - S, loc.z + p);
      if (Math.abs(p) > 4) post(loc.x + S, loc.z + p);
    }
    // watchtower
    const tx = loc.x - 11, tz = loc.z - 11;
    for (const sx of [-2, 2]) for (const sz of [-2, 2]) L.solid(tx + sx, y, tz + sz, 0.6, 9, 0.6, C.TIMBER);
    L.solid(tx, y + 9, tz, 5.4, 0.4, 5.4, C.PLANK);
    for (const s of [-2.5, 2.5]) { L.solid(tx + s, y + 9.4, tz, 0.3, 1, 5.4, C.PLANK_D); L.solid(tx, y + 9.4, tz + s, 5.4, 1, 0.3, C.PLANK_D); }
    L.deco(tx, y + 12, tz, 6, 0.4, 6, C.ROOF_B);
    for (const sx of [-2.5, 2.5]) for (const sz of [-2.5, 2.5]) L.deco(tx + sx, y + 9.4, tz + sz, 0.25, 2.6, 0.25, C.TIMBER);
    this.ladder(L, tx + 3.1, y, tz, 9.4, 'x');
    this.crate(L, tx, y + 9.4, tz, 'military');
    // barracks (ruined)
    this.house(L, loc.x + 9, y, loc.z + 11, 14, 7, 4, { door: 'n', ruined: true, wall: 0x7a7a6a, roof: C.ROOF_G });
    // command tent
    const cx = loc.x - 9, cz = loc.z + 11;
    for (let k = 0; k < 4; k++) L.solid(cx, y + k * 0.8, cz, 6 - k * 1.5, 0.8, 7, 0x5a6a4a);
    L.deco(cx, y, cz + 3.6, 1.8, 2, 0.1, C.DARK);
    this.note(L, cx + 2, y, cz - 4.2, 'outpost_log');
    // sandbags
    for (let k = -3; k <= 3; k++) L.solid(loc.x + 6 + k * 1.1, y, loc.z - 6, 1, 1, 1.2, C.SAND);
    for (let k = -2; k <= 2; k++) L.solid(loc.x - 3, y, loc.z + k * 1.1, 1.2, 1, 1, C.SAND);
    // harpoon launcher
    L.solid(loc.x + 8, y, loc.z - 9, 2, 1.2, 2, C.METAL);
    L.deco(loc.x + 8, y + 1.4, loc.z - 11, 0.4, 0.4, 5, C.METAL, { rx: -0.3 });
    // crate stacks
    for (const [ax, az] of [[3, 12], [4, 13], [3, 13]]) L.solid(loc.x + ax, y, loc.z + az, 1, 1, 1, 0x4a5a3a);
    this.crate(L, loc.x - 15, y, loc.z + 15, 'military');
    this.crate(L, loc.x + 14, y, loc.z - 14, 'common');
    this.finish(L);
  }

  buildWatchtower() {
    const loc = LOC.watchtower;
    const L = new LocBuilder('watchtower', loc.x, loc.z, 14);
    const y = loc.flat;
    L.solid(loc.x, y - 1, loc.z, 6, 21, 6, C.STONE);
    L.deco(loc.x, y + 6, loc.z, 6.3, 0.5, 6.3, C.STONE_D);
    L.deco(loc.x, y + 13, loc.z, 6.3, 0.5, 6.3, C.STONE_D);
    for (let k = -2.5; k <= 2.5; k += 1.66) {
      L.solid(loc.x + k, y + 20, loc.z - 2.7, 0.8, 1.2, 0.6, C.STONE_L);
      L.solid(loc.x + k, y + 20, loc.z + 2.7, 0.8, 1.2, 0.6, C.STONE_L);
      L.solid(loc.x - 2.7, y + 20, loc.z + k, 0.6, 1.2, 0.8, C.STONE_L);
      L.solid(loc.x + 2.7, y + 20, loc.z + k, 0.6, 1.2, 0.8, C.STONE_L);
    }
    L.deco(loc.x, y + 20, loc.z, 1, 1, 1, 0x3a3a3a);
    L.glow(loc.x, y + 21, loc.z, 0.6, 0.6, 0.6, 0xff8040);
    this.ladder(L, loc.x, y, loc.z + 3.15, 20.2, 'z');
    this.note(L, loc.x + 1.5, y + 20, loc.z - 1.2, 'watchtower_journal');
    this.crate(L, loc.x - 1.4, y + 20, loc.z - 1.2, 'common');
    for (let k = 0; k < 6; k++) {
      const a = k * 1.1, r = 6 + k;
      const rx = loc.x + Math.cos(a) * r, rz = loc.z + Math.sin(a) * r;
      L.deco(rx, this.h(rx, rz), rz, 1.2, 0.8, 1, C.STONE, { ry: a });
    }
    this.finish(L);
  }

  buildWreck() {
    const loc = LOC.wreck;
    const L = new LocBuilder('wreck', loc.x, loc.z, 26);
    const y = loc.flat;
    for (let k = 0; k < 14; k++) L.solid(loc.x - 14 + k * 2, y, loc.z, 1.8, 1.6, 1.6, C.BONE);
    for (let r = 0; r < 8; r++) {
      const rx = loc.x - 10 + r * 2.4;
      for (const s of [-1, 1]) {
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 0.85;
          const px = rx, pz = loc.z + s * (1 + Math.sin(a) * 5), py = y + 1 + (1 - Math.cos(a)) * 0.5 + Math.sin(a) * 4.5 * (1 - k / 12);
          L.deco(px, py, pz, 0.7, 1.4, 0.7, C.BONE, { rx: s * (a - 0.3) });
        }
      }
    }
    // skull
    const sx = loc.x + 18, sz = loc.z;
    L.solid(sx, y, sz, 6, 5, 6, C.BONE);
    L.deco(sx + 3.01, y + 2.6, sz - 1.4, 0.05, 1.2, 1.2, C.DARK);
    L.deco(sx + 3.01, y + 2.6, sz + 1.4, 0.05, 1.2, 1.2, C.DARK);
    L.solid(sx + 3.5, y, sz, 1.5, 1.4, 5, C.BONE);
    // arm bone
    L.solid(loc.x - 2, y, loc.z + 9, 12, 1.2, 1.2, C.BONE);
    this.note(L, sx - 4, y, sz + 4.5, 'wreck_surgeon');
    this.finish(L);
  }

  buildGrove() {
    const loc = LOC.grove;
    const L = new LocBuilder('grove', loc.x, loc.z, 22);
    const y = loc.flat;
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2, r = 14;
      const tx = loc.x + Math.cos(a) * r, tz = loc.z + Math.sin(a) * r;
      const th = this.h(tx, tz);
      L.solid(tx, th, tz, 0.9, 6 + (k % 3) * 2, 0.9, 0x4a4440);
      L.deco(tx + 0.8, th + 4, tz, 1.6, 0.3, 0.3, 0x4a4440);
      L.deco(tx, th + 5.5, tz - 0.7, 0.3, 0.3, 1.4, 0x4a4440);
    }
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, r = 7;
      L.solid(loc.x + Math.cos(a) * r, y, loc.z + Math.sin(a) * r, 1.2, 1.4 + (k % 2), 1.2, C.STONE_D);
    }
    L.solid(loc.x, y, loc.z, 1.6, 0.8, 1.6, 0x5a4a3a);
    this.note(L, loc.x + 1.8, y, loc.z + 1, 'grove_page');
    this.finish(L, false);
  }

  buildMillbrook() {
    const loc = LOC.millbrook;
    const L = new LocBuilder('millbrook', loc.x, loc.z, 52);
    const y = loc.flat;
    const houses = [
      [160, 112, 's', 9, 7], [178, 108, 's', 8, 7], [196, 116, 'w', 8, 8], [150, 130, 'e', 8, 7],
      [168, 146, 'n', 9, 7], [186, 140, 'n', 7, 7], [204, 132, 'w', 8, 7], [160, 162, 'n', 8, 7],
    ];
    houses.forEach(([hx, hz, door, w, d], i) => {
      this.house(L, hx, y, hz, w, d, 4, { door, ruined: i % 3 === 1, roof: i % 2 ? C.ROOF_B : C.ROOF_R, wall: i % 2 ? 0xbcae90 : C.PLASTER, chimney: i % 2 === 0 });
      if (i % 2 === 0) this.crate(L, hx + w / 2 - 1.3, y + 0.1, hz - d / 2 + 1.3, 'common');
    });
    // chapel with bell tower
    const cx = 182, cz = 124;
    this.house(L, cx, y, cz, 8, 12, 6, { door: 's', wall: C.STONE_L, roof: C.ROOF_B });
    L.solid(cx, y, cz - 7.5, 4, 14, 4, C.STONE_L);
    L.deco(cx, y + 14, cz - 7.5, 4.6, 1, 4.6, C.ROOF_B);
    L.deco(cx, y + 15, cz - 7.5, 2.6, 2, 2.6, C.ROOF_B);
    L.deco(cx, y + 11, cz - 5.45, 1.4, 1.6, 0.1, C.DARK);
    L.deco(cx, y + 11.2, cz - 5.3, 0.8, 0.9, 0.3, C.GOLD);
    this.note(L, 166, y + 0.1, 148.5, 'millbrook_diary');
    // fences around field
    for (let fx = 188; fx <= 227; fx += 2) { L.solid(fx, y, 138, 0.25, 1.2, 0.25, C.TIMBER); L.solid(fx, y, 170, 0.25, 1.2, 0.25, C.TIMBER); }
    L.deco(207.5, y + 0.8, 138, 39, 0.15, 0.12, C.PLANK); L.deco(207.5, y + 0.8, 170, 39, 0.15, 0.12, C.PLANK);
    for (let fz = 141; fz <= 167; fz += 2) L.deco(207, y, fz, 34, 0.6 + (fz % 4) * 0.1, 0.5, 0xc0a050, { jitter: 0.12 });
    // well
    L.solid(172, y, 128, 2.5, 1, 2.5, C.STONE);
    L.deco(172, y + 0.95, 128, 1.8, 0.1, 1.8, 0x2a5a7a);
    this.game.interactions.add({ x: 172, y: y + 1, z: 128, r: 2.8, label: 'Drink from the well', tag: 'water', onInteract: (g) => g.survival.drinkWater() });
    // carts & haystacks
    L.solid(190, y, 128, 3, 1, 1.6, C.PLANK_D);
    for (const s of [-1, 1]) L.deco(190, y, 128 + s * 0.9, 1.2, 1.2, 0.2, C.TIMBER);
    L.solid(214, y, 128, 2.5, 2, 2.5, 0xc8a850);
    L.solid(217, y, 126, 2, 1.6, 2, 0xc0a048);
    this.finish(L);
  }

  buildCalder() {
    const loc = LOC.calder;
    const L = new LocBuilder('calder', loc.x, loc.z, 75);
    const rnd = mulberry32(this.gen.seed + 77);
    const y = loc.flat;
    const sp = 17;
    for (let gx = -3; gx <= 3; gx++) for (let gz = -3; gz <= 3; gz++) {
      const bx = loc.x + gx * sp, bz = loc.z + gz * sp;
      if (gx === 0 && gz === 0) continue;
      if (Math.hypot(gx, gz) > 3.4) continue;
      const by = this.h(bx, bz);
      if (by < WATER_Y + 1 || Math.abs(by - y) > 3) continue;
      if (rnd() < 0.2) {
        for (let k = 0; k < 7; k++) L.solid(bx + (rnd() - 0.5) * 8, by, bz + (rnd() - 0.5) * 8, 1 + rnd() * 2.5, 0.6 + rnd() * 1.6, 1 + rnd() * 2.5, rnd() < 0.5 ? C.CONCRETE : C.CONCRETE_D);
        continue;
      }
      const w = 8 + Math.floor(rnd() * 4), d = 8 + Math.floor(rnd() * 4);
      const floors = 3 + Math.floor(rnd() * 9);
      const H = floors * 3;
      const col = [C.CONCRETE, 0x9a9488, 0x8a7e72, 0x7e848a][Math.floor(rnd() * 4)];
      L.solid(bx, by - 1, bz, w, H + 1, d, col);
      for (let f = 0; f < floors; f++) {
        const fy = by + f * 3 + 1;
        L.deco(bx, fy + 1.7, bz, w + 0.15, 0.25, d + 0.15, C.CONCRETE_D);
        const nw = Math.floor(w / 2.5), nd = Math.floor(d / 2.5);
        for (let k = 0; k < nw; k++) {
          const px = bx - w / 2 + (k + 0.5) * (w / nw);
          L.deco(px, fy, bz + d / 2 + 0.03, 1.1, 1.4, 0.06, C.DARK, { ao: false, jitter: 0 });
          L.deco(px, fy, bz - d / 2 - 0.03, 1.1, 1.4, 0.06, C.DARK, { ao: false, jitter: 0 });
        }
        for (let k = 0; k < nd; k++) {
          const pz = bz - d / 2 + (k + 0.5) * (d / nd);
          L.deco(bx + w / 2 + 0.03, fy, pz, 0.06, 1.4, 1.1, C.DARK, { ao: false, jitter: 0 });
          L.deco(bx - w / 2 - 0.03, fy, pz, 0.06, 1.4, 1.1, C.DARK, { ao: false, jitter: 0 });
        }
      }
      // broken crown
      const top = by + H;
      for (let k = 0; k < 5; k++) {
        const pw = 1.5 + rnd() * (w / 2), pd = 1.5 + rnd() * (d / 2);
        L.solid(bx + (rnd() - 0.5) * (w - pw), top, bz + (rnd() - 0.5) * (d - pd), pw, 0.8 + rnd() * 3, pd, col);
      }
      for (let k = 0; k < 2; k++) L.deco(bx + (rnd() - 0.5) * w, top, bz + (rnd() - 0.5) * d, 0.25, 2 + rnd() * 3, 0.25, 0x5a3a2a, { rz: (rnd() - 0.5) * 0.8 });
      if (H > 15 && rnd() < 0.55) this.crate(L, bx, top, bz, rnd() < 0.3 ? 'rich' : 'city');
      // rubble at base
      for (let k = 0; k < 4; k++) {
        const ang = rnd() * Math.PI * 2, r = Math.max(w, d) / 2 + 1 + rnd() * 2;
        const rx = bx + Math.cos(ang) * r, rz = bz + Math.sin(ang) * r;
        L.deco(rx, this.h(rx, rz), rz, 0.8 + rnd() * 1.5, 0.5 + rnd(), 0.8 + rnd() * 1.5, C.CONCRETE_D, { ry: rnd() * 3 });
      }
      if (rnd() < 0.3) {
        const fx = bx + w / 2 + 3, fz = bz;
        L.deco(fx, this.h(fx, fz), fz, 1.2, 9, 3, col, { rz: 1.1, rx: 0.15 });
      }
      if (rnd() < 0.3) this.crate(L, bx + w / 2 + 1.2, by, bz + d / 2 + 1.2, 'city');
    }
    // Meridian Spire
    const sx = loc.x, sz = loc.z;
    L.solid(sx, y - 1, sz, 13, 30, 13, 0x7a7e86);
    L.solid(sx, y + 29, sz, 10, 18, 10, 0x7a7e86);
    L.solid(sx - 2, y + 47, sz + 1, 6, 9, 5, 0x7a7e86);
    for (let f = 0; f < 15; f++) {
      const fy = y + 1 + f * 3.1;
      const w = f < 9 ? 13 : 10;
      L.deco(sx, fy, sz, w + 0.1, 1.2, w + 0.1, 0x2a3440, { jitter: 0 });
    }
    for (let k = 0; k < 6; k++) L.deco(sx - 3 + k * 1.3, y + 56, sz - 2 + (k % 2), 0.3, 3 + (k % 3) * 2, 0.3, 0x5a3a2a, { rz: (k - 3) * 0.12 });
    L.glow(sx, y + 1, sz + 6.55, 3, 3.2, 0.05, 0x5ad0ff);
    L.deco(sx, y + 4.4, sz + 6.9, 5, 0.5, 1, C.CONCRETE_D);
    this.note(L, sx + 2.2, y, sz + 8, 'spire_recording');
    this.note(L, loc.x - 25, y, loc.z + 8, 'calder_directive');
    this.crate(L, sx, y + 56, sz + 1, 'rich');
    this.crate(L, loc.x + 8, y, loc.z + 25, 'city');
    // fallen giant slab across street
    L.deco(loc.x + 8, y, loc.z - 8, 14, 1.4, 3, C.CONCRETE, { rz: 0.25, ry: 0.4 });
    this.finish(L);
  }

  buildCamp(loc, noteId) {
    const L = new LocBuilder(loc.id, loc.x, loc.z, 14);
    const y = this.h(loc.x, loc.z);
    for (let k = 0; k < 3; k++) L.solid(loc.x - 3, y + k * 0.8, loc.z, 4 - k * 1.2, 0.8, 4.5, k === 2 ? 0x6a5a40 : 0x8a7050);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; L.deco(loc.x + 2 + Math.cos(a) * 0.9, y, loc.z + Math.sin(a) * 0.9, 0.5, 0.35, 0.5, C.STONE); }
    L.deco(loc.x + 2, y, loc.z, 0.9, 0.2, 0.9, 0x2a2420);
    L.deco(loc.x + 2.5, y, loc.z + 2.5, 2, 0.15, 0.9, 0x7a4a3a);
    this.note(L, loc.x - 0.5, y, loc.z + 3, noteId);
    this.crate(L, loc.x - 3, y, loc.z - 3.5, 'common');
    this.finish(L);
  }

  buildCavernEntrance() {
    const loc = LOC.caverns;
    const L = new LocBuilder('caverns', loc.x, loc.z, 18);
    const y = loc.flat;
    const ex = loc.x, ez = loc.z - 5;
    L.solid(ex - 3.5, y, ez, 2.5, 7, 3, C.STONE_D);
    L.solid(ex + 3.5, y, ez, 2.5, 7, 3, C.STONE_D);
    L.solid(ex, y + 5, ez, 9.5, 3, 3, C.STONE_D);
    L.deco(ex, y, ez - 0.4, 4.5, 5, 2, 0x050505, { ao: false, jitter: 0 });
    for (const s of [-2.1, 2.1]) L.deco(ex + s, y, ez + 1.6, 0.35, 5, 0.35, C.TIMBER);
    L.deco(ex, y + 5, ez + 1.6, 4.8, 0.4, 0.4, C.TIMBER);
    L.glow(ex - 2.1, y + 3.5, ez + 1.9, 0.3, 0.4, 0.3, 0xffb050);
    L.glow(ex + 2.1, y + 3.5, ez + 1.9, 0.3, 0.4, 0.3, 0xffb050);
    // mine cart rails
    for (let k = 0; k < 8; k++) L.deco(ex, y, ez + 2 + k * 1.2, 1.8, 0.1, 0.3, C.PLANK_D);
    L.deco(ex - 0.6, y + 0.1, ez + 6, 0.1, 0.1, 9.6, C.METAL); L.deco(ex + 0.6, y + 0.1, ez + 6, 0.1, 0.1, 9.6, C.METAL);
    L.solid(ex + 3, y, ez + 6, 1.6, 1, 1.2, C.METAL);
    L.deco(ex - 4, y, ez + 4, 2, 2.4, 0.2, C.PLANK, { ry: 0.2 });
    L.deco(ex - 4, y + 1.4, ez + 4.1, 1.5, 0.3, 0.05, 0xb03a2a, { ry: 0.2 });
    this.finish(L);
    this.game.interactions.add({
      x: ex, y: y + 1, z: ez + 1, r: 3.2, label: 'Enter the Hollow Caverns', tag: 'cave',
      onInteract: (g) => g.enterCaverns(),
    });
  }

  buildCaverns() {
    const U = UNDERGROUND;
    const L = new LocBuilder('underground', U.x, U.z, 50);
    L.center.y = U.y;
    const rnd = mulberry32(this.gen.seed + 909);
    const y = U.y;
    const W = 44, D = 36, HH = 13;
    // main chamber
    L.solid(U.x, y - 2, U.z, W + 4, 2, D + 4, 0x3a3634);
    L.solid(U.x, y + HH, U.z, W + 4, 3, D + 4, 0x2e2a28);
    L.solid(U.x - W / 2 - 1, y, U.z, 2, HH, D + 4, 0x3a3634);
    L.solid(U.x + W / 2 + 1, y, U.z, 2, HH, D + 4, 0x3a3634);
    L.solid(U.x, y, U.z + D / 2 + 1, W + 4, HH, 2, 0x3a3634);
    // north wall with tunnel opening to archive
    L.solid(U.x - 14, y, U.z - D / 2 - 1, W / 2 + 6, HH, 2, 0x3a3634);
    L.solid(U.x + 14, y, U.z - D / 2 - 1, W / 2 + 6, HH, 2, 0x3a3634);
    L.solid(U.x, y + 5, U.z - D / 2 - 1, 8, HH - 5, 2, 0x3a3634);
    // archive room
    const az = U.z - D / 2 - 12;
    L.solid(U.x, y - 2, az, 24, 2, 22, 0x4a4a50);
    L.solid(U.x, y + 8, az, 24, 2, 22, 0x2e2e34);
    L.solid(U.x - 12, y, az, 2, 8, 22, 0x5a5a62);
    L.solid(U.x + 12, y, az, 2, 8, 22, 0x5a5a62);
    L.solid(U.x, y, az - 11, 24, 8, 2, 0x5a5a62);
    // irregular rocks / stalactites
    for (let k = 0; k < 70; k++) {
      const px = U.x + (rnd() - 0.5) * W, pz = U.z + (rnd() - 0.5) * D;
      if (rnd() < 0.5) L.deco(px, y + HH - 1 - rnd() * 3, pz, 0.6 + rnd() * 1.5, 1 + rnd() * 3, 0.6 + rnd() * 1.5, 0x34302e);
      else {
        const edge = rnd() < 0.5;
        const ex = edge ? U.x + (rnd() < 0.5 ? -1 : 1) * (W / 2 - 1) : px, ez = edge ? pz : U.z + (rnd() < 0.5 ? -1 : 1) * (D / 2 - 1);
        L.solid(ex, y, ez, 1 + rnd() * 2, 1 + rnd() * 5, 1 + rnd() * 2, 0x403a36);
      }
    }
    // crystals
    for (let k = 0; k < 16; k++) {
      const px = U.x + (rnd() - 0.5) * (W - 6), pz = U.z + (rnd() - 0.5) * (D - 6);
      if (Math.abs(px - U.x) < 4 && pz > U.z + 8) continue;
      for (let c = 0; c < 3; c++) L.glow(px + (rnd() - 0.5), y, pz + (rnd() - 0.5), 0.3 + rnd() * 0.3, 0.8 + rnd() * 1.6, 0.3 + rnd() * 0.3, k % 3 === 0 ? C.PULSE : C.CRYSTAL, { rz: (rnd() - 0.5) * 0.6, rx: (rnd() - 0.5) * 0.6 });
    }
    // pulse seam in floor
    for (let k = 0; k < 12; k++) L.glow(U.x - 15 + k * 2.6, y + 0.02, U.z + Math.sin(k) * 3, 2.2, 0.05, 0.5, C.PULSE, { ry: Math.sin(k) * 0.6 });
    // drill rig
    L.solid(U.x + 10, y, U.z + 4, 4, 1, 4, C.METAL);
    L.deco(U.x + 10, y + 1, U.z + 4, 0.8, 9, 0.8, C.METAL);
    L.deco(U.x + 10, y + 9, U.z + 4, 3, 1, 3, 0x6a5a3a);
    // archive interior
    for (let k = 0; k < 4; k++) {
      L.solid(U.x - 10.4, y, az - 8 + k * 4.5, 1.2, 5, 3, C.PLANK_D);
      L.solid(U.x + 10.4, y, az - 8 + k * 4.5, 1.2, 5, 3, C.PLANK_D);
    }
    L.solid(U.x, y, az - 6, 5, 1.1, 2, 0x4a4e52);
    L.glow(U.x - 1.2, y + 1.1, az - 6.6, 1.4, 0.9, 0.08, 0x40ff90);
    L.glow(U.x + 1.2, y + 1.1, az - 6.6, 1.4, 0.9, 0.08, 0x40d0ff);
    L.glow(U.x, y + 7.8, az, 6, 0.15, 0.4, 0xd0f0ff);
    L.glow(U.x, y + HH - 0.2, U.z, 0.5, 0.2, 0.5, 0xfff0c0);
    // skeleton remains
    L.deco(U.x - 6, y, U.z + 6, 1.6, 0.25, 0.5, C.BONE); L.deco(U.x - 5, y, U.z + 6, 0.4, 0.4, 0.4, C.BONE);
    // exit ladder
    L.deco(U.x, y, U.z + D / 2 - 0.2, 1, 12, 0.3, C.PLANK_D);
    this.note(L, U.x + 3, y, az - 6, 'archive_final');
    this.finish(L, false);

    this.archiveInteract = this.game.interactions.add({
      x: U.x, y: y + 1.2, z: az - 5.6, r: 3, label: 'Examine the MERIDIAN console', tag: 'archive',
      onInteract: (g) => g.missions.interactTag('archive'),
    });
    this.game.interactions.add({
      x: U.x, y: y + 1, z: U.z + D / 2 - 1, r: 3, label: 'Climb to the surface', tag: 'cave',
      onInteract: (g) => g.exitCaverns(),
    });
    // ore/crystal nodes harvested in the cave
    const nodes = [['crystal', -14, -6], ['crystal', 12, -10], ['crystal', -8, 10], ['ore', -18, 2], ['ore', 18, 8], ['ore', 6, -14], ['ore', -2, 14], ['mushroom', -10, -2], ['mushroom', 4, 6], ['mushroom', 16, -2]];
    for (const [type, ox, oz] of nodes) this.pendingNodes.push({ type, x: U.x + ox, y, z: U.z + oz });
  }

  buildMaw() {
    const loc = LOC.maw;
    const L = new LocBuilder('maw', loc.x, loc.z, 60);
    const rnd = mulberry32(this.gen.seed + 31);
    const y = loc.flat;
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2 + rnd() * 0.1, r = loc.r - 4 - rnd() * 4;
      const px = loc.x + Math.cos(a) * r, pz = loc.z + Math.sin(a) * r;
      if (pz > loc.z + 30 && Math.abs(px - 42) < 12) continue;
      L.solid(px, y - 1, pz, 2 + rnd() * 2, 6 + rnd() * 16, 2 + rnd() * 2, C.BASALT);
    }
    for (let k = 0; k < 10; k++) {
      const ang = rnd() * Math.PI * 2, r = 10 + rnd() * 25;
      L.deco(loc.x + Math.cos(ang) * r, y, loc.z + Math.sin(ang) * r, 1, 5 + rnd() * 6, 1, C.BONE, { rz: (rnd() - 0.5) * 1.2, ry: ang });
    }
    for (let k = 0; k < 14; k++) {
      L.glow(loc.x - 14 + k * 2.2, y + 0.02, loc.z + Math.sin(k * 0.8) * 4, 2.4, 0.06, 0.7 + rnd(), C.PULSE, { ry: Math.sin(k) * 0.5 });
    }
    L.glow(loc.x, y + 0.02, loc.z, 6, 0.06, 6, 0x7a20b0);
    this.finish(L);

    // barrier across the canyon mouth (removed by the resonance key)
    const bx = 41, bz = -214;
    const bg = new THREE.Mesh(new THREE.BoxGeometry(18, 16, 0.6), new THREE.MeshBasicMaterial({ color: 0xb040ff, transparent: true, opacity: 0.35, depthWrite: false }));
    bg.position.set(bx, 16 + 8, bz);
    this.game.scene.add(bg);
    const col = this.world.collision.addBox(bx - 9, 10, bz - 0.5, bx + 9, 40, bz + 0.5, 'barrier');
    this.barrier = { mesh: bg, collider: col };
    this.barrierPrompt = this.game.interactions.add({
      x: bx, y: 20, z: bz + 1.5, r: 4, label: 'Pulse barrier — needs the Resonance Key', tag: 'barrier',
      onInteract: (g) => g.missions.useBarrier(),
    });
  }
  removeBarrier() {
    if (!this.barrier) return;
    this.game.scene.remove(this.barrier.mesh);
    this.world.collision.remove(this.barrier.collider);
    this.game.interactions.remove(this.barrierPrompt);
    this.barrier = null;
  }

  buildShrine() {
    const loc = LOC.shrine;
    const L = new LocBuilder('shrine', loc.x, loc.z, 14);
    const y = loc.flat;
    L.solid(loc.x, y - 1, loc.z, 10, 1.4, 10, C.STONE_L);
    for (const sx of [-4, 4]) for (const sz of [-4, 4]) L.solid(loc.x + sx, y + 0.4, loc.z + sz, 0.9, 6, 0.9, C.STONE_L);
    L.deco(loc.x, y + 6.4, loc.z, 10.5, 0.8, 10.5, C.STONE);
    L.deco(loc.x, y + 7.2, loc.z, 7, 0.8, 7, C.STONE);
    // kneeling statue
    L.solid(loc.x, y + 0.4, loc.z - 1, 2.4, 1.4, 3, 0x7a7670);
    L.deco(loc.x, y + 1.8, loc.z - 1.4, 2, 2.2, 1.2, 0x7a7670);
    L.deco(loc.x, y + 4, loc.z - 1.1, 1.1, 1.1, 1.1, 0x7a7670, { rx: 0.4 });
    L.glow(loc.x - 0.25, y + 4.5, loc.z - 0.54, 0.15, 0.1, 0.05, 0x80c0ff);
    L.glow(loc.x + 0.25, y + 4.5, loc.z - 0.54, 0.15, 0.1, 0.05, 0x80c0ff);
    this.note(L, loc.x + 2, y + 0.4, loc.z + 2, 'shrine_inscription');
    this.crate(L, loc.x - 2.5, y + 0.4, loc.z + 2.5, 'rich');
    this.finish(L);
  }

  buildGrotto() {
    const loc = LOC.grotto;
    const L = new LocBuilder('grotto', loc.x, loc.z, 14);
    const y = loc.flat;
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      if (k === 3) continue;
      L.solid(loc.x + Math.cos(a) * 7, y, loc.z + Math.sin(a) * 7, 3, 3 + (k % 3) * 1.5, 3, C.STONE_D);
    }
    this.note(L, loc.x, y, loc.z + 2, 'grotto_scrawl');
    this.finish(L);
    for (const [ox, oz] of [[-3, -2], [3, -3], [2, 3], [-3, 3]]) this.pendingNodes.push({ type: 'ore', x: loc.x + ox, y, z: loc.z + oz });
  }

  buildBridges() {
    const L = new LocBuilder('bridges', 0, 0, 999);
    const gen = this.gen;
    for (const road of ROADS) {
      const samples = [];
      for (let i = 0; i < road.length - 1; i++) {
        const [ax, az] = road[i], [bx, bz] = road[i + 1];
        const len = Math.hypot(bx - ax, bz - az);
        for (let s = 0; s < len; s += 1) samples.push([ax + ((bx - ax) * s) / len, az + ((bz - az) * s) / len]);
      }
      let run = null;
      const flush = () => {
        if (run && run.length > 3) this.bridge(L, run);
        run = null;
      };
      for (const p of samples) {
        if (gen.getHeight(p[0], p[1]) < WATER_Y + 0.5) (run ||= []).push(p);
        else flush();
      }
      flush();
    }
    L.radius = 9999;
    this.finish(L);
  }
  bridge(L, run) {
    const ext = 3;
    const a = run[0], b = run[run.length - 1];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len, uz = dz / len, px = -uz, pz = ux;
    const hA = this.gen.getHeight(a[0] - ux * ext, a[1] - uz * ext), hB = this.gen.getHeight(b[0] + ux * ext, b[1] + uz * ext);
    const deckY = Math.max(hA, hB, WATER_Y + 1.3);
    for (let s = -ext; s <= len + ext; s += 1) {
      const cx = a[0] + ux * s, cz = a[1] + uz * s;
      for (let w = -2; w <= 2; w += 1) L.solid(cx + px * w, deckY - 0.4, cz + pz * w, 1.15, 0.4, 1.15, w === 0 ? C.PLANK_D : C.PLANK, { jitter: 0.08 });
      if (Math.round(s) % 3 === 0) {
        for (const side of [-2.6, 2.6]) {
          L.solid(cx + px * side, deckY, cz + pz * side, 0.3, 1.2, 0.3, C.TIMBER);
          L.deco(cx + px * side, deckY + 1, cz + pz * side, 1.2, 0.15, 1.2, C.PLANK_D);
        }
        if (s > 0 && s < len) { const bed = this.gen.getHeight(cx, cz); L.deco(cx, bed, cz, 0.8, deckY - bed - 0.4, 0.8, C.TIMBER); }
      }
    }
  }

  buildRoadside() {
    // scattered abandoned carts, signposts and stone markers along roads
    const L = new LocBuilder('roadside', 0, 0, 9999);
    const rnd = mulberry32(this.gen.seed + 5);
    let n = 0;
    for (const road of ROADS) {
      for (let i = 1; i < road.length - 1; i++) {
        const [x, z] = road[i];
        const yy = this.h(x + 3, z + 3);
        if (yy < WATER_Y + 1) continue;
        L.solid(x + 3, yy, z + 3, 0.3, 2.2, 0.3, C.TIMBER);
        L.deco(x + 3, yy + 1.6, z + 3, 1.6, 0.4, 0.1, C.PLANK, { ry: rnd() * 3 });
        if (n++ % 2 === 0) {
          const cx = x - 4, cz = z - 2, cy = this.h(cx, cz);
          L.solid(cx, cy, cz, 2.6, 0.9, 1.4, C.PLANK_D, { jitter: 0.1 });
          L.deco(cx - 0.6, cy, cz + 0.8, 1, 1, 0.2, C.TIMBER, { rz: 0.4 });
        }
      }
    }
    this.finish(L);
  }
}
