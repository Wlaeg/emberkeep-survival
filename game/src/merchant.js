// Wandering Merchant NPC lifecycle, dialogue lines, and trade offers.

import { addPopup, spawnParticles } from './world.js';
import { playSound } from './audio.js';

export const MERCHANT_OFFERS = [
  { id: 'salve', label: 'Healing Salve', costLabel: '2 Pelt', cost: { pelt: 2 }, rewardLabel: '+1 Salve' },
  { id: 'blade', label: 'Obsidian Blade', altLabel: 'Obsidian Shard', costLabel: '3Sh 2P', altCostLabel: '2Sh', cost: { ember_shard: 3, pelt: 2 }, altCost: { ember_shard: 2 }, rewardLabel: '40 DMG', altRewardLabel: '+1 Obs' },
  { id: 'beacon_fuel', label: 'Beacon Fuel', costLabel: '2Sh 1P', cost: { ember_shard: 2, pelt: 1 }, rewardLabel: '+1 Fuel' },
];

export function createMerchantState(world) {
  const tx = world.campfire.tx - 3; const ty = world.campfire.ty - 2;
  return {
    present: false, announcedDay: 0, leftDay: 0,
    x: (tx + 0.5) * world.tileSize, y: (ty + 0.5) * world.tileSize,
    radius: 10, bobPhase: 0, lineIndex: 0, lineTimer: 4.0,
  };
}

export function getMerchantLine(merchant) {
  const lines = ['Pelts & Shards for fine gear!', '[O] / [E] Open Trade', 'Stock up before dusk!'];
  return lines[merchant.lineIndex % lines.length];
}

export function getMerchantDialogue(merchant, merchantOpen = false) {
  return merchantOpen ? 'Trade Pelts & Shards for rare gear!' : getMerchantLine(merchant);
}

export function updateMerchant(world, dt, audio) {
  const m = world.merchant;
  if (!m) return;
  m.bobPhase += dt * 3.5;
  m.lineTimer -= dt;
  if (m.lineTimer <= 0) { m.lineTimer = 4.2; m.lineIndex = (m.lineIndex + 1) % 3; }

  const shouldStay = world.day >= 2 && (world.phase === 'day' || world.phase === 'dusk');
  if (shouldStay && !m.present) {
    m.present = true;
    if (m.announcedDay !== world.day) {
      m.announcedDay = world.day;
      spawnParticles(world, m.x, m.y - 4, '#ffd166', 10, 40, true);
      addPopup(world, 'Wandering Merchant arrived!', m.x, m.y - 18, '#ffd166');
      playSound(audio, 'tradeCoin');
    }
  } else if (!shouldStay && m.present) {
    m.present = false;
    if (world.phase === 'night' && m.leftDay !== world.day) {
      m.leftDay = world.day;
      spawnParticles(world, m.x, m.y - 4, '#b9b2c9', 8, 36, false);
      addPopup(world, 'Merchant left before nightfall.', m.x, m.y - 16, '#cfd9e8');
    }
  }
}

export function getOfferDetails(player, offer) {
  if (offer.id === 'blade' && player.weaponTier >= 2) {
    return { label: offer.altLabel, cost: offer.altCost, costLabel: offer.altCostLabel, rewardLabel: offer.altRewardLabel, isAlt: true };
  }
  return { label: offer.label, cost: offer.cost, costLabel: offer.costLabel, rewardLabel: offer.rewardLabel, isAlt: false };
}

export function canExecuteTrade(world, player, offerId) {
  if (!world.merchant?.present) return { ok: false, reason: 'Merchant away' };
  const offer = MERCHANT_OFFERS.find((o) => o.id === offerId);
  if (!offer) return { ok: false, reason: 'Invalid offer' };
  const details = getOfferDetails(player, offer);
  for (const [item, req] of Object.entries(details.cost)) {
    if ((player.inventory[item] ?? 0) < req) return { ok: false, reason: `Need ${req} ${item}` };
  }
  return { ok: true, offer, details };
}

export function executeMerchantTrade(world, player, offerId, audio) {
  const check = canExecuteTrade(world, player, offerId);
  if (!check.ok) { addPopup(world, check.reason, player.x, player.y - 16, '#ff9f87'); return false; }
  for (const [item, req] of Object.entries(check.details.cost)) player.inventory[item] -= req;

  if (offerId === 'salve') {
    player.inventory.healing_salve = (player.inventory.healing_salve ?? 0) + 1;
    addPopup(world, 'Bought Healing Salve [Y]', world.merchant.x, world.merchant.y - 20, '#8ce99a');
  } else if (offerId === 'blade') {
    if (check.details.isAlt) {
      player.inventory.obsidian = (player.inventory.obsidian ?? 0) + 1;
      addPopup(world, 'Bought +1 Obsidian', world.merchant.x, world.merchant.y - 20, '#d0bfff');
    } else {
      player.weaponTier = 2; player.activeSlot = 0;
      addPopup(world, 'Bought Obsidian Blade!', world.merchant.x, world.merchant.y - 20, '#d0bfff');
    }
  } else if (offerId === 'beacon_fuel') {
    player.inventory.beacon_fuel = (player.inventory.beacon_fuel ?? 0) + 1;
    addPopup(world, 'Bought Beacon Fuel!', world.merchant.x, world.merchant.y - 20, '#ffe066');
  }

  world.stats.tradesCompleted = (world.stats.tradesCompleted ?? 0) + 1;
  spawnParticles(world, world.merchant.x, world.merchant.y - 4, '#ffd166', 12, 48, true);
  playSound(audio, 'tradeCoin');
  return true;
}
