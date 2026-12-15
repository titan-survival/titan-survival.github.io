import * as THREE from 'three';
import { ITEMS } from './Items.js';

/** Item drops lying in the world. Collected automatically when the player walks close. */
export class Pickups {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.geo = new THREE.BoxGeometry(0.45, 0.45, 0.45);
    this.mats = new Map();
  }
  mat(id) {
    if (!this.mats.has(id)) {
      const d = ITEMS[id];
      this.mats.set(id, new THREE.MeshLambertMaterial({ color: d.color, emissive: d.rare ? d.color : 0x000000, emissiveIntensity: d.rare ? 0.6 : 0 }));
    }
    return this.mats.get(id);
  }
  spawn(id, qty, pos) {
    const mesh = new THREE.Mesh(this.geo, this.mat(id));
    mesh.position.copy(pos);
    mesh.castShadow = true;
    this.game.scene.add(mesh);
    const vel = new THREE.Vector3((Math.random() - 0.5) * 3, 4 + Math.random() * 2, (Math.random() - 0.5) * 3);
    this.list.push({ id, qty, mesh, vel, t: 0, settled: false });
  }
  update(dt) {
    const p = this.game.player.position;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const it = this.list[i];
      it.t += dt;
      const m = it.mesh;
      if (!it.settled) {
        it.vel.y -= 20 * dt;
        m.position.addScaledVector(it.vel, dt);
        const g = this.game.world.surfaceAt(m.position.x, m.position.z, m.position.y + 0.5);
        if (m.position.y < g + 0.3) { m.position.y = g + 0.3; it.vel.set(0, 0, 0); it.settled = true; it.base = m.position.y; }
      } else {
        m.position.y = it.base + Math.sin(it.t * 3) * 0.12;
      }
      m.rotation.y += dt * 2;
      const d = m.position.distanceTo(p);
      if (it.t > 0.6 && d < 2.6) {
        m.position.lerp(p, Math.min(1, dt * 10));
        if (d < 1.0) {
          const added = this.game.inventory.add(it.id, it.qty, { silent: false });
          if (added > 0) {
            this.game.audio.play('pickup');
            this.game.ui.lootToast([[it.id, added]]);
            this.remove(i);
          }
        }
      }
      if (it.t > 600) this.remove(i);
    }
  }
  remove(i) {
    this.game.scene.remove(this.list[i].mesh);
    this.list.splice(i, 1);
  }
  clear() { while (this.list.length) this.remove(0); }
}
