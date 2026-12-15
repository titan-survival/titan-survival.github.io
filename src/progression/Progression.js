import { NOTES } from '../missions/Lore.js';

export const PERKS = {
  combat: { name: 'Bladework', desc: '+10% blade damage per rank', max: 5 },
  mobility: { name: 'Vector Training', desc: '+6% grapple range, -8% rig stamina cost, +3% speed per rank', max: 5 },
  survival: { name: 'Endurance', desc: '+10 max health, -8% hunger/thirst drain per rank', max: 5 },
  crafting: { name: 'Scavenger', desc: '+25% gathering speed and bonus yield chance per rank', max: 5 },
};

export const ACHIEVEMENTS = [
  { id: 'first_kill', name: 'Giant Slayer', desc: 'Defeat your first Colossal.', check: (s) => s.kills.total >= 1 },
  { id: 'five_kills', name: 'Wall Guard Veteran', desc: 'Defeat 5 Colossals.', check: (s) => s.kills.total >= 5 },
  { id: 'nape', name: 'Nape Specialist', desc: 'Land 10 weak point strikes.', check: (s) => s.napeHits >= 10 },
  { id: 'vector', name: 'Vector Master', desc: 'Fire the grapple 50 times.', check: (s) => s.grapples >= 50 },
  { id: 'builder', name: 'Homesteader', desc: 'Build 10 structures.', check: (s) => s.built >= 10 },
  { id: 'crafter', name: 'Artisan', desc: 'Craft 25 items.', check: (s) => s.crafted >= 25 },
  { id: 'explorer', name: 'Cartographer', desc: 'Discover 10 locations.', check: (s, g) => g.world.discovered.size >= 10 },
  { id: 'scholar', name: 'Archivist', desc: 'Read 8 notes.', check: (s, g) => g.progression.notesRead.size >= 8 },
  { id: 'lumber', name: 'Lumberjack', desc: 'Fell 30 trees.', check: (s) => s.trees >= 30 },
  { id: 'hunter', name: 'Stalker Down', desc: 'Defeat a Hunter.', check: (s) => (s.kills.hunter || 0) >= 1 },
  { id: 'armored', name: 'Plate Cracker', desc: 'Defeat an Armored Colossal.', check: (s) => (s.kills.armored || 0) >= 1 },
  { id: 'brute', name: 'Bane of Brutes', desc: 'Defeat a Brute.', check: (s) => (s.kills.brute || 0) >= 1 },
  { id: 'ancient', name: 'Silence the Pulse', desc: 'Defeat the Ancient Colossal.', check: (s) => (s.kills.ancient || 0) >= 1 },
  { id: 'nights', name: 'Hardy', desc: 'Survive 3 nights.', check: (s) => s.nights >= 3 },
  { id: 'level5', name: 'Seasoned', desc: 'Reach level 5.', check: (s, g) => g.progression.level >= 5 },
  { id: 'level10', name: 'Legend of Haven', desc: 'Reach level 10.', check: (s, g) => g.progression.level >= 10 },
];

export class Progression {
  constructor(game) {
    this.game = game;
    this.xp = 0;
    this.level = 1;
    this.points = 0;
    this.perks = { combat: 0, mobility: 0, survival: 0, crafting: 0 };
    this.unlocks = new Set();
    this.achievements = new Set();
    this.notesRead = new Set();
    this.stats = { kills: { total: 0 }, napeHits: 0, grapples: 0, built: 0, crafted: 0, trees: 0, nights: 0 };
    const ev = game.events;
    ev.on('kill', (d) => { this.stats.kills.total++; this.stats.kills[d.type] = (this.stats.kills[d.type] || 0) + 1; this.check(); });
    ev.on('nape', () => { this.stats.napeHits++; this.check(); });
    ev.on('grapple', () => { this.stats.grapples++; if (this.stats.grapples % 10 === 0) this.check(); });
    ev.on('build', () => { this.stats.built++; this.check(); });
    ev.on('craft', (d) => { this.stats.crafted += d.count || 1; this.check(); });
    ev.on('harvest', (d) => { if (d.kind === 'tree' && d.done) { this.stats.trees++; this.check(); } });
    ev.on('discover', () => this.check());
    ev.on('night', () => { this.stats.nights++; this.check(); });
  }
  xpFor(level) { return Math.round(100 * Math.pow(level, 1.45)); }
  addXP(n, reason) {
    if (n <= 0) return;
    this.xp += Math.round(n);
    this.game.ui?.xpPopup(Math.round(n), reason);
    while (this.xp >= this.xpFor(this.level)) {
      this.xp -= this.xpFor(this.level);
      this.level++;
      this.points++;
      const p = this.game.player;
      p.recalcMax();
      p.health = p.maxHealth;
      p.stamina = p.maxStamina;
      this.game.audio.play('levelup');
      this.game.ui.banner(`LEVEL ${this.level}`, 'Skill point earned — open the Character menu (Tab)');
      this.game.events.emit('levelup', { level: this.level });
      this.check();
    }
  }
  spend(key) {
    if (this.points <= 0 || this.perks[key] >= PERKS[key].max) return false;
    this.perks[key]++;
    this.points--;
    this.game.player.recalcMax();
    this.game.audio.play('craft');
    return true;
  }
  readNote(id) {
    const n = NOTES[id];
    if (!n) return;
    const isNew = !this.notesRead.has(id);
    this.notesRead.add(id);
    this.game.ui.showNote(n.title, n.text);
    this.game.audio.play('page');
    if (isNew) { this.addXP(25, 'Lore discovered'); this.game.events.emit('note', { id }); this.check(); }
  }
  check() {
    for (const a of ACHIEVEMENTS) {
      if (this.achievements.has(a.id)) continue;
      if (a.check(this.stats, this.game)) {
        this.achievements.add(a.id);
        this.game.ui.achievement(a.name, a.desc);
        this.game.audio.play('achievement');
        this.addXP(50, 'Achievement');
      }
    }
  }
  serialize() {
    return { xp: this.xp, level: this.level, points: this.points, perks: this.perks, unlocks: [...this.unlocks], achievements: [...this.achievements], notes: [...this.notesRead], stats: this.stats };
  }
  load(d) {
    if (!d) return;
    this.xp = d.xp || 0; this.level = d.level || 1; this.points = d.points || 0;
    Object.assign(this.perks, d.perks || {});
    this.unlocks = new Set(d.unlocks || []);
    this.achievements = new Set(d.achievements || []);
    this.notesRead = new Set(d.notes || []);
    if (d.stats) this.stats = { ...this.stats, ...d.stats, kills: { total: 0, ...(d.stats.kills || {}) } };
  }
}
