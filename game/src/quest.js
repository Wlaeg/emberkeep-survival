// 7-Night progression cap, Beacon quest tracker, lighting ritual, and victory evaluation.

import { addPopup, spawnParticles } from './world.js';
import { playSound } from './audio.js';

export const MAX_NIGHTS = 7;

export const BEACON_COST = {
  iron: 4,
  wood: 6,
  ember_shard: 3,
};

export function createQuestState() {
  return {
    maxNights: MAX_NIGHTS,
    beaconBuilt: false,
    beaconLit: false,
    beaconId: null,
    victoryReason: null,
  };
}

export function getBeaconStructure(world) {
  for (const s of world.structures) {
    if (s.kind === 'beacon' && s.hp > 0) return s;
  }
  return null;
}

export function getBeaconQuestStatus(world, player) {
  const beacon = getBeaconStructure(world);
  if (world.quest.beaconLit || (beacon && beacon.lit)) {
    return {
      stage: 'lit',
      label: 'BEACON: LIT!',
      detail: 'SANCTUARY SAVED',
      readyToCraft: false,
      canLight: false,
    };
  }
  if (beacon) {
    const dist = Math.hypot(player.x - beacon.x, player.y - beacon.y);
    const hasFuel = (player.inventory.beacon_fuel ?? 0) >= 1;
    return {
      stage: 'unlit',
      label: hasFuel ? 'BEACON: FUEL READY' : 'BEACON: NEED FUEL',
      detail: !hasFuel
        ? 'CRAFT/TRADE BEACON FUEL'
        : dist <= 88 ? 'PRESS [E]/[N] TO LIGHT!' : 'APPROACH TO LIGHT',
      readyToCraft: false,
      canLight: dist <= 88 && hasFuel,
    };
  }
  if (player.pendingBuild === 'beacon') {
    return {
      stage: 'place',
      label: 'BEACON: READY',
      detail: 'CLICK GROUND TO PLACE',
      readyToCraft: false,
      canLight: false,
    };
  }

  const inv = player.inventory;
  const fe = Math.min(BEACON_COST.iron, inv.iron ?? 0);
  const sh = Math.min(BEACON_COST.ember_shard, inv.ember_shard ?? 0);
  const wd = Math.min(BEACON_COST.wood, inv.wood ?? 0);
  const ready = fe >= BEACON_COST.iron && sh >= BEACON_COST.ember_shard && wd >= BEACON_COST.wood;

  return {
    stage: ready ? 'ready' : 'gather',
    label: `BEACON: Fe${fe}/${BEACON_COST.iron} Sh${sh}/${BEACON_COST.ember_shard} W${wd}/${BEACON_COST.wood}`,
    detail: ready ? 'CRAFT AT BENCH [N]' : 'MINE ASH WASTES NORTH',
    readyToCraft: ready,
    canLight: false,
  };
}

export function tryLightBeacon(world, player, audio) {
  const beacon = getBeaconStructure(world);
  if (!beacon || beacon.lit) return false;
  if (Math.hypot(player.x - beacon.x, player.y - beacon.y) > 88) {
    addPopup(world, 'Move closer to Beacon', beacon.x, beacon.y - 16, '#ffd166');
    return false;
  }
  if ((player.inventory.beacon_fuel ?? 0) < 1) {
    addPopup(world, 'Need Beacon Fuel (Craft or Trade)', beacon.x, beacon.y - 18, '#ff9f87');
    return false;
  }

  player.inventory.beacon_fuel -= 1;
  beacon.lit = true;
  world.quest.beaconBuilt = true;
  world.quest.beaconLit = true;
  world.quest.victoryReason = 'beacon_lit';
  spawnParticles(world, beacon.x, beacon.y - 8, '#ffd166', 28, 95, true);
  spawnParticles(world, beacon.x, beacon.y - 14, '#ff7b29', 20, 72, true);
  addPopup(world, 'BEACON LIT! VICTORY!', beacon.x, beacon.y - 26, '#fff3bf');
  playSound(audio, 'beaconLit');
  return true;
}

export function checkVictoryCondition(world) {
  if (world.gameOverReason) return null;
  if (world.quest.beaconLit) return 'beacon_lit';
  if (world.day > MAX_NIGHTS) {
    world.quest.victoryReason = 'survived_7_nights';
    return 'survived_7_nights';
  }
  return null;
}
