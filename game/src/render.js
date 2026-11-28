import * as THREE from 'three';
import { AIR, BLOCK_INFO, makeBlockTextures, makeCrackTextures, makeGlowTexture, makeSunTexture } from './blocks.js';
import { WORLD_W, WORLD_H, WORLD_D } from './world.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);

export class GameRenderer {
  constructor(canvas, world) {
    this.canvas = canvas;
    this.world = world;
    this.textures = makeBlockTextures();
    this.crackTextures = makeCrackTextures();
    this.glowTexture = makeGlowTexture();
    this.meshes = new Map();
    this.crackMeshes = [];
    this.falling = [];
    this.particles = [];
    this.shards = [];
    this.selectHighlight = null;

    // Software WebGL in a headless browser is far slower than a GPU; keep its frames cheap.
    this.automated = navigator.webdriver === true;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.automated,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(this.automated ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.LinearToneMapping;
    this.renderer.toneMappingExposure = 1.0;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x8a5866, 48, 130);
    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 500);

    this.materials = {};
    this.buildMaterials();
    this.buildSky();
    this.buildLights();
    this.buildWorldMeshes();
    this.buildShards();
    this.buildCampDecor();
    this.buildHighlight();

    this.clock = 0;
    this.resize = this.resize.bind(this);
    window.addEventListener('resize', this.resize);
  }

  buildMaterials() {
    for (const id of Object.keys(BLOCK_INFO)) {
      const info = BLOCK_INFO[id];
      const emissive = id === '8' || Number(id) === 8 ? 0xffb35a : Number(id) === 6 ? 0x2f8f80 : 0x000000;
      const intensity = Number(id) === 8 ? 1.7 : Number(id) === 6 ? 0.35 : 0;
      this.materials[id] = new THREE.MeshLambertMaterial({
        map: this.textures[id],
        emissive,
        emissiveIntensity: intensity,
      });
    }
  }

  buildSky() {
    // A painted dusk sky as a cheap full-screen background, plus a real sun sprite.
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 8;
    skyCanvas.height = 512;
    const ctx = skyCanvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0.0, '#14132b');
    grad.addColorStop(0.34, '#342345');
    grad.addColorStop(0.58, '#8a4a5f');
    grad.addColorStop(0.72, '#e8795d');
    grad.addColorStop(0.82, '#ff9a5f');
    grad.addColorStop(0.9, '#7b3d4c');
    grad.addColorStop(1.0, '#24162f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 8, 512);
    const tex = new THREE.CanvasTexture(skyCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.scene.background = tex;

    const sun = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeSunTexture(),
      color: 0xffd8a0,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }));
    sun.name = 'sun';
    sun.position.set(-190, 42, -235);
    sun.scale.set(130, 130, 1);
    this.scene.add(sun);

    // A scatter of faint stars in the upper sky.
    const starPositions = [];
    let s = 12345;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
    for (let i = 0; i < 140; i++) {
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(0.25 + rand() * 0.75);
      const r = 260;
      starPositions.push(
        Math.sin(phi) * Math.cos(theta) * r,
        Math.cos(phi) * r,
        Math.sin(phi) * Math.sin(theta) * r,
      );
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
    const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
      color: 0xd9e2ff,
      size: 1.1,
      transparent: true,
      opacity: 0.75,
      fog: false,
      sizeAttenuation: false,
    }));
    stars.name = 'stars';
    this.scene.add(stars);

    // Soft dusk clouds drifting far below and beyond the island.
    this.clouds = new THREE.Group();
    this.clouds.name = 'clouds';
    const cloudMat = new THREE.MeshLambertMaterial({
      color: 0xf3d4cb,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      fog: false,
    });
    for (let i = 0; i < 10; i++) {
      const group = new THREE.Group();
      const n = 3 + Math.floor(rand() * 3);
      for (let j = 0; j < n; j++) {
        const box = new THREE.Mesh(BOX, cloudMat);
        box.scale.set(7 + rand() * 12, 1.4 + rand() * 1.4, 4 + rand() * 7);
        box.position.set((rand() - 0.5) * 20, (rand() - 0.5) * 3, (rand() - 0.5) * 12);
        group.add(box);
      }
      const angle = rand() * Math.PI * 2;
      const radius = 55 + rand() * 55;
      group.position.set(
        Math.cos(angle) * radius,
        -4 + rand() * 16,
        Math.sin(angle) * radius,
      );
      group.userData.speed = 0.15 + rand() * 0.3;
      this.clouds.add(group);
    }
    this.scene.add(this.clouds);
  }

  buildLights() {
    this.scene.add(new THREE.HemisphereLight(0xffb48f, 0x241a33, 0.82));
    const sun = new THREE.DirectionalLight(0xffb878, 1.8);
    sun.position.set(-30, 24, -42);
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight(0x6c8cff, 0.38);
    fill.position.set(26, 12, 30);
    this.scene.add(fill);
    this.campLight = new THREE.PointLight(0xffb35e, 5.5, 26, 1.6);
    this.campLight.position.set(this.world.camp.x, this.world.camp.y + 4, this.world.camp.z);
    this.scene.add(this.campLight);
    const campGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glowTexture,
      color: 0xffb060,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    campGlow.name = 'campglow';
    campGlow.scale.set(9, 9, 1);
    campGlow.position.copy(this.campLight.position);
    this.scene.add(campGlow);
  }

  buildWorldMeshes() {
    const buckets = new Map();
    for (let x = 0; x < WORLD_W; x++) {
      for (let y = 0; y < WORLD_H; y++) {
        for (let z = 0; z < WORLD_D; z++) {
          const id = this.world.get(x, y, z);
          if (id === AIR) continue;
          if (!buckets.has(id)) buckets.set(id, []);
          buckets.get(id).push(x, y, z);
        }
      }
    }
    for (const mesh of this.meshes.values()) {
      this.scene.remove(mesh);
      mesh.dispose();
    }
    this.meshes.clear();
    const dummy = new THREE.Object3D();
    for (const [id, list] of buckets) {
      const material = this.materials[id];
      if (!material) continue;
      const mesh = new THREE.InstancedMesh(BOX, material, list.length / 3);
      mesh.frustumCulled = true;
      for (let i = 0; i < list.length; i += 3) {
        dummy.position.set(list[i] + 0.5, list[i + 1] + 0.5, list[i + 2] + 0.5);
        dummy.updateMatrix();
        mesh.setMatrixAt(i / 3, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.name = `blocks-${id}`;
      this.meshes.set(id, mesh);
      this.scene.add(mesh);
    }
  }

  rebuildWorld() {
    this.buildWorldMeshes();
  }

  buildShards() {
    for (const shard of this.shards) {
      this.scene.remove(shard.group);
    }
    this.shards = this.world.shards.map((s) => {
      const group = new THREE.Group();
      group.position.set(s.x, s.y, s.z);
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.34, 0),
        new THREE.MeshStandardMaterial({
          color: 0x9ff9ff,
          emissive: 0x45e4ff,
          emissiveIntensity: 2.4,
          metalness: 0.25,
          roughness: 0.12,
          transparent: true,
          opacity: 0.96,
        }),
      );
      crystal.rotation.set(0.2, 0.4, 0.1);
      group.add(crystal);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glowTexture,
        color: 0x7ff4ff,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }));
      glow.scale.set(2.8, 2.8, 1);
      group.add(glow);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.55, 0.025, 6, 24),
        new THREE.MeshBasicMaterial({ color: 0x9ff9ff, transparent: true, opacity: 0.7 }),
      );
      ring.rotation.x = Math.PI / 2;
      group.add(ring);
      group.userData = { crystal, ring, baseY: s.y, id: s.id, collected: false };
      group.name = 'shard';
      group.visible = !s.collected;
      this.scene.add(group);
      return group;
    });
  }

  setShardCollected(id) {
    const group = this.shards.find((g) => g.userData.id === id);
    if (group) {
      group.visible = false;
      group.userData.collected = true;
    }
  }

  buildCampDecor() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(38,24,20,0.92)';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#c78a4a';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = '#ffd79a';
    ctx.font = 'bold 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PERKAMPUNGAN AWAN', 256, 50);
    ctx.fillStyle = '#9fe8dd';
    ctx.font = '24px monospace';
    ctx.fillText('CLOUD CAMP', 256, 94);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.7, 1.18),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, transparent: true }),
    );
    const base = this.world.topAt(8, 32);
    sign.position.set(12.35, base + 3.15, 32.5);
    sign.name = 'campsign';
    sign.rotation.y = Math.PI / 2;
    this.scene.add(sign);
    this.campSign = sign;

    // A little campfire glow on the platform.
    const fire = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glowTexture,
      color: 0xff9c47,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    fire.name = 'campfire';
    fire.scale.set(3.4, 2.2, 1);
    fire.position.set(8.5, base + 1.1, 32.5);
    this.scene.add(fire);
    this.campFire = fire;
  }

  buildHighlight() {
    const geo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02));
    const mat = new THREE.LineBasicMaterial({ color: 0xfff2b8, transparent: true, opacity: 0.95 });
    this.highlight = new THREE.LineSegments(geo, mat);
    this.highlight.visible = false;
    this.scene.add(this.highlight);
  }

  setHighlight(cell) {
    if (!cell) {
      this.highlight.visible = false;
      return;
    }
    this.highlight.position.set(cell.x + 0.5, cell.y + 0.5, cell.z + 0.5);
    this.highlight.visible = true;
  }

  updateCracks(cells) {
    for (const mesh of this.crackMeshes) {
      this.scene.remove(mesh);
      mesh.dispose();
    }
    this.crackMeshes = [];
    const byStage = new Map();
    for (const c of cells) {
      if (!byStage.has(c.stage)) byStage.set(c.stage, []);
      byStage.get(c.stage).push(c);
    }
    const dummy = new THREE.Object3D();
    for (const [stage, list] of byStage) {
      const tex = this.crackTextures[stage];
      if (!tex) continue;
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.014, 1.014, 1.014), mat, list.length);
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        dummy.position.set(c.x + 0.5, c.y + 0.5, c.z + 0.5);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      this.crackMeshes.push(mesh);
      this.scene.add(mesh);
    }
  }

  addFallingBlock(x, y, z, id) {
    const material = this.materials[id] || this.materials[1];
    const mesh = new THREE.Mesh(BOX, material);
    mesh.position.set(x + 0.5, y + 0.5, z + 0.5);
    mesh.scale.set(0.96, 0.96, 0.96);
    this.scene.add(mesh);
    this.falling.push({
      mesh,
      vy: -1.5,
      vx: (Math.random() - 0.5) * 1.2,
      vz: (Math.random() - 0.5) * 1.2,
      spin: (Math.random() - 0.5) * 2.5,
      life: 6,
    });
  }

  spawnBreakParticles(cell, id) {
    const info = BLOCK_INFO[id] || BLOCK_INFO[2];
    const material = new THREE.MeshBasicMaterial({ color: info.color });
    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), material);
      mesh.position.set(
        cell.x + 0.2 + Math.random() * 0.6,
        cell.y + 0.2 + Math.random() * 0.6,
        cell.z + 0.2 + Math.random() * 0.6,
      );
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: (Math.random() - 0.5) * 5,
        vy: 1.5 + Math.random() * 4,
        vz: (Math.random() - 0.5) * 5,
        life: 0.85,
      });
    }
  }

  syncCamera(player) {
    this.camera.position.set(player.position.x, player.position.y + 1.62, player.position.z);
    this.camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
  }

  setCameraPose(position, target) {
    this.camera.position.set(position.x, position.y, position.z);
    this.camera.lookAt(target.x, target.y, target.z);
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  update(dt, elapsed) {
    this.clock = elapsed;
    if (this.clouds) {
      for (const cloud of this.clouds.children) {
        cloud.position.x += cloud.userData.speed * dt;
        cloud.position.z += cloud.userData.speed * 0.35 * dt;
        if (cloud.position.x > 140) cloud.position.x = -140;
      }
    }
    for (const group of this.shards) {
      if (!group.visible) continue;
      const { crystal, ring, baseY, id } = group.userData;
      group.position.y = baseY + Math.sin(elapsed * 2.1 + id) * 0.13;
      crystal.rotation.y += dt * 1.6;
      crystal.rotation.x += dt * 0.35;
      ring.rotation.z += dt * 0.9;
    }
    if (this.campLight) {
      this.campLight.intensity = 5.2 + Math.sin(elapsed * 7.3) * 0.45 + Math.sin(elapsed * 13.7) * 0.2;
    }
    if (this.campFire) {
      this.campFire.material.opacity = 0.58 + Math.sin(elapsed * 8.1) * 0.08;
    }
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i];
      f.vy -= 18 * dt;
      f.mesh.position.y += f.vy * dt;
      f.mesh.position.x += f.vx * dt;
      f.mesh.position.z += f.vz * dt;
      f.mesh.rotation.x += f.spin * dt;
      f.mesh.rotation.z += f.spin * 0.7 * dt;
      f.life -= dt;
      if (f.life <= 0 || f.mesh.position.y < -25) {
        this.scene.remove(f.mesh);
        this.falling.splice(i, 1);
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.vy -= 14 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 5;
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  resetShards() {
    this.buildShards();
  }

  clearEffects() {
    for (const f of this.falling) this.scene.remove(f.mesh);
    for (const p of this.particles) this.scene.remove(p.mesh);
    this.falling = [];
    this.particles = [];
  }
}
