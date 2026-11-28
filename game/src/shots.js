import { AIR } from './blocks.js';

function readySoon(delay = 0) {
  setTimeout(() => {
    let frames = 0;
    const tick = () => {
      frames++;
      if (frames >= 3) window.__shotReady = true;
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, delay);
}

// ?shot=title|play|crumble|camp&seed=N stages one deterministic scene and sets window.__shotReady.
export function setupShot(kind, game) {
  const { world, renderer, player, crumble, hud } = game;
  player.enabled = false;
  game.shotFrozen = true;
  window.__shotReady = false;

  if (kind === 'title') {
    game.state = 'title';
    hud.showTitle();
    renderer.setCameraPose({ x: 31, y: 35, z: 64 }, { x: 32, y: 19.5, z: 32 });
    readySoon(120);
    return;
  }

  game.state = 'play';
  hud.showPlay();

  if (kind === 'play') {
    const top = world.topAt(38, 32);
    player.position.set(38.5, top + 1.05, 32.5);
    player.yaw = -Math.PI / 2;
    player.pitch = -0.19;
    renderer.syncCamera(player);
    const bx = 41;
    const bz = 32;
    const by = world.topAt(bx, bz);
    const id = world.get(bx, by, bz);
    if (id !== AIR) {
      world.set(bx, by, bz, AIR);
      renderer.rebuildWorld();
      renderer.spawnBreakParticles({ x: bx, y: by, z: bz }, id);
    }
    renderer.setHighlight({ x: 42, y: world.topAt(42, 32), z: 32 });
    hud.select(0);
    hud.update({ shards: 3, total: 12, integrity: 92, nextWave: 19, score: 438 });
    readySoon(140);
    return;
  }

  if (kind === 'crumble') {
    // A cinematic look at the east rim rather than a first-person view of the void.
    const top = world.topAt(40, 32);
    renderer.setCameraPose({ x: 37, y: top + 8, z: 32 }, { x: 47, y: top - 7, z: 32 });
    crumble.forceWave();
    crumble.forceWave();
    crumble.forceWave();
    // Drop half of the doomed rim so cracks and falling blocks are visible together.
    let doomed = 0;
    for (const [k, entry] of [...crumble.cracks]) {
      if (entry.timer <= 0) continue;
      doomed++;
      if (doomed % 2 !== 0) continue;
      const block = world.get(entry.x, entry.y, entry.z);
      if (block !== AIR) {
        world.set(entry.x, entry.y, entry.z, AIR);
        renderer.addFallingBlock(entry.x, entry.y, entry.z, block);
        crumble.present = Math.max(0, crumble.present - 1);
      }
      crumble.cracks.delete(k);
    }
    renderer.rebuildWorld();
    crumble.refreshCracks();
    crumble.publishIntegrity();
    hud.select(4);
    hud.update({
      shards: 5,
      total: 12,
      integrity: crumble.integrity,
      nextWave: 21,
      score: 742,
    });
    readySoon(420);
    return;
  }

  if (kind === 'camp') {
    const top = world.topAt(24, 32);
    player.position.set(24.5, top + 1.05, 32.5);
    player.yaw = Math.PI / 2;
    player.pitch = -0.035;
    renderer.syncCamera(player);
    hud.select(3);
    hud.update({ shards: 5, total: 12, integrity: 88, nextWave: 11, score: 690 });
    readySoon(140);
    return;
  }

  // Unknown shot name: fall back to the title.
  game.state = 'title';
  hud.showTitle();
  renderer.setCameraPose({ x: 31, y: 35, z: 64 }, { x: 32, y: 19.5, z: 32 });
  readySoon(120);
}
