# Emberkeep

[![make.fun competition](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/c/best-survival-game-20261130-2200?ref=19r9v80b)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Wlaeg/emberkeep-survival/rank.svg)](https://make.fun/c/best-survival-game-20261130-2200?ref=19r9v80b)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Wlaeg/emberkeep-survival/reward.svg)](https://make.fun/c/best-survival-game-20261130-2200?ref=19r9v80b)

**Emberkeep** is an original 2D top-down pixel-art survival game built with HTML5 Canvas 2D and WebAudio synthesis—zero external libraries, zero network requests, and playable offline in any modern desktop browser.

You are the keeper of the last campfire. Gather timber, wild berries, and granite across the Forest Glade—then brave the **Ash Wastes** north of camp to mine **Iron Ore** and **Ember Shards**. Manage **HP, Hunger, Thirst, and Campfire Fuel** across changing weather (`Clear`, `Rain`, `Fog`), craft **13 survival & gear recipes** (including **Iron Axe**, **Lantern**, **Bandage**, **Canteen**, and the **Pelt Armor vs Bear Trap** trade-off), and fend off **6 distinct threats** (**Shadow Wolves**, **Ash Alphas**, **Ember Bats**, **Fog Stalkers**, ranged **Ash Spitters**, and the Night 5 **Ash Chieftain** mini-boss). Endure **7 nights** or build and ignite the **Beacon** to save Emberkeep!

Enter or explore the competition on make.fun (referral code `19r9v80b`): [make.fun/c/best-survival-game-20261130-2200](https://make.fun/c/best-survival-game-20261130-2200?ref=19r9v80b)

## Controls

- **Move**: `W A S D` or Arrow keys
- **Aim & Gather / Attack / Place / Light Beacon**: Mouse cursor + Left Click
- **Drink / Refill Canteen / Eat Berry / Light Beacon**: `E` (lights nearby Beacon, drinks & refills near pond, sips Canteen, or eats berries) or Right Click
- **Use Bandage (+40 HP)**: `Z` (or click the Bandage badge above the hotbar)
- **Stoke Campfire**: `F` (or `[Q]` near the fire)
- **Torch Sweep (Repel Wolves / Burn Fog Stalkers)**: `Space` (or Left Click with Torch selected)
- **Plant Standing Torch**: `V` (or Right Click with Torch selected)
- **Hotbar Slots**: `1`–`8` (Stone/Iron Axe, Torch, Wood, Berries, Stone, Wolf Pelt, Wooden Spikes, Bear Trap)
- **Tier 1 Craft**: `Q` Stoke · `T` Torch · `B` Spikes · `U` Upgrade Fire · `G` Roast Berry · `C` Bench · `K` Bandage
- **Tier 2 Craft (near Workbench)**: `J` Canteen · `H` Pelt Armor (-40% DMG) · `X` Bear Trap · `I` Iron Axe · `L` Lantern · `N` Craft/Light Beacon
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
