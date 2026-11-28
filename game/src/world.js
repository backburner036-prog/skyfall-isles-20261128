import { AIR, GRASS, ROCK, SAND, WOOD, LEAVES, ANCHOR, CLOUD, LANTERN } from './blocks.js';

export const WORLD_W = 64;
export const WORLD_H = 44;
export const WORLD_D = 64;

const index = (x, y, z) => (y * WORLD_D + z) * WORLD_W + x;
const hash = (x, z, seed) => {
  const n = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
};

export class World {
  constructor(seed = 7) {
    this.seed = seed >>> 0;
    this.data = new Uint8Array(WORLD_W * WORLD_H * WORLD_D);
    this.protected = new Set();
    this.shards = [];
    this.camp = { x: 8.5, y: 24, z: 32.5 };
    this.spawn = { x: 36.5, y: 24, z: 32.5 };
    this.generate();
  }

  key(x, y, z) {
    return `${x},${y},${z}`;
  }

  inBounds(x, y, z) {
    return x >= 0 && y >= 0 && z >= 0 && x < WORLD_W && y < WORLD_H && z < WORLD_D;
  }

  get(x, y, z) {
    if (!this.inBounds(x, y, z)) return AIR;
    return this.data[index(x, y, z)];
  }

  set(x, y, z, id) {
    if (!this.inBounds(x, y, z)) return;
    this.data[index(x, y, z)] = id;
  }

  isSolid(x, y, z) {
    return this.get(x, y, z) !== AIR;
  }

  isProtected(x, y, z) {
    return this.protected.has(this.key(x, y, z));
  }

  topAt(x, z) {
    for (let y = WORLD_H - 1; y >= 0; y--) {
      if (this.isSolid(x, y, z)) return y;
    }
    return -1;
  }

  surfaceY(x, z) {
    return this.topAt(x, z) + 1;
  }

  island(cx, cz, radius, base) {
    const r2 = radius * radius;
    for (let x = cx - radius; x <= cx + radius; x++) {
      for (let z = cz - radius; z <= cz + radius; z++) {
        const dx = x - cx;
        const dz = z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 > r2) continue;
        const t = 1 - Math.sqrt(d2) / radius;
        const bump = Math.floor((hash(x, z, this.seed) - 0.5) * 2.2);
        const top = base + bump + Math.floor(t * 1.6);
        const depth = 2 + Math.floor(t * t * 10) + Math.floor(hash(x, z, this.seed + 11) * 2);
        const edge = Math.sqrt(d2) / radius > 0.78;
        for (let y = top - depth; y <= top; y++) {
          let id = ROCK;
          if (y === top) id = edge ? SAND : GRASS;
          this.set(x, y, z, id);
        }
      }
    }
  }

  tree(x, z) {
    const base = this.topAt(x, z);
    if (base < 0) return;
    for (let i = 1; i <= 4; i++) {
      this.set(x, base + i, z, WOOD);
      this.protected.add(this.key(x, base + i, z));
    }
    const cy = base + 4;
    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -1; dy <= 2; dy++) {
        for (let dz = -2; dz <= 2; dz++) {
          const d = Math.abs(dx) + Math.abs(dy) + Math.abs(dz);
          if (d > 3) continue;
          if (dx === 0 && dy === 0 && dz === 0) continue;
          if (this.get(x + dx, cy + dy, z + dz) !== AIR) continue;
          this.set(x + dx, cy + dy, z + dz, LEAVES);
        }
      }
    }
  }

  bridge() {
    const deck = Math.max(this.topAt(17, 32), this.topAt(13, 32));
    for (let x = 13; x <= 17; x++) {
      for (let z = 31; z <= 32; z++) {
        this.set(x, deck, z, WOOD);
        this.protected.add(this.key(x, deck, z));
        this.set(x, deck - 1, z, WOOD);
        this.protected.add(this.key(x, deck - 1, z));
      }
    }
    for (let x = 15; x <= 16; x++) {
      for (let z = 31; z <= 32; z++) {
        for (let y = deck - 3; y <= deck - 2; y++) {
          this.set(x, y, z, WOOD);
          this.protected.add(this.key(x, y, z));
        }
      }
    }
    // A simple rail on both sides, leaving room to step onto the deck.
    for (let x = 13; x <= 17; x++) {
      this.set(x, deck + 1, 30, WOOD);
      this.set(x, deck + 1, 33, WOOD);
      this.protected.add(this.key(x, deck + 1, 30));
      this.protected.add(this.key(x, deck + 1, 33));
    }
  }

  campBuild() {
    const base = this.topAt(8, 32);
    this.camp = { x: 8.5, y: base + 1, z: 32.5 };
    // Timber platform.
    for (let x = 5; x <= 11; x++) {
      for (let z = 29; z <= 35; z++) {
        this.set(x, base, z, WOOD);
        this.protected.add(this.key(x, base, z));
      }
    }
    // Hut walls, open toward the bridge (east).
    for (let y = base + 1; y <= base + 2; y++) {
      for (let x = 7; x <= 9; x++) {
        for (let z = 31; z <= 33; z++) {
          const edge = x === 7 || x === 9 || z === 31 || z === 33;
          if (!edge) continue;
          if (x === 9 && z === 32) continue; // doorway
          this.set(x, y, z, WOOD);
          this.protected.add(this.key(x, y, z));
        }
      }
    }
    // Cloudstone roof.
    for (let x = 6; x <= 10; x++) {
      for (let z = 30; z <= 34; z++) {
        this.set(x, base + 3, z, CLOUD);
        this.protected.add(this.key(x, base + 3, z));
      }
    }
    // Lanterns on the four platform corners.
    for (const [x, z] of [[5, 29], [11, 29], [5, 35], [11, 35]]) {
      this.set(x, base + 1, z, LANTERN);
      this.protected.add(this.key(x, base + 1, z));
    }
    // A warm anchor at the camp's heart: the camp is the safe place to reach.
    this.set(8, base + 3, 32, ANCHOR);
    this.protected.add(this.key(8, base + 3, 32));
  }

  scatterShards() {
    const spots = [
      [28, 28], [36, 28], [28, 36], [36, 36], [32, 24], [32, 40],
      [6, 30], [10, 34], [8, 32],
      [52, 18], [56, 22], [54, 20],
    ];
    this.shards = spots.map(([x, z], id) => ({
      id,
      x: x + 0.5,
      y: this.topAt(x, z) + 1.55,
      z: z + 0.5,
      collected: false,
    }));
  }

  generate() {
    this.island(32, 32, 15, 22);
    this.island(8, 32, 5, 22);
    this.island(54, 20, 5, 20);
    this.bridge();
    this.tree(26, 26);
    this.tree(38, 40);
    this.tree(24, 38);
    this.tree(40, 24);
    this.campBuild();
    this.scatterShards();
    this.spawn = {
      x: 36.5,
      y: this.topAt(36, 32) + 1.05,
      z: 32.5,
    };
  }

  // Amanatides-Woo voxel traversal: exact first solid block under the crosshair.
  raycast(origin, dir, maxDist = 6) {
    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);
    const stepX = dir.x > 0 ? 1 : -1;
    const stepY = dir.y > 0 ? 1 : -1;
    const stepZ = dir.z > 0 ? 1 : -1;
    const tDeltaX = Math.abs(1 / (dir.x || 1e-9));
    const tDeltaY = Math.abs(1 / (dir.y || 1e-9));
    const tDeltaZ = Math.abs(1 / (dir.z || 1e-9));
    let tMaxX = ((stepX > 0 ? x + 1 - origin.x : origin.x - x) || 1e-9) * tDeltaX;
    let tMaxY = ((stepY > 0 ? y + 1 - origin.y : origin.y - y) || 1e-9) * tDeltaY;
    let tMaxZ = ((stepZ > 0 ? z + 1 - origin.z : origin.z - z) || 1e-9) * tDeltaZ;
    let nx = 0;
    let ny = 0;
    let nz = 0;
    let t = 0;
    if (this.isSolid(x, y, z)) return { x, y, z, nx: 0, ny: 1, nz: 0, t: 0 };
    while (t <= maxDist) {
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        x += stepX;
        t = tMaxX;
        tMaxX += tDeltaX;
        nx = -stepX;
        ny = 0;
        nz = 0;
      } else if (tMaxY < tMaxZ) {
        y += stepY;
        t = tMaxY;
        tMaxY += tDeltaY;
        nx = 0;
        ny = -stepY;
        nz = 0;
      } else {
        z += stepZ;
        t = tMaxZ;
        tMaxZ += tDeltaZ;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }
      if (t > maxDist) break;
      if (this.isSolid(x, y, z)) return { x, y, z, nx, ny, nz, t };
    }
    return null;
  }
}
