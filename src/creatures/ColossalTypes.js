import * as THREE from 'three';
import { BoxBuilder } from '../core/utils.js';

export const COLOSSAL_TYPES = {
  wanderer: {
    id: 'wanderer', name: 'Wanderer', height: 13, hp: 220, walk: 2.0, run: 4.2, sight: 46, fov: 0.35, dmg: 28, turn: 1.6,
    skin: 0xcab8a4, skin2: 0xa89684, hair: 0x4a3a2a, eye: 0xffe070, width: 1.0, armLen: 1.0, hunch: 0.06,
    attacks: ['swipe', 'grab', 'swat'], xp: 150, shards: [1, 2], bodyMult: 0.12, structDmg: 60, voice: 0.9,
  },
  hunter: {
    id: 'hunter', name: 'Hunter', height: 11.5, hp: 200, walk: 3.2, run: 10.5, sight: 85, fov: 0.0, dmg: 26, turn: 3.2,
    skin: 0x5e544c, skin2: 0x3a3230, stripe: 0xb03a2a, eye: 0xff4030, width: 0.78, armLen: 1.25, hunch: 0.3,
    attacks: ['swipe', 'pounce', 'swat'], xp: 220, shards: [2, 3], bodyMult: 0.12, structDmg: 40, voice: 1.3,
  },
  armored: {
    id: 'armored', name: 'Armored Colossal', height: 15, hp: 380, walk: 2.3, run: 5.4, sight: 50, fov: 0.3, dmg: 36, turn: 1.4,
    skin: 0x8a7a6a, skin2: 0x6a5a4c, plate: 0x5ac8c0, eye: 0x80ffff, width: 1.15, armLen: 1.0, hunch: 0.05, armor: true, napePlate: 110,
    attacks: ['swipe', 'stomp', 'swat'], xp: 320, shards: [3, 4], bodyMult: 0.04, structDmg: 90, voice: 0.7,
  },
  brute: {
    id: 'brute', name: 'Brute', height: 20, hp: 620, walk: 2.2, run: 4.6, sight: 55, fov: 0.3, dmg: 46, turn: 1.2,
    skin: 0xb08a70, skin2: 0x8a6a54, eye: 0xffa040, width: 1.5, armLen: 1.25, hunch: 0.42,
    attacks: ['smash', 'stomp', 'swipe', 'swat'], xp: 420, shards: [4, 6], bodyMult: 0.08, structDmg: 320, breaker: true, voice: 0.55,
  },
  ancient: {
    id: 'ancient', name: 'The Progenitor', height: 34, hp: 2600, walk: 2.4, run: 4.4, sight: 140, fov: -1, dmg: 42, turn: 1.1,
    skin: 0x5e5866, skin2: 0x3c3844, rune: 0xb040ff, eye: 0xd070ff, width: 1.25, armLen: 1.1, hunch: 0.12,
    attacks: ['stomp', 'sweep', 'boulder', 'swat'], phase2: ['shockwave'], xp: 2500, shards: [15, 20], bodyMult: 0.03, boss: true, core: true, structDmg: 500, voice: 0.35,
  },
};

export function dims(def) {
  const H = def.height;
  const legLen = H * 0.42;
  const thigh = legLen * 0.5, shin = legLen * 0.5;
  const legW = H * 0.1 * Math.min(1.25, def.width);
  const T = H * 0.32;
  const W = H * 0.28 * def.width;
  const D = W * 0.62;
  const S = H * 0.16 * (def.id === 'brute' ? 0.8 : 1);
  const A = H * 0.42 * def.armLen;
  const upper = A * 0.5, lower = A * 0.4, hand = A * 0.12;
  const armW = H * 0.085 * Math.min(1.4, def.width);
  return { H, legLen, thigh, shin, legW, T, W, D, S, upper, lower, hand, armW };
}

const geoCache = new Map();

function buildGeos(def) {
  const d = dims(def);
  const { T, W, D, S, thigh, shin, legW, upper, lower, hand, armW } = d;
  const sk = def.skin, s2 = def.skin2;
  const mk = () => new BoxBuilder();
  const o = { jitter: 0.03 };
  // torso
  const tb = mk(), tg = mk();
  tb.box(0, 0, 0, W, T, D, sk, o);
  tb.box(0, T * 0.55, D * 0.48, W * 0.82, T * 0.3, D * 0.1, s2, o);
  tb.box(0, 0, 0, W * 1.03, T * 0.13, D * 1.04, s2, o);
  if (def.id === 'wanderer') for (let k = 0; k < 4; k++) tb.box(0, T * (0.22 + k * 0.07), D * 0.505, W * 0.55, T * 0.018, D * 0.03, s2, { jitter: 0 });
  if (def.id === 'hunter') {
    for (const s of [-1, 1]) tb.box(s * W * 0.28, T * 0.15, D * 0.505, W * 0.08, T * 0.7, D * 0.04, def.stripe, { jitter: 0 });
    for (let k = 0; k < 4; k++) tb.box(0, T * (0.25 + k * 0.18), -D * 0.6, W * 0.12, T * 0.1, D * 0.3, s2, { jitter: 0 });
  }
  if (def.id === 'armored') {
    tb.box(0, T * 0.4, D * 0.5, W * 0.95, T * 0.5, D * 0.14, def.plate, { jitter: 0.06 });
    tb.box(0, T * 0.35, -D * 0.52, W * 0.9, T * 0.55, D * 0.12, def.plate, { jitter: 0.06 });
  }
  if (def.id === 'brute') {
    tb.box(0, T * 0.05, D * 0.25, W * 0.86, T * 0.45, D * 0.7, s2, o);
    tb.box(0, T * 0.78, -D * 0.15, W * 0.95, T * 0.32, D * 0.85, sk, o);
  }
  if (def.id === 'ancient') {
    for (let k = 0; k < 5; k++) tb.box((k - 2) * W * 0.2, T * (0.2 + (k % 2) * 0.3), -D * 0.52, W * 0.16, T * 0.35, D * 0.1, s2, o);
    for (let k = 0; k < 3; k++) tg.box(0, T * (0.2 + k * 0.22), -D * 0.58, W * 0.04, T * 0.15, D * 0.02, def.rune, { jitter: 0, ao: false });
    for (const s of [-1, 1]) tg.box(s * W * 0.35, T * 0.3, D * 0.505, W * 0.03, T * 0.5, D * 0.02, def.rune, { jitter: 0, ao: false });
  }
  // head
  const hb = mk(), hg = mk();
  hb.box(0, 0, 0, S, S * 1.05, S * 0.95, sk, o);
  hb.box(0, -S * 0.06, S * 0.04, S * 0.82, S * 0.26, S * 0.86, s2, o);
  hb.box(0, S * 0.13, S * 0.475, S * 0.62, S * 0.12, S * 0.03, 0x2a1010, { jitter: 0, ao: false });
  hb.box(0, S * 0.22, S * 0.48, S * 0.56, S * 0.045, S * 0.03, 0xe8e0c8, { jitter: 0, ao: false });
  hb.box(0, S * 0.36, S * 0.5, S * 0.14, S * 0.2, S * 0.1, s2, o);
  hb.box(0, S * 0.62, S * 0.47, S * 0.86, S * 0.08, S * 0.07, s2, o);
  if (def.id === 'wanderer') { hb.box(0, S * 0.9, -S * 0.04, S * 1.06, S * 0.25, S * 1.0, def.hair, o); hb.box(0, S * 0.3, -S * 0.5, S * 1.0, S * 0.7, S * 0.12, def.hair, o); }
  if (def.id === 'hunter') hb.box(0, S * 0.95, -S * 0.1, S * 0.14, S * 0.35, S * 0.95, s2, o);
  if (def.id === 'armored') { for (let k = -1; k <= 1; k++) hb.box(k * S * 0.3, S * 1.0, 0, S * 0.18, S * (0.35 + (k === 0 ? 0.2 : 0)), S * 0.18, def.plate, { jitter: 0 }); }
  if (def.id === 'brute') hb.box(0, S * 0.66, S * 0.42, S * 1.0, S * 0.18, S * 0.2, s2, o);
  if (def.id === 'ancient') {
    for (const s of [-1, 1]) { hb.box(s * S * 0.45, S * 0.85, 0, S * 0.16, S * 0.7, S * 0.16, s2, { jitter: 0, rz: -s * 0.45 }); }
    hg.box(0, S * 0.8, S * 0.48, S * 0.08, S * 0.2, S * 0.02, def.rune, { jitter: 0, ao: false });
  }
  for (const s of [-1, 1]) hg.box(s * S * 0.22, S * 0.5, S * 0.48, S * 0.17, S * 0.08, S * 0.03, def.eye, { jitter: 0, ao: false });
  // limbs
  const th = mk(); th.box(0, -thigh, 0, legW, thigh, legW * 1.05, sk, o);
  const sh = mk(); sh.box(0, -shin, 0, legW * 0.9, shin, legW * 0.95, sk, o); sh.box(0, -shin, legW * 0.28, legW, legW * 0.45, legW * 1.6, s2, o);
  if (def.id === 'armored') { th.box(0, -thigh * 0.8, legW * 0.5, legW * 1.05, thigh * 0.6, legW * 0.15, def.plate, { jitter: 0 }); sh.box(0, -shin * 0.75, legW * 0.47, legW * 0.95, shin * 0.5, legW * 0.14, def.plate, { jitter: 0 }); }
  const ua = mk(); ua.box(0, -upper, 0, armW, upper, armW, sk, o);
  if (def.id === 'armored') ua.box(0, -upper * 0.35, 0, armW * 1.4, upper * 0.35, armW * 1.4, def.plate, { jitter: 0 });
  if (def.id === 'brute') ua.box(0, -upper * 0.9, 0, armW * 1.25, upper * 0.8, armW * 1.25, sk, o);
  const fa = mk(); fa.box(0, -lower, 0, armW * 0.95, lower, armW * 0.95, sk, o); fa.box(0, -lower - hand, 0, armW * 1.2, hand, armW * 1.05, s2, o);
  if (def.id === 'hunter') for (let k = 0; k < 3; k++) fa.box((k - 1) * armW * 0.35, -lower - hand * 1.6, armW * 0.2, armW * 0.15, hand * 0.7, armW * 0.15, 0x1a1a1a, { jitter: 0 });
  // nape and plate
  const nb = mk(); nb.box(0, S * 0.02, -S * 0.49, S * 0.55, S * 0.32, S * 0.05, 0xffffff, { jitter: 0, ao: false });
  let plate = null;
  if (def.armor) { const pb = mk(); pb.box(0, -S * 0.08, -S * 0.56, S * 0.85, S * 0.6, S * 0.18, def.plate, { jitter: 0.08 }); plate = pb.toGeometry(); }
  let core = null;
  if (def.core) { const cb = mk(); cb.box(0, T * 0.5, D * 0.55, W * 0.28, W * 0.28, D * 0.12, 0xffffff, { jitter: 0, ao: false }); core = cb.toGeometry(); }
  return {
    torso: tb.toGeometry(), torsoGlow: tg.empty ? null : tg.toGeometry(), head: hb.toGeometry(), headGlow: hg.toGeometry(),
    thigh: th.toGeometry(), shin: sh.toGeometry(), upper: ua.toGeometry(), fore: fa.toGeometry(), nape: nb.toGeometry(), plate, core,
  };
}

export function getGeos(def) {
  if (!geoCache.has(def.id)) geoCache.set(def.id, buildGeos(def));
  return geoCache.get(def.id);
}

let skinMat = null;
export const napeMat = new THREE.MeshBasicMaterial({ color: 0xff6a30 });
export const coreMat = new THREE.MeshBasicMaterial({ color: 0x8030c0 });

export function buildColossalModel(game, def) {
  if (!skinMat) skinMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: game.materials.skinTex });
  const G = getGeos(def);
  const d = dims(def);
  const glow = game.materials.glow;
  const shadows = game.settings.get('shadows') !== 'off';
  const mesh = (geo, mat = skinMat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadows && mat === skinMat; return m; };
  const root = new THREE.Group();
  const hips = new THREE.Group(); hips.position.y = d.legLen; root.add(hips);
  const torso = new THREE.Group(); hips.add(torso);
  torso.add(mesh(G.torso));
  if (G.torsoGlow) torso.add(mesh(G.torsoGlow, glow));
  const neck = new THREE.Group(); neck.position.set(0, d.T, d.D * 0.05); torso.add(neck);
  const head = new THREE.Group(); neck.add(head);
  head.add(mesh(G.head)); head.add(mesh(G.headGlow, glow));
  const nape = mesh(G.nape, napeMat); head.add(nape);
  let plate = null;
  if (G.plate) { plate = mesh(G.plate); head.add(plate); }
  let core = null;
  if (G.core) { core = mesh(G.core, coreMat); torso.add(core); }
  const mkArm = (s) => {
    const sh = new THREE.Group(); sh.position.set(s * (d.W / 2 + d.armW / 2), d.T * 0.9, 0); torso.add(sh);
    sh.add(mesh(G.upper));
    const el = new THREE.Group(); el.position.y = -d.upper; sh.add(el);
    el.add(mesh(G.fore));
    return { sh, el };
  };
  const mkLeg = (s) => {
    const hp = new THREE.Group(); hp.position.set(s * d.W * 0.26, 0, 0); hips.add(hp);
    hp.add(mesh(G.thigh));
    const kn = new THREE.Group(); kn.position.y = -d.thigh; hp.add(kn);
    kn.add(mesh(G.shin));
    return { hp, kn };
  };
  const armL = mkArm(1), armR = mkArm(-1), legL = mkLeg(1), legR = mkLeg(-1);
  const parts = { root, hips, torso, neck, head, nape, plate, core, armL, armR, legL, legR };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const spheres = [
    { part: head, offset: V(0, d.S * 0.18, -d.S * 0.52), r: d.S * 0.46, kind: 'nape' },
    { part: head, offset: V(0, d.S * 0.6, d.S * 0.12), r: d.S * 0.52, kind: 'body' },
    { part: torso, offset: V(0, d.T * 0.72, 0), r: d.W * 0.56, kind: 'body' },
    { part: torso, offset: V(0, d.T * 0.25, 0), r: d.W * 0.5, kind: 'body' },
    { part: legL.hp, offset: V(0, -d.thigh * 0.5, 0), r: d.legW * 0.9, kind: 'body' },
    { part: legR.hp, offset: V(0, -d.thigh * 0.5, 0), r: d.legW * 0.9, kind: 'body' },
    { part: legL.kn, offset: V(0, -d.shin * 0.4, 0), r: d.legW * 0.8, kind: 'body' },
    { part: legR.kn, offset: V(0, -d.shin * 0.4, 0), r: d.legW * 0.8, kind: 'body' },
    { part: legL.kn, offset: V(0, -d.shin * 0.85, d.legW * 0.2), r: d.legW * 0.85, kind: 'ankle', name: 'footL' },
    { part: legR.kn, offset: V(0, -d.shin * 0.85, d.legW * 0.2), r: d.legW * 0.85, kind: 'ankle', name: 'footR' },
    { part: armL.sh, offset: V(0, -d.upper * 0.5, 0), r: d.armW * 0.9, kind: 'body' },
    { part: armR.sh, offset: V(0, -d.upper * 0.5, 0), r: d.armW * 0.9, kind: 'body' },
    { part: armL.el, offset: V(0, -d.lower * 0.5, 0), r: d.armW * 0.9, kind: 'body' },
    { part: armR.el, offset: V(0, -d.lower * 0.5, 0), r: d.armW * 0.9, kind: 'body' },
    { part: armL.el, offset: V(0, -d.lower - d.hand * 0.5, 0), r: d.armW * 1.15, kind: 'body', name: 'handL' },
    { part: armR.el, offset: V(0, -d.lower - d.hand * 0.5, 0), r: d.armW * 1.15, kind: 'body', name: 'handR' },
  ];
  if (def.core) spheres.push({ part: torso, offset: V(0, d.T * 0.55, d.D * 0.55), r: d.W * 0.24, kind: 'core' });
  for (const s of spheres) s.pos = new THREE.Vector3();
  return { parts, spheres, dims: d };
}
