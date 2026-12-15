import * as THREE from 'three';
import { Colossal } from './Colossal.js';
import { COLOSSAL_TYPES, napeMat, coreMat } from './ColossalTypes.js';
import { WATER_Y } from '../world/Locations.js';

const REGIONS = [
  { x: -190, z: 30, r: 90, types: { wanderer: 5, hunter: 3 } },
  { x: 172, z: -115, r: 70, types: { armored: 4, wanderer: 3 } },
  { x: 178, z: 128, r: 60, types: { wanderer: 4, brute: 1 } },
  { x: -120, z: -170, r: 80, types: { armored: 3, wanderer: 2, hunter: 1 } },
  { x: 60, z: -10, r: 85, types: { wanderer: 5, hunter: 1 } },
  { x: 230, z: -20, r: 70, types: { wanderer: 3, brute: 1, armored: 1 } },
  { x: -150, z: 215, r: 50, types: { wanderer: 3 } },
  { x: 150, z: 230, r: 60, types: { wanderer: 3, hunter: 1 } },
];

export class CreatureManager {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.spawnT = 3;
    this.boulders = [];
    this.shockwaves = [];
    this.boulderGeo = new THREE.BoxGeometry(2.4, 2.4, 2.4);
    this.boulderMat = new THREE.MeshLambertMaterial({ color: 0x5a5560 });
    this.frame = 0;
    this._spheres = [];
  }

  spawn(typeId, x, z, opts = {}) {
    const def = COLOSSAL_TYPES[typeId];
    const c = new Colossal(this.game, def, x, z, opts);
    this.list.push(c);
    return c;
  }
  remove(c) {
    c.dispose();
    const i = this.list.indexOf(c);
    if (i >= 0) this.list.splice(i, 1);
  }
  clear() { for (const c of [...this.list]) this.remove(c); this.clearProjectiles(); }
  clearProjectiles() {
    for (const b of this.boulders) this.game.scene.remove(b.mesh);
    this.boulders = [];
    this.shockwaves = [];
  }
  findByTag(tag) { return this.list.find((c) => c.tag === tag && !c.dead); }

  noise(pos, radius) { for (const c of this.list) c.onNoise(pos, radius); }
  lure(pos, time) { for (const c of this.list) c.lureTo(pos, time); }

  getHitSpheres(origin, maxDist) {
    const out = this._spheres;
    out.length = 0;
    for (const c of this.list) {
      if (c.dead) continue;
      if (c.pos.distanceTo(origin) > maxDist + c.d.H) continue;
      for (const s of c.spheres) out.push(s);
    }
    return out;
  }

  pickType(region) {
    const lvl = this.game.progression.level;
    const entries = Object.entries(region.types).filter(([t]) => (t !== 'brute' || lvl >= 3) && (t !== 'armored' || lvl >= 2) && (t !== 'hunter' || lvl >= 2));
    if (!entries.length) return 'wanderer';
    const total = entries.reduce((s, e) => s + e[1], 0);
    let r = Math.random() * total;
    for (const [t, w] of entries) { r -= w; if (r <= 0) return t; }
    return entries[0][0];
  }

  trySpawn() {
    const g = this.game, p = g.player.position;
    if (g.player.underground) return;
    const ambient = this.list.filter((c) => !c.persistent && !c.dead).length;
    let max = g.settings.get('maxColossals') + (g.isNight() ? 2 : 0);
    if (g.missions.activeId === 'm1') max = Math.min(max, 2);
    if (ambient >= max) return;
    const regions = REGIONS.filter((r) => Math.hypot(r.x - p.x, r.z - p.z) < 260);
    if (!regions.length) return;
    const reg = regions[Math.floor(Math.random() * regions.length)];
    for (let k = 0; k < 10; k++) {
      const a = Math.random() * Math.PI * 2, rr = Math.random() * reg.r;
      const x = reg.x + Math.cos(a) * rr, z = reg.z + Math.sin(a) * rr;
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < 85 || d > 210) continue;
      if (Math.abs(x) > 280 || Math.abs(z) > 280) continue;
      if (g.isSafeZone(new THREE.Vector3(x, 0, z), 30)) continue;
      if (g.world.getHeight(x, z) < WATER_Y - 2) continue;
      if (Math.hypot(x - 40, z + 258) < 70) continue;
      this.spawn(this.pickType(reg), x, z, { homeRadius: reg.r * 0.8 });
      return;
    }
  }

  throwBoulder(from, to, dmg) {
    const T = 1.5, G = 18;
    const v = new THREE.Vector3((to.x - from.x) / T, (to.y - from.y + 0.5 * G * T * T) / T, (to.z - from.z) / T);
    const mesh = new THREE.Mesh(this.boulderGeo, this.boulderMat);
    mesh.position.copy(from);
    mesh.castShadow = true;
    this.game.scene.add(mesh);
    this.boulders.push({ mesh, v, t: 0, dmg, G });
    this.game.audio.play('whoosh');
  }
  addShockwave(pos, maxR, dur, dmg) {
    const ring = this.game.effects.ring(pos, maxR, dur, 0xc070ff);
    this.shockwaves.push({ pos, ring, dmg, hit: false });
    this.game.effects.burst(pos.clone().setY(pos.y + 1), 'pulse', 30, 4);
  }

  update(dt) {
    const g = this.game, p = g.player;
    this.frame++;
    this.spawnT -= dt;
    if (this.spawnT <= 0) { this.spawnT = 4; this.trySpawn(); }
    const view = g.settings.get('viewDistance');
    let tension = 0;
    let boss = null;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i];
      const d = Math.hypot(c.pos.x - p.position.x, c.pos.z - p.position.z);
      if (c.removed) { this.remove(c); continue; }
      if (!c.persistent && d > 270 && !c.dead) { this.remove(c); continue; }
      const lod = d < 110 ? 0 : d < 180 ? 1 : 2;
      c.root.visible = d < view + c.d.H && !p.underground;
      if (lod === 2 && (this.frame + i) % 4 !== 0 && !c.dead) continue;
      c.update(lod === 2 ? dt * 4 : dt, d, lod);
      if (!c.dead && (c.state === 'chase' || c.state === 'attack') && d < 110) tension = Math.max(tension, c.def.boss ? 2 : 1);
      if (c.def.boss && !c.dead && d < 160) boss = c;
      // push the player out of the body
      if (!c.dead && d < c.d.H) {
        for (const s of c.spheres) {
          if (s.kind === 'nape' || s.name === 'handL' || s.name === 'handR') continue;
          const chest = p.position.clone(); chest.y += 0.9;
          const off = chest.sub(s.pos);
          const l = off.length();
          const rr = s.r + 0.45;
          if (l < rr && l > 0.001) {
            off.multiplyScalar((rr - l) / l);
            p.position.add(off);
            const n = off.normalize();
            const vn = p.velocity.dot(n);
            if (vn < 0) p.velocity.addScaledVector(n, -vn);
            if (n.y > 0.6) { p.grounded = true; p.velocity.y = Math.max(0, p.velocity.y); }
          }
        }
      }
    }
    // separate colossals
    for (let i = 0; i < this.list.length; i++) for (let j = i + 1; j < this.list.length; j++) {
      const a = this.list[i], b = this.list[j];
      if (a.dead || b.dead) continue;
      const min = (a.d.H + b.d.H) * 0.22;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
      const dd = Math.hypot(dx, dz);
      if (dd < min && dd > 0.01) {
        const push = (min - dd) * 0.5 * Math.min(1, dt * 4);
        a.pos.x -= (dx / dd) * push; a.pos.z -= (dz / dd) * push;
        b.pos.x += (dx / dd) * push; b.pos.z += (dz / dd) * push;
      }
    }
    // boulders
    for (let i = this.boulders.length - 1; i >= 0; i--) {
      const b = this.boulders[i];
      b.t += dt;
      b.v.y -= b.G * dt;
      b.mesh.position.addScaledVector(b.v, dt);
      b.mesh.rotation.x += dt * 3; b.mesh.rotation.z += dt * 2;
      const pos = b.mesh.position;
      const ground = g.world.surfaceAt(pos.x, pos.z, pos.y + 2);
      if (pos.y < ground + 1 || b.t > 4) {
        g.effects.burst(pos, 'dust', 25, 2, 2);
        g.effects.burst(pos, 'stone', 20, 1, 2);
        g.audio.explosion(pos, 0.9);
        const dist = pos.distanceTo(p.position);
        if (dist < 6) p.damage(b.dmg * (1 - dist / 9), { from: pos, knock: p.position.clone().sub(pos).setY(0).normalize().multiplyScalar(12).setY(6), type: 'colossal' });
        g.cameraRig.addShake(Math.max(0, 1 - dist / 40) * 0.7);
        g.building.damageSphere(pos, 6, 200);
        g.scene.remove(b.mesh);
        this.boulders.splice(i, 1);
      }
    }
    // shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      const r = s.ring.radius || 0;
      const dist = Math.hypot(p.position.x - s.pos.x, p.position.z - s.pos.z);
      const low = p.position.y - s.pos.y < 2.2;
      if (!s.hit && low && Math.abs(dist - r) < 2.0 && !p.dead) {
        s.hit = true;
        p.damage(s.dmg, { from: s.pos, knock: p.position.clone().sub(s.pos).setY(0).normalize().multiplyScalar(14).setY(9), type: 'colossal' });
      }
      if (s.ring.done) this.shockwaves.splice(i, 1);
    }
    // weak point glow pulse
    const pulse = 0.6 + Math.sin(g.playTime * 5) * 0.4;
    napeMat.color.setRGB(1, 0.35 + pulse * 0.25, 0.15 * pulse);
    const bossOpen = boss && boss.coreOpen;
    coreMat.color.setRGB(bossOpen ? 1 : 0.4, bossOpen ? 0.5 + pulse * 0.5 : 0.15, bossOpen ? 1 : 0.6);
    g.audio.setTension(tension);
    g.ui.setBoss(boss);
  }

  serialize() {
    return this.list.filter((c) => !c.dead && !c.persistent).slice(0, 10).map((c) => ({ t: c.def.id, x: c.pos.x, z: c.pos.z, hp: c.hp }));
  }
  load(arr) {
    for (const s of arr || []) {
      if (!COLOSSAL_TYPES[s.t] || s.t === 'ancient') continue;
      const c = this.spawn(s.t, s.x, s.z);
      c.hp = Math.min(c.maxHp, s.hp || c.maxHp);
    }
  }
}
