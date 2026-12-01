// Night threat spawning, Shadow Wolf/Alpha/Ember Bat/Fog Stalker AI, telegraphing, trap rooting, and pelt drops.

import { addPopup, isPositionLit, spawnParticles, spawnPickup } from './world.js';
import { getWeatherModifiers } from './weather.js';
import { playSound } from './audio.js';

export function createEnemyManager() {
  return {
    wolves: [],
    spawnTimer: 1.5,
    waveCountForNight: 0,
    bossSpawnedForNight: false,
  };
}

function createWolf(world, kind, x, y) {
  const specs = {
    shadow_wolf: { hp: 36, speed: 94, damage: 12, radius: 8, flying: false, ranged: false, isBoss: false, axeResist: 1.0, dropsPelt: 1 },
    ash_alpha: { hp: 68, speed: 82, damage: 18, radius: 10, flying: false, ranged: false, isBoss: false, axeResist: 1.0, dropsPelt: 1 },
    ember_bat: { hp: 20, speed: 134, damage: 8, radius: 7, flying: true, ranged: false, isBoss: false, axeResist: 1.0, dropsPelt: 0 },
    fog_stalker: { hp: 96, speed: 56, damage: 22, radius: 11, flying: false, ranged: false, isBoss: false, axeResist: 0.5, dropsPelt: 1 },
    ash_spitter: { hp: 42, speed: 74, damage: 10, radius: 9, flying: false, ranged: true, isBoss: false, axeResist: 1.5, dropsPelt: 1 },
    ash_lord: { hp: 240, speed: 68, damage: 26, radius: 15, flying: false, ranged: false, isBoss: true, axeResist: 1.0, dropsPelt: 3 },
  };
  const cfg = specs[kind] ?? specs.shadow_wolf;
  return {
    id: world.nextEntityId++,
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: cfg.radius,
    hp: cfg.hp,
    maxHp: cfg.hp,
    speed: cfg.speed,
    damage: cfg.damage,
    flying: cfg.flying,
    ranged: cfg.ranged,
    isBoss: cfg.isBoss,
    axeResist: cfg.axeResist,
    dropsPelt: cfg.dropsPelt,
    state: 'stalk', // 'stalk' | 'telegraph' | 'windup' | 'lunge' | 'flee' | 'retreat'
    stateTimer: 1.2 + world.rng() * 1.4,
    attackCooldown: 0,
    burningTimer: 0,
    rootedTimer: 0,
    hitFlash: 0,
    facingX: x < world.campfire.x ? 1 : -1,
    animPhase: world.rng() * 10,
    sinePhase: world.rng() * Math.PI * 2,
    orbitDir: world.rng() < 0.5 ? 1 : -1,
  };
}

export function spawnEnemyOfKind(world, manager, kind, x, y, audio = null) {
  const enemy = createWolf(world, kind, x, y);
  manager.wolves.push(enemy);
  if (kind === 'fog_stalker' && audio) playSound(audio, 'stalkerGroan');
  if (kind === 'ember_bat' && audio) playSound(audio, 'batScreech');
  if (kind === 'ash_lord' && audio) playSound(audio, 'bossRoar');
  return enemy;
}

export function spawnNightWave(world, manager, audio = null) {
  if (world.day === 5 && world.phase === 'night' && !manager.bossSpawnedForNight) {
    manager.bossSpawnedForNight = true;
    const bx = world.campfire.x + (world.rng() < 0.5 ? -210 : 210);
    const by = Math.max(48, world.campfire.y - 140);
    spawnEnemyOfKind(world, manager, 'ash_lord', bx, by, audio);
    addPopup(world, 'ASH CHIEFTAIN RISES!', world.campfire.x, world.campfire.y - 28, '#ff922b');
    return;
  }

  const targetMax = Math.min(12, 4 + world.day * 2);
  if (manager.wolves.length >= targetMax) return;

  const mods = getWeatherModifiers(world);
  const angle = world.phase === 'dusk' ? (0.4 + world.rng() * 1.9) : (world.rng() * Math.PI * 2);
  const baseDist = world.phase === 'dusk'
    ? Math.max(world.campfire.radius + 14, 162)
    : (Math.max(world.campfire.radius + 78, 220) + world.rng() * 55);
  const dist = baseDist * mods.spawnDistScale;
  const x = Math.max(24, Math.min(world.width - 24, world.campfire.x + Math.cos(angle) * dist));
  const y = Math.max(24, Math.min(world.height - 24, world.campfire.y + Math.sin(angle) * dist));

  let kind = 'shadow_wolf';
  const stalkersAlive = manager.wolves.filter((w) => w.kind === 'fog_stalker').length;
  const spittersAlive = manager.wolves.filter((w) => w.kind === 'ash_spitter').length;
  if (world.weather.kind === 'fog' && world.phase === 'night' && stalkersAlive < 2 && manager.waveCountForNight % 2 === 1) {
    kind = 'fog_stalker';
  } else if (world.day >= 3 && world.phase === 'night' && spittersAlive < 2 && world.rng() < 0.38) {
    kind = 'ash_spitter';
  } else if (world.day >= 2 && world.phase === 'night' && world.rng() < 0.42) {
    kind = 'ember_bat';
  } else {
    const alphaChance = world.day >= 2 ? Math.min(0.45, 0.18 + (world.day - 2) * 0.1) : 0.12;
    if (world.rng() < alphaChance && manager.waveCountForNight >= 2) kind = 'ash_alpha';
  }

  spawnEnemyOfKind(world, manager, kind, x, y, audio);
  manager.waveCountForNight += 1;
}

export function hitEnemy(world, wolf, damage, knockX, knockY, ignite, audio, damageType = 'axe', onKill = null) {
  if (wolf.hp <= 0) return;

  let actualDamage = damage;
  if (damageType === 'axe' && wolf.axeResist !== 1) {
    actualDamage = Math.max(1, Math.round(damage * wolf.axeResist));
    if (wolf.axeResist < 1) {
      addPopup(world, `-${actualDamage} RESIST`, wolf.x, wolf.y - 16, '#9be7d8');
      playSound(audio, 'resist');
    } else {
      addPopup(world, `-${actualDamage} CRIT!`, wolf.x, wolf.y - 16, '#ffe066');
    }
  } else if (ignite && wolf.kind === 'fog_stalker') {
    actualDamage += 8;
  }

  wolf.hp -= actualDamage;
  wolf.hitFlash = 0.22;
  if (wolf.rootedTimer <= 0) {
    const kScale = wolf.isBoss ? 0.35 : 1.0;
    wolf.vx += knockX * kScale;
    wolf.vy += knockY * kScale;
  }

  if (ignite) {
    wolf.burningTimer = 2.6;
    if (wolf.rootedTimer <= 0 && !wolf.isBoss) {
      wolf.state = 'flee';
      wolf.stateTimer = 3.0;
    }
    world.stats.wolvesRepelled += 1;
    addPopup(world, wolf.isBoss ? `-${actualDamage} BURN!` : 'REPELLED!', wolf.x, wolf.y - 16, '#ffd166');
    playSound(audio, 'wolfRepel');
  } else if (!(damageType === 'axe' && wolf.axeResist !== 1) && damageType !== 'trap') {
    addPopup(world, `-${actualDamage}`, wolf.x, wolf.y - 14, '#ffa8a8');
  }
  spawnParticles(world, wolf.x, wolf.y - 2, ignite ? '#ff922b' : '#b197fc', 7, 56, ignite);

  if (wolf.hp <= 0) {
    world.stats.wolvesSlain += 1;
    if (wolf.isBoss) world.stats.bossesSlain += 1;
    if (wolf.dropsPelt > 0) {
      for (let p = 0; p < wolf.dropsPelt; p++) {
        spawnPickup(world, 'pelt', wolf.x + (p - 1) * 6, wolf.y, 1);
      }
    }
    if (wolf.kind === 'ash_spitter' || wolf.isBoss) {
      spawnPickup(world, 'ember_shard', wolf.x, wolf.y + 4, 1);
    }
    spawnParticles(world, wolf.x, wolf.y, wolf.isBoss ? '#ff7b29' : '#5f3dc4', wolf.isBoss ? 24 : 14, 78, wolf.isBoss);
    const slayText = wolf.isBoss
      ? 'CHIEFTAIN SLAIN! +3 PELT'
      : wolf.kind === 'fog_stalker'
        ? 'Stalker Banished!'
        : wolf.kind === 'ember_bat'
          ? 'Bat Down!'
          : wolf.kind === 'ash_spitter'
            ? 'Spitter Down!'
            : 'Wolf Banished';
    addPopup(world, slayText, wolf.x, wolf.y - 18, wolf.isBoss ? '#ffe066' : '#d0bfff');
    playSound(audio, 'killHeavy');
    if (onKill) onKill(wolf);
  }
}

export function repelWolvesWithTorch(world, player, manager, aimAngle, audio, onKill = null) {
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
        hitEnemy(world, wolf, 18, nx * 210, ny * 210, true, audio, 'fire', onKill);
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
  manager.bossSpawnedForNight = false;
  if (any) playSound(audio, 'dawn');
}

export function updateProjectiles(world, player, dt, audio, onDamagePlayer) {
  for (let i = world.projectiles.length - 1; i >= 0; i--) {
    const proj = world.projectiles[i];
    proj.life -= dt;
    proj.x += proj.vx * dt;
    proj.y += proj.vy * dt;
    if (world.rng() < dt * 22) {
      spawnParticles(world, proj.x, proj.y, '#ff922b', 1, 18, true);
    }

    if (proj.life <= 0 || proj.x < 8 || proj.y < 8 || proj.x > world.width - 8 || proj.y > world.height - 8) {
      world.projectiles.splice(i, 1);
      continue;
    }

    if (Math.hypot(proj.x - player.x, proj.y - player.y) < proj.radius + player.radius) {
      if (onDamagePlayer) {
        onDamagePlayer(world, player, proj.damage, proj.x, proj.y, audio);
      }
      spawnParticles(world, proj.x, proj.y, '#ff6b2c', 8, 52, true);
      world.projectiles.splice(i, 1);
      continue;
    }

    let hitWall = false;
    for (const s of world.structures) {
      if (s.hp > 0 && (s.kind === 'wooden_spikes' || s.kind === 'workbench' || s.kind === 'beacon')) {
        if (Math.hypot(proj.x - s.x, proj.y - s.y) < proj.radius + 10) {
          s.hp = Math.max(0, s.hp - 6);
          s.flash = 0.2;
          spawnParticles(world, proj.x, proj.y, '#ff922b', 6, 40, true);
          hitWall = true;
          break;
        }
      }
    }
    if (hitWall) world.projectiles.splice(i, 1);
  }
}

export function updateEnemies(world, player, manager, dt, audio, onDamagePlayer, onKill = null) {
  if (world.phase === 'night') {
    manager.spawnTimer -= dt;
    if (manager.spawnTimer <= 0) {
      spawnNightWave(world, manager, audio);
      manager.spawnTimer = Math.max(2.0, 4.2 - world.day * 0.45);
    }
  } else if (world.phase === 'dusk' && manager.wolves.length === 0 && world.timeOfDay > 0.54) {
    // Early dusk scout wolf appears at firelight edge so danger reads before pitch night
    spawnNightWave(world, manager, audio);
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
    wolf.sinePhase += dt * 7.5;
    if (wolf.hitFlash > 0) wolf.hitFlash = Math.max(0, wolf.hitFlash - dt);
    if (wolf.attackCooldown > 0) wolf.attackCooldown = Math.max(0, wolf.attackCooldown - dt);

    if (wolf.burningTimer > 0) {
      wolf.burningTimer -= dt;
      if (world.rng() < dt * 10) {
        spawnParticles(world, wolf.x, wolf.y - 3, '#ff922b', 1, 24, true);
      }
    }

    if (wolf.rootedTimer > 0) {
      wolf.rootedTimer = Math.max(0, wolf.rootedTimer - dt);
      wolf.vx = 0;
      wolf.vy = 0;
      continue;
    }

    // Campfire flame pushback & Tier 3 ember ward
    if (world.campfire.fuel > 0) {
      const distFire = Math.hypot(wolf.x - world.campfire.x, wolf.y - world.campfire.y);
      if (world.campfire.tier >= 3 && distFire < 72 && wolf.state !== 'flee') {
        hitEnemy(world, wolf, 10, (wolf.x - world.campfire.x) * 2.2, (wolf.y - world.campfire.y) * 2.2, true, audio, 'fire', onKill);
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
    } else if (wolf.kind === 'ember_bat') {
      // Ember Bat swoops directly in a rapid sine-wave flight path
      const len = Math.max(1, distPlayer);
      const fx = dxPlayer / len;
      const fy = dyPlayer / len;
      const sway = Math.sin(wolf.sinePhase) * 0.72;
      desiredVx = (fx - fy * sway) * wolf.speed;
      desiredVy = (fy + fx * sway) * wolf.speed;
    } else if (wolf.ranged && wolf.state === 'windup') {
      wolf.stateTimer -= dt;
      desiredVx = 0;
      desiredVy = 0;
      wolf.facingX = dxPlayer >= 0 ? 1 : -1;
      if (wolf.stateTimer <= 0) {
        const len = Math.max(1, distPlayer);
        world.projectiles.push({
          id: world.nextEntityId++,
          kind: 'ember_bolt',
          x: wolf.x,
          y: wolf.y - 3,
          vx: (dxPlayer / len) * 190,
          vy: (dyPlayer / len) * 190,
          radius: 5,
          damage: 11,
          life: 2.2,
        });
        spawnParticles(world, wolf.x, wolf.y - 3, '#ff922b', 6, 45, true);
        playSound(audio, 'spit');
        wolf.state = 'stalk';
        wolf.stateTimer = 1.8 + world.rng() * 0.7;
      }
    } else if (wolf.ranged) {
      wolf.stateTimer -= dt;
      const len = Math.max(1, distPlayer);
      if (distPlayer < 95) {
        desiredVx = (-dxPlayer / len) * wolf.speed * 0.9;
        desiredVy = (-dyPlayer / len) * wolf.speed * 0.9;
      } else if (distPlayer > 158) {
        desiredVx = (dxPlayer / len) * wolf.speed;
        desiredVy = (dyPlayer / len) * wolf.speed;
      } else {
        desiredVx = (-dyPlayer / len) * wolf.orbitDir * wolf.speed * 0.55;
        desiredVy = (dxPlayer / len) * wolf.orbitDir * wolf.speed * 0.55;
      }
      if (wolf.stateTimer <= 0 && distPlayer <= 215) {
        wolf.state = 'windup';
        wolf.stateTimer = 0.55;
      }
    } else if (wolf.state === 'telegraph') {
      wolf.stateTimer -= dt;
      desiredVx = 0;
      desiredVy = 0;
      wolf.facingX = dxPlayer >= 0 ? 1 : -1;
      if (wolf.stateTimer <= 0) {
        wolf.state = 'lunge';
        wolf.stateTimer = wolf.isBoss ? 1.35 : 1.12;
      }
    } else if (wolf.state === 'stalk') {
      wolf.stateTimer -= dt;
      const safeBoundary = Math.max(76, world.campfire.radius * 0.78);
      if (distPlayer < 130 && (lightScore < 0.42 || wolf.isBoss)) {
        wolf.state = 'telegraph';
        wolf.stateTimer = wolf.isBoss ? 0.55 : 0.42;
        playSound(audio, wolf.isBoss ? 'bossRoar' : 'wolfGrowl');
      } else if (distCamp > safeBoundary + 28 || wolf.isBoss) {
        const len = Math.max(1, distCamp);
        desiredVx = wolf.isBoss ? (dxPlayer / Math.max(1, distPlayer)) * wolf.speed * 0.9 : (-dxCamp / len) * wolf.speed * 0.78;
        desiredVy = wolf.isBoss ? (dyPlayer / Math.max(1, distPlayer)) * wolf.speed * 0.9 : (-dyCamp / len) * wolf.speed * 0.78;
      } else {
        // Prowl around the outer edge of firelight
        const len = Math.max(1, distCamp);
        const tx = (-dyCamp / len) * wolf.orbitDir;
        const ty = (dxCamp / len) * wolf.orbitDir;
        desiredVx = tx * wolf.speed * 0.72;
        desiredVy = ty * wolf.speed * 0.72;
        if (wolf.stateTimer <= 0) {
          wolf.state = 'telegraph';
          wolf.stateTimer = 0.42;
          playSound(audio, 'wolfGrowl');
        }
      }
    } else if (wolf.state === 'lunge') {
      wolf.stateTimer -= dt;
      const len = Math.max(1, distPlayer);
      const lightSlow = lightScore > 0.55 ? 0.65 : 1.15;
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

    // Ground enemies collide with Wooden Spikes & Bear Traps (flying bats bypass them!)
    if (!wolf.flying) {
      for (const s of world.structures) {
        if (s.hp <= 0) continue;
        if (s.kind === 'bear_trap' && s.armed) {
          const dTrap = Math.hypot(wolf.x - s.x, wolf.y - s.y);
          if (dTrap < wolf.radius + 10) {
            s.armed = false;
            s.usesLeft -= 1;
            s.rearmTimer = s.usesLeft > 0 ? 5.0 : 0;
            s.decayTimer = s.usesLeft <= 0 ? 2.8 : 0;
            s.flash = 0.25;
            wolf.rootedTimer = 2.8;
            wolf.vx = 0;
            wolf.vy = 0;
            addPopup(world, 'TRAPPED! -34', wolf.x, wolf.y - 16, '#ffd166');
            spawnParticles(world, s.x, s.y, '#dee2e6', 10, 62, false);
            playSound(audio, 'trapSnap');
            hitEnemy(world, wolf, 34, 0, 0, false, audio, 'trap', onKill);
            break;
          }
        } else if (s.kind === 'wooden_spikes') {
          const dSpike = Math.hypot(wolf.x - s.x, wolf.y - s.y);
          if (dSpike < wolf.radius + 11 && wolf.attackCooldown <= 0) {
            wolf.attackCooldown = 0.55;
            s.hp = Math.max(0, s.hp - 12);
            s.flash = 0.22;
            const bx = (wolf.x - s.x) / Math.max(1, dSpike);
            const by = (wolf.y - s.y) / Math.max(1, dSpike);
            hitEnemy(world, wolf, 18, bx * 145, by * 145, false, audio, 'trap', onKill);
            spawnParticles(world, s.x, s.y, '#d4a373', 6, 48, false);
            playSound(audio, 'spikeHit');
            break;
          }
        }
      }
    }

    // Bite / strike player on contact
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
