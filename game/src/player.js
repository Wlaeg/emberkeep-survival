// Keeper state, movement & obstacle collision, hunger/health survival loop, inventory, and primary actions.

import { addPopup, damageResourceNode, spawnParticles } from './world.js';
import { placeStructure, validatePlacement } from './craft.js';
import { hitEnemy, repelWolvesWithTorch } from './enemies.js';
import { playSound } from './audio.js';

export const HOTBAR_SLOTS = [
  { id: 'axe', label: 'Axe', key: '1', infinite: true },
  { id: 'torch', label: 'Torch', key: '2', infinite: false },
  { id: 'wood', label: 'Wood', key: '3', infinite: false },
  { id: 'berries', label: 'Berry', key: '4', infinite: false },
  { id: 'stone', label: 'Stone', key: '5', infinite: false },
  { id: 'spikes', label: 'Spikes', key: '6', infinite: false },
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
    activeSlot: 0,
    inventory: {
      wood: 4,
      berries: 3,
      stone: 2,
      torch: 1,
      spikes: 0,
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

export function addInventoryItem(world, player, kind, amount) {
  if (amount <= 0) return;
  player.inventory[kind] = (player.inventory[kind] ?? 0) + amount;
  if (kind === 'wood') world.stats.gatheredWood += amount;
  if (kind === 'berries') world.stats.gatheredBerries += amount;
  if (kind === 'stone') world.stats.gatheredStone += amount;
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
      const label = p.kind === 'wood' ? 'Wood' : p.kind === 'berries' ? 'Berry' : 'Stone';
      const color = p.kind === 'wood' ? '#f4c078' : p.kind === 'berries' ? '#ff7a8a' : '#cfd9e8';
      addPopup(world, `+${p.amount} ${label}`, p.x, p.y - 6, color);
      playSound(audio, 'pickup');
      world.pickups.splice(i, 1);
    }
  }

  // Hunger and campfire warmth regeneration
  const hungerDrain = (mx !== 0 || my !== 0 ? 0.92 : 0.72) * dt;
  player.hunger = Math.max(0, player.hunger - hungerDrain);
  if (player.hunger <= 0) {
    player.hp = Math.max(0, player.hp - 3.4 * dt);
    if (player.hp <= 0 && !world.gameOverReason) {
      world.gameOverReason = 'starved';
    }
  } else if (player.hunger >= 55 && player.hp < player.maxHp) {
    const distFire = Math.hypot(player.x - world.campfire.x, player.y - world.campfire.y);
    if (world.campfire.fuel > 0 && distFire <= world.campfire.radius * 0.65) {
      const healRate = world.campfire.tier >= 2 ? 2.6 : 1.6;
      player.hp = Math.min(player.maxHp, player.hp + healRate * dt);
    }
  }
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
  repelWolvesWithTorch(world, player, enemyManager, player.aimAngle, audio);
  return true;
}

export function performPrimaryAction(world, player, enemyManager, mouseWorld, audio) {
  if (player.hp <= 0 || player.actionCooldown > 0) return false;

  const slot = HOTBAR_SLOTS[player.activeSlot];
  const tx = Math.floor(mouseWorld.x / world.tileSize);
  const ty = Math.floor(mouseWorld.y / world.tileSize);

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

  // Stone Axe swing: melee strike or gather closest resource node in reach
  player.actionCooldown = 0.30;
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
        hitEnemy(world, wolf, 16, (dx / Math.max(1, dist)) * 120, (dy / Math.max(1, dist)) * 120, false, audio);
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
    const res = damageResourceNode(world, bestNode, 1);
    playSound(audio, bestNode.kind === 'rock' ? 'mine' : bestNode.kind === 'bush' ? 'berry' : 'chop');
    player.shakePower = res && res.destroyed ? 4.0 : 2.0;
    if (res && res.destroyed) {
      const msg = res.kind === 'tree' ? 'Timber!' : res.kind === 'bush' ? 'Berries!' : 'Granite!';
      addPopup(world, msg, bestNode.x, bestNode.y - 14, '#fff3bf');
    }
    return true;
  }

  playSound(audio, 'chop');
  return false;
}

export function damagePlayer(world, player, amount, fromX, fromY, audio) {
  if (player.invulnTimer > 0 || player.hp <= 0) return false;
  player.hp = Math.max(0, player.hp - amount);
  player.invulnTimer = 0.68;
  player.hitFlash = 0.25;
  player.shakePower = 6;

  const dx = player.x - fromX;
  const dy = player.y - fromY;
  const dist = Math.max(1, Math.hypot(dx, dy));
  resolveMovementCollision(world, player, player.x + (dx / dist) * 16, player.y + (dy / dist) * 16);

  spawnParticles(world, player.x, player.y, '#ff5964', 10, 62, false);
  addPopup(world, `-${amount} HP`, player.x, player.y - 16, '#ff6b6b');
  playSound(audio, 'hurt');

  if (player.hp <= 0 && !world.gameOverReason) {
    world.gameOverReason = 'wolves';
  }
  return true;
}
