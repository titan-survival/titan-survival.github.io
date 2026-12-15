import { ITEMS } from '../inventory/Items.js';

// 8x8 pixel-art templates. k=outline a=base b=dark c=light s=secondary d=wood e=metal w=white r=red
const T = {
  log: ['........', '.kkkkkk.', 'kbaaaabk', 'kadddaak', 'kadcdaak', 'kadddaak', 'kbaaaabk', '.kkkkkk.'],
  stone: ['........', '..kkkk..', '.kacaak.', 'kaccaabk', 'kaaaabbk', 'kbaabbbk', '.kkkkkk.', '........'],
  ore: ['........', '..kkkk..', '.kasack.', 'kaaaasbk', 'ksaabbbk', 'kbbsabbk', '.kkkkkk.', '........'],
  ingot: ['........', '........', '..kkkkk.', '.kcccck.', 'kaaaaabk', 'kbbbbbk.', '.kkkkk..', '........'],
  fiber: ['...k....', '..kak.k.', '..kakkak', '.kakkak.', '.kakak..', 'kakak...', 'kbbk....', '.kk.....'],
  herb: ['..kwk...', '.kwswk..', '..kak.kw', '.k.akwsw', 'kak.ak.k', '.kaka...', '..kbk...', '..kk....'],
  hide: ['........', '.kk..kk.', 'kabkkbak', 'kaaaaaak', '.kacaak.', 'kaaaaaak', 'kbk..kbk', '.k....k.'],
  cloth: ['........', '.kkkkkk.', 'kccaaack', 'kaaaaabk', 'kcaaaabk', 'kaaaabbk', '.kkkkkk.', '........'],
  scrap: ['........', '.kk.kk..', 'kcakaak.', 'kaabkabk', '.kbk.kk.', 'kaakkcak', 'kbbkkbbk', '.kk..kk.'],
  powder: ['...kk...', '..kssk..', '..kkkk..', '.kaaaak.', 'kaaaaabk', 'kaaaaabk', 'kbbbbbbk', '.kkkkkk.'],
  shard: ['....k...', '...kck..', '...kak..', '..kcak..', '..kaabk.', '.kcaabk.', '.kaabk..', '..kkk...'],
  plank: ['........', 'kkkkkkkk', 'kccccaak', 'kaaaaabk', 'kkkkkkkk', 'kcaaaaak', 'kaaaabbk', 'kkkkkkkk'],
  brick: ['kkkkkkkk', 'kaakcaak', 'kkkkkkkk', 'kcakaabk', 'kkkkkkkk', 'kaakcabk', 'kbbkbbbk', 'kkkkkkkk'],
  rope: ['..kkkk..', '.kaccak.', 'kak..kak', 'kak..kak', '.kaacak.', '..kkkak.', '.....kak', '......k.'],
  berry: ['....kk..', '...kdk..', '.kkk.kk.', 'kcaakcak', 'kaabkabk', '.kkkakk.', '..kcaak.', '..kkkk..'],
  mushroom: ['..kkkk..', '.kawaak.', 'kaaaawak', 'kbbbbbbk', '.kkwwkk.', '...kwk..', '...kwk..', '...kkk..'],
  meat: ['........', '..kkkk..', '.kacaak.', 'kaaaaabk', 'kabaabk.', '.kbbbkwk', '..kkk.kw', '.......k'],
  bowl: ['..k.k...', '.k.k.k..', 'kkkkkkkk', 'kaaaaaak', 'kdccccdk', '.kddddk.', '..kkkk..', '........'],
  can: ['........', '.kkkkkk.', 'keeeeeek', 'kaaaaaak', 'kawwwaak', 'kaaaaaak', 'keeeeeek', '.kkkkkk.'],
  flask: ['...kk...', '...kek..', '..kddk..', '.kaccak.', 'kaccaabk', 'kaaaabbk', 'kbaabbbk', '.kkkkkk.'],
  bandage: ['........', '.kkkkkk.', 'kwwwwwwk', 'kwwrrwwk', 'kwrrrrwk', 'kwwrrwwk', 'kwwwwwwk', '.kkkkkk.'],
  medkit: ['..kkkk..', '..k..k..', 'kkkkkkkk', 'kaawwaak', 'kawwwwak', 'kaawwaak', 'kbbbbbbk', 'kkkkkkkk'],
  potion: ['...kk...', '...kk...', '..kddk..', '..kaak..', '.kacaak.', 'kaccaaak', 'kaaaabbk', '.kkkkkk.'],
  axe: ['....kkk.', '...kaaak', '...kcabk', '..kdkbk.', '.kdk.k..', '.kdk....', 'kdk.....', 'kk......'],
  pick: ['..kkkk..', '.kaaaak.', 'kak.dkak', 'kk.dk.kk', '..kdk...', '.kdk....', 'kdk.....', 'kk......'],
  sword: ['......kk', '.....kck', '....kcak', '...kcak.', 'k.kcak..', '.kdak...', '.kdk....', 'k..k....'],
  lance: ['......kk', '.....ksk', '....ksk.', '...kek..', '..kek...', '.kek....', 'kek.....', 'kk......'],
  flare: ['...ksk..', '..kssk..', '...kk...', '..kaak..', '..kcak..', '..kaak..', '..kbbk..', '..kkkk..'],
  bomb: ['.....k..', '....kwk.', '...kk...', '.kkkkk..', 'kcaaaak.', 'kaaaabk.', 'kabbbbk.', '.kkkkk..'],
  shield: ['kkkkkkkk', 'kcaaaabk', 'kaaeaabk', 'kaeeeabk', 'kaaeaabk', '.kaaabk.', '..kabk..', '...kk...'],
  helm: ['........', '..kkkk..', '.kcaaak.', 'kcaaaabk', 'kaaaaabk', 'kakkkkak', 'kak..kak', '.k....k.'],
  chest: ['.kk..kk.', 'kaakkaak', 'kcaaaabk', 'kaaaaabk', '.kaaaak.', '.kaaabk.', '.kabbbk.', '.kkkkkk.'],
  boots: ['........', '.kkk.kkk', '.kak.kak', '.kak.kak', '.kak.kak', 'kaak.kaak'.slice(0, 8), 'kbbkkbbk', 'kkkkkkkk'],
  gear: ['.kk..kk.', 'keekkeek', 'keaakaek', '.kaaaak.', '.kaccak.', 'keaakaek', 'keekkeek', '.kk..kk.'],
  trap: ['........', '.k.k.k.k', 'kekekeke', 'kekekeke', 'kkkkkkkk', 'kaaaaaak', 'kbbbbbbk', 'kkkkkkkk'],
  bag: ['..kkkk..', '.k....k.', 'kkkkkkkk', 'kcaaaabk', 'kaakkaak', 'kaaeeaak', 'kbaaaabk', '.kkkkkk.'],
  key: ['.kkk....', 'kcask...', 'kaabk...', '.kkbkkkk', '....kaak', '....k.kk', '........', '........'],
};

const cache = new Map();
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
const shade = (n, f) => {
  const r = Math.min(255, ((n >> 16) & 255) * f), g = Math.min(255, ((n >> 8) & 255) * f), b = Math.min(255, (n & 255) * f);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
};

export function iconURL(id) {
  if (cache.has(id)) return cache.get(id);
  const it = ITEMS[id];
  const tpl = T[it?.icon] || T.stone;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 32;
  const ctx = cv.getContext('2d');
  const col = it?.color ?? 0x888888, sec = it?.sec ?? 0xffd040;
  const pal = { k: '#16110d', a: hex(col), b: shade(col, 0.62), c: shade(col, 1.4), s: hex(sec), d: '#6a4a2a', e: '#b8bcc4', w: '#f2efe6', r: '#c83030' };
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const ch = tpl[y][x];
    if (!ch || ch === '.') continue;
    ctx.fillStyle = pal[ch] || pal.a;
    ctx.fillRect(x * 4, y * 4, 4, 4);
  }
  const url = cv.toDataURL();
  cache.set(id, url);
  return url;
}
