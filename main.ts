// ASTRAEUS — Deep Sector Survey. Hand-in program (Node 22, stdlib only).
//
// The game is this directory's game/ folder: plain static files a desktop
// browser loads offline (game/index.html and its ES modules, no library, no
// network request). This program copies game/ and screenshots/ from beside
// this file to /output and writes /output/dossier.json, the summary the
// judge reads, with the vendored make.fun library.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps: only text_max_bytes shapes the bytes; the rest refuse
// an entry the scorer would refuse (more than 4 screenshots or one over
// 256 KiB; more than 993 files in game/ or 48 MiB of game files in all, or
// a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  for (const line of quickRefusals(out)) console.error(`  ${line}`);
  process.exitCode = 1;
}

// A short second opinion when buildDossier refuses: the headline caps,
// checked directly, so a local run says what to fix without re-reading the
// library. buildDossier's own message above already names the first one.
function quickRefusals(dir: string): string[] {
  const found: string[] = [];
  const walk = (d: string): { files: number; bytes: number } => {
    let files = 0;
    let bytes = 0;
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) {
        const sub = walk(p);
        files += sub.files;
        bytes += sub.bytes;
      } else if (e.isFile()) {
        files++;
        bytes += lstatSync(p).size;
      }
    }
    return { files, bytes };
  };
  try {
    const game = walk(join(dir, 'game'));
    if (game.files > 993) found.push(`dossier cap: game/ has ${game.files} files (max 993)`);
    if (game.bytes > 50331648) found.push(`dossier cap: game/ is ${game.bytes} bytes (max 50331648)`);
    const index = join(dir, 'game', 'index.html');
    if (!existsSync(index)) found.push('dossier: game/index.html is missing');
    else if (lstatSync(index).size > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: game/index.html is over ${INDEX_HTML_MAX_BYTES} bytes`);
  } catch {
    found.push('dossier: game/ cannot be read');
  }
  try {
    const shots = readdirSync(join(dir, 'screenshots')).filter((n) => !n.startsWith('.'));
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > Math.min(4, DOSSIER_MAX_IMAGES)) found.push(`dossier cap: screenshots/ has ${shots.length} files (max 4)`);
    for (const name of shots) {
      const size = lstatSync(join(dir, 'screenshots', name)).size;
      if (size > Math.min(262144, DOSSIER_MAX_BYTES)) found.push(`dossier cap: screenshots/${name} is ${size} bytes (max 262144)`);
    }
  } catch {
    found.push('dossier: screenshots/ cannot be read');
  }
  void GAME_PATH_MAX_BYTES;
  return found;
}
