import * as THREE from 'three';

// Block ids. Nothing here is borrowed from another game: the palette and names are ours.
export const AIR = 0;
export const GRASS = 1;
export const ROCK = 2;
export const SAND = 3;
export const WOOD = 4;
export const LEAVES = 5;
export const ANCHOR = 6;
export const CLOUD = 7;
export const LANTERN = 8;

export const BLOCK_INFO = {
  [GRASS]: { name: 'Grass', color: 0x6f9d4c, solid: true },
  [ROCK]: { name: 'Rock', color: 0x7c7f8c, solid: true },
  [SAND]: { name: 'Sand', color: 0xd8c08c, solid: true },
  [WOOD]: { name: 'Timber', color: 0x8a5c36, solid: true },
  [LEAVES]: { name: 'Leaves', color: 0x4b7c42, solid: true },
  [ANCHOR]: { name: 'Anchor Root', color: 0x5b5680, solid: true },
  [CLOUD]: { name: 'Cloudstone', color: 0xe8e4ff, solid: true },
  [LANTERN]: { name: 'Lantern', color: 0xffc46b, solid: true },
};

// The five blocks the player can place. Anchor Root is the twist's defensive block.
export const SELECTABLE = [GRASS, ROCK, SAND, WOOD, ANCHOR];

const rng = (seed) => {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

function canvas(size = 32) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

function texture(c, repeat = 1) {
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

function speckle(ctx, size, rand, colors, count) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const s = rand() < 0.75 ? 1 : 2;
    ctx.fillRect(x, y, s, s);
  }
}

function makeGrass() {
  const size = 32;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const rand = rng(101);
  ctx.fillStyle = '#5f8f3f';
  ctx.fillRect(0, 0, size, size);
  speckle(ctx, size, rand, ['#6fa84a', '#547f37', '#7bb455', '#4a7030', '#8cbf63'], 520);
  // A few upright blades so the top reads as grass, not a flat green cube.
  for (let i = 0; i < 26; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    ctx.strokeStyle = rand() < 0.5 ? '#8ecb62' : '#3f6529';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() < 0.5 ? -1 : 1), y - 3 - Math.floor(rand() * 3));
    ctx.stroke();
  }
  return texture(c);
}

function makeRock() {
  const size = 32;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const rand = rng(202);
  ctx.fillStyle = '#7a7c88';
  ctx.fillRect(0, 0, size, size);
  speckle(ctx, size, rand, ['#8b8d99', '#6b6d79', '#9698a3', '#5f616c', '#a0a1ab'], 560);
  // Short strata lines and fractures.
  for (let i = 0; i < 18; i++) {
    ctx.strokeStyle = rand() < 0.5 ? 'rgba(70,72,84,0.55)' : 'rgba(180,182,194,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    ctx.moveTo(x, y);
    ctx.lineTo(x + 3 + Math.floor(rand() * 7), y + (rand() < 0.5 ? 1 : -1));
    ctx.stroke();
  }
  return texture(c);
}

function makeSand() {
  const size = 32;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const rand = rng(303);
  ctx.fillStyle = '#d8c08c';
  ctx.fillRect(0, 0, size, size);
  speckle(ctx, size, rand, ['#e4d09f', '#c9ae78', '#eeddb4', '#bfa46d', '#f2e6c4'], 520);
  return texture(c);
}

function makeWood() {
  const size = 32;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const rand = rng(404);
  ctx.fillStyle = '#8a5c36';
  ctx.fillRect(0, 0, size, size);
  for (let x = 0; x < size; x += 4) {
    ctx.fillStyle = rand() < 0.5 ? 'rgba(94,58,30,0.55)' : 'rgba(166,112,62,0.55)';
    ctx.fillRect(x, 0, 1 + Math.floor(rand() * 2), size);
  }
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = 'rgba(62,38,20,0.65)';
    ctx.beginPath();
    ctx.ellipse(Math.floor(rand() * size), Math.floor(rand() * size), 2, 1, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  speckle(ctx, size, rand, ['#9a6a3f', '#714a29', '#a97a4c'], 120);
  return texture(c);
}

function makeLeaves() {
  const size = 32;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const rand = rng(505);
  ctx.fillStyle = '#3f7138';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 150; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const r = 2 + Math.floor(rand() * 4);
    ctx.fillStyle = ['#4b7c42', '#35602f', '#5d914f', '#2c5228', '#6aa35a'][Math.floor(rand() * 5)];
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return texture(c);
}

function makeAnchor() {
  const size = 32;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const rand = rng(606);
  ctx.fillStyle = '#3b3550';
  ctx.fillRect(0, 0, size, size);
  speckle(ctx, size, rand, ['#4b4466', '#2e2a40', '#5c547d', '#252232'], 260);
  // Bright roots gripping the stone.
  ctx.strokeStyle = '#7fe7d4';
  ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    let x = 4 + Math.floor(rand() * 24);
    let y = 4 + Math.floor(rand() * 24);
    ctx.moveTo(x, y);
    for (let j = 0; j < 3; j++) {
      x += (rand() < 0.5 ? -1 : 1) * (2 + Math.floor(rand() * 4));
      y += (rand() < 0.5 ? -1 : 1) * (2 + Math.floor(rand() * 4));
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(190,255,240,0.9)';
  ctx.fillRect(15, 15, 2, 2);
  return texture(c);
}

function makeCloud() {
  const size = 32;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const rand = rng(707);
  ctx.fillStyle = '#e9e6ff';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = ['#f7f4ff', '#d9d4f2', '#e2dcf8', '#c9c2e6'][Math.floor(rand() * 4)];
    ctx.beginPath();
    ctx.arc(Math.floor(rand() * size), Math.floor(rand() * size), 2 + Math.floor(rand() * 4), 0, Math.PI * 2);
    ctx.fill();
  }
  return texture(c);
}

function makeLantern() {
  const size = 32;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const rand = rng(808);
  ctx.fillStyle = '#2a1c16';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#ffcf78';
  ctx.fillRect(4, 4, 24, 24);
  ctx.fillStyle = '#ffe6a8';
  ctx.fillRect(7, 7, 18, 18);
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = rand() < 0.5 ? '#ffd88a' : '#fff3c4';
    ctx.fillRect(5 + Math.floor(rand() * 22), 5 + Math.floor(rand() * 22), 2, 2);
  }
  ctx.strokeStyle = '#1c120e';
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, 28, 28);
  return texture(c);
}

function makeCrack(stage) {
  const size = 32;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const rand = rng(900 + stage);
  ctx.clearRect(0, 0, size, size);
  const lines = [0, 3, 6, 10][stage] ?? 10;
  ctx.strokeStyle = 'rgba(22,14,12,0.92)';
  ctx.lineWidth = stage >= 3 ? 2 : 1.4;
  for (let i = 0; i < lines; i++) {
    let x = 8 + Math.floor(rand() * 16);
    let y = 8 + Math.floor(rand() * 16);
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let j = 0; j < 4; j++) {
      x += (rand() < 0.5 ? -1 : 1) * (2 + Math.floor(rand() * 6));
      y += (rand() < 0.5 ? -1 : 1) * (2 + Math.floor(rand() * 6));
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  if (stage >= 2) {
    ctx.fillStyle = 'rgba(18,11,10,0.55)';
    for (let i = 0; i < stage * 3; i++) {
      ctx.fillRect(Math.floor(rand() * size), Math.floor(rand() * size), 2, 2);
    }
  }
  return texture(c);
}

export function makeBlockTextures() {
  return {
    [GRASS]: makeGrass(),
    [ROCK]: makeRock(),
    [SAND]: makeSand(),
    [WOOD]: makeWood(),
    [LEAVES]: makeLeaves(),
    [ANCHOR]: makeAnchor(),
    [CLOUD]: makeCloud(),
    [LANTERN]: makeLantern(),
  };
}

export function makeCrackTextures() {
  return [null, makeCrack(1), makeCrack(2), makeCrack(3)];
}

export function makeGlowTexture() {
  const c = canvas(128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(150,255,255,0.75)');
  g.addColorStop(0.6, 'rgba(70,220,255,0.18)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.needsUpdate = true;
  return t;
}

export function makeSunTexture() {
  const c = canvas(128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,246,214,1)');
  g.addColorStop(0.2, 'rgba(255,210,140,0.95)');
  g.addColorStop(0.5, 'rgba(255,140,90,0.35)');
  g.addColorStop(1, 'rgba(255,110,80,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.needsUpdate = true;
  return t;
}
