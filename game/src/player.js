// Keeper state, movement & obstacle collision, hunger/thirst/health survival loop, armor, and primary actions.

import { addPopup, damageResourceNode, isNearWater, spawnParticles } from './world.js';
import { getWeatherModifiers } from './weather.js';
import { placeStructure, validatePlacement } from './craft.js';
import { hitEnemy, repelWolvesWithTorch } from './enemies.js';
import { getBeaconStructure, tryLightBeacon } from './quest.js';
import { playSound } from './audio.js';

export const HOTBAR_SLOTS = [
  { id: 'axe', label: 'Axe', key: '1', infinite: true },
  { id: 'torch', label: 'Torch', key: '2', infinite: false },
  { id: 'wood', label: 'Wood', key: '3', infinite: false },
  { id: 'berries', label: 'Berry', key: '4', infinite: false },
  { id: 'stone', label: 'Stone', key: '5', infinite: false },
  { id: 'pelt', label: 'Pelt', key: '6', infinite: false },
  { id: 'spikes', label: 'Spikes', key: '7', infinite: false },
  { id: 'trap', label: 'Trap', key: '8', infinite: false },
];

export function createPlayer(world) {
  return {
    x: world.campfire.x - 36,
    y: world.campfire.y + 22,
    radius: 8,
    speed: 112,
    facingX: 1,
    facingY: 0,
    aimAngle: 0,
    walkPhase: 0,
    hp: 100,
    maxHp: 100,
    hunger: 90,
    maxHunger: 100,
    thirst: 92,
    maxThirst: 100,
    hasCanteen: false,
    canteenCharges: 0,
    canteenMax: 3,
    armor: 0,
    axeTier: 1,
    hasLantern: false,
    pendingBuild: null,
    activeSlot: 0,
    inventory: {
      wood: 4,
      berries: 3,
      stone: 2,
      torch: 1,
      pelt: 0,
      spikes: 0,
      trap: 0,
      iron: 0,
      ember_shard: 0,
      bandage: 0,
    },
    swingTimer: 0,
    swingAngle: 0,
    torchSwingTimer: 0,
    torchSwingAngle: 0,
    actionCooldown: 0,
    invulnTimer: 0,
    hitFlash: 0,
    shakePower: 0,
  };
}

export function selectSlot(player, index) {
  if (index >= 0 && index < HOTBAR_SLOTS.length) {
    player.activeSlot = index;
  }
}

export function triggerKillShake(player) {
  player.shakePower = Math.max(player.shakePower, 9.0);
}

export function addInventoryItem(world, player, kind, amount) {
  if (amount <= 0) return;
  player.inventory[kind] = (player.inventory[kind] ?? 0) + amount;
  if (kind === 'wood') world.stats.gatheredWood += amount;
  if (kind === 'berries') world.stats.gatheredBerries += amount;
  if (kind === 'stone') world.stats.gatheredStone += amount;
  if (kind === 'pelt') world.stats.gatheredPelts += amount;
  if (kind === 'iron') world.stats.gatheredIron += amount;
  if (kind === 'ember_shard') world.stats.gatheredShards += amount;
}

function resolveMovementCollision(world, player, nextX, nextY) {
  const { tileSize, cols, rows, tiles, campfire, resources } = world;
  const r = player.radius;

  const isSolidAt = (px, py) => {
    if (px < r + 8 || py < r + 8 || px > world.width - r - 8 || py > world.height - r - 8) return true;
    const minTx = Math.max(0, Math.floor((px - r) / tileSize));
    const maxTx = Math.min(cols - 1, Math.floor((px + r) / tileSize));
    const minTy = Math.max(0, Math.floor((py - r) / tileSize));
    const maxTy = Math.min(rows - 1, Math.floor((py + r) / tileSize));
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (tiles[ty * cols + tx] === 4) return true;
      }
    }
    if (Math.hypot(px - campfire.x, py - campfire.y) < r + 11) return true;
    for (const node of resources) {
      if (!node.depleted && Math.hypot(px - node.x, py - node.y) < r + node.radius * 0.72) {
        return true;
      }
    }
    for (const s of world.structures) {
      if ((s.kind === 'workbench' || s.kind === 'beacon') && Math.hypot(px - s.x, py - s.y) < r + 10) {
        return true;
      }
    }
    return false;
  };

  if (!isSolidAt(nextX, player.y)) player.x = nextX;
  if (!isSolidAt(player.x, nextY)) player.y = nextY;
}

export function updatePlayer(world, player, input, dt, audio) {
  if (player.hp <= 0) return;

  if (player.swingTimer > 0) player.swingTimer = Math.max(0, player.swingTimer - dt);
  if (player.torchSwingTimer > 0) player.torchSwingTimer = Math.max(0, player.torchSwingTimer - dt);
  if (player.actionCooldown > 0) player.actionCooldown = Math.max(0, player.actionCooldown - dt);
  if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  if (player.hitFlash > 0) player.hitFlash = Math.max(0, player.hitFlash - dt);
  if (player.shakePower > 0) player.shakePower = Math.max(0, player.shakePower - dt * 18);

  let mx = 0;
  let my = 0;
  if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) my -= 1;
  if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) my += 1;
  if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) mx -= 1;
  if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) mx += 1;

  if (mx !== 0 || my !== 0) {
    const len = Math.hypot(mx, my);
    mx /= len;
    my /= len;
    const nextX = player.x + mx * player.speed * dt;
    const nextY = player.y + my * player.speed * dt;
    resolveMovementCollision(world, player, nextX, nextY);
    player.facingX = mx;
    player.facingY = my;
    player.walkPhase += dt * 12;
  } else {
    player.walkPhase = 0;
  }

  player.aimAngle = Math.atan2(input.mouseWorldY - player.y, input.mouseWorldX - player.x);
  if (Math.abs(Math.cos(player.aimAngle)) > 0.2) {
    player.facingX = Math.cos(player.aimAngle);
  }

  // Pick up nearby resource drops magnetically
  for (let i = world.pickups.length - 1; i >= 0; i--) {
    const p = world.pickups[i];
    const dist = Math.hypot(player.x - p.x, player.y - p.y);
    if (dist < 44 && p.age > 0.12) {
      const pull = 190 * dt;
      p.x += ((player.x - p.x) / Math.max(1, dist)) * pull;
      p.y += ((player.y - p.y) / Math.max(1, dist)) * pull;
    }
    if (dist < 16 && p.age > 0.15) {
      addInventoryItem(world, player, p.kind, p.amount);
      const labels = { wood: 'Wood', berries: 'Berry', pelt: 'Pelt', stone: 'Stone', iron: 'Iron', ember_shard: 'Shard' };
      const colors = { wood: '#f4c078', berries: '#ff7a8a', pelt: '#d8b4e2', stone: '#cfd9e8', iron: '#a5d8ff', ember_shard: '#ff922b' };
      addPopup(world, `+${p.amount} ${labels[p.kind] ?? p.kind}`, p.x, p.y - 6, colors[p.kind] ?? '#fff3bf');
      playSound(audio, 'pickup');
      world.pickups.splice(i, 1);
    }
  }

  // Hunger, thirst, and campfire warmth regeneration
  const mods = getWeatherModifiers(world);
  const hungerDrain = (mx !== 0 || my !== 0 ? 0.92 : 0.72) * dt;
  const thirstDrain = (mx !== 0 || my !== 0 ? 1.05 : 0.80) * mods.thirstDrainScale * dt;
  player.hunger = Math.max(0, player.hunger - hungerDrain);
  player.thirst = Math.max(0, player.thirst - thirstDrain);

  if (player.hunger <= 0 || player.thirst <= 0) {
    player.hp = Math.max(0, player.hp - 3.4 * dt);
    if (player.hp <= 0 && !world.gameOverReason) {
      world.gameOverReason = player.thirst <= 0 ? 'dehydrated' : 'starved';
    }
  } else if (player.hunger >= 50 && player.thirst >= 40 && player.hp < player.maxHp) {
    const distFire = Math.hypot(player.x - world.campfire.x, player.y - world.campfire.y);
    if (world.campfire.fuel > 0 && distFire <= world.campfire.radius * 0.65) {
      const healRate = world.campfire.tier >= 2 ? 2.6 : 1.6;
      player.hp = Math.min(player.maxHp, player.hp + healRate * dt);
    }
  }
}

export function drinkFromPondOrCanteen(world, player, audio) {
  if (isNearWater(world, player.x, player.y, 40)) {
    const canDrink = player.thirst < player.maxThirst - 1;
    const canRefill = player.hasCanteen && player.canteenCharges < player.canteenMax;
    if (!canDrink && !canRefill) {
      addPopup(world, 'Not thirsty', player.x, player.y - 14, '#a5d8ff');
      return false;
    }
    player.thirst = Math.min(player.maxThirst, player.thirst + 40);
    if (player.hasCanteen) player.canteenCharges = player.canteenMax;
    spawnParticles(world, player.x, player.y - 2, '#74c0fc', 9, 44, false);
    addPopup(
      world,
      canRefill ? '+40 Thirst · Canteen Full' : '+40 Thirst',
      player.x,
      player.y - 16,
      '#74c0fc',
    );
    playSound(audio, 'drink');
    return true;
  }

  if (player.hasCanteen && player.canteenCharges > 0 && player.thirst < player.maxThirst - 8) {
    player.canteenCharges -= 1;
    player.thirst = Math.min(player.maxThirst, player.thirst + 40);
    spawnParticles(world, player.x, player.y - 4, '#74c0fc', 7, 36, false);
    addPopup(world, `+40 Thirst (${player.canteenCharges}/${player.canteenMax})`, player.x, player.y - 16, '#74c0fc');
    playSound(audio, 'drink');
    return true;
  }
  return false;
}

export function useBandage(world, player, audio) {
  if ((player.inventory.bandage ?? 0) <= 0) {
    addPopup(world, 'No bandages [K]', player.x, player.y - 14, '#ff9f87');
    return false;
  }
  if (player.hp >= player.maxHp - 1) {
    addPopup(world, 'Full HP', player.x, player.y - 14, '#b2f2bb');
    return false;
  }
  player.inventory.bandage -= 1;
  player.hp = Math.min(player.maxHp, player.hp + 40);
  spawnParticles(world, player.x, player.y - 4, '#69db7c', 12, 48, false);
  addPopup(world, '+40 HP Bandage', player.x, player.y - 16, '#8ce99a');
  playSound(audio, 'bandage');
  return true;
}

export function useHydrationOrFood(world, player, audio) {
  const beacon = getBeaconStructure(world);
  if (beacon && !beacon.lit && Math.hypot(player.x - beacon.x, player.y - beacon.y) <= 88) {
    return tryLightBeacon(world, player, audio);
  }
  if (isNearWater(world, player.x, player.y, 40)) {
    return drinkFromPondOrCanteen(world, player, audio);
  }
  if (player.hasCanteen && player.canteenCharges > 0 && player.thirst < 75) {
    return drinkFromPondOrCanteen(world, player, audio);
  }
  return eatBerries(world, player, audio);
}

export function eatBerries(world, player, audio) {
  if (player.inventory.berries <= 0) {
    addPopup(world, 'No berries!', player.x, player.y - 14, '#ff9f87');
    return false;
  }
  if (player.hunger >= player.maxHunger - 2 && player.hp >= player.maxHp - 2) {
    addPopup(world, 'Already full', player.x, player.y - 14, '#d8e2dc');
    return false;
  }
  player.inventory.berries -= 1;
  player.hunger = Math.min(player.maxHunger, player.hunger + 24);
  player.hp = Math.min(player.maxHp, player.hp + 10);
  spawnParticles(world, player.x, player.y - 4, '#ff6b8b', 7, 36, false);
  addPopup(world, '+24 Hunger', player.x, player.y - 14, '#8ce99a');
  playSound(audio, 'eat');
  return true;
}

export function stokeCampfire(world, player, audio) {
  const dist = Math.hypot(player.x - world.campfire.x, player.y - world.campfire.y);
  if (dist > 82) {
    addPopup(world, 'Move closer to campfire', player.x, player.y - 14, '#ffd166');
    return false;
  }
  if (player.inventory.wood <= 0) {
    addPopup(world, 'Need 1 Wood', player.x, player.y - 14, '#ff9f87');
    return false;
  }
  if (world.campfire.fuel >= world.campfire.maxFuel - 1) {
    addPopup(world, 'Fire is full!', world.campfire.x, world.campfire.y - 18, '#ffd166');
    return false;
  }
  player.inventory.wood -= 1;
  world.campfire.fuel = Math.min(world.campfire.maxFuel, world.campfire.fuel + 28);
  spawnParticles(world, world.campfire.x, world.campfire.y - 4, '#ffb703', 14, 64, true);
  addPopup(world, '+28 Fire Fuel', world.campfire.x, world.campfire.y - 20, '#ffd166');
  playSound(audio, 'stoke');
  return true;
}

export function triggerTorchSweep(world, player, enemyManager, audio) {
  if (player.actionCooldown > 0) return false;
  if (player.inventory.torch <= 0) {
    addPopup(world, 'Craft a Torch [T]', player.x, player.y - 14, '#ff9f87');
    return false;
  }
  player.actionCooldown = 0.42;
  player.torchSwingTimer = 0.28;
  player.torchSwingAngle = player.aimAngle;
  spawnParticles(
    world,
    player.x + Math.cos(player.aimAngle) * 20,
    player.y + Math.sin(player.aimAngle) * 20,
    '#ff922b',
    12,
    80,
    true,
  );
  playSound(audio, 'torchSwing');
  repelWolvesWithTorch(world, player, enemyManager, player.aimAngle, audio, () => triggerKillShake(player));
  return true;
}

export function performPrimaryAction(world, player, enemyManager, mouseWorld, audio) {
  if (player.hp <= 0 || player.actionCooldown > 0) return false;

  const slot = HOTBAR_SLOTS[player.activeSlot];
  const tx = Math.floor(mouseWorld.x / world.tileSize);
  const ty = Math.floor(mouseWorld.y / world.tileSize);

  // Place pending Workbench or Beacon when crafted
  if (player.pendingBuild === 'workbench' || player.pendingBuild === 'beacon') {
    const kind = player.pendingBuild;
    const check = validatePlacement(world, player, kind, tx, ty);
    if (check.ok) {
      return placeStructure(world, player, kind, tx, ty, audio);
    }
    addPopup(world, check.reason, mouseWorld.x, mouseWorld.y - 10, '#ff9f87');
    return false;
  }

  // Click near an unlit Beacon to ignite it
  const beacon = getBeaconStructure(world);
  if (beacon && !beacon.lit && Math.hypot(mouseWorld.x - beacon.x, mouseWorld.y - beacon.y) < 32 && Math.hypot(player.x - beacon.x, player.y - beacon.y) <= 88) {
    return tryLightBeacon(world, player, audio);
  }

  // Place Bear Trap when Trap slot is selected
  if (slot.id === 'trap' && (player.inventory.trap ?? 0) > 0) {
    const check = validatePlacement(world, player, 'bear_trap', tx, ty);
    if (check.ok) {
      return placeStructure(world, player, 'bear_trap', tx, ty, audio);
    }
    addPopup(world, check.reason, mouseWorld.x, mouseWorld.y - 10, '#ff9f87');
    return false;
  }

  // Place wooden spikes when Spikes slot is selected
  if (slot.id === 'spikes' && player.inventory.spikes > 0) {
    const check = validatePlacement(world, player, 'wooden_spikes', tx, ty);
    if (check.ok) {
      return placeStructure(world, player, 'wooden_spikes', tx, ty, audio);
    }
    addPopup(world, check.reason, mouseWorld.x, mouseWorld.y - 10, '#ff9f87');
    return false;
  }

  // Torch slot performs fiery sweep that drives Shadow Wolves back
  if (slot.id === 'torch' && player.inventory.torch > 0) {
    return triggerTorchSweep(world, player, enemyManager, audio);
  }

  // Wood slot right next to campfire stokes the fire directly
  if (slot.id === 'wood' && Math.hypot(mouseWorld.x - world.campfire.x, mouseWorld.y - world.campfire.y) < 30) {
    return stokeCampfire(world, player, audio);
  }

  // Berry slot eats berries on click
  if (slot.id === 'berries') {
    return eatBerries(world, player, audio);
  }

  // Axe swing (Stone T1 or Iron T2): melee strike or gather closest resource node in reach
  const isIronAxe = player.axeTier >= 2;
  player.actionCooldown = isIronAxe ? 0.22 : 0.30;
  player.swingTimer = 0.20;
  player.swingAngle = player.aimAngle;

  let hitAnyWolf = false;
  for (const wolf of enemyManager.wolves) {
    if (wolf.hp <= 0) continue;
    const dx = wolf.x - player.x;
    const dy = wolf.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= 52) {
      const angDiff = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - player.aimAngle), Math.cos(Math.atan2(dy, dx) - player.aimAngle)));
      if (angDiff <= 1.25) {
        hitEnemy(world, wolf, isIronAxe ? 24 : 16, (dx / Math.max(1, dist)) * 120, (dy / Math.max(1, dist)) * 120, false, audio, 'axe', () => triggerKillShake(player));
        hitAnyWolf = true;
      }
    }
  }
  if (hitAnyWolf) {
    player.shakePower = 3.5;
    return true;
  }

  // Otherwise gather resource closest to cursor within reach of player
  let bestNode = null;
  let bestScore = Infinity;
  for (const node of world.resources) {
    if (node.depleted) continue;
    const distPlayer = Math.hypot(node.x - player.x, node.y - player.y);
    if (distPlayer > 66) continue;
    const distCursor = Math.hypot(node.x - mouseWorld.x, node.y - mouseWorld.y);
    if (distCursor < 52 && distCursor < bestScore) {
      bestScore = distCursor;
      bestNode = node;
    }
  }

  if (bestNode) {
    const res = damageResourceNode(world, bestNode, isIronAxe ? 2 : 1);
    const sfx = (bestNode.kind === 'iron_ore' || bestNode.kind === 'ember_node')
      ? 'ironMine'
      : bestNode.kind === 'rock'
        ? 'mine'
        : bestNode.kind === 'bush'
          ? 'berry'
          : 'chop';
    playSound(audio, sfx);
    player.shakePower = res && res.destroyed ? 4.0 : 2.0;
    if (res && res.destroyed) {
      const msgs = { tree: 'Timber!', dead_tree: 'Charwood!', bush: 'Berries!', rock: 'Granite!', iron_ore: 'Iron Ore!', ember_node: 'Ember Shards!' };
      addPopup(world, msgs[res.kind] ?? 'Gathered!', bestNode.x, bestNode.y - 14, '#fff3bf');
    }
    return true;
  }

  playSound(audio, 'chop');
  return false;
}

export function damagePlayer(world, player, amount, fromX, fromY, audio) {
  if (player.invulnTimer > 0 || player.hp <= 0) return false;
  const mitigated = Math.max(1, Math.round(amount * (1 - (player.armor ?? 0))));
  player.hp = Math.max(0, player.hp - mitigated);
  player.invulnTimer = 0.68;
  player.hitFlash = 0.25;
  player.shakePower = 6;

  const dx = player.x - fromX;
  const dy = player.y - fromY;
  const dist = Math.max(1, Math.hypot(dx, dy));
  resolveMovementCollision(world, player, player.x + (dx / dist) * 16, player.y + (dy / dist) * 16);

  spawnParticles(world, player.x, player.y, player.armor > 0 ? '#d8b4e2' : '#ff5964', 10, 62, false);
  addPopup(
    world,
    player.armor > 0 ? `-${mitigated} HP (ARMOR)` : `-${mitigated} HP`,
    player.x,
    player.y - 16,
    '#ff6b6b',
  );
  playSound(audio, 'hurt');

  if (player.hp <= 0 && !world.gameOverReason) {
    world.gameOverReason = 'wolves';
  }
  return true;
}
