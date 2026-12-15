import * as THREE from 'three';
import { ITEMS } from '../inventory/Items.js';
import { HOTBAR, EQUIP_SLOTS, EQUIP_LABEL } from '../inventory/Inventory.js';
import { iconURL } from './Icons.js';
import { CATEGORIES } from '../crafting/Recipes.js';
import { STRUCTURES, BUILD_ORDER } from '../building/BuildingSystem.js';
import { PERKS, ACHIEVEMENTS } from '../progression/Progression.js';
import { NOTES } from '../missions/Lore.js';
import { LOCATIONS } from '../world/Locations.js';
import { WEATHER_LABEL } from '../world/Weather.js';
import { formatTime, angleDiff, clamp } from '../core/utils.js';
import { renderSettings, controlsHTML } from './SettingsView.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class GameUI {
  constructor(game) {
    this.game = game;
    this.panel = null;
    this.dialogueOpen = false;
    this.modalOpen = false;
    this.introOpen = false;
    this.craftCat = 'Tools';
    this.craftSel = null;
    this.charTab = 'stats';
    this.dmgPool = [];
    this.boss = null;
    this.mapT = 0;
    this.hotbarDirty = true;
  }

  $(sel) { return this.root.querySelector(sel); }

  init() {
    this.root = document.getElementById('ui');
    this.root.innerHTML = `
      <div id="hud">
        <div class="compass"><div class="center"></div></div>
        <div class="clock"></div>
        <div class="boss hidden"><div class="bn"></div><div class="bb"><div></div></div></div>
        <div class="mission-box hidden"></div>
        <div class="toasts"></div>
        <div class="crosshair"><div class="ring"></div><div class="rd"></div></div>
        <div class="prompt hidden"></div>
        <div class="held"></div>
        <div class="hotbar"></div>
        <div class="buildbar hidden"></div><div class="buildhint hidden"></div>
        <div class="vitals">
          <div class="lvl"><span class="badge">1</span><span class="lvtxt">LEVEL</span><span class="xpbar"><div></div></span></div>
          <div class="vbar hp"><div class="f"></div><div class="t"></div></div>
          <div class="vbar st"><div class="f"></div><div class="t"></div></div>
          <div class="vrow"><span style="width:146px">HUNGER</span><span>THIRST</span></div>
          <div class="vrow" style="margin-top:0"><div class="vbar small hu"><div class="f"></div></div><div class="vbar small th"><div class="f"></div></div></div>
        </div>
        <div class="keyhints">Grapple<b>F</b> Reel<b>SPACE</b><br>Inventory<b>I</b> Craft<b>C</b> Build<b>B</b><br>Map<b>M</b> Character<b>TAB</b> View<b>V</b></div>
        <div class="fps"></div>
        <div class="vignette"></div><div class="lowhp hidden"></div><div class="underwater hidden"></div>
        <div class="dmg-layer"></div>
      </div>
      <div class="overlay hidden" id="win-overlay"><div class="panel win" id="win"></div></div>
      <div class="panel dialogue hidden" id="dialogue"></div>
      <div class="fade" id="fade"></div>`;
    this.hud = this.$('#hud');
    this.overlay = this.$('#win-overlay');
    this.win = this.$('#win');
    this.compass = this.$('.compass');
    this.buildCompass();
    this.$('#dialogue').addEventListener('click', () => this.advanceDialogue());
    this.overlay.addEventListener('mousedown', (e) => { if (e.target === this.overlay && this.panel && !this.panelLocked) this.closePanel(); });
    this.game.events.on('inventory:changed', () => { this.hotbarDirty = true; if (this.panel === 'inventory' || this.panel === 'chest') this.renderPanel(); if (this.panel === 'crafting') this.renderPanel(); });
    window.addEventListener('mousemove', (e) => this.onDragMove(e));
    window.addEventListener('mouseup', (e) => this.onDragEnd(e));
    this.updateMission();
  }

  blocksInput() {
    return !!this.panel || this.dialogueOpen || this.modalOpen || this.introOpen || this.game.state !== 'playing' || this.game.player.dead;
  }

  // ======================================================= HUD
  buildCompass() {
    const ticks = [['N', Math.PI], ['NE', Math.PI * 0.75], ['E', Math.PI / 2], ['SE', Math.PI / 4], ['S', 0], ['SW', -Math.PI / 4], ['W', -Math.PI / 2], ['NW', -Math.PI * 0.75]];
    this.ticks = ticks.map(([l, a]) => {
      const d = document.createElement('div');
      d.className = `tick${l.length > 1 ? ' minor' : ''}`;
      d.textContent = l;
      this.compass.appendChild(d);
      return { el: d, a };
    });
    this.compassMarks = [];
  }
  updateCompass() {
    const g = this.game, yaw = g.cameraRig.yaw, half = this.compass.clientWidth / 2;
    const place = (el, ang) => {
      const diff = angleDiff(yaw, ang);
      if (Math.abs(diff) > Math.PI * 0.55) { el.style.display = 'none'; return; }
      el.style.display = '';
      el.style.left = `${half - (diff / (Math.PI / 2)) * half}px`;
    };
    for (const t of this.ticks) place(t.el, t.a);
    const p = g.player.position;
    const marks = [];
    const m = g.missions.markerFor();
    if (m) marks.push({ cls: 'mission', txt: '!', x: m.x, z: m.z });
    for (const loc of LOCATIONS) {
      if (!g.world.discovered.has(loc.id)) continue;
      const d = Math.hypot(loc.x - p.x, loc.z - p.z);
      if (d < 260 && d > loc.r) marks.push({ cls: 'loc', txt: loc.icon, x: loc.x, z: loc.z });
    }
    for (const c of g.creatures.list) {
      if (c.dead) continue;
      const d = Math.hypot(c.pos.x - p.x, c.pos.z - p.z);
      if (d < 70 && (c.state === 'chase' || c.state === 'attack' || c.state === 'alert')) marks.push({ cls: 'danger', txt: '▲', x: c.pos.x, z: c.pos.z });
    }
    while (this.compassMarks.length < marks.length) { const d = document.createElement('div'); this.compass.appendChild(d); this.compassMarks.push(d); }
    this.compassMarks.forEach((el, i) => {
      const mk = marks[i];
      if (!mk) { el.style.display = 'none'; return; }
      el.className = `mk ${mk.cls}`;
      el.textContent = mk.txt;
      place(el, Math.atan2(mk.x - p.x, mk.z - p.z));
    });
  }

  update(dt) {
    const g = this.game, p = g.player, s = g.survival;
    if (!this.root) return;
    // vitals
    const hpF = this.$('.vbar.hp .f'), stF = this.$('.vbar.st .f');
    hpF.style.width = `${clamp(p.health / p.maxHealth, 0, 1) * 100}%`;
    this.$('.vbar.hp .t').textContent = `HEALTH ${Math.ceil(p.health)} / ${p.maxHealth}`;
    stF.style.width = `${clamp(p.stamina / p.maxStamina, 0, 1) * 100}%`;
    this.$('.vbar.st .t').textContent = `STAMINA${s.tonic > 0 ? ' (TONIC)' : ''}`;
    this.$('.vbar.hu .f').style.width = `${s.hunger}%`;
    this.$('.vbar.th .f').style.width = `${s.thirst}%`;
    const pr = g.progression;
    this.$('.lvl .badge').textContent = pr.level;
    this.$('.lvl .lvtxt').textContent = pr.points > 0 ? `LEVEL · ${pr.points} SKILL PT` : 'LEVEL';
    this.$('.xpbar div').style.width = `${(pr.xp / pr.xpFor(pr.level)) * 100}%`;
    this.$('.lowhp').classList.toggle('hidden', p.health / p.maxHealth > 0.25 || p.dead);
    const v = this.$('.vignette');
    this.hurtV = Math.max(0, (this.hurtV || 0) - dt * 2);
    v.style.opacity = this.hurtV;
    const cam = g.camera.position;
    this.$('.underwater').classList.toggle('hidden', !(cam.y < 6.7 && g.world.getHeight(cam.x, cam.z) < 6.7 && !p.underground));
    // clock
    this.$('.clock').textContent = p.underground ? 'HOLLOW CAVERNS' : `DAY ${g.day} · ${formatTime(g.hours)} · ${WEATHER_LABEL[g.weather.type]}`;
    this.updateCompass();
    // crosshair & prompt
    const ch = this.$('.crosshair');
    const aim = g.aim;
    ch.classList.toggle('grapple', !!aim.valid && !p.grapple.attached);
    ch.classList.toggle('colossal', !!(aim.valid && aim.sphere));
    this.$('.crosshair .rd').textContent = aim.valid && !p.grapple.attached ? `${Math.round(aim.dist)}m${aim.sphere ? (aim.sphere.kind === 'nape' ? ' · NAPE' : ' · COLOSSAL') : ''}` : p.grapple.attached ? 'SPACE reel · SHIFT burst · F release' : '';
    const prompt = this.$('.prompt');
    const label = !this.blocksInput() && !g.building.active ? p.targetLabel(g.target) : null;
    if (label) { prompt.classList.remove('hidden'); prompt.innerHTML = `<b>E</b>${esc(label)}`; }
    else prompt.classList.add('hidden');
    // hotbar
    if (this.hotbarDirty) { this.renderHotbar(); this.hotbarDirty = false; }
    // fps
    this.$('.fps').textContent = g.settings.get('showFps') ? `${g.fps} FPS` : '';
    // boss / gate
    this.updateBossBar();
    // damage numbers
    this.updateDamageNumbers(dt);
    // dialogue click advance
    if (this.dialogueOpen && g.input.mousePressed[0]) this.advanceDialogue();
    // map refresh
    if (this.panel === 'map') { this.mapT -= dt; if (this.mapT <= 0) { this.mapT = 0.3; this.drawMap(); } }
    // mission distance
    this.missionT = (this.missionT || 0) - dt;
    if (this.missionT <= 0) { this.missionT = 0.5; this.updateMissionDistance(); }
  }

  renderHotbar() {
    const inv = this.game.inventory;
    let html = '';
    for (let i = 0; i < HOTBAR; i++) {
      const s = inv.slots[i];
      html += `<div class="hslot ${inv.selected === i ? 'sel' : ''}"><span class="k">${i + 1}</span>${s ? `<img src="${iconURL(s.id)}">${s.qty > 1 ? `<span class="qty">${s.qty}</span>` : ''}` : ''}</div>`;
    }
    this.$('.hotbar').innerHTML = html;
    const held = inv.heldId();
    this.$('.held').textContent = held ? ITEMS[held].name : 'Fists';
  }

  updateBossBar() {
    const g = this.game, el = this.$('.boss');
    const m = g.missions;
    if (m.activeId === 'm5' && m.objective?.id === 'defend' && m.gate.alive) {
      el.classList.remove('hidden'); el.classList.add('gate');
      const brute = g.creatures.findByTag('siege_brute');
      el.querySelector('.bn').textContent = `EAST GATE ${Math.max(0, Math.round(m.gate.hp))} / ${m.gate.max}${brute ? ` · BRUTE ${Math.round((brute.hp / brute.maxHp) * 100)}%` : ''}`;
      el.querySelector('.bb div').style.width = `${(m.gate.hp / m.gate.max) * 100}%`;
      return;
    }
    el.classList.remove('gate');
    const b = this.boss;
    if (b && !b.dead) {
      el.classList.remove('hidden');
      el.querySelector('.bn').textContent = `${b.def.name.toUpperCase()}${b.phaseN > 1 ? ` · PHASE ${b.phaseN}` : ''}${b.coreOpen ? ' · CORE EXPOSED' : ''}`;
      el.querySelector('.bb div').style.width = `${(b.hp / b.maxHp) * 100}%`;
    } else el.classList.add('hidden');
  }
  setBoss(c) { this.boss = c; }

  updateMission() {
    if (!this.root) return;
    const box = this.$('.mission-box');
    const m = this.game.missions;
    const mission = m.mission;
    if (!mission) {
      if (m.flags.has('pulse_silenced')) { box.classList.remove('hidden'); box.innerHTML = `<div class="mt">Free Roam</div><div class="obj">The Pulse is silent. Explore, build and survive.</div>`; }
      else if (m.nextId) { box.classList.remove('hidden'); box.innerHTML = `<div class="mt">Standby</div><div class="obj">Awaiting orders from Commander Voss...</div>`; }
      else box.classList.add('hidden');
      return;
    }
    box.classList.remove('hidden');
    const objs = mission.objectives.map((o, i) => {
      if (i < m.objIndex) return `<div class="obj done">✔ ${esc(o.text)}</div>`;
      if (i === m.objIndex) {
        let prog = '';
        if (o.type === 'have') prog = ` (${Math.min(o.count, this.game.inventory.count(o.item))}/${o.count})`;
        else if (o.count > 1) prog = ` (${m.progress}/${o.count})`;
        return `<div class="obj">▸ ${esc(o.text)}${prog}</div>`;
      }
      return '';
    }).join('');
    box.innerHTML = `<div class="mt">${esc(mission.title)}</div>${objs}<div class="dist"></div>`;
    this.updateMissionDistance();
  }
  updateMissionDistance() {
    const d = this.$('.mission-box .dist');
    if (!d) return;
    const mk = this.game.missions.markerFor();
    const p = this.game.player.position;
    d.textContent = mk ? `◆ ${Math.round(Math.hypot(mk.x - p.x, mk.z - p.z))}m` : '';
  }

  // ======================================================= feedback
  toast(msg, type = 'info', dur = 3500) {
    if (!this.root) return;
    const box = this.$('.toasts');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = msg.startsWith('<') ? msg : esc(msg);
    box.appendChild(el);
    while (box.children.length > 6) box.firstChild.remove();
    setTimeout(() => el.remove(), dur);
  }
  lootToast(list) {
    const html = list.map(([id, q]) => `<img src="${iconURL(id)}">+${q} ${esc(ITEMS[id].name)}`).join('&nbsp;&nbsp;');
    this.toast(`<span style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">${html}</span>`, 'info', 2600);
  }
  xpPopup(n, reason) {
    const el = document.createElement('div');
    el.className = 'xp-pop';
    el.textContent = `+${n} XP${reason ? ` · ${reason}` : ''}`;
    this.hud.appendChild(el);
    const others = this.hud.querySelectorAll('.xp-pop');
    el.style.bottom = `${120 + (others.length - 1) * 20}px`;
    setTimeout(() => el.remove(), 1800);
  }
  banner(title, sub) {
    const old = this.hud.querySelector('.banner');
    if (old) old.remove();
    const el = document.createElement('div');
    el.className = 'banner';
    el.innerHTML = `<div class="bt">${esc(title)}</div><div class="bs">${esc(sub || '')}</div>`;
    this.hud.appendChild(el);
    setTimeout(() => el.remove(), 3800);
  }
  achievement(name, desc) { this.toast(`🏆 <b>Achievement:</b>&nbsp;${esc(name)} — ${esc(desc)}`, 'good', 5000); }
  discovery(loc) { this.banner('LOCATION DISCOVERED', loc.name); }
  locationName(name) {
    if (this.hud.querySelector('.banner')) return;
    const el = document.createElement('div');
    el.className = 'locname';
    el.textContent = name;
    this.hud.appendChild(el);
    setTimeout(() => el.remove(), 2500);
  }
  hurtFlash(v) { this.hurtV = Math.min(1, (this.hurtV || 0) + 0.3 + v); }
  saveIndicator() {
    const el = document.createElement('div');
    el.className = 'save-ind';
    el.textContent = 'SAVING...';
    this.hud.appendChild(el);
    setTimeout(() => el.remove(), 1200);
  }
  damageNumber(point, dmg, label) {
    if (dmg < 0.5) return;
    const el = document.createElement('div');
    el.className = `dmg${label ? ' crit' : ''}`;
    el.innerHTML = `${Math.round(dmg)}${label ? `<small>${label}</small>` : ''}`;
    this.$('.dmg-layer').appendChild(el);
    this.dmgPool.push({ el, pos: point.clone(), t: 0 });
  }
  updateDamageNumbers(dt) {
    const cam = this.game.camera;
    const v = new THREE.Vector3();
    for (let i = this.dmgPool.length - 1; i >= 0; i--) {
      const d = this.dmgPool[i];
      d.t += dt;
      d.pos.y += dt * 2;
      v.copy(d.pos).project(cam);
      if (v.z > 1 || d.t > 1.1) { if (d.t > 1.1) { d.el.remove(); this.dmgPool.splice(i, 1); } else d.el.style.display = 'none'; continue; }
      d.el.style.display = '';
      d.el.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`;
      d.el.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`;
      d.el.style.opacity = String(1 - Math.max(0, d.t - 0.6) / 0.5);
    }
  }
  fade(cb, hold = 0.4) {
    const f = this.$('#fade');
    f.style.opacity = '1';
    setTimeout(() => { cb(); setTimeout(() => { f.style.opacity = '0'; }, hold * 1000); }, 500);
  }

  // ======================================================= dialogue / notes / modals
  showDialogue(name, lines) {
    const q = (lines || []).map((l) => (Array.isArray(l) ? l : [name, l]));
    if (!q.length) return;
    this.dqueue = (this.dialogueOpen ? this.dqueue : []).concat(q);
    if (!this.dialogueOpen) { this.dialogueOpen = true; this.renderDialogue(); }
  }
  renderDialogue() {
    const el = this.$('#dialogue');
    const [who, txt] = this.dqueue[0];
    el.classList.remove('hidden');
    el.innerHTML = `${who ? `<div class="who">${esc(who)}</div>` : ''}<div class="txt">${esc(txt)}</div><div class="cont">SPACE / CLICK TO CONTINUE${this.dqueue.length > 1 ? ` (${this.dqueue.length - 1} more)` : ''}</div>`;
    this.game.audio.play('click');
  }
  advanceDialogue() {
    if (!this.dialogueOpen) return;
    if (performance.now() - (this.lastAdvance || 0) < 180) return;
    this.lastAdvance = performance.now();
    this.dqueue.shift();
    if (this.dqueue.length) this.renderDialogue();
    else { this.dialogueOpen = false; this.$('#dialogue').classList.add('hidden'); }
  }
  showModal(html, onClose, opts = {}) {
    this.closeModal();
    const ov = document.createElement('div');
    ov.className = 'overlay';
    ov.style.zIndex = opts.z || 35;
    ov.innerHTML = html;
    document.body.appendChild(ov);
    this.modalEl = ov;
    this.modalOpen = true;
    this.modalClose = onClose;
    this.game.releasePointer();
    return ov;
  }
  closeModal() {
    if (!this.modalEl) return;
    this.modalEl.remove();
    this.modalEl = null;
    this.modalOpen = false;
    const cb = this.modalClose; this.modalClose = null;
    cb?.();
    if (!this.panel && this.game.state === 'playing') this.game.requestPointer();
  }
  showNote(title, text) {
    const ov = this.showModal(`<div class="note"><h2>${esc(title)}</h2><p>${esc(text)}</p><button class="btn">Close</button></div>`);
    ov.querySelector('.btn').addEventListener('click', () => this.closeModal());
  }
  closeTop() {
    if (this.modalOpen && !this.modalSticky) { this.closeModal(); return true; }
    if (this.dialogueOpen) { this.dqueue = [this.dqueue[this.dqueue.length - 1]]; this.advanceDialogue(); return true; }
    if (this.panel) { this.closePanel(); return true; }
    return false;
  }

  showIntro(cb) {
    this.introOpen = true;
    const el = document.createElement('div');
    el.className = 'intro';
    el.innerHTML = `<div class="panel">
      <h2 class="title">Year 41 of the Emergence</h2>
      <p style="animation-delay:0.2s">Forty-one years ago, the first Colossals walked out of the mountains of the Calder Republic. Giants of flesh and steam, three to twenty times the height of a person. Within a year the Republic was gone.</p>
      <p style="animation-delay:1.4s">The survivors built walls. Haven is the last of them — a fortress town in the Calder basin, where a few thousand people live on rationed water and borrowed time.</p>
      <p style="animation-delay:2.6s">You are a scavenger of the Wall Guard. Your Vector Rig lets you fly where the giants cannot reach. Your blade can kill them — if you strike the nape, where the heat pours from their necks.</p>
      <p style="animation-delay:3.8s;color:var(--amber2)">Nobody knows why the Colossals came. You are about to find out.</p>
      <button class="btn primary" style="margin-top:14px">Begin</button></div>`;
    document.body.appendChild(el);
    el.querySelector('.btn').addEventListener('click', () => {
      this.game.audio.init();
      el.remove();
      this.introOpen = false;
      cb();
      this.game.requestPointer();
    });
  }
  showVictory() {
    const ov = this.showModal(`<div class="panel center-col" style="width:620px;text-align:left">
      <h2 class="title">The Pulse Is Silenced</h2>
      <p style="line-height:1.6;font-size:17px">The Progenitor collapses into the crater it climbed from, and its endless breath finally stops. Across the Calder basin, Colossals freeze mid-stride — and one by one, they kneel.</p>
      <p style="line-height:1.6;font-size:17px">They were people once. Now, at last, they can rest. Haven opens its gates at dawn for the first time in forty-one years.</p>
      <p class="sub" style="text-transform:none">You can keep playing: explore, build, and hunt the remaining Colossals in free roam.</p>
      <button class="btn primary">Continue</button></div>`, null, { z: 38 });
    ov.querySelector('.btn').addEventListener('click', () => this.closeModal());
  }
  showDeath(cause) {
    this.game.releasePointer();
    const msg = { colossal: 'You were crushed by a Colossal.', fall: 'You fell from a great height.', starve: 'You succumbed to hunger and thirst.', explosion: 'You were caught in a blast.', food: 'Something you ate disagreed with you.' }[cause] || 'You did not survive.';
    const ov = this.showModal(`<div class="panel center-col death"><h1>YOU DIED</h1><p style="font-size:18px">${msg}</p><p class="sub" style="text-transform:none">You will respawn at your last shelter or in Haven. Your gear is kept.</p><button class="btn primary">Respawn</button></div>`, null, { z: 38 });
    this.modalSticky = true;
    ov.querySelector('.btn').addEventListener('click', () => {
      this.modalSticky = false;
      this.closeModal();
      this.game.player.respawn();
      this.game.requestPointer();
    });
  }
  showPause(show) {
    if (!show) { if (this.pauseEl) { this.pauseEl.remove(); this.pauseEl = null; } return; }
    if (this.pauseEl) return;
    const el = document.createElement('div');
    el.className = 'overlay';
    el.style.zIndex = 36;
    this.pauseEl = el;
    document.body.appendChild(el);
    this.renderPauseMain();
  }
  renderPauseMain() {
    const el = this.pauseEl;
    el.innerHTML = `<div class="panel center-col"><h2 class="title">Paused</h2>
      <button class="btn primary" data-a="resume">Resume</button>
      <button class="btn" data-a="save">Save Game</button>
      <button class="btn" data-a="settings">Settings</button>
      <button class="btn" data-a="controls">Controls</button>
      <button class="btn danger" data-a="menu">Return to Main Menu</button>
      <div class="sub" style="text-transform:none;margin-top:6px">World: ${esc(this.game.save.meta.name)} · Day ${this.game.day}</div></div>`;
    el.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', () => {
      const a = b.dataset.a;
      this.game.audio.play('click');
      if (a === 'resume') this.game.togglePause();
      else if (a === 'save') this.game.save.save();
      else if (a === 'settings') { el.innerHTML = '<div class="panel win" style="width:620px"></div>'; renderSettings(el.firstChild, this.game.settings, () => this.renderPauseMain(), true); }
      else if (a === 'controls') { el.innerHTML = `<div class="panel win" style="width:560px"><div class="win-head"><h2 class="title">Controls</h2></div>${controlsHTML()}<button class="btn" style="margin-top:14px">Back</button></div>`; el.querySelector('.btn').addEventListener('click', () => this.renderPauseMain()); }
      else if (a === 'menu') {
        el.innerHTML = `<div class="panel center-col"><h2 class="title">Leave World?</h2><p>Save your progress before returning to the main menu?</p>
          <button class="btn primary" data-b="save">Save & Quit</button><button class="btn danger" data-b="quit">Quit Without Saving</button><button class="btn" data-b="back">Cancel</button></div>`;
        el.querySelectorAll('[data-b]').forEach((bb) => bb.addEventListener('click', () => {
          if (bb.dataset.b === 'back') return this.renderPauseMain();
          if (bb.dataset.b === 'save') this.game.save.save(true);
          window.location.reload();
        }));
      }
    }));
  }

  // ======================================================= panels
  openPanel(name, arg) {
    const g = this.game;
    if (g.building.active) g.building.close();
    this.panel = name;
    if (name === 'crafting' && arg) this.craftCat = arg;
    this.overlay.classList.remove('hidden');
    g.releasePointer();
    g.audio.play('click');
    this.renderPanel();
  }
  closePanel() {
    this.panel = null;
    this.chest = null;
    this.overlay.classList.add('hidden');
    this.hideTip();
    if (!this.modalOpen && this.game.state === 'playing') this.game.requestPointer();
  }
  togglePanel(name) { if (this.panel === name) this.closePanel(); else this.openPanel(name); }
  openChest(s) { this.chest = s; this.openPanel('chest'); }

  renderPanel() {
    const w = this.win;
    w.style.width = '';
    switch (this.panel) {
      case 'inventory': this.renderInventory(); break;
      case 'crafting': this.renderCrafting(); break;
      case 'map': this.renderMap(); break;
      case 'character': this.renderCharacter(); break;
      case 'chest': this.renderChest(); break;
      default: break;
    }
    w.querySelectorAll('[data-close]').forEach((x) => x.addEventListener('click', () => this.closePanel()));
  }
  head(title, key) { return `<div class="win-head"><h2 class="title">${title}</h2><span class="x" data-close>[${key}] CLOSE ✕</span></div>`; }

  slotHTML(ref, stack, extraCls = '', placeholder = '') {
    const attrs = ref.type === 'equip' ? `data-type="equip" data-key="${ref.key}"` : `data-type="${ref.type}" data-i="${ref.i}"`;
    const rare = stack && ITEMS[stack.id].rare ? ' rare' : '';
    return `<div class="islot ${extraCls}${rare}" ${attrs}>${stack ? `<img src="${iconURL(stack.id)}">${stack.qty > 1 ? `<span class="qty">${stack.qty}</span>` : ''}` : placeholder}</div>`;
  }
  refFromEl(el) {
    if (!el || !el.dataset || !el.dataset.type) return null;
    if (el.dataset.type === 'equip') return { type: 'equip', key: el.dataset.key };
    if (el.dataset.type === 'chest') return { type: 'chest', i: +el.dataset.i, chest: this.chest };
    return { type: 'slot', i: +el.dataset.i };
  }
  bindSlots(container) {
    const inv = this.game.inventory;
    container.querySelectorAll('.islot').forEach((el) => {
      const ref = this.refFromEl(el);
      el.addEventListener('mousedown', (e) => {
        const st = inv.get(ref);
        if (!st) return;
        if (e.button === 2) { this.useRef(ref); return; }
        if (e.button !== 0) return;
        if (e.shiftKey) { this.quickTransfer(ref); return; }
        this.drag = { ref, x: e.clientX, y: e.clientY, started: false, split: e.ctrlKey };
        e.preventDefault();
      });
      el.addEventListener('contextmenu', (e) => e.preventDefault());
      el.addEventListener('mouseenter', () => { const st = inv.get(ref); this.showDetails(st, ref); });
    });
  }
  useRef(ref) {
    const inv = this.game.inventory;
    if (ref.type === 'slot') inv.use(ref.i);
    else if (ref.type === 'equip') inv.unequip(ref.key);
    else if (ref.type === 'chest') this.quickTransfer(ref);
  }
  quickTransfer(ref) {
    const inv = this.game.inventory;
    if (this.chest) {
      if (ref.type === 'chest') {
        const st = inv.get(ref);
        const added = inv.add(st.id, st.qty, { silent: true });
        st.qty -= added; if (st.qty <= 0) inv.set(ref, null);
      } else if (ref.type === 'slot') {
        const st = inv.get(ref);
        const items = this.chest.items;
        let left = st.qty;
        for (let i = 0; i < items.length && left > 0; i++) if (items[i]?.id === st.id) { const n = Math.min(inv.stackOf(st.id) - items[i].qty, left); items[i].qty += n; left -= n; }
        for (let i = 0; i < items.length && left > 0; i++) if (!items[i]) { const n = Math.min(inv.stackOf(st.id), left); items[i] = { id: st.id, qty: n }; left -= n; }
        st.qty = left; if (left <= 0) inv.set(ref, null);
      }
      inv.changed();
      return;
    }
    if (ref.type === 'slot') inv.quickMove(ref.i);
    else if (ref.type === 'equip') inv.unequip(ref.key);
  }
  onDragMove(e) {
    const d = this.drag;
    if (!d) return;
    if (!d.started && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) {
      d.started = true;
      const st = this.game.inventory.get(d.ref);
      if (!st) { this.drag = null; return; }
      d.ghost = document.createElement('img');
      d.ghost.className = 'drag-ghost';
      d.ghost.src = iconURL(st.id);
      document.body.appendChild(d.ghost);
    }
    if (d.ghost) { d.ghost.style.left = `${e.clientX}px`; d.ghost.style.top = `${e.clientY}px`; }
  }
  onDragEnd(e) {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    if (d.ghost) d.ghost.remove();
    if (!d.started) return;
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('.islot');
    const to = this.refFromEl(el);
    if (to) this.game.inventory.move(d.ref, to, d.split);
  }
  showDetails(st, ref) {
    const box = this.win.querySelector('.details');
    if (!box) return;
    if (!st) return;
    const d = ITEMS[st.id];
    const extra = [];
    if (d.weapon) extra.push(`Damage: <b>${d.weapon.dmg}</b>`);
    if (d.armor) extra.push(`Armor: <b>+${d.armor}</b>`);
    if (d.block) extra.push(`Block: <b>${Math.round(d.block * 100)}%</b>`);
    if (d.grapple) extra.push(`Range: <b>${d.grapple.range}m</b> · Reel: <b>${d.grapple.reel}</b>`);
    if (d.tool) extra.push(`Gathering power: <b>${d.power}</b>`);
    const hint = d.equip ? 'Right-click to equip' : d.food || d.med || d.use ? 'Right-click to use' : d.throwable ? 'Put on hotbar, select and left-click to throw' : d.cat === 'Trap' ? 'Select on hotbar or place via build menu (B)' : '';
    box.innerHTML = `<img src="${iconURL(st.id)}"><div class="dn">${esc(d.name)}</div><div class="dc">${d.cat}${st.qty > 1 ? ` · ×${st.qty}` : ''}</div><div class="dd">${esc(d.desc)}</div><div class="stats">${extra.join('<br>')}</div><div class="sub" style="text-transform:none;margin-top:10px">${hint}<br>Shift-click: quick move · Ctrl-drag: split stack</div>${ref && ref.type === 'slot' ? '<button class="btn small danger" data-drop style="margin-top:10px">Drop</button>' : ''}`;
    box.querySelector('[data-drop]')?.addEventListener('click', () => {
      const inv = this.game.inventory;
      const s = inv.get(ref);
      if (!s) return;
      const p = this.game.player.position.clone(); p.y += 1;
      p.addScaledVector(this.game.player.forward, 1.2);
      this.game.pickups.spawn(s.id, s.qty, p);
      inv.set(ref, null);
      inv.changed();
    });
  }
  hideTip() {}

  renderInventory() {
    const g = this.game, inv = g.inventory, pr = g.progression;
    this.win.style.width = '';
    let grid = '';
    for (let i = 0; i < 40; i++) {
      const locked = i >= inv.size;
      grid += this.slotHTML({ type: 'slot', i }, locked ? null : inv.slots[i], (i < HOTBAR ? 'hb' : '') + (locked ? ' locked' : ''), i < HOTBAR ? `<span class="ph">${i + 1}</span>` : '');
    }
    const equip = EQUIP_SLOTS.map((k) => `<div class="eq">${this.slotHTML({ type: 'equip', key: k }, inv.equipment[k], '', `<span class="ph">${EQUIP_LABEL[k]}</span>`)}${EQUIP_LABEL[k]}</div>`).join('');
    const w = g.combat.heldWeapon();
    const gr = g.player.grapple.stats();
    this.win.innerHTML = `${this.head('Inventory', 'I')}
      <div class="inv-wrap">
        <div><div class="sub" style="margin-bottom:6px">Equipment</div><div class="equip">${equip}</div>
          <div class="stats">Armor: <b>${inv.armor()}</b> (${Math.round((inv.armor() / (inv.armor() + 60)) * 100)}% dmg reduction)<br>Held weapon: <b>${w.id ? ITEMS[w.id].name : 'Fists'}</b> (${w.dmg} dmg)<br>Grapple range: <b>${gr ? Math.round(gr.range) + 'm' : 'No rig'}</b><br>Level <b>${pr.level}</b></div></div>
        <div><div class="sub" style="margin-bottom:6px">Hotbar (top row) &amp; Backpack — ${inv.size} slots</div><div class="grid">${grid}</div>
          <div class="sub" style="text-transform:none;margin-top:8px">Drag items to move or equip · Right-click to use/equip · Number keys select hotbar items in-game</div></div>
        <div class="details"><div class="sub">Hover an item to see its details.</div></div>
      </div>`;
    this.bindSlots(this.win);
  }

  renderChest() {
    const inv = this.game.inventory, ch = this.chest;
    if (!ch || ch.destroyed) { this.closePanel(); return; }
    let cgrid = '', igrid = '';
    for (let i = 0; i < ch.items.length; i++) cgrid += this.slotHTML({ type: 'chest', i }, ch.items[i]);
    for (let i = 0; i < inv.size; i++) igrid += this.slotHTML({ type: 'slot', i }, inv.slots[i], i < HOTBAR ? 'hb' : '');
    this.win.innerHTML = `${this.head('Storage Chest', 'ESC')}
      <div class="inv-wrap"><div><div class="sub" style="margin-bottom:6px">Chest</div><div class="grid">${cgrid}</div>
      <div class="sub" style="margin:12px 0 6px">Your inventory</div><div class="grid">${igrid}</div>
      <div class="sub" style="text-transform:none;margin-top:8px">Drag between grids · Shift-click to transfer a stack</div></div>
      <div class="details"><div class="sub">Hover an item to see its details.</div></div></div>`;
    this.bindSlots(this.win);
  }

  renderCrafting() {
    const g = this.game, cr = g.crafting;
    const list = cr.recipesIn(this.craftCat);
    if (!this.craftSel || !list.includes(this.craftSel)) this.craftSel = list[0];
    const cats = CATEGORIES.map((c) => `<div class="tab ${c === this.craftCat ? 'on' : ''}" data-cat="${c}">${c}</div>`).join('');
    const rows = list.map((r, i) => {
      const st = cr.status(r);
      const cls = st.ok ? 'ok' : !st.levelOk || !st.unlockOk ? 'lock' : 'no';
      const txt = st.ok ? 'Ready' : !st.levelOk ? `Lv ${r.level}` : !st.unlockOk ? 'Locked' : st.missing.length ? 'Missing' : 'Station';
      return `<div class="recipe ${r === this.craftSel ? 'on' : ''}" data-r="${i}"><img src="${iconURL(r.out[0])}"><span class="rn">${esc(ITEMS[r.out[0]].name)}${r.out[1] > 1 ? ` ×${r.out[1]}` : ''}</span><span class="rs ${cls}">${txt}</span></div>`;
    }).join('');
    const r = this.craftSel;
    let detail = '<div class="sub">Select a recipe</div>';
    if (r) {
      const st = cr.status(r), d = ITEMS[r.out[0]];
      const reqs = r.req.map(([id, q]) => { const have = g.inventory.count(id); return `<div class="req"><img src="${iconURL(id)}"><span class="${have >= q ? 'ok' : 'no'}">${have}/${q}</span> ${esc(ITEMS[id].name)}</div>`; }).join('');
      const conds = [];
      if (r.station) conds.push(`<span class="${st.stationOk ? 'ok' : 'no'}">Requires ${r.station === 'campfire' ? 'a campfire or forge' : 'a workbench'} nearby</span>`);
      if (r.level) conds.push(`<span class="${st.levelOk ? 'ok' : 'no'}">Requires level ${r.level}</span>`);
      if (r.unlock) conds.push(`<span class="${st.unlockOk ? 'ok' : 'no'}">${st.unlockOk ? 'Unlocked' : r.unlockText}</span>`);
      detail = `<img src="${iconURL(r.out[0])}"><div class="dn">${esc(d.name)}${r.out[1] > 1 ? ` ×${r.out[1]}` : ''}</div><div class="dc">${d.cat}</div><div class="dd">${esc(d.desc)}</div>
        <div class="sub" style="margin:8px 0 4px">Requirements</div>${reqs}<div style="margin-top:6px;font-size:14px">${conds.join('<br>')}</div>
        <div style="display:flex;gap:6px;margin-top:12px"><button class="btn primary small" data-craft="1" ${st.ok ? '' : 'disabled'}>Craft</button><button class="btn small" data-craft="5" ${st.ok ? '' : 'disabled'}>Craft ×5</button></div>`;
    }
    this.win.innerHTML = `${this.head('Crafting', 'C')}<div class="tabs" style="flex-wrap:wrap">${cats}</div>
      <div class="craft-wrap"><div class="recipes">${rows || '<div class="sub">No recipes</div>'}</div><div class="details" style="width:290px">${detail}</div></div>
      <div class="sub" style="text-transform:none;margin-top:8px">Haven's plaza has a public workbench and forge. Build your own with B.</div>`;
    this.win.querySelectorAll('[data-cat]').forEach((t) => t.addEventListener('click', () => { this.craftCat = t.dataset.cat; this.craftSel = null; this.renderCrafting(); }));
    this.win.querySelectorAll('[data-r]').forEach((t) => t.addEventListener('click', () => { this.craftSel = list[+t.dataset.r]; this.renderCrafting(); }));
    this.win.querySelectorAll('[data-craft]').forEach((b) => b.addEventListener('click', () => { cr.craft(this.craftSel, +b.dataset.craft); this.renderCrafting(); }));
    this.win.querySelectorAll('[data-close]').forEach((x) => x.addEventListener('click', () => this.closePanel()));
  }

  renderMap() {
    this.win.innerHTML = `${this.head('World Map — Calder Basin', 'M')}<div class="mapwrap"><canvas id="map-canvas" width="640" height="640"></canvas></div>
      <div class="legend"><span style="color:var(--amber2)">◆ Mission</span><span style="color:#fff">▲ You</span><span style="color:#7ad0c8">● Discovered location</span><span style="color:#d0a060">■ Your structures</span><span style="color:#ff6a50">● Colossal (nearby)</span><span>Unexplored areas are dark</span></div>`;
    this.drawMap();
  }
  drawMap() {
    const cv = this.win.querySelector('#map-canvas');
    if (!cv) return;
    const g = this.game, ctx = cv.getContext('2d'), S = 640;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(g.world.mapCanvas, 0, 0, S, S);
    const toM = (x, z) => [((x + 320) / 640) * S, ((z + 320) / 640) * S];
    // fog of war
    ctx.fillStyle = 'rgba(8,10,12,0.82)';
    const cs = S / 64;
    for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) if (!g.world.explored[j * 64 + i]) ctx.fillRect(i * cs, j * cs, cs + 0.5, cs + 0.5);
    // grid
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    for (let k = 0; k <= 8; k++) { ctx.beginPath(); ctx.moveTo(k * S / 8, 0); ctx.lineTo(k * S / 8, S); ctx.moveTo(0, k * S / 8); ctx.lineTo(S, k * S / 8); ctx.stroke(); }
    // structures
    ctx.fillStyle = '#d0a060';
    for (const s of g.building.structures) { const [x, y] = toM(s.x, s.z); ctx.fillRect(x - 2, y - 2, 4, 4); }
    // locations
    ctx.font = 'bold 12px Rajdhani, sans-serif';
    ctx.textAlign = 'center';
    for (const loc of LOCATIONS) {
      if (!g.world.discovered.has(loc.id)) continue;
      const [x, y] = toM(loc.x, loc.z);
      ctx.fillStyle = loc.id === 'haven' ? '#e0b050' : '#7ad0c8';
      ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0b0e10'; ctx.fillText(loc.icon, x, y + 4);
      ctx.fillStyle = '#f0ece0'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
      ctx.strokeText(loc.name, x, y - 11); ctx.fillText(loc.name, x, y - 11);
    }
    // colossals near the player
    const p = g.player.position;
    for (const c of g.creatures.list) {
      if (c.dead || Math.hypot(c.pos.x - p.x, c.pos.z - p.z) > 90) continue;
      const [x, y] = toM(c.pos.x, c.pos.z);
      ctx.fillStyle = c.def.boss ? '#c060ff' : '#ff6a50';
      ctx.beginPath(); ctx.arc(x, y, c.def.boss ? 6 : 4, 0, Math.PI * 2); ctx.fill();
    }
    // spawn point
    const sp = g.player.spawnPoint;
    { const [x, y] = toM(sp.x, sp.z); ctx.strokeStyle = '#6fb35a'; ctx.lineWidth = 2; ctx.strokeRect(x - 4, y - 4, 8, 8); }
    // mission marker
    const mk = g.missions.markerFor();
    if (mk) {
      const [x, y] = toM(mk.x, mk.z);
      const r = 8 + Math.sin(performance.now() / 200) * 2;
      ctx.fillStyle = '#f0c060';
      ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    // player
    const [px, py] = toM(p.x, p.z);
    const yaw = g.cameraRig.yaw;
    ctx.save(); ctx.translate(px, py); ctx.rotate(-yaw + Math.PI);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#c8c4b0'; ctx.font = 'bold 14px Rajdhani'; ctx.fillText('N', S / 2, 16);
  }

  renderCharacter() {
    const g = this.game, pr = g.progression, p = g.player, inv = g.inventory;
    const tabs = [['stats', 'Character'], ['achievements', 'Achievements'], ['journal', 'Journal']].map(([k, l]) => `<div class="tab ${this.charTab === k ? 'on' : ''}" data-tab="${k}">${l}</div>`).join('');
    let body = '';
    if (this.charTab === 'stats') {
      const perks = Object.entries(PERKS).map(([k, d]) => `<div class="perk"><div class="pi"><div class="pn">${d.name}</div><div class="pd">${d.desc}</div><div class="pips">${Array.from({ length: d.max }, (_, i) => `<div class="pip ${i < pr.perks[k] ? 'on' : ''}"></div>`).join('')}</div></div><button class="btn small" data-perk="${k}" ${pr.points > 0 && pr.perks[k] < d.max ? '' : 'disabled'}>+</button></div>`).join('');
      const k = pr.stats.kills;
      const equip = EQUIP_SLOTS.map((key) => `<div class="eq">${this.slotHTML({ type: 'equip', key }, inv.equipment[key], '', `<span class="ph">${EQUIP_LABEL[key]}</span>`)}${EQUIP_LABEL[key]}</div>`).join('');
      body = `<div class="char-wrap"><div>
          <div class="sub">Survivor</div>
          <div style="font-size:30px;font-family:var(--display);color:var(--amber)">LEVEL ${pr.level}</div>
          <div class="xpbar" style="height:8px;margin:6px 0"><div style="width:${(pr.xp / pr.xpFor(pr.level)) * 100}%"></div></div>
          <div class="sub" style="text-transform:none">${pr.xp} / ${pr.xpFor(pr.level)} XP · ${pr.points} skill point(s)</div>
          <div class="stats">Health <b>${Math.ceil(p.health)}/${p.maxHealth}</b> · Stamina <b>${Math.round(p.maxStamina)}</b><br>Hunger <b>${Math.round(g.survival.hunger)}%</b> · Thirst <b>${Math.round(g.survival.thirst)}%</b><br>Armor <b>${inv.armor()}</b><br>
          Colossals defeated <b>${k.total}</b> (W ${k.wanderer || 0} · H ${k.hunter || 0} · A ${k.armored || 0} · B ${k.brute || 0})<br>Weak point strikes <b>${pr.stats.napeHits}</b> · Grapples <b>${pr.stats.grapples}</b><br>Structures built <b>${pr.stats.built}</b> · Items crafted <b>${pr.stats.crafted}</b><br>Locations <b>${g.world.discovered.size}/${LOCATIONS.length}</b> · Days survived <b>${g.day}</b></div>
          <div class="sub" style="margin:12px 0 6px">Equipment</div><div class="equip" style="grid-template-columns:repeat(3,64px)">${equip}</div>
        </div><div><div class="sub" style="margin-bottom:6px">Skills — spend points earned by levelling up</div>${perks}</div></div>`;
    } else if (this.charTab === 'achievements') {
      body = `<div class="ach" style="max-height:440px;width:640px">${ACHIEVEMENTS.map((a) => `<div class="${pr.achievements.has(a.id) ? 'on' : ''}"><b>${pr.achievements.has(a.id) ? '🏆 ' : '🔒 '}${a.name}</b>${a.desc}</div>`).join('')}</div>`;
    } else {
      const read = [...pr.notesRead];
      body = `<div style="width:640px"><div class="sub" style="margin-bottom:6px">Recovered documents (${read.length}/${Object.keys(NOTES).length})</div><div class="journal" style="max-height:420px">${read.map((id) => `<div data-note="${id}">📜 ${esc(NOTES[id].title)}</div>`).join('') || '<div class="sub">No notes found yet. Search abandoned places.</div>'}</div></div>`;
    }
    this.win.innerHTML = `${this.head('Character', 'TAB')}<div class="tabs">${tabs}</div>${body}`;
    this.win.querySelectorAll('[data-tab]').forEach((t) => t.addEventListener('click', () => { this.charTab = t.dataset.tab; this.renderCharacter(); }));
    this.win.querySelectorAll('[data-perk]').forEach((b) => b.addEventListener('click', () => { pr.spend(b.dataset.perk); this.renderCharacter(); }));
    this.win.querySelectorAll('[data-note]').forEach((n) => n.addEventListener('click', () => { const d = NOTES[n.dataset.note]; this.showNote(d.title, d.text); }));
    this.win.querySelectorAll('[data-close]').forEach((x) => x.addEventListener('click', () => this.closePanel()));
    this.bindSlots(this.win);
  }

  // ======================================================= build bar
  showBuildBar(show) {
    this.$('.buildbar').classList.toggle('hidden', !show);
    this.$('.buildhint').classList.toggle('hidden', !show);
    this.$('.hotbar').style.opacity = show ? '0.35' : '1';
    if (show) this.updateBuildBar();
  }
  updateBuildBar() {
    const b = this.game.building;
    this.$('.buildbar').innerHTML = BUILD_ORDER.map((t, i) => {
      const d = STRUCTURES[t];
      const cost = d.cost.map(([id, q]) => `${q} ${ITEMS[id].name}`).join(', ');
      return `<div class="bcard ${i === b.selected ? 'sel' : ''} ${b.canAfford(t) ? '' : 'na'}"><div class="bk">${i < 10 ? (i + 1) % 10 : ''}</div><div class="bnm">${d.name}</div><div class="bc">${cost}</div></div>`;
    }).join('');
  }
  updateBuildHint(reason, hover) {
    const b = this.game.building;
    const d = STRUCTURES[BUILD_ORDER[b.selected]];
    this.$('.buildhint').innerHTML = `<b>${d.name}</b> — ${esc(d.desc)}<br>${reason ? `<span class="bad">${esc(reason)}</span>` : '<span style="color:#8f8">Left-click to place</span>'} · R rotate · Wheel/1-0 select${hover ? ` · <b>X</b> dismantle ${STRUCTURES[hover.type].name}` : ''} · B/Esc exit`;
  }
}
