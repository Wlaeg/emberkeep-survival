// Game entrypoint: state lifecycle, keyboard/mouse input bindings, camera look-ahead, and simulation loop.

import { createWorld, updateCampfire, updateDayNightCycle, updateWorldEntities, addPopup } from './world.js';
import { getBiomeAt } from './biome.js';
import { checkVictoryCondition, getBeaconQuestStatus, getBeaconStructure, MAX_NIGHTS, tryLightBeacon } from './quest.js';
import { getNightThreatForecast, updateWeatherEffects } from './weather.js';
import { createPlayer, damagePlayer, performPrimaryAction, selectSlot, stokeCampfire, triggerKillShake, triggerTorchSweep, updatePlayer, useBandage, useHealingSalve, useHydrationOrFood } from './player.js';
import { CRAFT_RECIPES, executeCraftRecipe, placeStructure } from './craft.js';
import { createEnemyManager, updateEnemies, updateProjectiles } from './enemies.js';
import { executeMerchantTrade, MERCHANT_OFFERS, updateMerchant } from './merchant.js';
import { createAudioEngine, playSound, toggleMute, unlockAudio } from './audio.js';
import { createRenderer, renderFrame } from './render.js';

const WORLD_SCALE = 2;

export function createGameState(seed = 4219, mode = 'title') {
  const world = createWorld(seed);
  const player = createPlayer(world);
  const enemyManager = createEnemyManager();
  return {
    mode, // 'title' | 'playing' | 'gameover' | 'victory'
    paused: false,
    world,
    player,
    enemyManager,
    ui: {
      craftTab: 'camp', // 'camp' | 'gear' | 'build'
      merchantOpen: false,
    },
    camera: {
      x: player.x - 320,
      y: player.y - 180,
      viewW: 640,
      viewH: 360,
    },
    input: {
      keys: new Set(),
      mouseScreenX: 640,
      mouseScreenY: 360,
      mouseWorldX: player.x + 24,
      mouseWorldY: player.y,
    },
  };
}

function updateCamera(state, canvas, dt) {
  const { player, camera, world, input } = state;
  camera.viewW = canvas.width / WORLD_SCALE;
  camera.viewH = canvas.height / WORLD_SCALE;

  const hasTower = world.structures.some((s) => s.kind === 'watchtower' && s.hp > 0);
  const lookScale = hasTower ? 1.2 : 1.0;
  const maxX = Math.round(44 * lookScale);
  const maxY = Math.round(32 * lookScale);
  const lookOffsetX = Math.max(-maxX, Math.min(maxX, (input.mouseScreenX - canvas.width / 2) * 0.10 * lookScale));
  const lookOffsetY = Math.max(-maxY, Math.min(maxY, (input.mouseScreenY - canvas.height / 2) * 0.10 * lookScale));
  const targetX = player.x + lookOffsetX - camera.viewW / 2;
  const targetY = player.y + lookOffsetY - camera.viewH / 2;

  const smooth = 1 - Math.pow(0.002, dt);
  camera.x += (targetX - camera.x) * smooth;
  camera.y += (targetY - camera.y) * smooth;
  camera.x = Math.max(0, Math.min(world.width - camera.viewW, camera.x));
  camera.y = Math.max(0, Math.min(world.height - camera.viewH, camera.y));

  input.mouseWorldX = camera.x + input.mouseScreenX / WORLD_SCALE;
  input.mouseWorldY = camera.y + input.mouseScreenY / WORLD_SCALE;
}

export function stepSimulation(state, dt, audio, canvas) {
  if (state.mode === 'title' || state.mode === 'victory') {
    updateCampfire(state.world, dt * 0.25, state.player);
    state.world.campfire.fuel = Math.max(72, state.world.campfire.fuel);
    updateWorldEntities(state.world, dt, state.camera);
    updateCamera(state, canvas, dt);
    return;
  }

  if (state.mode !== 'playing' || state.paused) return;

  const phaseChanged = updateDayNightCycle(state.world, dt);
  if (phaseChanged === 'dusk') {
    if (state.world.day === 2) state.world.weather.kind = 'rain';
    const forecast = getNightThreatForecast(state.world.day, state.world.weather.kind);
    state.world.threatBanner = {
      title: forecast.title,
      detail: forecast.detail,
      timer: 5.5,
      maxTimer: 5.5,
    };
    playSound(audio, 'duskHorn');
  } else if (phaseChanged === 'night') {
    addPopup(state.world, `Night ${Math.min(MAX_NIGHTS, state.world.day)}/${MAX_NIGHTS} begins!`, state.player.x, state.player.y - 24, '#8bb8ff');
  } else if (phaseChanged === 'dawn' && state.world.day <= MAX_NIGHTS) {
    addPopup(
      state.world,
      `Day ${state.world.day}/${MAX_NIGHTS} · ${state.world.weather.kind.toUpperCase()}`,
      state.player.x,
      state.player.y - 24,
      '#ffd166',
    );
  }

  updateCampfire(state.world, dt, state.player);
  updateMerchant(state.world, dt, audio);
  if (!state.world.merchant?.present && state.ui) {
    state.ui.merchantOpen = false;
  }
  updatePlayer(state.world, state.player, state.input, dt, audio);
  updateEnemies(
    state.world,
    state.player,
    state.enemyManager,
    dt,
    audio,
    damagePlayer,
    () => triggerKillShake(state.player),
  );
  updateProjectiles(state.world, state.player, dt, audio, damagePlayer);
  updateWeatherEffects(state.world, dt, state.camera);
  updateWorldEntities(state.world, dt, state.camera);
  updateCamera(state, canvas, dt);

  const winReason = checkVictoryCondition(state.world);
  if (winReason) {
    state.mode = 'victory';
    playSound(audio, 'victory');
    return;
  }

  if (state.world.gameOverReason) {
    state.mode = 'gameover';
    playSound(audio, 'gameover');
  }
}

function hitRect(rect, x, y) {
  return rect && x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

function resetPlayState(state) {
  const fresh = createGameState(state.world.seed, 'playing');
  state.mode = fresh.mode;
  state.paused = false;
  state.world = fresh.world;
  state.player = fresh.player;
  state.enemyManager = fresh.enemyManager;
  state.ui = fresh.ui;
  state.camera = fresh.camera;
  const statusEl = document.getElementById('status');
  updateAccessibleStatus(statusEl, state);
}

export function bindControls(canvas, renderer, state, audio) {
  const toCanvasCoords = (evt) => {
    const rect = canvas.getBoundingClientRect();
    const sx = ((evt.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width;
    const sy = ((evt.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height;
    return { sx, sy };
  };

  window.addEventListener('mousemove', (evt) => {
    const { sx, sy } = toCanvasCoords(evt);
    state.input.mouseScreenX = sx;
    state.input.mouseScreenY = sy;
    state.input.mouseWorldX = state.camera.x + sx / WORLD_SCALE;
    state.input.mouseWorldY = state.camera.y + sy / WORLD_SCALE;
  });

  canvas.addEventListener('contextmenu', (evt) => evt.preventDefault());

  canvas.addEventListener('mousedown', (evt) => {
    unlockAudio(audio);
    const { sx, sy } = toCanvasCoords(evt);
    state.input.mouseScreenX = sx;
    state.input.mouseScreenY = sy;
    state.input.mouseWorldX = state.camera.x + sx / WORLD_SCALE;
    state.input.mouseWorldY = state.camera.y + sy / WORLD_SCALE;

    if (state.mode === 'title') {
      if (hitRect(renderer.uiHits.playBtn, sx, sy) || evt.button === 0) state.mode = 'playing';
      return;
    }

    if (state.mode === 'gameover' || state.mode === 'victory') {
      if (hitRect(renderer.uiHits.restartBtn, sx, sy) || evt.button === 0) resetPlayState(state);
      return;
    }

    if (state.paused) return;

    if (evt.button === 2) {
      if (state.player.activeSlot === 1 && state.player.inventory.torch > 0) {
        const tx = Math.floor(state.input.mouseWorldX / state.world.tileSize);
        const ty = Math.floor(state.input.mouseWorldY / state.world.tileSize);
        placeStructure(state.world, state.player, 'standing_torch', tx, ty, audio);
      } else {
        useHydrationOrFood(state.world, state.player, audio, state);
      }
      return;
    }

    if (evt.button !== 0) return;

    if (hitRect(renderer.uiHits.merchantCloseBtn, sx, sy)) {
      state.ui.merchantOpen = false;
      return;
    }
    for (const off of renderer.uiHits.merchantOffers) {
      if (hitRect(off, sx, sy)) {
        executeMerchantTrade(state.world, state.player, off.id, audio);
        return;
      }
    }
    for (const tab of renderer.uiHits.craftTabs) {
      if (hitRect(tab, sx, sy)) {
        state.ui.craftTab = tab.id;
        return;
      }
    }
    if (hitRect(renderer.uiHits.bandageBtn, sx, sy)) {
      useBandage(state.world, state.player, audio);
      return;
    }
    if (hitRect(renderer.uiHits.salveBtn, sx, sy)) {
      useHealingSalve(state.world, state.player, audio);
      return;
    }
    for (const card of renderer.uiHits.craftCards) {
      if (hitRect(card, sx, sy)) {
        executeCraftRecipe(state.world, state.player, card.id, audio);
        return;
      }
    }
    for (const slot of renderer.uiHits.hotbarSlots) {
      if (hitRect(slot, sx, sy)) {
        selectSlot(state.player, slot.index);
        return;
      }
    }

    performPrimaryAction(
      state.world,
      state.player,
      state.enemyManager,
      { x: state.input.mouseWorldX, y: state.input.mouseWorldY },
      audio,
      state,
    );
  });

  window.addEventListener('keydown', (evt) => {
    unlockAudio(audio);
    state.input.keys.add(evt.code);

    if (evt.code === 'KeyM') {
      const muted = toggleMute(audio);
      addPopup(state.world, muted ? 'Audio Muted' : 'Audio On', state.player.x, state.player.y - 20, '#d0bfff');
      return;
    }

    if (state.mode === 'title' && (evt.code === 'Enter' || evt.code === 'Space')) {
      evt.preventDefault();
      state.mode = 'playing';
      return;
    }

    if (evt.code === 'KeyR' && state.mode !== 'title') {
      resetPlayState(state);
      return;
    }

    if (evt.code === 'KeyP' && state.mode === 'playing') {
      state.paused = !state.paused;
      return;
    }

    if (state.mode !== 'playing' || state.paused) return;

    if (evt.code === 'Tab') {
      evt.preventDefault();
      const order = ['camp', 'gear', 'build'];
      const cur = order.indexOf(state.ui.craftTab);
      state.ui.craftTab = order[(cur + 1) % order.length];
    } else if (evt.code === 'KeyO') {
      if (state.world.merchant?.present) {
        state.ui.merchantOpen = !state.ui.merchantOpen;
      } else {
        addPopup(state.world, 'Merchant arrives Day 2', state.player.x, state.player.y - 16, '#ffd166');
      }
    } else if (evt.code === 'Escape') {
      if (state.ui.merchantOpen) state.ui.merchantOpen = false;
      else if (state.player.pendingBuild) state.player.pendingBuild = null;
    } else if (evt.code.startsWith('Digit')) {
      const num = Number(evt.code.replace('Digit', ''));
      if (state.ui.merchantOpen && state.world.merchant?.present && num >= 1 && num <= MERCHANT_OFFERS.length) {
        executeMerchantTrade(state.world, state.player, MERCHANT_OFFERS[num - 1].id, audio);
      } else {
        const idx = num === 0 ? 9 : num - 1;
        if (idx >= 0 && idx < 10) selectSlot(state.player, idx);
      }
    } else if (evt.code === 'KeyE') {
      useHydrationOrFood(state.world, state.player, audio, state);
    } else if (evt.code === 'KeyZ') {
      useBandage(state.world, state.player, audio);
    } else if (evt.code === 'KeyY') {
      useHealingSalve(state.world, state.player, audio);
    } else if (evt.code === 'KeyN') {
      const beacon = getBeaconStructure(state.world);
      if (beacon && !beacon.lit) {
        tryLightBeacon(state.world, state.player, audio);
      } else {
        executeCraftRecipe(state.world, state.player, 'beacon', audio);
      }
    } else if (evt.code === 'KeyF') {
      stokeCampfire(state.world, state.player, audio);
    } else if (evt.code === 'Space') {
      evt.preventDefault();
      triggerTorchSweep(state.world, state.player, state.enemyManager, audio);
    } else if (evt.code === 'KeyV') {
      const tx = Math.floor(state.input.mouseWorldX / state.world.tileSize);
      const ty = Math.floor(state.input.mouseWorldY / state.world.tileSize);
      placeStructure(state.world, state.player, 'standing_torch', tx, ty, audio);
    } else {
      const recipe = CRAFT_RECIPES.find((r) => r.key && `Key${r.key}` === evt.code);
      if (recipe) executeCraftRecipe(state.world, state.player, recipe.id, audio);
    }
  });

  window.addEventListener('keyup', (evt) => {
    state.input.keys.delete(evt.code);
  });
}

function updateAccessibleStatus(statusEl, state) {
  if (!statusEl) return;
  const { world, player, enemyManager, ui } = state;
  const tx = Math.floor(player.x / world.tileSize);
  const ty = Math.floor(player.y / world.tileSize);
  const biome = getBiomeAt(world, player.x, player.y);
  const quest = getBeaconQuestStatus(world, player);
  const boss = enemyManager.wolves.find((w) => w.isBoss && w.hp > 0);
  const bossText = boss ? `, Boss ${Math.ceil(boss.hp)}/${boss.maxHp}` : '';
  statusEl.textContent = `[${state.mode}] Night ${Math.min(MAX_NIGHTS, world.day)}/${MAX_NIGHTS} ${world.phase} [${world.weather.kind}] biome:${biome} at ${tx},${ty}. HP ${Math.ceil(player.hp)}, Hunger ${Math.ceil(player.hunger)}, Thirst ${Math.ceil(player.thirst)}, Fire ${Math.ceil(world.campfire.fuel)}, Fe ${player.inventory.iron ?? 0}, Sh ${player.inventory.ember_shard ?? 0}, Mush ${player.inventory.cinder_mushroom ?? 0}, Obs ${player.inventory.obsidian ?? 0}, Fuel ${player.inventory.beacon_fuel ?? 0}, Slv ${player.inventory.healing_salve ?? 0}, Tab:${ui?.craftTab || 'camp'}, Merch:${world.merchant?.present ? 'on' : 'off'}, Chest:${player.hasStorageChest ? 'on' : 'off'}, ${quest.label}, Enemies ${enemyManager.wolves.length}${bossText}.`;
}

export function startGameLoop() {
  const canvas = document.getElementById('game');
  const statusEl = document.getElementById('status');
  const resize = () => {
    canvas.width = Math.max(640, window.innerWidth);
    canvas.height = Math.max(480, window.innerHeight);
  };
  resize();
  window.addEventListener('resize', resize);

  const renderer = createRenderer(canvas);
  const audio = createAudioEngine();
  const state = createGameState(4219, 'title');
  bindControls(canvas, renderer, state, audio);

  let last = performance.now();
  let statusAccum = 0;

  const tick = (now) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    stepSimulation(state, dt, audio, canvas);
    renderFrame(renderer, state, now);

    statusAccum += dt;
    if (statusAccum >= 0.25) {
      statusAccum = 0;
      updateAccessibleStatus(statusEl, state);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

startGameLoop();
