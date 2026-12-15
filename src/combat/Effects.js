import * as THREE from 'three';

const VERT = `
attribute float size; attribute vec4 pcolor; varying vec4 vColor; uniform float uScale;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = size * uScale / max(0.1, -mv.z);
  gl_Position = projectionMatrix * mv;
  vColor = pcolor;
}`;
const FRAG = `
varying vec4 vColor;
void main(){
  vec2 q = abs(gl_PointCoord - 0.5);
  float edge = 1.0 - smoothstep(0.3, 0.5, max(q.x, q.y));
  float a = vColor.a * edge;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor.rgb, a);
}`;

const TYPES = {
  steam: { col: [0.95, 0.93, 0.9], a: 0.38, size: [0.5, 1.8], life: [1.0, 2.0], vel: [2, 3.5, 2], grav: -2.5, drag: 1.5, grow: 1.1 },
  spark: { col: [1, 0.75, 0.3], a: 1, size: [0.12, 0.25], life: [0.3, 0.6], vel: [6, 6, 6], grav: 14, drag: 1, grow: -0.2 },
  dust: { col: [0.62, 0.55, 0.45], a: 0.42, size: [0.5, 1.6], life: [0.8, 1.6], vel: [3, 1.5, 3], grav: -0.5, drag: 2, grow: 1.0 },
  wood: { col: [0.55, 0.38, 0.22], a: 1, size: [0.12, 0.22], life: [0.4, 0.8], vel: [3, 4, 3], grav: 16, drag: 0.5, grow: 0 },
  stone: { col: [0.6, 0.6, 0.58], a: 1, size: [0.12, 0.24], life: [0.4, 0.8], vel: [3, 4, 3], grav: 16, drag: 0.5, grow: 0 },
  leaf: { col: [0.3, 0.6, 0.22], a: 1, size: [0.12, 0.2], life: [0.8, 1.6], vel: [2.5, 2, 2.5], grav: 3, drag: 1.5, grow: 0 },
  fire: { col: [1, 0.55, 0.15], a: 0.9, size: [0.3, 0.7], life: [0.4, 0.9], vel: [0.4, 2.5, 0.4], grav: -1.5, drag: 1, grow: -0.4 },
  explosion: { col: [1, 0.6, 0.2], a: 1, size: [1.5, 4], life: [0.4, 0.9], vel: [12, 10, 12], grav: -2, drag: 3, grow: 1.5 },
  smoke: { col: [0.55, 0.56, 0.58], a: 0.6, size: [2, 4], life: [3, 6], vel: [1.5, 0.8, 1.5], grav: -0.25, drag: 0.8, grow: 0.6 },
  flare: { col: [1, 0.25, 0.15], a: 1, size: [0.2, 0.5], life: [0.5, 1.2], vel: [1.5, 4, 1.5], grav: 4, drag: 0.5, grow: -0.1 },
  gas: { col: [0.9, 0.92, 0.95], a: 0.55, size: [0.3, 0.9], life: [0.4, 0.8], vel: [2, 2, 2], grav: 0, drag: 3, grow: 1.5 },
  pulse: { col: [0.7, 0.3, 1], a: 0.9, size: [0.3, 0.8], life: [0.8, 1.6], vel: [1, 3, 1], grav: -1, drag: 1, grow: 0.2 },
  water: { col: [0.7, 0.85, 1], a: 0.8, size: [0.15, 0.3], life: [0.4, 0.8], vel: [2.5, 4, 2.5], grav: 14, drag: 0.5, grow: 0 },
  heal: { col: [0.4, 1, 0.5], a: 0.9, size: [0.15, 0.3], life: [0.6, 1.0], vel: [0.6, 2, 0.6], grav: -1, drag: 1, grow: 0 },
};

export class Effects {
  constructor(game) {
    this.game = game;
    const q = game.settings.get('effects');
    this.max = q === 'low' ? 1200 : q === 'medium' ? 2500 : 4000;
    this.mult = q === 'low' ? 0.5 : q === 'medium' ? 0.8 : 1;
    const n = this.max;
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.col = new Float32Array(n * 4);
    this.size = new Float32Array(n);
    this.life = new Float32Array(n);
    this.maxLife = new Float32Array(n);
    this.type = new Array(n).fill(null);
    this.baseA = new Float32Array(n);
    this.cursor = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('pcolor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.uniforms = { uScale: { value: 400 } };
    const mat = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    game.scene.add(this.points);
    for (let i = 0; i < n; i++) this.pos[i * 3 + 1] = -9999;
    // shockwave rings
    this.rings = [];
    this.ringGeo = new THREE.RingGeometry(0.9, 1, 48, 1);
    this.ringGeo.rotateX(-Math.PI / 2);
  }

  burst(pos, type, count = 10, spread = 0.3, scale = 1) {
    const T = TYPES[type];
    if (!T) return;
    const n = Math.max(1, Math.round(count * this.mult));
    for (let k = 0; k < n; k++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.max;
      const j = i * 3;
      this.pos[j] = pos.x + (Math.random() - 0.5) * spread * 2 * scale;
      this.pos[j + 1] = pos.y + (Math.random() - 0.5) * spread * 2 * scale;
      this.pos[j + 2] = pos.z + (Math.random() - 0.5) * spread * 2 * scale;
      this.vel[j] = (Math.random() - 0.5) * 2 * T.vel[0] * scale;
      this.vel[j + 1] = (Math.random() * 0.8 + 0.2) * T.vel[1] * scale;
      this.vel[j + 2] = (Math.random() - 0.5) * 2 * T.vel[2] * scale;
      this.size[i] = (T.size[0] + Math.random() * (T.size[1] - T.size[0])) * scale;
      this.maxLife[i] = this.life[i] = T.life[0] + Math.random() * (T.life[1] - T.life[0]);
      const v = 0.9 + Math.random() * 0.2;
      this.col[i * 4] = T.col[0] * v; this.col[i * 4 + 1] = T.col[1] * v; this.col[i * 4 + 2] = T.col[2] * v;
      this.col[i * 4 + 3] = T.a;
      this.baseA[i] = T.a;
      this.type[i] = T;
    }
  }

  ring(pos, maxR, dur, color = 0xc080ff) {
    const mesh = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
    mesh.position.copy(pos);
    mesh.position.y += 0.3;
    this.game.scene.add(mesh);
    const r = { mesh, t: 0, dur, maxR };
    this.rings.push(r);
    return r;
  }

  update(dt) {
    this.uniforms.uScale.value = this.game.renderer.domElement.height * 0.9;
    const n = this.max;
    for (let i = 0; i < n; i++) {
      if (this.life[i] <= 0) continue;
      const T = this.type[i];
      this.life[i] -= dt;
      const j = i * 3;
      if (this.life[i] <= 0) { this.pos[j + 1] = -9999; this.col[i * 4 + 3] = 0; continue; }
      const drag = 1 - Math.min(1, T.drag * dt);
      this.vel[j] *= drag; this.vel[j + 1] = this.vel[j + 1] * drag - T.grav * dt; this.vel[j + 2] *= drag;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      this.size[i] = Math.max(0.02, this.size[i] + T.grow * dt);
      const k = this.life[i] / this.maxLife[i];
      this.col[i * 4 + 3] = this.baseA[i] * Math.min(1, k * 2.5);
      if (T === TYPES.explosion) { this.col[i * 4 + 1] = 0.6 * k + 0.2; this.col[i * 4 + 2] = 0.2 * k + 0.15; }
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.pcolor.needsUpdate = true;
    g.attributes.size.needsUpdate = true;
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.t += dt;
      const k = r.t / r.dur;
      r.radius = k * r.maxR;
      r.mesh.scale.setScalar(Math.max(0.01, r.radius));
      r.mesh.material.opacity = 0.8 * (1 - k);
      if (k >= 1) { this.game.scene.remove(r.mesh); r.mesh.material.dispose(); this.rings.splice(i, 1); r.done = true; }
    }
  }
}
