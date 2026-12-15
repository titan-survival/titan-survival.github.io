import { ITEMS } from './Items.js';

export const HOTBAR = 8;
export const EQUIP_SLOTS = ['weapon', 'offhand', 'head', 'body', 'legs', 'gear'];
export const EQUIP_LABEL = { weapon: 'Weapon', offhand: 'Off-hand', head: 'Head', body: 'Body', legs: 'Legs', gear: 'Rig' };

export class Inventory {
  constructor(game) {
    this.game = game;
    this.size = 32;
    this.slots = new Array(40).fill(null);
    this.equipment = Object.fromEntries(EQUIP_SLOTS.map((k) => [k, null]));
    this.selected = -1;
  }
  changed() {
    this.game.events.emit('inventory:changed');
    this.game.player?.refreshEquipment();
  }
  stackOf(id) { return ITEMS[id]?.stack ?? 1; }

  add(id, qty = 1, opts = {}) {
    if (!ITEMS[id] || qty <= 0) return 0;
    let left = qty;
    const max = this.stackOf(id);
    for (let i = 0; i < this.size && left > 0; i++) {
      const s = this.slots[i];
      if (s && s.id === id && s.qty < max) { const n = Math.min(max - s.qty, left); s.qty += n; left -= n; }
    }
    for (let i = 0; i < this.size && left > 0; i++) {
      if (!this.slots[i]) { const n = Math.min(max, left); this.slots[i] = { id, qty: n }; left -= n; }
    }
    const added = qty - left;
    if (added > 0 && !opts.silent) this.game.events.emit('item:collected', { id, qty: added });
    if (left > 0) {
      this.game.ui?.toast(`Inventory full — dropped ${left}× ${ITEMS[id].name}`, 'warn');
      this.game.pickups?.spawn(id, left, this.game.player.position.clone().setY(this.game.player.position.y + 0.5));
    }
    this.changed();
    return added;
  }
  count(id) {
    let n = 0;
    for (let i = 0; i < this.size; i++) if (this.slots[i]?.id === id) n += this.slots[i].qty;
    return n;
  }
  has(id, qty = 1) { return this.count(id) >= qty; }
  remove(id, qty = 1) {
    let left = qty;
    for (let i = this.size - 1; i >= 0 && left > 0; i--) {
      const s = this.slots[i];
      if (s && s.id === id) {
        const n = Math.min(s.qty, left);
        s.qty -= n; left -= n;
        if (s.qty <= 0) this.slots[i] = null;
      }
    }
    this.changed();
    return qty - left;
  }
  hasAll(reqs) { return reqs.every(([id, q]) => this.count(id) >= q); }
  removeAll(reqs) { for (const [id, q] of reqs) this.remove(id, q); }
  freeSlots() { let n = 0; for (let i = 0; i < this.size; i++) if (!this.slots[i]) n++; return n; }

  // ---- generic slot references used by drag & drop
  get(ref) {
    if (ref.type === 'slot') return this.slots[ref.i];
    if (ref.type === 'equip') return this.equipment[ref.key];
    if (ref.type === 'chest') return ref.chest.items[ref.i];
    return null;
  }
  set(ref, val) {
    if (ref.type === 'slot') this.slots[ref.i] = val;
    else if (ref.type === 'equip') this.equipment[ref.key] = val;
    else if (ref.type === 'chest') ref.chest.items[ref.i] = val;
  }
  canPlace(ref, stack) {
    if (!stack) return true;
    if (ref.type === 'equip') return ITEMS[stack.id]?.equip === ref.key;
    return true;
  }
  move(from, to, splitHalf = false) {
    const a = this.get(from), b = this.get(to);
    if (!a || (from.type === to.type && from.i === to.i && from.key === to.key && from.chest === to.chest)) return;
    if (!this.canPlace(to, a) || !this.canPlace(from, b)) { this.game.ui?.toast("That item can't go there.", 'warn'); return; }
    if (splitHalf && a.qty > 1 && !b) {
      const n = Math.floor(a.qty / 2);
      a.qty -= n;
      this.set(to, { id: a.id, qty: n });
    } else if (b && b.id === a.id && to.type !== 'equip') {
      const max = this.stackOf(a.id);
      const n = Math.min(max - b.qty, a.qty);
      b.qty += n; a.qty -= n;
      if (a.qty <= 0) this.set(from, null);
    } else {
      this.set(from, b);
      this.set(to, a);
    }
    this.game.audio.play('click');
    this.changed();
  }
  quickMove(i) {
    // move between hotbar and backpack
    const s = this.slots[i];
    if (!s) return;
    const range = i < HOTBAR ? [HOTBAR, this.size] : [0, HOTBAR];
    for (let j = range[0]; j < range[1]; j++) if (this.slots[j]?.id === s.id && this.slots[j].qty < this.stackOf(s.id)) { this.move({ type: 'slot', i }, { type: 'slot', i: j }); if (!this.slots[i]) return; }
    for (let j = range[0]; j < range[1]; j++) if (!this.slots[j]) { this.move({ type: 'slot', i }, { type: 'slot', i: j }); return; }
  }

  equipFromSlot(i) {
    const s = this.slots[i];
    if (!s) return;
    const def = ITEMS[s.id];
    if (!def.equip) return;
    this.move({ type: 'slot', i }, { type: 'equip', key: def.equip });
    this.game.audio.play('equip');
  }
  unequip(key) {
    if (!this.equipment[key]) return;
    for (let j = 0; j < this.size; j++) if (!this.slots[j]) { this.move({ type: 'equip', key }, { type: 'slot', i: j }); return; }
    this.game.ui.toast('No room in your inventory.', 'warn');
  }

  /** Use / consume / equip the item in slot i. Returns true if something happened. */
  use(i) {
    const s = this.slots[i];
    if (!s) return false;
    const def = ITEMS[s.id];
    if (def.equip) { this.equipFromSlot(i); return true; }
    if (def.food || def.med) {
      this.game.survival.consume(s.id, def);
      s.qty--;
      if (s.qty <= 0) this.slots[i] = null;
      if (def.returns) this.add(def.returns, 1, { silent: true });
      this.changed();
      return true;
    }
    if (def.use === 'satchel') {
      if (this.size >= 40) { this.game.ui.toast('Your pack is already as large as it gets.', 'info'); return false; }
      this.size = 40;
      this.slots[i] = null;
      this.game.ui.toast('Backpack expanded to 40 slots!', 'good');
      this.game.audio.play('craft');
      this.changed();
      return true;
    }
    return false;
  }

  selectedStack() { return this.selected >= 0 ? this.slots[this.selected] : null; }
  /** Item currently held in hand. */
  heldId() {
    const s = this.selectedStack();
    if (s) return s.id;
    return this.equipment.weapon?.id ?? null;
  }
  armor() {
    let a = 0;
    for (const k of ['head', 'body', 'legs']) { const e = this.equipment[k]; if (e) a += ITEMS[e.id].armor || 0; }
    return a;
  }
  grapple() {
    const g = this.equipment.gear;
    return g ? ITEMS[g.id].grapple : null;
  }
  bestTool(kind) {
    let best = 1;
    const held = this.heldId();
    for (let i = 0; i < this.size; i++) {
      const s = this.slots[i];
      if (!s) continue;
      const d = ITEMS[s.id];
      if (d.tool === kind) best = Math.max(best, d.power);
    }
    if (held && ITEMS[held].tool === kind) best = Math.max(best, ITEMS[held].power);
    return best;
  }

  serialize() { return { size: this.size, slots: this.slots, equipment: this.equipment, selected: this.selected }; }
  load(d) {
    if (!d) return;
    this.size = d.size || 32;
    this.slots = new Array(40).fill(null);
    (d.slots || []).forEach((s, i) => { if (s && ITEMS[s.id]) this.slots[i] = { id: s.id, qty: s.qty }; });
    for (const k of EQUIP_SLOTS) this.equipment[k] = d.equipment?.[k] && ITEMS[d.equipment[k].id] ? d.equipment[k] : null;
    this.selected = d.selected ?? -1;
    this.changed();
  }
}
