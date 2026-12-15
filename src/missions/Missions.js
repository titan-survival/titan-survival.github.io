import * as THREE from 'three';
import { LOC, HAVEN, UNDERGROUND } from '../world/Locations.js';
import { OUTPOST_CACHES, SURVIVOR_SPOTS, RESONANCE_SPOTS } from '../world/Structures.js';
import { ITEMS } from '../inventory/Items.js';
import { createCharacter } from '../player/CharacterModel.js';

const VOSS = 'Commander Voss';

export const MISSIONS = [
  {
    id: 'm1', title: 'Beyond the Wall',
    summary: 'Prove you can survive outside the walls.',
    brief: [
      [VOSS, 'So you are the new scavenger. Good. Haven needs every pair of hands that can hold a blade.'],
      [VOSS, 'Before I send you anywhere dangerous, prove you can survive out there. Gather wood and stone, craft yourself an axe, and get a campfire burning.'],
      [VOSS, 'Your Vector Rig is already strapped on. Press F to fire a hook at anything solid, hold Space to reel in. Stay off the ground when the giants are near.'],
    ],
    done: [[VOSS, 'Not bad. You might live longer than the last one. Come to think of it, I have a real job for you.']],
    objectives: [
      { id: 'wood', text: 'Gather wood from trees (E)', type: 'have', item: 'wood', count: 6 },
      { id: 'stone', text: 'Gather stone from rocks (E)', type: 'have', item: 'stone', count: 4 },
      { id: 'fiber', text: 'Gather plant fiber from tall grass', type: 'have', item: 'fiber', count: 2 },
      { id: 'axe', text: 'Craft a Stone Axe (C)', type: 'craft', item: 'stone_axe', count: 1 },
      { id: 'fire', text: 'Build a Campfire (B)', type: 'build', item: 'campfire', count: 1 },
    ],
    reward: { xp: 150, items: [['noise_flare', 2], ['bandage', 2], ['plank', 8], ['empty_flask', 1]] },
  },
  {
    id: 'm2', title: 'The Outpost',
    summary: 'Recover the sealed supply caches from Outpost Kestrel.',
    brief: [
      [VOSS, 'Three winters ago we lost Outpost Kestrel, south-west of here. The garrison sealed their supply caches before they fled.'],
      [VOSS, "There are three caches. Bring back what's inside — we need the blast powder. And find the commander's log. I want to know what happened."],
    ],
    done: [[VOSS, '...They were pulling the tower apart looking for something. That matches what our scouts report.'], [VOSS, 'Use that powder well. Our smiths can now build Shatter Lances — explosive spears that crack even armoured hide.']],
    objectives: [
      { id: 'reach', text: 'Travel to Outpost Kestrel', type: 'reach', loc: 'outpost' },
      { id: 'caches', text: 'Recover the supply caches', type: 'interact', tag: 'outpost_cache', count: 3 },
      { id: 'log', text: "Read the commander's log", type: 'note', note: 'outpost_log', marker: [-147, 227] },
    ],
    reward: { xp: 320, items: [['shatter_lance', 2], ['iron_ingot', 4], ['blast_powder', 3]], unlock: 'lance', unlockText: 'Shatter Lance recipe unlocked' },
  },
  {
    id: 'm3', title: 'Lost Survivors',
    summary: 'Find the survivors hiding in Millbrook.',
    brief: [
      [VOSS, 'A signal mirror flashed from Millbrook last night. Someone is still alive out there, east past the river.'],
      [VOSS, 'Find them. Get them pointed toward Haven. Watch yourself — the village is on a Wanderer path.'],
    ],
    done: [[VOSS, 'Three more mouths to feed, and three more people who remember the old days. Thank you.'], [VOSS, 'One of them mentioned strange stones in the Whispering Woods. Stones that hum.']],
    objectives: [
      { id: 'reach', text: 'Travel to Millbrook', type: 'reach', loc: 'millbrook' },
      { id: 'survivors', text: 'Find the survivors hiding in the houses', type: 'interact', tag: 'survivor', count: 3 },
    ],
    reward: { xp: 380, items: [['medkit', 2], ['satchel', 1], ['ration', 3]] },
  },
  {
    id: 'm4', title: 'The Forest',
    summary: 'Investigate the unusual Colossal activity in the Whispering Woods.',
    brief: [
      [VOSS, 'Scouts say the Colossals in the Whispering Woods are behaving strangely — circling one clearing, the Hollow Grove.'],
      [VOSS, "Find out what's drawing them. If it's those humming stones, break them."],
    ],
    done: [[VOSS, 'Relays... broadcasting something from the mountains. And a Hunter guarding them.'], [VOSS, "Take this improved rig. You've earned it."]],
    objectives: [
      { id: 'reach', text: 'Find the Hollow Grove in the Whispering Woods', type: 'reach', loc: 'grove' },
      { id: 'stones', text: 'Disrupt the resonance obelisks', type: 'interact', tag: 'resonance', count: 3 },
      { id: 'stalker', text: 'Defeat the Stalker (Hunter)', type: 'kill', tag: 'stalker' },
    ],
    reward: { xp: 520, items: [['grapple_mk2', 1], ['leather_vest', 1], ['shatter_lance', 1]] },
  },
  {
    id: 'm5', title: 'Defense of Haven',
    summary: 'Defend the settlement from an approaching Brute.',
    brief: [
      [VOSS, 'Breaking those relays got something angry. A Brute is heading straight for the east gate.'],
      [VOSS, 'Return to Haven and report to me. We hold the gate, or we lose everything.'],
    ],
    done: [[VOSS, 'The gate holds. Haven owes you its life.'], [VOSS, 'Now... I have to tell you something. About my brother, and the mine in the mountains.']],
    objectives: [
      { id: 'talk', text: 'Return to Haven and speak with Commander Voss', type: 'talk', marker: [-25.5, 150] },
      { id: 'defend', text: 'Defeat the Brute before it breaches the east gate', type: 'kill', tag: 'siege_brute' },
    ],
    reward: { xp: 650, items: [['shard', 4], ['medkit', 2], ['shatter_lance', 2]] },
  },
  {
    id: 'm6', title: 'The Ancient One',
    summary: 'Discover the source of the Colossals and end it.',
    brief: [
      [VOSS, 'My brother Elan led Project MERIDIAN at the Hollow Caverns, north at the foot of the Greyspine. Whatever they found down there, it started all of this.'],
      [VOSS, 'Go into the caverns. Find their archive. If there is a way to stop the Colossals, it will be there.'],
    ],
    done: [[VOSS, "It's over. The giants are kneeling all across the basin. Elan... you can rest now."], [VOSS, 'You did what an entire Republic could not. Welcome home, survivor.']],
    objectives: [
      { id: 'cave', text: 'Descend into the Hollow Caverns', type: 'flag', flag: 'entered_caverns', marker: [-60, -183] },
      { id: 'archive', text: 'Search the MERIDIAN archive', type: 'interact', tag: 'archive', count: 1 },
      { id: 'barrier', text: 'Lower the Pulse barrier at the Maw', type: 'flag', flag: 'barrier', marker: [41, -213] },
      { id: 'ancient', text: 'Defeat the Progenitor', type: 'kill', tag: 'ancient', marker: [40, -258] },
    ],
    reward: { xp: 2500, items: [['titan_edge', 1]] },
  },
];
const BY_ID = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));

export class Missions {
  constructor(game) {
    this.game = game;
    this.activeId = null;
    this.objIndex = 0;
    this.progress = 0;
    this.completed = [];
    this.flags = new Set();
    this.collected = {}; // per tag: indices already done
    this.objects = [];
    this.nextTimer = 0;
    this.nextId = null;
    this.gate = { hp: 1000, max: 1000, pos: new THREE.Vector3(HAVEN.x + HAVEN.half + 4, HAVEN.ground, HAVEN.z), alive: true, damage: (n) => this.damageGate(n) };
    const ev = game.events;
    ev.on('inventory:changed', () => this.check());
    ev.on('craft', (d) => this.onEvent('craft', d.id, d.count));
    ev.on('build', (d) => this.onEvent('build', d.type, 1));
    ev.on('kill', (d) => this.onEvent('kill', d.tag, 1));
    ev.on('note', (d) => this.onEvent('note', d.id, 1));
    ev.on('enter', (d) => this.onEvent('reach', d.id, 1));
  }
  get mission() { return BY_ID[this.activeId]; }
  get objective() { return this.mission?.objectives[this.objIndex]; }

  start(id, silent = false) {
    this.activeId = id;
    this.objIndex = 0;
    this.progress = 0;
    this.collected = {};
    const m = this.mission;
    if (!silent) {
      this.game.ui.banner('NEW MISSION', m.title);
      this.game.audio.play('mission');
      this.game.ui.showDialogue(null, m.brief);
    }
    this.onObjectiveStart();
    this.game.ui.updateMission();
  }

  onEvent(type, key, n) {
    const o = this.objective;
    if (!o) return;
    if (o.type === type && (o.item === key || o.tag === key || o.note === key || o.loc === key)) {
      if (type === 'reach' || type === 'note') this.advance();
      else { this.progress += n; if (this.progress >= (o.count || 1)) this.advance(); else this.game.ui.updateMission(); }
    }
  }
  check() {
    const o = this.objective;
    if (!o) return;
    if (o.type === 'have' && this.game.inventory.count(o.item) >= o.count) this.advance();
    else if (o.type === 'flag' && this.flags.has(o.flag)) this.advance();
    else if (o.type === 'reach' && this.game.world.discovered.has(o.loc) && this.isNear(LOC[o.loc])) this.advance();
    else if (o.type === 'note' && this.game.progression.notesRead.has(o.note)) this.advance();
    else this.game.ui?.updateMission();
  }
  isNear(loc) { const p = this.game.player.position; return Math.hypot(p.x - loc.x, p.z - loc.z) < loc.r + 5; }
  setFlag(f) { this.flags.add(f); this.check(); }

  advance() {
    const o = this.objective;
    this.game.audio.play('objective');
    this.game.ui.toast(`Objective complete: ${o.text}`, 'good');
    this.game.progression.addXP(25, 'Objective');
    this.objIndex++;
    this.progress = 0;
    if (this.objIndex >= this.mission.objectives.length) { this.complete(); return; }
    this.onObjectiveStart();
    this.game.ui.updateMission();
    setTimeout(() => this.check(), 50);
  }

  complete() {
    const g = this.game, m = this.mission;
    this.clearObjects();
    this.completed.push(m.id);
    const r = m.reward;
    g.progression.addXP(r.xp, 'Mission complete');
    for (const [id, q] of r.items || []) g.inventory.add(id, q, { silent: true });
    if (r.unlock) g.progression.unlocks.add(r.unlock);
    g.ui.banner('MISSION COMPLETE', m.title);
    g.audio.play('missionComplete');
    const rewardText = (r.items || []).map(([id, q]) => `${q}× ${ITEMS[id].name}`).join(', ');
    setTimeout(() => g.ui.toast(`Rewards: ${rewardText}${r.unlock ? ` — ${r.unlockText}` : ''}`, 'good', 6000), 1500);
    g.ui.showDialogue(null, m.done);
    this.activeId = null;
    if (m.id === 'm3') this.spawnRescuedInHaven();
    if (m.id === 'm6') { this.flags.add('pulse_silenced'); setTimeout(() => g.ui.showVictory(), 4000); }
    const idx = MISSIONS.findIndex((x) => x.id === m.id);
    if (MISSIONS[idx + 1]) { this.nextId = MISSIONS[idx + 1].id; this.nextTimer = 6; }
    g.ui.updateMission();
    g.save.autosave();
  }

  update(dt) {
    if (this.nextId) {
      this.nextTimer -= dt;
      if (this.nextTimer <= 0 && !this.game.ui.dialogueOpen) { const id = this.nextId; this.nextId = null; this.start(id); }
    }
    const o = this.objective;
    if (!o) return;
    if (o.type === 'flag' || o.type === 'reach') { this.checkT = (this.checkT || 0) - dt; if (this.checkT <= 0) { this.checkT = 1; this.check(); } }
    if (this.activeId === 'm5' && o.id === 'defend' && !this.game.creatures.findByTag('siege_brute') && !this.spawnPending) this.spawnSiege();
    if (this.activeId === 'm6' && o.id === 'ancient' && !this.game.creatures.findByTag('ancient')) {
      const p = this.game.player.position;
      if (Math.hypot(p.x - LOC.maw.x, p.z - LOC.maw.z) < 120) this.spawnAncient();
    }
    if (this.activeId === 'm4' && o.id === 'stalker' && !this.game.creatures.findByTag('stalker')) this.spawnStalker();
  }

  // ---------- objective setup ----------
  onObjectiveStart() {
    this.clearObjects();
    const o = this.objective;
    if (!o) return;
    const g = this.game;
    const done = this.collected[o.tag] || [];
    if (o.tag === 'outpost_cache') {
      OUTPOST_CACHES.forEach(([x, z], i) => { if (!done.includes(i)) this.spawnCache(x, z, i); });
      this.progress = done.length;
    } else if (o.tag === 'survivor') {
      SURVIVOR_SPOTS.forEach(([x, z], i) => { if (!done.includes(i)) this.spawnSurvivor(x, z, i); });
      this.progress = done.length;
    } else if (o.tag === 'resonance') {
      RESONANCE_SPOTS.forEach(([x, z], i) => { if (!done.includes(i)) this.spawnObelisk(x, z, i); });
      this.progress = done.length;
    } else if (o.tag === 'archive') {
      // archive console already exists in the caverns
    }
    void g;
  }
  clearObjects() {
    for (const ob of this.objects) {
      if (ob.mesh) this.game.scene.remove(ob.mesh);
      if (ob.it) this.game.interactions.remove(ob.it);
    }
    this.objects = [];
  }
  markCollected(tag, i) { (this.collected[tag] ||= []).push(i); }
  removeObject(ob) {
    if (ob.mesh) this.game.scene.remove(ob.mesh);
    if (ob.it) this.game.interactions.remove(ob.it);
    this.objects.splice(this.objects.indexOf(ob), 1);
  }

  spawnCache(x, z, i) {
    const g = this.game;
    const y = g.world.surfaceAt(x, z, 40);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1, 1), new THREE.MeshLambertMaterial({ color: 0x3e5a34, emissive: 0x203a10 }));
    mesh.position.set(x, y + 0.5, z);
    mesh.castShadow = true;
    g.scene.add(mesh);
    const ob = { mesh, i };
    ob.it = g.interactions.add({
      x, y: y + 0.8, z, r: 2.6, label: 'Open Wall Guard supply cache', tag: 'outpost_cache_obj',
      onInteract: () => {
        g.inventory.add('blast_powder', 2); g.inventory.add('ration', 1); g.inventory.add('iron_ingot', 1);
        g.ui.lootToast([['blast_powder', 2], ['ration', 1], ['iron_ingot', 1]]);
        g.audio.play('loot');
        this.markCollected('outpost_cache', i);
        this.removeObject(ob);
        this.onEvent('interact', 'outpost_cache', 1);
      },
    });
    ob.pos = mesh.position;
    this.objects.push(ob);
  }
  spawnSurvivor(x, z, i) {
    const g = this.game;
    const names = ['Edda Hale', 'Young Pip', 'Brother Aldo'];
    const lines = [
      'You came for us? I... I had stopped believing anyone would. I will make for Haven at once.',
      "Is it safe? Mum said to hide until the ground stopped shaking. I'll go to the walls, I promise.",
      'The stones in the woods sing at night. Something listens. Tell your commander. I will follow the road west.',
    ];
    const p = createCharacter({ shirt: [0x8a6a5a, 0x5a7a9a, 0x6a5a3a][i], jacket: [0x8a6a5a, 0x5a7a9a, 0x6a5a3a][i], hair: [0x6a4a2a, 0xd0a060, 0x9a9a9a][i] });
    const y = g.world.surfaceAt(x, z, 30) + 0.1;
    p.root.position.set(x, y, z);
    p.root.rotation.y = Math.random() * 6;
    p.hips.position.y = 0.55;
    p.legL.rotation.x = p.legR.rotation.x = -1.4;
    g.scene.add(p.root);
    const ob = { mesh: p.root, i };
    ob.it = g.interactions.add({
      x, y: y + 1, z, r: 2.6, label: `Talk to ${names[i]}`, tag: 'survivor_obj',
      onInteract: () => {
        g.ui.showDialogue(names[i], [lines[i]]);
        this.markCollected('survivor', i);
        this.removeObject(ob);
        g.effects.burst(new THREE.Vector3(x, y + 1, z), 'dust', 10);
        this.onEvent('interact', 'survivor', 1);
      },
    });
    ob.pos = p.root.position;
    this.objects.push(ob);
  }
  spawnObelisk(x, z, i) {
    const g = this.game;
    const y = g.world.surfaceAt(x, z, 40);
    const geo = new THREE.BoxGeometry(1.2, 4, 1.2);
    geo.translate(0, 2, 0);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x9a40ff }));
    mesh.position.set(x, y, z);
    g.scene.add(mesh);
    const ob = { mesh, i, pulse: true };
    ob.it = g.interactions.add({
      x, y: y + 1.2, z, r: 3, label: 'Disrupt the resonance obelisk', tag: 'resonance_obj',
      onInteract: () => {
        g.effects.burst(new THREE.Vector3(x, y + 2, z), 'pulse', 40, 1);
        g.audio.explosion(mesh.position, 0.6);
        g.creatures.noise(mesh.position, 120);
        this.markCollected('resonance', i);
        this.removeObject(ob);
        this.onEvent('interact', 'resonance', 1);
      },
    });
    ob.pos = mesh.position;
    this.objects.push(ob);
  }
  spawnStalker() {
    const g = this.game;
    const c = g.creatures.spawn('hunter', LOC.grove.x + 45, LOC.grove.z - 20, { tag: 'stalker', persistent: true, hpMult: 1.4, homeRadius: 30 });
    c.home.set(LOC.grove.x, 0, LOC.grove.z);
    if (this.objective?.id === 'stalker') g.ui.toast('A Hunter emerges from the trees — the Stalker!', 'warn');
    c.alert();
  }
  spawnSiege() {
    const g = this.game;
    this.gate.hp = this.gate.max; this.gate.alive = true;
    const c = g.creatures.spawn('brute', 170, 175, { tag: 'siege_brute', persistent: true, target: this.gate, ignoreSafe: true, hpMult: 1.1 });
    c.setState('chase');
    g.ui.banner('THE BRUTE APPROACHES', 'Defend the east gate of Haven!');
    g.audio.colossalRoar(c.pos, c.def, 1.5);
  }
  damageGate(n) {
    const g = this.game;
    if (!this.gate.alive) return;
    this.gate.hp -= n;
    g.effects.burst(this.gate.pos.clone().setY(HAVEN.ground + 4), 'stone', 20, 2);
    g.effects.burst(this.gate.pos.clone().setY(HAVEN.ground + 3), 'dust', 20, 2, 2);
    g.audio.colossalImpact(this.gate.pos, { height: 20 }, 1.2);
    if (this.gate.hp <= 0) {
      this.gate.alive = false;
      const c = g.creatures.findByTag('siege_brute');
      if (c) g.creatures.remove(c);
      g.ui.banner('THE GATE HAS FALLEN', 'The Brute broke through. Speak with Voss to try again.');
      this.objIndex = 0;
      this.progress = 0;
      g.ui.updateMission();
    }
  }
  spawnAncient() {
    const g = this.game;
    const c = g.creatures.spawn('ancient', LOC.maw.x, LOC.maw.z, { tag: 'ancient', persistent: true, homeRadius: 25 });
    g.ui.banner('THE PROGENITOR', 'Strike the nape — or the core when it exhales.');
    g.audio.colossalRoar(c.pos, c.def, 2);
  }
  spawnRescuedInHaven() {
    const st = this.game.world.structures;
    if (this.rescuedSpawned) return;
    this.rescuedSpawned = true;
    const lines = ['Thank you for finding us. Haven feels like a dream.', 'I can sleep without hiding now.', 'Those stones in the woods... please be careful.'];
    [[-8, 186], [-4, 188], [-12, 184]].forEach(([x, z], i) => st.npc(x, z, ['Edda Hale', 'Young Pip', 'Brother Aldo'][i], { shirt: [0x8a6a5a, 0x5a7a9a, 0x6a5a3a][i] }, [lines[i]], { rot: Math.PI }));
  }

  // ---------- external hooks ----------
  talkToCommander() {
    const g = this.game, o = this.objective;
    if (o && o.type === 'talk') {
      g.ui.showDialogue(VOSS, [[VOSS, 'You came back. Good. Here it comes — man the walls, use the lances, hit it behind the neck. GO!']]);
      this.advance();
      return;
    }
    if (this.activeId === 'm5' && o?.id === 'defend') { g.ui.showDialogue(VOSS, [[VOSS, 'Stop talking and stop that Brute!']]); return; }
    if (this.mission) g.ui.showDialogue(VOSS, this.mission.brief);
    else if (this.flags.has('pulse_silenced')) g.ui.showDialogue(VOSS, [[VOSS, "The basin is quiet for the first time in forty years. Go — explore, build. You've earned your peace."]]);
    else g.ui.showDialogue(VOSS, [[VOSS, 'Rest, resupply, and be ready. I will call for you soon.']]);
  }
  interactTag(tag) {
    const g = this.game, o = this.objective;
    if (tag === 'archive') {
      if (o && o.tag === 'archive') {
        g.inventory.add('resonance_key', 1);
        g.ui.lootToast([['resonance_key', 1]]);
        g.progression.readNote('archive_final');
        this.onEvent('interact', 'archive', 1);
      } else if (!g.progression.notesRead.has('archive_final') || !this.completed.includes('m6')) {
        g.ui.showDialogue(null, [['MERIDIAN Console', 'ACCESS RESTRICTED. Resonance key storage: sealed. (Return here during "The Ancient One".)']]);
      } else g.ui.showDialogue(null, [['MERIDIAN Console', 'Pulse output: 0.00%. Archive closed.']]);
    }
  }
  useBarrier() {
    const g = this.game;
    if (!g.inventory.has('resonance_key')) { g.ui.toast('The barrier hums. You need the Resonance Key from the MERIDIAN archive.', 'warn'); return; }
    g.inventory.remove('resonance_key', 1);
    g.world.structures.removeBarrier();
    g.audio.play('shatter');
    g.effects.burst(new THREE.Vector3(41, 24, -214), 'pulse', 60, 6);
    g.ui.toast('The Pulse barrier collapses.', 'good');
    this.setFlag('barrier');
  }

  markerFor() {
    const o = this.objective;
    if (!o) return null;
    if (o.marker) return { x: o.marker[0], z: o.marker[1] };
    if (o.loc) return { x: LOC[o.loc].x, z: LOC[o.loc].z };
    if (o.type === 'interact' && this.objects.length) {
      const p = this.game.player.position;
      let best = null, bd = Infinity;
      for (const ob of this.objects) { const d = Math.hypot(ob.pos.x - p.x, ob.pos.z - p.z); if (d < bd) { bd = d; best = ob.pos; } }
      return best ? { x: best.x, z: best.z } : null;
    }
    if (o.tag === 'archive') return { x: UNDERGROUND.x, z: UNDERGROUND.z - 30 };
    if (o.type === 'kill') {
      const c = this.game.creatures.findByTag(o.tag);
      if (c) return { x: c.pos.x, z: c.pos.z };
      if (o.tag === 'stalker') return { x: LOC.grove.x, z: LOC.grove.z };
      if (o.tag === 'siege_brute') return { x: this.gate.pos.x, z: this.gate.pos.z };
    }
    if (o.type === 'build' || o.type === 'craft' || o.type === 'have') return null;
    return null;
  }

  serialize() {
    return { activeId: this.activeId, objIndex: this.objIndex, progress: this.progress, completed: this.completed, flags: [...this.flags], collected: this.collected, nextId: this.nextId, rescued: !!this.rescuedSpawned };
  }
  load(d) {
    if (!d) return;
    this.activeId = d.activeId; this.objIndex = d.objIndex || 0; this.progress = d.progress || 0;
    this.completed = d.completed || []; this.flags = new Set(d.flags || []); this.collected = d.collected || {};
    this.nextId = d.nextId || null; this.nextTimer = 3;
    if (this.flags.has('barrier')) this.game.world.structures.removeBarrier();
    if (d.rescued || this.completed.includes('m3')) this.spawnRescuedInHaven();
    if (this.activeId) {
      const keep = this.progress;
      this.onObjectiveStart();
      const o = this.objective;
      if (o && (o.type === 'craft' || o.type === 'build' || o.type === 'kill')) this.progress = keep;
    }
    this.game.ui.updateMission();
  }
}
