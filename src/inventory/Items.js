// Item database. icon = pixel-art template name, color = primary colour, sec = secondary colour.
export const ITEMS = {
  // ---- resources
  wood: { name: 'Wood', cat: 'Resource', stack: 99, icon: 'log', color: 0x8a5a32, desc: 'Sturdy timber. Used for planks, tools and fuel.' },
  stone: { name: 'Stone', cat: 'Resource', stack: 99, icon: 'stone', color: 0x9a9a96, desc: 'Rough stone. Used for tools, bricks and campfires.' },
  iron_ore: { name: 'Iron Ore', cat: 'Resource', stack: 99, icon: 'ore', color: 0x8a8580, sec: 0xd08a40, desc: 'Raw iron. Smelt it at a campfire or forge.' },
  iron_ingot: { name: 'Iron Ingot', cat: 'Resource', stack: 99, icon: 'ingot', color: 0xb8bcc4, desc: 'Refined iron for blades, armour and grapple parts.' },
  fiber: { name: 'Plant Fiber', cat: 'Resource', stack: 99, icon: 'fiber', color: 0x9ab04a, desc: 'Tough plant strands. Twisted into rope and bandages.' },
  herb: { name: 'Healing Herb', cat: 'Resource', stack: 99, icon: 'herb', color: 0x5ab07a, sec: 0xffffff, desc: 'A bitter medicinal herb.' },
  hide: { name: 'Hide', cat: 'Resource', stack: 50, icon: 'hide', color: 0x9a6a42, desc: 'Tanned animal hide for leather armour and shelters.' },
  cloth: { name: 'Cloth', cat: 'Resource', stack: 50, icon: 'cloth', color: 0xd8ccb0, desc: 'Scavenged fabric.' },
  scrap: { name: 'Scrap Metal', cat: 'Resource', stack: 99, icon: 'scrap', color: 0x8a8e92, desc: 'Salvage from the old world. Can be melted into iron.' },
  blast_powder: { name: 'Blast Powder', cat: 'Resource', stack: 50, icon: 'powder', color: 0x3a3a3a, sec: 0xe06030, desc: 'Volatile military powder.' },
  shard: { name: 'Colossal Shard', cat: 'Resource', stack: 50, icon: 'shard', color: 0xffb050, rare: true, desc: 'A crystallised fragment left behind when a Colossal evaporates. Hums faintly.' },
  plank: { name: 'Wood Plank', cat: 'Material', stack: 99, icon: 'plank', color: 0xb08050, desc: 'Building material for walls, floors and furniture.' },
  stone_brick: { name: 'Stone Brick', cat: 'Material', stack: 99, icon: 'brick', color: 0xa8a49a, desc: 'Building material for fortifications.' },
  rope: { name: 'Rope', cat: 'Material', stack: 50, icon: 'rope', color: 0xc8a870, desc: 'Braided fiber rope.' },
  // ---- food & water
  berries: { name: 'Wild Berries', cat: 'Food', stack: 30, icon: 'berry', color: 0xd02a3a, food: { hunger: 10, thirst: 4 }, desc: 'Tart and juicy. +10 hunger, +4 thirst.' },
  mushroom: { name: 'Mushroom', cat: 'Food', stack: 30, icon: 'mushroom', color: 0xc03a2a, food: { hunger: 7, health: -2 }, desc: 'Edible raw, but better cooked. +7 hunger.' },
  raw_meat: { name: 'Raw Meat', cat: 'Food', stack: 20, icon: 'meat', color: 0xc85a5a, food: { hunger: 8, health: -6 }, desc: 'Cook it first unless you enjoy fevers.' },
  cooked_meat: { name: 'Cooked Meat', cat: 'Food', stack: 20, icon: 'meat', color: 0x8a4a2a, food: { hunger: 35, health: 6 }, desc: 'Hearty. +35 hunger, +6 health.' },
  mushroom_stew: { name: 'Mushroom Stew', cat: 'Food', stack: 10, icon: 'bowl', color: 0xa86a3a, food: { hunger: 30, thirst: 12, health: 10 }, desc: 'Warm and filling. +30 hunger, +12 thirst, +10 health.' },
  ration: { name: 'Wall Guard Ration', cat: 'Food', stack: 20, icon: 'can', color: 0x6a7a5a, food: { hunger: 40, thirst: -4 }, desc: 'Preserved military food. +40 hunger.' },
  water_flask: { name: 'Water Flask', cat: 'Food', stack: 5, icon: 'flask', color: 0x4a9ad0, food: { thirst: 40 }, returns: 'empty_flask', desc: 'Clean water. +40 thirst.' },
  empty_flask: { name: 'Empty Flask', cat: 'Tool', stack: 5, icon: 'flask', color: 0x9aa0a6, desc: 'Fill it at any lake, river or well (E).' },
  herbal_tea: { name: 'Herbal Tea', cat: 'Food', stack: 10, icon: 'flask', color: 0x6ab07a, food: { thirst: 30, health: 12 }, returns: 'empty_flask', desc: 'Soothing. +30 thirst, +12 health.' },
  // ---- medical
  bandage: { name: 'Bandage', cat: 'Medical', stack: 10, icon: 'bandage', color: 0xe8e0d0, med: { health: 25 }, desc: 'Restores 25 health.' },
  medkit: { name: 'Field Medkit', cat: 'Medical', stack: 5, icon: 'medkit', color: 0xc83a3a, med: { health: 65 }, desc: 'Restores 65 health.' },
  stamina_tonic: { name: 'Stamina Tonic', cat: 'Medical', stack: 5, icon: 'potion', color: 0x40c0e0, med: { tonic: 60 }, desc: 'Doubles stamina regeneration for 60 seconds.' },
  // ---- tools
  stone_axe: { name: 'Stone Axe', cat: 'Tool', stack: 1, icon: 'axe', color: 0x9a9a96, tool: 'axe', power: 2.5, weapon: { dmg: 10, kind: 'axe', color: 0x9a9a96 }, desc: 'Chops trees faster.' },
  stone_pick: { name: 'Stone Pickaxe', cat: 'Tool', stack: 1, icon: 'pick', color: 0x9a9a96, tool: 'pick', power: 2.5, weapon: { dmg: 8, kind: 'pick', color: 0x9a9a96 }, desc: 'Mines stone and iron veins.' },
  iron_axe: { name: 'Iron Axe', cat: 'Tool', stack: 1, icon: 'axe', color: 0xc8ccd2, tool: 'axe', power: 4.5, weapon: { dmg: 14, kind: 'axe', color: 0xc8ccd2 }, desc: 'A sharp iron axe.' },
  iron_pick: { name: 'Iron Pickaxe', cat: 'Tool', stack: 1, icon: 'pick', color: 0xc8ccd2, tool: 'pick', power: 4.5, weapon: { dmg: 12, kind: 'pick', color: 0xc8ccd2 }, desc: 'Mines quickly. Required for crystals.' },
  // ---- weapons
  rusty_blade: { name: 'Rusted Blade', cat: 'Weapon', stack: 1, icon: 'sword', color: 0x9a8a7a, equip: 'weapon', weapon: { dmg: 18, kind: 'sword', color: 0x9a8a7a }, desc: 'Damage 18. An old Wall Guard blade.' },
  iron_blade: { name: 'Iron Blade', cat: 'Weapon', stack: 1, icon: 'sword', color: 0xc8ccd2, equip: 'weapon', weapon: { dmg: 28, kind: 'sword', color: 0xc8ccd2 }, desc: 'Damage 28. Balanced and keen.' },
  steel_blade: { name: 'Tempered Blade', cat: 'Weapon', stack: 1, icon: 'sword', color: 0xe0ecf8, equip: 'weapon', weapon: { dmg: 40, kind: 'sword', color: 0xe0ecf8 }, desc: 'Damage 40. Folded with shard dust.' },
  titan_edge: { name: 'Colossus Edge', cat: 'Weapon', stack: 1, icon: 'sword', color: 0xffc070, equip: 'weapon', rare: true, weapon: { dmg: 60, kind: 'sword', color: 0xffc070 }, desc: 'Damage 60. Forged from Colossal shards. It resonates on impact.' },
  shatter_lance: { name: 'Shatter Lance', cat: 'Throwable', stack: 5, icon: 'lance', color: 0x5a5e62, sec: 0xc03a2a, throwable: 'lance', desc: 'Thrown explosive spear. 160 damage in a blast. Breaks armour plating.' },
  noise_flare: { name: 'Noise Flare', cat: 'Throwable', stack: 10, icon: 'flare', color: 0xe04a2a, throwable: 'flare', desc: 'Shrieking flare. Lures Colossals to where it lands.' },
  smoke_bomb: { name: 'Smoke Bomb', cat: 'Throwable', stack: 10, icon: 'bomb', color: 0x8a8a8a, throwable: 'smoke', desc: 'Thick smoke breaks line of sight. Colossals lose track of you.' },
  // ---- defense
  wooden_shield: { name: 'Wooden Shield', cat: 'Defense', stack: 1, icon: 'shield', color: 0x9a7048, equip: 'offhand', block: 0.55, desc: 'Hold right mouse to block 55% of damage.' },
  iron_shield: { name: 'Iron Shield', cat: 'Defense', stack: 1, icon: 'shield', color: 0xb8bcc4, equip: 'offhand', block: 0.78, desc: 'Hold right mouse to block 78% of damage.' },
  // ---- armour
  leather_cap: { name: 'Leather Cap', cat: 'Armor', stack: 1, icon: 'helm', color: 0x8a5a32, equip: 'head', armor: 4, desc: 'Armor +4.' },
  leather_vest: { name: 'Leather Vest', cat: 'Armor', stack: 1, icon: 'chest', color: 0x8a5a32, equip: 'body', armor: 8, desc: 'Armor +8.' },
  leather_boots: { name: 'Leather Boots', cat: 'Armor', stack: 1, icon: 'boots', color: 0x8a5a32, equip: 'legs', armor: 4, desc: 'Armor +4.' },
  plate_helm: { name: 'Iron Helm', cat: 'Armor', stack: 1, icon: 'helm', color: 0xb8bcc4, equip: 'head', armor: 9, desc: 'Armor +9.' },
  plate_chest: { name: 'Iron Cuirass', cat: 'Armor', stack: 1, icon: 'chest', color: 0xb8bcc4, equip: 'body', armor: 18, desc: 'Armor +18.' },
  plate_greaves: { name: 'Iron Greaves', cat: 'Armor', stack: 1, icon: 'boots', color: 0xb8bcc4, equip: 'legs', armor: 9, desc: 'Armor +9.' },
  // ---- grapple gear
  grapple_mk1: { name: 'Vector Rig Mk I', cat: 'Gear', stack: 1, icon: 'gear', color: 0x6a6e72, equip: 'gear', grapple: { range: 45, reel: 24, cost: 1.0 }, desc: 'Grapple range 45m. Standard Wall Guard maneuver rig.' },
  grapple_mk2: { name: 'Vector Rig Mk II', cat: 'Gear', stack: 1, icon: 'gear', color: 0x5a8ab0, equip: 'gear', grapple: { range: 60, reel: 30, cost: 0.8 }, desc: 'Grapple range 60m, faster reel, 20% less stamina.' },
  grapple_mk3: { name: 'Vector Rig Mk III', cat: 'Gear', stack: 1, icon: 'gear', color: 0xffb050, equip: 'gear', rare: true, grapple: { range: 78, reel: 36, cost: 0.6 }, desc: 'Grapple range 78m, fastest reel, 40% less stamina.' },
  // ---- traps / upgrades / keys
  spike_trap: { name: 'Spike Trap', cat: 'Trap', stack: 10, icon: 'trap', color: 0x8a6a4a, desc: 'Place with the build menu (B). Wounds and staggers a Colossal that steps on it.' },
  blast_trap: { name: 'Blast Trap', cat: 'Trap', stack: 10, icon: 'trap', color: 0xc03a2a, desc: 'Place with the build menu (B). Explodes for 200 damage beneath a Colossal.' },
  satchel: { name: 'Scout Satchel', cat: 'Upgrade', stack: 1, icon: 'bag', color: 0x7a5a3a, use: 'satchel', desc: 'Use to permanently add 8 backpack slots.' },
  resonance_key: { name: 'Resonance Key', cat: 'Key Item', stack: 1, icon: 'key', color: 0xb040ff, rare: true, desc: 'A tuning crystal from the MERIDIAN archive. Lowers the barrier at the Maw.' },
};

export function item(id) { return ITEMS[id]; }
