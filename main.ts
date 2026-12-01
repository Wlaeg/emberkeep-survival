// Entry point for packaging Emberkeep into the competition output directory.
// Uses only the Node 22+ standard library and the vendored makefun-game helper.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const REPO_ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));
const OUTPUT_DIR = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const GATE_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyDirectory(src: string, dest: string): void {
  mkdirSync(dest, { recursive: true });
  cpSync(src, dest, { recursive: true });
}

function packageEntry(): void {
  const gameSrc = join(REPO_ROOT, 'game');
  const shotsSrc = join(REPO_ROOT, 'screenshots');

  mkdirSync(OUTPUT_DIR, { recursive: true });
  copyDirectory(gameSrc, join(OUTPUT_DIR, 'game'));

  const shotsDest = join(OUTPUT_DIR, 'screenshots');
  if (existsSync(shotsSrc)) {
    copyDirectory(shotsSrc, shotsDest);
  } else {
    mkdirSync(shotsDest, { recursive: true });
  }

  try {
    const dossierBytes = buildDossier(OUTPUT_DIR, GATE_CAPS);
    writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossierBytes);
  } catch (err) {
    if (err instanceof DossierError) {
      const limitLabel = err.limit ? ` [limit: ${err.limit}]` : '';
      console.error(`Emberkeep dossier error${limitLabel}: ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

packageEntry();
