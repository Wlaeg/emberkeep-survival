// Keeper state, movement & obstacle collision, hunger/thirst/health survival loop, armor, and primary actions.

import { addPopup, damageResourceNode, isNearWater, spawnParticles } from './world.js';
import { getPlayerWeatherMods } from './weather.js';
import { placeStructure, validatePlacement } from './craft.js';
import { hitEnemy, repelWolvesWithTorch } from './enemies.js';
import { getBeaconStructure, tryLightBeacon } from './quest.js';
import { playSound } from './audio.js';

export const HOTBAR_SLOTS = [
  { id: 'axe', label: 'Weapon', key: '1', infinite: true },
  { id: 'torch', label: 'Torch', key: '2' },
  { id: 'wood', label: 'Wood', key: '3' },
  { id: 'berries', label: 'Berry', key: '4' },
  { id: 'stone', label: 'Stone', key: '5' },
  { id: 'pelt', label: 'Pelt', key: '6' },
  { id: 'spikes', label: 'Spikes', key: '7' },
  { id: 'trap', label: 'Trap', key: '8' },
  { id: 'spikes_mk2', label: 'MkII', key: '9' },
  { id: 'snare', label: 'Snare', key: '0' },
];

export const getActiveHotbarCount = (player) => (player.hasStorageChest ? 10 : 8);

export function createPlayer(world) {
  return {
    x: world.campfire.x - 36, y: world.campfire.y + 22, radius: 8, speed: 112,
    facingX: 1, facingY: 0, aimAngle: 0, walkPhase: 0,
    hp: 100, maxHp: 100, hunger: 90, maxHunger: 100, thirst: 92, maxThirst: 100,
    hasCanteen: false, canteenCharges: 0, canteenMax: 3, armor: 0, axeTier: 1, weaponTier: 1,
    hasLantern: false, hasRainCloak: false, hasStorageChest: false,
    chestStash: { wood: 0, berries: 0, stone: 0 }, pendingBuild: null, activeSlot: 0,
    inventory: {
      wood: 4, berries: 3, stone: 2, torch: 1, pelt: 0, spikes: 0, trap: 0,
      spikes_mk2: 0, snare: 0, iron: 0, ember_shard: 0, cinder_mushroom: 0,
      obsidian: 0, bandage: 0, healing_salve: 0, beacon_fuel: 0,
    },
    swingTimer: 0, swingAngle: 0, torchSwingTimer: 0, torchSwingAngle: 0,
    actionCooldown: 0, invulnTimer: 0, hitFlash: 0, shakePower: 0,
  };
}

export function selectSlot(player, index) {
  if (index >= 0 && index < getActiveHotbarCount(player)) player.activeSlot = index;
}

export function triggerKillShake(player) { player.shakePower = Math.max(player.shakePower, 9.0); }

const STAT_KEYS = {
  wood: 'gatheredWood', berries: 'gatheredBerries', stone: 'gatheredStone', pelt: 'gatheredPelts',
  iron: 'gatheredIron', ember_shard: 'gatheredShards', cinder_mushroom: 'gatheredMushrooms', obsidian: 'gatheredObsidian',
};

export function addInventoryItem(world, player, kind, amount) {
  if (amount <= 0) return;
  player.inventory[kind] = (player.inventory[kind] ?? 0) + amount;
  if (STAT_KEYS[kind]) world.stats[STAT_KEYS[kind]] += amount;
}

const SOLID_BUILDINGS = new Set(['workbench', 'beacon', 'watchtower', 'fence', 'storage_chest', 'rain_collector']);

function resolveMovementCollision(world, player, nextX, nextY) {
  const { tileSize, cols, rows, tiles, campfire, resources } = world;
  const r = player.radius;
  const isSolidAt = (px, py) => {
    if (px < r + 8 || py < r + 8 || px > world.width - r - 8 || py > world.height - r - 8) return true;
    const x0 = Math.max(0, Math.floor((px - r) / tileSize)); const x1 = Math.min(cols - 1, Math.floor((px + r) / tileSize));
    const y0 = Math.max(0, Math.floor((py - r) / tileSize)); const y1 = Math.min(rows - 1, Math.floor((py + r) / tileSize));
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (tiles[ty * cols + tx] === 4) return true;
    if (Math.hypot(px - campfire.x, py - campfire.y) < r + 11) return true;
    for (const node of resources) if (!node.depleted && Math.hypot(px - node.x, py - node.y) < r + node.radius * 0.72) return true;
    return world.structures.some((s) => s.hp > 0 && SOLID_BUILDINGS.has(s.kind) && Math.hypot(px - s.x, py - s.y) < r + 10);
  };
  if (!isSolidAt(nextX, player.y)) player.x = nextX;
  if (!isSolidAt(player.x, nextY)) player.y = nextY;
}

const PICKUP_META = {
  wood: ['Wood', '#f4c078'], berries: ['Berry', '#ff7a8a'], pelt: ['Pelt', '#d8b4e2'],
  stone: ['Stone', '#cfd9e8'], iron: ['Iron', '#a5d8ff'], ember_shard: ['Shard', '#ff922b'],
  cinder_mushroom: ['Mushroom', '#ffa94d'], obsidian: ['Obsidian', '#b197fc'],
};

export function updatePlayer(world, player, input, dt, audio) {
  if (player.hp <= 0) return;
  for (const k of ['swingTimer', 'torchSwingTimer', 'actionCooldown', 'invulnTimer', 'hitFlash']) {
    if (player[k] > 0) player[k] = Math.max(0, player[k] - dt);
  }
  if (player.shakePower > 0) player.shakePower = Math.max(0, player.shakePower - dt * 18);

  let mx = 0; let my = 0;
  if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) my -= 1;
  if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) my += 1;
  if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) mx -= 1;
  if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) mx += 1;
  if (mx || my) {
    const len = Math.hypot(mx, my); mx /= len; my /= len;
    resolveMovementCollision(world, player, player.x + mx * player.speed * dt, player.y + my * player.speed * dt);
    player.facingX = mx; player.facingY = my; player.walkPhase += dt * 12;
  } else player.walkPhase = 0;

  player.aimAngle = Math.atan2(input.mouseWorldY - player.y, input.mouseWorldX - player.x);
  if (Math.abs(Math.cos(player.aimAngle)) > 0.2) player.facingX = Math.cos(player.aimAngle);

  for (let i = world.pickups.length - 1; i >= 0; i--) {
    const p = world.pickups[i]; const dist = Math.hypot(player.x - p.x, player.y - p.y);
    if (dist < 44 && p.age > 0.12) {
      const pull = 190 * dt;
      p.x += ((player.x - p.x) / Math.max(1, dist)) * pull;
      p.y += ((player.y - p.y) / Math.max(1, dist)) * pull;
    }
    if (dist < 16 && p.age > 0.15) {
      addInventoryItem(world, player, p.kind, p.amount);
      const [lbl, col] = PICKUP_META[p.kind] ?? [p.kind, '#fff3bf'];
      addPopup(world, `+${p.amount} ${lbl}`, p.x, p.y - 6, col);
      playSound(audio, 'pickup');
      world.pickups.splice(i, 1);
    }
  }

  const mods = getPlayerWeatherMods(world, player);
  player.hunger = Math.max(0, player.hunger - (mx || my ? 0.92 : 0.72) * dt);
  player.thirst = Math.max(0, player.thirst - (mx || my ? 1.05 : 0.80) * mods.thirstDrainScale * dt);

  if (player.hunger <= 0 || player.thirst <= 0) {
    player.hp = Math.max(0, player.hp - 3.4 * dt);
    if (player.hp <= 0 && !world.gameOverReason) world.gameOverReason = player.thirst <= 0 ? 'dehydrated' : 'starved';
  } else if (player.hunger >= 50 && player.thirst >= 40 && player.hp < player.maxHp && world.campfire.fuel > 0) {
    if (Math.hypot(player.x - world.campfire.x, player.y - world.campfire.y) <= world.campfire.radius * 0.65) {
      player.hp = Math.min(player.maxHp, player.hp + (world.campfire.tier >= 2 ? 2.6 : 1.6) * dt);
    }
  }
}

export function drinkFromPondOrCanteen(world, player, audio) {
  if (isNearWater(world, player.x, player.y, 40)) {
    const canD = player.thirst < player.maxThirst - 1;
    const canR = player.hasCanteen && player.canteenCharges < player.canteenMax;
    if (!canD && !canR) { addPopup(world, 'Not thirsty', player.x, player.y - 14, '#a5d8ff'); return false; }
    player.thirst = Math.min(player.maxThirst, player.thirst + 40);
    if (player.hasCanteen) player.canteenCharges = player.canteenMax;
    spawnParticles(world, player.x, player.y - 2, '#74c0fc', 9, 44, false);
    addPopup(world, canR ? '+40 Thirst · Canteen Full' : '+40 Thirst', player.x, player.y - 16, '#74c0fc');
    playSound(audio, 'drink'); return true;
  }
  if (player.hasCanteen && player.canteenCharges > 0 && player.thirst < player.maxThirst - 8) {
    player.canteenCharges -= 1; player.thirst = Math.min(player.maxThirst, player.thirst + 40);
    spawnParticles(world, player.x, player.y - 4, '#74c0fc', 7, 36, false);
    addPopup(world, `+40 Thirst (${player.canteenCharges}/${player.canteenMax})`, player.x, player.y - 16, '#74c0fc');
    playSound(audio, 'drink'); return true;
  }
  return false;
}

function useHealItem(world, player, invKey, hpGain, foodGain, emptyMsg, okMsg, col, sfx, audio) {
  if ((player.inventory[invKey] ?? 0) <= 0) { addPopup(world, emptyMsg, player.x, player.y - 14, '#ff9f87'); return false; }
  if (player.hp >= player.maxHp - 1 && (!foodGain || player.hunger >= player.maxHunger - 2)) {
    addPopup(world, 'Full HP', player.x, player.y - 14, '#b2f2bb'); return false;
  }
  player.inventory[invKey] -= 1;
  player.hp = Math.min(player.maxHp, player.hp + hpGain);
  if (foodGain) player.hunger = Math.min(player.maxHunger, player.hunger + foodGain);
  spawnParticles(world, player.x, player.y - 4, '#69db7c', 12, 48, false);
  addPopup(world, okMsg, player.x, player.y - 16, col);
  playSound(audio, sfx);
  return true;
}

export const useBandage = (w, p, a) => useHealItem(w, p, 'bandage', 40, 0, 'No bandages [K]', '+40 HP Bandage', '#8ce99a', 'bandage', a);
export const useHealingSalve = (w, p, a) => useHealItem(w, p, 'healing_salve', 70, 15, 'No Healing Salve', '+70 HP +15 Food', '#74f2ce', 'salveHeal', a);

function eatFoodItem(world, player, key, food, hp, col, msg, audio) {
  if ((player.inventory[key] ?? 0) <= 0) { addPopup(world, `No ${key}!`, player.x, player.y - 14, '#ff9f87'); return false; }
  if (player.hunger >= player.maxHunger - 2 && player.hp >= player.maxHp - 2) { addPopup(world, 'Already full', player.x, player.y - 14, '#d8e2dc'); return false; }
  player.inventory[key] -= 1;
  player.hunger = Math.min(player.maxHunger, player.hunger + food);
  player.hp = Math.min(player.maxHp, player.hp + hp);
  spawnParticles(world, player.x, player.y - 4, col, 7, 36, key === 'cinder_mushroom');
  addPopup(world, msg, player.x, player.y - 14, '#8ce99a');
  playSound(audio, 'eat'); return true;
}

export const eatBerries = (w, p, a) => eatFoodItem(w, p, 'berries', 24, 10, '#ff6b8b', '+24 Hunger', a);

export function useHydrationOrFood(world, player, audio, state = null) {
  if (world.merchant?.present && Math.hypot(player.x - world.merchant.x, player.y - world.merchant.y) <= 76) {
    if (state?.ui) state.ui.merchantOpen = !state.ui.merchantOpen;
    return 'merchant';
  }
  const beacon = getBeaconStructure(world);
  if (beacon && !beacon.lit && Math.hypot(player.x - beacon.x, player.y - beacon.y) <= 88) return tryLightBeacon(world, player, audio);

  for (const s of world.structures) {
    if (s.hp <= 0 || Math.hypot(player.x - s.x, player.y - s.y) > 58) continue;
    if (s.kind === 'rain_collector') {
      if ((s.waterCharges ?? 0) <= 0) { addPopup(world, 'Rain Collector empty', s.x, s.y - 14, '#a5d8ff'); return false; }
      s.waterCharges -= 1; player.thirst = Math.min(player.maxThirst, player.thirst + 50);
      if (player.hasCanteen) player.canteenCharges = player.canteenMax;
      spawnParticles(world, s.x, s.y - 4, '#74c0fc', 9, 44, false);
      addPopup(world, `+50 Thirst (${s.waterCharges}/3)`, s.x, s.y - 16, '#74c0fc');
      playSound(audio, 'drink'); return true;
    }
    if (s.kind === 'storage_chest') {
      const st = player.chestStash; const tot = st.wood + st.berries + st.stone;
      if (tot > 0) {
        player.inventory.wood += st.wood; player.inventory.berries += st.berries; player.inventory.stone += st.stone;
        addPopup(world, `Took +${st.wood}W +${st.berries}B +${st.stone}S`, s.x, s.y - 16, '#ffe8a3');
        st.wood = 0; st.berries = 0; st.stone = 0;
      } else {
        const dw = Math.min(4, player.inventory.wood); const db = Math.min(2, player.inventory.berries); const ds = Math.min(2, player.inventory.stone);
        player.inventory.wood -= dw; player.inventory.berries -= db; player.inventory.stone -= ds;
        st.wood += dw; st.berries += db; st.stone += ds;
        addPopup(world, `Stashed ${dw}W ${db}B ${ds}S`, s.x, s.y - 16, '#ffd166');
      }
      playSound(audio, 'craft'); return true;
    }
  }
  if (isNearWater(world, player.x, player.y, 40) || (player.hasCanteen && player.canteenCharges > 0 && player.thirst < 75)) {
    return drinkFromPondOrCanteen(world, player, audio);
  }
  if ((player.inventory.berries ?? 0) <= 0 && (player.inventory.cinder_mushroom ?? 0) > 0) {
    return eatFoodItem(world, player, 'cinder_mushroom', 18, 10, '#ffa94d', '+18 Food +10 HP', audio);
  }
  return eatBerries(world, player, audio);
}

export function stokeCampfire(world, player, audio) {
  if (Math.hypot(player.x - world.campfire.x, player.y - world.campfire.y) > 82) {
    addPopup(world, 'Move closer to campfire', player.x, player.y - 14, '#ffd166'); return false;
  }
  if (world.campfire.fuel >= world.campfire.maxFuel - 1) {
    addPopup(world, 'Fire is full!', world.campfire.x, world.campfire.y - 18, '#ffd166'); return false;
  }
  const useFuel = player.inventory.wood <= 0 && (player.inventory.beacon_fuel ?? 0) > 0;
  if (!useFuel && player.inventory.wood <= 0) { addPopup(world, 'Need 1 Wood', player.x, player.y - 14, '#ff9f87'); return false; }
  player.inventory[useFuel ? 'beacon_fuel' : 'wood'] -= 1;
  world.campfire.fuel = Math.min(world.campfire.maxFuel, world.campfire.fuel + (useFuel ? 65 : 28));
  spawnParticles(world, world.campfire.x, world.campfire.y - 4, '#ffb703', 14, 64, true);
  addPopup(world, useFuel ? '+65 Super Fuel!' : '+28 Fire Fuel', world.campfire.x, world.campfire.y - 20, '#ffd166');
  playSound(audio, 'stoke'); return true;
}

export function triggerTorchSweep(world, player, enemyManager, audio) {
  if (player.actionCooldown > 0) return false;
  if (player.inventory.torch <= 0) { addPopup(world, 'Craft a Torch [T]', player.x, player.y - 14, '#ff9f87'); return false; }
  player.actionCooldown = 0.42; player.torchSwingTimer = 0.28; player.torchSwingAngle = player.aimAngle;
  spawnParticles(world, player.x + Math.cos(player.aimAngle) * 20, player.y + Math.sin(player.aimAngle) * 20, '#ff922b', 12, 80, true);
  playSound(audio, 'torchSwing');
  repelWolvesWithTorch(world, player, enemyManager, player.aimAngle, audio, () => triggerKillShake(player));
  return true;
}

export function performPrimaryAction(world, player, enemyManager, mouseWorld, audio, state = null) {
  if (player.hp <= 0 || player.actionCooldown > 0) return false;
  const slot = HOTBAR_SLOTS[player.activeSlot];
  const tx = Math.floor(mouseWorld.x / world.tileSize); const ty = Math.floor(mouseWorld.y / world.tileSize);

  const tryPlace = (kind) => {
    const chk = validatePlacement(world, player, kind, tx, ty);
    if (chk.ok) return placeStructure(world, player, kind, tx, ty, audio);
    addPopup(world, chk.reason, mouseWorld.x, mouseWorld.y - 10, '#ff9f87');
    return false;
  };
  if (player.pendingBuild) return tryPlace(player.pendingBuild);

  if (world.merchant?.present && Math.hypot(mouseWorld.x - world.merchant.x, mouseWorld.y - world.merchant.y) < 22 && Math.hypot(player.x - world.merchant.x, player.y - world.merchant.y) <= 96) {
    if (state?.ui) state.ui.merchantOpen = !state.ui.merchantOpen;
    return true;
  }
  const beacon = getBeaconStructure(world);
  if (beacon && !beacon.lit && Math.hypot(mouseWorld.x - beacon.x, mouseWorld.y - beacon.y) < 32 && Math.hypot(player.x - beacon.x, player.y - beacon.y) <= 88) {
    return tryLightBeacon(world, player, audio);
  }
  const slotPlace = { trap: 'bear_trap', spikes: 'wooden_spikes', spikes_mk2: 'spikes_mk2', snare: 'snare' };
  if (slot && slotPlace[slot.id] && (player.inventory[slot.id] ?? 0) > 0) return tryPlace(slotPlace[slot.id]);
  if (slot && slot.id === 'torch' && player.inventory.torch > 0) return triggerTorchSweep(world, player, enemyManager, audio);
  if (slot && slot.id === 'wood' && Math.hypot(mouseWorld.x - world.campfire.x, mouseWorld.y - world.campfire.y) < 30) return stokeCampfire(world, player, audio);
  if (slot && slot.id === 'berries') return eatBerries(world, player, audio);

  const hasBlade = player.weaponTier >= 2; const isIron = player.axeTier >= 2;
  player.actionCooldown = hasBlade ? 0.18 : isIron ? 0.22 : 0.30;
  player.swingTimer = 0.20; player.swingAngle = player.aimAngle;

  let hit = false;
  const rng = hasBlade ? 62 : 52; const arc = hasBlade ? 1.35 : 1.25; const dmg = hasBlade ? 40 : isIron ? 24 : 16;
  for (const w of enemyManager.wolves) {
    if (w.hp <= 0) continue;
    const dx = w.x - player.x; const dy = w.y - player.y; const d = Math.hypot(dx, dy);
    if (d <= rng && Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - player.aimAngle), Math.cos(Math.atan2(dy, dx) - player.aimAngle))) <= arc) {
      hitEnemy(world, w, dmg, (dx / Math.max(1, d)) * 120, (dy / Math.max(1, d)) * 120, false, audio, hasBlade ? 'blade' : 'axe', () => triggerKillShake(player));
      hit = true;
    }
  }
  if (hit) { player.shakePower = hasBlade ? 4.5 : 3.5; return true; }

  let best = null; let bestD = Infinity;
  for (const n of world.resources) {
    if (n.depleted || Math.hypot(n.x - player.x, n.y - player.y) > 66) continue;
    const dc = Math.hypot(n.x - mouseWorld.x, n.y - mouseWorld.y);
    if (dc < 52 && dc < bestD) { bestD = dc; best = n; }
  }
  if (best) {
    const res = damageResourceNode(world, best, isIron ? 2 : 1);
    const sfx = (best.kind === 'iron_ore' || best.kind === 'ember_node' || best.kind === 'obsidian') ? 'ironMine' : best.kind === 'rock' ? 'mine' : (best.kind === 'bush' || best.kind === 'cinder_mushroom') ? 'berry' : 'chop';
    playSound(audio, sfx);
    player.shakePower = res?.destroyed ? 4.0 : 2.0;
    if (res?.destroyed) {
      const msgs = { tree: 'Timber!', dead_tree: 'Charwood!', bush: 'Berries!', rock: 'Granite!', iron_ore: 'Iron Ore!', ember_node: 'Ember Shards!', cinder_mushroom: 'Mushrooms!', obsidian: 'Obsidian!' };
      addPopup(world, msgs[res.kind] ?? 'Gathered!', best.x, best.y - 14, '#fff3bf');
    }
    return true;
  }
  playSound(audio, 'chop'); return false;
}

export function damagePlayer(world, player, amount, fromX, fromY, audio) {
  if (player.invulnTimer > 0 || player.hp <= 0) return false;
  const totalArmor = Math.min(0.65, (player.armor ?? 0) + (getPlayerWeatherMods(world, player).extraArmor ?? 0));
  const mit = Math.max(1, Math.round(amount * (1 - totalArmor)));
  player.hp = Math.max(0, player.hp - mit);
  player.invulnTimer = 0.68; player.hitFlash = 0.25; player.shakePower = 6;
  const d = Math.max(1, Math.hypot(player.x - fromX, player.y - fromY));
  resolveMovementCollision(world, player, player.x + ((player.x - fromX) / d) * 16, player.y + ((player.y - fromY) / d) * 16);
  spawnParticles(world, player.x, player.y, totalArmor > 0 ? '#d8b4e2' : '#ff5964', 10, 62, false);
  addPopup(world, totalArmor > 0 ? `-${mit} HP (ARMOR)` : `-${mit} HP`, player.x, player.y - 16, '#ff6b6b');
  playSound(audio, 'hurt');
  if (player.hp <= 0 && !world.gameOverReason) world.gameOverReason = 'wolves';
  return true;
}
