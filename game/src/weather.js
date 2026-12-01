// Weather system (clear / rain / fog), survival & firelight modifiers, rain ripples, and nightly threat forecasts.

export const WEATHER_MODIFIERS = {
  clear: { label: 'CLEAR', fireRadiusScale: 1, fireBurnScale: 1, torchBurnScale: 1, thirstDrainScale: 1, extraDarkness: 0, spawnDistScale: 1 },
  rain: { label: 'RAIN', fireRadiusScale: 0.84, fireBurnScale: 1.38, torchBurnScale: 1.35, thirstDrainScale: 0.80, extraDarkness: 0.08, spawnDistScale: 0.94 },
  fog: { label: 'FOG', fireRadiusScale: 0.92, fireBurnScale: 1.05, torchBurnScale: 1, thirstDrainScale: 0.92, extraDarkness: 0.18, spawnDistScale: 0.72 },
};

export function createWeatherState() {
  return { kind: 'clear', fogPhase: 0, rainTimer: 0, rippleTimer: 0 };
}

export function rollDailyWeather(world) {
  if (world.day <= 2) world.weather.kind = 'clear';
  else if (world.day === 3) world.weather.kind = 'fog';
  else {
    const roll = world.rng();
    world.weather.kind = roll < 0.34 ? 'clear' : roll < 0.68 ? 'rain' : 'fog';
  }
  return world.weather.kind;
}

export function getWeatherModifiers(world) {
  return WEATHER_MODIFIERS[world.weather?.kind ?? 'clear'] ?? WEATHER_MODIFIERS.clear;
}

export function getPlayerWeatherMods(world, player) {
  const base = getWeatherModifiers(world);
  const kind = world.weather?.kind ?? 'clear';
  if (!player?.hasRainCloak) return { ...base, extraArmor: 0 };
  return {
    ...base,
    fireRadiusScale: kind === 'rain' ? 0.94 : base.fireRadiusScale,
    thirstDrainScale: kind === 'rain' ? base.thirstDrainScale * 0.5 : base.thirstDrainScale,
    extraArmor: (kind === 'rain' || kind === 'fog') ? 0.10 : 0,
  };
}

export function getNightThreatForecast(day, weatherKind) {
  if (day === 1) return { title: 'NIGHT 1/7 · SHADOW WOLVES PROWL', detail: 'KEEP FIRE LIT · SWEEP TORCH [SPACE] TO REPEL' };
  if (day === 5) return { title: 'NIGHT 5/7 · ASH CHIEFTAIN BOSS', detail: 'DODGE LUNGE · TORCH BURN · DROPS 2 OBSIDIAN' };
  if (day >= 7) return { title: `NIGHT ${day}/7 · FINAL SIEGE`, detail: 'ENDURE TILL DAWN — OR LIGHT THE BEACON!' };
  if (weatherKind === 'rain') return { title: `NIGHT ${day}/7 · RAIN, ASH SPITTERS & HOUNDS`, detail: 'RAIN COLLECTOR FILLS · RAIN CLOAK SHIELDS · LIGHT BEACON' };
  if (weatherKind === 'fog') return { title: `NIGHT ${day}/7 · FOG STALKERS & ASH WISPS`, detail: 'LANTERN BURNS WISPS 2x · TORCH REPELS STALKERS' };
  return {
    title: `NIGHT ${day}/7 · ${day >= 3 ? 'ASH SPITTERS & HOUND PACK' : 'HOUND PACK & EMBER BATS'}`,
    detail: day >= 3 ? 'FENCES BLOCK HOUNDS · CLOSE MELEE ON SPITTERS' : 'FAST BRAMBLE HOUNDS HUNT IN PACKS · BUILD SPIKES!',
  };
}

export function updateWeatherEffects(world, dt, camera) {
  const w = world.weather;
  if (!w) return;
  if (w.kind === 'fog') w.fogPhase += dt * 14;

  for (let i = world.waterRipples.length - 1; i >= 0; i--) {
    const rip = world.waterRipples[i];
    rip.life -= dt;
    rip.radius += dt * (rip.rain ? 12 : 6);
    if (rip.life <= 0) world.waterRipples.splice(i, 1);
  }

  if (w.kind === 'rain' && camera) {
    w.rainTimer -= dt;
    if (w.rainTimer <= 0) {
      w.rainTimer = 0.025;
      for (let i = 0; i < 4; i++) {
        world.rainDrops.push({
          x: camera.x + world.rng() * (camera.viewW + 40),
          y: camera.y - 12 + world.rng() * (camera.viewH * 0.48),
          vx: -58, vy: 245 + world.rng() * 45, life: 0.8 + world.rng() * 0.38, splash: false,
        });
      }
    }
    w.rippleTimer -= dt;
    if (w.rippleTimer <= 0) {
      w.rippleTimer = 0.12;
      const sx0 = Math.max(0, Math.floor(camera.x / world.tileSize));
      const ex1 = Math.min(world.cols - 1, Math.ceil((camera.x + camera.viewW) / world.tileSize));
      const sy0 = Math.max(0, Math.floor(camera.y / world.tileSize));
      const ey1 = Math.min(world.rows - 1, Math.ceil((camera.y + camera.viewH) / world.tileSize));
      for (let tries = 0; tries < 6; tries++) {
        const tx = sx0 + Math.floor(world.rng() * Math.max(1, ex1 - sx0 + 1));
        const ty = sy0 + Math.floor(world.rng() * Math.max(1, ey1 - sy0 + 1));
        if (world.tiles[ty * world.cols + tx] === 4) {
          world.waterRipples.push({ x: (tx + 0.2 + world.rng() * 0.6) * world.tileSize, y: (ty + 0.2 + world.rng() * 0.6) * world.tileSize, radius: 1.5, life: 0.68, maxLife: 0.68, rain: true });
          break;
        }
      }
    }
  }

  for (let i = world.rainDrops.length - 1; i >= 0; i--) {
    const drop = world.rainDrops[i];
    drop.life -= dt; drop.x += drop.vx * dt; drop.y += drop.vy * dt;
    if (drop.life <= 0) world.rainDrops.splice(i, 1);
  }
}
