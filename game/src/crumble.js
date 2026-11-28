import { AIR, GRASS, ROCK, SAND, WOOD, ANCHOR } from './blocks.js';

const RIM_IDS = new Set([GRASS, ROCK, SAND, WOOD, ANCHOR]);
const ANCHOR_RADIUS = 3.2;
const WAVE_SECONDS = 30;

export class Crumble {
  constructor({ world, renderer, audio, onIntegrity, onLose }) {
    this.world = world;
    this.renderer = renderer;
    this.audio = audio;
    this.onIntegrity = onIntegrity;
    this.onLose = onLose;
    this.reset(world);
  }

  reset(world) {
    this.world = world;
    this.registered = new Map();
    this.cracks = new Map();
    this.total = 0;
    this.present = 0;
    this.timer = WAVE_SECONDS;
    this.waveCount = 0;
    this.lastIntegrity = 100;
    this.dead = false;
    this.renderer.updateCracks([]);
    this.onIntegrity?.(100);
  }

  get integrity() {
    if (this.total === 0) return 100;
    return Math.max(0, Math.min(100, Math.round((this.present / this.total) * 100)));
  }

  get nextWaveIn() {
    return Math.max(0, this.timer);
  }

  key(x, y, z) {
    return `${x},${y},${z}`;
  }

  isRim(x, y, z) {
    const id = this.world.get(x, y, z);
    if (!RIM_IDS.has(id)) return false;
    if (this.world.isProtected(x, y, z)) return false;
    if (this.world.isSolid(x, y + 1, z)) return false;
    return (
      !this.world.isSolid(x + 1, y, z) ||
      !this.world.isSolid(x - 1, y, z) ||
      !this.world.isSolid(x, y, z + 1) ||
      !this.world.isSolid(x, y, z - 1)
    );
  }

  scanRim() {
    const out = [];
    for (let x = 0; x < 64; x++) {
      for (let y = 0; y < 44; y++) {
        for (let z = 0; z < 64; z++) {
          if (this.isRim(x, y, z)) out.push({ x, y, z });
        }
      }
    }
    return out;
  }

  anchors() {
    const list = [];
    for (let x = 0; x < 64; x++) {
      for (let y = 0; y < 44; y++) {
        for (let z = 0; z < 64; z++) {
          if (this.world.get(x, y, z) === ANCHOR) list.push({ x, y, z });
        }
      }
    }
    return list;
  }

  anchored(cell, anchors) {
    for (const a of anchors) {
      if (Math.abs(a.y - cell.y) > 4) continue;
      const dx = a.x - cell.x;
      const dz = a.z - cell.z;
      if (dx * dx + dz * dz <= ANCHOR_RADIUS * ANCHOR_RADIUS) return true;
    }
    return false;
  }

  triggerWave() {
    if (this.dead) return;
    this.waveCount++;
    const rim = this.scanRim();
    const anchors = this.anchors();
    for (const cell of rim) {
      const k = this.key(cell.x, cell.y, cell.z);
      if (!this.registered.has(k)) {
        this.registered.set(k, cell);
        this.total++;
        this.present++;
      }
      if (this.anchored(cell, anchors)) {
        this.cracks.delete(k);
        continue;
      }
      let entry = this.cracks.get(k);
      if (!entry) {
        entry = { x: cell.x, y: cell.y, z: cell.z, stage: 0, timer: 0 };
      }
      if (entry.timer > 0) continue; // already falling
      entry.stage = Math.min(3, entry.stage + 1);
      if (entry.stage >= 3) entry.timer = 1.15;
      this.cracks.set(k, entry);
    }
    // Forget cracks on cells that are gone or no longer at risk.
    for (const [k, entry] of this.cracks) {
      if (!this.world.isSolid(entry.x, entry.y, entry.z)) this.cracks.delete(k);
    }
    this.refreshCracks();
    this.audio?.rumble();
    this.timer = WAVE_SECONDS;
    this.publishIntegrity();
  }

  refreshCracks() {
    const list = [];
    for (const c of this.cracks.values()) {
      if (c.timer <= 0 && c.stage < 3) list.push({ x: c.x, y: c.y, z: c.z, stage: c.stage });
      else if (c.timer > 0) list.push({ x: c.x, y: c.y, z: c.z, stage: 3 });
    }
    this.renderer.updateCracks(list);
  }

  publishIntegrity() {
    const value = this.integrity;
    if (value !== this.lastIntegrity) {
      this.lastIntegrity = value;
      this.onIntegrity?.(value);
    }
    if (value <= 0 && !this.dead) {
      this.dead = true;
      this.onLose?.('integrity');
    }
  }

  update(dt) {
    if (this.dead) return;
    this.timer -= dt;
    if (this.timer <= 0) this.triggerWave();

    let removed = false;
    let changed = false;
    for (const [k, entry] of [...this.cracks]) {
      if (entry.timer <= 0) continue;
      entry.timer -= dt;
      if (entry.timer > 0) continue;
      const id = this.world.get(entry.x, entry.y, entry.z);
      if (id !== AIR) {
        this.world.set(entry.x, entry.y, entry.z, AIR);
        this.renderer.addFallingBlock(entry.x, entry.y, entry.z, id);
        this.present = Math.max(0, this.present - 1);
        removed = true;
      }
      this.cracks.delete(k);
      changed = true;
    }
    if (removed) this.renderer.rebuildWorld();
    if (changed || removed) this.refreshCracks();
    if (removed) this.publishIntegrity();
  }

  onBlockRemoved(cell) {
    const k = this.key(cell.x, cell.y, cell.z);
    if (this.registered.has(k)) {
      const entry = this.cracks.get(k);
      if (entry) this.cracks.delete(k);
      // The player removed a rim block themselves: the island lost support.
      this.present = Math.max(0, this.present - 1);
      this.refreshCracks();
      this.publishIntegrity();
    }
  }

  onBlockPlaced(cell, id) {
    if (id === ANCHOR) {
      // An anchor immediately calms the rim around it.
      for (const [k, entry] of [...this.cracks]) {
        const dx = entry.x - cell.x;
        const dz = entry.z - cell.z;
        if (Math.abs(entry.y - cell.y) <= 4 && dx * dx + dz * dz <= ANCHOR_RADIUS * ANCHOR_RADIUS) {
          this.cracks.delete(k);
        }
      }
      this.refreshCracks();
    }
  }

  // Used by the staged screenshots and the local checks.
  forceWave() {
    this.triggerWave();
  }

  collapseForTest() {
    this.present = 0;
    this.total = Math.max(1, this.total);
    this.cracks.clear();
    this.refreshCracks();
    this.publishIntegrity();
  }
}
