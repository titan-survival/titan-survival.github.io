import * as THREE from 'three';
import { BoxBuilder } from '../core/utils.js';

let sharedMat = null;
export function charMaterial() {
  if (!sharedMat) sharedMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  return sharedMat;
}

function part(builderFn, castShadow = true) {
  const bb = new BoxBuilder();
  builderFn(bb);
  const m = new THREE.Mesh(bb.toGeometry(), charMaterial());
  m.castShadow = castShadow;
  return m;
}

/**
 * Blocky humanoid. Root at feet, facing +Z.
 */
export function createCharacter(o = {}) {
  const skin = o.skin ?? 0xd9a77e, shirt = o.shirt ?? 0x4a5a3a, pants = o.pants ?? 0x3a3530,
    hair = o.hair ?? 0x3a2416, boots = o.boots ?? 0x2a1e16, jacket = o.jacket ?? shirt;
  const root = new THREE.Group();
  const hips = new THREE.Group(); hips.position.y = 0.85; root.add(hips);
  const body = new THREE.Group(); hips.add(body);
  body.add(part((b) => {
    b.box(0, 0, 0, 0.6, 0.7, 0.34, jacket, { jitter: 0 });
    b.box(0, 0.0, 0.0, 0.62, 0.1, 0.36, 0x2a2018, { jitter: 0 }); // belt
    if (o.straps) {
      b.box(-0.15, 0.1, 0.175, 0.08, 0.6, 0.02, 0x5a3a22, { jitter: 0 });
      b.box(0.15, 0.1, 0.175, 0.08, 0.6, 0.02, 0x5a3a22, { jitter: 0 });
      b.box(0, 0.45, 0.176, 0.3, 0.06, 0.02, 0x5a3a22, { jitter: 0 });
    }
    if (o.emblem) b.box(0.16, 0.48, 0.175, 0.1, 0.1, 0.02, o.emblem, { jitter: 0 });
  }));
  const neck = new THREE.Group(); neck.position.y = 0.7; body.add(neck);
  const head = part((b) => {
    b.box(0, 0, 0, 0.46, 0.46, 0.46, skin, { jitter: 0 });
    b.box(0, 0.36, -0.03, 0.5, 0.14, 0.5, hair, { jitter: 0 });
    b.box(0, 0.12, -0.22, 0.5, 0.32, 0.08, hair, { jitter: 0 });
    b.box(-0.1, 0.2, 0.231, 0.08, 0.06, 0.02, 0x1a1a24, { jitter: 0, ao: false });
    b.box(0.1, 0.2, 0.231, 0.08, 0.06, 0.02, 0x1a1a24, { jitter: 0, ao: false });
    if (o.helmet) b.box(0, 0.3, 0, 0.52, 0.2, 0.52, o.helmet, { jitter: 0 });
  });
  neck.add(head);
  const mkArm = (side) => {
    const g = new THREE.Group();
    g.position.set(side * 0.41, 0.66, 0);
    g.add(part((b) => {
      b.box(0, -0.7, 0, 0.22, 0.7, 0.24, jacket, { jitter: 0 });
      b.box(0, -0.7, 0, 0.23, 0.18, 0.25, skin, { jitter: 0 });
    }));
    body.add(g);
    return g;
  };
  const armL = mkArm(1), armR = mkArm(-1);
  const mkLeg = (side) => {
    const g = new THREE.Group();
    g.position.set(side * 0.15, 0, 0);
    g.add(part((b) => {
      b.box(0, -0.85, 0, 0.27, 0.85, 0.29, pants, { jitter: 0 });
      b.box(0, -0.85, 0.02, 0.29, 0.25, 0.33, boots, { jitter: 0 });
    }));
    hips.add(g);
    return g;
  };
  const legL = mkLeg(1), legR = mkLeg(-1);

  const parts = { root, hips, body, neck, head, armL, armR, legL, legR };

  if (o.gear) {
    body.add(part((b) => {
      b.box(-0.38, -0.05, -0.02, 0.14, 0.22, 0.42, 0x6a6e72, { jitter: 0 });
      b.box(0.38, -0.05, -0.02, 0.14, 0.22, 0.42, 0x6a6e72, { jitter: 0 });
      b.box(-0.38, 0.02, 0.2, 0.1, 0.1, 0.06, 0xb08a3a, { jitter: 0 });
      b.box(0.38, 0.02, 0.2, 0.1, 0.1, 0.06, 0xb08a3a, { jitter: 0 });
      b.box(0, 0.25, -0.2, 0.3, 0.35, 0.1, 0x4a4e52, { jitter: 0 });
    }));
  }
  if (o.cape) {
    const cape = new THREE.Group();
    cape.position.set(0, 0.68, -0.19);
    cape.add(part((b) => {
      b.box(0, -0.95, 0, 0.62, 0.95, 0.05, o.cape, { jitter: 0, ao: false });
      b.box(0.12, -0.6, -0.03, 0.18, 0.18, 0.01, 0xd8c890, { jitter: 0, ao: false });
    }));
    body.add(cape);
    parts.cape = cape;
  }
  // weapon holder on right hand
  const hand = new THREE.Group();
  hand.position.set(0, -0.62, 0.05);
  armR.add(hand);
  parts.hand = hand;
  const offhand = new THREE.Group();
  offhand.position.set(0.14, -0.4, 0);
  armL.add(offhand);
  parts.offhand = offhand;
  return parts;
}

const weaponCache = new Map();
export function weaponMesh(kind, color = 0xc8ccd2) {
  const k = kind + color;
  if (!weaponCache.has(k)) {
    const bb = new BoxBuilder();
    if (kind === 'sword') {
      bb.box(0, -0.05, 0, 0.06, 0.1, 0.06, 0x3a2a1a, { jitter: 0 });
      bb.box(0, -0.06, 0.08, 0.26, 0.06, 0.06, 0x8a7a50, { jitter: 0 });
      bb.box(0, -0.04, 0.68, 0.05, 0.08, 1.1, color, { jitter: 0, ao: false });
    } else if (kind === 'axe') {
      bb.box(0, -0.04, 0.35, 0.06, 0.06, 0.85, 0x6a4a2a, { jitter: 0 });
      bb.box(0, -0.04, 0.72, 0.06, 0.32, 0.22, color, { jitter: 0 });
    } else if (kind === 'pick') {
      bb.box(0, -0.04, 0.35, 0.06, 0.06, 0.85, 0x6a4a2a, { jitter: 0 });
      bb.box(0, -0.04, 0.75, 0.06, 0.5, 0.1, color, { jitter: 0 });
    } else if (kind === 'shield') {
      bb.box(0.04, -0.35, 0, 0.06, 0.7, 0.55, color, { jitter: 0 });
      bb.box(0.08, -0.1, 0, 0.02, 0.2, 0.2, 0xb08a3a, { jitter: 0 });
    } else if (kind === 'lance') {
      bb.box(0, -0.04, 0.3, 0.07, 0.07, 1.1, 0x5a5e62, { jitter: 0 });
      bb.box(0, -0.06, 0.9, 0.12, 0.12, 0.25, 0xb03a2a, { jitter: 0 });
    } else {
      bb.box(0, -0.08, 0.05, 0.16, 0.16, 0.16, color, { jitter: 0 });
    }
    weaponCache.set(k, bb.toGeometry());
  }
  const m = new THREE.Mesh(weaponCache.get(k), charMaterial());
  m.castShadow = true;
  return m;
}
