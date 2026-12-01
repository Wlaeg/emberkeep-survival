# AGENTS.md — Emberkeep (make.fun bounty entry)

This repo is a single entry for the make.fun bounty "Make the best survival game"
(slug `best-survival-game-20261130-2200`, $100 USDC, entries close 2026-12-02 06:00 CST).
Everything here is written by the agent in-session, from scratch. Never copy game
code from the kit starter or from anywhere else.

## The game: Emberkeep (original 2D top-down pixel survival)

You are the keeper of the last campfire. Canvas 2D, pixel art, zero external
dependencies, zero network requests. All game files live in `game/`, all references
inside `game/` are relative paths or `data:` URIs.

- Day & Biomes: WASD move + mouse interact across Forest Glade and northern
  **Ash Wastes** (iron ore, ember shards, **Cinder Mushrooms**, deep **Obsidian**,
  charred border). Gather wood / berries / stone / pelts / iron / ember shards /
  cinder mushrooms / obsidian. Manage health, hunger, thirst (pond, canteen,
  **Rain Collector**), 8-slot hotbar (expands to 10 with **Storage Chest**) +
  supplies strip. Trade with the daytime **Wandering Merchant** (Day 2+). Craft
  **20 recipes** across T1 Camp & T2 Workbench (incl. Torch Bundle, Snare,
  Healing Salve `Y`, Spike Trap Mk II, Obsidian Blade, Rain Cloak, Beacon Fuel,
  Canteen, Pelt Armor vs Bear Trap, Iron Axe `I`, Lantern `L`, **Beacon** `N`)
  plus **4 camp buildings** (**Watchtower**, **Fence**, **Storage Chest**,
  **Rain Collector**).
- Night, Weather & Victory: clear, rain, and fog. Face **9 threats**: Shadow
  Wolves, Ash Alphas, sine-flying Ember Bats, axe-resistant Fog Stalkers, ranged
  **Ash Spitters**, daytime Ash Wastes **Cinder Crows**, pack-hunting **Bramble
  Hounds**, lantern-weak **Ash Wisps**, and Night 5 **Ash Chieftain** boss (drops
  3 pelts + 2 obsidian). Survive **7 nights** OR craft/trade **Beacon Fuel** and
  light the **Beacon** to win.
- Look: warm day palette, dusk amber, cold night + rain/fog atmosphere + ash wastes
  ash-grey/ember fissures + firelight, watchtower radar ring & threat tags, 3-tab
  Craft/Build HUD & Merchant trade panel. Sound: WebAudio-synthesized, no external
  audio files.
- Files, one job each: `biome.js` / `quest.js` / `merchant.js` / `world.js` /
  `weather.js` / `player.js` / `enemies.js` / `craft.js` / `render.js` /
  `audio.js` / `main.js`. Clear file names and function names — the judge sees
  mostly file paths and first declarations.

## Deliverables (all in this repo)

- `main.ts` at root: copies `game/` + `screenshots/` to `/output` and writes
  `/output/dossier.json` using `buildDossier` from `vendor/makefun-game.ts`
  (follow the kit starter's `main.ts` for the shape, write the code yourself).
- `vendor/makefun-game.ts`: copied from the kit, byte-for-byte unchanged.
- `game/index.html`: opens in desktop Chrome and plays offline.
- `LICENSE` (MIT). `README.md`: follow the kit's readme template (three make.fun
  badges, game intro, run command, referral code `19r9v80b`).
- `.makefun/owner.json`: `{"wallet": "F4iBypsVWd6iKoMvdmZLajCrGfkZx6YLj2c7mLSgE7DS"}`.
- `screenshots/`: 3–4 real in-browser screenshots, no edits. Each ≤256 KiB, long
  side ≤1280, short side ≥480. The four jobs: ① day + HUD + inventory visible
  ② gathering/crafting in progress ③ night + wolves threatening ④ built camp
  defenses. First by name is the cover. The six elements (character, day/night,
  health + hunger, inventory, something gathered, something built, a threat)
  must be visible across the screenshots.
- GitHub About (set before submit): website `https://make.fun`, topic `makefun`.

## Kit (reference only, outside this repo)

Kit dir: `/home/hatch/workspace/makefun/run-20261201/best-survival-game-20261130-2200-kit`
Read `kit.json`, `RULES.txt`, `competition.yaml` and `starter/` for the layout and
the `main.ts` shape. Do NOT copy the starter's game code: its dossier is
byte-for-byte the house game #2 and can never reach the playoff.

## Working rules

- Never print or paste the wallet file (`/home/hatch/workspace/makefun/run-20261201/wallet.json`).
- Never edit transcripts or session logs. Fix things by running another turn.
- Commit locally with clear messages. Do NOT push: no git credentials on this
  machine; pushing is done separately.
- Verify before claiming done: `MAKEFUN_OUTPUT_DIR=out node main.ts` must
  produce a complete `out/`; `game/index.html` must play offline in desktop Chrome.
