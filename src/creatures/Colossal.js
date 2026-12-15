import * as THREE from 'three';
import { buildColossalModel } from './ColossalTypes.js';
import { clamp, angleDiff, lerp } from '../core/utils.js';

const ATTACKS = {
  swipe: { dur: 1.7, hit: 0.6, mult: 1.0, knock: 14 },
  grab: { dur: 2.1, hit: 0.6, mult: 1.5, knock: 8 },
  stomp: { dur: 1.7, hit: 0.56, mult: 1.25, knock: 12 },
  smash: { dur: 2.3, hit: 0.6, mult: 1.4, knock: 16 },
  pounce: { dur: 1.9, hit: 0.72, mult: 1.15, knock: 14 },
  sweep: { dur: 2.4, hit: 0.56, mult: 1.1, knock: 22 },
  boulder: { dur: 2.4, hit: 0.6, mult: 1.0, knock: 10 },
  shockwave: { dur: 2.6, hit: 0.55, mult: 0.8, knock: 10 },
  swat: { dur: 1.5, hit: 0.62, mult: 0.75, knock: 18 },
  roar: { dur: 1.6, hit: 2, mult: 0, knock: 0 },
  exhale: { dur: 4.5, hit: 2, mult: 0, knock: 0 },
};

const _v = new THREE.Vector3();

export class Colossal {
  constructor(game, def, x, z, opts = {}) {
    this.game = game;
    this.def = def;
    const m = buildColossalModel(game, def);
    this.parts = m.parts; this.spheres = m.spheres; this.d = m.dims;
    for (const s of this.spheres) s.owner = this;
    this.root = m.parts.root;
    this.root.position.set(x, game.world.getHeight(x, z), z);
    game.scene.add(this.root);
    this.maxHp = def.hp * (opts.hpMult || 1);
    this.hp = this.maxHp;
    this.yaw = Math.random() * Math.PI * 2;
    this.home = new THREE.Vector3(x, 0, z);
    this.homeRadius = opts.homeRadius ?? 60;
    this.waypoint = this.home.clone();
    this.state = 'patrol';
    this.stateT = 0;
    this.idleT = 0;
    this.speed = 0;
    this.phase = Math.random() * 6;
    this.attack = null;
    this.attackCD = 2;
    this.lastSeen = new THREE.Vector3();
    this.loseT = 0;
    this.staggerAccum = 0;
    this.napePlate = def.napePlate || 0;
    this.dead = false;
    this.tag = opts.tag || null;
    this.persistent = !!opts.persistent;
    this.target = opts.target || null; // static siege target {pos, damage(n), alive}
    this.ignoreSafe = !!opts.ignoreSafe;
    this.voiceT = 4 + Math.random() * 10;
    this.lastHit = -100;
    this.attackCount = 0;
    this.phaseN = 1;
    this.coreOpen = false;
    this.lure = null;
    this.pose = { hipsY: 0, torsoX: def.hunch, torsoY: 0, headX: 0, headY: 0, shLx: 0, shLz: 0, shRx: 0, shRz: 0, elL: -0.3, elR: -0.3, hpL: 0, hpR: 0, knL: 0, knR: 0 };
    this.cur = { ...this.pose };
    this.prevStepSign = 0;
    this.updateSpheres();
  }

  get pos() { return this.root.position; }
  sphere(name) { return this.spheres.find((s) => s.name === name || s.kind === name); }
  forward() { return _v.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).clone(); }
  updateSpheres() {
    this.root.updateMatrixWorld(true);
    for (const s of this.spheres) s.pos.copy(s.offset).applyMatrix4(s.part.matrixWorld);
  }

  // ------------------------------------------------ perception & AI
  canSeePlayer(dist) {
    const g = this.game, p = g.player;
    if (p.dead || p.underground || g.combat.playerHidden() || g.isSafeZone(p.position)) return false;
    if (dist > this.def.sight * (g.isNight() ? 0.8 : 1)) return false;
    if (this.def.fov < -0.9 || dist < this.def.sight * 0.3) return true;
    const dx = p.position.x - this.pos.x, dz = p.position.z - this.pos.z;
    const dot = (dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw)) / (Math.hypot(dx, dz) || 1);
    return dot > this.def.fov;
  }
  setState(s) { this.state = s; this.stateT = 0; }
  alert() {
    if (this.state === 'chase' || this.state === 'attack' || this.state === 'alert' || this.state === 'stagger') return;
    this.setState('alert');
    this.startAttack('roar');
    this.game.audio.colossalRoar(this.pos, this.def);
    this.game.events.emit('colossal:alert', { c: this });
  }
  onNoise(pos, radius) {
    if (this.dead || this.state === 'chase' || this.state === 'attack' || this.state === 'alert' || this.state === 'stagger') return;
    const d = Math.hypot(pos.x - this.pos.x, pos.z - this.pos.z);
    if (d < radius * (1 + this.def.sight / 120)) { this.investigate(pos); }
  }
  lureTo(pos, time) {
    if (this.dead || this.state === 'attack' || this.target) return;
    const d = Math.hypot(pos.x - this.pos.x, pos.z - this.pos.z);
    if (d > 95) return;
    this.lure = { pos: pos.clone(), t: time };
    this.investigate(pos);
  }
  investigate(pos) { this.lastSeen.copy(pos); this.setState('investigate'); this.idleT = 0; }

  moveTo(tx, tz, speed, dt) {
    const p = this.pos;
    let dx = tx - p.x, dz = tz - p.z;
    const d = Math.hypot(dx, dz);
    const g = this.game;
    // steer around the walls of Haven
    if (!this.ignoreSafe) {
      const ahead = new THREE.Vector3(p.x + Math.sin(this.yaw) * 8, 0, p.z + Math.cos(this.yaw) * 8);
      if (g.isSafeZone(ahead, 14)) {
        const hx = ahead.x - 0, hz = ahead.z - 170;
        const hl = Math.hypot(hx, hz) || 1;
        dx = dx / (d || 1) + (hx / hl) * 2.5; dz = dz / (d || 1) + (hz / hl) * 2.5;
      }
    }
    const want = Math.atan2(dx, dz);
    const diff = angleDiff(this.yaw, want);
    this.yaw += clamp(diff, -this.def.turn * dt, this.def.turn * dt);
    const align = Math.cos(diff);
    const s = d < 1.5 ? 0 : speed * (align > 0.4 ? 1 : 0.25);
    p.x += Math.sin(this.yaw) * s * dt;
    p.z += Math.cos(this.yaw) * s * dt;
    if (!this.ignoreSafe && g.isSafeZone(p, 6)) {
      const hx = p.x, hz = p.z - 170, hl = Math.hypot(hx, hz) || 1;
      p.x += (hx / hl) * s * dt * 1.5; p.z += (hz / hl) * s * dt * 1.5;
    }
    this.speed = s;
    return d;
  }

  update(dt, distToPlayer, lod) {
    if (this.dead) { this.updateDeath(dt); return; }
    const g = this.game, def = this.def, p = g.player;
    this.stateT += dt;
    this.attackCD -= dt;
    if (this.lure) { this.lure.t -= dt; if (this.lure.t <= 0) this.lure = null; }
    const sees = this.canSeePlayer(distToPlayer);
    const hd = distToPlayer;
    const reach = this.d.H * 0.52 + 1;
    this.speed = 0;

    // regenerate when left alone
    if (g.playTime - this.lastHit > 8 && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + (def.boss ? 4 : 2) * dt);

    // boss phases & arena leash
    if (def.boss) this.bossLogic(dt, hd);

    switch (this.state) {
      case 'patrol': {
        if (def.breaker && this.stateT > 2) {
          const s = g.building.nearestStructure(this.pos, 35);
          if (s) { this.siege = s; this.setState('siege'); break; }
        }
        if (this.idleT > 0) { this.idleT -= dt; }
        else {
          const d = this.moveTo(this.waypoint.x, this.waypoint.z, def.walk, dt);
          if (d < 3 || this.stateT > 40) {
            this.idleT = 2 + Math.random() * 5;
            this.stateT = 0;
            for (let k = 0; k < 6; k++) {
              const a = Math.random() * Math.PI * 2, r = Math.random() * this.homeRadius;
              this.waypoint.set(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r);
              if (!g.isSafeZone(this.waypoint, 20)) break;
            }
          }
        }
        if (sees && !this.lure) this.alert();
        if (this.target) this.setState('chase');
        break;
      }
      case 'investigate': {
        const d = this.moveTo(this.lastSeen.x, this.lastSeen.z, def.walk * 1.4, dt);
        if (d < 4) { this.idleT += dt; if (this.idleT > 4 && !this.lure) this.setState('return'); }
        if (sees && (!this.lure || hd < 18)) this.alert();
        if (this.stateT > 45) this.setState('return');
        break;
      }
      case 'alert': {
        this.faceTowards(p.position, dt);
        if (!this.attack) this.setState('chase');
        break;
      }
      case 'chase': {
        if (this.target) {
          const t = this.target;
          if (!t.alive) { this.target = null; this.setState('return'); break; }
          const d = this.moveTo(t.pos.x, t.pos.z, def.run * 0.7, dt);
          if (sees && hd < reach && this.attackCD <= 0) this.chooseAttack(hd);
          else if (d < this.d.H * 0.45 + 3 && this.attackCD <= 0) this.startAttack(def.breaker ? 'smash' : 'swipe');
          break;
        }
        if (sees) { this.lastSeen.copy(p.position); this.loseT = 0; }
        else this.loseT += dt;
        if (this.loseT > 6) { this.investigate(this.lastSeen); break; }
        if (hd > this.d.H * 0.3) this.moveTo(this.lastSeen.x, this.lastSeen.z, def.run * (this.phaseN >= 3 ? 1.25 : 1) * (hd < reach ? 0.5 : 1), dt);
        else this.faceTowards(p.position, dt);
        if (hd < reach && this.attackCD <= 0) this.chooseAttack(hd);
        else if (def.id === 'hunter' && hd > 10 && hd < 28 && this.attackCD <= 0 && sees && Math.random() < dt * 0.6) this.startAttack('pounce');
        else if (def.boss && hd > 25 && hd < 90 && this.attackCD <= 0 && sees && Math.random() < dt * 0.5) this.startAttack('boulder');
        if (hd > def.sight * 2.6) this.setState('return');
        break;
      }
      case 'siege': {
        const s = this.siege;
        if (!s || s.destroyed) { this.siege = null; this.setState('patrol'); break; }
        const d = this.moveTo(s.x, s.z, def.walk * 1.3, dt);
        if (d < this.d.H * 0.4 + 2 && this.attackCD <= 0) this.startAttack('smash');
        if (sees && hd < reach * 1.5) this.alert();
        if (this.stateT > 60) this.setState('patrol');
        break;
      }
      case 'attack': break;
      case 'stagger': {
        if (this.stateT > 5.5) { this.setState('chase'); this.staggerAccum = 0; }
        break;
      }
      case 'return': {
        const d = this.moveTo(this.home.x, this.home.z, def.walk, dt);
        if (d < 6) this.setState('patrol');
        if (sees) this.alert();
        break;
      }
    }

    if (this.attack) this.updateAttack(dt, hd);

    // ground follow
    const gy = g.world.getHeight(this.pos.x, this.pos.z);
    this.pos.y += (gy - this.pos.y) * Math.min(1, dt * 5);
    this.root.rotation.y = this.yaw;

    // voice
    this.voiceT -= dt;
    if (this.voiceT <= 0 && hd < 160) { this.voiceT = 8 + Math.random() * 14; g.audio.colossalGroan(this.pos, def); }

    if (lod < 2) this.animate(dt, hd);
    else this.root.updateMatrixWorld(true);
    if (hd < 120) this.updateSpheres();
  }

  faceTowards(pos, dt) {
    const want = Math.atan2(pos.x - this.pos.x, pos.z - this.pos.z);
    this.yaw += clamp(angleDiff(this.yaw, want), -this.def.turn * dt, this.def.turn * dt);
  }

  chooseAttack(hd) {
    const p = this.game.player, def = this.def;
    let list = [...def.attacks];
    if (def.phase2 && this.phaseN >= 2) list.push(...def.phase2);
    const nape = this.sphere('nape');
    const nearNape = nape && p.position.distanceTo(nape.pos) < this.d.S * 2.2;
    if (nearNape && list.includes('swat')) { this.startAttack('swat'); return; }
    list = list.filter((a) => a !== 'swat' && a !== 'pounce' && a !== 'boulder');
    const low = p.position.y - this.pos.y < this.d.H * 0.35;
    if (!low) list = list.filter((a) => a !== 'grab' && a !== 'stomp' && a !== 'smash');
    if (hd > this.d.H * 0.4) list = list.filter((a) => a !== 'stomp');
    if (!list.length) list = ['swipe'];
    this.startAttack(list[Math.floor(Math.random() * list.length)]);
  }

  startAttack(name) {
    const A = ATTACKS[name];
    this.attack = { name, A, t: 0, hitDone: false, from: this.pos.clone() };
    if (name !== 'roar' && name !== 'exhale') {
      this.prevState = this.state === 'siege' ? 'siege' : 'chase';
      this.setState('attack');
      this.game.audio.colossalGrunt(this.pos, this.def);
    }
    if (name === 'pounce') {
      const p = this.game.player.position;
      this.attack.to = new THREE.Vector3(p.x, 0, p.z);
    }
  }

  updateAttack(dt, hd) {
    const at = this.attack, A = at.A;
    at.t += dt;
    const k = at.t / A.dur;
    const g = this.game, p = g.player;
    if (k < A.hit && at.name !== 'pounce' && at.name !== 'exhale') this.faceTowards(this.target && this.state !== 'siege' ? this.target.pos : this.siege && this.state === 'attack' && this.prevState === 'siege' ? new THREE.Vector3(this.siege.x, 0, this.siege.z) : p.position, dt * 0.8);
    if (at.name === 'pounce') {
      const s = clamp((k - 0.3) / 0.42, 0, 1);
      if (s > 0 && s < 1) {
        this.pos.x = lerp(at.from.x, at.to.x, s);
        this.pos.z = lerp(at.from.z, at.to.z, s);
        this.root.position.y += Math.sin(s * Math.PI) * 6 * dt * 4;
      }
    }
    if (!at.hitDone && k >= A.hit) { at.hitDone = true; this.resolveHit(at.name); }
    if (k >= 1) {
      this.attack = null;
      if (at.name === 'exhale') { this.coreOpen = false; }
      if (this.state === 'attack') this.setState(this.prevState || 'chase');
      this.attackCD = (this.def.boss ? 1.2 : 1.8) + Math.random() * 1.2;
      if (this.def.boss && at.name !== 'roar' && at.name !== 'exhale') {
        this.attackCount++;
        if (this.attackCount % 3 === 0) { this.startAttack('exhale'); this.coreOpen = true; this.setState('attack'); this.prevState = 'chase'; g.audio.colossalRoar(this.pos, this.def); g.ui.toast('The Progenitor exhales — its core is exposed!', 'warn'); }
      }
    }
  }

  resolveHit(name) {
    const g = this.game, p = g.player, def = this.def, d = this.d;
    const fwd = this.forward();
    const ground = this.pos.y;
    let point, r, yMax = 3;
    switch (name) {
      case 'swipe': point = this.pos.clone().addScaledVector(fwd, d.H * 0.36); r = d.H * 0.3; yMax = d.H * 0.75; break;
      case 'sweep': point = this.pos.clone().addScaledVector(fwd, d.H * 0.32); r = d.H * 0.36; yMax = d.H * 0.45; break;
      case 'grab': point = this.pos.clone().addScaledVector(fwd, d.H * 0.38); r = d.H * 0.24; yMax = d.H * 0.45; break;
      case 'stomp': point = this.sphere('footR').pos.clone(); r = d.H * 0.24; yMax = 3.5; break;
      case 'smash': point = this.pos.clone().addScaledVector(fwd, d.H * 0.4); r = d.H * 0.28; yMax = d.H * 0.5; break;
      case 'pounce': point = this.pos.clone().addScaledVector(fwd, 2); r = 6; yMax = 5; break;
      case 'swat': point = this.sphere('nape').pos.clone(); r = d.S * 1.6; yMax = -1; break;
      case 'shockwave': {
        g.creatures.addShockwave(this.pos.clone(), 48, 2.4, def.dmg * 0.8);
        g.cameraRig.addShake(0.8);
        g.audio.explosion(this.pos, 1.4);
        return;
      }
      case 'boulder': {
        const from = this.sphere('handR').pos.clone();
        g.creatures.throwBoulder(from, p.position.clone().addScaledVector(p.velocity, 0.8), def.dmg);
        return;
      }
      default: return;
    }
    const dmg = def.dmg * ATTACKS[name].mult * (g.isNight() ? 1.1 : 1);
    const chest = p.position.clone(); chest.y += 1;
    let inZone;
    if (yMax < 0) inZone = chest.distanceTo(point) < r;
    else {
      if (name !== 'stomp') point.y = ground + 1;
      const hd = Math.hypot(chest.x - point.x, chest.z - point.z);
      inZone = hd < r && p.position.y >= ground - 2 && p.position.y <= ground + yMax;
    }
    if (!p.dead && inZone) {
      const kn = chest.clone().sub(this.pos).setY(0).normalize().multiplyScalar(ATTACKS[name].knock);
      kn.y = name === 'swat' ? 4 : 7;
      p.grapple.release(true);
      p.damage(dmg, { from: this.pos, knock: kn, type: 'colossal' });
    }
    if (point.y - ground < 4) {
      g.effects.burst(point.clone().setY(ground + 0.5), 'dust', 18, 1.2, d.H / 12);
      const dist = point.distanceTo(p.position);
      g.cameraRig.addShake(clamp(1 - dist / 50, 0, 1) * 0.6 * (d.H / 14));
      g.audio.colossalImpact(point, def);
    }
    g.building.damageSphere(point, r + 1.5, def.structDmg);
    if (this.target && this.target.alive && point.distanceTo(this.target.pos) < r + 8) this.target.damage(def.structDmg * 0.25);
  }

  // ------------------------------------------------ damage
  takeDamage(amount, kind, point, opts = {}) {
    if (this.dead) return 0;
    const g = this.game, def = this.def;
    let dmg = 0;
    let label = '';
    if (opts.explosive) {
      dmg = amount;
      if (this.napePlate > 0 && point && point.distanceTo(this.sphere('nape').pos) < 8) this.breakPlate();
    } else if (kind === 'nape') {
      if (this.napePlate > 0) {
        this.napePlate -= amount;
        dmg = amount * 0.1;
        label = 'ARMOR';
        g.effects.burst(point, 'spark', 16);
        g.audio.play('hitArmor');
        if (this.napePlate <= 0) this.breakPlate();
      } else {
        dmg = amount * 4;
        label = 'WEAK POINT';
        g.events.emit('nape', { c: this });
        g.effects.burst(point, 'steam', 22, 0.6, 1.4);
        g.audio.play('critical');
        g.hitStop(0.06);
      }
    } else if (kind === 'core') {
      dmg = amount * (this.coreOpen ? 3.2 : 0.3);
      label = this.coreOpen ? 'CORE' : '';
      g.effects.burst(point, 'pulse', 16);
      g.audio.play(this.coreOpen ? 'critical' : 'hitArmor');
    } else if (kind === 'ankle') {
      dmg = amount * 0.45;
      this.staggerAccum += amount;
      g.effects.burst(point, 'steam', 8);
      g.audio.play('hitFlesh');
      const need = def.boss ? 260 : Math.max(50, this.maxHp * 0.22);
      if (this.staggerAccum >= need && this.state !== 'stagger') this.stagger();
    } else {
      dmg = amount * def.bodyMult;
      g.effects.burst(point, 'steam', 5);
      g.audio.play(def.armor ? 'hitArmor' : 'hitFlesh');
    }
    this.hp -= dmg;
    this.lastHit = g.playTime;
    if (point) g.ui.damageNumber(point, dmg, label);
    if (this.state !== 'stagger') this.alert();
    if (this.hp <= 0) this.die();
    return dmg;
  }
  breakPlate() {
    if (this.napePlate <= -999) return;
    this.napePlate = -999;
    if (this.parts.plate) { this.parts.plate.visible = false; }
    const np = this.sphere('nape').pos;
    this.game.effects.burst(np, 'spark', 30, 1);
    this.game.audio.play('shatter');
    this.game.ui.toast('Nape armor shattered! The weak point is exposed.', 'good');
  }
  stagger() {
    this.attack = null;
    this.setState('stagger');
    this.game.audio.colossalRoar(this.pos, this.def, 0.6);
    this.game.ui.toast(`${this.def.name} is staggered — strike the nape!`, 'good');
  }

  bossLogic(dt, hd) {
    const g = this.game;
    const frac = this.hp / this.maxHp;
    const newPhase = frac < 0.25 ? 3 : frac < 0.6 ? 2 : 1;
    if (newPhase > this.phaseN) {
      this.phaseN = newPhase;
      g.ui.banner(newPhase === 2 ? 'THE PROGENITOR RISES' : 'THE PROGENITOR IS ENRAGED', newPhase === 2 ? 'Beware the shockwaves — jump or grapple over them.' : 'It is faster now. Finish it!');
      g.audio.colossalRoar(this.pos, this.def, 1.2);
      this.attack = null;
      this.startAttack('roar');
      this.setState('alert');
    }
    // leash to the Maw
    const mx = 40, mz = -258;
    if (Math.hypot(this.pos.x - mx, this.pos.z - mz) > 40 && this.state !== 'attack') {
      this.lastSeen.set(mx, 0, mz);
      this.moveTo(mx, mz, this.def.walk * 1.5, dt);
    }
    if (this.coreOpen && Math.random() < dt * 8) g.effects.burst(this.sphere('core').pos, 'pulse', 3);
  }

  die() {
    if (this.dead) return;
    const g = this.game, def = this.def;
    this.dead = true;
    this.deathT = 0;
    this.attack = null;
    this.state = 'dead';
    g.audio.colossalRoar(this.pos, def, 0.8, true);
    g.progression.addXP(def.xp, `${def.name} defeated`);
    g.events.emit('kill', { type: def.id, tag: this.tag, c: this });
    g.ui.toast(`${def.name} defeated!`, 'good');
    this.lootDone = false;
  }

  updateDeath(dt) {
    const g = this.game;
    this.deathT += dt;
    const t = this.deathT;
    if (t < 2.4) {
      const k = Math.min(1, t / 2.4);
      this.root.rotation.x = k * k * 1.45;
    } else if (!this.landed) {
      this.landed = true;
      g.cameraRig.addShake(clamp(1 - this.pos.distanceTo(g.player.position) / 70, 0, 1) * 1.0);
      g.audio.colossalImpact(this.pos, this.def, 1.4);
      g.effects.burst(this.pos.clone().addScaledVector(this.forward(), this.d.H * 0.5), 'dust', 40, 3, this.d.H / 10);
    }
    if (!this.lootDone && t > 2.6) {
      this.lootDone = true;
      const [a, b] = this.def.shards;
      const n = a + Math.floor(Math.random() * (b - a + 1));
      const at = this.pos.clone().addScaledVector(this.forward(), this.d.H * 0.6);
      at.y = g.world.surfaceAt(at.x, at.z) + 1;
      for (let i = 0; i < Math.min(n, 6); i++) g.pickups.spawn('shard', i === 0 ? n - Math.min(n, 6) + 1 : 1, at);
      if (Math.random() < 0.5) g.pickups.spawn('iron_ingot', 1 + Math.floor(Math.random() * 2), at);
    }
    if (Math.random() < dt * 14) {
      const s = this.spheres[Math.floor(Math.random() * this.spheres.length)];
      this.updateSpheres();
      g.effects.burst(s.pos, 'steam', 3, s.r * 0.5, 1.5);
    }
    if (t > 6) this.root.position.y -= dt * 1.6;
    if (t > 12) this.removed = true;
  }

  // ------------------------------------------------ animation
  animate(dt, hd) {
    const P = this.pose, def = this.def, d = this.d;
    const t = this.game.playTime;
    // locomotion base
    const stride = d.H * 0.16;
    this.phase += (this.speed / stride) * dt;
    const amt = clamp(this.speed / (def.walk * 1.2), 0, 1.4);
    const s = Math.sin(this.phase), c = Math.cos(this.phase);
    P.hpL = s * 0.42 * amt; P.hpR = -s * 0.42 * amt;
    P.knL = Math.max(0, -c) * 0.75 * amt + 0.05; P.knR = Math.max(0, c) * 0.75 * amt + 0.05;
    P.shLx = -s * 0.32 * amt; P.shRx = s * 0.32 * amt;
    P.shLz = 0.08; P.shRz = -0.08;
    P.elL = -0.25 - amt * 0.2; P.elR = -0.25 - amt * 0.2;
    P.hipsY = Math.abs(c) * d.H * 0.012 * amt + Math.sin(t * 1.3) * d.H * 0.003;
    P.torsoX = def.hunch + amt * 0.06; P.torsoY = 0; P.headX = 0; P.headY = Math.sin(t * 0.4) * 0.15;
    // footsteps
    const sign = Math.sign(s);
    if (amt > 0.2 && sign !== this.prevStepSign) {
      this.prevStepSign = sign;
      if (hd < 140) {
        this.game.audio.colossalStep(this.pos, def);
        if (hd < 45) this.game.cameraRig.addShake(clamp(1 - hd / 45, 0, 1) * 0.12 * (d.H / 13));
        if (hd < 80) this.game.effects.burst(this.sphere(sign > 0 ? 'footR' : 'footL').pos.clone().setY(this.pos.y + 0.3), 'dust', 4, 0.8, d.H / 14);
      }
    }
    let rate = 8;
    if (this.state === 'stagger') {
      P.hpL = P.hpR = -1.25; P.knL = P.knR = 1.95; P.hipsY = -d.legLen * 0.62; P.torsoX = 1.0; P.shLx = P.shRx = -0.6; P.headX = 0.3;
      P.shLz = 0.5; P.shRz = -0.5;
      rate = 5;
    }
    if (this.attack) {
      const at = this.attack, A = at.A, k = at.t / A.dur, h = A.hit;
      const wind = clamp(k / h, 0, 1), strike = clamp((k - h) / 0.12, 0, 1), rec = clamp((k - h - 0.12) / (1 - h - 0.12), 0, 1);
      const W = (a, b, c2) => (k < h ? lerp(a, b, wind) : k < h + 0.12 ? lerp(b, c2, strike) : lerp(c2, a, rec));
      rate = k > h - 0.05 && k < h + 0.15 ? 26 : 10;
      switch (at.name) {
        case 'swipe': P.shRx = W(0, -2.5, -1.0); P.shRz = W(0, -0.7, 1.1); P.torsoY = W(0, 0.45, -0.45); P.elR = W(-0.3, -0.6, -0.1); break;
        case 'sweep': P.torsoX = W(def.hunch, def.hunch + 0.5, def.hunch + 0.7); P.shRx = W(0, -1.0, -0.9); P.shRz = W(0, -1.3, 1.3); P.torsoY = W(0, 0.6, -0.6); break;
        case 'grab': P.torsoX = W(def.hunch, def.hunch + 0.45, def.hunch + 0.95); P.shLx = P.shRx = W(0, -1.0, -1.5); P.shLz = W(0, 0.55, 0.05); P.shRz = -P.shLz; P.knL = P.knR = W(0.05, 0.3, 0.6); P.hipsY = W(0, -d.H * 0.02, -d.H * 0.06); break;
        case 'stomp': P.hpR = W(0, -1.2, 0.15); P.knR = W(0.05, 1.3, 0.05); P.shLz = W(0.08, 0.5, 0.3); P.shRz = W(-0.08, -0.5, -0.3); break;
        case 'smash': P.shLx = P.shRx = W(0, -3.0, -0.8); P.torsoX = W(def.hunch, def.hunch - 0.25, def.hunch + 0.8); P.elL = P.elR = W(-0.3, -0.8, -0.1); break;
        case 'pounce': P.knL = P.knR = W(0.1, 1.0, 0.2); P.hpL = P.hpR = W(0, -0.8, -0.2); P.shLx = P.shRx = W(0, -2.2, -1.2); P.torsoX = W(def.hunch, def.hunch + 0.5, def.hunch + 0.3); break;
        case 'boulder': P.shRx = W(0, -3.0, -1.0); P.shRz = W(0, -0.3, 0.2); P.torsoY = W(0, 0.6, -0.4); break;
        case 'shockwave': P.shLx = P.shRx = W(0, -2.6, -0.6); P.hipsY = W(0, d.H * 0.05, -d.H * 0.06); P.knL = P.knR = W(0.05, 0.6, 0.5); break;
        case 'swat': P.shLx = W(0, -2.9, -2.5); P.shLz = W(0, -0.9, -0.5); P.elL = W(-0.3, -1.6, -0.3); P.headX = W(0, 0.3, 0.3); break;
        case 'roar': P.headX = -0.55 * Math.sin(Math.min(1, k * 1.5) * Math.PI); P.shLz = 0.8; P.shRz = -0.8; P.shLx = P.shRx = -0.5; P.torsoX = def.hunch - 0.15; rate = 6; break;
        case 'exhale': P.torsoX = -0.15; P.shLz = 1.0; P.shRz = -1.0; P.headX = -0.4; rate = 4; break;
      }
    }
    const L = 1 - Math.exp(-rate * dt);
    const C = this.cur;
    for (const key in P) C[key] += (P[key] - C[key]) * L;
    const m = this.parts;
    m.hips.position.y = d.legLen + C.hipsY;
    m.torso.rotation.set(C.torsoX, C.torsoY, 0);
    m.head.rotation.set(C.headX - C.torsoX * 0.6, C.headY, 0);
    m.armL.sh.rotation.set(C.shLx, 0, C.shLz); m.armR.sh.rotation.set(C.shRx, 0, C.shRz);
    m.armL.el.rotation.x = C.elL; m.armR.el.rotation.x = C.elR;
    m.legL.hp.rotation.x = C.hpL; m.legR.hp.rotation.x = C.hpR;
    m.legL.kn.rotation.x = C.knL; m.legR.kn.rotation.x = C.knR;
  }

  dispose() { this.game.scene.remove(this.root); }
}
