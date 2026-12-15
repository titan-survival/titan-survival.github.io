import * as THREE from 'three';
import { clamp, damp } from '../core/utils.js';

export class CameraRig {
  constructor(game) {
    this.game = game;
    this.camera = game.camera;
    this.yaw = Math.PI;
    this.pitch = -0.12;
    this.dist = 5.5;
    this.targetDist = 5.5;
    this.curDist = 5.5;
    this.firstPerson = false;
    this.shake = 0;
    this.pivot = new THREE.Vector3();
    this.fovKick = 0;
    this._dir = new THREE.Vector3();
  }
  addShake(v) { this.shake = Math.min(1.2, this.shake + v); }
  snap() { this.snapNext = true; }
  toggleView() { this.firstPerson = !this.firstPerson; }

  update(dt, input) {
    const g = this.game, p = g.player, s = g.settings;
    if (input.locked && !g.ui.blocksInput()) {
      const m = input.consumeMouse();
      const sens = 0.0022 * s.get('sensitivity');
      this.yaw -= m.dx * sens;
      this.pitch -= m.dy * sens * (s.get('invertY') ? -1 : 1);
      this.pitch = clamp(this.pitch, -1.45, 1.25);
      if (input.wheel) this.targetDist = clamp(this.targetDist + input.wheel * 0.8, 2.2, 11);
    } else input.consumeMouse();

    const target = p.position.clone();
    target.y += (this.firstPerson ? 1.62 : 1.55) - p.stepOffset;
    if (this.snapNext) { this.pivot.copy(target); this.snapNext = false; }
    else {
      this.pivot.x = damp(this.pivot.x, target.x, 25, dt);
      this.pivot.z = damp(this.pivot.z, target.z, 25, dt);
      this.pivot.y = damp(this.pivot.y, target.y, 14, dt);
    }
    const cp = Math.cos(this.pitch);
    const dir = this._dir.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);
    const right = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
    const cam = this.camera;
    if (this.firstPerson || p.dead === undefined) {
      cam.position.copy(this.pivot);
    } else {
      const shoulder = this.pivot.clone().addScaledVector(right, 0.6);
      const back = dir.clone().negate();
      const hit = g.world.collision.raycast(shoulder, back, this.targetDist + 0.3, null, 0.25);
      let d = this.targetDist;
      if (hit) d = Math.max(0.8, hit.dist - 0.35);
      this.curDist = d < this.curDist ? d : damp(this.curDist, d, 4, dt);
      cam.position.copy(shoulder).addScaledVector(back, this.curDist);
    }
    if (this.firstPerson) cam.position.copy(this.pivot);
    const look = cam.position.clone().add(dir);
    cam.lookAt(look);
    if (this.shake > 0.001) {
      const a = this.shake * this.shake * 0.35;
      cam.position.x += (Math.random() - 0.5) * a;
      cam.position.y += (Math.random() - 0.5) * a;
      cam.rotation.z += (Math.random() - 0.5) * a * 0.1;
      this.shake = Math.max(0, this.shake - dt * 1.8);
    }
    const speed = p.velocity.length();
    this.fovKick = damp(this.fovKick, p.grapple.attached ? clamp((speed - 8) * 0.6, 0, 14) : p.sprinting ? 4 : 0, 4, dt);
    const fov = s.get('fov') + this.fovKick;
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
}
