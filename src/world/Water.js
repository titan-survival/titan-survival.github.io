import * as THREE from 'three';
import { WORLD_SIZE, WATER_Y } from './Locations.js';
import { createWaterTexture } from '../core/utils.js';

export class Water {
  constructor(game) {
    this.tex = createWaterTexture();
    this.tex.repeat.set(WORLD_SIZE / 6, WORLD_SIZE / 6);
    this.tex.magFilter = THREE.NearestFilter;
    const mat = new THREE.MeshPhongMaterial({
      color: 0x2f7fa8, map: this.tex, transparent: true, opacity: 0.78,
      shininess: 90, specular: 0x88aacc, depthWrite: false,
    });
    const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, 1, 1);
    geo.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.position.y = WATER_Y;
    this.mesh.renderOrder = 2;
    game.scene.add(this.mesh);
    this.t = 0;
  }
  update(dt) {
    this.t += dt;
    this.tex.offset.set(Math.sin(this.t * 0.2) * 0.05 + this.t * 0.01, this.t * 0.015);
  }
}
