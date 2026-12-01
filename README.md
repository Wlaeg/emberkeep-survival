# Emberkeep

[![make.fun competition](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/c/best-survival-game-20261130-2200?ref=19r9v80b)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Wlaeg/emberkeep-survival/rank.svg)](https://make.fun/c/best-survival-game-20261130-2200?ref=19r9v80b)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Wlaeg/emberkeep-survival/reward.svg)](https://make.fun/c/best-survival-game-20261130-2200?ref=19r9v80b)

**Emberkeep** is an original 2D top-down pixel-art survival game built with HTML5 Canvas 2D and WebAudio synthesis—zero external libraries, zero network requests, and playable offline in any modern desktop browser.

You are the keeper of the last campfire. Gather timber, wild berries, granite stone, and wolf pelts across changing weather (`Clear`, `Rain`, `Fog`), manage **HP, Hunger, Thirst, and Campfire Fuel**, and make tough resource trade-offs: keep the fire alive through rainstorms that shrink firelight, build a **Workbench** to unlock tier-2 survival gear (**Canteen**, **Pelt Armor**, **Bear Traps**), and fend off **Shadow Wolves**, **Ash Alphas**, sine-diving **Ember Bats**, and axe-resistant **Fog Stalkers** before darkness claims the glade.

Enter or explore the competition on make.fun (referral code `19r9v80b`): [make.fun/c/best-survival-game-20261130-2200](https://make.fun/c/best-survival-game-20261130-2200?ref=19r9v80b)

## Controls

- **Move**: `W A S D` or Arrow keys
- **Aim & Gather / Attack / Place**: Mouse cursor + Left Click
- **Drink / Refill Canteen / Eat Berry**: `E` (drinks & refills near pond, sips Canteen away from water, or eats berries) or Right Click
- **Stoke Campfire**: `F` (or `[Q]` near the fire)
- **Torch Sweep (Repel Wolves / Burn Fog Stalkers)**: `Space` (or Left Click with Torch selected)
- **Plant Standing Torch**: `V` (or Right Click with Torch selected)
- **Hotbar Slots**: `1`–`8` (Stone Axe, Torch, Wood, Berries, Stone, Wolf Pelt, Wooden Spikes, Bear Trap)
- **Tier 1 Craft**: `Q` Stoke · `T` Craft Torch · `B` Craft Spikes · `U` Upgrade Campfire · `G` Roast Berries · `C` Build Workbench
- **Tier 2 Craft (near Workbench)**: `J` Craft Canteen · `H` Craft Pelt Armor (-40% DMG) · `X` Craft Bear Trap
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
