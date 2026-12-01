// Night & biome threats (9 types), AI behaviors, Lantern counter, Fences, Traps, and drops.

import { addPopup, isPositionLit, spawnParticles, spawnPickup } from './world.js';
import { getWeatherModifiers } from './weather.js';
import { getBiomeAt } from './biome.js';
import { playSound } from './audio.js';

export function createEnemyManager() {
  return { wolves: [], spawnTimer: 1.5, crowTimer: 4.0, waveCountForNight: 0, bossSpawnedForNight: false };
}

const ENEMY_SPECS = {
  shadow_wolf: { hp: 36, speed: 94, damage: 12, radius: 8, axeResist: 1.0, dropsPelt: 1 },
  ash_alpha: { hp: 68, speed: 82, damage: 18, radius: 10, axeResist: 1.0, dropsPelt: 1 },
  ember_bat: { hp: 20, speed: 134, damage: 8, radius: 7, flying: true, axeResist: 1.0, dropsPelt: 0 },
  fog_stalker: { hp: 96, speed: 56, damage: 22, radius: 11, axeResist: 0.5, dropsPelt: 1 },
  ash_spitter: { hp: 42, speed: 74, damage: 10, radius: 9, ranged: true, axeResist: 1.5, dropsPelt: 1 },
  ash_lord: { hp: 240, speed: 68, damage: 26, radius: 15, isBoss: true, axeResist: 1.0, dropsPelt: 3 },
  cinder_crow: { hp: 28, speed: 116, damage: 10, radius: 8, flying: true, daytime: true, axeResist: 1.0, dropsPelt: 0 },
  bramble_hound: { hp: 24, speed: 124, damage: 9, radius: 7, axeResist: 1.0, dropsPelt: 0 },
  ash_wisp: { hp: 32, speed: 78, damage: 10, radius: 8, flying: true, ranged: true, weakToLantern: true, axeResist: 1.0, dropsPelt: 0 },
};

function createWolf(world, kind, x, y) {
  const c = ENEMY_SPECS[kind] ?? ENEMY_SPECS.shadow_wolf;
  return {
    id: world.nextEntityId++, kind, x, y, vx: 0, vy: 0, diveX: 0, diveY: 0,
    radius: c.radius, hp: c.hp, maxHp: c.hp, speed: c.speed, damage: c.damage,
    flying: Boolean(c.flying), ranged: Boolean(c.ranged), isBoss: Boolean(c.isBoss),
    daytime: Boolean(c.daytime), weakToLantern: Boolean(c.weakToLantern),
    axeResist: c.axeResist, dropsPelt: c.dropsPelt, state: 'stalk',
    stateTimer: 1.2 + world.rng() * 1.4, attackCooldown: 0, burningTimer: 0,
    slowTimer: 0, rootedTimer: 0, lanternBurnCd: 0, hitFlash: 0,
    facingX: x < world.campfire.x ? 1 : -1, animPhase: world.rng() * 10,
    sinePhase: world.rng() * Math.PI * 2, orbitDir: world.rng() < 0.5 ? 1 : -1,
  };
}

const SPAWN_SFX = { fog_stalker: 'stalkerGroan', ember_bat: 'batScreech', ash_lord: 'bossRoar', cinder_crow: 'crowScreech', ash_wisp: 'wispHum' };

export function spawnEnemyOfKind(world, manager, kind, x, y, audio = null) {
  const enemy = createWolf(world, kind, x, y);
  manager.wolves.push(enemy);
  if (SPAWN_SFX[kind] && audio) playSound(audio, SPAWN_SFX[kind]);
  return enemy;
}

export function spawnNightWave(world, manager, audio = null) {
  if (world.day === 5 && world.phase === 'night' && !manager.bossSpawnedForNight) {
    manager.bossSpawnedForNight = true;
    spawnEnemyOfKind(world, manager, 'ash_lord', world.campfire.x + (world.rng() < 0.5 ? -210 : 210), Math.max(48, world.campfire.y - 140), audio);
    addPopup(world, 'ASH CHIEFTAIN RISES!', world.campfire.x, world.campfire.y - 28, '#ff922b');
    return;
  }
  const targetMax = Math.min(14, 5 + world.day * 2);
  if (manager.wolves.length >= targetMax) return;

  const mods = getWeatherModifiers(world);
  const angle = world.phase === 'dusk' ? (0.4 + world.rng() * 1.9) : (world.rng() * Math.PI * 2);
  const dist = (world.phase === 'dusk' ? Math.max(world.campfire.radius + 14, 162) : (Math.max(world.campfire.radius + 78, 220) + world.rng() * 55)) * mods.spawnDistScale;
  const cx = (ang) => Math.max(24, Math.min(world.width - 24, world.campfire.x + Math.cos(ang) * dist));
  const cy = (ang) => Math.max(24, Math.min(world.height - 24, world.campfire.y + Math.sin(ang) * dist));

  const stalkers = manager.wolves.filter((w) => w.kind === 'fog_stalker').length;
  const spitters = manager.wolves.filter((w) => w.kind === 'ash_spitter').length;
  const wisps = manager.wolves.filter((w) => w.kind === 'ash_wisp').length;

  if (world.day >= 2 && world.phase === 'night' && world.rng() < 0.28 && manager.wolves.length <= targetMax - 2) {
    const hAng = 0.25 + world.rng() * (Math.PI - 0.5);
    const n = 2 + (world.rng() < 0.45 ? 1 : 0);
    for (let k = 0; k < n; k++) spawnEnemyOfKind(world, manager, 'bramble_hound', cx(hAng) + (k - 1) * 18, cy(hAng) + (k % 2) * 14, audio);
    manager.waveCountForNight += 1;
    return;
  }

  let kind = 'shadow_wolf';
  if (world.weather.kind === 'fog' && world.phase === 'night' && world.day >= 3 && wisps < 2 && (manager.waveCountForNight % 2 === 0 || stalkers >= 1)) kind = 'ash_wisp';
  else if (world.weather.kind === 'fog' && world.phase === 'night' && stalkers < 2 && manager.waveCountForNight % 2 === 1) kind = 'fog_stalker';
  else if (world.day >= 3 && world.phase === 'night' && spitters < 2 && world.rng() < 0.36) kind = 'ash_spitter';
  else if (world.day >= 2 && world.phase === 'night' && world.rng() < 0.38) kind = 'ember_bat';
  else if (manager.waveCountForNight >= 2 && world.rng() < (world.day >= 2 ? Math.min(0.45, 0.18 + (world.day - 2) * 0.1) : 0.12)) kind = 'ash_alpha';

  spawnEnemyOfKind(world, manager, kind, cx(angle), cy(angle), audio);
  manager.waveCountForNight += 1;
}

const SLAY_LABELS = {
  fog_stalker: 'Stalker Banished!', ember_bat: 'Bat Down!', ash_spitter: 'Spitter Down!',
  cinder_crow: 'Cinder Crow Down!', bramble_hound: 'Hound Banished!', ash_wisp: 'Wisp Dispersed!',
};

export function hitEnemy(world, wolf, damage, knockX, knockY, ignite, audio, damageType = 'axe', onKill = null) {
  if (wolf.hp <= 0) return;
  let actualDamage = damage;
  if (wolf.weakToLantern && (damageType === 'fire' || damageType === 'lantern')) actualDamage = Math.round(damage * 2);
  else if (damageType === 'axe' && wolf.axeResist !== 1) {
    actualDamage = Math.max(1, Math.round(damage * wolf.axeResist));
    addPopup(world, wolf.axeResist < 1 ? `-${actualDamage} RESIST` : `-${actualDamage} CRIT!`, wolf.x, wolf.y - 16, wolf.axeResist < 1 ? '#9be7d8' : '#ffe066');
    if (wolf.axeResist < 1) playSound(audio, 'resist');
  } else if (ignite && wolf.kind === 'fog_stalker') actualDamage += 8;

  wolf.hp -= actualDamage;
  wolf.hitFlash = 0.22;
  if (wolf.rootedTimer <= 0) {
    const ks = wolf.isBoss ? 0.35 : 1.0;
    wolf.vx += knockX * ks; wolf.vy += knockY * ks;
  }

  if (ignite) {
    wolf.burningTimer = 2.6;
    if (wolf.rootedTimer <= 0 && !wolf.isBoss) { wolf.state = 'flee'; wolf.stateTimer = 3.0; }
    world.stats.wolvesRepelled += 1;
    addPopup(world, wolf.isBoss ? `-${actualDamage} BURN!` : 'REPELLED!', wolf.x, wolf.y - 16, '#ffd166');
    playSound(audio, 'wolfRepel');
  } else if (!(damageType === 'axe' && wolf.axeResist !== 1) && damageType !== 'trap' && damageType !== 'lantern') {
    addPopup(world, `-${actualDamage}`, wolf.x, wolf.y - 14, '#ffa8a8');
  }
  spawnParticles(world, wolf.x, wolf.y - 2, ignite ? '#ff922b' : '#b197fc', 7, 56, ignite);

  if (wolf.hp <= 0) {
    world.stats.wolvesSlain += 1;
    if (wolf.isBoss) world.stats.bossesSlain += 1;
    for (let p = 0; p < wolf.dropsPelt; p++) spawnPickup(world, 'pelt', wolf.x + (p - 1) * 6, wolf.y, 1);
    if (wolf.isBoss) {
      spawnPickup(world, 'ember_shard', wolf.x, wolf.y + 4, 1);
      spawnPickup(world, 'obsidian', wolf.x - 5, wolf.y - 2, 1);
      spawnPickup(world, 'obsidian', wolf.x + 5, wolf.y - 2, 1);
    } else if (wolf.kind === 'ash_spitter' || wolf.kind === 'ash_wisp') spawnPickup(world, 'ember_shard', wolf.x, wolf.y + 4, 1);
    else if (wolf.kind === 'cinder_crow') spawnPickup(world, world.rng() < 0.65 ? 'cinder_mushroom' : 'ember_shard', wolf.x, wolf.y + 2, 1);
    else if (wolf.kind === 'bramble_hound') spawnPickup(world, world.rng() < 0.45 ? 'pelt' : 'wood', wolf.x, wolf.y + 2, 1);

    spawnParticles(world, wolf.x, wolf.y, wolf.isBoss ? '#ff7b29' : '#5f3dc4', wolf.isBoss ? 24 : 14, 78, wolf.isBoss);
    addPopup(world, wolf.isBoss ? 'CHIEFTAIN SLAIN! +3 PELT +2 OBS' : (SLAY_LABELS[wolf.kind] ?? 'Wolf Banished'), wolf.x, wolf.y - 18, wolf.isBoss ? '#ffe066' : '#d0bfff');
    playSound(audio, 'killHeavy');
    if (onKill) onKill(wolf);
  }
}

export function repelWolvesWithTorch(world, player, manager, aimAngle, audio, onKill = null) {
  let repelled = 0;
  for (const w of manager.wolves) {
    if (w.hp <= 0) continue;
    const dx = w.x - player.x; const dy = w.y - player.y; const dist = Math.hypot(dx, dy);
    if (dist <= 98) {
      const diff = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - aimAngle), Math.cos(Math.atan2(dy, dx) - aimAngle)));
      if (diff <= 1.15 || dist < 30) {
        hitEnemy(world, w, 18, (dx / Math.max(1, dist)) * 210, (dy / Math.max(1, dist)) * 210, true, audio, 'fire', onKill);
        repelled += 1;
      }
    }
  }
  return repelled;
}

export function clearEnemiesAtDawn(world, manager, audio) {
  let any = false;
  for (const w of manager.wolves) {
    if (!w.daytime && w.state !== 'retreat') { w.state = 'retreat'; w.stateTimer = 4.0; any = true; }
  }
  manager.waveCountForNight = 0; manager.bossSpawnedForNight = false;
  if (any) playSound(audio, 'dawn');
}

const PROJ_BLOCKS = new Set(['wooden_spikes', 'spikes_mk2', 'workbench', 'beacon', 'fence', 'watchtower', 'storage_chest', 'rain_collector']);

export function updateProjectiles(world, player, dt, audio, onDamagePlayer) {
  for (let i = world.projectiles.length - 1; i >= 0; i--) {
    const p = world.projectiles[i];
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (world.rng() < dt * 22) spawnParticles(world, p.x, p.y, '#ff922b', 1, 18, true);
    if (p.life <= 0 || p.x < 8 || p.y < 8 || p.x > world.width - 8 || p.y > world.height - 8) { world.projectiles.splice(i, 1); continue; }
    if (Math.hypot(p.x - player.x, p.y - player.y) < p.radius + player.radius) {
      if (onDamagePlayer) onDamagePlayer(world, player, p.damage, p.x, p.y, audio);
      spawnParticles(world, p.x, p.y, '#ff6b2c', 8, 52, true); world.projectiles.splice(i, 1); continue;
    }
    const wall = world.structures.find((s) => s.hp > 0 && PROJ_BLOCKS.has(s.kind) && Math.hypot(p.x - s.x, p.y - s.y) < p.radius + 11);
    if (wall) { wall.hp = Math.max(0, wall.hp - 6); wall.flash = 0.2; spawnParticles(world, p.x, p.y, '#ff922b', 6, 40, true); world.projectiles.splice(i, 1); }
  }
}

export function updateEnemies(world, player, manager, dt, audio, onDamagePlayer, onKill = null) {
  if (world.phase === 'night') {
    manager.spawnTimer -= dt;
    if (manager.spawnTimer <= 0) { spawnNightWave(world, manager, audio); manager.spawnTimer = Math.max(2.0, 4.2 - world.day * 0.45); }
  } else if (world.phase === 'dusk' && manager.wolves.length === 0 && world.timeOfDay > 0.54) {
    spawnNightWave(world, manager, audio); playSound(audio, 'wolfGrowl');
  } else if (world.phase === 'dawn') clearEnemiesAtDawn(world, manager, audio);

  if ((world.phase === 'day' || world.phase === 'dusk') && getBiomeAt(world, player.x, player.y) !== 'forest') {
    manager.crowTimer = (manager.crowTimer ?? 4.0) - dt;
    if (manager.crowTimer <= 0 && manager.wolves.filter((w) => w.kind === 'cinder_crow').length < 2) {
      manager.crowTimer = 6.5; const ang = world.rng() * Math.PI * 2;
      spawnEnemyOfKind(world, manager, 'cinder_crow', Math.max(24, Math.min(world.width - 24, player.x + Math.cos(ang) * 165)), Math.max(24, Math.min(15 * world.tileSize, player.y + Math.sin(ang) * 90 - 45)), audio);
    }
  }

  for (let i = manager.wolves.length - 1; i >= 0; i--) {
    const w = manager.wolves[i];
    if (w.hp <= 0) { manager.wolves.splice(i, 1); continue; }
    w.animPhase += dt * 10; w.sinePhase += dt * 7.5;
    for (const k of ['hitFlash', 'attackCooldown', 'slowTimer', 'lanternBurnCd']) if (w[k] > 0) w[k] = Math.max(0, w[k] - dt);
    if (w.burningTimer > 0) { w.burningTimer -= dt; if (world.rng() < dt * 10) spawnParticles(world, w.x, w.y - 3, '#ff922b', 1, 24, true); }
    if (w.rootedTimer > 0) { w.rootedTimer = Math.max(0, w.rootedTimer - dt); w.vx = 0; w.vy = 0; continue; }

    if (world.campfire.fuel > 0) {
      const df = Math.hypot(w.x - world.campfire.x, w.y - world.campfire.y);
      if (world.campfire.tier >= 3 && df < 72 && w.state !== 'flee') hitEnemy(world, w, 10, (w.x - world.campfire.x) * 2.2, (w.y - world.campfire.y) * 2.2, true, audio, 'fire', onKill);
      else if (df < 34) { w.x += ((w.x - world.campfire.x) / Math.max(1, df)) * 95 * dt; w.y += ((w.y - world.campfire.y) / Math.max(1, df)) * 95 * dt; }
    }

    const dxP = player.x - w.x; const dyP = player.y - w.y; const dP = Math.hypot(dxP, dyP);
    const dxC = w.x - world.campfire.x; const dyC = w.y - world.campfire.y; const dC = Math.hypot(dxC, dyC);

    if (w.weakToLantern && player.hasLantern && dP <= 124 && w.hp > 0 && w.lanternBurnCd <= 0) {
      w.lanternBurnCd = 0.45;
      hitEnemy(world, w, 6, (-dxP / Math.max(1, dP)) * 90, (-dyP / Math.max(1, dP)) * 90, false, audio, 'lantern', onKill);
      addPopup(world, 'LANTERN BURN!', w.x, w.y - 18, '#ffe066');
      if (w.hp <= 0) { manager.wolves.splice(i, 1); continue; }
    }

    const light = isPositionLit(world, w.x, w.y, player);
    const spd = w.speed * (w.slowTimer > 0 ? 0.5 : 1.0);
    let vx = 0; let vy = 0;

    if (w.state === 'retreat') {
      w.stateTimer -= dt; vx = (dxC / Math.max(1, dC)) * spd * 1.25; vy = (dyC / Math.max(1, dC)) * spd * 1.25;
      if (w.stateTimer <= 0 || dC > 460) { manager.wolves.splice(i, 1); continue; }
    } else if (w.state === 'flee') {
      w.stateTimer -= dt; vx = (-dxP / Math.max(1, dP)) * spd * 1.35; vy = (-dyP / Math.max(1, dP)) * spd * 1.35;
      if (w.stateTimer <= 0) { w.state = 'stalk'; w.stateTimer = 1.4; }
    } else if (w.kind === 'cinder_crow') {
      if (w.state === 'dive') {
        w.stateTimer -= dt; vx = w.diveX * 195; vy = w.diveY * 195;
        if (w.stateTimer <= 0) { w.state = 'stalk'; w.stateTimer = 1.6 + world.rng() * 0.8; }
      } else if (w.state === 'telegraph') {
        w.stateTimer -= dt; w.facingX = dxP >= 0 ? 1 : -1;
        if (w.stateTimer <= 0) { const l = Math.max(1, dP); w.diveX = dxP / l; w.diveY = dyP / l; w.state = 'dive'; w.stateTimer = 0.65; }
      } else {
        w.stateTimer -= dt; const l = Math.max(1, dP);
        if (w.y > 20 * world.tileSize) vy = -spd;
        else if (dP > 115) { vx = (dxP / l) * spd; vy = (dyP / l) * spd; }
        else { vx = (-dyP / l) * w.orbitDir * spd * 0.9; vy = (dxP / l) * w.orbitDir * spd * 0.9; }
        if (w.stateTimer <= 0 && dP <= 135 && getBiomeAt(world, player.x, player.y) !== 'forest') {
          w.state = 'telegraph'; w.stateTimer = 0.40; playSound(audio, 'crowScreech');
        }
      }
    } else if (w.kind === 'ember_bat') {
      const l = Math.max(1, dP); const sw = Math.sin(w.sinePhase) * 0.72;
      vx = (dxP / l - (dyP / l) * sw) * spd; vy = (dyP / l + (dxP / l) * sw) * spd;
    } else if (w.ranged && w.state === 'windup') {
      w.stateTimer -= dt; w.facingX = dxP >= 0 ? 1 : -1;
      if (w.stateTimer <= 0) {
        const l = Math.max(1, dP);
        world.projectiles.push({ id: world.nextEntityId++, kind: 'ember_bolt', x: w.x, y: w.y - 3, vx: (dxP / l) * 190, vy: (dyP / l) * 190, radius: 5, damage: w.kind === 'ash_wisp' ? 10 : 11, life: 2.2 });
        spawnParticles(world, w.x, w.y - 3, '#ff922b', 6, 45, true);
        playSound(audio, w.kind === 'ash_wisp' ? 'wispHum' : 'spit');
        w.state = 'stalk'; w.stateTimer = 1.8 + world.rng() * 0.7;
      }
    } else if (w.ranged) {
      w.stateTimer -= dt; const l = Math.max(1, dP);
      const minR = w.kind === 'ash_wisp' ? 110 : 95; const maxR = w.kind === 'ash_wisp' ? 175 : 158;
      if (dP < minR) { vx = (-dxP / l) * spd * 0.9; vy = (-dyP / l) * spd * 0.9; }
      else if (dP > maxR) { vx = (dxP / l) * spd; vy = (dyP / l) * spd; }
      else { vx = (-dyP / l) * w.orbitDir * spd * 0.55; vy = (dxP / l) * w.orbitDir * spd * 0.55; }
      if (w.stateTimer <= 0 && dP <= 215) { w.state = 'windup'; w.stateTimer = 0.55; }
    } else if (w.state === 'telegraph') {
      w.stateTimer -= dt; w.facingX = dxP >= 0 ? 1 : -1;
      if (w.stateTimer <= 0) { w.state = 'lunge'; w.stateTimer = w.isBoss ? 1.35 : 1.12; }
    } else if (w.state === 'stalk') {
      w.stateTimer -= dt; const safeB = Math.max(76, world.campfire.radius * 0.78);
      if (dP < 130 && (light < 0.42 || w.isBoss || w.kind === 'bramble_hound')) {
        w.state = 'telegraph'; w.stateTimer = w.isBoss ? 0.55 : w.kind === 'bramble_hound' ? 0.28 : 0.42;
        playSound(audio, w.isBoss ? 'bossRoar' : 'wolfGrowl');
      } else if (dC > safeB + 28 || w.isBoss) {
        const l = Math.max(1, w.isBoss ? dP : dC);
        vx = (w.isBoss ? dxP : -dxC) / l * spd * (w.isBoss ? 0.9 : 0.78);
        vy = (w.isBoss ? dyP : -dyC) / l * spd * (w.isBoss ? 0.9 : 0.78);
      } else {
        const l = Math.max(1, dC); vx = (-dyC / l) * w.orbitDir * spd * 0.72; vy = (dxC / l) * w.orbitDir * spd * 0.72;
        if (w.stateTimer <= 0) { w.state = 'telegraph'; w.stateTimer = w.kind === 'bramble_hound' ? 0.28 : 0.42; playSound(audio, 'wolfGrowl'); }
      }
    } else if (w.state === 'lunge') {
      w.stateTimer -= dt; const l = Math.max(1, dP); const ls = light > 0.55 ? 0.65 : 1.15;
      vx = (dxP / l) * spd * ls; vy = (dyP / l) * spd * ls;
      if (w.stateTimer <= 0) { w.state = 'stalk'; w.stateTimer = 1.3 + world.rng() * 0.9; }
    }

    const blend = Math.pow(0.08, dt);
    w.vx = w.vx * blend + vx * (1 - blend); w.vy = w.vy * blend + vy * (1 - blend);
    w.x = Math.max(16, Math.min(world.width - 16, w.x + w.vx * dt));
    w.y = Math.max(16, Math.min(world.height - 16, w.y + w.vy * dt));
    if (Math.abs(w.vx) > 4) w.facingX = w.vx > 0 ? 1 : -1;

    if (!w.flying) {
      for (const s of world.structures) {
        if (s.hp <= 0) continue;
        const dS = Math.hypot(w.x - s.x, w.y - s.y);
        if (s.kind === 'fence' && dS < w.radius + 12) {
          w.x = s.x + ((w.x - s.x) / Math.max(1, dS)) * (w.radius + 12);
          w.y = s.y + ((w.y - s.y) / Math.max(1, dS)) * (w.radius + 12);
          if (w.attackCooldown <= 0) { w.attackCooldown = 0.7; s.hp = Math.max(0, s.hp - 12); s.flash = 0.22; spawnParticles(world, s.x, s.y, '#c99b63', 5, 36, false); playSound(audio, 'fenceHit'); }
        } else if (s.kind === 'bear_trap' && s.armed && dS < w.radius + 10) {
          s.armed = false; s.usesLeft -= 1; s.rearmTimer = s.usesLeft > 0 ? 5.0 : 0; s.decayTimer = s.usesLeft <= 0 ? 2.8 : 0; s.flash = 0.25;
          w.rootedTimer = 2.8; w.vx = 0; w.vy = 0;
          addPopup(world, 'TRAPPED! -34', w.x, w.y - 16, '#ffd166'); spawnParticles(world, s.x, s.y, '#dee2e6', 10, 62, false); playSound(audio, 'trapSnap');
          hitEnemy(world, w, 34, 0, 0, false, audio, 'trap', onKill); break;
        } else if ((s.kind === 'wooden_spikes' || s.kind === 'spikes_mk2') && dS < w.radius + 11 && w.attackCooldown <= 0) {
          const mk2 = s.kind === 'spikes_mk2'; w.attackCooldown = 0.55; s.hp = Math.max(0, s.hp - (mk2 ? 8 : 12)); s.flash = 0.22;
          if (mk2) w.slowTimer = 1.4;
          hitEnemy(world, w, mk2 ? 32 : 18, ((w.x - s.x) / Math.max(1, dS)) * 145, ((w.y - s.y) / Math.max(1, dS)) * 145, false, audio, 'trap', onKill);
          spawnParticles(world, s.x, s.y, mk2 ? '#a5d8ff' : '#d4a373', 6, 48, false); playSound(audio, 'spikeHit'); break;
        }
      }
    }
    if (dP < w.radius + player.radius + 3 && w.state !== 'flee' && w.state !== 'retreat' && w.attackCooldown <= 0) {
      w.attackCooldown = 0.85; if (onDamagePlayer) onDamagePlayer(world, player, w.damage, w.x, w.y, audio);
      w.state = 'stalk'; w.stateTimer = 1.0;
    }
  }
}
