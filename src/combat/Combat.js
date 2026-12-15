import * as THREE from 'three';
import { ITEMS } from '../inventory/Items.js';
import { clamp } from '../core/utils.js';
import { weaponMesh } from '../player/CharacterModel.js';

const PRIORITY = { nape: 4, core: 3, ankle: 2, body: 1 };

export class Combat {
  constructor(game) {
    this.game = game;
    this.projectiles = [];
    this.smokes = [];
    this.flares = [];
  }

  heldWeapon() {
    const id = this.game.inventory.heldId();
    const d = id ? ITEMS[id] : null;
    if (d && d.weapon) return { id, ...d.weapon };
    return { id: null, dmg: 6, kind: 'fist' };
  }

  /** Left click: decides between swing, throw, consume or placing a trap. */
  primaryAction() {
    const g = this.game, inv = g.inventory, p = g.player;
    if (p.dead || p.swimming || p.onLadder) return;
    const sel = inv.selectedStack();
    if (sel) {
      const d = ITEMS[sel.id];
      if (d.throwable) { this.throwItem(sel.id); return; }
      if (d.food || d.med) { inv.use(inv.selected); return; }
      if (d.cat === 'Trap') { g.building.open(sel.id); return; }
      if (d.use) { inv.use(inv.selected); return; }
      if (d.equip && !d.weapon) { inv.use(inv.selected); return; }
    }
    this.swing();
  }

  swing() {
    const p = this.game.player, a = p.attack;
    if (a.active) { if (a.t > a.dur * 0.55) a.queued = true; return; }
    if (!p.useStamina(5)) { this.game.ui.toast('Too exhausted to swing.', 'warn'); return; }
    a.active = true; a.t = 0; a.hitDone = false; a.queued = false;
    a.combo = (a.combo + 1) % 3;
    const w = this.heldWeapon();
    a.dur = w.kind === 'fist' ? 0.32 : w.kind === 'sword' ? 0.42 : 0.5;
    this.game.audio.play(w.kind === 'fist' ? 'swingLight' : 'swing');
  }

  update(dt) {
    const g = this.game, p = g.player, a = p.attack;
    if (a.active) {
      a.t += dt;
      if (!a.hitDone && a.t >= a.dur * 0.42) { a.hitDone = true; this.resolveSwing(); }
      if (a.t >= a.dur) {
        a.active = false;
        if (a.queued) { a.queued = false; this.swing(); }
      }
    }
    this.updateProjectiles(dt);
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const s = this.smokes[i];
      s.t -= dt;
      if (Math.random() < dt * 10) g.effects.burst(s.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * s.r, 0.5, (Math.random() - 0.5) * s.r)), 'smoke', 2, 1);
      if (s.t <= 0) this.smokes.splice(i, 1);
    }
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i];
      f.t -= dt;
      if (Math.random() < dt * 25) g.effects.burst(f.pos, 'flare', 2, 0.1);
      if (f.t <= 0) { g.scene.remove(f.mesh); this.flares.splice(i, 1); }
    }
  }

  playerHidden() {
    const p = this.game.player.position;
    for (const s of this.smokes) if (p.distanceTo(s.pos) < s.r) return true;
    return false;
  }

  attackOrigin() {
    const g = this.game, p = g.player;
    const dir = new THREE.Vector3();
    g.camera.getWorldDirection(dir);
    if (!p.grapple.attached && p.grounded) { dir.y = clamp(dir.y, -0.5, 0.6); }
    dir.normalize();
    const o = p.position.clone(); o.y += 1.1;
    return { o, dir };
  }

  resolveSwing() {
    const g = this.game, p = g.player;
    const w = this.heldWeapon();
    const { o, dir } = this.attackOrigin();
    const reach = w.kind === 'fist' ? 1.7 : w.kind === 'sword' ? 2.8 : 2.3;
    const point = o.clone().addScaledVector(dir, reach * 0.6);
    const speed = p.velocity.length();
    const momentum = 1 + clamp(speed - 6, 0, 30) / 16;
    const dmg = w.dmg * (1 + g.progression.perks.combat * 0.1) * momentum * (w.kind === 'sword' ? 1 : 0.6);
    let hit = false;
    // colossals: best sphere within reach
    let best = null, bestPri = 0, bestD = Infinity;
    for (const c of g.creatures.list) {
      if (c.dead || c.pos.distanceTo(p.position) > c.d.H * 1.5 + 6) continue;
      for (const s of c.spheres) {
        const d = point.distanceTo(s.pos) - s.r;
        if (d > reach * 0.75) continue;
        const pri = PRIORITY[s.kind];
        if (pri > bestPri || (pri === bestPri && d < bestD)) { best = s; bestPri = pri; bestD = d; }
      }
    }
    if (best) {
      const hp = best.pos.clone().add(point).multiplyScalar(0.5);
      best.owner.takeDamage(dmg, best.kind, hp);
      hit = true;
      g.cameraRig.addShake(best.kind === 'nape' ? 0.5 : 0.2);
      if (momentum > 1.4) g.ui.toast(`Momentum strike ×${momentum.toFixed(1)}`, 'info', 1200);
    }
    for (const d of g.wildlife.list) {
      if (d.dead) continue;
      if (d.pos.clone().setY(d.pos.y + 0.9).distanceTo(point) < reach * 0.9) { d.damage(dmg); hit = true; }
    }
    if (!hit && (w.kind === 'axe' || w.kind === 'pick' || w.kind === 'fist')) {
      const node = g.world.vegetation.findNode(p.position, p.forward);
      if (node) { p.harvest(node, true); return; }
    }
    if (hit) { g.audio.play('hit'); g.creatures.noise(p.position, 40); }
  }

  throwItem(id) {
    const g = this.game, inv = g.inventory, p = g.player;
    if (this.throwCD > g.playTime) return;
    this.throwCD = g.playTime + 0.5;
    inv.remove(id, 1);
    if (!inv.selectedStack()) inv.selected = -1;
    inv.changed();
    const d = ITEMS[id];
    const dir = new THREE.Vector3();
    g.camera.getWorldDirection(dir);
    const kind = d.throwable;
    const speed = kind === 'lance' ? 38 : kind === 'flare' ? 24 : 20;
    const vel = dir.clone().multiplyScalar(speed);
    vel.y += kind === 'lance' ? 2 : 5;
    vel.add(p.velocity.clone().multiplyScalar(0.5));
    const from = p.position.clone(); from.y += 1.5;
    from.addScaledVector(dir, 0.8);
    let mesh;
    if (kind === 'lance') mesh = weaponMesh('lance');
    else { mesh = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 0.25), new THREE.MeshBasicMaterial({ color: d.color })); }
    mesh.position.copy(from);
    g.scene.add(mesh);
    this.projectiles.push({ kind, mesh, vel, t: 0, grav: kind === 'lance' ? 10 : 18 });
    p.anim.useT = 0.4;
    g.audio.play('throw');
  }

  updateProjectiles(dt) {
    const g = this.game;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.t += dt;
      const steps = 3;
      let impact = null, sphere = null;
      for (let s = 0; s < steps && !impact; s++) {
        pr.vel.y -= pr.grav * (dt / steps);
        pr.mesh.position.addScaledVector(pr.vel, dt / steps);
        const pos = pr.mesh.position;
        if (g.world.collision.terrainAt(pos.x, pos.y, pos.z) || g.world.collision.pointInBox(pos.x, pos.y, pos.z)) impact = pos.clone();
        else {
          for (const c of g.creatures.list) {
            if (c.dead || c.pos.distanceTo(pos) > c.d.H * 1.4) continue;
            for (const sp of c.spheres) if (sp.pos.distanceTo(pos) < sp.r + 0.3) { impact = pos.clone(); sphere = sp; break; }
            if (impact) break;
          }
        }
      }
      if (pr.kind === 'lance') pr.mesh.lookAt(pr.mesh.position.clone().add(pr.vel));
      if (pr.kind === 'flare' && Math.random() < 0.5) g.effects.burst(pr.mesh.position, 'flare', 1, 0.05);
      if (impact || pr.t > 6) {
        const at = impact || pr.mesh.position.clone();
        g.scene.remove(pr.mesh);
        this.projectiles.splice(i, 1);
        this.onImpact(pr.kind, at, sphere);
      }
    }
  }

  onImpact(kind, at, sphere) {
    const g = this.game;
    if (kind === 'lance') {
      this.explosion(at, 7, 160, { breakArmor: true, direct: sphere });
    } else if (kind === 'flare') {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.4, 0.25), new THREE.MeshBasicMaterial({ color: 0xff4020 }));
      mesh.position.copy(at);
      g.scene.add(mesh);
      this.flares.push({ pos: at.clone(), t: 14, mesh });
      g.creatures.lure(at, 14);
      g.audio.flare(at);
      g.ui.toast('Flare deployed — nearby Colossals will investigate.', 'info');
    } else if (kind === 'smoke') {
      this.smokes.push({ pos: at.clone(), r: 9, t: 14 });
      g.effects.burst(at, 'smoke', 30, 3);
      g.audio.play('smoke');
      for (const c of g.creatures.list) {
        if (!c.dead && c.pos.distanceTo(at) < 40 && (c.state === 'chase')) c.investigate(at);
      }
    }
  }

  explosion(at, radius, dmg, opts = {}) {
    const g = this.game;
    g.effects.burst(at, 'explosion', 40, 1, 1.4);
    g.effects.burst(at, 'smoke', 12, 2);
    g.effects.burst(at, 'spark', 30, 0.5, 1.5);
    g.audio.explosion(at, 1);
    const pd = at.distanceTo(g.player.position);
    g.cameraRig.addShake(clamp(1.2 - pd / 40, 0, 1));
    if (pd < radius * 0.6) g.player.damage(22 * (1 - pd / (radius * 0.6)), { from: at, knock: g.player.position.clone().sub(at).normalize().multiplyScalar(14), type: 'explosion' });
    const hitSet = new Set();
    for (const c of g.creatures.list) {
      if (c.dead || hitSet.has(c)) continue;
      let close = Infinity, kind = 'body';
      for (const s of c.spheres) {
        const d = s.pos.distanceTo(at) - s.r;
        if (d < close) { close = d; kind = s.kind; }
      }
      if (close < radius) {
        hitSet.add(c);
        const mult = kind === 'nape' ? 1.5 : 1;
        c.takeDamage(dmg * mult * (1 - Math.max(0, close) / (radius * 1.4)), kind, at, { explosive: true });
      }
    }
    for (const d of g.wildlife.list) if (!d.dead && d.pos.distanceTo(at) < radius) d.damage(100);
    g.creatures.noise(at, 90);
  }
}
