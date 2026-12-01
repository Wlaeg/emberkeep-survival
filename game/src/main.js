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
      craftOpen: true,
      merchantOpen: false,
    },
    camera: {
      x: player.x - 320,
      y: player.y - 180,
      viewW: 640,
      viewH: 360,
      zoom: WORLD_SCALE,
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
  const scale = camera.zoom || WORLD_SCALE;
  camera.viewW = canvas.width / scale;
  camera.viewH = canvas.height / scale;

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

  input.mouseWorldX = camera.x + input.mouseScreenX / scale;
  input.mouseWorldY = camera.y + input.mouseScreenY / scale;
}

export function stepSimulation(state, dt, audio, canvas) {
  const { world, player, enemyManager, camera, input, ui } = state;
  if (state.mode === 'title' || state.mode === 'victory') {
    updateCampfire(world, dt * 0.25, player);
    world.campfire.fuel = Math.max(72, world.campfire.fuel);
    updateWorldEntities(world, dt, camera);
    updateCamera(state, canvas, dt);
    return;
  }
  if (state.mode !== 'playing' || state.paused) return;

  const phaseChanged = updateDayNightCycle(world, dt);
  if (phaseChanged === 'dusk') {
    if (world.day === 2) world.weather.kind = 'rain';
    const fc = getNightThreatForecast(world.day, world.weather.kind);
    world.threatBanner = { title: fc.title, detail: fc.detail, timer: 5.5, maxTimer: 5.5 };
    playSound(audio, 'duskHorn');
  } else if (phaseChanged === 'night') {
    const fc = getNightThreatForecast(world.day, world.weather.kind);
    world.threatBanner = { title: fc.title, detail: fc.detail, timer: 30, maxTimer: 30 };
    addPopup(world, `Night ${Math.min(MAX_NIGHTS, world.day)}/${MAX_NIGHTS} begins!`, player.x, player.y - 24, '#8bb8ff');
  } else if (phaseChanged === 'dawn') {
    world.threatBanner.timer = 0;
    if (world.day <= MAX_NIGHTS) {
      addPopup(world, `Day ${world.day}/${MAX_NIGHTS} · ${world.weather.kind.toUpperCase()}`, player.x, player.y - 24, '#ffd166');
    }
  }
  if (world.phase === 'night') {
    if (!world.threatBanner?.title) {
      const fc = getNightThreatForecast(world.day, world.weather.kind);
      world.threatBanner = { title: fc.title, detail: fc.detail, timer: 30, maxTimer: 30 };
    } else world.threatBanner.timer = Math.max(2, world.threatBanner.timer);
  }

  updateCampfire(world, dt, player);
  updateMerchant(world, dt, audio);
  if (!world.merchant?.present && ui) ui.merchantOpen = false;
  updatePlayer(world, player, input, dt, audio);
  updateEnemies(world, player, enemyManager, dt, audio, damagePlayer, () => triggerKillShake(player));
  updateProjectiles(world, player, dt, audio, damagePlayer);
  updateWeatherEffects(world, dt, camera);
  updateWorldEntities(world, dt, camera);
  updateCamera(state, canvas, dt);

  if (checkVictoryCondition(world)) { state.mode = 'victory'; playSound(audio, 'victory'); return; }
  if (world.gameOverReason) { state.mode = 'gameover'; playSound(audio, 'gameover'); }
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
  const syncMouse = (evt) => {
    const rect = canvas.getBoundingClientRect();
    const sx = ((evt.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width;
    const sy = ((evt.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height;
    const scale = state.camera.zoom || WORLD_SCALE;
    state.input.mouseScreenX = sx; state.input.mouseScreenY = sy;
    state.input.mouseWorldX = state.camera.x + sx / scale;
    state.input.mouseWorldY = state.camera.y + sy / scale;
    return { sx, sy };
  };

  window.addEventListener('mousemove', syncMouse);
  canvas.addEventListener('wheel', (evt) => {
    evt.preventDefault();
    const cur = state.camera.zoom || WORLD_SCALE;
    state.camera.zoom = Math.max(2.0, Math.min(2.8, Number((cur + (evt.deltaY < 0 ? 0.25 : -0.25)).toFixed(2))));
  }, { passive: false });
  canvas.addEventListener('contextmenu', (evt) => evt.preventDefault());

  canvas.addEventListener('mousedown', (evt) => {
    unlockAudio(audio);
    const { sx, sy } = syncMouse(evt);
    const { world, player, enemyManager, ui } = state;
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
      if (player.activeSlot === 1 && player.inventory.torch > 0) {
        placeStructure(world, player, 'standing_torch', Math.floor(state.input.mouseWorldX / world.tileSize), Math.floor(state.input.mouseWorldY / world.tileSize), audio);
      } else useHydrationOrFood(world, player, audio, state);
      return;
    }
    if (evt.button !== 0) return;

    const hits = renderer.uiHits;
    if (hitRect(hits.merchantCloseBtn, sx, sy)) { ui.merchantOpen = false; return; }
    for (const off of hits.merchantOffers) if (hitRect(off, sx, sy)) { executeMerchantTrade(world, player, off.id, audio); return; }
    if (hitRect(hits.craftToggleBtn, sx, sy)) { ui.craftOpen = !ui.craftOpen; return; }
    for (const tab of hits.craftTabs) if (hitRect(tab, sx, sy)) { ui.craftTab = tab.id; return; }
    if (hitRect(hits.bandageBtn, sx, sy)) { useBandage(world, player, audio); return; }
    if (hitRect(hits.salveBtn, sx, sy)) { useHealingSalve(world, player, audio); return; }
    for (const card of hits.craftCards) if (hitRect(card, sx, sy)) { executeCraftRecipe(world, player, card.id, audio); return; }
    for (const slot of hits.hotbarSlots) if (hitRect(slot, sx, sy)) { selectSlot(player, slot.index); return; }

    performPrimaryAction(world, player, enemyManager, { x: state.input.mouseWorldX, y: state.input.mouseWorldY }, audio, state);
  });

  window.addEventListener('keydown', (evt) => {
    unlockAudio(audio);
    const { world, player, enemyManager, ui, input } = state;
    input.keys.add(evt.code);
    if (evt.code === 'KeyM') { addPopup(world, toggleMute(audio) ? 'Audio Muted' : 'Audio On', player.x, player.y - 20, '#d0bfff'); return; }
    if (state.mode === 'title' && (evt.code === 'Enter' || evt.code === 'Space')) { evt.preventDefault(); state.mode = 'playing'; return; }
    if (evt.code === 'KeyR' && state.mode !== 'title') { resetPlayState(state); return; }
    if (evt.code === 'KeyP' && state.mode === 'playing') { state.paused = !state.paused; return; }
    if (state.mode !== 'playing' || state.paused) return;

    if (evt.code === 'Tab') {
      evt.preventDefault(); ui.craftOpen = true;
      const ord = ['camp', 'gear', 'build']; ui.craftTab = ord[(ord.indexOf(ui.craftTab) + 1) % 3];
    } else if (evt.code === 'Backquote') ui.craftOpen = !ui.craftOpen;
    else if (evt.code === 'Equal' || evt.code === 'Minus') {
      const cur = state.camera.zoom || WORLD_SCALE;
      state.camera.zoom = Math.max(2.0, Math.min(2.8, Number((cur + (evt.code === 'Equal' ? 0.25 : -0.25)).toFixed(2))));
    } else if (evt.code === 'KeyO') {
      if (world.merchant?.present) ui.merchantOpen = !ui.merchantOpen;
      else addPopup(world, 'Merchant arrives Day 2', player.x, player.y - 16, '#ffd166');
    } else if (evt.code === 'Escape') {
      if (ui.merchantOpen) ui.merchantOpen = false;
      else if (player.pendingBuild) player.pendingBuild = null;
    } else if (evt.code.startsWith('Digit')) {
      const num = Number(evt.code.slice(5));
      if (ui.merchantOpen && world.merchant?.present && num >= 1 && num <= MERCHANT_OFFERS.length) {
        executeMerchantTrade(world, player, MERCHANT_OFFERS[num - 1].id, audio);
      } else {
        const idx = num === 0 ? 9 : num - 1;
        if (idx >= 0 && idx < 10) selectSlot(player, idx);
      }
    } else if (evt.code === 'KeyE') useHydrationOrFood(world, player, audio, state);
    else if (evt.code === 'KeyZ') useBandage(world, player, audio);
    else if (evt.code === 'KeyY') useHealingSalve(world, player, audio);
    else if (evt.code === 'KeyN') {
      const beacon = getBeaconStructure(world);
      if (beacon && !beacon.lit) tryLightBeacon(world, player, audio);
      else executeCraftRecipe(world, player, 'beacon', audio);
    } else if (evt.code === 'KeyF') stokeCampfire(world, player, audio);
    else if (evt.code === 'Space') { evt.preventDefault(); triggerTorchSweep(world, player, enemyManager, audio); }
    else if (evt.code === 'KeyV') placeStructure(world, player, 'standing_torch', Math.floor(input.mouseWorldX / world.tileSize), Math.floor(input.mouseWorldY / world.tileSize), audio);
    else {
      const r = CRAFT_RECIPES.find((c) => c.key && `Key${c.key}` === evt.code);
      if (r) executeCraftRecipe(world, player, r.id, audio);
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
  statusEl.textContent = `[${state.mode}] Night ${Math.min(MAX_NIGHTS, world.day)}/${MAX_NIGHTS} ${world.phase} [${world.weather.kind}] biome:${biome} at ${tx},${ty}. HP ${Math.ceil(player.hp)}, Hunger ${Math.ceil(player.hunger)}, Thirst ${Math.ceil(player.thirst)}, Fire ${Math.ceil(world.campfire.fuel)}, Fe ${player.inventory.iron ?? 0}, Sh ${player.inventory.ember_shard ?? 0}, Mush ${player.inventory.cinder_mushroom ?? 0}, Obs ${player.inventory.obsidian ?? 0}, Fuel ${player.inventory.beacon_fuel ?? 0}, Slv ${player.inventory.healing_salve ?? 0}, Tab:${ui?.craftTab || 'camp'}, Panel:${ui?.craftOpen !== false ? 'open' : 'closed'}, Zoom:${(state.camera.zoom || WORLD_SCALE).toFixed(2)}, Merch:${world.merchant?.present ? 'on' : 'off'}, Chest:${player.hasStorageChest ? 'on' : 'off'}, ${quest.label}, Enemies ${enemyManager.wolves.length}${bossText}.`;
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
