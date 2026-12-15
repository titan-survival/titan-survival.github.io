import { WorldGen } from './WorldGen.js';
import { Terrain } from './Terrain.js';
import { CollisionWorld } from './Collision.js';
import { Structures } from './Structures.js';
import { Vegetation } from './Vegetation.js';
import { Water } from './Water.js';
import { LOCATIONS, WATER_Y } from './Locations.js';

export class World {
  constructor(game, seed) {
    this.game = game;
    this.seed = seed;
    this.gen = new WorldGen(seed);
    this.collision = new CollisionWorld(this.gen);
    this.terrain = new Terrain(game, this.gen, game.materials.block);
    game.scene.add(this.terrain.group);
    this.water = new Water(game);
    this.looted = new Set();
    this.publicStations = [];
    this.structures = new Structures(game, this);
    this.vegetation = new Vegetation(game, this);
    for (const n of this.structures.pendingNodes) this.vegetation.addStandalone(n.type, n.x, n.y, n.z);
    this.discovered = new Set(LOCATIONS.filter((l) => l.discovered).map((l) => l.id));
    this.explored = new Uint8Array(64 * 64);
    this.visTimer = 0;
    this.mapCanvas = this.gen.createMapCanvas();
  }

  getHeight(x, z) { return this.gen.getHeight(x, z); }
  surfaceAt(x, z, maxY) { return this.collision.surfaceAt(x, z, maxY); }
  isWater(x, z) { return this.gen.isWater(x, z); }

  update(dt, camPos, viewDist) {
    this.water.update(dt);
    this.vegetation.update(dt);
    this.visTimer -= dt;
    if (this.visTimer <= 0) {
      this.visTimer = 0.4;
      this.terrain.updateVisibility(camPos, viewDist);
      this.vegetation.updateVisibility(camPos, viewDist);
      this.structures.updateVisibility(camPos, viewDist);
      this.terrain.group.visible = camPos.y > -50;
      this.water.mesh.visible = camPos.y > -50;
    }
  }

  markExplored(x, z) {
    const i = Math.floor((x + 320) / 10), j = Math.floor((z + 320) / 10);
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
      const ii = i + a, jj = j + b;
      if (ii < 0 || jj < 0 || ii >= 64 || jj >= 64) continue;
      if (a * a + b * b <= 5) this.explored[jj * 64 + ii] = 1;
    }
  }
  serializeExplored() {
    let s = '';
    for (let i = 0; i < this.explored.length; i += 8) {
      let byte = 0;
      for (let k = 0; k < 8; k++) if (this.explored[i + k]) byte |= 1 << k;
      s += byte.toString(16).padStart(2, '0');
    }
    return s;
  }
  loadExplored(s) {
    if (!s) return;
    for (let i = 0; i < s.length / 2; i++) {
      const byte = parseInt(s.substr(i * 2, 2), 16);
      for (let k = 0; k < 8; k++) this.explored[i * 8 + k] = (byte >> k) & 1;
    }
  }
}

export { WATER_Y };
