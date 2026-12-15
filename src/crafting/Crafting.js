import { RECIPES } from './Recipes.js';
import { ITEMS } from '../inventory/Items.js';

export class Crafting {
  constructor(game) { this.game = game; }

  nearStation(type) {
    const p = this.game.player.position;
    const near = (x, z) => Math.hypot(x - p.x, z - p.z) < 6;
    for (const s of this.game.world.publicStations) if (s.type === type && near(s.x, s.z)) return true;
    for (const s of this.game.building.structures) if (s.type === type && near(s.x, s.z)) return true;
    return false;
  }
  status(r) {
    const g = this.game;
    const missing = r.req.filter(([id, q]) => g.inventory.count(id) < q).map(([id, q]) => [id, q - g.inventory.count(id)]);
    const levelOk = !r.level || g.progression.level >= r.level;
    const unlockOk = !r.unlock || g.progression.unlocks.has(r.unlock);
    const stationOk = !r.station || this.nearStation(r.station);
    return { missing, levelOk, unlockOk, stationOk, ok: !missing.length && levelOk && unlockOk && stationOk };
  }
  craft(r, times = 1) {
    let made = 0;
    for (let k = 0; k < times; k++) {
      const st = this.status(r);
      if (!st.ok) break;
      this.game.inventory.removeAll(r.req);
      this.game.inventory.add(r.out[0], r.out[1], { silent: true });
      made++;
    }
    if (!made) {
      const st = this.status(r);
      let why = 'Missing materials.';
      if (!st.levelOk) why = `Requires level ${r.level}.`;
      else if (!st.unlockOk) why = `Locked — ${r.unlockText}.`;
      else if (!st.stationOk) why = `Requires a ${r.station === 'campfire' ? 'campfire or forge' : 'workbench'} nearby.`;
      this.game.ui.toast(why, 'warn');
      this.game.audio.play('error');
      return false;
    }
    this.game.audio.play('craft');
    this.game.ui.toast(`Crafted ${ITEMS[r.out[0]].name}${r.out[1] * made > 1 ? ` ×${r.out[1] * made}` : ''}`, 'good');
    this.game.progression.addXP((4 + r.req.length * 2) * made, 'Crafting');
    this.game.events.emit('craft', { id: r.out[0], recipe: r.id, count: made });
    return true;
  }
  recipesIn(cat) { return RECIPES.filter((r) => r.cat === cat); }
}
