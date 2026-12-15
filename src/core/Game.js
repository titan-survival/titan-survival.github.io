import * as THREE from 'three';
import { Input } from './Input.js';
import { EventBus } from './EventBus.js';
import { Interactions } from './Interactions.js';
import { createBlockTexture, createSkinTexture } from './utils.js';
import { World } from '../world/World.js';
import { Sky } from '../world/Sky.js';
import { Weather } from '../world/Weather.js';
import { LOCATIONS, LOC, HAVEN, UNDERGROUND, WATER_Y } from '../world/Locations.js';
import { Player } from '../player/Player.js';
import { CameraRig } from '../player/CameraRig.js';
import { Inventory, HOTBAR } from '../inventory/Inventory.js';
import { Pickups } from '../inventory/Pickups.js';
import { Survival } from '../survival/Survival.js';
import { Crafting } from '../crafting/Crafting.js';
import { BuildingSystem } from '../building/BuildingSystem.js';
import { CreatureManager } from '../creatures/CreatureManager.js';
import { Wildlife } from '../creatures/Wildlife.js';
import { Combat } from '../combat/Combat.js';
import { Effects } from '../combat/Effects.js';
import { Missions } from '../missions/Missions.js';
import { Progression } from '../progression/Progression.js';
import { SaveSystem } from '../save/SaveSystem.js';
import { GameUI } from '../ui/GameUI.js';
import { ITEMS } from '../inventory/Items.js';

const HOURS_PER_SEC = 24 / (20 * 60); // a full day lasts 20 minutes

export class Game {
  constructor({ canvas, settings, audio, slot, meta, saveData, onProgress }) {
    this.canvas = canvas;
    this.settings = settings;
    this.audio = audio;
    this.events = new EventBus();
    this.playTime = 0;
    this.hours = 8;
    this.day = 1;
    this.state = 'playing';
    this.hitStopT = 0;
    this.aim = { valid: false };
    this.godMode = false;
    const step = onProgress || (() => {});

    // renderer
    const high = settings.get('preset') === 'high';
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: high, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.applyResolution();
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(settings.get('fov'), innerWidth / innerHeight, 0.1, settings.get('viewDistance') + 60);
    this.scene.add(this.camera);
    window.addEventListener('resize', () => this.onResize());

    const blockTex = createBlockTexture();
    this.materials = {
      block: new THREE.MeshLambertMaterial({ vertexColors: true, map: blockTex }),
      glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
      skinTex: createSkinTexture(),
    };
    this.input = new Input(canvas);
    this.interactions = new Interactions(this);
    this.ui = new GameUI(this);
    step(0.15, 'Generating terrain');
    const seed = meta.seed;
    this.progression = new Progression(this);
    this.inventory = new Inventory(this);
    this.world = new World(this, seed);
    step(0.6, 'Raising the walls');
    this.sky = new Sky(this);
    this.weather = new Weather(this);
    this.effects = new Effects(this);
    this.pickups = new Pickups(this);
    this.player = new Player(this);
    this.cameraRig = new CameraRig(this);
    this.survival = new Survival(this);
    this.crafting = new Crafting(this);
    this.building = new BuildingSystem(this);
    this.creatures = new CreatureManager(this);
    this.wildlife = new Wildlife(this);
    this.combat = new Combat(this);
    this.missions = new Missions(this);
    this.save = new SaveSystem(this, slot, meta);
    this.light = new THREE.PointLight(0xffa050, 0, 22, 1.4);
    this.scene.add(this.light);
    step(0.85, 'Waking the Colossals');

    this.inside = new Set();
    this.discoverT = 0;
    this.lastHours = this.hours;
    this.bindKeys();
    this.ui.init();

    if (saveData) this.loadSave(saveData);
    else this.newGame();
    this.player.recalcMax();
    this.player.refreshEquipment();
    this.cameraRig.snap();
    this.world.update(0, this.player.position, settings.get('viewDistance'));
    this.world.visTimer = 0;
    settings.onChange((k) => this.onSetting(k));
    this.clock = new THREE.Clock();
    this.fpsT = 0; this.frames = 0; this.fps = 60;
    step(1, 'Ready');
  }

  // -------------------------------------------------- setup
  newGame() {
    const inv = this.inventory;
    inv.equipment.weapon = { id: 'rusty_blade', qty: 1 };
    inv.equipment.gear = { id: 'grapple_mk1', qty: 1 };
    inv.add('berries', 3, { silent: true });
    inv.add('water_flask', 2, { silent: true });
    inv.add('bandage', 2, { silent: true });
    inv.add('ration', 1, { silent: true });
    this.player.position.set(0, HAVEN.ground, HAVEN.z + 18);
    this.player.facing = Math.PI;
    this.cameraRig.yaw = Math.PI;
    this.ui.showIntro(() => {
      this.missions.start('m1');
      setTimeout(() => this.save.autosave(), 1500);
    });
  }
  loadSave(d) {
    const w = d.world || {};
    this.hours = w.hours ?? 8;
    this.day = w.day ?? 1;
    this.playTime = d.playTime || 0;
    if (w.weather) this.weather.set(w.weather);
    this.world.looted = new Set(w.looted || []);
    for (const c of this.world.structures.crates) if (this.world.looted.has(c.id)) c.label = 'Empty crate';
    this.world.discovered = new Set(w.discovered || ['haven']);
    this.world.loadExplored(w.explored);
    this.world.vegetation.applyDepleted(w.depleted);
    this.progression.load(d.progression);
    this.inventory.load(d.inventory);
    this.player.load(d.player);
    this.survival.load(d.survival);
    this.building.load(d.buildings);
    this.missions.load(d.missions);
    this.creatures.load(d.creatures);
    if (d.camera) { this.cameraRig.yaw = d.camera.yaw; this.cameraRig.pitch = d.camera.pitch; this.cameraRig.firstPerson = !!d.camera.fp; }
    if (this.player.underground) this.missions.setFlag('entered_caverns');
    const ms = this.missions;
    if (!ms.activeId && !ms.nextId && !ms.completed.length) setTimeout(() => ms.start('m1'), 1500);
    this.ui.toast(`Welcome back. Day ${this.day}.`, 'info');
  }

  applyResolution() {
    const res = this.settings.get('resolution');
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5) * res);
    this.renderer.setSize(innerWidth, innerHeight, false);
  }
  onResize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight, false);
  }
  onSetting(k) {
    const s = this.settings;
    if (k === 'resolution' || k === 'preset') this.applyResolution();
    if (k === 'shadows' || k === 'preset') this.sky.configureShadows(s.get('shadows'));
    if (k === 'viewDistance' || k === 'preset') { this.camera.far = s.get('viewDistance') + 60; this.camera.updateProjectionMatrix(); this.world.visTimer = 0; }
    if (k === 'effects' || k === 'preset') this.weather.buildRain(s.get('effects'));
    if (k.includes('Volume')) this.audio.applyVolumes();
  }

  bindKeys() {
    const input = this.input;
    input.onKey((code) => {
      const ui = this.ui;
      if (code === 'Escape') {
        if (performance.now() - (this.unlockPauseAt || 0) < 400) return;
        if (ui.closeTop()) return;
        if (this.building.active) { this.building.close(); return; }
        this.togglePause();
        return;
      }
      if (this.state !== 'playing' || this.player.dead) return;
      if (ui.dialogueOpen) { if (code === 'Space' || code === 'Enter' || code === 'KeyE') ui.advanceDialogue(); return; }
      if (ui.modalOpen) return;
      switch (code) {
        case 'KeyI': ui.togglePanel('inventory'); break;
        case 'KeyC': ui.togglePanel('crafting'); break;
        case 'KeyM': ui.togglePanel('map'); break;
        case 'Tab': ui.togglePanel('character'); break;
        case 'KeyB': if (!ui.panel) this.building.toggle(); break;
        case 'KeyV': if (!ui.panel) this.cameraRig.toggleView(); break;
        default: break;
      }
      if (!ui.panel && !this.building.active && code.startsWith('Digit')) {
        const n = parseInt(code.slice(5), 10) - 1;
        if (n >= 0 && n < HOTBAR) {
          this.inventory.selected = this.inventory.selected === n ? -1 : n;
          this.inventory.changed();
          this.audio.play('click');
        }
      }
    });
    input.onLockChange = (locked) => {
      if (!locked && this.state === 'playing' && !this.ui.panel && !this.ui.modalOpen && !this.ui.dialogueOpen && !this.player.dead && !this.ignoreUnlock) {
        this.unlockPauseAt = performance.now();
        this.togglePause(true);
      }
      this.ignoreUnlock = false;
    };
    this.canvas.addEventListener('click', () => {
      this.audio.init();
      if (this.state === 'playing' && !this.ui.blocksInput()) input.lock();
    });
  }
  releasePointer() { this.ignoreUnlock = true; this.input.unlock(); }
  requestPointer() { if (this.state === 'playing' && !this.ui.blocksInput()) this.input.lock(); }

  togglePause(force) {
    if (this.player.dead) return;
    if (this.state === 'playing' || force === true) {
      this.state = 'paused';
      this.releasePointer();
      this.ui.showPause(true);
    } else {
      this.state = 'playing';
      this.ui.showPause(false);
      this.requestPointer();
    }
  }

  // -------------------------------------------------- helpers
  isSafeZone(pos, margin = 0) {
    return Math.abs(pos.x - HAVEN.x) < HAVEN.half + margin && Math.abs(pos.z - HAVEN.z) < HAVEN.half + margin && pos.y > -50;
  }
  isNight() { return this.hours < 5.5 || this.hours > 19.5; }
  hitStop(t) { this.hitStopT = Math.max(this.hitStopT, t); }

  enterCaverns() {
    this.ui.fade(() => {
      this.player.teleport(UNDERGROUND.x, UNDERGROUND.y + 0.2, UNDERGROUND.z + 14);
      this.player.spawnPointBackup = this.player.spawnPoint.clone();
      this.discover(LOC.caverns);
      this.missions.setFlag('entered_caverns');
      this.world.visTimer = 0;
    });
  }
  exitCaverns() {
    this.ui.fade(() => {
      this.player.teleport(LOC.caverns.x, LOC.caverns.flat + 0.5, LOC.caverns.z + 3);
      this.world.visTimer = 0;
    });
  }

  sleep(shelter) {
    const p = this.player;
    const danger = this.creatures.list.some((c) => !c.dead && (c.state === 'chase' || c.state === 'attack') && c.pos.distanceTo(p.position) < 90);
    if (danger) { this.ui.toast("You can't rest with a Colossal hunting you.", 'warn'); return; }
    p.spawnPoint.set(shelter.x, shelter.y + 0.3, shelter.z + 2.5);
    this.ui.fade(() => {
      const night = this.isNight();
      const target = night ? 6.5 : (this.hours + 4) % 24;
      if (target < this.hours) this.day++;
      this.hours = target;
      this.lastHours = target;
      p.stamina = p.maxStamina;
      p.health = Math.min(p.maxHealth, p.health + 30);
      this.survival.hunger = Math.max(0, this.survival.hunger - 12);
      this.survival.thirst = Math.max(0, this.survival.thirst - 15);
      this.ui.toast(night ? 'You sleep until dawn. Respawn point set.' : 'You rest for a few hours. Respawn point set.', 'good');
      this.save.autosave();
    }, 1.2);
  }

  discover(loc) {
    if (this.world.discovered.has(loc.id)) return;
    this.world.discovered.add(loc.id);
    this.ui.discovery(loc);
    this.audio.play('achievement');
    this.progression.addXP(loc.hidden ? 80 : 40, 'Discovery');
    this.events.emit('discover', { id: loc.id });
  }
  checkLocations() {
    const p = this.player.position;
    if (this.player.underground) return;
    this.world.markExplored(p.x, p.z);
    for (const loc of LOCATIONS) {
      const d = Math.hypot(p.x - loc.x, p.z - loc.z);
      if (d < loc.r + 4) {
        this.discover(loc);
        if (!this.inside.has(loc.id)) { this.inside.add(loc.id); this.events.emit('enter', { id: loc.id }); this.ui.locationName(loc.name); }
      } else if (d > loc.r + 14) this.inside.delete(loc.id);
    }
  }

  computeAim() {
    const st = this.player.grapple.stats();
    const cam = this.camera;
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    if (!st) { this.aim = { valid: false }; return; }
    const range = st.range + this.cameraRig.curDist + 1;
    const spheres = this.creatures.getHitSpheres(this.player.position, range);
    const hit = this.world.collision.raycast(cam.position, dir, range, spheres, 0.45);
    if (!hit) { this.aim = { valid: false }; return; }
    const dist = hit.point.distanceTo(this.player.position);
    this.aim = { valid: dist <= st.range && dist > 1.5, point: hit.point, dist, sphere: hit.sphere || null };
  }

  // -------------------------------------------------- loop
  start() {
    const loop = () => {
      requestAnimationFrame(loop);
      this.frame();
    };
    loop();
  }
  frame() {
    let dt = Math.min(this.clock.getDelta(), 0.05);
    this.frames++; this.fpsT += dt;
    if (this.fpsT >= 0.5) { this.fps = Math.round(this.frames / this.fpsT); this.frames = 0; this.fpsT = 0; }
    if (this.state === 'paused') { this.ui.update(dt); this.renderer.render(this.scene, this.camera); this.input.endFrame(); return; }
    if (this.hitStopT > 0) { this.hitStopT -= dt; dt *= 0.15; }
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.input.endFrame();
  }

  update(dt) {
    const input = this.input, p = this.player;
    this.playTime += dt;
    // time of day
    this.hours += dt * HOURS_PER_SEC;
    if (this.hours >= 24) { this.hours -= 24; this.day++; this.ui.toast(`Day ${this.day} begins.`, 'info'); }
    if (this.lastHours < 20 && this.hours >= 20) this.ui.toast('Night falls. Colossals grow restless.', 'warn');
    if (this.lastHours < 6 && this.hours >= 6) this.events.emit('night');
    this.lastHours = this.hours;

    const blocked = this.ui.blocksInput();
    p.update(dt, input, this.cameraRig);
    this.cameraRig.update(dt, input);
    this.computeAim();

    // interaction
    this.target = p.dead ? null : p.findTarget();
    if (!blocked && !this.building.active && !p.dead) {
      if (input.wasPressed('KeyE')) { this.eHeld = 0; p.interact(this.target); }
      else if (input.isDown('KeyE') && this.target?.node) { this.eHeld = (this.eHeld || 0) + dt; if (this.eHeld > 0.45) p.interact(this.target); }
      const sel = this.inventory.selectedStack();
      if (input.mouseClicked(0)) this.combat.primaryAction();
      else if (input.mouse(0) && !p.attack.active && (!sel || ITEMS[sel.id].weapon)) this.combat.swing();
    }
    this.combat.update(dt);
    this.creatures.update(dt);
    this.wildlife.update(dt);
    this.building.update(dt, input);
    this.pickups.update(dt);
    this.effects.update(dt);
    this.survival.update(dt);
    this.missions.update(dt);
    const view = this.settings.get('viewDistance');
    this.world.update(dt, this.camera.position, view);
    this.weather.update(dt, this.camera.position, p.underground);
    this.sky.update(dt, this.hours, this.weather, p.underground, p.position, view);
    this.world.structures.updateNpcs(dt, p.position);
    this.discoverT -= dt;
    if (this.discoverT <= 0) { this.discoverT = 0.5; this.checkLocations(); }
    this.updateLight(dt);
    this.audio.update(dt, {
      underground: p.underground, altitude: Math.max(0, p.position.y - 15), cloud: this.weather.cloud, rain: this.weather.rain,
      speed: p.velocity.length(), nearWater: this.world.gen.nearWater(p.position.x, p.position.z, 8) ? 1 : 0,
      inHaven: this.isSafeZone(p.position), day: this.sky.dayFactor, forest: this.world.gen.getBiome(p.position.x, p.position.z) === 1,
    }, this.camera);
    this.save.update(dt);
    this.ui.update(dt);
  }

  updateLight(dt) {
    const p = this.player, L = this.light;
    if (p.underground) {
      L.position.set(p.position.x, p.position.y + 3, p.position.z);
      L.color.set(0xffd9a0);
      L.intensity = 14;
      L.distance = 26;
      return;
    }
    let best = null, bd = 40;
    for (const s of this.building.structures) {
      if (s.type !== 'campfire') continue;
      const d = Math.hypot(s.x - p.position.x, s.z - p.position.z);
      if (d < bd) { bd = d; best = s; }
    }
    const dark = 1 - this.sky.dayFactor;
    if (best && dark > 0.2) {
      L.position.set(best.x, best.y + 1.3, best.z);
      L.color.set(0xff9a40);
      L.distance = 20;
      L.intensity = (8 + Math.sin(this.playTime * 12) * 1.2 + Math.random() * 0.8) * dark;
    } else L.intensity = 0;
  }
}

export { WATER_Y };
