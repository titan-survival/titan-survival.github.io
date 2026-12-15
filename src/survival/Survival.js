import { clamp } from '../core/utils.js';
import { ITEMS } from '../inventory/Items.js';

export class Survival {
  constructor(game) {
    this.game = game;
    this.hunger = 100;
    this.thirst = 100;
    this.tonic = 0;
    this.warnT = 0;
  }
  update(dt) {
    const g = this.game, p = g.player;
    if (p.dead) return;
    const perk = 1 - g.progression.perks.survival * 0.08;
    const exert = p.sprinting ? 1.6 : p.grapple.attached ? 1.3 : 1;
    this.hunger = clamp(this.hunger - (100 / (16 * 60)) * dt * perk * exert, 0, 100);
    this.thirst = clamp(this.thirst - (100 / (12 * 60)) * dt * perk * exert, 0, 100);
    if (this.tonic > 0) this.tonic -= dt;
    let starving = 0;
    if (this.hunger <= 0) starving += 1.2;
    if (this.thirst <= 0) starving += 1.6;
    if (starving > 0) p.damage(starving * dt, { silent: true, type: 'starve' });
    else if (this.hunger > 55 && this.thirst > 55 && g.playTime - p.lastHurt > 6) {
      p.health = Math.min(p.maxHealth, p.health + (0.7 + g.progression.perks.survival * 0.2) * dt);
    }
    this.warnT -= dt;
    if (this.warnT <= 0 && (this.hunger < 20 || this.thirst < 20)) {
      this.warnT = 45;
      g.ui.toast(this.thirst < 20 ? 'You are severely dehydrated. Find water.' : 'You are starving. Eat something.', 'warn');
    }
  }
  consume(id, def) {
    const g = this.game, p = g.player;
    const f = def.food || {}, m = def.med || {};
    this.hunger = clamp(this.hunger + (f.hunger || 0), 0, 100);
    this.thirst = clamp(this.thirst + (f.thirst || 0), 0, 100);
    const hp = (f.health || 0) + (m.health || 0);
    if (hp > 0) p.health = Math.min(p.maxHealth, p.health + hp);
    else if (hp < 0) p.damage(-hp, { silent: true, type: 'food' });
    if (m.tonic) this.tonic = m.tonic;
    g.audio.play(def.med ? 'heal' : id.includes('flask') || id.includes('tea') ? 'drink' : 'eat');
    g.ui.toast(`Used ${ITEMS[id].name}`, 'info');
    g.events.emit('consume', { id });
    p.anim.useT = 0.5;
  }
  drinkWater() {
    const g = this.game;
    this.thirst = clamp(this.thirst + 35, 0, 100);
    g.audio.play('drink');
    let filled = 0;
    const inv = g.inventory;
    while (inv.has('empty_flask')) { inv.remove('empty_flask', 1); inv.add('water_flask', 1, { silent: true }); filled++; }
    g.ui.toast(filled ? `You drink deeply and fill ${filled} flask${filled > 1 ? 's' : ''}.` : 'You drink deeply. (+35 thirst)', 'info');
    g.events.emit('drink');
  }
  serialize() { return { hunger: this.hunger, thirst: this.thirst, tonic: this.tonic }; }
  load(d) { if (!d) return; this.hunger = d.hunger ?? 100; this.thirst = d.thirst ?? 100; this.tonic = d.tonic || 0; }
}
