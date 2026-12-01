// Night threat spawning, Shadow Wolf & Ash Alpha AI, firelight deterrence, torch repelling, and spike collisions.

import { addPopup, isPositionLit, spawnParticles } from './world.js';
import { playSound } from './audio.js';

export function createEnemyManager() {
  return {
    wolves: [],
    spawnTimer: 1.5,
    waveCountForNight: 0,
  };
}

function createWolf(world, kind, x, y) {
  const isAlpha = kind === 'ash_alpha';
  return {
    id: world.nextEntityId++,
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: isAlpha ? 10 : 8,
    hp: isAlpha ? 68 : 36,
    maxHp: isAlpha ? 68 : 36,
    speed: isAlpha ? 82 : 94,
    damage: isAlpha ? 18 : 12,
    state: 'stalk', // 'stalk' | 'lunge' | 'flee' | 'retreat'
    stateTimer: 1.2 + world.rng() * 1.4,
    attackCooldown: 0,
    burningTimer: 0,
    hitFlash: 0,
    facingX: x < world.campfire.x ? 1 : -1,
    animPhase: world.rng() * 10,
    orbitDir: world.rng() < 0.5 ? 1 : -1,
  };
}

export function spawnNightWave(world, manager) {
  const targetMax = Math.min(11, 4 + world.day * 2);
  if (manager.wolves.length >= targetMax) return;

  const angle = world.rng() * Math.PI * 2;
  const dist = Math.max(world.campfire.radius + 78, 220) + world.rng() * 55;
  const x = Math.max(24, Math.min(world.width - 24, world.campfire.x + Math.cos(angle) * dist));
  const y = Math.max(24, Math.min(world.height - 24, world.campfire.y + Math.sin(angle) * dist));

  const alphaChance = world.day >= 2 ? Math.min(0.45, 0.18 + (world.day - 2) * 0.1) : 0.12;
  const kind = world.rng() < alphaChance && manager.waveCountForNight >= 2 ? 'ash_alpha' : 'shadow_wolf';
  manager.wolves.push(createWolf(world, kind, x, y));
  manager.waveCountForNight += 1;
}

export function hitEnemy(world, wolf, damage, knockX, knockY, ignite, audio) {
  if (wolf.hp <= 0) return;
  wolf.hp -= damage;
  wolf.hitFlash = 0.22;
  wolf.vx += knockX;
  wolf.vy += knockY;
  if (ignite) {
    wolf.burningTimer = 2.6;
    wolf.state = 'flee';
    wolf.stateTimer = 3.0;
    world.stats.wolvesRepelled += 1;
    addPopup(world, 'REPELLED!', wolf.x, wolf.y - 16, '#ffd166');
    playSound(audio, 'wolfRepel');
  } else {
    addPopup(world, `-${damage}`, wolf.x, wolf.y - 14, '#ffa8a8');
  }
  spawnParticles(world, wolf.x, wolf.y - 2, ignite ? '#ff922b' : '#b197fc', 7, 56, ignite);

  if (wolf.hp <= 0) {
    world.stats.wolvesSlain += 1;
    spawnParticles(world, wolf.x, wolf.y, '#5f3dc4', 12, 70, false);
    addPopup(world, 'Wolf Banished', wolf.x, wolf.y - 18, '#d0bfff');
  }
}

export function repelWolvesWithTorch(world, player, manager, aimAngle, audio) {
  let repelled = 0;
  for (const wolf of manager.wolves) {
    if (wolf.hp <= 0) continue;
    const dx = wolf.x - player.x;
    const dy = wolf.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= 98) {
      const ang = Math.atan2(dy, dx);
      const diff = Math.abs(Math.atan2(Math.sin(ang - aimAngle), Math.cos(ang - aimAngle)));
      if (diff <= 1.15 || dist < 30) {
        const nx = dx / Math.max(1, dist);
        const ny = dy / Math.max(1, dist);
        hitEnemy(world, wolf, 18, nx * 210, ny * 210, true, audio);
        repelled += 1;
      }
    }
  }
  return repelled;
}

export function clearEnemiesAtDawn(world, manager, audio) {
  let any = false;
  for (const wolf of manager.wolves) {
    if (wolf.state !== 'retreat') {
      wolf.state = 'retreat';
      wolf.stateTimer = 4.0;
      any = true;
    }
  }
  manager.waveCountForNight = 0;
  if (any) playSound(audio, 'dawn');
}

export function updateEnemies(world, player, manager, dt, audio, onDamagePlayer) {
  if (world.phase === 'night') {
    manager.spawnTimer -= dt;
    if (manager.spawnTimer <= 0) {
      spawnNightWave(world, manager);
      manager.spawnTimer = Math.max(2.1, 4.4 - world.day * 0.45);
    }
  } else if (world.phase === 'dusk' && manager.wolves.length === 0 && world.timeOfDay > 0.58) {
    // Early dusk scout wolf appears at edge so players see danger approaching before pitch night
    spawnNightWave(world, manager);
    playSound(audio, 'wolfGrowl');
  } else if (world.phase === 'dawn') {
    clearEnemiesAtDawn(world, manager, audio);
  }

  for (let i = manager.wolves.length - 1; i >= 0; i--) {
    const wolf = manager.wolves[i];
    if (wolf.hp <= 0) {
      manager.wolves.splice(i, 1);
      continue;
    }

    wolf.animPhase += dt * 10;
    if (wolf.hitFlash > 0) wolf.hitFlash = Math.max(0, wolf.hitFlash - dt);
    if (wolf.attackCooldown > 0) wolf.attackCooldown = Math.max(0, wolf.attackCooldown - dt);

    if (wolf.burningTimer > 0) {
      wolf.burningTimer -= dt;
      if (world.rng() < dt * 10) {
        spawnParticles(world, wolf.x, wolf.y - 3, '#ff922b', 1, 24, true);
      }
    }

    // Campfire flame pushback & Tier 3 ember ward
    if (world.campfire.fuel > 0) {
      const distFire = Math.hypot(wolf.x - world.campfire.x, wolf.y - world.campfire.y);
      if (world.campfire.tier >= 3 && distFire < 72 && wolf.state !== 'flee') {
        hitEnemy(world, wolf, 10, (wolf.x - world.campfire.x) * 2.2, (wolf.y - world.campfire.y) * 2.2, true, audio);
      } else if (distFire < 34) {
        const push = 95 * dt;
        wolf.x += ((wolf.x - world.campfire.x) / Math.max(1, distFire)) * push;
        wolf.y += ((wolf.y - world.campfire.y) / Math.max(1, distFire)) * push;
      }
    }

    const dxPlayer = player.x - wolf.x;
    const dyPlayer = player.y - wolf.y;
    const distPlayer = Math.hypot(dxPlayer, dyPlayer);
    const dxCamp = wolf.x - world.campfire.x;
    const dyCamp = wolf.y - world.campfire.y;
    const distCamp = Math.hypot(dxCamp, dyCamp);

    const lightScore = isPositionLit(world, wolf.x, wolf.y, player);
    let desiredVx = 0;
    let desiredVy = 0;

    if (wolf.state === 'retreat') {
      wolf.stateTimer -= dt;
      const len = Math.max(1, distCamp);
      desiredVx = (dxCamp / len) * wolf.speed * 1.25;
      desiredVy = (dyCamp / len) * wolf.speed * 1.25;
      if (wolf.stateTimer <= 0 || distCamp > 460) {
        manager.wolves.splice(i, 1);
        continue;
      }
    } else if (wolf.state === 'flee') {
      wolf.stateTimer -= dt;
      const len = Math.max(1, distPlayer);
      desiredVx = (-dxPlayer / len) * wolf.speed * 1.35;
      desiredVy = (-dyPlayer / len) * wolf.speed * 1.35;
      if (wolf.stateTimer <= 0) {
        wolf.state = 'stalk';
        wolf.stateTimer = 1.4;
      }
    } else if (wolf.state === 'stalk') {
      wolf.stateTimer -= dt;
      const safeBoundary = Math.max(76, world.campfire.radius * 0.78);
      if (distPlayer < 130 && lightScore < 0.42) {
        wolf.state = 'lunge';
        wolf.stateTimer = 1.1;
        playSound(audio, 'wolfGrowl');
      } else if (distCamp > safeBoundary + 28) {
        const len = Math.max(1, distCamp);
        desiredVx = (-dxCamp / len) * wolf.speed * 0.78;
        desiredVy = (-dyCamp / len) * wolf.speed * 0.78;
      } else {
        // Prowl around the outer edge of firelight
        const len = Math.max(1, distCamp);
        const tx = (-dyCamp / len) * wolf.orbitDir;
        const ty = (dxCamp / len) * wolf.orbitDir;
        desiredVx = tx * wolf.speed * 0.72;
        desiredVy = ty * wolf.speed * 0.72;
        if (wolf.stateTimer <= 0) {
          wolf.state = 'lunge';
          wolf.stateTimer = 1.15;
          playSound(audio, 'wolfGrowl');
        }
      }
    } else if (wolf.state === 'lunge') {
      wolf.stateTimer -= dt;
      const len = Math.max(1, distPlayer);
      const lightSlow = lightScore > 0.55 ? 0.62 : 1.08;
      desiredVx = (dxPlayer / len) * wolf.speed * lightSlow;
      desiredVy = (dyPlayer / len) * wolf.speed * lightSlow;
      if (wolf.stateTimer <= 0) {
        wolf.state = 'stalk';
        wolf.stateTimer = 1.3 + world.rng() * 0.9;
      }
    }

    wolf.vx = wolf.vx * Math.pow(0.08, dt) + desiredVx * (1 - Math.pow(0.08, dt));
    wolf.vy = wolf.vy * Math.pow(0.08, dt) + desiredVy * (1 - Math.pow(0.08, dt));
    wolf.x = Math.max(16, Math.min(world.width - 16, wolf.x + wolf.vx * dt));
    wolf.y = Math.max(16, Math.min(world.height - 16, wolf.y + wolf.vy * dt));
    if (Math.abs(wolf.vx) > 4) wolf.facingX = wolf.vx > 0 ? 1 : -1;

    // Check Wooden Spikes barrier collision
    for (const s of world.structures) {
      if (s.kind !== 'wooden_spikes' || s.hp <= 0) continue;
      const dSpike = Math.hypot(wolf.x - s.x, wolf.y - s.y);
      if (dSpike < wolf.radius + 11 && wolf.attackCooldown <= 0) {
        wolf.attackCooldown = 0.55;
        s.hp = Math.max(0, s.hp - 12);
        s.flash = 0.22;
        const bx = (wolf.x - s.x) / Math.max(1, dSpike);
        const by = (wolf.y - s.y) / Math.max(1, dSpike);
        hitEnemy(world, wolf, 18, bx * 145, by * 145, false, audio);
        spawnParticles(world, s.x, s.y, '#d4a373', 6, 48, false);
        playSound(audio, 'spikeHit');
        break;
      }
    }

    // Bite player on contact
    if (distPlayer < wolf.radius + player.radius + 3 && wolf.state !== 'flee' && wolf.state !== 'retreat' && wolf.attackCooldown <= 0) {
      wolf.attackCooldown = 0.85;
      if (onDamagePlayer) {
        onDamagePlayer(world, player, wolf.damage, wolf.x, wolf.y, audio);
      }
      wolf.state = 'stalk';
      wolf.stateTimer = 1.0;
    }
  }
}
