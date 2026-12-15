import * as THREE from 'three';
import { damp } from '../core/utils.js';

const TYPES = {
  clear: { cloud: 0, rain: 0, fog: 0 },
  cloudy: { cloud: 0.55, rain: 0, fog: 0.1 },
  fog: { cloud: 0.4, rain: 0, fog: 0.85 },
  rain: { cloud: 0.75, rain: 0.7, fog: 0.3 },
  storm: { cloud: 1, rain: 1, fog: 0.4 },
};
const NEXT = {
  clear: [['clear', 3], ['cloudy', 3], ['fog', 1]],
  cloudy: [['clear', 2], ['rain', 3], ['fog', 1], ['cloudy', 1]],
  fog: [['clear', 2], ['cloudy', 2]],
  rain: [['cloudy', 2], ['storm', 2], ['rain', 1]],
  storm: [['rain', 3], ['cloudy', 1]],
};
export const WEATHER_LABEL = { clear: 'Clear', cloudy: 'Overcast', fog: 'Fog', rain: 'Rain', storm: 'Storm' };

export class Weather {
  constructor(game) {
    this.game = game;
    this.type = 'clear';
    this.timer = 180;
    this.cloud = 0; this.rain = 0; this.fog = 0;
    this.lightningTimer = 8;
    this.buildRain(game.settings.get('effects'));
  }
  buildRain(effects) {
    if (this.rainMesh) { this.game.scene.remove(this.rainMesh); this.rainMesh.geometry.dispose(); }
    const n = effects === 'low' ? 500 : effects === 'medium' ? 1100 : 1800;
    this.N = n;
    this.drops = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      this.drops[i * 3] = (Math.random() - 0.5) * 50;
      this.drops[i * 3 + 1] = Math.random() * 30;
      this.drops[i * 3 + 2] = (Math.random() - 0.5) * 50;
    }
    this.rainPos = new Float32Array(n * 6);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    this.rainMat = new THREE.LineBasicMaterial({ color: 0xa8b8cc, transparent: true, opacity: 0, depthWrite: false });
    this.rainMesh = new THREE.LineSegments(g, this.rainMat);
    this.rainMesh.frustumCulled = false;
    this.game.scene.add(this.rainMesh);
  }
  set(type) { if (TYPES[type]) { this.type = type; this.timer = 150 + Math.random() * 200; } }
  pickNext() {
    const opts = NEXT[this.type];
    const total = opts.reduce((s, o) => s + o[1], 0);
    let r = Math.random() * total;
    for (const [t, w] of opts) { r -= w; if (r <= 0) { this.set(t); return; } }
  }
  update(dt, camPos, underground) {
    this.timer -= dt;
    if (this.timer <= 0) this.pickNext();
    const tgt = TYPES[this.type];
    this.cloud = damp(this.cloud, tgt.cloud, 0.15, dt);
    this.rain = damp(this.rain, tgt.rain, 0.2, dt);
    this.fog = damp(this.fog, tgt.fog, 0.12, dt);

    // lightning
    if (this.type === 'storm' && !underground) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 6 + Math.random() * 14;
        this.game.sky.flash = 1;
        const d = 100 + Math.random() * 700;
        setTimeout(() => this.game.audio?.thunder(d), Math.min(3000, d * 2.5));
      }
    }

    const show = this.rain > 0.03 && !underground;
    this.rainMesh.visible = show;
    if (!show) return;
    this.rainMat.opacity = 0.55 * this.rain;
    const speed = 28, wx = 3, n = this.N;
    const active = Math.floor(n * this.rain);
    const D = this.drops, P = this.rainPos;
    for (let i = 0; i < n; i++) {
      const k = i * 3;
      D[k + 1] -= speed * dt; D[k] += wx * dt;
      if (D[k + 1] < -5) { D[k + 1] += 32; D[k] = (Math.random() - 0.5) * 50; D[k + 2] = (Math.random() - 0.5) * 50; }
      const x = camPos.x + D[k], y = camPos.y - 8 + D[k + 1], z = camPos.z + D[k + 2];
      const o = i * 6;
      if (i < active) {
        P[o] = x; P[o + 1] = y; P[o + 2] = z;
        P[o + 3] = x - wx * 0.04; P[o + 4] = y + 0.7; P[o + 5] = z;
      } else { P[o] = P[o + 3] = x; P[o + 1] = P[o + 4] = -999; P[o + 2] = P[o + 5] = z; }
    }
    this.rainMesh.geometry.attributes.position.needsUpdate = true;
  }
}
