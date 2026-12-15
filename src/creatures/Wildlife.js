import * as THREE from 'three';
import { BoxBuilder, angleDiff, clamp } from '../core/utils.js';
import { WATER_Y } from '../world/Locations.js';
import { charMaterial } from '../player/CharacterModel.js';

let geos = null;
function buildGeos() {
  const body = new BoxBuilder();
  body.box(0, 0, 0, 0.6, 0.6, 1.3, 0x9a6a42, { jitter: 0 });
  body.box(0, 0.05, -0.62, 0.62, 0.3, 0.12, 0xe8dcc8, { jitter: 0 });
  const head = new BoxBuilder();
  head.box(0, 0, 0, 0.22, 0.6, 0.22, 0x9a6a42, { jitter: 0 });
  head.box(0, 0.5, 0.15, 0.3, 0.3, 0.5, 0x9a6a42, { jitter: 0 });
  head.box(0, 0.55, 0.42, 0.16, 0.14, 0.1, 0x2a1a10, { jitter: 0 });
  head.box(-0.15, 0.8, 0.05, 0.05, 0.4, 0.05, 0xd8c8a8, { jitter: 0 });
  head.box(0.15, 0.8, 0.05, 0.05, 0.4, 0.05, 0xd8c8a8, { jitter: 0 });
  head.box(-0.25, 1.05, 0.05, 0.25, 0.05, 0.05, 0xd8c8a8, { jitter: 0 });
  head.box(0.25, 1.05, 0.05, 0.25, 0.05, 0.05, 0xd8c8a8, { jitter: 0 });
  const leg = new BoxBuilder();
  leg.box(0, -0.75, 0, 0.13, 0.75, 0.13, 0x7a5032, { jitter: 0 });
  geos = { body: body.toGeometry(), head: head.toGeometry(), leg: leg.toGeometry() };
}

class Deer {
  constructor(game, x, z) {
    if (!geos) buildGeos();
    this.game = game;
    const mat = charMaterial();
    this.root = new THREE.Group();
    const body = new THREE.Mesh(geos.body, mat); body.position.y = 0.8; body.castShadow = true;
    this.root.add(body);
    this.head = new THREE.Mesh(geos.head, mat); this.head.position.set(0, 1.2, 0.55); this.root.add(this.head);
    this.legs = [];
    for (const [lx, lz] of [[-0.2, 0.5], [0.2, 0.5], [-0.2, -0.5], [0.2, -0.5]]) {
      const l = new THREE.Mesh(geos.leg, mat); l.position.set(lx, 0.8, lz); this.root.add(l); this.legs.push(l);
    }
    this.root.position.set(x, game.world.getHeight(x, z), z);
    game.scene.add(this.root);
    this.yaw = Math.random() * 6;
    this.hp = 30;
    this.state = 'graze';
    this.t = Math.random() * 5;
    this.phase = 0;
    this.target = null;
  }
  get pos() { return this.root.position; }
  damage(n) {
    if (this.dead) return;
    this.hp -= n;
    this.game.effects.burst(this.pos.clone().setY(this.pos.y + 1), 'spark', 4);
    this.game.audio.play('hitFlesh');
    this.state = 'flee'; this.t = 6;
    if (this.hp <= 0) {
      this.dead = true;
      const p = this.pos.clone(); p.y += 1;
      this.game.pickups.spawn('raw_meat', 2, p);
      this.game.pickups.spawn('hide', 1 + (Math.random() < 0.5 ? 1 : 0), p);
      this.game.progression.addXP(10, 'Hunting');
      this.game.events.emit('hunt');
    }
  }
  update(dt) {
    const g = this.game, pp = g.player.position;
    if (this.dead) {
      this.root.rotation.z = Math.min(Math.PI / 2, this.root.rotation.z + dt * 4);
      this.deadT = (this.deadT || 0) + dt;
      return;
    }
    const dx = this.pos.x - pp.x, dz = this.pos.z - pp.z;
    const dp = Math.hypot(dx, dz);
    this.t -= dt;
    let speed = 0;
    if (dp < (g.player.sprinting ? 18 : 10) && this.state !== 'flee') { this.state = 'flee'; this.t = 5; }
    if (this.state === 'flee') {
      const want = Math.atan2(dx, dz);
      this.yaw += clamp(angleDiff(this.yaw, want), -5 * dt, 5 * dt);
      speed = 8;
      if (this.t <= 0) this.state = 'graze';
    } else if (this.state === 'walk') {
      speed = 1.6;
      if (this.t <= 0) { this.state = 'graze'; this.t = 3 + Math.random() * 5; }
    } else if (this.t <= 0) { this.state = 'walk'; this.t = 2 + Math.random() * 4; this.yaw += (Math.random() - 0.5) * 2; }
    const nx = this.pos.x + Math.sin(this.yaw) * speed * dt, nz = this.pos.z + Math.cos(this.yaw) * speed * dt;
    const nh = g.world.getHeight(nx, nz);
    if (nh > WATER_Y && Math.abs(nh - this.pos.y) < 2.5 && !g.isSafeZone(new THREE.Vector3(nx, 0, nz), 4)) { this.pos.x = nx; this.pos.z = nz; }
    else this.yaw += Math.PI * 0.5;
    this.pos.y += (g.world.getHeight(this.pos.x, this.pos.z) - this.pos.y) * Math.min(1, dt * 10);
    this.root.rotation.y = this.yaw;
    this.phase += dt * speed * 2.2;
    const s = Math.sin(this.phase) * Math.min(1, speed * 0.3);
    this.legs[0].rotation.x = s; this.legs[3].rotation.x = s; this.legs[1].rotation.x = -s; this.legs[2].rotation.x = -s;
    this.head.rotation.x = this.state === 'graze' ? 1.4 : 0;
  }
  dispose() { this.game.scene.remove(this.root); }
}

export class Wildlife {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.t = 1;
  }
  update(dt) {
    const g = this.game, p = g.player.position;
    this.t -= dt;
    if (this.t <= 0 && !g.player.underground) {
      this.t = 3;
      const alive = this.list.filter((d) => !d.dead).length;
      if (alive < 10) {
        const a = Math.random() * Math.PI * 2, r = 50 + Math.random() * 80;
        const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
        const b = g.world.gen.getBiome(x, z);
        if (Math.abs(x) < 285 && Math.abs(z) < 285 && (b === 0 || b === 1 || b === 11) && !g.isSafeZone(new THREE.Vector3(x, 0, z), 10)) {
          const n = 1 + Math.floor(Math.random() * 3);
          for (let i = 0; i < n; i++) this.list.push(new Deer(g, x + Math.random() * 4, z + Math.random() * 4));
        }
      }
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const d = this.list[i];
      const dist = Math.hypot(d.pos.x - p.x, d.pos.z - p.z);
      if (dist > 200 || (d.dead && d.deadT > 20)) { d.dispose(); this.list.splice(i, 1); continue; }
      d.root.visible = dist < 140;
      if (dist < 150) d.update(dt);
    }
  }
  clear() { for (const d of this.list) d.dispose(); this.list = []; }
}
