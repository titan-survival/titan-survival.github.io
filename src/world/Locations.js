// Fixed world layout. +x = east, -z = north.
export const WORLD_SIZE = 640;
export const HALF = WORLD_SIZE / 2;
export const CELL = 2;
export const GRID = WORLD_SIZE / CELL;
export const WATER_Y = 6.7;

export const HAVEN = { x: 0, z: 170, half: 55, ground: 12, wallH: 24 };

export const LOCATIONS = [
  { id: 'haven', name: 'Haven', type: 'settlement', x: 0, z: 170, r: 62, flat: 12, discovered: true, icon: 'H',
    desc: 'The last walled settlement in the Calder basin. Safe from the Colossals — for now.' },
  { id: 'outpost', name: 'Outpost Kestrel', type: 'outpost', x: -140, z: 220, r: 26, flat: 13, icon: 'O',
    desc: 'A Wall Guard forward base overrun three winters ago.' },
  { id: 'watchtower', name: 'Old Watchtower', type: 'landmark', x: -45, z: 60, r: 10, flat: 13, icon: 'T',
    desc: 'A crumbling signal tower. A good vantage point.' },
  { id: 'lake', name: 'Mirror Lake', type: 'landmark', x: 60, z: 25, r: 30, icon: 'L',
    desc: 'Still, cold water. Colossals rarely wade here.' },
  { id: 'millbrook', name: 'Millbrook', type: 'village', x: 178, z: 128, r: 38, flat: 11, icon: 'V',
    desc: 'A farming village abandoned during the Second Emergence.' },
  { id: 'woods', name: 'Whispering Woods', type: 'forest', x: -195, z: 30, r: 70, icon: 'F',
    desc: 'Dense old-growth forest. Something moves between the trunks.' },
  { id: 'grove', name: 'The Hollow Grove', type: 'landmark', x: -215, z: -45, r: 16, flat: 14, icon: 'G',
    desc: 'A clearing where the trees have died in a perfect circle.' },
  { id: 'wreck', name: 'Fallen Colossus', type: 'landmark', x: 88, z: -40, r: 18, flat: 13, icon: 'X',
    desc: 'The bleached remains of a Colossal felled long ago.' },
  { id: 'calder', name: 'Ruins of Old Calder', type: 'city', x: 172, z: -115, r: 58, flat: 14, icon: 'C',
    desc: 'The old capital. Its towers still scrape the clouds.' },
  { id: 'camp_east', name: "Ranger's Camp", type: 'camp', x: 262, z: 30, r: 10, flat: 12, icon: 'c',
    desc: 'A small abandoned ranger camp.' },
  { id: 'camp_north', name: 'Frostbite Camp', type: 'camp', x: -165, z: -150, r: 10, flat: 20, icon: 'c',
    desc: 'An expedition camp at the foot of the Greyspine.' },
  { id: 'caverns', name: 'Hollow Caverns', type: 'cave', x: -60, z: -178, r: 12, flat: 18, icon: 'U',
    desc: 'A mine sealed by the Republic. Its depths hum.' },
  { id: 'maw', name: 'The Maw', type: 'lair', x: 40, z: -258, r: 46, flat: 16, icon: '!',
    desc: 'A vast crater in the Greyspine. The source of the Pulse.' },
  { id: 'shrine', name: 'Weeping Shrine', type: 'hidden', x: 255, z: -245, r: 9, flat: 24, icon: 'S', hidden: true,
    desc: 'A forgotten shrine to a kneeling giant.' },
  { id: 'grotto', name: 'Glimmer Grotto', type: 'hidden', x: -265, z: 250, r: 9, flat: 11, icon: 'S', hidden: true,
    desc: 'A sheltered hollow rich with iron.' },
];

export const LOC = Object.fromEntries(LOCATIONS.map((l) => [l.id, l]));

export const RIVER_IN = [[150, -330], [128, -250], [108, -180], [128, -100], [118, -40], [80, 5]];
export const RIVER_OUT = [[60, 45], [95, 95], [112, 160], [92, 230], [120, 330]];

export const ROADS = [
  [[0, 115], [-5, 80], [-30, 62], [5, 15], [20, -25], [90, -60], [150, -105]],
  [[55, 170], [100, 158], [140, 140]],
  [[-55, 170], [-90, 190], [-125, 215]],
  [[-30, 62], [-70, 0], [-120, -60], [-160, -140]],
  [[90, -60], [70, -130], [55, -200], [42, -220]],
  [[-120, -60], [-80, -140], [-62, -168]],
];

export const UNDERGROUND = { x: -60, z: -178, y: -100 };
