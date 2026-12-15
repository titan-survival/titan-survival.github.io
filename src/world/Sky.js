import * as THREE from 'three';
import { clamp, smoothstep, lerp } from '../core/utils.js';

const VERT = `
varying vec3 vDir;
void main(){
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;
const FRAG = `
uniform vec3 top; uniform vec3 horizon; uniform vec3 ground; uniform vec3 sunDir; uniform vec3 sunCol;
uniform float sunVis; uniform float moonVis; uniform float cloud;
varying vec3 vDir;
float sq(vec3 d, vec3 s, float size){
  vec3 t1 = normalize(cross(s, vec3(0.0,0.0,1.0)));
  vec3 t2 = cross(s, t1);
  float u = dot(d, t1), v = dot(d, t2);
  return (dot(d,s) > 0.0 && max(abs(u),abs(v)) < size) ? 1.0 : 0.0;
}
void main(){
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 c = mix(horizon, top, smoothstep(-0.02, 0.45, h));
  if (h < 0.0) c = mix(horizon, ground, smoothstep(0.0, -0.25, h));
  float s = max(dot(d, sunDir), 0.0);
  c += sunCol * pow(s, 10.0) * 0.35 * sunVis * (1.0 - cloud * 0.8);
  c = mix(c, sunCol * 1.6 + 0.4, sq(d, sunDir, 0.045) * sunVis * (1.0 - cloud * 0.9));
  c = mix(c, vec3(0.85, 0.88, 0.95), sq(d, -sunDir, 0.03) * moonVis * (1.0 - cloud * 0.9));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

const C = (h) => new THREE.Color(h);
const KEYS = {
  dayTop: C(0x3f7fd0), dayHor: C(0xb9d6ea), duskTop: C(0x2b3a6e), duskHor: C(0xf0884a),
  nightTop: C(0x03060f), nightHor: C(0x0d1424), stormTop: C(0x3a4048), stormHor: C(0x6a7078),
  sunDay: C(0xfff0d8), sunDusk: C(0xff9a50), moon: C(0x8ea4ff),
};

export class Sky {
  constructor(game) {
    this.game = game;
    const scene = game.scene;
    this.hemi = new THREE.HemisphereLight(0xbcd6ff, 0x5a4a3a, 1.0);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.2);
    this.sun.target = new THREE.Object3D();
    scene.add(this.sun, this.sun.target);
    this.ambient = new THREE.AmbientLight(0xffffff, 0.15);
    scene.add(this.ambient);

    this.uniforms = {
      top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, ground: { value: new THREE.Color(0x2a2e30) },
      sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() },
      sunVis: { value: 1 }, moonVis: { value: 0 }, cloud: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false, fog: false });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 12), mat);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    scene.add(this.dome);

    // stars
    const sp = [];
    for (let i = 0; i < 700; i++) {
      const u = Math.random() * Math.PI * 2, v = Math.random() * 0.9 + 0.05;
      const r = 380;
      sp.push(Math.cos(u) * Math.sqrt(1 - v * v) * r, v * r, Math.sin(u) * Math.sqrt(1 - v * v) * r);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
    this.stars = new THREE.Points(sg, this.starMat);
    this.stars.frustumCulled = false;
    scene.add(this.stars);

    scene.fog = new THREE.Fog(0xb9d6ea, 60, 200);
    this.fogColor = new THREE.Color();
    this.sunDir = new THREE.Vector3();
    this.flash = 0;
    this.dayFactor = 1;
    this.configureShadows(game.settings.get('shadows'));
  }

  configureShadows(mode) {
    const s = this.sun;
    const r = this.game.renderer;
    if (mode === 'off') { s.castShadow = false; r.shadowMap.enabled = false; return; }
    r.shadowMap.enabled = true;
    r.shadowMap.type = mode === 'high' ? THREE.PCFShadowMap : THREE.BasicShadowMap;
    s.castShadow = true;
    const size = mode === 'high' ? 2048 : 1024;
    s.shadow.mapSize.set(size, size);
    const ext = mode === 'high' ? 60 : 45;
    const cam = s.shadow.camera;
    cam.left = -ext; cam.right = ext; cam.top = ext; cam.bottom = -ext;
    cam.near = 1; cam.far = 260;
    s.shadow.bias = -0.0008;
    s.shadow.normalBias = 0.04;
    if (s.shadow.map) { s.shadow.map.dispose(); s.shadow.map = null; }
    cam.updateProjectionMatrix();
    this.game.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
  }

  update(dt, hours, weather, underground, focus, viewDist) {
    const a = ((hours - 6) / 24) * Math.PI * 2;
    this.sunDir.set(Math.cos(a), Math.sin(a), 0.28).normalize();
    const e = this.sunDir.y;
    const day = smoothstep(-0.12, 0.22, e);
    const dusk = clamp(1 - Math.abs(e - 0.02) / 0.22, 0, 1);
    this.dayFactor = day;
    const cloud = weather.cloud;
    const U = this.uniforms;

    U.top.value.copy(KEYS.nightTop).lerp(KEYS.dayTop, day).lerp(KEYS.duskTop, dusk * 0.6);
    U.horizon.value.copy(KEYS.nightHor).lerp(KEYS.dayHor, day).lerp(KEYS.duskHor, dusk * 0.7);
    const stormMix = cloud * 0.75 * (0.3 + day * 0.7);
    U.top.value.lerp(KEYS.stormTop, stormMix * day + cloud * 0.2 * (1 - day));
    U.horizon.value.lerp(KEYS.stormHor, stormMix);
    if (this.flash > 0) { U.top.value.lerp(new THREE.Color(0xdde6ff), this.flash * 0.6); U.horizon.value.lerp(new THREE.Color(0xdde6ff), this.flash * 0.6); }
    U.sunDir.value.copy(this.sunDir);
    U.sunCol.value.copy(KEYS.sunDay).lerp(KEYS.sunDusk, dusk);
    U.sunVis.value = smoothstep(-0.06, 0.04, e);
    U.moonVis.value = smoothstep(0.05, -0.1, e);
    U.cloud.value = cloud;
    this.starMat.opacity = clamp((1 - day) * (1 - cloud), 0, 1) * 0.9;

    // lights
    const sunUp = e > -0.05;
    const lightDir = sunUp ? this.sunDir : this.sunDir.clone().negate();
    this.sun.color.copy(sunUp ? U.sunCol.value : KEYS.moon);
    let sunI = sunUp ? lerp(0.3, 2.4, smoothstep(-0.05, 0.3, e)) : 0.38 * smoothstep(-0.05, -0.25, e) + 0.05;
    sunI *= 1 - cloud * 0.65;
    let hemiI = lerp(0.22, 1.05, day) * (1 - cloud * 0.25) + this.flash * 2.5;
    if (underground) { sunI = 0; hemiI = 0.18; }
    this.sun.intensity = sunI;
    this.hemi.intensity = hemiI;
    this.hemi.color.copy(U.top.value).lerp(new THREE.Color(0xffffff), 0.45);
    this.ambient.intensity = underground ? 0.25 : 0.12 + (1 - day) * 0.12;

    this.sun.target.position.copy(focus);
    this.sun.position.copy(focus).addScaledVector(lightDir, 120);
    this.sun.target.updateMatrixWorld();

    // fog
    const fogAmt = weather.fog;
    const fog = this.game.scene.fog;
    if (underground) {
      fog.color.set(0x05070a); fog.near = 4; fog.far = 55;
    } else {
      fog.color.copy(U.horizon.value);
      fog.near = viewDist * lerp(0.35, 0.02, fogAmt);
      fog.far = viewDist * lerp(1.0, 0.32, fogAmt);
    }
    this.game.renderer.setClearColor(fog.color);
    this.dome.position.copy(this.game.camera.position);
    this.stars.position.copy(this.game.camera.position);
    this.stars.scale.setScalar(Math.min(1, (this.game.camera.far * 0.85) / 380));
    this.dome.visible = this.stars.visible = !underground;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 4);
  }
}
