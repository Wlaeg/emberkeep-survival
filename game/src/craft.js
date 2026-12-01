// Crafting recipes (20 total), 4 camp buildings, placement validation, and campfire upgrades.

import { addPopup, isTileBlocked, spawnParticles } from './world.js';
import { playSound } from './audio.js';
import { BEACON_COST, getBeaconStructure } from './quest.js';

export const CRAFT_RECIPES = [
  // T1 CAMP (10 recipes)
  { id: 'stoke', key: 'Q', tier: 1, label: 'Stoke Fire', shortCost: '1W', cost: { wood: 1 }, resultLabel: '+28 Fuel', nearFire: true },
  { id: 'torch', key: 'T', tier: 1, label: 'Torch', shortCost: '2W 1S', cost: { wood: 2, stone: 1 }, resultLabel: '+1 Torch' },
  { id: 'torch_bundle', key: '', tier: 1, label: '3x Torch', shortCost: '4W 2S', cost: { wood: 4, stone: 2 }, resultLabel: '+3 Torch' },
  { id: 'spikes', key: 'B', tier: 1, label: 'Spikes', shortCost: '3W', cost: { wood: 3 }, resultLabel: '+1 Spike' },
  { id: 'snare', key: '', tier: 1, label: 'Snare', shortCost: '3W 1S', cost: { wood: 3, stone: 1 }, resultLabel: 'Catch Food' },
  { id: 'upgrade_fire', key: 'U', tier: 1, label: 'Up Fire', shortCost: '5W 4S', cost: { wood: 5, stone: 4 }, resultLabel: 'Tier Up', nearFire: true },
  { id: 'roast', key: 'G', tier: 1, label: 'Roast', shortCost: '2B', cost: { berries: 2 }, resultLabel: '+45F +25HP', nearFire: true },
  { id: 'bandage', key: 'K', tier: 1, label: 'Bandage', shortCost: '2B 2W', cost: { berries: 2, wood: 2 }, resultLabel: '+40HP [Z]' },
  { id: 'healing_salve', key: '', tier: 1, label: 'Salve', shortCost: '2M 1B', cost: { cinder_mushroom: 2, berries: 1 }, resultLabel: '+70HP [Y]' },
  { id: 'workbench', key: 'C', tier: 1, label: 'Bench', shortCost: '5W 3S', cost: { wood: 5, stone: 3 }, resultLabel: 'Unlock T2' },
  // T2 GEAR (10 recipes, requires Workbench nearby)
  { id: 'canteen', key: 'J', tier: 2, label: 'Canteen', shortCost: '2W 1S', cost: { wood: 2, stone: 1 }, resultLabel: 'Water Flask', requiresWorkbench: true },
  { id: 'pelt_armor', key: 'H', tier: 2, label: 'Pelt Armor', shortCost: '2P 2W', cost: { pelt: 2, wood: 2 }, resultLabel: '-40% DMG', requiresWorkbench: true },
  { id: 'rain_cloak', key: '', tier: 2, label: 'Rain Cloak', shortCost: '2P 2M', cost: { pelt: 2, cinder_mushroom: 2 }, resultLabel: 'Rain Shield', requiresWorkbench: true },
  { id: 'bear_trap', key: 'X', tier: 2, label: 'Bear Trap', shortCost: '1P 2S', cost: { pelt: 1, stone: 2 }, resultLabel: 'Root +34', requiresWorkbench: true },
  { id: 'spikes_mk2', key: '', tier: 2, label: 'Spikes Mk2', shortCost: '3W 2Fe', cost: { wood: 3, iron: 2 }, resultLabel: '32DMG Slow', requiresWorkbench: true },
  { id: 'iron_axe', key: 'I', tier: 2, label: 'Iron Axe', shortCost: '3Fe 2W', cost: { iron: 3, wood: 2 }, resultLabel: '2x Chop', requiresWorkbench: true },
  { id: 'obsidian_blade', key: '', tier: 2, label: 'Obs. Blade', shortCost: '2Ob 2Fe 2W', cost: { obsidian: 2, iron: 2, wood: 2 }, resultLabel: '40 DMG', requiresWorkbench: true },
  { id: 'lantern', key: 'L', tier: 2, label: 'Lantern', shortCost: '2Fe 2Sh', cost: { iron: 2, ember_shard: 2 }, resultLabel: 'Burn Wisp', requiresWorkbench: true },
  { id: 'beacon_fuel', key: '', tier: 2, label: 'Beac. Fuel', shortCost: '2Sh 2W 1M', cost: { ember_shard: 2, wood: 2, cinder_mushroom: 1 }, resultLabel: 'Light Beac', requiresWorkbench: true },
  { id: 'beacon', key: 'N', tier: 2, label: 'Beacon', shortCost: '4Fe 6W 3Sh', cost: BEACON_COST, resultLabel: 'Win Tower', requiresWorkbench: true },
];

export const BUILD_RECIPES = [
  { id: 'fence', label: 'Fence Wall', shortCost: '2W 1S', cost: { wood: 2, stone: 1 }, resultLabel: 'Block Wolves (140HP)' },
  { id: 'watchtower', label: 'Watchtower', shortCost: '6W 4S 2Fe', cost: { wood: 6, stone: 4, iron: 2 }, resultLabel: '2x Radar + Sight' },
  { id: 'storage_chest', label: 'Storage Chest', shortCost: '5W 2Fe', cost: { wood: 5, iron: 2 }, resultLabel: '10 Slots + 5 Water' },
  { id: 'rain_collector', label: 'Rain Collector', shortCost: '4W 3S', cost: { wood: 4, stone: 3 }, resultLabel: 'Collect Rain [E]' },
];

const ALL_RECIPES = [...CRAFT_RECIPES, ...BUILD_RECIPES];
const PENDING_NAMES = {
  workbench: 'Workbench', beacon: 'Beacon', watchtower: 'Watchtower',
  fence: 'Fence', storage_chest: 'Storage Chest', rain_collector: 'Rain Collector',
};

export function hasNearbyWorkbench(world, player, range = 118) {
  return world.structures.some((s) => s.kind === 'workbench' && s.hp > 0 && Math.hypot(s.x - player.x, s.y - player.y) <= range);
}

export function getCampfireUpgradeCost(tier) {
  if (tier === 1) return { wood: 5, stone: 4, label: '5W 4S' };
  if (tier === 2) return { wood: 8, stone: 6, label: '8W 6S' };
  return null;
}

export function canCraftRecipe(world, player, recipeId) {
  const r = ALL_RECIPES.find((x) => x.id === recipeId);
  if (!r) return { ok: false, reason: 'Unknown recipe' };
  if (r.nearFire && Math.hypot(player.x - world.campfire.x, player.y - world.campfire.y) > 96) {
    return { ok: false, reason: 'Stand near campfire' };
  }
  if (r.requiresWorkbench && !hasNearbyWorkbench(world, player)) {
    return { ok: false, reason: 'Need Workbench nearby' };
  }
  if (recipeId === 'pelt_armor' && player.armor >= 0.4) return { ok: false, reason: 'Armor equipped' };
  if (recipeId === 'rain_cloak' && player.hasRainCloak) return { ok: false, reason: 'Cloak equipped' };
  if (recipeId === 'canteen' && player.hasCanteen && player.canteenCharges >= player.canteenMax) {
    return { ok: false, reason: 'Canteen already full' };
  }
  if (PENDING_NAMES[recipeId] && player.pendingBuild === recipeId) {
    return { ok: false, reason: 'Click ground to place' };
  }
  if (recipeId === 'iron_axe' && player.axeTier >= 2) return { ok: false, reason: 'Iron Axe equipped' };
  if (recipeId === 'obsidian_blade' && player.weaponTier >= 2) return { ok: false, reason: 'Blade equipped' };
  if (recipeId === 'lantern' && player.hasLantern) return { ok: false, reason: 'Lantern equipped' };
  if (recipeId === 'beacon' && getBeaconStructure(world)) return { ok: false, reason: 'Beacon already built' };

  let cost = r.cost;
  if (recipeId === 'upgrade_fire') {
    const up = getCampfireUpgradeCost(world.campfire.tier);
    if (!up) return { ok: false, reason: 'Max campfire tier' };
    cost = { wood: up.wood, stone: up.stone };
  }
  for (const [item, req] of Object.entries(cost)) {
    if ((player.inventory[item] ?? 0) < req) return { ok: false, reason: `Need ${req} ${item}` };
  }
  return { ok: true, cost };
}

function feedback(world, x, y, col, msg, audio, sfx, lit = false, n = 10) {
  spawnParticles(world, x, y, col, n, 48, lit);
  addPopup(world, msg, x, y - 12, col);
  playSound(audio, sfx);
}

export function executeCraftRecipe(world, player, recipeId, audio) {
  const check = canCraftRecipe(world, player, recipeId);
  if (!check.ok) { addPopup(world, check.reason, player.x, player.y - 16, '#ff9f87'); return false; }
  for (const [item, req] of Object.entries(check.cost)) player.inventory[item] -= req;

  if (recipeId === 'stoke') {
    world.campfire.fuel = Math.min(world.campfire.maxFuel, world.campfire.fuel + 28);
    feedback(world, world.campfire.x, world.campfire.y - 4, '#ffd166', '+28 Fire Fuel', audio, 'stoke', true, 14);
    return true;
  }
  if (recipeId === 'upgrade_fire') {
    world.campfire.tier += 1;
    world.campfire.fuel = Math.min(world.campfire.maxFuel, world.campfire.fuel + 42);
    world.stats.structuresBuilt += 1;
    feedback(world, world.campfire.x, world.campfire.y, '#ffe066', `Campfire Tier ${world.campfire.tier}!`, audio, 'upgrade', true, 20);
    return true;
  }
  if (recipeId === 'roast') {
    player.hunger = Math.min(player.maxHunger, player.hunger + 45);
    player.hp = Math.min(player.maxHp, player.hp + 25);
    feedback(world, player.x, player.y - 4, '#8ce99a', 'Roasted! +45F +25HP', audio, 'eat', true);
    return true;
  }
  if (PENDING_NAMES[recipeId]) {
    player.pendingBuild = recipeId;
    feedback(world, player.x, player.y - 6, '#ffe8a3', `${PENDING_NAMES[recipeId]} ready (Click)`, audio, 'craft', recipeId === 'beacon');
    return true;
  }

  const invGrants = {
    torch: ['torch', 1, 1, '#ffe066', '+1 Torch', true],
    torch_bundle: ['torch', 3, 1, '#ffe066', '+3 Torch', true],
    spikes: ['spikes', 1, 6, '#f4d58d', '+1 Spikes ready', false],
    bear_trap: ['trap', 1, 7, '#dee2e6', '+1 Bear Trap', false],
    bandage: ['bandage', 1, null, '#b2f2bb', '+1 Bandage [Z]', false],
    healing_salve: ['healing_salve', 1, null, '#8ce99a', '+1 Healing Salve [Y]', false],
    beacon_fuel: ['beacon_fuel', 1, null, '#ffd166', '+1 Beacon Fuel!', true],
  };
  if (invGrants[recipeId]) {
    const [invK, qty, slot, col, msg, lit] = invGrants[recipeId];
    player.inventory[invK] = (player.inventory[invK] ?? 0) + qty;
    if (slot !== null) player.activeSlot = slot;
    feedback(world, player.x, player.y - 6, col, msg, audio, 'craft', lit);
    return true;
  }
  if (recipeId === 'spikes_mk2' || recipeId === 'snare') {
    player.inventory[recipeId] = (player.inventory[recipeId] ?? 0) + 1;
    if (player.hasStorageChest) player.activeSlot = recipeId === 'spikes_mk2' ? 8 : 9;
    else player.pendingBuild = recipeId;
    feedback(world, player.x, player.y - 6, '#ffe8a3', `+1 ${recipeId === 'spikes_mk2' ? 'Spikes Mk II' : 'Snare'}`, audio, 'craft');
    return true;
  }
  if (recipeId === 'canteen') {
    player.hasCanteen = true; player.canteenMax = player.hasStorageChest ? 5 : 3; player.canteenCharges = player.canteenMax;
    feedback(world, player.x, player.y - 6, '#a5d8ff', `Canteen (${player.canteenCharges}/${player.canteenMax})`, audio, 'craft');
    return true;
  }
  const gearOps = {
    pelt_armor: [() => { player.armor = 0.40; }, '#e5dbff', 'Pelt Armor (-40% DMG)', 'armorEquip', false],
    rain_cloak: [() => { player.hasRainCloak = true; }, '#a5d8ff', 'Rain Cloak Equipped!', 'armorEquip', false],
    iron_axe: [() => { player.axeTier = 2; player.activeSlot = 0; }, '#a5d8ff', 'Iron Axe Crafted!', 'upgrade', false],
    obsidian_blade: [() => { player.weaponTier = 2; player.activeSlot = 0; }, '#d0bfff', 'Obsidian Blade (40 DMG)!', 'upgrade', true],
    lantern: [() => { player.hasLantern = true; }, '#ffe066', 'Lantern Equipped!', 'upgrade', true],
  };
  const g = gearOps[recipeId];
  if (g) { g[0](); feedback(world, player.x, player.y - 6, g[1], g[2], audio, g[3], g[4], 14); return true; }
  return false;
}

const INV_PLACE = {
  wooden_spikes: 'spikes', standing_torch: 'torch', bear_trap: 'trap', spikes_mk2: 'spikes_mk2', snare: 'snare',
};

export function validatePlacement(world, player, kind, tx, ty) {
  const cx = (tx + 0.5) * world.tileSize; const cy = (ty + 0.5) * world.tileSize;
  if (Math.hypot(cx - player.x, cy - player.y) > 98) return { ok: false, reason: 'Too far away' };
  if (isTileBlocked(world, tx, ty)) return { ok: false, reason: 'Blocked terrain' };
  if (world.structures.some((s) => s.hp > 0 && s.tx === tx && s.ty === ty)) return { ok: false, reason: 'Already built there' };
  if (INV_PLACE[kind] && (player.inventory[INV_PLACE[kind]] ?? 0) <= 0) return { ok: false, reason: `No ${kind} in bag` };
  if (PENDING_NAMES[kind] && player.pendingBuild !== kind) return { ok: false, reason: `Craft ${kind} first` };
  return { ok: true };
}

export function placeStructure(world, player, kind, tx, ty, audio) {
  const check = validatePlacement(world, player, kind, tx, ty);
  if (!check.ok) { addPopup(world, check.reason, (tx + 0.5) * world.tileSize, (ty + 0.5) * world.tileSize - 10, '#ff9f87'); return false; }

  if (INV_PLACE[kind]) player.inventory[INV_PLACE[kind]] -= 1;
  if (player.pendingBuild === kind) player.pendingBuild = null;

  const hpTable = { beacon: 260, watchtower: 220, storage_chest: 180, workbench: 160, fence: 140, rain_collector: 140, spikes_mk2: 140, wooden_spikes: 72, snare: 45, bear_trap: 2, standing_torch: 90 };
  const x = (tx + 0.5) * world.tileSize; const y = (ty + 0.5) * world.tileSize;
  const hp = hpTable[kind] ?? 90;
  const s = { id: world.nextEntityId++, kind, tx, ty, x, y, hp, maxHp: hp, flash: 0, burnTimer: 0 };
  if (kind === 'bear_trap') { s.armed = true; s.usesLeft = 2; s.rearmTimer = 0; s.decayTimer = 0; }
  else if (kind === 'snare') { s.usesLeft = 3; s.catchTimer = 25; }
  else if (kind === 'rain_collector') { s.waterCharges = world.weather.kind === 'rain' ? 2 : 1; s.maxCharges = 3; s.fillTimer = 10; }
  else if (kind === 'storage_chest') { player.hasStorageChest = true; player.canteenMax = 5; }
  else if (kind === 'beacon') { s.lit = false; world.quest.beaconBuilt = true; world.quest.beaconId = s.id; }

  world.structures.push(s);
  world.stats.structuresBuilt += 1;
  const labels = {
    standing_torch: 'Torch Planted', workbench: 'Workbench Built!', beacon: 'Beacon Built! [E]/[N] Light',
    bear_trap: 'Bear Trap Armed', spikes_mk2: 'Spikes Mk II Built!', snare: 'Snare Set!',
    watchtower: 'Watchtower Built!', fence: 'Fence Built!', storage_chest: 'Chest Built! (10 Slots)',
    rain_collector: 'Rain Collector Built!', wooden_spikes: 'Spikes Built',
  };
  feedback(world, x, y, '#ffe8a3', labels[kind] ?? 'Built!', audio, 'build', kind === 'standing_torch' || kind === 'beacon');
  return true;
}
