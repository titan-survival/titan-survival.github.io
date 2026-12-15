const PREFIX = 'titan_survival_slot_';
export const SLOT_COUNT = 3;

export function listSlots() {
  const out = [];
  for (let i = 0; i < SLOT_COUNT; i++) {
    try {
      const raw = localStorage.getItem(PREFIX + i);
      if (!raw) { out.push(null); continue; }
      const d = JSON.parse(raw);
      out.push({ slot: i, meta: d.meta });
    } catch { out.push(null); }
  }
  return out;
}
export function loadSlot(i) {
  try { const raw = localStorage.getItem(PREFIX + i); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
export function deleteSlot(i) { localStorage.removeItem(PREFIX + i); }
export function latestSlot() {
  let best = null;
  for (const s of listSlots()) if (s && (!best || s.meta.savedAt > best.meta.savedAt)) best = s;
  return best;
}

export class SaveSystem {
  constructor(game, slot, meta) {
    this.game = game;
    this.slot = slot;
    this.meta = meta; // {name, seed, created}
    this.autoT = 180;
  }
  build() {
    const g = this.game;
    return {
      version: 1,
      meta: {
        ...this.meta,
        savedAt: Date.now(),
        playTime: Math.round(g.playTime),
        level: g.progression.level,
        mission: g.missions.mission ? g.missions.mission.title : g.missions.flags.has('pulse_silenced') ? 'Campaign complete' : 'Free roam',
        day: g.day,
      },
      world: {
        seed: this.meta.seed,
        hours: g.hours,
        day: g.day,
        weather: g.weather.type,
        looted: [...g.world.looted],
        discovered: [...g.world.discovered],
        explored: g.world.serializeExplored(),
        depleted: g.world.vegetation.serialize(),
      },
      playTime: g.playTime,
      player: g.player.serialize(),
      survival: g.survival.serialize(),
      inventory: g.inventory.serialize(),
      progression: g.progression.serialize(),
      missions: g.missions.serialize(),
      buildings: g.building.serialize(),
      creatures: g.creatures.serialize(),
      camera: { yaw: g.cameraRig.yaw, pitch: g.cameraRig.pitch, fp: g.cameraRig.firstPerson },
    };
  }
  save(silent = false) {
    try {
      const data = this.build();
      localStorage.setItem(PREFIX + this.slot, JSON.stringify(data));
      if (!silent) this.game.ui.toast('Game saved.', 'good');
      else this.game.ui.saveIndicator();
      return true;
    } catch (e) {
      console.error(e);
      this.game.ui.toast('Save failed: storage unavailable.', 'warn');
      return false;
    }
  }
  autosave() { if (!this.game.player.dead) this.save(true); this.autoT = 180; }
  update(dt) {
    this.autoT -= dt;
    if (this.autoT <= 0) this.autosave();
  }
}
