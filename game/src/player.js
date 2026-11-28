import * as THREE from 'three';
import { AIR, GRASS, SELECTABLE } from './blocks.js';

const HALF = 0.32;
const HEIGHT = 1.75;

export class Player {
  constructor({ world, renderer, audio, callbacks }) {
    this.world = world;
    this.renderer = renderer;
    this.audio = audio;
    this.callbacks = callbacks;
    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.yaw = Math.PI / 2;
    this.pitch = -0.05;
    this.onGround = false;
    this.enabled = false;
    this.locked = false;
    this.selected = GRASS;
    this.keys = new Set();
    this.canvas = renderer.canvas;
    this.reset(world.spawn);
    this.bind();
  }

  reset(spawn) {
    this.position.set(spawn.x, spawn.y, spawn.z);
    this.velocity.set(0, 0, 0);
    this.yaw = Math.PI / 2;
    this.pitch = -0.08;
    this.onGround = false;
  }

  setWorld(world) {
    this.world = world;
    this.reset(world.spawn);
  }

  bind() {
    window.addEventListener('keydown', (e) => {
      if (['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight'].includes(e.code) && this.enabled) {
        e.preventDefault();
      }
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space' && this.enabled) e.preventDefault();
      if (e.code === 'KeyM') this.callbacks.onMute?.();
      if (e.code === 'KeyR') this.callbacks.onRestart?.();
      if (this.enabled) {
        const index = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].indexOf(e.code);
        if (index >= 0) {
          this.selected = SELECTABLE[index];
          this.callbacks.onSelect?.(index);
        }
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    window.addEventListener('mousemove', (e) => {
      if (!this.locked || !this.enabled) return;
      this.yaw -= e.movementX * 0.0022;
      this.pitch -= e.movementY * 0.0022;
      this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch));
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      if (!this.locked) {
        this.requestLock();
        return;
      }
      if (e.button === 0) this.breakBlock();
      if (e.button === 2) this.placeBlock();
    });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      this.callbacks.onLockChange?.(this.locked);
    });
    this.canvas.addEventListener('click', () => {
      if (this.enabled && !this.locked) this.requestLock();
    });
  }

  requestLock() {
    if (this.canvas.requestPointerLock) {
      const result = this.canvas.requestPointerLock();
      if (result && typeof result.catch === 'function') result.catch(() => {});
    }
  }

  lookDir() {
    const cp = Math.cos(this.pitch);
    return new THREE.Vector3(
      -Math.sin(this.yaw) * cp,
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * cp,
    ).normalize();
  }

  eye() {
    return new THREE.Vector3(this.position.x, this.position.y + 1.62, this.position.z);
  }

  target() {
    return this.world.raycast(this.eye(), this.lookDir(), 6);
  }

  collides(px, py, pz) {
    const minX = Math.floor(px - HALF);
    const maxX = Math.floor(px + HALF);
    const minY = Math.floor(py + 0.001);
    const maxY = Math.floor(py + HEIGHT - 0.001);
    const minZ = Math.floor(pz - HALF);
    const maxZ = Math.floor(pz + HALF);
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          if (this.world.isSolid(x, y, z)) return true;
        }
      }
    }
    return false;
  }

  moveAxis(axis, amount) {
    if (amount === 0) return false;
    const steps = Math.max(1, Math.ceil(Math.abs(amount) / 0.22));
    const step = amount / steps;
    for (let i = 0; i < steps; i++) {
      const next = this.position[axis] + step;
      const p = { x: this.position.x, y: this.position.y, z: this.position.z };
      p[axis] = next;
      if (this.collides(p.x, p.y, p.z)) return true;
      this.position[axis] = next;
    }
    return false;
  }

  update(dt) {
    if (!this.enabled) return;
    const forward = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const strafe = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const len = Math.hypot(forward, strafe) || 1;
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const speed = sprint ? 8.2 : 5.3;
    const fx = (-Math.sin(this.yaw) * forward + Math.cos(this.yaw) * strafe) / len;
    const fz = (-Math.cos(this.yaw) * forward - Math.sin(this.yaw) * strafe) / len;
    const targetVX = fx * speed;
    const targetVZ = fz * speed;
    const responsiveness = this.onGround ? 16 : 6;
    this.velocity.x += (targetVX - this.velocity.x) * Math.min(1, responsiveness * dt);
    this.velocity.z += (targetVZ - this.velocity.z) * Math.min(1, responsiveness * dt);

    if (this.keys.has('Space') && this.onGround) {
      this.velocity.y = 8.4;
      this.onGround = false;
    }
    this.velocity.y -= 24 * dt;
    if (this.velocity.y < -38) this.velocity.y = -38;

    const hitX = this.moveAxis('x', this.velocity.x * dt);
    if (hitX) this.velocity.x = 0;
    const hitZ = this.moveAxis('z', this.velocity.z * dt);
    if (hitZ) this.velocity.z = 0;
    const oldY = this.position.y;
    const hitY = this.moveAxis('y', this.velocity.y * dt);
    if (hitY) {
      if (this.velocity.y < 0) {
        this.onGround = true;
        this.position.y = Math.floor(this.position.y + 0.001) + 0.001;
      }
      this.velocity.y = 0;
    } else if (this.velocity.y < 0) {
      this.onGround = false;
    }
    if (this.position.y < oldY - 0.001 && !hitY) this.onGround = false;

    this.renderer.setHighlight(this.target());
  }

  breakBlock() {
    const hit = this.target();
    if (!hit) return false;
    const id = this.world.get(hit.x, hit.y, hit.z);
    if (id === AIR) return false;
    this.world.set(hit.x, hit.y, hit.z, AIR);
    this.renderer.rebuildWorld();
    this.renderer.spawnBreakParticles(hit, id);
    this.renderer.setHighlight(this.target());
    this.audio.thock();
    this.callbacks.onBreak?.(hit, id);
    return true;
  }

  intersectsPlayer(x, y, z) {
    const p = this.position;
    return (
      x + 1 > p.x - HALF && x < p.x + HALF &&
      y + 1 > p.y && y < p.y + HEIGHT &&
      z + 1 > p.z - HALF && z < p.z + HALF
    );
  }

  placeBlock() {
    const hit = this.target();
    if (!hit) return false;
    const x = hit.x + hit.nx;
    const y = hit.y + hit.ny;
    const z = hit.z + hit.nz;
    if (!this.world.inBounds(x, y, z)) return false;
    if (this.world.isSolid(x, y, z)) return false;
    if (this.intersectsPlayer(x, y, z)) return false;
    this.world.set(x, y, z, this.selected);
    this.renderer.rebuildWorld();
    this.renderer.setHighlight(this.target());
    this.audio.place();
    this.callbacks.onPlace?.({ x, y, z }, this.selected);
    return true;
  }
}
