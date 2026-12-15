import * as THREE from 'three';

/** Registry of interactable points (crates, notes, NPCs, doors, stations...). */
export class Interactions {
  constructor(game) {
    this.game = game;
    this.list = [];
    this._v = new THREE.Vector3();
  }
  add(o) {
    const it = { r: 2.6, enabled: true, label: 'Interact', ...o };
    this.list.push(it);
    return it;
  }
  remove(it) {
    const i = this.list.indexOf(it);
    if (i >= 0) this.list.splice(i, 1);
  }
  removeByTag(tag) { this.list = this.list.filter((i) => i.tag !== tag); }
  /** Best interactable for a player at pos facing forward (unit vector, horizontal). */
  findBest(pos, forward) {
    let best = null, bestScore = Infinity;
    for (const it of this.list) {
      if (!it.enabled) continue;
      const dx = it.x - pos.x, dy = it.y - pos.y, dz = it.z - pos.z;
      if (Math.abs(dx) > 6 || Math.abs(dz) > 6) continue;
      const d = Math.hypot(dx, dy * 0.6, dz);
      if (d > it.r) continue;
      const hd = Math.hypot(dx, dz) || 1;
      const facing = (dx * forward.x + dz * forward.z) / hd;
      if (facing < -0.2 && d > 1.2) continue;
      const score = d - facing * 0.8;
      if (score < bestScore) { bestScore = score; best = it; }
    }
    return best;
  }
}
