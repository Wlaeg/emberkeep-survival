// World generation, day-night rhythm, campfire sanctuary, resources, structures, and weather particles.

import { createWeatherState, getPlayerWeatherMods, getWeatherModifiers, rollDailyWeather } from './weather.js';
import { applyAshWastesBiome, getBiomeAt } from './biome.js';
import { createQuestState } from './quest.js';

export const WORLD_CONFIG = {
  cols: 64,
  rows: 48,
  tileSize: 24,
  dayDurationSec: 60,
  campTileX: 32,
  campTileY: 24,
  campfireBaseRadius: [0, 152, 206, 266],
  campfireBurnPerSec: [0, 0.70, 0.58, 0.48],
  standingTorchRadius: 102,
};

export function createSeededRng(seed) {
  let state = (seed >>> 0) || 1337;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createWorld(seed = 4219) {
  const rng = createSeededRng(seed);
  const { cols, rows, tileSize, campTileX, campTileY } = WORLD_CONFIG;
  const tiles = new Uint8Array(cols * rows);
  const tileDecor = new Uint8Array(cols * rows);

  // Tile IDs: 0=meadow grass, 1=lush moss, 2=dirt clearing, 3=stone path, 4=water
  const ponds = [
    { x: campTileX - 10, y: campTileY - 6, rx: 3.0, ry: 2.1 },
    { x: campTileX + 7.5, y: campTileY + 4.5, rx: 2.8, ry: 2.0 },
  ];

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const idx = y * cols + x;
      const distCamp = Math.hypot(x - campTileX, y - campTileY);
      const n = rng();
      let t = 0;
      if (distCamp < 4.3 + (n - 0.5) * 1.1) {
        t = 2;
      } else if (distCamp > 16 && n < 0.45) {
        t = 1;
      } else if (distCamp < 8 && n < 0.16) {
        t = 3;
      }
      for (const p of ponds) {
        const pd = Math.hypot((x - p.x) / p.rx, (y - p.y) / p.ry);
        if (pd < 0.92 + (n - 0.5) * 0.2) t = 4;
      }
      tiles[idx] = t;
      tileDecor[idx] = Math.floor(rng() * 16);
    }
  }

  const resources = [];
  let nextId = 1;
  const occupied = new Set([`${campTileX},${campTileY}`]);

  const tryPlaceResource = (tx, ty, kind) => {
    if (tx < 2 || ty < 2 || tx >= cols - 2 || ty >= rows - 2) return false;
    const key = `${tx},${ty}`;
    if (occupied.has(key)) return false;
    if (tiles[ty * cols + tx] === 4) return false;
    const dist = Math.hypot(tx - campTileX, ty - campTileY);
    if (dist < 2.6) return false;
    occupied.add(key);

    const maxHp = kind === 'obsidian'
      ? 5
      : (kind === 'rock' || kind === 'iron_ore')
        ? 4
        : (kind === 'tree' || kind === 'ember_node')
          ? 3
          : 2;
    resources.push({
      id: nextId++,
      kind,
      tx,
      ty,
      x: (tx + 0.5) * tileSize,
      y: (ty + 0.5) * tileSize,
      radius: kind === 'bush' ? 9 : 11,
      hp: maxHp,
      maxHp,
      depleted: false,
      regrowDays: 0,
      shake: 0,
    });
    return true;
  };

  // Guarantee accessible starter resources around the clearing
  const starterLayout = [
    [-4, -2, 'tree'], [4, -3, 'tree'], [-5, 3, 'tree'], [5, 2, 'tree'],
    [-3, 4, 'bush'], [3, -4, 'bush'], [-4, -4, 'bush'], [4, 4, 'bush'],
    [5, -1, 'rock'], [-5, -1, 'rock'], [1, 5, 'rock'], [-2, -5, 'rock'],
  ];
  for (const [dx, dy, kind] of starterLayout) {
    tryPlaceResource(campTileX + dx, campTileY + dy, kind);
  }

  // Scatter forest trees, berry thickets, and granite outcrops across the glade
  for (let i = 0; i < 360; i++) {
    const tx = 2 + Math.floor(rng() * (cols - 4));
    const ty = 2 + Math.floor(rng() * (rows - 4));
    const dist = Math.hypot(tx - campTileX, ty - campTileY);
    if (dist < 5.5) continue;
    const roll = rng();
    const kind = dist > 15
      ? (roll < 0.72 ? 'tree' : roll < 0.88 ? 'rock' : 'bush')
      : (roll < 0.48 ? 'tree' : roll < 0.76 ? 'bush' : 'rock');
    tryPlaceResource(tx, ty, kind);
  }

  const campfire = {
    tx: campTileX,
    ty: campTileY,
    x: (campTileX + 0.5) * tileSize,
    y: (campTileY + 0.5) * tileSize,
    fuel: 78,
    maxFuel: 100,
    tier: 1,
    radius: WORLD_CONFIG.campfireBaseRadius[1],
    emberTimer: 0,
  };

  const world = {
    seed,
    rng,
    cols,
    rows,
    tileSize,
    width: cols * tileSize,
    height: rows * tileSize,
    tiles,
    tileDecor,
    resources,
    structures: [],
    pickups: [],
    projectiles: [],
    particles: [],
    popups: [],
    waterRipples: [],
    rainDrops: [],
    campfire,
    day: 1,
    timeOfDay: 0.14,
    phase: 'day',
    darkness: 0,
    weather: createWeatherState(),
    quest: createQuestState(),
    merchant: {
      present: false,
      announcedDay: 0,
      leftDay: 0,
      x: (campTileX - 3 + 0.5) * tileSize,
      y: (campTileY - 2 + 0.5) * tileSize,
      radius: 10,
      bobPhase: 0,
      lineIndex: 0,
      lineTimer: 4.0,
    },
    threatBanner: { title: '', detail: '', timer: 0, maxTimer: 5.5 },
    weatherTimer: 0,
    nextEntityId: 1000,
    stats: {
      gatheredWood: 0,
      gatheredBerries: 0,
      gatheredStone: 0,
      gatheredPelts: 0,
      gatheredIron: 0,
      gatheredShards: 0,
      gatheredMushrooms: 0,
      gatheredObsidian: 0,
      tradesCompleted: 0,
      structuresBuilt: 0,
      wolvesRepelled: 0,
      wolvesSlain: 0,
      bossesSlain: 0,
    },
    gameOverReason: null,
  };

  applyAshWastesBiome(world, occupied, tryPlaceResource);
  return world;
}

export function isNearWater(world, x, y, range = 38) {
  const { tileSize, cols, rows, tiles } = world;
  const minTx = Math.max(0, Math.floor((x - range) / tileSize));
  const maxTx = Math.min(cols - 1, Math.floor((x + range) / tileSize));
  const minTy = Math.max(0, Math.floor((y - range) / tileSize));
  const maxTy = Math.min(rows - 1, Math.floor((y + range) / tileSize));
  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (tiles[ty * cols + tx] === 4) {
        const cx = (tx + 0.5) * tileSize;
        const cy = (ty + 0.5) * tileSize;
        if (Math.hypot(x - cx, y - cy) <= range) return true;
      }
    }
  }
  return false;
}

export function updateDayNightCycle(world, dt) {
  const prevPhase = world.phase;
  world.timeOfDay += dt / WORLD_CONFIG.dayDurationSec;

  if (world.timeOfDay >= 1) {
    world.timeOfDay -= 1;
    world.day += 1;
    rollDailyWeather(world);
    for (const node of world.resources) {
      if (node.depleted) {
        node.regrowDays -= 1;
        if (node.regrowDays <= 0) {
          node.depleted = false;
          node.hp = node.maxHp;
        }
      }
    }
    for (const s of world.structures) {
      if (s.kind === 'rain_collector' && s.hp > 0 && s.waterCharges < s.maxCharges) {
        s.waterCharges = Math.min(s.maxCharges, (s.waterCharges ?? 0) + 1);
      }
    }
  }

  const mods = getWeatherModifiers(world);
  const t = world.timeOfDay;
  if (t < 0.50) {
    world.phase = 'day';
    world.darkness = 0.03 + mods.extraDarkness * 0.45;
  } else if (t < 0.63) {
    world.phase = 'dusk';
    const k = (t - 0.50) / 0.13;
    world.darkness = 0.03 + k * 0.54 + mods.extraDarkness * 0.65;
  } else if (t < 0.93) {
    world.phase = 'night';
    const edgeIn = Math.min(1, (t - 0.63) / 0.06);
    const edgeOut = Math.min(1, (0.93 - t) / 0.04);
    world.darkness = Math.min(0.94, 0.57 + Math.min(edgeIn, edgeOut) * 0.28 + mods.extraDarkness);
  } else {
    world.phase = 'dawn';
    const k = (t - 0.93) / 0.07;
    world.darkness = 0.57 * (1 - k) + 0.03;
  }

  return prevPhase !== world.phase ? world.phase : null;
}

export function updateCampfire(world, dt, player = null) {
  const fire = world.campfire;
  if (fire.fuel <= 0) {
    fire.fuel = 0;
    fire.radius = 0;
    if (!world.gameOverReason) world.gameOverReason = 'fire_out';
    return;
  }

  const mods = getPlayerWeatherMods(world, player);
  const nightFactor = world.phase === 'night' ? 1.32 : world.phase === 'dusk' ? 1.12 : 0.85;
  const burnRate = WORLD_CONFIG.campfireBurnPerSec[fire.tier] * nightFactor * mods.fireBurnScale;
  fire.fuel = Math.max(0, fire.fuel - burnRate * dt);

  const ratio = Math.max(0.22, fire.fuel / fire.maxFuel);
  const targetRadius = WORLD_CONFIG.campfireBaseRadius[fire.tier] * (0.45 + 0.55 * Math.sqrt(ratio)) * mods.fireRadiusScale;
  fire.radius += (targetRadius - fire.radius) * Math.min(1, dt * 4);

  fire.emberTimer -= dt;
  if (fire.emberTimer <= 0) {
    fire.emberTimer = 0.14;
    const angle = world.rng() * Math.PI * 2;
    const dist = world.rng() * 7;
    world.particles.push({
      x: fire.x + Math.cos(angle) * dist,
      y: fire.y - 4 + Math.sin(angle) * dist * 0.5,
      vx: (world.rng() - 0.5) * 14,
      vy: -22 - world.rng() * 20,
      life: 0.75 + world.rng() * 0.45,
      maxLife: 1.2,
      size: 2,
      color: world.rng() < 0.5 ? '#ffbe4d' : '#ff6b2c',
      lit: true,
    });
  }

  if (fire.fuel <= 0 && !world.gameOverReason) {
    world.gameOverReason = 'fire_out';
  }
}

export function getLightSources(world, player = null) {
  const sources = [];
  if (world.campfire.fuel > 0) {
    sources.push({
      x: world.campfire.x,
      y: world.campfire.y,
      radius: world.campfire.radius,
      strength: 1.0,
    });
  }
  for (const s of world.structures) {
    if (s.kind === 'standing_torch' && s.hp > 0) {
      sources.push({
        x: s.x,
        y: s.y,
        radius: WORLD_CONFIG.standingTorchRadius,
        strength: 0.88,
      });
    } else if (s.kind === 'beacon' && s.hp > 0) {
      sources.push({
        x: s.x,
        y: s.y,
        radius: s.lit ? 260 : 38,
        strength: s.lit ? 1.0 : 0.55,
      });
    } else if (s.kind === 'watchtower' && s.hp > 0) {
      sources.push({
        x: s.x,
        y: s.y,
        radius: 68,
        strength: 0.65,
      });
    }
  }
  if (world.merchant && world.merchant.present) {
    sources.push({
      x: world.merchant.x,
      y: world.merchant.y,
      radius: 74,
      strength: 0.72,
    });
  }
  for (const r of world.resources) {
    if (!r.depleted && r.kind === 'cinder_mushroom') {
      sources.push({ x: r.x, y: r.y, radius: 26, strength: 0.35 });
    }
  }
  if (player && player.hp > 0) {
    const holdsTorch = player.activeSlot === 1 && player.inventory.torch > 0;
    const torchSwingActive = player.torchSwingTimer > 0;
    const radius = torchSwingActive ? 128 : player.hasLantern ? 124 : holdsTorch ? 82 : 34;
    sources.push({
      x: player.x,
      y: player.y,
      radius,
      strength: torchSwingActive || player.hasLantern || holdsTorch ? 0.92 : 0.45,
    });
  }
  return sources;
}

export function isPositionLit(world, x, y, player = null) {
  const lights = getLightSources(world, player);
  let best = 0;
  for (const light of lights) {
    const d = Math.hypot(x - light.x, y - light.y);
    if (d < light.radius) {
      const score = (1 - d / light.radius) * light.strength;
      if (score > best) best = score;
    }
  }
  return best;
}

export function spawnPickup(world, kind, x, y, amount = 1) {
  const angle = world.rng() * Math.PI * 2;
  const spd = 28 + world.rng() * 24;
  world.pickups.push({
    id: world.nextEntityId++,
    kind,
    amount,
    x,
    y,
    vx: Math.cos(angle) * spd,
    vy: Math.sin(angle) * spd,
    age: 0,
  });
}

export function addPopup(world, text, x, y, color = '#fff3c4') {
  world.popups.push({
    text,
    x,
    y,
    vy: -24,
    life: 1.05,
    maxLife: 1.05,
    color,
  });
}

export function spawnParticles(world, x, y, color, count = 8, speed = 55, lit = false) {
  for (let i = 0; i < count; i++) {
    const a = world.rng() * Math.PI * 2;
    const s = speed * (0.4 + world.rng() * 0.7);
    world.particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - 12,
      life: 0.35 + world.rng() * 0.35,
      maxLife: 0.7,
      size: world.rng() < 0.5 ? 2 : 3,
      color,
      lit,
    });
  }
}

const SOLID_KINDS = new Set(['workbench', 'beacon', 'watchtower', 'fence', 'storage_chest', 'rain_collector']);

export function isTileBlocked(world, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= world.cols || ty >= world.rows) return true;
  if (world.tiles[ty * world.cols + tx] === 4) return true;
  if (tx === world.campfire.tx && ty === world.campfire.ty) return true;
  for (const r of world.resources) {
    if (!r.depleted && r.tx === tx && r.ty === ty) return true;
  }
  for (const s of world.structures) {
    if (SOLID_KINDS.has(s.kind) && s.hp > 0 && s.tx === tx && s.ty === ty) return true;
  }
  return false;
}

const CHIP_COLS = {
  tree: '#7c5333', dead_tree: '#7c5333', iron_ore: '#748ffc', ember_node: '#ff7b29',
  cinder_mushroom: '#ff7b29', obsidian: '#9775fa', rock: '#9ba7b8', bush: '#d94854',
};

export function damageResourceNode(world, node, dmg = 1) {
  if (node.depleted) return null;
  node.hp -= dmg;
  node.shake = 0.22;
  const lit = node.kind === 'ember_node' || node.kind === 'cinder_mushroom';
  spawnParticles(world, node.x, node.y - 4, CHIP_COLS[node.kind] ?? '#d94854', 6, 48, lit);
  if (node.hp > 0) return { destroyed: false };

  node.depleted = true;
  node.regrowDays = (node.kind === 'bush' || node.kind === 'cinder_mushroom') ? 1 : 2;
  const x = node.x; const y = node.y;
  if (node.kind === 'tree') { spawnPickup(world, 'wood', x - 4, y + 2, 2); spawnPickup(world, 'wood', x + 5, y - 2, 2); }
  else if (node.kind === 'dead_tree') { spawnPickup(world, 'wood', x - 3, y + 2, 2); if (world.rng() < 0.35) spawnPickup(world, 'ember_shard', x + 4, y - 2, 1); }
  else if (node.kind === 'bush') spawnPickup(world, 'berries', x, y, 2);
  else if (node.kind === 'cinder_mushroom') spawnPickup(world, 'cinder_mushroom', x, y, 2);
  else if (node.kind === 'obsidian') { spawnPickup(world, 'obsidian', x - 2, y, 1); if (world.rng() < 0.5) spawnPickup(world, 'obsidian', x + 3, y + 2, 1); }
  else if (node.kind === 'iron_ore') { spawnPickup(world, 'iron', x - 3, y, 1); spawnPickup(world, 'iron', x + 4, y + 2, 1); }
  else if (node.kind === 'ember_node') { spawnPickup(world, 'ember_shard', x - 2, y, 1); spawnPickup(world, 'ember_shard', x + 3, y + 2, 1); }
  else { spawnPickup(world, 'stone', x - 3, y, 1); spawnPickup(world, 'stone', x + 4, y + 2, 2); }
  return { destroyed: true, kind: node.kind };
}

export function updateWorldEntities(world, dt, camera) {
  if (world.threatBanner.timer > 0) {
    world.threatBanner.timer = Math.max(0, world.threatBanner.timer - dt);
  }
  const mods = getWeatherModifiers(world);

  for (const r of world.resources) {
    if (r.shake > 0) r.shake = Math.max(0, r.shake - dt);
  }

  for (const s of world.structures) {
    if (s.kind === 'standing_torch' && s.hp > 0) {
      s.burnTimer = (s.burnTimer || 0) - dt;
      if (s.burnTimer <= 0) {
        s.burnTimer = 0.22;
        world.particles.push({
          x: s.x + (world.rng() - 0.5) * 4,
          y: s.y - 10,
          vx: (world.rng() - 0.5) * 8,
          vy: -16 - world.rng() * 12,
          life: 0.45,
          maxLife: 0.45,
          size: 2,
          color: world.rng() < 0.5 ? '#ffd166' : '#ff7b3b',
          lit: true,
        });
      }
      if (world.phase === 'night') {
        s.hp = Math.max(0, s.hp - 0.5 * mods.torchBurnScale * dt);
      }
    } else if (s.kind === 'beacon' && s.lit && s.hp > 0) {
      s.burnTimer = (s.burnTimer || 0) - dt;
      if (s.burnTimer <= 0) {
        s.burnTimer = 0.1;
        world.particles.push({
          x: s.x + (world.rng() - 0.5) * 8,
          y: s.y - 16,
          vx: (world.rng() - 0.5) * 16,
          vy: -28 - world.rng() * 20,
          life: 0.7,
          maxLife: 0.7,
          size: 2,
          color: world.rng() < 0.5 ? '#ffe066' : '#ff7b29',
          lit: true,
        });
      }
    } else if (s.kind === 'bear_trap') {
      if (s.rearmTimer > 0) {
        s.rearmTimer -= dt;
        if (s.rearmTimer <= 0 && s.usesLeft > 0) {
          s.armed = true;
        }
      }
      if (s.decayTimer > 0) {
        s.decayTimer -= dt;
        if (s.decayTimer <= 0) s.hp = 0;
      }
    } else if (s.kind === 'rain_collector' && s.hp > 0) {
      if (world.weather.kind === 'rain' && (s.waterCharges ?? 0) < (s.maxCharges ?? 3)) {
        s.fillTimer = (s.fillTimer ?? 10) - dt;
        if (s.fillTimer <= 0) {
          s.fillTimer = 10;
          s.waterCharges = Math.min(s.maxCharges ?? 3, (s.waterCharges ?? 0) + 1);
          spawnParticles(world, s.x, s.y - 6, '#74c0fc', 6, 30, false);
          addPopup(world, `Rain Collector ${s.waterCharges}/${s.maxCharges}`, s.x, s.y - 14, '#a5d8ff');
        }
      }
    } else if (s.kind === 'snare' && s.hp > 0) {
      s.catchTimer = (s.catchTimer ?? 25) - dt;
      if (s.catchTimer <= 0 && (s.usesLeft ?? 3) > 0) {
        s.usesLeft -= 1;
        s.catchTimer = 25;
        s.flash = 0.25;
        spawnPickup(world, 'berries', s.x + (world.rng() - 0.5) * 10, s.y + 4, 2);
        spawnParticles(world, s.x, s.y - 2, '#b2f2bb', 7, 36, false);
        addPopup(world, 'Snare caught prey! +2 Berry', s.x, s.y - 14, '#b2f2bb');
        if (s.usesLeft <= 0) s.hp = 0;
      }
    }
    if (s.flash > 0) s.flash = Math.max(0, s.flash - dt);
  }
  world.structures = world.structures.filter((s) => s.hp > 0);

  for (let i = world.pickups.length - 1; i >= 0; i--) {
    const p = world.pickups[i];
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.pow(0.05, dt);
    p.vy *= Math.pow(0.05, dt);
  }

  for (let i = world.particles.length - 1; i >= 0; i--) {
    const pt = world.particles[i];
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.life <= 0) world.particles.splice(i, 1);
  }

  for (let i = world.popups.length - 1; i >= 0; i--) {
    const pop = world.popups[i];
    pop.life -= dt;
    pop.y += pop.vy * dt;
    if (pop.life <= 0) world.popups.splice(i, 1);
  }

  // Ambient weather particles in view (day leaves/pollen, dusk mist, night ash/spores)
  world.weatherTimer -= dt;
  if (world.weatherTimer <= 0 && camera) {
    world.weatherTimer = world.phase === 'night' ? 0.16 : 0.24;
    const vx = camera.x + world.rng() * camera.viewW;
    const vy = camera.y + world.rng() * camera.viewH;
    if (getBiomeAt(world, vx, vy) === 'ash_wastes') {
      world.particles.push({
        x: vx,
        y: vy + 10,
        vx: (world.rng() - 0.5) * 14,
        vy: -16 - world.rng() * 14,
        life: 1.4,
        maxLife: 1.4,
        size: 2,
        color: world.rng() < 0.45 ? '#ff7b29' : '#9d95ad',
        lit: true,
      });
    } else if (world.phase === 'day') {
      world.particles.push({
        x: vx,
        y: vy - 20,
        vx: 10 + world.rng() * 14,
        vy: 14 + world.rng() * 10,
        life: 2.2,
        maxLife: 2.2,
        size: 2,
        color: world.rng() < 0.6 ? '#d9a441' : '#a7d16b',
        lit: false,
      });
    } else if (world.phase === 'night' || world.phase === 'dusk') {
      world.particles.push({
        x: vx,
        y: vy,
        vx: -18 - world.rng() * 16,
        vy: 6 + world.rng() * 8,
        life: 1.5,
        maxLife: 1.5,
        size: 2,
        color: world.phase === 'night' ? '#88a8ff' : '#e6b89c',
        lit: world.phase === 'night',
      });
    }
  }
}
