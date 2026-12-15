import * as THREE from 'three';
import { clamp, damp, angleDiff } from '../core/utils.js';
import { createCharacter, weaponMesh } from './CharacterModel.js';
import { Grapple } from './Grapple.js';
import { ITEMS } from '../inventory/Items.js';
import { NODE_TYPES } from '../world/Vegetation.js';
import { WATER_Y, HAVEN } from '../world/Locations.js';
import { BoxBuilder } from '../core/utils.js';
import { charMaterial } from './CharacterModel.js';

const GRAVITY = 26;
const STEP = 1.05;
const R = 0.34;
const HEIGHT = 1.8;

export class Player {
  constructor(game) {
    this.game = game;
    this.position = new THREE.Vector3(0, HAVEN.ground, HAVEN.z + 20);
    this.velocity = new THREE.Vector3();
    this.facing = Math.PI;
    this.grounded = false;
    this.swimming = false;
    this.onLadder = false;
    this.sprinting = false;
    this.blocking = false;
    this.dead = false;
    this.maxHealth = 100; this.health = 100;
    this.maxStamina = 100; this.stamina = 100;
    this.staminaDelay = 0;
    this.lastHurt = -100;
    this.invuln = 0;
    this.stepOffset = 0;
    this.attack = { active: false, t: 0, dur: 0.42, combo: 0, hitDone: false, queued: false };
    this.anim = { phase: 0, useT: 0, landT: 0 };
    this.harvestCD = 0;
    this.footDist = 0;
    this.noiseT = 0;
    this.spawnPoint = new THREE.Vector3(0, HAVEN.ground, HAVEN.z + 20);
    this.forward = new THREE.Vector3(0, 0, -1);

    this.model = createCharacter({ shirt: 0x3e4a34, jacket: 0x5a4632, pants: 0x3a3a3e, hair: 0x2a1c12, gear: true, cape: 0x2a6a66, straps: true, emblem: 0xc8a040 });
    game.scene.add(this.model.root);
    this.armorMeshes = [];
    this.grapple = new Grapple(game, this);
    this.boxes = [];
    this.terrainBoxes = [];
    for (let i = 0; i < 64; i++) this.terrainBoxes.push({ minX: 0, minY: -30, minZ: 0, maxX: 0, maxY: 0, maxZ: 0, solid: true, type: 'terrain' });
  }

  get underground() { return this.position.y < -50; }

  recalcMax() {
    const pr = this.game.progression;
    this.maxHealth = 100 + (pr.level - 1) * 5 + pr.perks.survival * 10;
    this.maxStamina = 100 + (pr.level - 1) * 4;
    this.health = Math.min(this.health, this.maxHealth);
  }

  useStamina(n) {
    if (this.stamina < n) return false;
    this.stamina -= n;
    this.staminaDelay = 0.9;
    return true;
  }

  teleport(x, y, z) {
    this.position.set(x, y, z);
    this.velocity.set(0, 0, 0);
    this.grapple.release(true);
    this.game.cameraRig.snap();
  }

  refreshEquipment() {
    const inv = this.game.inventory;
    const parts = this.model;
    parts.hand.clear();
    parts.offhand.clear();
    const held = inv.heldId();
    if (held) {
      const d = ITEMS[held];
      let mesh;
      if (d.weapon) mesh = weaponMesh(d.weapon.kind, d.weapon.color);
      else if (d.throwable === 'lance') mesh = weaponMesh('lance');
      else mesh = weaponMesh('item', d.color);
      parts.hand.add(mesh);
    }
    const off = inv.equipment.offhand;
    if (off) parts.offhand.add(weaponMesh('shield', ITEMS[off.id].color));
    for (const m of this.armorMeshes) m.parent?.remove(m);
    this.armorMeshes = [];
    const addArmor = (slot, parent, build) => {
      const e = inv.equipment[slot];
      if (!e) return;
      const bb = new BoxBuilder();
      build(bb, ITEMS[e.id].color);
      const m = new THREE.Mesh(bb.toGeometry(), charMaterial());
      m.castShadow = true;
      parent.add(m);
      this.armorMeshes.push(m);
    };
    addArmor('head', parts.head, (b, c) => { b.box(0, 0.28, 0, 0.54, 0.24, 0.54, c, { jitter: 0 }); b.box(0, 0.1, -0.2, 0.54, 0.3, 0.14, c, { jitter: 0 }); });
    addArmor('body', parts.body, (b, c) => { b.box(0, 0.15, 0.02, 0.64, 0.5, 0.38, c, { jitter: 0 }); b.box(-0.4, 0.5, 0, 0.3, 0.16, 0.3, c, { jitter: 0 }); b.box(0.4, 0.5, 0, 0.3, 0.16, 0.3, c, { jitter: 0 }); });
    addArmor('legs', parts.legL, (b, c) => b.box(0, -0.85, 0.02, 0.31, 0.3, 0.35, c, { jitter: 0 }));
    addArmor('legs', parts.legR, (b, c) => b.box(0, -0.85, 0.02, 0.31, 0.3, 0.35, c, { jitter: 0 }));
  }

  // ---------------- physics ----------------
  gatherBoxes(range) {
    const p = this.position;
    const col = this.game.world.collision;
    col.query(p.x - range, p.z - range, p.x + range, p.z + range, this.boxes);
    // terrain columns
    const gen = this.game.world.gen;
    let n = 0;
    const x0 = Math.floor((p.x - range + 320) / 2), x1 = Math.floor((p.x + range + 320) / 2);
    const z0 = Math.floor((p.z - range + 320) / 2), z1 = Math.floor((p.z + range + 320) / 2);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      if (n >= this.terrainBoxes.length) this.terrainBoxes.push({ minY: -30, solid: true, type: 'terrain' });
      const b = this.terrainBoxes[n++];
      b.minX = i * 2 - 320; b.maxX = b.minX + 2; b.minZ = j * 2 - 320; b.maxZ = b.minZ + 2;
      b.maxY = gen.getHeight(b.minX + 1, b.minZ + 1);
      this.boxes.push(b);
    }
  }
  overlaps(b, x, y, z) {
    return x + R > b.minX && x - R < b.maxX && z + R > b.minZ && z - R < b.maxZ && y + HEIGHT > b.minY && y < b.maxY;
  }
  blockedAt(x, y, z) {
    for (const b of this.boxes) if (b.solid && this.overlaps(b, x, y, z)) return true;
    return false;
  }
  moveAxis(axis, d) {
    const p = this.position;
    p[axis] += d;
    for (const b of this.boxes) {
      if (!b.solid || !this.overlaps(b, p.x, p.y, p.z)) continue;
      if (axis === 'y') {
        if (d < 0) {
          const impact = -this.velocity.y;
          p.y = b.maxY;
          if (!this.grounded && impact > 21 && !this.swimming) {
            this.damage((impact - 21) * 3.2, { type: 'fall', silent: false });
          }
          if (!this.grounded && impact > 8) { this.anim.landT = 0.25; this.game.audio.footstep(this.surfaceType(), true); }
          this.grounded = true;
          this.velocity.y = 0;
        } else {
          p.y = b.minY - HEIGHT - 0.001;
          if (this.velocity.y > 0) this.velocity.y = 0;
        }
      } else {
        const stepH = b.maxY - p.y;
        if (stepH > 0 && stepH <= STEP && (this.grounded || this.swimming) && !this.blockedAt(p.x, b.maxY + 0.01, p.z)) {
          p.y = b.maxY + 0.001;
          this.stepOffset += stepH;
        } else {
          const A = axis === 'x' ? 'X' : 'Z';
          p[axis] = d > 0 ? b['min' + A] - R - 0.001 : b['max' + A] + R + 0.001;
          if (this.grapple.attached) this.velocity[axis] *= -0.15;
          else this.velocity[axis] = 0;
        }
      }
    }
  }

  surfaceType() {
    if (this.swimming) return 'water';
    const b = this.game.world.gen.getBiome(this.position.x, this.position.z);
    const ground = this.game.world.getHeight(this.position.x, this.position.z);
    if (this.position.y > ground + 0.3) return 'wood';
    if (b === 3 || b === 4 || b === 6 || b === 7 || b === 9) return 'stone';
    if (b === 2 || b === 8) return 'sand';
    return 'grass';
  }

  // ---------------- update ----------------
  update(dt, input, camRig) {
    const g = this.game;
    if (this.dead) { this.animateDeath(dt); return; }
    this.invuln = Math.max(0, this.invuln - dt);
    this.harvestCD = Math.max(0, this.harvestCD - dt);
    const camYaw = camRig.yaw;
    const fwd = new THREE.Vector3(Math.sin(camYaw), 0, Math.cos(camYaw));
    const right = new THREE.Vector3(-Math.cos(camYaw), 0, Math.sin(camYaw));
    this.forward.copy(fwd);

    const uiOpen = g.ui.blocksInput();
    const kf = uiOpen ? 0 : (input.isDown('KeyW') ? 1 : 0) - (input.isDown('KeyS') ? 1 : 0);
    const kr = uiOpen ? 0 : (input.isDown('KeyD') ? 1 : 0) - (input.isDown('KeyA') ? 1 : 0);
    const wish = new THREE.Vector3().addScaledVector(fwd, kf).addScaledVector(right, kr);
    const moving = wish.lengthSq() > 0;
    if (moving) wish.normalize();

    // environment state
    const p = this.position;
    const ground = g.world.getHeight(p.x, p.z);
    const waterHere = ground < WATER_Y && !this.underground;
    this.swimming = waterHere && p.y < WATER_Y - 1.0 && !this.grapple.attached;

    // ladder check
    this.gatherBoxes(2.5 + this.velocity.length() * dt);
    let ladder = null;
    for (const b of this.boxes) if (b.type === 'ladder' && this.overlaps(b, p.x, p.y, p.z)) { ladder = b; break; }
    this.onLadder = !!ladder && !this.grapple.attached && (kf !== 0 || (this.onLadder && !this.grounded));

    this.blocking = !uiOpen && input.mouse(2) && !!g.inventory.equipment.offhand && !this.grapple.attached && !this.swimming;
    const mob = 1 + g.progression.perks.mobility * 0.03;
    this.sprinting = !uiOpen && input.isDown('ShiftLeft') && moving && kf >= 0 && this.grounded && !this.blocking && this.stamina > 1 && !this.swimming;
    let speed = (this.sprinting ? 9.2 : 5.4) * mob;
    if (this.blocking) speed *= 0.45;
    if (this.attack.active && this.grounded) speed *= 0.55;
    if (this.swimming) speed = 3.4;

    if (this.sprinting) { this.stamina -= 13 * dt; this.staminaDelay = 0.6; }
    if (this.staminaDelay > 0) this.staminaDelay -= dt;
    else {
      let regen = 24 * (g.survival.tonic > 0 ? 2 : 1) * (g.survival.hunger < 15 || g.survival.thirst < 15 ? 0.5 : 1);
      if (this.grapple.attached) regen *= 0.25;
      this.stamina = Math.min(this.maxStamina, this.stamina + regen * dt);
    }
    this.stamina = Math.max(0, this.stamina);

    const v = this.velocity;
    if (this.onLadder) {
      v.set(0, kf * 4.5, 0);
      if (kf > 0 && p.y + 0.2 > ladder.maxY - 0.6) v.addScaledVector(fwd, 3).setY(4);
      if (!uiOpen && input.wasPressed('Space')) { v.addScaledVector(fwd, -4); v.y = 5; this.onLadder = false; }
    } else if (this.swimming) {
      v.x = damp(v.x, wish.x * speed, 6, dt);
      v.z = damp(v.z, wish.z * speed, 6, dt);
      const targetY = WATER_Y - 1.35;
      const up = !uiOpen && input.isDown('Space') ? 3 : 0;
      v.y = damp(v.y, (targetY - p.y) * 3 + up, 4, dt);
    } else if (this.grapple.attached) {
      v.y -= GRAVITY * dt;
      v.addScaledVector(wish, 14 * dt);
      v.multiplyScalar(1 - 0.08 * dt);
    } else {
      v.y -= GRAVITY * dt;
      if (this.grounded) {
        v.x = damp(v.x, wish.x * speed, 14, dt);
        v.z = damp(v.z, wish.z * speed, 14, dt);
        if (!uiOpen && input.wasPressed('Space') && this.useStamina(5)) {
          v.y = 9.6;
          this.grounded = false;
          g.audio.play('jump');
        }
      } else {
        // air control preserving momentum
        const hs = Math.hypot(v.x, v.z);
        const target = wish.clone().multiplyScalar(Math.max(speed, hs));
        v.x = damp(v.x, moving ? target.x : v.x * 0.995, moving ? 2.2 : 0.3, dt);
        v.z = damp(v.z, moving ? target.z : v.z * 0.995, moving ? 2.2 : 0.3, dt);
      }
    }
    v.y = Math.max(v.y, -55);

    this.grapple.update(dt, input, uiOpen);

    // integrate with collision
    const disp = v.length() * dt;
    const steps = Math.max(1, Math.ceil(disp / 0.3));
    const sdt = dt / steps;
    this.grounded = false;
    for (let s = 0; s < steps; s++) {
      this.moveAxis('x', v.x * sdt);
      this.moveAxis('z', v.z * sdt);
      this.moveAxis('y', v.y * sdt);
    }
    // world bounds
    p.x = clamp(p.x, -300, 300); p.z = clamp(p.z, -300, 300);
    if (p.y < -150 || (!this.underground && p.y < ground - 4)) p.y = ground + 1;

    this.stepOffset = damp(this.stepOffset, 0, 12, dt);

    // facing
    const hv = Math.hypot(v.x, v.z);
    let targetFacing = this.facing;
    if (camRig.firstPerson || this.attack.active || this.blocking || g.building.active) targetFacing = camYaw;
    else if (this.grapple.attached && hv > 2) targetFacing = Math.atan2(v.x, v.z);
    else if (moving) targetFacing = Math.atan2(wish.x, wish.z);
    this.facing += angleDiff(this.facing, targetFacing) * Math.min(1, dt * 12);

    // footsteps & noise
    if (this.grounded && hv > 1) {
      this.footDist += hv * dt;
      if (this.footDist > (this.sprinting ? 2.6 : 2.0)) { this.footDist = 0; g.audio.footstep(this.surfaceType(), this.sprinting); }
    }
    this.noiseT -= dt;
    if (this.sprinting && this.noiseT <= 0) { this.noiseT = 1; g.creatures.noise(p, 22); }
    if (this.swimming && hv > 1 && this.noiseT <= 0) { this.noiseT = 0.7; g.audio.play('splash'); }

    this.animate(dt, hv, moving);
  }

  // ---------------- interaction & harvesting ----------------
  findTarget() {
    const g = this.game;
    const chest = this.position.clone(); chest.y += 1;
    const node = g.world.vegetation.findNode(this.position, this.forward);
    const it = g.interactions.findBest(chest, this.forward);
    let best = null;
    if (node && it) {
      const dn = Math.hypot(node.x - this.position.x, node.z - this.position.z);
      const di = Math.hypot(it.x - chest.x, it.z - chest.z);
      best = di < dn + 0.5 ? { it } : { node };
    } else if (node) best = { node };
    else if (it) best = { it };
    if (!best && !this.swimming && !this.underground && g.world.gen.nearWater(this.position.x, this.position.z, 2.2)) best = { water: true };
    return best;
  }
  targetLabel(t) {
    if (!t) return null;
    if (t.it) return t.it.label;
    if (t.water) return 'Drink water' + (this.game.inventory.has('empty_flask') ? ' & fill flasks' : '');
    if (t.node) {
      const def = NODE_TYPES[t.node.type];
      const need = def.needsTool && this.game.inventory.bestTool('pick') < 2;
      return need ? `${def.label} (needs a pickaxe)` : def.label;
    }
    return null;
  }
  interact(t) {
    const g = this.game;
    if (!t) return;
    if (t.it) { t.it.onInteract(g); g.events.emit('interact', { tag: t.it.tag, it: t.it }); return; }
    if (t.water) { g.survival.drinkWater(); return; }
    if (t.node) this.harvest(t.node);
  }
  harvest(node, fromAttack = false) {
    const g = this.game;
    if (this.harvestCD > 0) return false;
    const def = NODE_TYPES[node.type];
    let power = 1;
    if (def.kind === 'tree') power = g.inventory.bestTool('axe');
    else if (def.kind === 'rock') power = g.inventory.bestTool('pick');
    else power = 99;
    if (def.needsTool && power < 2) { g.ui.toast('You need a pickaxe to mine this.', 'warn'); this.harvestCD = 0.6; return false; }
    if (def.kind !== 'plant' && !this.useStamina(3)) { g.ui.toast('Too exhausted.', 'warn'); return false; }
    power *= 1 + g.progression.perks.crafting * 0.25;
    this.harvestCD = fromAttack ? 0.3 : 0.42;
    this.anim.useT = 0.4;
    const res = g.world.vegetation.harvest(node, power);
    if (!res) return false;
    const hitPos = new THREE.Vector3(node.x, node.y + (def.kind === 'tree' ? 1.4 : 0.6), node.z);
    g.effects.burst(hitPos, def.kind === 'tree' ? 'wood' : def.kind === 'rock' ? 'stone' : 'leaf', 8);
    g.audio.play(def.kind === 'tree' ? 'chop' : def.kind === 'rock' ? 'mine' : 'pluck');
    if (res.done) {
      const got = [];
      const bonus = g.progression.perks.crafting * 0.15;
      for (const [id, a, b] of def.yield) {
        let q = a + Math.floor(Math.random() * (b - a + 1));
        if (q > 0 && Math.random() < bonus) q++;
        if (q > 0) { g.inventory.add(id, q); got.push([id, q]); }
      }
      if (got.length) g.ui.lootToast(got);
      if (def.kind === 'tree') { g.audio.play('treefall'); g.effects.burst(hitPos.clone().setY(node.y + 5), 'leaf', 25); }
      g.progression.addXP(def.kind === 'plant' ? 2 : 5, 'Gathering');
    }
    g.events.emit('harvest', { type: node.type, kind: def.kind, done: res.done });
    return true;
  }

  // ---------------- damage ----------------
  damage(amount, opts = {}) {
    const g = this.game;
    if (this.dead || g.godMode) return;
    if (!opts.silent && this.invuln > 0) return;
    let amt = amount;
    if (!opts.silent) {
      const armor = g.inventory.armor();
      amt *= 1 - armor / (armor + 60);
      if (this.blocking && opts.from) {
        const dx = opts.from.x - this.position.x, dz = opts.from.z - this.position.z;
        const facing = (dx * Math.sin(this.facing) + dz * Math.cos(this.facing)) / (Math.hypot(dx, dz) || 1);
        if (facing > 0.2) {
          const sh = ITEMS[g.inventory.equipment.offhand.id];
          amt *= 1 - sh.block;
          this.stamina = Math.max(0, this.stamina - amount * 0.4);
          g.audio.play('block');
          g.effects.burst(this.position.clone().setY(this.position.y + 1.2), 'spark', 10);
        }
      }
      this.invuln = 0.4;
      g.audio.play('hurt');
      g.cameraRig.addShake(Math.min(1, amount / 40));
      g.ui.hurtFlash(Math.min(1, amt / 40));
      if (opts.knock) this.velocity.add(opts.knock);
    }
    this.health -= amt;
    this.lastHurt = g.playTime;
    if (this.health <= 0) this.die(opts.type);
  }
  die(cause) {
    this.dead = true;
    this.health = 0;
    this.grapple.release(true);
    this.deathT = 0;
    this.game.audio.play('death');
    this.game.ui.showDeath(cause);
  }
  respawn() {
    const g = this.game;
    this.dead = false;
    this.health = this.maxHealth * 0.75;
    this.stamina = this.maxStamina;
    g.survival.hunger = Math.max(g.survival.hunger, 50);
    g.survival.thirst = Math.max(g.survival.thirst, 50);
    this.model.root.rotation.set(0, 0, 0);
    this.teleport(this.spawnPoint.x, this.spawnPoint.y + 0.5, this.spawnPoint.z);
    this.invuln = 3;
  }

  // ---------------- animation ----------------
  animate(dt, hv, moving) {
    const m = this.model, a = this.anim, g = this.game;
    m.root.position.set(this.position.x, this.position.y - this.stepOffset, this.position.z);
    m.root.rotation.y = this.facing;
    m.root.visible = !g.cameraRig.firstPerson;
    const t = g.playTime;
    let legL = 0, legR = 0, armL = 0, armR = 0, armLz = 0, armRz = 0, bodyX = 0, bob = 0, kneel = 0;
    if (this.onLadder) {
      a.phase += dt * 8 * Math.sign(this.velocity.y || 0.001);
      const s = Math.sin(a.phase);
      armL = -2.6 + s * 0.4; armR = -2.6 - s * 0.4; legL = -0.5 + s * 0.5; legR = -0.5 - s * 0.5;
    } else if (this.swimming) {
      a.phase += dt * 5;
      const s = Math.sin(a.phase);
      bodyX = 1.0; armL = -2.2 + s * 1.2; armR = -2.2 - s * 1.2; legL = s * 0.5; legR = -s * 0.5;
    } else if (this.grapple.attached || this.grapple.state === 'firing') {
      bodyX = 0.35; armL = -2.4; armR = -1.2; legL = 0.5; legR = -0.2; armLz = 0.3;
    } else if (!this.grounded) {
      armL = -2.2; armR = -2.2; armLz = 0.5; armRz = -0.5; legL = 0.6; legR = -0.4;
    } else if (hv > 0.5) {
      a.phase += dt * hv * 1.65;
      const s = Math.sin(a.phase);
      const amp = Math.min(1.1, 0.3 + hv * 0.09);
      legL = s * amp; legR = -s * amp; armL = -s * amp * 0.8; armR = s * amp * 0.8;
      bob = Math.abs(Math.cos(a.phase)) * 0.06 * amp;
      bodyX = this.sprinting ? 0.22 : 0.05;
    } else {
      armL = Math.sin(t * 1.5) * 0.04; armR = -armL;
    }
    if (a.landT > 0) { a.landT -= dt; kneel = a.landT * 1.2; }
    // overlays
    if (this.blocking) { armL = -1.4; armLz = -0.6; }
    if (this.attack.active) {
      const k = this.attack.t / this.attack.dur;
      const c = this.attack.combo;
      const sw = Math.sin(Math.min(1, k * 1.3) * Math.PI);
      if (c === 0) { armR = -1.6 - sw * 0.8; armRz = 1.2 - k * 2.6; }
      else if (c === 1) { armR = -3.0 + k * 3.4; armRz = -0.2; }
      else { armR = -1.5; armRz = -1.4 + k * 2.8; bodyX = 0.1; }
    } else if (a.useT > 0) {
      a.useT -= dt;
      const k = 1 - a.useT / 0.4;
      armR = -2.4 + Math.sin(k * Math.PI) * 1.8;
    }
    const L = 1 - Math.exp(-18 * dt);
    const lp = (o, prop, v) => { o.rotation[prop] += (v - o.rotation[prop]) * L; };
    lp(m.legL, 'x', legL); lp(m.legR, 'x', legR);
    lp(m.armL, 'x', armL); lp(m.armR, 'x', armR);
    lp(m.armL, 'z', armLz); lp(m.armR, 'z', armRz);
    lp(m.body, 'x', bodyX);
    m.hips.position.y = 0.85 + bob - kneel * 0.3;
    if (m.cape) {
      const flap = Math.min(1.3, 0.1 + Math.hypot(this.velocity.x, this.velocity.z) * 0.06 + Math.max(0, -this.velocity.y) * 0.03);
      lp(m.cape, 'x', flap + Math.sin(t * 6) * 0.05 * flap);
    }
  }
  animateDeath(dt) {
    this.deathT += dt;
    const m = this.model;
    m.root.rotation.x = Math.min(Math.PI / 2, this.deathT * 3);
    m.root.position.y = this.position.y + 0.2;
  }

  serialize() {
    return { pos: this.position.toArray(), health: this.health, stamina: this.stamina, facing: this.facing, spawn: this.spawnPoint.toArray() };
  }
  load(d) {
    if (!d) return;
    this.position.fromArray(d.pos);
    this.health = d.health ?? this.maxHealth;
    this.stamina = d.stamina ?? this.maxStamina;
    this.facing = d.facing ?? 0;
    if (d.spawn) this.spawnPoint.fromArray(d.spawn);
  }
}
