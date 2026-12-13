// When the Mountain Calls — hand-in program (Node 22, standard library only).
// The roguelike itself is the static site under game/ (plain HTML + ES
// modules, offline, no network). This program copies game/ and screenshots/
// next to it into the output folder and writes dossier.json there with the
// vendored make.fun library, which is what the judge reads.
// Local run: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, type DossierCaps } from "./vendor/makefun-game.ts";

const root = fileURLToPath(new URL(".", import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// Caps from the bounty gate: dossier text budget, at most four screenshots
// of 256 KiB each, and the game tree size limits.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outDir, { recursive: true });
cpSync(join(root, "game"), join(outDir, "game"), { recursive: true });
mkdirSync(join(outDir, "screenshots"), { recursive: true });
if (existsSync(join(root, "screenshots"))) {
  cpSync(join(root, "screenshots"), join(outDir, "screenshots"), { recursive: true });
}

const dossier = buildDossier(root, caps);
writeFileSync(join(outDir, "dossier.json"), dossier);
console.log(`dossier written: ${dossier.byteLength} bytes`);
