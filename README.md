# Emberkeep

[![make.fun competition](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/c/best-survival-game-20261130-2200?ref=19r9v80b)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Wlaeg/emberkeep-survival/rank.svg)](https://make.fun/c/best-survival-game-20261130-2200?ref=19r9v80b)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Wlaeg/emberkeep-survival/reward.svg)](https://make.fun/c/best-survival-game-20261130-2200?ref=19r9v80b)

**Emberkeep** is an original 2D top-down pixel-art survival game built with HTML5 Canvas 2D and WebAudio synthesis—zero external libraries, zero network requests, and playable offline in any modern desktop browser.

You are the keeper of the last campfire. Gather timber, wild berries, and granite stone under the warm daylight sky, then choose how to spend your scarce supplies: feed the fire to keep the sanctuary light wide, roast berries to stave off hunger, craft torches to drive back prowling Shadow Wolves, plant wooden spike barricades along your perimeter, or reinforce the stone hearth before cold darkness falls. If the campfire dies or your health hits zero, the night claims the glade.

Enter or explore the competition on make.fun (referral code `19r9v80b`): [make.fun/c/best-survival-game-20261130-2200](https://make.fun/c/best-survival-game-20261130-2200?ref=19r9v80b)

## Controls

- **Move**: `W A S D` or Arrow keys
- **Aim & Gather / Attack / Place**: Mouse cursor + Left Click
- **Eat Berries**: `E` or Right Click
- **Stoke Campfire**: `F` (or `[Q]` near the fire)
- **Torch Sweep (Repel Wolves)**: `Space` (or Left Click with Torch selected)
- **Plant Standing Torch**: `V` (or Right Click with Torch selected)
- **Hotbar Slots**: `1`–`6` (Stone Axe, Torch, Wood, Berries, Stone, Wooden Spikes)
- **Craft / Upgrade**: `Q` Stoke · `T` Craft Torch · `B` Craft Spikes · `U` Upgrade Campfire · `G` Roast Berries (or click the Craft panel)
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
