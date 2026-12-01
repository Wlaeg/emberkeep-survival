// Crafting recipes, camp structure placement validation, and campfire upgrades.

import { addPopup, isTileBlocked, spawnParticles } from './world.js';
import { playSound } from './audio.js';

export const CRAFT_RECIPES = [
  {
    id: 'stoke',
    key: 'Q',
    label: 'Stoke Fire',
    shortCost: '1 Wood',
    cost: { wood: 1 },
    resultLabel: '+28 Fuel',
    nearFire: true,
  },
  {
    id: 'torch',
    key: 'T',
    label: 'Craft Torch',
    shortCost: '2 Wood 1 Stone',
    cost: { wood: 2, stone: 1 },
    resultLabel: '+1 Torch',
    nearFire: false,
  },
  {
    id: 'spikes',
    key: 'B',
    label: 'Wood Spikes',
    shortCost: '3 Wood',
    cost: { wood: 3 },
    resultLabel: '+1 Spikes',
    nearFire: false,
  },
  {
    id: 'upgrade_fire',
    key: 'U',
    label: 'Upgrade Fire',
    shortCost: '5 Wood 4 Stone',
    resultLabel: 'Tier Up',
    cost: { wood: 5, stone: 4 },
    nearFire: true,
  },
  {
    id: 'roast',
    key: 'G',
    label: 'Roast Berry',
    shortCost: '2 Berry',
    cost: { berries: 2 },
    resultLabel: '+45 Food +25 HP',
    nearFire: true,
  },
  {
    id: 'workbench',
    key: 'C',
    label: 'Workbench',
    shortCost: '5 Wood 3 Stone',
    cost: { wood: 5, stone: 3 },
    resultLabel: 'Unlock T2',
    nearFire: false,
  },
  {
    id: 'canteen',
    key: 'J',
    label: 'Canteen',
    shortCost: '2 Wood 1 Stone',
    cost: { wood: 2, stone: 1 },
    resultLabel: '3 Water Sips',
    nearFire: false,
    requiresWorkbench: true,
  },
  {
    id: 'pelt_armor',
    key: 'H',
    label: 'Pelt Armor',
    shortCost: '2 Pelt 2 Wood',
    cost: { pelt: 2, wood: 2 },
    resultLabel: '-40% DMG',
    nearFire: false,
    requiresWorkbench: true,
  },
  {
    id: 'bear_trap',
    key: 'X',
    label: 'Bear Trap',
    shortCost: '1 Pelt 2 Stone',
    cost: { pelt: 1, stone: 2 },
    resultLabel: 'Root +34 DMG',
    nearFire: false,
    requiresWorkbench: true,
  },
];

export function hasNearbyWorkbench(world, player, range = 118) {
  for (const s of world.structures) {
    if (s.kind === 'workbench' && s.hp > 0) {
      if (Math.hypot(s.x - player.x, s.y - player.y) <= range) return true;
    }
  }
  return false;
}

export function getCampfireUpgradeCost(tier) {
  if (tier === 1) return { wood: 5, stone: 4, label: '5W 4S' };
  if (tier === 2) return { wood: 8, stone: 6, label: '8W 6S' };
  return null;
}

export function canCraftRecipe(world, player, recipeId) {
  const recipe = CRAFT_RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return { ok: false, reason: 'Unknown recipe' };

  if (recipe.nearFire) {
    const dist = Math.hypot(player.x - world.campfire.x, player.y - world.campfire.y);
    if (dist > 96) return { ok: false, reason: 'Stand near campfire' };
  }

  if (recipe.requiresWorkbench && !hasNearbyWorkbench(world, player)) {
    return { ok: false, reason: 'Need Workbench nearby' };
  }

  if (recipeId === 'pelt_armor' && player.armor >= 0.4) {
    return { ok: false, reason: 'Armor equipped' };
  }

  if (recipeId === 'canteen' && player.hasCanteen && player.canteenCharges >= player.canteenMax) {
    return { ok: false, reason: 'Canteen already full' };
  }

  if (recipeId === 'workbench' && player.pendingBuild === 'workbench') {
    return { ok: false, reason: 'Click ground to place' };
  }

  let cost = recipe.cost;
  if (recipeId === 'upgrade_fire') {
    const up = getCampfireUpgradeCost(world.campfire.tier);
    if (!up) return { ok: false, reason: 'Max campfire tier' };
    cost = { wood: up.wood, stone: up.stone };
  }

  for (const [item, req] of Object.entries(cost)) {
    if ((player.inventory[item] ?? 0) < req) {
      return { ok: false, reason: `Need ${req} ${item}` };
    }
  }
  return { ok: true, cost };
}

export function executeCraftRecipe(world, player, recipeId, audio) {
  const check = canCraftRecipe(world, player, recipeId);
  if (!check.ok) {
    addPopup(world, check.reason, player.x, player.y - 16, '#ff9f87');
    return false;
  }

  for (const [item, req] of Object.entries(check.cost)) {
    player.inventory[item] -= req;
  }

  if (recipeId === 'stoke') {
    world.campfire.fuel = Math.min(world.campfire.maxFuel, world.campfire.fuel + 28);
    spawnParticles(world, world.campfire.x, world.campfire.y - 4, '#ffb703', 14, 64, true);
    addPopup(world, '+28 Fire Fuel', world.campfire.x, world.campfire.y - 20, '#ffd166');
    playSound(audio, 'stoke');
    return true;
  }

  if (recipeId === 'torch') {
    player.inventory.torch += 1;
    player.activeSlot = 1;
    spawnParticles(world, player.x, player.y - 6, '#ffd166', 8, 42, true);
    addPopup(world, '+1 Torch crafted', player.x, player.y - 16, '#ffe066');
    playSound(audio, 'craft');
    return true;
  }

  if (recipeId === 'spikes') {
    player.inventory.spikes += 1;
    player.activeSlot = 6;
    spawnParticles(world, player.x, player.y - 6, '#d4a373', 8, 42, false);
    addPopup(world, '+1 Spikes ready (Click to place)', player.x, player.y - 16, '#f4d58d');
    playSound(audio, 'craft');
    return true;
  }

  if (recipeId === 'workbench') {
    player.pendingBuild = 'workbench';
    spawnParticles(world, player.x, player.y - 6, '#e6be8a', 10, 48, false);
    addPopup(world, 'Workbench ready (Click to place)', player.x, player.y - 16, '#ffe8a3');
    playSound(audio, 'craft');
    return true;
  }

  if (recipeId === 'canteen') {
    player.hasCanteen = true;
    player.canteenMax = 3;
    player.canteenCharges = 3;
    spawnParticles(world, player.x, player.y - 6, '#74c0fc', 10, 46, false);
    addPopup(world, 'Canteen Crafted (3/3)', player.x, player.y - 16, '#a5d8ff');
    playSound(audio, 'craft');
    return true;
  }

  if (recipeId === 'pelt_armor') {
    player.armor = 0.40;
    spawnParticles(world, player.x, player.y - 6, '#d8b4e2', 14, 54, false);
    addPopup(world, 'Pelt Armor (-40% DMG)', player.x, player.y - 18, '#e5dbff');
    playSound(audio, 'armorEquip');
    return true;
  }

  if (recipeId === 'bear_trap') {
    player.inventory.trap = (player.inventory.trap ?? 0) + 1;
    player.activeSlot = 7;
    spawnParticles(world, player.x, player.y - 6, '#adb5bd', 10, 46, false);
    addPopup(world, '+1 Bear Trap (Click to place)', player.x, player.y - 16, '#dee2e6');
    playSound(audio, 'craft');
    return true;
  }

  if (recipeId === 'upgrade_fire') {
    world.campfire.tier += 1;
    world.campfire.fuel = Math.min(world.campfire.maxFuel, world.campfire.fuel + 42);
    world.stats.structuresBuilt += 1;
    spawnParticles(world, world.campfire.x, world.campfire.y, '#ff922b', 22, 85, true);
    addPopup(world, `Campfire Tier ${world.campfire.tier}!`, world.campfire.x, world.campfire.y - 24, '#ffe066');
    playSound(audio, 'upgrade');
    return true;
  }

  if (recipeId === 'roast') {
    player.hunger = Math.min(player.maxHunger, player.hunger + 45);
    player.hp = Math.min(player.maxHp, player.hp + 25);
    spawnParticles(world, player.x, player.y - 4, '#ff758f', 10, 44, true);
    addPopup(world, 'Roasted! +45 Food +25 HP', player.x, player.y - 18, '#8ce99a');
    playSound(audio, 'eat');
    return true;
  }

  return false;
}

export function validatePlacement(world, player, kind, tx, ty) {
  const cx = (tx + 0.5) * world.tileSize;
  const cy = (ty + 0.5) * world.tileSize;
  if (Math.hypot(cx - player.x, cy - player.y) > 98) {
    return { ok: false, reason: 'Too far away' };
  }
  if (isTileBlocked(world, tx, ty)) {
    return { ok: false, reason: 'Blocked terrain' };
  }
  for (const s of world.structures) {
    if (s.tx === tx && s.ty === ty) {
      return { ok: false, reason: 'Already built there' };
    }
  }
  if (kind === 'wooden_spikes' && player.inventory.spikes <= 0) {
    return { ok: false, reason: 'No spikes in bag' };
  }
  if (kind === 'standing_torch' && player.inventory.torch <= 0) {
    return { ok: false, reason: 'No torch in bag' };
  }
  if (kind === 'bear_trap' && (player.inventory.trap ?? 0) <= 0) {
    return { ok: false, reason: 'No bear traps in bag' };
  }
  if (kind === 'workbench' && player.pendingBuild !== 'workbench') {
    return { ok: false, reason: 'Craft Workbench first' };
  }
  return { ok: true };
}

export function placeStructure(world, player, kind, tx, ty, audio) {
  const check = validatePlacement(world, player, kind, tx, ty);
  if (!check.ok) {
    addPopup(world, check.reason, (tx + 0.5) * world.tileSize, (ty + 0.5) * world.tileSize - 10, '#ff9f87');
    return false;
  }

  if (kind === 'wooden_spikes') player.inventory.spikes -= 1;
  if (kind === 'standing_torch') player.inventory.torch -= 1;
  if (kind === 'bear_trap') player.inventory.trap -= 1;
  if (kind === 'workbench') player.pendingBuild = null;

  const x = (tx + 0.5) * world.tileSize;
  const y = (ty + 0.5) * world.tileSize;
  const hp = kind === 'workbench' ? 160 : kind === 'wooden_spikes' ? 72 : kind === 'bear_trap' ? 2 : 90;
  const structure = {
    id: world.nextEntityId++,
    kind,
    tx,
    ty,
    x,
    y,
    hp,
    maxHp: hp,
    flash: 0,
    burnTimer: 0,
  };
  if (kind === 'bear_trap') {
    structure.armed = true;
    structure.usesLeft = 2;
    structure.rearmTimer = 0;
    structure.decayTimer = 0;
  }
  world.structures.push(structure);
  world.stats.structuresBuilt += 1;

  const pColor = kind === 'standing_torch' ? '#ffd166' : kind === 'bear_trap' ? '#adb5bd' : '#c99b63';
  spawnParticles(world, x, y, pColor, 10, 48, kind === 'standing_torch');
  const label = kind === 'standing_torch'
    ? 'Torch Planted'
    : kind === 'workbench'
      ? 'Workbench Built!'
      : kind === 'bear_trap'
        ? 'Bear Trap Armed'
        : 'Spikes Built';
  addPopup(world, label, x, y - 14, '#ffe8a3');
  playSound(audio, 'build');
  return true;
}
