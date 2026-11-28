// Skyfall Isles — make-minecraft-01 hand-in (Node 22, standard library only).
//
// The game is this repository's game/ directory: plain static files a desktop browser loads
// offline (game/index.html, its ES modules and the vendored three.js build), with no network
// request at run time. This program copies game/ and screenshots/ from beside this file to the
// output directory (MAKEFUN_OUTPUT_DIR outside the grader, /output inside it) and writes
// dossier.json with the kit's vendored buildDossier. The dossier is deterministic: the same
// game/ and screenshots/ always produce byte-identical JSON, so a clean output directory is
// replaced each run rather than merged with an older build.
//
//   node serve.ts                      # play locally at http://localhost:8080
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, readGameTree } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps (reference/gate.json). Only text_max_bytes shapes the dossier; the other
// caps refuse an entry the scorer would refuse, so we pass them too and fail here instead.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

if (!existsSync(join(here, 'game', 'index.html'))) {
  throw new Error('game/index.html is missing: the entry has no page to open');
}

mkdirSync(out, { recursive: true });

// Replace, never merge: a stale file from an earlier build would change the dossier.
for (const name of ['game', 'screenshots']) {
  rmSync(join(out, name), { recursive: true, force: true });
}
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const dossierPath = join(out, 'dossier.json');
writeFileSync(dossierPath, buildDossier(out, CAPS));

const shots = readdirSync(join(out, 'screenshots')).filter((name) => /\.(?:png|jpe?g)$/i.test(name));
const tree = readGameTree(join(out, 'game'), CAPS);
const sourceFiles = tree.files.filter((file) => file.cls === 'source').length;
const bytes = statSync(dossierPath).size;
console.log(
  `Skyfall Isles: ${sourceFiles} source files, ${tree.files.length} game files, ` +
  `${shots.length} screenshots (cover ${shots.sort()[0] ?? 'none'}); dossier.json ${bytes} bytes`,
);
