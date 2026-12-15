import * as THREE from 'three';
import { BoxBuilder } from '../core/utils.js';
import { WATER_Y } from '../world/Locations.js';
import { ITEMS } from '../inventory/Items.js';

const PL = 0xb08050, PLD = 0x7a5432, ST = 0x9a968c, STD = 0x7a766e, MT = 0x6a6e72, HD = 0x9a6a42;

export const STRUCTURES = {
  wood_wall: { name: 'Wooden Wall', cost: [['plank', 4]], hp: 250, desc: 'A sturdy plank wall.' },
  stone_wall: { name: 'Stone Wall', cost: [['stone_brick', 5]], hp: 650, desc: 'Strong fortification. Resists Colossal blows.' },
  wood_floor: { name: 'Wooden Floor', cost: [['plank', 3]], hp: 200, desc: 'A raised floor. Stack walls on top.' },
  door: { name: 'Door', cost: [['plank', 4], ['iron_ingot', 1]], hp: 220, desc: 'A door you can open and close (E).' },
  barricade: { name: 'Spiked Barricade', cost: [['wood', 6], ['rope', 1]], hp: 320, desc: 'Wounds the feet of Colossals that trample it.' },
  tower: { name: 'Defensive Tower', cost: [['plank', 10], ['stone_brick', 6]], hp: 700, desc: 'A tall lookout with a ladder. Great grapple anchor.' },
  chest: { name: 'Storage Chest', cost: [['plank', 5]], hp: 150, desc: 'Stores 16 stacks of items.' },
  campfire: { name: 'Campfire', cost: [['stone', 4], ['wood', 3]], hp: 100, desc: 'Cooking and smelting station. Lights the night.' },
  workbench: { name: 'Workbench', cost: [['plank', 6], ['stone', 2]], hp: 200, desc: 'Crafting station for advanced recipes.' },
  shelter: { name: 'Shelter', cost: [['plank', 8], ['fiber', 6], ['hide', 2]], hp: 300, desc: 'Sleep through the night and set your respawn point.' },
  spike_trap: { name: 'Spike Trap', cost: [['spike_trap', 1]], hp: 60, desc: 'Wounds and staggers a Colossal foot.' },
  blast_trap: { name: 'Blast Trap', cost: [['blast_trap', 1]], hp: 60, desc: 'Explodes beneath a Colossal for 200 damage.' },
};
export const BUILD_ORDER = Object.keys(STRUCTURES);

// local colliders [minX,minY,minZ,maxX,maxY,maxZ,type]
const COLL = {
  wood_wall: [[-2, 0, -0.25, 2, 3, 0.25]],
  stone_wall: [[-2, 0, -0.35, 2, 3, 0.35]],
  wood_floor: [[-2, 0, -2, 2, 0.3, 2]],
  door: [[-1, 0, -0.15, 1, 2.6, 0.15, 'door']],
  barricade: [[-2, 0, -0.6, 2, 1.4, 0.6]],
  tower: [[-1.5, 0, -1.5, -1.1, 8, -1.1], [1.1, 0, -1.5, 1.5, 8, -1.1], [-1.5, 0, 1.1, -1.1, 8, 1.5], [1.1, 0, 1.1, 1.5, 8, 1.5],
    [-1.6, 7.6, -1.6, 1.6, 7.9, 1.6], [-1.6, 7.9, -1.6, -1.4, 8.9, 1.6], [1.4, 7.9, -1.6, 1.6, 8.9, 1.6], [-1.6, 7.9, -1.6, 1.6, 8.9, -1.4],
    [-1.5, 0, -1.5, 1.5, 1.4, -1.1], [-1.5, 0, -1.5, -1.1, 1.4, 1.5], [1.1, 0, -1.5, 1.5, 1.4, 1.5],
    [-0.6, 0, 1.5, 0.6, 8.6, 2.2, 'ladder']],
  chest: [[-0.7, 0, -0.45, 0.7, 0.9, 0.45]],
  campfire: [[-0.7, 0, -0.7, 0.7, 0.35, 0.7]],
  workbench: [[-1.1, 0, -0.55, 1.1, 1.0, 0.55]],
  shelter: [[-1.7, 0, -1.7, -1.3, 2.4, 1.7], [1.3, 0, -1.7, 1.7, 2.4, 1.7], [-1.7, 0, -1.7, 1.7, 2.6, -1.3], [-1.7, 2.4, -1.7, 1.7, 2.8, 1.7]],
  spike_trap: [],
  blast_trap: [],
};

function buildGeo(type) {
  const b = new BoxBuilder(), gl = new BoxBuilder();
  const o = { jitter: 0.05 };
  switch (type) {
    case 'wood_wall':
      for (let k = 0; k < 8; k++) b.box(-1.75 + k * 0.5, 0, 0, 0.48, 3, 0.4, k % 2 ? PL : 0xa87848, o);
      b.box(0, 0.5, 0, 4, 0.3, 0.5, PLD, o); b.box(0, 2.3, 0, 4, 0.3, 0.5, PLD, o);
      break;
    case 'stone_wall':
      for (let r = 0; r < 4; r++) for (let k = 0; k < 5; k++) {
        const w = r % 2 ? 1 : 0.8 + (k === 0 || k === 4 ? 0.1 : 0.2);
        const x = -2 + (r % 2 ? 0.5 : 0) + k * 1;
        if (x - w / 2 < -2.01 || x + w / 2 > 2.01) { b.box(Math.max(-2, Math.min(2, x)) - Math.sign(x) * 0.25, r * 0.75, 0, 0.5, 0.73, 0.7, k % 2 ? ST : STD, o); continue; }
        b.box(x, r * 0.75, 0, w - 0.04, 0.73, 0.7, (k + r) % 2 ? ST : STD, o);
      }
      break;
    case 'wood_floor':
      for (let k = 0; k < 8; k++) b.box(-1.75 + k * 0.5, 0, 0, 0.48, 0.3, 4, k % 2 ? PL : 0xa87848, o);
      break;
    case 'door':
      for (let k = 0; k < 4; k++) b.box(0.25 + k * 0.5, 0, 0, 0.48, 2.6, 0.22, k % 2 ? PL : 0xa87848, o);
      b.box(1, 0.4, 0.05, 2, 0.2, 0.25, PLD, o); b.box(1, 2.0, 0.05, 2, 0.2, 0.25, PLD, o);
      b.box(1.75, 1.2, 0.18, 0.12, 0.12, 0.1, MT, o);
      break;
    case 'barricade':
      for (let k = 0; k < 4; k++) {
        b.box(-1.5 + k, 0, 0.1, 0.35, 2.0, 0.35, PLD, { jitter: 0.1, rx: 0.6 });
        b.box(-1.5 + k, 0, -0.1, 0.35, 2.0, 0.35, PLD, { jitter: 0.1, rx: -0.6 });
      }
      b.box(0, 0.6, 0, 4, 0.35, 0.35, PL, o);
      break;
    case 'tower':
      for (const sx of [-1.3, 1.3]) for (const sz of [-1.3, 1.3]) b.box(sx, 0, sz, 0.4, 8, 0.4, PLD, o);
      b.box(0, 0, -1.3, 3, 1.4, 0.4, STD, o); b.box(-1.3, 0, 0, 0.4, 1.4, 3, ST, o); b.box(1.3, 0, 0, 0.4, 1.4, 3, ST, o);
      b.box(0, 7.6, 0, 3.2, 0.3, 3.2, PL, o);
      b.box(-1.5, 7.9, 0, 0.2, 1, 3.2, PLD, o); b.box(1.5, 7.9, 0, 0.2, 1, 3.2, PLD, o); b.box(0, 7.9, -1.5, 3.2, 1, 0.2, PLD, o);
      b.box(0, 9.6, 0, 3.6, 0.3, 3.6, 0x8a3a2a, o); b.box(0, 9.9, 0, 2.4, 0.3, 2.4, 0x8a3a2a, o);
      for (const sx of [-1.5, 1.5]) for (const sz of [-1.5, 1.5]) b.box(sx, 8.9, sz, 0.15, 0.7, 0.15, PLD, o);
      for (const s of [-0.4, 0.4]) b.box(s, 0, 1.75, 0.1, 8.6, 0.1, PLD, o);
      for (let k = 0.4; k < 8.4; k += 0.5) b.box(0, k, 1.75, 0.8, 0.08, 0.08, PL, o);
      break;
    case 'chest':
      b.box(0, 0, 0, 1.4, 0.6, 0.9, PL, o); b.box(0, 0.6, 0, 1.45, 0.3, 0.95, PLD, o);
      b.box(-0.5, 0, 0, 0.12, 0.92, 0.97, MT, o); b.box(0.5, 0, 0, 0.12, 0.92, 0.97, MT, o);
      b.box(0, 0.5, 0.48, 0.2, 0.25, 0.05, 0xc8a040, o);
      break;
    case 'campfire':
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; b.box(Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6, 0.35, 0.3, 0.35, k % 2 ? ST : STD, o); }
      b.box(0, 0, 0, 0.9, 0.18, 0.18, PLD, { ry: 0.5 }); b.box(0, 0.1, 0, 0.9, 0.18, 0.18, PLD, { ry: -0.6 });
      gl.box(0, 0.15, 0, 0.45, 0.45, 0.45, 0xff8a20, { jitter: 0, ao: false }); gl.box(0.05, 0.5, 0, 0.25, 0.3, 0.25, 0xffd040, { jitter: 0, ao: false });
      break;
    case 'workbench':
      b.box(0, 0.8, 0, 2.2, 0.2, 1.1, PL, o);
      for (const sx of [-0.95, 0.95]) for (const sz of [-0.4, 0.4]) b.box(sx, 0, sz, 0.15, 0.8, 0.15, PLD, o);
      b.box(0, 0.3, 0, 2, 0.1, 0.9, PLD, o);
      b.box(-0.6, 1.0, 0, 0.5, 0.15, 0.3, MT, o); b.box(0.5, 1.0, 0.2, 0.15, 0.1, 0.6, 0x6a4a2a, o); b.box(0.5, 1.05, -0.1, 0.25, 0.2, 0.08, MT, o);
      break;
    case 'shelter':
      b.box(0, 0, 0, 3.4, 0.2, 3.4, PLD, o);
      for (let k = 0; k < 5; k++) {
        const y = k * 0.5, inset = k * 0.32;
        b.box(-1.5 + inset, y, 0, 0.4, 0.5, 3.4, HD, o);
        b.box(1.5 - inset, y, 0, 0.4, 0.5, 3.4, HD, o);
      }
      b.box(0, 2.4, 0, 1.6, 0.4, 3.5, 0x7a5032, o);
      b.box(0, 0, -1.55, 3.4, 2.5, 0.3, HD, o);
      b.box(0.4, 0.2, -0.6, 1.2, 0.2, 1.8, 0x5a6a8a, o);
      break;
    case 'spike_trap':
      b.box(0, 0, 0, 2, 0.12, 2, PLD, o);
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if ((i + j) % 2 === 0) b.box(i * 0.38, 0.12, j * 0.38, 0.1, 0.35, 0.1, MT, { jitter: 0 });
      break;
    case 'blast_trap':
      b.box(0, 0, 0, 1.4, 0.15, 1.4, 0x4a4e52, o);
      b.box(0, 0.15, 0, 0.8, 0.15, 0.8, 0xc03a2a, o);
      gl.box(0, 0.3, 0, 0.15, 0.06, 0.15, 0xff3020, { jitter: 0, ao: false });
      break;
  }
  return { geo: b.toGeometry(), glow: gl.empty ? null : gl.toGeometry() };
}

const _rc = new THREE.Vector3();

export class BuildingSystem {
  constructor(game) {
    this.game = game;
    this.structures = [];
    this.geos = {};
    this.active = false;
    this.selected = 0;
    this.rot = 0;
    this.ghost = null;
    this.ghostType = null;
    this.valid = false;
    this.hoverRemove = null;
    this.ghostMat = new THREE.MeshBasicMaterial({ color: 0x40ff80, transparent: true, opacity: 0.45, depthWrite: false });
    this.nextId = 1;
  }
  geo(type) { if (!this.geos[type]) this.geos[type] = buildGeo(type); return this.geos[type]; }

  open(trapItem) {
    if (this.game.player.underground) { this.game.ui.toast("You can't build down here.", 'warn'); return; }
    this.active = true;
    if (trapItem && STRUCTURES[trapItem]) this.selected = BUILD_ORDER.indexOf(trapItem);
    this.game.ui.showBuildBar(true);
    this.game.audio.play('click');
  }
  close() {
    this.active = false;
    if (this.ghost) { this.game.scene.remove(this.ghost); this.ghost = null; this.ghostType = null; }
    this.game.ui.showBuildBar(false);
  }
  toggle() { this.active ? this.close() : this.open(); }
  select(i) { this.selected = (i + BUILD_ORDER.length) % BUILD_ORDER.length; this.game.ui.updateBuildBar(); }

  worldColliders(type, x, y, z, rot) {
    const out = [];
    const c = Math.cos(rot * Math.PI / 2), s = Math.sin(rot * Math.PI / 2);
    for (const b of COLL[type]) {
      const pts = [[b[0], b[2]], [b[3], b[5]]].map(([lx, lz]) => [lx * c + lz * s, -lx * s + lz * c]);
      out.push([x + Math.min(pts[0][0], pts[1][0]), y + b[1], z + Math.min(pts[0][1], pts[1][1]), x + Math.max(pts[0][0], pts[1][0]), y + b[4], z + Math.max(pts[0][1], pts[1][1]), b[6] || 'structure']);
    }
    return out;
  }

  canAfford(type) { return this.game.inventory.hasAll(STRUCTURES[type].cost); }

  update(dt, input) {
    const g = this.game;
    for (const s of this.structures) this.updateStructure(s, dt);
    if (!this.active) return;
    if (g.ui.blocksInput()) return;
    if (input.wasPressed('KeyR')) { this.rot = (this.rot + 1) % 4; g.audio.play('click'); }
    if (input.wheel) this.select(this.selected + input.wheel);
    for (let k = 0; k < 9; k++) if (input.wasPressed(`Digit${k + 1}`)) this.select(k);
    if (input.wasPressed('Digit0')) this.select(9);
    const type = BUILD_ORDER[this.selected];
    if (this.ghostType !== type) {
      if (this.ghost) g.scene.remove(this.ghost);
      this.ghost = new THREE.Mesh(this.geo(type).geo, this.ghostMat);
      this.ghost.renderOrder = 10;
      g.scene.add(this.ghost);
      this.ghostType = type;
      g.ui.updateBuildBar();
    }
    // aim
    const dir = new THREE.Vector3();
    g.camera.getWorldDirection(dir);
    const hit = g.world.collision.raycast(g.camera.position, dir, 18);
    const pp = g.player.position;
    let point;
    this.hoverRemove = null;
    if (hit) {
      point = hit.point;
      if (hit.box && hit.box.ref && hit.box.ref.isStructure) this.hoverRemove = hit.box.ref;
    } else point = pp.clone().addScaledVector(g.player.forward, 4);
    const x = Math.round(point.x * 2) / 2, z = Math.round(point.z * 2) / 2;
    let y = g.world.collision.surfaceAt(x, z, point.y + 0.6);
    this.ghost.position.set(x, y + 0.02, z);
    this.ghost.rotation.y = this.rot * Math.PI / 2;
    // validity
    let reason = '';
    if (Math.hypot(x - pp.x, z - pp.z) > 11) reason = 'Too far away';
    else if (g.world.getHeight(x, z) < WATER_Y && y < WATER_Y + 0.5) reason = "Can't build on water";
    else if (g.isSafeZone(new THREE.Vector3(x, 0, z), 2)) reason = "Can't build inside Haven";
    else if (!this.canAfford(type)) reason = 'Missing materials';
    else {
      const boxes = this.worldColliders(type, x, y, z, this.rot);
      for (const b of boxes) {
        if (b[6] === 'ladder') continue;
        const near = g.world.collision.query(b[0] + 0.05, b[2] + 0.05, b[3] - 0.05, b[5] - 0.05);
        for (const o of near) {
          if (!o.solid) continue;
          if (o.maxY > b[1] + 0.05 && o.minY < b[4] - 0.05) { reason = 'Blocked'; break; }
        }
        if (reason) break;
        const P = g.player;
        if (pp.x + 0.35 > b[0] && pp.x - 0.35 < b[3] && pp.z + 0.35 > b[2] && pp.z - 0.35 < b[5] && pp.y < b[4] && pp.y + 1.8 > b[1]) { reason = 'You are in the way'; break; }
        void P;
      }
      if (!reason && y === g.world.getHeight(x, z)) {
        const hs = boxes.length ? [[boxes[0][0], boxes[0][2]], [boxes[0][3], boxes[0][5]], [boxes[0][0], boxes[0][5]], [boxes[0][3], boxes[0][2]]].map(([a, c]) => g.world.getHeight(a, c)) : [y];
        if (Math.max(...hs) - Math.min(...hs) > 2.5) reason = 'Ground too uneven';
      }
    }
    this.valid = !reason;
    this.invalidReason = reason;
    this.ghostMat.color.set(this.valid ? 0x40ff80 : 0xff4040);
    g.ui.updateBuildHint(reason, this.hoverRemove);

    if (input.mouseClicked(0)) {
      if (this.valid) this.place(type, x, y, z, this.rot, true);
      else { g.ui.toast(reason || 'Invalid placement', 'warn'); g.audio.play('error'); }
    }
    if (input.wasPressed('KeyX') && this.hoverRemove) this.removeStructure(this.hoverRemove, true);
  }

  place(type, x, y, z, rot, pay, data = {}) {
    const g = this.game;
    const def = STRUCTURES[type];
    if (pay) {
      g.inventory.removeAll(def.cost);
      g.audio.play('build');
      g.effects.burst(new THREE.Vector3(x, y + 0.5, z), 'dust', 12, 1.5);
      g.progression.addXP(10, 'Building');
      g.events.emit('build', { type });
    }
    const G = this.geo(type);
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = rot * Math.PI / 2;
    let main;
    if (type === 'door') {
      const pivot = new THREE.Group(); pivot.position.x = -1;
      main = new THREE.Mesh(G.geo, g.materials.block); pivot.add(main);
      group.add(pivot);
      group.userData.pivot = pivot;
    } else { main = new THREE.Mesh(G.geo, g.materials.block); group.add(main); }
    main.castShadow = g.settings.get('shadows') !== 'off';
    main.receiveShadow = true;
    if (G.glow) group.add(new THREE.Mesh(G.glow, g.materials.glow));
    g.scene.add(group);
    const s = { id: this.nextId++, type, x, y, z, rot, hp: data.hp ?? def.hp, maxHp: def.hp, group, colliders: [], isStructure: true, open: !!data.open, items: data.items || null };
    for (const c of this.worldColliders(type, x, y, z, rot)) {
      const box = g.world.collision.addBox(c[0], c[1], c[2], c[3], c[4], c[5], c[6]);
      box.ref = s;
      s.colliders.push(box);
    }
    if (type === 'chest' && !s.items) s.items = new Array(16).fill(null);
    // interactions
    const label = { door: 'Open / close door', chest: 'Open storage chest', campfire: 'Use campfire (cook & smelt)', workbench: 'Use workbench', shelter: 'Sleep in shelter' }[type];
    if (label) {
      s.interact = g.interactions.add({
        x, y: y + 1, z, r: type === 'shelter' ? 3.2 : 2.6, label, tag: type, structure: s,
        onInteract: (gm) => this.interact(s),
      });
    }
    if (type === 'door' && s.open) this.setDoor(s, true, true);
    this.structures.push(s);
    return s;
  }

  interact(s) {
    const g = this.game;
    switch (s.type) {
      case 'door': this.setDoor(s, !s.open); break;
      case 'chest': g.ui.openChest(s); break;
      case 'campfire': g.ui.openPanel('crafting', 'Survival'); break;
      case 'workbench': g.ui.openPanel('crafting'); break;
      case 'shelter': g.sleep(s); break;
    }
  }
  setDoor(s, open, silent) {
    s.open = open;
    s.group.userData.pivot.rotation.y = open ? -Math.PI / 2 : 0;
    for (const c of s.colliders) c.enabled = !open;
    if (!silent) this.game.audio.play('door');
  }

  removeStructure(s, refund) {
    const g = this.game;
    if (refund) {
      for (const [id, q] of STRUCTURES[s.type].cost) { const n = Math.floor(q / 2); if (n > 0) g.inventory.add(id, n, { silent: true }); }
      g.ui.toast(`Dismantled ${STRUCTURES[s.type].name} (50% refunded)`, 'info');
      g.audio.play('break');
    }
    if (s.items) for (const it of s.items) if (it) g.pickups.spawn(it.id, it.qty, new THREE.Vector3(s.x, s.y + 1, s.z));
    g.scene.remove(s.group);
    for (const c of s.colliders) g.world.collision.remove(c);
    if (s.interact) g.interactions.remove(s.interact);
    s.destroyed = true;
    this.structures.splice(this.structures.indexOf(s), 1);
  }

  damageSphere(point, r, dmg) {
    const g = this.game;
    for (const s of [...this.structures]) {
      const d = Math.hypot(s.x - point.x, s.z - point.z);
      if (d > r + 2 || point.y > s.y + 12 || point.y < s.y - 6) continue;
      s.hp -= dmg;
      g.effects.burst(new THREE.Vector3(s.x, s.y + 1, s.z), 'wood', 10, 1);
      if (s.hp <= 0) {
        g.effects.burst(new THREE.Vector3(s.x, s.y + 1, s.z), 'dust', 20, 1.5);
        g.audio.play('break');
        g.ui.toast(`Your ${STRUCTURES[s.type].name} was destroyed!`, 'warn');
        this.removeStructure(s, false);
      }
    }
  }
  nearestStructure(pos, r) {
    let best = null, bd = r;
    for (const s of this.structures) {
      if (s.type === 'spike_trap' || s.type === 'blast_trap') continue;
      const d = Math.hypot(s.x - pos.x, s.z - pos.z);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }

  updateStructure(s, dt) {
    const g = this.game;
    if (s.type === 'campfire') {
      if (Math.random() < dt * 12) g.effects.burst(new THREE.Vector3(s.x, s.y + 0.4, s.z), 'fire', 1, 0.15);
      if (Math.random() < dt * 2) g.effects.burst(new THREE.Vector3(s.x, s.y + 1, s.z), 'smoke', 1, 0.2, 0.4);
      return;
    }
    if (s.type !== 'spike_trap' && s.type !== 'blast_trap' && s.type !== 'barricade') return;
    for (const c of g.creatures.list) {
      if (c.dead || Math.hypot(c.pos.x - s.x, c.pos.z - s.z) > c.d.H) continue;
      for (const name of ['footL', 'footR']) {
        const f = c.sphere(name);
        const dx = f.pos.x - s.x, dz = f.pos.z - s.z;
        if (Math.hypot(dx, dz) > f.r + (s.type === 'barricade' ? 2.2 : 1.2) || f.pos.y - s.y > f.r + 1.5) continue;
        if (s.type === 'spike_trap') {
          c.takeDamage(90, 'ankle', f.pos.clone());
          c.staggerAccum += 400;
          if (c.state !== 'stagger') c.stagger();
          g.effects.burst(f.pos, 'spark', 20);
          g.audio.play('trap');
          this.removeStructure(s, false);
        } else if (s.type === 'blast_trap') {
          g.combat.explosion(new THREE.Vector3(s.x, s.y + 0.5, s.z), 7, 200);
          this.removeStructure(s, false);
        } else {
          s.cd = (s.cd || 0) - dt;
          if (s.cd <= 0) { s.cd = 0.8; c.takeDamage(20, 'ankle', f.pos.clone()); s.hp -= 25; if (s.hp <= 0) this.removeStructure(s, false); }
        }
        return;
      }
    }
  }

  serialize() {
    return this.structures.map((s) => ({ t: s.type, x: s.x, y: s.y, z: s.z, r: s.rot, hp: s.hp, open: s.open, items: s.items }));
  }
  load(arr) {
    for (const s of [...this.structures]) this.removeStructure(s, false);
    for (const d of arr || []) if (STRUCTURES[d.t]) this.place(d.t, d.x, d.y, d.z, d.r, false, { hp: d.hp, open: d.open, items: d.items ? d.items.map((i) => (i && ITEMS[i.id] ? i : null)) : null });
  }
}
