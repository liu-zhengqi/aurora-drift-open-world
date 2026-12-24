/**
 * AURORA DRIFT Entry Hand-in Script
 * Usage: MAKEFUN_OUTPUT_DIR=<dir> node main.ts
 * Builds the dossier package for submission.
 */

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError } from "./vendor/makefun-game.ts";

const here = join(fileURLToPath(import.meta.url), "..");
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

mkdirSync(out, { recursive: true });

const gameSrc = join(here, "game");
const gameDest = join(out, "game");
if (existsSync(gameSrc)) {
  cpSync(gameSrc, gameDest, { recursive: true });
}

const screenshotsDest = join(out, "screenshots");
mkdirSync(screenshotsDest, { recursive: true });
const screenshotsSrc = join(here, "screenshots");
if (existsSync(screenshotsSrc)) {
  cpSync(screenshotsSrc, screenshotsDest, { recursive: true });
}

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000
};

try {
  writeFileSync(join(out, "dossier.json"), buildDossier(out, caps));
  console.log("Successfully built dossier at", out);
} catch (err) {
  if (err instanceof DossierError) {
    console.error("DossierError:", err.message);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
