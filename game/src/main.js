import { World } from './world.js';
import { GameRenderer } from './render.js';
import { Player } from './player.js';
import { Crumble } from './crumble.js';
import { AudioEngine } from './audio.js';
import { Hud } from './hud.js';
import { setupShot } from './shots.js';

const SHARD_TOTAL = 12;
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 7;
const shot = params.get('shot');

class Game {
  constructor() {
    this.seed = seed;
    this.canvas = document.getElementById('game');
    this.state = 'title';
    this.shardsCollected = 0;
    this.blocksPlaced = 0;
    this.elapsed = 0;
    this.startTime = 0;
    this.lastTime = performance.now();
    this.shotFrozen = false;
    this.titleAngle = 0;

    this.world = new World(this.seed);
    this.renderer = new GameRenderer(this.canvas, this.world);
    this.audio = new AudioEngine();
    this.hud = new Hud({
      onPlay: () => this.startPlay(),
      onRestart: () => this.restart(),
    });
    this.crumble = new Crumble({
      world: this.world,
      renderer: this.renderer,
      audio: this.audio,
      onIntegrity: (value) => {
        if (this.state === 'play' && !this.shotFrozen) this.updateHud(value);
      },
      onLose: (cause) => this.lose(cause),
    });
    this.player = new Player({
      world: this.world,
      renderer: this.renderer,
      audio: this.audio,
      callbacks: {
        onBreak: (cell) => this.crumble.onBlockRemoved(cell),
        onPlace: (cell, id) => {
          this.blocksPlaced++;
          this.crumble.onBlockPlaced(cell, id);
          if (id === 6) this.hud.toast('Anchor Root placed — the rim around it is held.');
        },
        onSelect: (index) => this.hud.select(index),
        onRestart: () => this.restart(),
        onMute: () => this.toggleMute(),
        onLockChange: (locked) => {
          if (!locked && this.state === 'play' && !this.shotFrozen) {
            this.hud.toast('Click the world to recapture the mouse');
          }
        },
      },
    });

    this.hud.showTitle();
    this.renderer.setCameraPose({ x: 30, y: 36, z: 66 }, { x: 32, y: 20, z: 32 });
    this.exposeDebug();
    if (shot) {
      setupShot(shot, this);
    }
    requestAnimationFrame((t) => this.loop(t));
  }

  exposeDebug() {
    const self = this;
    window.__skyfall = {
      get state() { return self.state; },
      get world() { return self.world; },
      get player() { return self.player; },
      get crumble() { return self.crumble; },
      get renderer() { return self.renderer; },
      get score() { return self.currentScore(); },
      start: () => self.startPlay(),
      restart: () => self.restart(),
      collectAll() {
        for (const shard of self.world.shards) {
          if (shard.collected) continue;
          shard.collected = true;
          self.shardsCollected++;
          self.renderer.setShardCollected(shard.id);
        }
        self.updateHud();
      },
      teleportCamp() {
        const c = self.world.camp;
        self.player.position.set(c.x, c.y + 0.1, c.z);
        self.player.velocity.set(0, 0, 0);
      },
      breakAt: () => self.player.breakBlock(),
      placeAt: () => self.player.placeBlock(),
      forceWave: () => self.crumble.forceWave(),
      collapse: () => self.crumble.collapseForTest(),
      setCrumbleTimer: (t) => { self.crumble.timer = t; },
      setPosition: (x, y, z) => self.player.position.set(x, y, z),
    };
  }

  startPlay() {
    if (this.state === 'play') return;
    this.audio.unlock();
    this.state = 'play';
    this.player.enabled = true;
    this.player.reset(this.world.spawn);
    this.hud.showPlay();
    this.hud.select(0);
    this.startTime = performance.now();
    this.elapsed = 0;
    this.updateHud();
    this.player.requestLock();
    if (!this.shotFrozen) {
      this.hud.toast('Collect 12 Skyshards, then reach the Cloud Camp', 2600);
    }
  }

  restart() {
    this.audio.unlock();
    this.world = new World(this.seed);
    this.renderer.clearEffects();
    this.renderer.world = this.world;
    this.renderer.rebuildWorld();
    this.renderer.buildShards();
    this.crumble.reset(this.world);
    this.player.setWorld(this.world);
    this.shardsCollected = 0;
    this.blocksPlaced = 0;
    this.elapsed = 0;
    this.startTime = performance.now();
    this.state = 'play';
    this.player.enabled = true;
    this.hud.showPlay();
    this.hud.select(0);
    this.hud.setMuted(this.audio.muted);
    this.updateHud();
    this.player.requestLock();
    this.hud.toast('The isles are whole again. Build inward.', 2200);
  }

  currentScore() {
    const timeBonus = Math.max(0, 300 - this.elapsed);
    return Math.round(this.shardsCollected * 100 + this.blocksPlaced * 10 + timeBonus);
  }

  updateHud(integrityOverride) {
    this.hud.update({
      shards: this.shardsCollected,
      total: SHARD_TOTAL,
      integrity: integrityOverride ?? this.crumble.integrity,
      nextWave: this.crumble.nextWaveIn,
      score: this.currentScore(),
    });
  }

  collectShards() {
    for (const shard of this.world.shards) {
      if (shard.collected) continue;
      const dx = shard.x - this.player.position.x;
      const dy = shard.y - (this.player.position.y + 0.9);
      const dz = shard.z - this.player.position.z;
      if (dx * dx + dy * dy + dz * dz < 2.2) {
        shard.collected = true;
        this.shardsCollected++;
        this.renderer.setShardCollected(shard.id);
        this.audio.chime();
        this.hud.toast(`Skyshard ${this.shardsCollected} / ${SHARD_TOTAL}`);
      }
    }
  }

  checkWin() {
    if (this.shardsCollected < SHARD_TOTAL) return;
    const dx = this.player.position.x - this.world.camp.x;
    const dz = this.player.position.z - this.world.camp.z;
    const dy = this.player.position.y - this.world.camp.y;
    if (dx * dx + dz * dz < 4.2 * 4.2 && Math.abs(dy) < 4) {
      this.win();
    }
  }

  win() {
    if (this.state !== 'play') return;
    this.state = 'win';
    this.player.enabled = false;
    if (document.pointerLockElement) document.exitPointerLock();
    this.hud.showWin({ score: this.currentScore(), time: this.elapsed });
    this.audio.win();
  }

  lose(cause) {
    if (this.state !== 'play') return;
    this.state = 'lose';
    this.player.enabled = false;
    if (document.pointerLockElement) document.exitPointerLock();
    this.hud.showLose({
      score: this.currentScore(),
      shards: this.shardsCollected,
      time: this.elapsed,
      cause,
    });
    this.audio.lose();
  }

  toggleMute() {
    const muted = this.audio.toggleMute();
    this.hud.setMuted(muted);
    this.hud.toast(muted ? 'Sound muted' : 'Sound on', 1100);
  }

  loop(now) {
    const dt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.titleAngle += dt;

    if (!this.shotFrozen) {
      if (this.state === 'play') {
        this.player.update(dt);
        this.crumble.update(dt);
        this.collectShards();
        this.checkWin();
        this.updateHud();
        if (this.player.position.y < -12) this.lose('void');
        this.elapsed += dt;
      } else if (this.state === 'title') {
        const a = this.titleAngle * 0.07;
        this.renderer.setCameraPose(
          { x: 32 + Math.sin(a) * 9, y: 35.5, z: 64 + Math.cos(a) * 5 },
          { x: 32, y: 20, z: 32 },
        );
      }
    }

    if (this.state === 'play' && !this.shotFrozen) this.renderer.syncCamera(this.player);
    this.renderer.update(dt, this.titleAngle);
    this.renderer.render();
    requestAnimationFrame((t) => this.loop(t));
  }
}

new Game();
