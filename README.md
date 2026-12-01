# Emberkeep

[![make.fun competition](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/c/best-survival-game-20261130-2200?ref=19r9v80b)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Wlaeg/emberkeep-survival/rank.svg)](https://make.fun/c/best-survival-game-20261130-2200?ref=19r9v80b)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Wlaeg/emberkeep-survival/reward.svg)](https://make.fun/c/best-survival-game-20261130-2200?ref=19r9v80b)

**Emberkeep** is an original 2D top-down pixel-art survival game built with HTML5 Canvas 2D and WebAudio synthesis—zero external libraries, zero network requests, and playable offline in any modern desktop browser.

You are the keeper of the last campfire. Gather timber, wild berries, and granite across the Forest Glade—then brave the **Ash Wastes** north of camp to harvest **Iron Ore**, **Ember Shards**, **Cinder Mushrooms**, and rare deep **Obsidian**. Manage **HP, Hunger, Thirst, and Campfire Fuel** across changing weather (`Clear`, `Rain`, `Fog`), trade pelts and shards with the daytime **Wandering Merchant**, craft **20 recipes** (including **Torch Bundle**, **Snare**, **Healing Salve**, **Spike Trap Mk II**, **Obsidian Blade**, **Rain Cloak**, **Beacon Fuel**, **Iron Axe**, **Lantern**, **Canteen**, and **Pelt Armor vs Bear Trap**), erect **4 camp buildings** (**Watchtower**, **Fence**, **Storage Chest**, **Rain Collector**), and fend off **9 distinct threats** (**Shadow Wolves**, **Ash Alphas**, **Ember Bats**, **Fog Stalkers**, **Ash Spitters**, daytime **Cinder Crows**, pack-hunting **Bramble Hounds**, lantern-weak **Ash Wisps**, and the Night 5 **Ash Chieftain** boss). Endure **7 nights** or build, fuel, and ignite the **Beacon** to save Emberkeep!

Enter or explore the competition on make.fun (referral code `19r9v80b`): [make.fun/c/best-survival-game-20261130-2200](https://make.fun/c/best-survival-game-20261130-2200?ref=19r9v80b)

## Controls

- **Move**: `W A S D` or Arrow keys
- **Aim & Gather / Attack / Place / Light Beacon**: Mouse cursor + Left Click
- **Interact (Merchant Trade / Beacon / Rain Collector / Storage Chest / Pond / Food)**: `E` or Right Click
- **Switch Craft / Gear / Build Panel Tab**: `Tab` (or click `CAMP(10)` / `GEAR(10)` / `BUILD(4)`) · **Collapse / Expand Panel**: `` ` `` (or click `[-]` / `[+]`)
- **Camera Zoom**: `-` / `=` or Mouse Wheel (`1.6x`–`2.8x`)
- **Open / Close Wandering Merchant Trade Panel (Day 2+)**: `O` (`1`–`3` or Click to trade, `Esc` close)
- **Heal**: `Z` Bandage (`+40 HP`) · `Y` Healing Salve (`+70 HP, +15 Hunger`)
- **Stoke Campfire**: `F` (or `[Q]` near the fire; uses Wood or Beacon Fuel)
- **Torch Sweep / Plant Torch**: `Space` Sweep · `V` Plant Standing Torch
- **Hotbar Slots**: `1`–`8` (expanded to `1`–`0` with Storage Chest for Spikes Mk II & Snare)
- **Tier 1 Craft (`CAMP`)**: `Q` Stoke · `T` Torch · `B` Spikes · `U` Upgrade Fire · `G` Roast Berry · `K` Bandage · `C` Bench · Click `3x Torch`, `Snare`, `Salve`
- **Tier 2 Craft (`GEAR`, near Workbench)**: `J` Canteen · `H` Pelt Armor · `X` Bear Trap · `I` Iron Axe · `L` Lantern · `N` Craft/Light Beacon · Click `Rain Cloak`, `Spikes Mk2`, `Obs. Blade`, `Beac. Fuel`
- **Camp Buildings (`BUILD`)**: Click `Fence Wall`, `Watchtower`, `Storage Chest`, or `Rain Collector`, then Left Click ground to place
- **Utility**: `M` Mute Audio · `P` Pause · `R` Restart

## Run Locally

Play offline in Chrome via the local static server (Node.js 22.18+):

```bash
node serve.ts
```

Then open `http://localhost:8080`.

## Package Dossier

Verify deterministic dossier generation locally:

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
