// station: null | 'workbench' | 'campfire'.  level: required player level.  unlock: requires a flag (mission reward).
export const CATEGORIES = ['Tools', 'Weapons', 'Armor', 'Survival', 'Medical', 'Building', 'Gear', 'Traps'];

export const RECIPES = [
  // Tools
  { id: 'stone_axe', cat: 'Tools', out: ['stone_axe', 1], req: [['wood', 3], ['stone', 3], ['fiber', 2]] },
  { id: 'stone_pick', cat: 'Tools', out: ['stone_pick', 1], req: [['wood', 3], ['stone', 4], ['fiber', 2]] },
  { id: 'iron_axe', cat: 'Tools', out: ['iron_axe', 1], req: [['wood', 3], ['iron_ingot', 3], ['rope', 1]], station: 'workbench', level: 2 },
  { id: 'iron_pick', cat: 'Tools', out: ['iron_pick', 1], req: [['wood', 3], ['iron_ingot', 4], ['rope', 1]], station: 'workbench', level: 2 },
  { id: 'empty_flask', cat: 'Tools', out: ['empty_flask', 1], req: [['scrap', 2], ['hide', 1]] },
  // Weapons
  { id: 'iron_blade', cat: 'Weapons', out: ['iron_blade', 1], req: [['iron_ingot', 5], ['wood', 2], ['cloth', 1]], station: 'workbench', level: 3 },
  { id: 'steel_blade', cat: 'Weapons', out: ['steel_blade', 1], req: [['iron_ingot', 8], ['shard', 3], ['cloth', 2]], station: 'workbench', level: 5 },
  { id: 'titan_edge', cat: 'Weapons', out: ['titan_edge', 1], req: [['iron_ingot', 10], ['shard', 10], ['rope', 2]], station: 'workbench', level: 8 },
  { id: 'shatter_lance', cat: 'Weapons', out: ['shatter_lance', 2], req: [['iron_ingot', 2], ['blast_powder', 3], ['wood', 2]], station: 'workbench', unlock: 'lance', unlockText: 'Complete "The Outpost"' },
  { id: 'noise_flare', cat: 'Weapons', out: ['noise_flare', 2], req: [['blast_powder', 1], ['cloth', 1], ['wood', 1]] },
  { id: 'smoke_bomb', cat: 'Weapons', out: ['smoke_bomb', 2], req: [['blast_powder', 1], ['herb', 1], ['scrap', 1]] },
  { id: 'wooden_shield', cat: 'Weapons', out: ['wooden_shield', 1], req: [['plank', 6], ['rope', 1]], station: 'workbench' },
  { id: 'iron_shield', cat: 'Weapons', out: ['iron_shield', 1], req: [['iron_ingot', 6], ['plank', 2]], station: 'workbench', level: 4 },
  // Armor
  { id: 'leather_cap', cat: 'Armor', out: ['leather_cap', 1], req: [['hide', 2], ['fiber', 2]] },
  { id: 'leather_vest', cat: 'Armor', out: ['leather_vest', 1], req: [['hide', 4], ['fiber', 3]] },
  { id: 'leather_boots', cat: 'Armor', out: ['leather_boots', 1], req: [['hide', 2], ['fiber', 2]] },
  { id: 'plate_helm', cat: 'Armor', out: ['plate_helm', 1], req: [['iron_ingot', 4], ['hide', 1]], station: 'workbench', level: 4 },
  { id: 'plate_chest', cat: 'Armor', out: ['plate_chest', 1], req: [['iron_ingot', 8], ['hide', 2]], station: 'workbench', level: 5 },
  { id: 'plate_greaves', cat: 'Armor', out: ['plate_greaves', 1], req: [['iron_ingot', 4], ['hide', 1]], station: 'workbench', level: 4 },
  // Survival (cooking / smelting)
  { id: 'cooked_meat', cat: 'Survival', out: ['cooked_meat', 1], req: [['raw_meat', 1], ['wood', 1]], station: 'campfire' },
  { id: 'mushroom_stew', cat: 'Survival', out: ['mushroom_stew', 1], req: [['mushroom', 3], ['berries', 1], ['water_flask', 1]], station: 'campfire' },
  { id: 'herbal_tea', cat: 'Survival', out: ['herbal_tea', 1], req: [['herb', 2], ['water_flask', 1]], station: 'campfire' },
  { id: 'iron_ingot', cat: 'Survival', out: ['iron_ingot', 1], req: [['iron_ore', 2], ['wood', 1]], station: 'campfire' },
  { id: 'iron_scrap', cat: 'Survival', out: ['iron_ingot', 1], req: [['scrap', 3], ['wood', 1]], station: 'campfire' },
  { id: 'satchel', cat: 'Survival', out: ['satchel', 1], req: [['hide', 4], ['rope', 2], ['cloth', 3]], station: 'workbench', level: 2 },
  // Medical
  { id: 'bandage', cat: 'Medical', out: ['bandage', 2], req: [['fiber', 3], ['herb', 1]] },
  { id: 'bandage_cloth', cat: 'Medical', out: ['bandage', 2], req: [['cloth', 2]] },
  { id: 'medkit', cat: 'Medical', out: ['medkit', 1], req: [['herb', 3], ['cloth', 2], ['bandage', 1]], station: 'workbench', level: 2 },
  { id: 'stamina_tonic', cat: 'Medical', out: ['stamina_tonic', 1], req: [['herb', 2], ['berries', 3], ['water_flask', 1]], station: 'campfire' },
  // Building materials
  { id: 'plank', cat: 'Building', out: ['plank', 2], req: [['wood', 1]] },
  { id: 'stone_brick', cat: 'Building', out: ['stone_brick', 2], req: [['stone', 2]] },
  { id: 'rope', cat: 'Building', out: ['rope', 1], req: [['fiber', 3]] },
  // Gear
  { id: 'grapple_mk2', cat: 'Gear', out: ['grapple_mk2', 1], req: [['iron_ingot', 6], ['rope', 3], ['shard', 2]], station: 'workbench', level: 4 },
  { id: 'grapple_mk3', cat: 'Gear', out: ['grapple_mk3', 1], req: [['iron_ingot', 10], ['rope', 4], ['shard', 6]], station: 'workbench', level: 7 },
  // Traps
  { id: 'spike_trap', cat: 'Traps', out: ['spike_trap', 1], req: [['wood', 4], ['iron_ingot', 1]], station: 'workbench' },
  { id: 'blast_trap', cat: 'Traps', out: ['blast_trap', 1], req: [['blast_powder', 3], ['scrap', 2], ['iron_ingot', 1]], station: 'workbench', level: 3 },
];
