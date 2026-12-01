// Weather system (clear / rain / fog), survival & firelight modifiers, rain ripples, and nightly threat forecasts.

export const WEATHER_MODIFIERS = {
  clear: {
    label: 'CLEAR',
    fireRadiusScale: 1.0,
    fireBurnScale: 1.0,
    torchBurnScale: 1.0,
    thirstDrainScale: 1.0,
    extraDarkness: 0,
    spawnDistScale: 1.0,
  },
  rain: {
    label: 'RAIN',
    fireRadiusScale: 0.84,
    fireBurnScale: 1.38,
    torchBurnScale: 1.35,
    thirstDrainScale: 0.80,
    extraDarkness: 0.08,
    spawnDistScale: 0.94,
  },
  fog: {
    label: 'FOG',
    fireRadiusScale: 0.92,
    fireBurnScale: 1.05,
    torchBurnScale: 1.0,
    thirstDrainScale: 0.92,
    extraDarkness: 0.18,
    spawnDistScale: 0.72,
  },
};

export function createWeatherState() {
  return {
    kind: 'clear',
    fogPhase: 0,
    rainTimer: 0,
    rippleTimer: 0,
  };
}

export function rollDailyWeather(world) {
  if (world.day === 1 || world.day === 2) {
    world.weather.kind = 'clear';
  } else if (world.day === 3) {
    world.weather.kind = 'fog';
  } else {
    const roll = world.rng();
    world.weather.kind = roll < 0.34 ? 'clear' : roll < 0.68 ? 'rain' : 'fog';
  }
  return world.weather.kind;
}

export function getWeatherModifiers(world) {
  const kind = world.weather?.kind ?? 'clear';
  return WEATHER_MODIFIERS[kind] ?? WEATHER_MODIFIERS.clear;
}

export function getPlayerWeatherMods(world, player) {
  const base = getWeatherModifiers(world);
  const kind = world.weather?.kind ?? 'clear';
  if (!player || !player.hasRainCloak) {
    return { ...base, extraArmor: 0 };
  }
  return {
    ...base,
    fireRadiusScale: kind === 'rain' ? 0.94 : base.fireRadiusScale,
    thirstDrainScale: kind === 'rain' ? base.thirstDrainScale * 0.5 : base.thirstDrainScale,
    extraArmor: (kind === 'rain' || kind === 'fog') ? 0.10 : 0,
  };
}

export function getNightThreatForecast(day, weatherKind) {
  if (day === 1) {
    return {
      title: 'NIGHT 1/7 · SHADOW WOLVES PROWL',
      detail: 'Feed the fire · Watch Cinder Crows in Ash Wastes!',
    };
  }
  if (day === 5) {
    return {
      title: 'NIGHT 5/7 · ASH CHIEFTAIN BOSS APPROACHES!',
      detail: 'Drops 3 Pelts & 2 Obsidian! Watch Bramble Hounds & Spitters!',
    };
  }
  if (day >= 7) {
    return {
      title: `NIGHT ${day}/7 · FINAL SIEGE · LIGHT THE BEACON!`,
      detail: 'Endure till dawn or fuel & ignite the Beacon to win!',
    };
  }
  if (weatherKind === 'rain') {
    return {
      title: `NIGHT ${day}/7 · RAIN, BATS & BRAMBLE HOUNDS`,
      detail: 'Rain Collector fills · Rain Cloak shields fire & thirst!',
    };
  }
  if (weatherKind === 'fog') {
    return {
      title: `NIGHT ${day}/7 · FOG STALKERS & ASH WISPS`,
      detail: 'Lantern burns Ash Wisps 2x · Torch repels Fog Stalkers!',
    };
  }
  return {
    title: `NIGHT ${day}/7 · ${day >= 3 ? 'ASH SPITTERS & HOUND PACK' : 'HOUND PACK & EMBER BATS'}`,
    detail: day >= 3
      ? 'Use Fences to funnel hounds · Close in on Ash Spitters!'
      : 'Fast Bramble Hounds hunt in packs · Build Fences & Spikes!',
  };
}

export function updateWeatherEffects(world, dt, camera) {
  const w = world.weather;
  if (!w) return;

  if (w.kind === 'fog') {
    w.fogPhase += dt * 14;
  }

  // Tick expanding water ripples (always active, faster during rain)
  for (let i = world.waterRipples.length - 1; i >= 0; i--) {
    const rip = world.waterRipples[i];
    rip.life -= dt;
    rip.radius += dt * (rip.rain ? 11 : 6);
    if (rip.life <= 0) world.waterRipples.splice(i, 1);
  }

  // Update rain drops & pond rain ripples
  if (w.kind === 'rain' && camera) {
    w.rainTimer -= dt;
    if (w.rainTimer <= 0) {
      w.rainTimer = 0.025;
      for (let i = 0; i < 3; i++) {
        world.rainDrops.push({
          x: camera.x + world.rng() * (camera.viewW + 40),
          y: camera.y - 12 + world.rng() * (camera.viewH * 0.45),
          vx: -54,
          vy: 235 + world.rng() * 45,
          life: 0.72 + world.rng() * 0.35,
          splash: false,
        });
      }
    }

    w.rippleTimer -= dt;
    if (w.rippleTimer <= 0) {
      w.rippleTimer = 0.14;
      const startTx = Math.max(0, Math.floor(camera.x / world.tileSize));
      const endTx = Math.min(world.cols - 1, Math.ceil((camera.x + camera.viewW) / world.tileSize));
      const startTy = Math.max(0, Math.floor(camera.y / world.tileSize));
      const endTy = Math.min(world.rows - 1, Math.ceil((camera.y + camera.viewH) / world.tileSize));
      for (let tries = 0; tries < 6; tries++) {
        const tx = startTx + Math.floor(world.rng() * Math.max(1, endTx - startTx + 1));
        const ty = startTy + Math.floor(world.rng() * Math.max(1, endTy - startTy + 1));
        if (world.tiles[ty * world.cols + tx] === 4) {
          world.waterRipples.push({
            x: (tx + 0.2 + world.rng() * 0.6) * world.tileSize,
            y: (ty + 0.2 + world.rng() * 0.6) * world.tileSize,
            radius: 1.5,
            life: 0.65,
            maxLife: 0.65,
            rain: true,
          });
          break;
        }
      }
    }
  }

  for (let i = world.rainDrops.length - 1; i >= 0; i--) {
    const drop = world.rainDrops[i];
    drop.life -= dt;
    drop.x += drop.vx * dt;
    drop.y += drop.vy * dt;
    if (drop.life <= 0) world.rainDrops.splice(i, 1);
  }
}
