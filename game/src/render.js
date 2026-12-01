// Procedural pixel-art sprites (RLE-packed), lighting pass, world rendering, and pixel HUD.

import { BUILD_RECIPES, CRAFT_RECIPES, canCraftRecipe, getCampfireUpgradeCost, validatePlacement } from './craft.js';
import { getActiveHotbarCount, HOTBAR_SLOTS } from './player.js';
import { getLightSources } from './world.js';
import { getBiomeAt } from './biome.js';
import { getBeaconQuestStatus, MAX_NIGHTS } from './quest.js';
import { canExecuteTrade, getMerchantDialogue, getOfferDetails, MERCHANT_OFFERS } from './merchant.js';

const BASE_WORLD_SCALE = 2;
const INK_COLOR = '#14101d';
const COL_GOLD = '#ffd166';
const COL_MINT = '#8ce99a';
const COL_DIM = '#8d869e';
const COL_DARK = 'rgba(30,26,42,0.86)';
const COL_ORG = '#ff922b';
const COL_SKY = '#74c0fc';
const COL_YEL = '#ffe066';
const COL_TEAL = '#74f2ce';
const COL_BDR = '#4a4158';
const COL_WARM = '#fff3bf';
const COL_LIME = '#b2f2bb';
const COL_MUT = '#736c84';

function fillRect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function strokeRect(ctx, x, y, w, h, color, lineWidth = 2) {
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.strokeRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawSprite(ctx, img, x, y, w, h) {
  if (w) ctx.drawImage(img, Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  else ctx.drawImage(img, Math.round(x), Math.round(y));
}

function drawText(ctx, text, x, y, color, fontSpec = '11', align = 'l') {
  ctx.font = fontSpec[0] === 'b' ? `bold ${fontSpec.slice(1)}px monospace` : `${fontSpec}px monospace`;
  ctx.fillStyle = color;
  ctx.textAlign = align === 'r' ? 'right' : align === 'c' ? 'center' : 'left';
  ctx.fillText(text, Math.round(x), Math.round(y));
}

function drawShadow(ctx, x, y, rx, ry, alpha = 0.35) {
  ctx.fillStyle = `rgba(12,14,22,${alpha})`;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
}

function fillCircleGrad(ctx, x, y, r0, r1, stops) {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  for (const [offset, col] of stops) g.addColorStop(offset, col);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r1, 0, Math.PI * 2); ctx.fill();
}

function clamp01(v) { return Math.max(0, Math.min(1, v)); }

function makeSprite(w, h, drawFn) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false; drawFn(ctx); return c;
}

function drawPixelGrid(ctx, rows, pal, ox = 0, oy = 0) {
  const list = rows.split('|');
  for (let y = 0; y < list.length; y++) {
    const row = list[y].replace(/(\d+)([^\d|])/g, (_, n, ch) => ch.repeat(Number(n)));
    for (let x = 0; x < row.length; x++) {
      const col = pal[row[x]];
      if (col) fillRect(ctx, ox + x, oy + y, 1, 1, col);
    }
  }
}

export function buildPixelSprites() {
  const s = {};
  const k = INK_COLOR; const W = '#8c5834'; const G = '#ffd166'; const O = '#ff7b29'; const B = '#74c0fc';
  const keepP = { k, h: '#4a6b53', H: '#6b9470', d: '#2f4538', s: '#f2c9a0', e: '#201a29', c: '#c97a3d', C: '#e8a254', b: '#5c4033', l: '#3b2820' };
  const fireP = { k, w: '#6e472b', W: '#96633c', a: '#2c2533', s: '#7e8ba3', S: '#b5c2d6', d: '#4f5a70', g: '#ff922b', G };
  const wolfP = { k: '#090810', d: '#1b182b', m: '#2c2845', h: '#443f66', e: '#ff3b4e', E: G };
  const batP = { k, d: '#3b1d2a', m: '#6e2c3e', f: O, e: G };
  const fogP = { k: '#090c12', d: '#1f2d38', m: '#38515e', h: '#7da1ab', e: '#74f2ce', E: '#e6fff9' };
  const crowP = { k, d: '#2d232e', o: O, e: G, b: '#e8a254' };
  const woodP = { k, W: '#c68b59', w: W, c: '#e6be8a', l: '#e2b679', d: '#6e472b', b: '#4a3121', I: '#e7f5ff', B };
  const ironP = { k, s: '#b8c4d4', d: '#66758c', r: '#d64550', c: '#e6be8a', w: W, R: '#e63956', x: '#94a3b8' };
  const mushP = { k, O, Y: G, s: '#9d95ad', d: '#5c5470' };
  const axeP = { k, H: '#dee7f2', m: '#8b9bb4', w: '#9c663b', d: '#664023', I: '#e7f5ff', B };

  const grids = [
    ['keeperIdle', 16, 18, 0, 1, keepP, '6.4k|5.k4Hk|4.kHH3hHk|4.kHh3shk|4.kHseseek|4.kH4sHk|5.k4Ck|4.k6ck|3.kd6hdk|3.kdhhbbhhdk|3.kd6hdk|4.k6dk|4.kddkkddk|5.kb..bk|5.kl..lk|5.kk..kk'],
    ['keeperWalk', 16, 18, 0, 1, keepP, '6.4k|5.k4Hk|4.kHH3hHk|4.kHh3shk|4.kHseseek|4.kH4sHk|5.k4Ck|4.k6ck|3.kd6hdk|3.kdhhbbhhdk|3.kd6hdk|4.k6dk|4.kddkkddk|4.kb4.bk|4.kl4.lk|4.kk4.kk'],
    ['merchant', 16, 18, 0, 2, { k, i: '#3b4a7a', G, s: '#f2c9a0', e: '#201a29', b: W, d: '#283154' }, '5.6k|4.k6ik|3.kiGG4ik|3.kGssssGk|3.kiseseik|4.k4sk|3.k6ik|2.kbk4ik|2.kbkGGbbk|2.kbk4ik|3.k6dk|4.kddkkddk|5.kb..bk|5.kk..kk'],
    ['tree', 24, 28, 0, 2, { k: '#13171d', T: '#785337', d: '#1d4030', m: '#2c5c3e', l: '#46824e', h: '#6ba85a', t: '#5a3d28' }, '11.kk|10.khhk|9.khllhk|8.khlmmllk|8.k6mdk|7.khll3mdk|6.kh3l4mdk|5.khl7mddk|4.k6m5dk|5.khll5mddk|4.kh3l7mdk|3.khl9m3dk|2.k6m7dk|4.khll7mddk|3.kh3l9mdk|2.khl11m3dk|.k4m13dk|2.9kTT8k|10.kTTk|10.kTtk|10.kTtk|10.kttk|9.kT3tk|9.6k'],
    ['deadTree', 24, 28, 0, 10, { k, d: '#362a33', m: '#594854', E: O }, '9.kk|8.kddk5.kk|7.kdmddk3.kddk|8.kkmdk2.kdmdk|4.kk4.km3kdmk|3.kddk3.k4mddk|3.kdmd3kmmddmmk|4.kkd5mddmk|6.3kmmddmdk|8.kmmddmdk|8.kmmddmdk|8.kmddEmdk|8.kmmddmdk|7.kdm4dmdk|6.12k'],
    ['bushFull', 18, 16, 0, 2, { k: '#13171d', d: '#244d33', m: '#377043', l: '#569c55', r: '#e63956', R: '#ff8fa3' }, '5.7k|3.kk7lkk|2.k3lmllmmlmlk|.kllRrl3mrRmmlk|.kmrrl4mrrlmdk|kl4mll4mllmdk|k4mlrRlmmlrRlmdk|k4mlrrlmmlrrlmdk|kdmmd10mddk|.kdd4mRr4mddk|.k5dmmrr5dk|2.k12dk|3.12k'],
    ['rock', 20, 18, 0, 5, { k: '#181822', h: '#c0cbdc', m: '#8b9bb4', d: '#5a6988', s: '#3a4466' }, '6.7k|4.kk7hkk|3.k4h7mk|2.khh8mddmk|.khh6m6dmk|.kh3m9dssk|k4m5d7sk|km6d9sk|kdd13sk|.k13sk|2.13k'],
    ['cinderMushroom', 16, 14, 1, 3, mushP, '4.6k|2.kkOYYOkk|.kOO4OOk|.kO6OOk|2.6k|5.kssk|5.kssk|4.kkddkk|4.6k'],
    ['campfireT1', 24, 22, 1, 11, fireP, '8.6k|6.kk6skk|5.ksS7aSdk|4.ksaaW4wWaaSdk|3.kssawW4wWwaassk|3.kdd11addk|4.k13dk|5.13k'],
    ['campfireT2', 24, 22, 1, 10, fireP, '6.10k|4.kkSS6sSSkk|3.kSSss7assSk|2.kSsaW9wWaSk|2.kssaww7awassk|2.kdd4aW3wW4adk|3.kddss8asdk|4.kk10dkk|6.10k'],
    ['campfireT3', 24, 22, 1, 10, fireP, '5.12k|3.kkSSGg4sgGSSkk|2.kSSsG8aGsSSk|.kSsaaW8wWaaSSk|.kSgaa9wWaagSk|.kddaag9agaddk|2.kddssGg4sgGssddk|3.kk12dkk|5.12k'],
    ['standingTorch', 12, 20, 0, 9, { k, s: '#5c6b82', w: '#7c5333' }, '4.4k|3.k4sk|3.k4wk|4.kwwk|4.kwwk|4.kwwk|4.kwwk|4.kwwk|4.4k'],
    ['spikes', 20, 18, 1, 5, woodP, '4.kk6.kk|3.kllk4.kllk|3.klwk4.klwk|2.kllwk4.klwdk|2.klwwk.kk.kwwdk|.kllwwkkllkkwwddk|.kl3wklwwlkwwddk|.k4wklwwlk3wdk|kk4bk4wk3bdkk|k6d4w5dk|.16k'],
    ['spikesMk2', 20, 18, 1, 5, woodP, '4.kk6.kk|3.kIIk4.kIIk|3.kBBk4.kBBk|2.kIIBk4.kBBdk|2.kBBwk.kk.kwwdk|.kIIwwkkIIkkwwddk|.kB3wklwwlkwwddk|kk4bk4wk3bdkk|k6d4w5dk|.16k'],
    ['workbench', 22, 20, 0, 7, { k, W: '#d9a36a', w: '#a36f41', d: '#664023', b: '#4a3121', T: '#8c9eb5', H: '#e2ebf5', m: '#5d6c82' }, '4.14k|3.k14Wk|2.kWW5wTT5wWWk|2.kWWwwHwwTTwwmmwWWk|2.k16dk|3.kbbk8.kbbk|3.kbb10kbbk|3.kddk8bkddk|3.kbbk8.kbbk|3.kddk8.kddk|3.4k8.4k'],
    ['bearTrapOpen', 18, 16, 0, 5, ironP, '4.kk6.kk|3.ksskk2.kkssk|2.kskksskksskksk|.ksdk2.4k2.kdsk|.ksdk.k4rk.kdsk|.ksdk2.4k2.kdsk|2.kskksskksskksk|3.ksskk2.kkssk|4.10k'],
    ['bearTrapSnapped', 18, 16, 0, 6, ironP, '|5.8k|4.kss4kssk|3.ksds4ksksk|3.k10rk|4.k8dk|5.8k'],
    ['snare', 18, 14, 1, 5, ironP, '12.kk|3.6k3.kwk|2.kcc4ck2.kwk|.kc6.ck.kwk|2.kccRRck2.kwk|3.6k3.kk'],
    ['wolfA', 22, 16, 0, 3, wolfP, '11.kk..kk|10.kmmkkmmk|4.6k7mk|2.kk13mhk|.kdd11meEmk|kdd15mk|kd10m5dk|.kkdmm4dmm5k|2.kdkdk..kdkdk|.kdk.dk..kdk.dk|.kk..kk..kk..kk'],
    ['wolfB', 22, 16, 0, 3, wolfP, '11.kk..kk|10.kmmkkmmk|4.6k7mk|2.kk13mhk|.kdd11meEmk|kdd15mk|kd10m5dk|.kkdmm4dmm5k|3.kdkdk.kdkdk|2.kdk..dk..kdk|2.kk3.kk3.kk'],
    ['alphaWolf', 24, 18, 0, 4, { k: '#090810', d: '#242038', m: '#3d375c', h: '#c8c4dc', e: '#38d9ff', E: '#e7f9ff' }, '12.kk..kk|5.kh..khkmmkkmmk|3.kkhmkhmk7mk|2.kdd13mhk|.kdd14meEk|kdd17mk|kdd12m4dk|.kkd3m4d3m5k|2.kdkdk3.kdkdk|.kdk.dk3.kdk.dk|.kk..kk3.kk..kk'],
    ['emberBatA', 18, 14, 0, 3, batP, '.kk12.kk|kmmk10.kmmk|k3mk2.4k2.k3mk|.k3mkkmddmkk3mk|2.k3dmdeedm3dk|3.kkdd4mddkk|5.kk4fkk|7.4k'],
    ['emberBatB', 18, 14, 0, 4, batP, '7.4k|5.kkmddmkk|4.kdmdeedmdk|2.kkdd6mddkk|.k3mkd4fdk3mk|kmmkk2.4k2.kkmmk|.kk12.kk'],
    ['fogStalkerA', 24, 24, 1, 5, fogP, '8.6k|6.kk6hkk|5.khh6mhhk|4.khmdd4kddmhk|4.khdkeEkkEekdhk|4.khm8dmhk|3.kdd10mddk|2.kddmm8hmmddk|.khdmm10dmmdhk|.kdmmd11mdmdk|2.kdkdmm8dmdkdk|2.kk.k3dk..k3dk..kk|5.kddk4.kddk|5.kddk4.kddk|5.4k4.4k'],
    ['fogStalkerB', 24, 24, 1, 5, fogP, '8.6k|6.kk6hkk|5.khh6mhhk|4.khmdd4kddmhk|4.khdkeEkkEekdhk|4.khm8dmhk|3.kdd10mddk|2.kddmm8hmmddk|.khdmm10dmmdhk|.kdmmd11mdmdk|2.kdkdmm8dmdkdk|4.kk3dk..k3dkk|4.kddk6.kddk|4.4k6.4k'],
    ['ashSpitter', 18, 18, 2, 4, { k, O, o: '#c95322', d: '#3d2c3e', Y: '#fff3bf' }, '4.6k|3.kOOooOOk|2.kO7dok|2.kOdkYYkdOok|3.k7dok|2.kkddOOddkk|.k4dOO4dk|2.kdd4kddk|3.kk4.kk'],
    ['cinderCrow', 18, 14, 0, 3, crowP, '2.kk8.kk|.koook4.koook|kddddkk4kddddk|.kddddkddedddkbb|2.kkdd6dk|5.kddkddk|5.kk2.kk'],
    ['cinderCrowDive', 18, 14, 1, 4, crowP, '5.4k|3.kkddddkk|2.koodddedkbb|.koood6dk|3.kk6dk|6.4k'],
    ['brambleHound', 18, 14, 1, 3, { k, d: '#3d5234', g: '#82b356', e: '#ff3b4e' }, '8.kk.kk|5.kggkddk|2.kkdddddkdddk|.kdgddddddeddk|kdddddddddk|kdd4d3dk|.kdkdk.kdkdk|.kk.kk.kk.kk'],
    ['ashWisp', 16, 18, 0, 2, { k, c: '#4dabf7', C: '#a5f3fc', e: '#ffe066', d: '#343a40' }, '4.6k|3.k6ck|2.kcCCCCck|2.kcCeeCck|2.kcccccck|3.k4dk|3.kdCCdk|2.kddCCddk|2.kd.dd.dk|4.k..k'],
    ['iconWood', 12, 12, 0, 1, woodP, '|3.6k|2.k6Wk|.kW5wWck|.k6wcck|2.8k|2.k6Wk|.kW5wWck|.k6wcck|2.8k'],
    ['iconBerry', 12, 12, 0, 1, { k, g: '#52b788', R: '#ff8fa3', r: '#e63956', d: '#9e1932' }, '5.3k|4.k3gk|3.6k|2.kRRrrRRk|.kR7rk|.k8rk|2.k4rddk|3.k4dk|4.4k'],
    ['iconStone', 12, 12, 0, 2, { k, H: '#d8e2ef', m: '#9ba9be', d: '#66758c', s: '#434d61' }, '|4.4k|2.kk4Hkk|.kHH4mddk|.kH5mddk|.km6dsk|2.k6sk|3.6k'],
    ['iconTorch', 12, 12, 0, 1, { k, Y: '#fff3bf', O: '#ff922b', s: '#7d8ca3', w: W }, '5.kk|4.kYYk|3.kYOOYk|4.kOOk|4.kssk|4.kwwk|4.kwwk|4.kwwk|4.kwwk|5.kk'],
    ['iconAxe', 12, 12, 0, 1, axeP, '6.4k|5.kHHmmk|4.kHH3mk|4.kmmwwdk|5.kkwwk|6.kwwk|5.kwwk|4.kwwk|3.kwwk|3.3k'],
    ['iconIronAxe', 12, 12, 0, 1, axeP, '5.5k|4.kIIBBmk|3.kIIBBmmk|3.kmmwwdk|4.kkwwk|5.kwwk|4.kwwk|3.kwwk|2.kwwk|2.3k'],
    ['iconObsidianBlade', 12, 12, 0, 1, { k, p: '#5f3dc4', P: '#9775fa', h: '#e5dbff', g: G, w: '#6e472b' }, '8.3k|6.kkppk|5.kppPhk|4.kppPhk|3.kppPhk|2.kkwwk|.kggk|2.kwwk|.kwwk|.kk'],
    ['iconSpikes', 12, 12, 0, 2, woodP, '2.kk4.kk|.kllk..kllk|.klwk..klwk|kllwk..klwdk|klwwk.kkwwdk|kwwbkkllkwdk|kbbwklwwkbdk|kddwklwwkddk|.10k'],
    ['iconSpikesMk2', 12, 12, 0, 2, woodP, '2.kk4.kk|.kIIk..kIIk|.kBBk..kBBk|kIIwk..kBBdk|kBBwk.kkwwdk|kwwbkkIIkwdk|kddwklwwkddk|.10k'],
    ['iconPelt', 12, 12, 0, 2, { k, h: '#c5b4d9', m: '#7d6c96', d: '#483b5c' }, '3.kk..kk|2.khhkkhhk|2.khmddmhk|.khh4mhhk|.kh6dhk|.k8dk|2.kddkkddk|2.kk4.kk'],
    ['iconTrap', 12, 12, 0, 2, ironP, '2.kk4.kk|.kssk..kssk|ksksskksskxk|ksdk4rkdsk|ksksskkssksk|.kss4kssk|2.8k'],
    ['iconSnare', 12, 12, 0, 3, ironP, '8.kk|2.5k.kwk|.kcc3ckwk|.kc3.ckwk|.kccRcckwk|2.5k.kk'],
    ['iconCanteen', 12, 12, 0, 1, { k, W: '#c68b59', B: '#4dabf7', b: '#228be6', H: '#d0ebff', d: '#1864ab' }, '4.4k|4.kWWk|3.6k|2.k6Bk|.kBbbHHbbBk|.kB6bBk|.kB6dBk|2.k6Bk|3.6k'],
    ['iconMushroom', 12, 12, 0, 2, mushP, '3.6k|2.kOYYOOk|.kO4OOk|2.6k|4.kssk|4.kssk|4.4k'],
  ];
  for (const [name, w, h, ox, oy, pal, g] of grids) s[name] = makeSprite(w, h, (c) => drawPixelGrid(c, g, pal, ox, oy));

  const rects = [
    ['ironOre', 20, 18, { g: '#495057', b: '#748ffc', h: '#a5d8ff' }, [[3,5,14,10],[5,3,10,13],[4,6,12,8,'g'],[6,4,8,10,'g'],[6,6,3,4,'b'],[11,8,3,4,'b'],[7,7,2,2,'h'],[12,9,2,1,'h']]],
    ['emberNode', 18, 18, { d: '#2b2433', o: O, y: COL_YEL }, [[3,6,12,10],[7,2,4,14],[4,8,10,7,'d'],[8,3,2,9,'o'],[5,6,2,6,'o'],[11,7,2,5,'o'],[8,5,2,4,'y']]],
    ['obsidian', 20, 18, { d: '#2c1b47', p: '#7048e8', h: '#d0bfff' }, [[5,2,5,14],[2,7,5,9],[11,5,5,11],[6,3,3,12,'d'],[3,8,3,7,'d'],[12,6,3,9,'d'],[6,4,2,8,'p'],[12,7,2,6,'p'],[7,4,1,4,'h']]],
    ['beaconUnlit', 22, 26, { d: '#5c6670', s: '#8b9bb4', o: COL_ORG }, [[5,8,12,16],[3,18,16,6],[6,9,10,13,'d'],[4,19,14,4,'d'],[7,10,8,4,'s'],[9,12,4,2,'o']]],
    ['watchtower', 24, 34, { w: '#9c663b', d: '#5a3d28', s: '#8b9bb4', y: '#7c5333', g: G, r: O }, [[7,2,10,12],[4,12,16,4],[6,15,12,17],[8,3,8,9,'y'],[10,5,4,5,'g'],[5,13,14,2,'d'],[7,16,3,15,'w'],[14,16,3,15,'w'],[10,20,4,3,'s'],[10,26,4,3,'s'],[17,2,5,4,'r']]],
    ['fence', 24, 20, { w: '#b07b48', d: '#7c5333', s: '#9ba9be' }, [[2,4,5,15],[9,3,6,16],[17,4,5,15],[1,8,22,6],[3,5,3,13,'w'],[10,4,4,14,'w'],[18,5,3,13,'w'],[2,9,20,4,'d'],[2,10,20,1,'s']]],
    ['storageChest', 20, 18, { w: '#a36f41', s: '#b8c4d4', g: G }, [[2,4,16,12],[3,5,14,10,'w'],[3,8,14,2,'s'],[5,5,2,10,'s'],[13,5,2,10,'s'],[8,8,4,3,'g']]],
    ['rainCollectorEmpty', 20, 20, { w: W, s: '#7e8ba3', d: '#252130' }, [[3,3,14,15],[4,4,12,13,'w'],[4,7,12,2,'s'],[4,13,12,2,'s'],[5,4,10,3,'d']]],
    ['rainCollectorFull', 20, 20, { w: W, s: '#7e8ba3', b: '#4dabf7', h: '#d0ebff' }, [[3,3,14,15],[4,4,12,13,'w'],[4,7,12,2,'s'],[4,13,12,2,'s'],[5,4,10,3,'b'],[6,5,5,1,'h']]],
    ['ashLord', 26, 26, { d: '#3c2a42', o: COL_ORG, y: COL_YEL }, [[3,6,20,16],[1,2,4,7],[21,2,4,7],[5,7,16,13,'d'],[2,3,2,4,'o'],[22,3,2,4,'o'],[9,12,8,5,'o'],[7,9,3,2,'y'],[16,9,3,2,'y'],[11,13,4,3,'y']]],
    ['iconObsidian', 12, 12, { d: '#3c2459', p: '#7048e8', h: '#d0bfff' }, [[3,2,5,8],[1,5,3,5],[7,4,4,6],[4,3,3,6,'p'],[2,6,2,3,'d'],[8,5,2,4,'p'],[5,3,1,3,'h']]],
    ['iconSalve', 12, 12, { c: '#c68b59', b: '#2b8a3e', l: COL_TEAL, h: '#e6fcf5' }, [[4,1,4,2],[3,3,6,2],[2,5,8,6],[5,2,2,1,'c'],[4,4,4,1,'l'],[3,6,6,4,'b'],[4,7,2,2,'l'],[4,7,1,1,'h']]],
    ['iconBeaconFuel', 12, 12, { d: '#b84214', o: COL_ORG, y: COL_YEL, w: '#fff9db' }, [[3,2,6,8],[2,4,8,4],[4,3,4,6,'o'],[3,5,6,2,'o'],[4,4,4,4,'y'],[5,5,2,2,'w']]],
  ];
  for (const [name, w, h, pal, rs] of rects) s[name] = makeSprite(w, h, (c) => { for (const [x, y, rw, rh, col] of rs) fillRect(c, x, y, rw, rh, pal[col] || k); });
  return s;
}

export function createRenderer(canvas) {
  const lc = document.createElement('canvas');
  return {
    canvas, ctx: canvas.getContext('2d'), lightCanvas: lc, lightCtx: lc.getContext('2d'),
    sprites: buildPixelSprites(),
    uiHits: { craftCards: [], craftTabs: [], craftToggleBtn: null, hotbarSlots: [], playBtn: null, restartBtn: null, bandageBtn: null, salveBtn: null, merchantOffers: [], merchantCloseBtn: null },
  };
}

function drawFlameSprite(ctx, x, y, scale, now, power = 1) {
  const f = Math.sin(now * 0.015) * 1.4;
  const h = (10 + Math.cos(now * 0.021) * 2.5) * scale * power;
  const w = 6 * scale * power;
  for (const [ox, oy, rw, rh, col] of [
    [-w, -h * 0.45, w * 2, h * 0.55, '#ff6b2c'], [-w * 0.65 + f * 0.5, -h * 0.85, w * 1.3, h * 0.5, '#ff6b2c'],
    [-w * 0.55, -h * 0.38, w * 1.1, h * 0.42, '#ffd166'], [-w * 0.3 + f * 0.7, -h * 0.72, w * 0.6, h * 0.35, '#ffd166'],
    [-w * 0.22, -h * 0.25, w * 0.44, h * 0.25, '#fff9db'],
  ]) fillRect(ctx, x + ox, y + oy, rw, rh, col);
}

function drawPipBar(ctx, x, y, w, hp, maxHp, col = '#ffd166') {
  if (hp >= maxHp) return;
  fillRect(ctx, x - w / 2 - 1, y - 1, w + 2, 3, INK_COLOR);
  fillRect(ctx, x - w / 2, y, w * Math.max(0, hp / maxHp), 1, col);
}

export function renderWorldScene(renderer, state, now) {
  const { ctx, sprites } = renderer; const { world, player, enemyManager, camera, input } = state;
  const fr = (x, y, w, h, c) => fillRect(ctx, x, y, w, h, c);
  const sp = (img, x, y, w, h) => drawSprite(ctx, img, x, y, w, h);
  const ts = world.tileSize; const scale = camera.zoom || BASE_WORLD_SCALE;
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.scale(scale, scale);
  ctx.translate(-Math.round(camera.x + (player.shakePower > 0.2 ? Math.sin(now * 0.09) * player.shakePower : 0)), -Math.round(camera.y + (player.shakePower > 0.2 ? Math.cos(now * 0.11) * player.shakePower : 0)));

  const x0 = Math.max(0, Math.floor(camera.x / ts) - 1); const x1 = Math.min(world.cols - 1, Math.ceil((camera.x + camera.viewW) / ts) + 1);
  const y0 = Math.max(0, Math.floor(camera.y / ts) - 1); const y1 = Math.min(world.rows - 1, Math.ceil((camera.y + camera.viewH) / ts) + 1);
  const tilePal = [['#4a7645','#467041'],['#365a3b','#335538'],['#70553e','#6c523b'],['#5c665f','#5c665f'],['#2b5876','#316282'],['#544643','#4b3e3c'],['#3f3b47','#383440'],['#3f3b47','#383440']];
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const idx = ty * world.cols + tx; const t = world.tiles[idx]; const d = world.tileDecor[idx];
      const px = tx * ts; const py = ty * ts;
      const pair = tilePal[t] || tilePal[0];
      fr(px, py, ts, ts, pair[t === 4 ? (tx + ty + Math.floor(now / 600)) & 1 : (tx + ty) & 1]);
      if (t === 0 && d < 4) fr(px + 5 + d * 4, py + 7, 2, 2, d === 0 ? COL_GOLD : '#6ea84f');
      else if (t === 1 && d < 3) fr(px + 6 + d * 4, py + 14, 3, 2, '#29442e');
      else if ((t === 2 || t === 5 || t === 6) && d < 4) fr(px + 4 + d * 4, py + 11, 3, 2, t === 2 ? '#856950' : t === 5 ? '#6b5954' : '#534d5e');
      else if (t === 7) { fr(px + 2, py + 8, 12, 4, '#5a1e12'); fr(px + 4, py + 9, 8, 2, ((now / 300 + tx) & 1) === 0 ? '#ff7b29' : COL_GOLD); }
      else if (t === 4 && d < 6) fr(px + 6 + Math.floor(Math.sin(now * 0.004 + tx) * 2), py + 10, 6, 1, '#73cbe6');
    }
  }

  for (const rip of world.waterRipples) {
    ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(0.9, rip.life / rip.maxLife));
    ctx.strokeStyle = '#d0ebff'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(rip.x, rip.y, rip.radius, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
  const ring = (x, y, rad, col, dash) => {
    ctx.save(); ctx.strokeStyle = col; ctx.setLineDash(dash); ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  };
  if (world.campfire.fuel > 0 && world.darkness > 0.12) ring(world.campfire.x, world.campfire.y, world.campfire.radius, world.campfire.fuel < 22 ? 'rgba(255,95,70,0.45)' : 'rgba(255,195,92,0.28)', [5, 5]);
  if (world.structures.some((st) => st.kind === 'watchtower' && st.hp > 0)) ring(world.campfire.x, world.campfire.y, 260, 'rgba(116,242,206,0.25)', [4, 6]);

  const activeSlot = HOTBAR_SLOTS[player.activeSlot];
  const slotK = { spikes: 'wooden_spikes', trap: 'bear_trap', spikes_mk2: 'spikes_mk2', snare: 'snare' };
  const prevK = state.mode !== 'playing' ? null : player.pendingBuild ? player.pendingBuild
    : (activeSlot && slotK[activeSlot.id] && (player.inventory[activeSlot.id] ?? 0) > 0) ? slotK[activeSlot.id] : null;
  const structSpr = {
    beacon: sprites.beaconUnlit, workbench: sprites.workbench, bear_trap: sprites.bearTrapOpen,
    watchtower: sprites.watchtower, fence: sprites.fence, storage_chest: sprites.storageChest,
    rain_collector: sprites.rainCollectorEmpty, spikes_mk2: sprites.spikesMk2, snare: sprites.snare, wooden_spikes: sprites.spikes,
  };
  if (prevK) {
    const htx = Math.floor(input.mouseWorldX / ts); const hty = Math.floor(input.mouseWorldY / ts);
    fr(htx * ts, hty * ts, ts, ts, validatePlacement(world, player, prevK, htx, hty).ok ? 'rgba(130,235,145,0.35)' : 'rgba(255,90,90,0.35)');
    ctx.globalAlpha = 0.75; sp(structSpr[prevK] ?? sprites.spikes, htx * ts + 2, hty * ts + 2); ctx.globalAlpha = 1;
  }

  const drawables = []; const push = (y, draw) => drawables.push({ y, draw });
  const resM = {
    tree: [sprites.tree, -12, -21], dead_tree: [sprites.deadTree, -12, -21], iron_ore: [sprites.ironOre, -10, -10],
    ember_node: [sprites.emberNode, -9, -11], bush: [sprites.bushFull, -9, -9], cinder_mushroom: [sprites.cinderMushroom, -8, -8],
    obsidian: [sprites.obsidian, -10, -11], rock: [sprites.rock, -10, -10],
  };
  for (const n of world.resources) if (!n.depleted) push(n.y, () => {
    const jx = n.shake > 0 ? Math.sin(now * 0.14) * 2 : 0;
    drawShadow(ctx, n.x, n.y + 7, 10, 4, 0.32);
    const [spr, ox, oy] = resM[n.kind] ?? resM.rock;
    sp(spr, n.x + ox + jx, n.y + oy); drawPipBar(ctx, n.x, n.y - 16, 16, n.hp, n.maxHp);
  });

  for (const s of world.structures) push(s.kind === 'bear_trap' || s.kind === 'snare' ? s.y - 6 : s.y, () => {
    if (s.kind !== 'bear_trap' && s.kind !== 'snare') fr(s.x - 8, s.y + 5, 16, 3, 'rgba(12,14,22,0.34)');
    if (s.kind === 'bear_trap') sp(s.armed ? sprites.bearTrapOpen : sprites.bearTrapSnapped, s.x - 9, s.y - 8);
    else if (s.kind === 'snare') sp(sprites.snare, s.x - 9, s.y - 7);
    else if (s.kind === 'watchtower') { sp(sprites.watchtower, s.x - 12, s.y - 26); drawPipBar(ctx, s.x, s.y - 28, 18, s.hp, s.maxHp); }
    else if (s.kind === 'beacon') { sp(sprites.beaconUnlit, s.x - 11, s.y - 17); if (s.lit) drawFlameSprite(ctx, s.x, s.y - 10, 1.35, now, 1.6); }
    else if (s.kind === 'rain_collector') {
      sp((s.waterCharges ?? 0) > 0 ? sprites.rainCollectorFull : sprites.rainCollectorEmpty, s.x - 10, s.y - 12);
      for (let c = 0; c < (s.maxCharges ?? 3); c++) fr(s.x - 7 + c * 5, s.y - 15, 4, 2, c < (s.waterCharges ?? 0) ? COL_SKY : '#2c2638');
    } else if (s.kind === 'storage_chest') {
      sp(sprites.storageChest, s.x - 10, s.y - 10);
      if (Math.hypot(player.x - s.x, player.y - s.y) <= 58) drawText(ctx, '[E] STASH', s.x, s.y - 13, '#ffe8a3', 'b6', 'c');
    } else if (s.kind === 'fence' || s.kind === 'wooden_spikes' || s.kind === 'spikes_mk2') {
      const isF = s.kind === 'fence';
      sp(structSpr[s.kind], s.x - (isF ? 12 : 10), s.y - (isF ? 12 : 10));
      drawPipBar(ctx, s.x, s.y - 14, 15, s.hp, s.maxHp, s.kind === 'spikes_mk2' ? COL_SKY : '#e8a254');
    } else if (s.kind === 'workbench') sp(sprites.workbench, s.x - 11, s.y - 11);
    else { sp(sprites.standingTorch, s.x - 6, s.y - 14); drawFlameSprite(ctx, s.x, s.y - 8, 0.62, now + s.id * 97, 0.9); }
  });

  const pSprM = { wood: sprites.iconWood, berries: sprites.iconBerry, pelt: sprites.iconPelt, cinder_mushroom: sprites.iconMushroom, obsidian: sprites.iconObsidian, stone: sprites.iconStone };
  for (const p of world.pickups) push(p.y, () => {
    const bob = Math.sin(now * 0.006 + p.id) * 1.5;
    fr(p.x - 4, p.y + 4, 8, 2, 'rgba(12,14,22,0.3)');
    if (p.kind === 'iron' || p.kind === 'ember_shard') {
      fr(p.x - 4, p.y - 5 + bob, 8, 8, INK_COLOR);
      fr(p.x - 3, p.y - 4 + bob, 6, 6, p.kind === 'ember_shard' ? COL_ORG : COL_SKY);
      if (p.kind === 'ember_shard') fr(p.x - 1, p.y - 3 + bob, 2, 4, COL_YEL);
    } else sp(pSprM[p.kind] ?? sprites.iconStone, p.x - 6, p.y - 7 + bob);
  });

  if (world.merchant?.present) {
    const m = world.merchant;
    push(m.y, () => {
      const mb = Math.sin(m.bobPhase) * 0.8;
      fr(m.x - 16, m.y + 4, 30, 12, '#6b2032'); strokeRect(ctx, m.x - 16, m.y + 4, 30, 12, COL_GOLD, 1);
      fr(m.x - 15, m.y + 1, 7, 5, '#8c5834');
      sp(sprites.iconSalve, m.x - 12, m.y + 6, 8, 8); sp(sprites.iconObsidianBlade, m.x - 3, m.y + 6, 8, 8); sp(sprites.iconBeaconFuel, m.x + 6, m.y + 6, 8, 8);
      drawShadow(ctx, m.x, m.y + 7, 7, 3);
      sp(sprites.merchant, m.x - 8, m.y - 16 + mb); fr(m.x + 6, m.y - 4 + mb, 3, 4, COL_YEL);
      fr(m.x - 58, m.y - 31, 116, 12, 'rgba(16,14,24,0.92)'); strokeRect(ctx, m.x - 58, m.y - 31, 116, 12, COL_GOLD, 1);
      fr(m.x - 2, m.y - 19, 4, 2, COL_GOLD);
      drawText(ctx, getMerchantDialogue(m, state.ui?.merchantOpen), m.x, m.y - 23, COL_GOLD, 'b6', 'c');
    });
  }

  push(world.campfire.y, () => {
    const f = world.campfire; drawShadow(ctx, f.x, f.y + 5, 13, 5);
    sp(f.tier >= 3 ? sprites.campfireT3 : f.tier === 2 ? sprites.campfireT2 : sprites.campfireT1, f.x - 12, f.y - 11);
    if (f.fuel > 0) drawFlameSprite(ctx, f.x, f.y - 1, 1.0, now, 0.65 + 0.55 * (f.fuel / f.maxFuel) + (f.tier - 1) * 0.22);
  });

  push(player.y, () => {
    const bob = player.walkPhase > 0 ? Math.sin(player.walkPhase) * 1.4 : 0;
    drawShadow(ctx, player.x, player.y + 7, 7, 3);
    ctx.save(); ctx.translate(Math.round(player.x), Math.round(player.y - 9 + bob));
    if (player.facingX < 0) ctx.scale(-1, 1);
    if (player.hitFlash > 0 && Math.floor(now / 60) % 2 === 0) ctx.globalAlpha = 0.55;
    sp(player.walkPhase > 0 && Math.floor(player.walkPhase / 3) % 2 === 1 ? sprites.keeperWalk : sprites.keeperIdle, -8, -8);
    if (player.hasRainCloak) fr(-6, -2, 12, 4, '#228be6');
    if (player.armor > 0) { fr(-5, -1, 10, 3, '#c5b4d9'); fr(-4, 1, 8, 2, '#7d6c96'); }
    ctx.restore();

    const sid = activeSlot ? activeSlot.id : 'axe';
    if (sid === 'torch' && player.inventory.torch > 0) sp(sprites.iconTorch, player.x + Math.cos(player.aimAngle) * 10 - 6, player.y - 4 + Math.sin(player.aimAngle) * 8 - 6);
    else if (sid === 'axe') sp(player.weaponTier >= 2 ? sprites.iconObsidianBlade : player.axeTier >= 2 ? sprites.iconIronAxe : sprites.iconAxe, player.x + Math.cos(player.aimAngle) * 9 - 6, player.y - 3 + Math.sin(player.aimAngle) * 7 - 6);
    if (player.hasLantern) fr(player.x - (player.facingX >= 0 ? 7 : -5), player.y - 3, 3, 4, COL_YEL);
    if (player.swingTimer > 0) {
      ctx.save(); ctx.strokeStyle = player.weaponTier >= 2 ? 'rgba(177,151,252,0.9)' : 'rgba(235,244,255,0.85)';
      ctx.lineWidth = player.weaponTier >= 2 ? 4 : 3; ctx.beginPath(); ctx.arc(player.x, player.y - 3, player.weaponTier >= 2 ? 24 : 20, player.swingAngle - 0.85, player.swingAngle + 0.85); ctx.stroke(); ctx.restore();
    }
    if (player.torchSwingTimer > 0) {
      ctx.save();
      for (const [col, lw, rad, spA] of [['rgba(255,130,35,0.9)', 7, 32, 1], ['rgba(255,232,128,0.95)', 3, 30, 0.9]]) {
        ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(player.x, player.y - 3, rad, player.torchSwingAngle - spA, player.torchSwingAngle + spA); ctx.stroke();
      }
      ctx.restore();
    }
  });

  for (const w of enemyManager.wolves) push(w.y, () => {
    const hover = w.flying ? -6 + Math.sin(now * 0.012 + w.id) * 2.5 : 0; const bs = w.isBoss ? 1.65 : 1;
    drawShadow(ctx, w.x, w.y + (w.isBoss ? 9 : 6), w.isBoss ? 18 : w.flying ? 6 : 9, w.isBoss ? 7 : 3, 0.42);
    if (w.isBoss) ring(w.x, w.y + 4, 20 + Math.sin(now * 0.01) * 2, 'rgba(255,146,43,0.55)', [3, 3]);
    else if (w.kind === 'cinder_crow' && w.state === 'dive') ring(w.x - w.facingX * 6, w.y - 2 + hover, 9, 'rgba(255,146,43,0.65)', [2, 2]);
    const spr = ({
      ash_lord: sprites.ashLord, ash_spitter: sprites.ashSpitter, ash_alpha: sprites.alphaWolf,
      cinder_crow: w.state === 'dive' ? sprites.cinderCrowDive : sprites.cinderCrow, bramble_hound: sprites.brambleHound, ash_wisp: sprites.ashWisp,
      ember_bat: (Math.floor(w.animPhase * 1.3) & 1) ? sprites.emberBatB : sprites.emberBatA,
      fog_stalker: (Math.floor(w.animPhase * 0.65) & 1) ? sprites.fogStalkerB : sprites.fogStalkerA,
    })[w.kind] ?? ((Math.floor(w.animPhase) & 1) ? sprites.wolfB : sprites.wolfA);
    ctx.save(); ctx.translate(Math.round(w.x), Math.round(w.y - 2 + hover));
    if (w.facingX < 0) ctx.scale(-1, 1);
    if (w.hitFlash > 0) ctx.globalAlpha = 0.65;
    sp(spr, -(spr.width * bs) / 2, -(spr.height * bs) / 2, spr.width * bs, spr.height * bs);
    ctx.restore();
    if (w.rootedTimer > 0) strokeRect(ctx, w.x - 8, w.y + 2, 16, 4, COL_GOLD, 1);
    if (w.slowTimer > 0) fr(w.x - 3, w.y + 3, 6, 2, COL_SKY);
    drawPipBar(ctx, w.x, w.y - (w.isBoss ? 27 : 13) + hover, w.isBoss ? 38 : 16, w.hp, w.maxHp, w.burningTimer > 0 ? COL_ORG : w.isBoss ? COL_GOLD : '#ff4d6d');
  });

  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();
  for (const pt of world.particles) if (!pt.lit) { ctx.globalAlpha = clamp01(pt.life / pt.maxLife); fr(pt.x, pt.y, pt.size, pt.size, pt.color); }
  ctx.globalAlpha = 1; ctx.restore();
}

export function renderLightingPass(renderer, state, now) {
  const { ctx, lightCanvas, lightCtx } = renderer; const { world, player, enemyManager, camera } = state;
  const w = renderer.canvas.width; const h = renderer.canvas.height; const scale = camera.zoom || BASE_WORLD_SCALE;
  if (lightCanvas.width !== w || lightCanvas.height !== h) { lightCanvas.width = w; lightCanvas.height = h; }

  lightCtx.globalCompositeOperation = 'source-over'; lightCtx.clearRect(0, 0, w, h);
  const dStr = world.darkness.toFixed(3);
  const amb = world.phase === 'dusk' ? `rgba(48,26,56,${dStr})`
    : world.phase === 'night' ? (world.weather.kind === 'fog' ? `rgba(18,28,38,${dStr})` : `rgba(9,14,34,${dStr})`)
      : world.phase === 'dawn' ? `rgba(44,28,52,${dStr})` : world.weather.kind === 'fog' ? `rgba(140,165,178,${dStr})`
        : world.weather.kind === 'rain' ? `rgba(28,42,72,${dStr})` : `rgba(255,224,150,${Math.max(0.04, world.darkness * 0.25).toFixed(3)})`;
  fillRect(lightCtx, 0, 0, w, h, amb);

  const lights = getLightSources(world, player);
  if (world.darkness > 0.08) {
    lightCtx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < lights.length; i++) {
      const l = lights[i]; const sr = l.radius * scale * (1 + Math.sin(now * 0.011 + i * 2.1) * 0.035);
      fillCircleGrad(lightCtx, (l.x - camera.x) * scale, (l.y - camera.y) * scale, sr * 0.18, sr, [[0, `rgba(0,0,0,${l.strength})`], [0.55, `rgba(0,0,0,${l.strength * 0.72})`], [1, 'rgba(0,0,0,0)']]);
    }
  }
  ctx.drawImage(lightCanvas, 0, 0);

  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const l of lights) {
    if (l.strength >= 0.6) fillCircleGrad(ctx, (l.x - camera.x) * scale, (l.y - camera.y) * scale, 4, l.radius * scale * 0.72, [[0, 'rgba(255,148,45,0.24)'], [0.5, 'rgba(255,100,28,0.09)'], [1, 'rgba(255,80,20,0)']]);
  }
  const b = world.structures.find((s) => s.kind === 'beacon' && s.lit && s.hp > 0);
  if (b) {
    const bx = (b.x - camera.x) * scale; const by = (b.y - 12 - camera.y) * scale;
    fillCircleGrad(ctx, bx, by, 6, 84 * (scale / 2), [[0, 'rgba(255,224,102,0.45)'], [0.5, 'rgba(255,146,43,0.18)'], [1, 'rgba(255,146,43,0)']]);
    const bw = 22 * (scale / 2) * (1 + Math.sin(now * 0.014) * 0.08);
    const bg = ctx.createLinearGradient(bx - bw, 0, bx + bw, 0);
    [[0, 'rgba(255,146,43,0)'], [0.28, 'rgba(255,176,64,0.34)'], [0.5, 'rgba(255,249,219,0.78)'], [0.72, 'rgba(255,176,64,0.34)'], [1, 'rgba(255,146,43,0)']].forEach(([o, c]) => bg.addColorStop(o, c));
    fillRect(ctx, bx - bw, 0, bw * 2, Math.max(0, by), bg);
    fillRect(ctx, bx - bw * 0.18, 0, bw * 0.36, Math.max(0, by), 'rgba(255,252,235,0.68)');
  }
  ctx.restore();

  renderWeatherPass(renderer, state, now);

  ctx.save(); ctx.scale(scale, scale); ctx.translate(-Math.round(camera.x), -Math.round(camera.y));
  for (const w of enemyManager.wolves) {
    if (w.hp <= 0) continue;
    const hover = w.flying ? -6 + Math.sin(now * 0.012 + w.id) * 2.5 : 0;
    if (world.darkness > 0.20 || world.weather.kind === 'fog') {
      const eyeC = w.kind === 'ash_alpha' ? '#5ae2ff' : (w.kind === 'ember_bat' || w.kind === 'cinder_crow') ? '#ffb703'
        : (w.kind === 'fog_stalker' || w.kind === 'ash_wisp') ? COL_TEAL : w.state === 'flee' ? COL_GOLD : '#ff3b4e';
      const ex = w.x + w.facingX * (w.isBoss ? 9 : 6); const ey = w.y - (w.isBoss ? 5 : 3) + hover;
      fillRect(ctx, ex - 1, ey, 2, 2, eyeC); fillRect(ctx, ex + w.facingX * 2, ey, 2, 2, eyeC);
    }
    if (w.state === 'telegraph' || w.state === 'windup') {
      const topY = w.isBoss ? 34 : 22;
      const col = Math.floor(now / 70) % 2 === 0 ? (w.state === 'windup' ? '#ff7b29' : '#ff3b4e') : COL_GOLD;
      fillRect(ctx, w.x - 3, w.y - topY, 6, 10, '#0b0912');
      fillRect(ctx, w.x - 1, w.y - topY + 1, 2, 5, col); fillRect(ctx, w.x - 1, w.y - topY + 8, 2, 2, col);
    }
  }
  for (const p of world.projectiles) { fillRect(ctx, p.x - 4, p.y - 4, 8, 8, '#ff6b2c'); fillRect(ctx, p.x - 2, p.y - 2, 4, 4, COL_YEL); }
  for (const pt of world.particles) if (pt.lit) { ctx.globalAlpha = Math.max(0, Math.min(1, pt.life / pt.maxLife)); fillRect(ctx, pt.x, pt.y, pt.size, pt.size, pt.color); }
  ctx.globalAlpha = 1;
  for (const pop of world.popups) {
    ctx.globalAlpha = Math.max(0, Math.min(1, pop.life / pop.maxLife));
    drawText(ctx, pop.text, pop.x + 1, pop.y + 1, '#0c0a14', 'b7', 'c');
    drawText(ctx, pop.text, pop.x, pop.y, pop.color, 'b7', 'c');
  }
  ctx.globalAlpha = 1; ctx.restore();
}

export function renderWeatherPass(renderer, state, now) {
  const { ctx } = renderer; const { world, camera } = state;
  const cw = renderer.canvas.width; const ch = renderer.canvas.height; const scale = camera.zoom || BASE_WORLD_SCALE;
  if (world.weather.kind === 'rain') {
    for (const [col, lw, dx, dy, rem] of [['rgba(145,195,245,0.42)', 1.6, -4, 13, 1], ['rgba(195,232,255,0.72)', 2.5, -6, 20, 0]]) {
      ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath();
      world.rainDrops.forEach((d, i) => { if (i % 2 === rem) { const sx = (d.x - camera.x) * scale; const sy = (d.y - camera.y) * scale; ctx.moveTo(sx, sy); ctx.lineTo(sx + dx, sy + dy); } });
      ctx.stroke(); ctx.restore();
    }
  } else if (world.weather.kind === 'fog') {
    ctx.save();
    for (let i = 0; i < 5; i++) {
      const drift = ((world.weather.fogPhase * (18 + i * 7) + i * 240) % (cw + 480)) - 240;
      fillCircleGrad(ctx, drift, 85 + i * 135 + Math.sin(now * 0.0008 + i) * 18, 28, 290, [[0, 'rgba(176,216,228,0.30)'], [0.55, 'rgba(148,188,204,0.14)'], [1, 'rgba(140,170,190,0)']]);
    }
    ctx.restore();
  }
}

export function renderOffscreenThreatArrows(renderer, state, now) {
  const { ctx } = renderer; const { world, player, enemyManager, camera } = state;
  const cw = renderer.canvas.width; const ch = renderer.canvas.height; const scale = camera.zoom || BASE_WORLD_SCALE;
  const maxDetect = world.structures.some((s) => s.kind === 'watchtower' && s.hp > 0) ? 860 : 340;
  const tagMap = { ash_lord: 'BOSS', ash_wisp: 'WISP', bramble_hound: 'HOUND', cinder_crow: 'CROW', ash_spitter: 'SPIT', fog_stalker: 'STLK', ember_bat: 'BAT' };

  for (const w of enemyManager.wolves) {
    if (w.hp <= 0 || w.state === 'retreat' || Math.hypot(w.x - player.x, w.y - player.y) > maxDetect) continue;
    const sx = (w.x - camera.x) * scale; const sy = (w.y - camera.y) * scale;
    if (sx >= 10 && sx <= cw - 10 && sy >= 10 && sy <= ch - 10) continue;
    const ax = Math.max(36, Math.min(cw - 36, sx)); const ay = Math.max(36, Math.min(ch - 36, sy));
    const col = w.isBoss ? COL_GOLD : w.kind === 'ash_spitter' ? COL_ORG : (w.kind === 'fog_stalker' || w.kind === 'ash_wisp') ? COL_TEAL : '#ff3b4e';
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(Math.atan2(sy - ch / 2, sx - cw / 2));
    ctx.globalAlpha = 0.8 + 0.2 * Math.sin(now * 0.012 + w.id);
    for (const [c, pts] of [['#0b0912', [22,0,-14,-13,-7,0,-14,13]], [col, [18,0,-11,-10,-5,0,-11,10]]]) {
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); ctx.lineTo(pts[2], pts[3]); ctx.lineTo(pts[4], pts[5]); ctx.lineTo(pts[6], pts[7]); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    const lx = ax > cw - 80 ? ax - 24 : ax < 80 ? ax + 24 : ax;
    const ly = ay > ch - 48 ? ay - 22 : ay + 24;
    fillRect(ctx, lx - 24, ly - 10, 48, 15, 'rgba(11,9,18,0.88)');
    drawText(ctx, tagMap[w.kind] ?? 'WOLF', lx, ly + 2, col, 'b12', 'c');
  }
}

function drawPanel(ctx, x, y, w, h, border = '#5a4e6e') {
  fillRect(ctx, x, y, w, h, 'rgba(18,16,26,0.88)');
  strokeRect(ctx, x, y, w, h, '#0b0912', 4);
  strokeRect(ctx, x + 2, y + 2, w - 4, h - 4, border, 2);
}

function drawBox(ctx, x, y, w, h, bg, bd, lw = 2) {
  fillRect(ctx, x, y, w, h, bg);
  strokeRect(ctx, x, y, w, h, bd, lw);
}

function drawMeterBar(ctx, x, y, w, h, label, val, maxVal, col, warn = false) {
  drawText(ctx, label, x, y + 13, '#e9e2d0', 'b13');
  drawText(ctx, `${Math.ceil(val)}/${maxVal}`, x + w, y + 13, '#f8f9fa', 'b13', 'r');
  const by = y + 18; const bh = h - 18; const pw = (w - 4) * Math.max(0, Math.min(1, val / maxVal));
  fillRect(ctx, x, by, w, bh, '#0e0c16');
  fillRect(ctx, x + 2, by + 2, pw, bh - 4, warn ? '#ff4d4d' : col);
  fillRect(ctx, x + 2, by + 2, pw, 3, 'rgba(255,255,255,0.22)');
}

export function renderPixelHud(renderer, state, now) {
  const { ctx, sprites, uiHits } = renderer; const { world, player, enemyManager } = state;
  const cw = renderer.canvas.width; const ch = renderer.canvas.height;
  const t = (s, x, y, c, f, a) => drawText(ctx, s, x, y, c, f, a);
  const bx = (x, y, w, h, bg, bd, lw) => drawBox(ctx, x, y, w, h, bg, bd, lw);
  Object.assign(uiHits, { craftCards: [], craftTabs: [], craftToggleBtn: null, hotbarSlots: [], bandageBtn: null, salveBtn: null, merchantOffers: [], merchantCloseBtn: null });
  ctx.save(); ctx.imageSmoothingEnabled = false;

  drawPanel(ctx, 16, 12, 250, 162);
  const pulse = Math.floor(now / 260) % 2 === 0;
  const hpTag = player.armor > 0 && player.hasRainCloak ? 'HP [ARM+CLK]' : player.armor > 0 ? 'HP [ARMOR]' : player.hasRainCloak ? 'HP [CLOAK]' : 'HP';
  for (const [y, lbl, v, mv, col, w] of [
    [20, hpTag, player.hp, player.maxHp, '#e04f5f', false],
    [56, 'HUNGER', player.hunger, player.maxHunger, '#e69f3a', false],
    [92, 'THIRST', player.thirst, player.maxThirst, '#4dabf7', player.thirst < 22 && pulse],
    [128, `FIRE T${world.campfire.tier}`, world.campfire.fuel, world.campfire.maxFuel, '#ff7b29', world.campfire.fuel < 22 && pulse],
  ]) drawMeterBar(ctx, 30, y, 222, 30, lbl, v, mv, col, w);

  drawPanel(ctx, cw - 274, 12, 258, 166);
  const [pTxt, pCol] = ({ day: ['DAYLIGHT', COL_GOLD], dusk: ['DUSK FALLS', '#ff924c'], night: ['NIGHT HUNT', '#8bb8ff'], dawn: ['DAWN BREAKS', '#ffb5a7'] })[world.phase] ?? ['DAYLIGHT', COL_GOLD];
  t(`NIGHT ${Math.min(MAX_NIGHTS, world.day)}/${MAX_NIGHTS} · ${pTxt}`, cw - 258, 34, pCol, 'b15');
  fillRect(ctx, cw - 258, 42, 226, 10, '#0d0b14'); fillRect(ctx, cw - 256, 44, 111, 6, '#e09f3e'); fillRect(ctx, cw - 145, 44, 111, 6, '#3a5a99');
  fillRect(ctx, cw - 258 + world.timeOfDay * 222, 40, 4, 14, '#ffffff');
  const biome = getBiomeAt(world, player.x, player.y); const wKind = world.weather.kind;
  t(`${wKind.toUpperCase()} · ${biome === 'ash_wastes' ? 'ASH WASTES' : biome === 'transition' ? 'SCORCH EDGE' : 'FOREST'}`, cw - 258, 70, wKind === 'rain' ? COL_SKY : wKind === 'fog' ? '#9be7d8' : COL_YEL, 'b11');
  const q = getBeaconQuestStatus(world, player);
  t(q.label, cw - 258, 91, (q.stage === 'unlit' || q.stage === 'lit') ? COL_YEL : q.stage === 'ready' ? COL_MINT : COL_ORG, 'b12');
  t(q.detail, cw - 258, 108, '#d4d0e0');
  t('GOAL: SURVIVE 7 NIGHTS OR LIGHT BEACON', cw - 258, 130, COL_GOLD, 'b10');
  t(`REPELLED:${world.stats.wolvesRepelled}`, cw - 258, 158, '#d4d0e0', 'b12');
  t(`BUILT:${world.stats.structuresBuilt}`, cw - 30, 158, '#d4d0e0', 'b12', 'r');

  const bannerOn = world.threatBanner && world.threatBanner.timer > 0;
  if (bannerOn) {
    drawPanel(ctx, (cw - 580) / 2, 12, 580, 58, '#ff6b4a');
    t(world.threatBanner.title, cw / 2, 35, COL_GOLD, 'b17', 'c');
    t(world.threatBanner.detail, cw / 2, 56, '#f8f9fa', 'b13', 'c');
  }
  const boss = enemyManager.wolves.find((w) => w.isBoss && w.hp > 0);
  if (boss) {
    const x0 = (cw - 440) / 2; const y0 = bannerOn ? 74 : 14;
    drawPanel(ctx, x0, y0, 440, 42, COL_GOLD);
    drawMeterBar(ctx, x0 + 14, y0 + 5, 412, 30, 'ASH CHIEFTAIN BOSS', boss.hp, boss.maxHp, COL_ORG);
  }

  const cx0 = 16; const cy0 = 180;
  if (state.ui?.craftOpen === false) {
    drawPanel(ctx, cx0, cy0, 114, 26, COL_MINT);
    t('[+] CRAFT [`]', cx0 + 57, cy0 + 17, COL_GOLD, 'b11', 'c');
    uiHits.craftToggleBtn = { x: cx0, y: cy0, w: 114, h: 26 };
  } else {
    const tab = state.ui?.craftTab || 'camp';
    drawPanel(ctx, cx0, cy0, 312, 210);
    [['camp', 'CAMP(10)', COL_GOLD], ['gear', 'GEAR(10)', COL_TEAL], ['build', 'BUILD(4)', '#ffa94d']].forEach(([tid, tlbl, tcol], i) => {
      const tx = cx0 + 8 + i * 82; const ty = cy0 + 6; const act = tab === tid;
      bx(tx, ty, 78, 20, act ? '#352e4a' : '#1b1828', act ? tcol : COL_BDR);
      t(tlbl, tx + 39, ty + 14, act ? tcol : COL_DIM, 'b10', 'c');
      uiHits.craftTabs.push({ id: tid, x: tx, y: ty, w: 78, h: 20 });
    });
    const tog = { x: cx0 + 258, y: cy0 + 6, w: 46, h: 20 };
    bx(tog.x, tog.y, tog.w, tog.h, '#262036', '#6c6382', 1);
    t('[-] `', tog.x + 23, tog.y + 14, '#cfc9dc', 'b10', 'c');
    uiHits.craftToggleBtn = tog;

    if (tab === 'build') {
      BUILD_RECIPES.forEach((r, i) => {
        const ry = cy0 + 32 + i * 42; const ok = canCraftRecipe(world, player, r.id).ok;
        bx(cx0 + 10, ry, 292, 38, ok ? 'rgba(72,62,44,0.88)' : COL_DARK, ok ? '#ffa94d' : COL_BDR);
        t(r.label, cx0 + 18, ry + 15, ok ? COL_WARM : COL_DIM, 'b12');
        t(r.shortCost, cx0 + 294, ry + 15, ok ? COL_GOLD : COL_MUT, 'b11', 'r');
        t(r.resultLabel, cx0 + 18, ry + 30, ok ? COL_LIME : COL_MUT, '10');
        uiHits.craftCards.push({ id: r.id, x: cx0 + 10, y: ry, w: 292, h: 38 });
      });
    } else {
      CRAFT_RECIPES.filter((r) => r.tier === (tab === 'gear' ? 2 : 1)).forEach((r, i) => {
        const rx = cx0 + 8 + Math.floor(i / 5) * 152; const ry = cy0 + 32 + (i % 5) * 34;
        const ok = canCraftRecipe(world, player, r.id).ok;
        const costL = r.id === 'upgrade_fire' ? (getCampfireUpgradeCost(world.campfire.tier)?.label ?? 'MAX') : r.shortCost;
        bx(rx, ry, 144, 31, ok ? (r.requiresWorkbench ? 'rgba(42,92,98,0.85)' : 'rgba(65,92,68,0.80)') : COL_DARK, ok ? (r.requiresWorkbench ? COL_TEAL : COL_MINT) : COL_BDR);
        t(r.key ? `[${r.key}] ${r.label}` : r.label, rx + 5, ry + 12, ok ? COL_WARM : COL_DIM, 'b11');
        t(`${costL} > ${r.resultLabel}`, rx + 5, ry + 25, ok ? COL_LIME : COL_MUT, '10');
        uiHits.craftCards.push({ id: r.id, x: rx, y: ry, w: 144, h: 31 });
      });
    }
  }

  if (state.ui?.merchantOpen && world.merchant?.present) {
    const mx = cw - 340; const my = 184;
    drawPanel(ctx, mx, my, 324, 256, COL_GOLD);
    t('WANDERING MERCHANT · TRADE', mx + 12, my + 20, COL_GOLD, 'b12');
    const cb = { x: mx + 296, y: my + 7, w: 20, h: 18 };
    fillRect(ctx, cb.x, cb.y, cb.w, cb.h, '#4a2b34'); t('X', cb.x + 10, cb.y + 13, COL_GOLD, 'b11', 'c');
    uiHits.merchantCloseBtn = cb;
    const mIcon = { salve: sprites.iconSalve, blade: sprites.iconObsidianBlade, beacon_fuel: sprites.iconBeaconFuel };
    MERCHANT_OFFERS.forEach((off, i) => {
      const det = getOfferDetails(player, off); const ok = canExecuteTrade(world, player, off.id).ok;
      const box = { id: off.id, x: mx + 10, y: my + 32 + i * 64, w: 304, h: 56 };
      bx(box.x, box.y, box.w, box.h, ok ? 'rgba(52,82,62,0.92)' : COL_DARK, ok ? COL_MINT : COL_BDR);
      bx(box.x + 8, box.y + 10, 36, 36, '#14111d', ok ? COL_GOLD : '#534a66');
      drawSprite(ctx, mIcon[off.id], box.x + 13, box.y + 15, 26, 26);
      t(`[${i + 1}] ${det.label}`, box.x + 52, box.y + 22, ok ? COL_WARM : COL_DIM, 'b13');
      t(`Cost: ${det.costLabel}`, box.x + 52, box.y + 42, ok ? COL_GOLD : COL_MUT, '11');
      t(det.rewardLabel, box.x + box.w - 10, box.y + 21, COL_MINT, 'b11', 'r');
      if (ok) { fillRect(ctx, box.x + box.w - 46, box.y + 30, 36, 17, '#2b8a3e'); t('BUY', box.x + box.w - 28, box.y + 42, COL_WARM, 'b10', 'c'); }
      uiHits.merchantOffers.push(box);
    });
    t('Click BUY or [1]-[3] · [O] Close', mx + 162, my + 240, '#cfc9dc', '11', 'c');
  }

  const slotCount = getActiveHotbarCount(player); const slotS = 46; const totalW = slotCount * slotS + (slotCount - 1) * 5;
  const barX = Math.round((cw - totalW) / 2); const barY = ch - 82;
  const sX = Math.round((cw - 708) / 2); const sY = barY - 38;
  const inv = player.inventory;
  drawPanel(ctx, sX, sY, 708, 26, '#5c6670');
  for (const [ox, txt, col] of [
    [10, `FE:${inv.iron ?? 0}`, '#a5d8ff'], [60, `SH:${inv.ember_shard ?? 0}`, COL_ORG],
    [112, `MUSH:${inv.cinder_mushroom ?? 0}`, '#ffa94d'], [178, `OBS:${inv.obsidian ?? 0}`, '#b197fc'],
    [236, `FUEL:${inv.beacon_fuel ?? 0}`, COL_GOLD],
    [486, player.weaponTier >= 2 ? 'OBS BLADE' : player.axeTier >= 2 ? 'IRON AXE' : 'STONE AXE', player.weaponTier >= 2 ? '#d0bfff' : player.axeTier >= 2 ? COL_SKY : '#6c657d'],
    [566, player.hasLantern ? 'LANTERN' : 'NO LANT', player.hasLantern ? COL_YEL : '#6c657d'],
    [634, player.hasRainCloak ? 'CLOAK' : 'NO CLK', player.hasRainCloak ? COL_SKY : '#6c657d'],
  ]) t(txt, sX + ox, sY + 17, col, 'b11');

  const bdgC = inv.bandage ?? 0; const slvC = inv.healing_salve ?? 0;
  for (const [key, xPos, bg, lbl, active, col] of [
    ['bandageBtn', sX + 298, bdgC > 0 ? '#2b5838' : '#262134', `[Z] BDG:${bdgC}`, bdgC > 0, COL_MINT],
    ['salveBtn', sX + 390, slvC > 0 ? '#1f5e52' : '#262134', `[Y] SLV:${slvC}`, slvC > 0, COL_TEAL],
  ]) {
    uiHits[key] = { x: xPos, y: sY + 4, w: 86, h: 18 };
    fillRect(ctx, xPos, sY + 4, 86, 18, bg);
    t(lbl, xPos + 6, sY + 17, active ? col : COL_DIM, 'b11');
  }

  drawPanel(ctx, barX - 10, barY - 8, totalW + 20, slotS + 34);
  const iconM = {
    axe: player.weaponTier >= 2 ? sprites.iconObsidianBlade : player.axeTier >= 2 ? sprites.iconIronAxe : sprites.iconAxe,
    torch: sprites.iconTorch, wood: sprites.iconWood, berries: sprites.iconBerry, stone: sprites.iconStone,
    pelt: sprites.iconPelt, spikes: sprites.iconSpikes, trap: sprites.iconTrap, spikes_mk2: sprites.iconSpikesMk2, snare: sprites.iconSnare,
  };
  for (let i = 0; i < slotCount; i++) {
    const slot = HOTBAR_SLOTS[i]; const sx = barX + i * (slotS + 5); const act = player.activeSlot === i;
    bx(sx, barY, slotS, slotS, act ? '#3a334d' : '#1f1c2c', act ? COL_GOLD : '#534a66', act ? 3 : 2);
    if (iconM[slot.id]) drawSprite(ctx, iconM[slot.id], sx + 8, barY + 5, 30, 30);
    t(slot.key, sx + 4, barY + 12, '#c5bfd4', 'b11');
    const cnt = slot.infinite ? 'INF' : String(inv[slot.id] ?? 0);
    t(cnt, sx + slotS - 4, barY + slotS - 4, (slot.infinite || Number(cnt) > 0) ? '#ffffff' : '#6c657d', 'b11', 'r');
    uiHits.hotbarSlots.push({ index: i, x: sx, y: barY, w: slotS, h: slotS });
  }
  if (player.hasCanteen) {
    const cx = barX + totalW + 18; drawPanel(ctx, cx, barY - 6, 118, 48, '#4dabf7');
    drawSprite(ctx, sprites.iconCanteen, cx + 8, barY + 4, 28, 28);
    t('CANTEEN', cx + 42, barY + 15, '#a5d8ff', 'b11');
    t(`${player.canteenCharges}/${player.canteenMax} [E]`, cx + 42, barY + 32, '#ffffff', 'b13');
  }
  t('WASD Move · LMB Act · Tab Panel · ` Collapse · -/= Zoom · O Trade · E Interact · Z/Y Heal · SPACE Torch · N Beacon', cw / 2, barY + slotS + 18, '#d4cedf', '11', 'c');
  ctx.restore();
}

export function renderOverlay(renderer, state) {
  const { ctx, uiHits } = renderer; const cw = renderer.canvas.width; const ch = renderer.canvas.height;
  uiHits.playBtn = null; uiHits.restartBtn = null;
  if (state.mode === 'playing' && !state.paused) return;
  ctx.save(); fillRect(ctx, 0, 0, cw, ch, 'rgba(10,11,20,0.64)');
  const bx = (cw - 520) / 2; const by = (ch - 300) / 2;
  drawPanel(ctx, bx, by, 520, 300, COL_ORG);
  const lines = (arr) => arr.forEach(([dy, txt, col, f]) => drawText(ctx, txt, cw / 2, by + dy, col, f, 'c'));
  const btn = (lbl, fill, key) => {
    const x = (cw - 220) / 2; const y = by + 214;
    drawBox(ctx, x, y, 220, 48, fill, COL_GOLD, 3);
    drawText(ctx, lbl, cw / 2, y + 31, '#fff9db', 'b19', 'c'); uiHits[key] = { x, y, w: 220, h: 48 };
  };
  const st = state.world.stats;
  if (state.mode === 'title') {
    lines([[66, 'EMBERKEEP', COL_GOLD, 'b42'], [96, 'KEEPER OF THE LAST CAMPFIRE', '#e2dcd0', 'b15'],
      [134, 'Forage forest & Ash Wastes for iron, shards, mushrooms & obsidian.', '#b9b2c9', '13'],
      [156, 'Craft 20 recipes, build 4 camp structures, trade with the Merchant,', '#b9b2c9', '13'],
      [178, 'repel 9 threats & endure 7 nights or light the Beacon!', '#b9b2c9', '13']]);
    btn('START SURVIVAL', '#d96b27', 'playBtn');
  } else if (state.mode === 'victory') {
    lines([[64, 'EMBERKEEP SAVED', COL_GOLD, 'b34'],
      [98, state.world.quest?.victoryReason === 'beacon_lit' ? 'THE BEACON BLAZES ACROSS THE WASTES!' : 'YOU ENDURED ALL 7 NIGHTS!', COL_MINT, 'b16'],
      [142, `Day ${Math.min(MAX_NIGHTS, state.world.day)}/${MAX_NIGHTS} · Slain:${st.wolvesSlain} · Built:${st.structuresBuilt}`, '#e2dcd0', '14'],
      [170, `Iron:${st.gatheredIron} · Obs:${st.gatheredObsidian} · Trades:${st.tradesCompleted}`, '#e2dcd0', '14']]);
    btn('PLAY AGAIN [R]', '#2b8a3e', 'restartBtn');
  } else if (state.mode === 'gameover') {
    const msg = ({ fire_out: 'THE LAST CAMPFIRE WENT OUT', starved: 'STARVED IN THE WILDERNESS', dehydrated: 'PARCHED IN THE WILDERNESS' })[state.world.gameOverReason] ?? 'CLAIMED BY NIGHT CREATURES';
    lines([[64, 'NIGHT PREVAILED', '#ff6b6b', 'b34'], [98, msg, COL_GOLD, 'b16'],
      [142, `Days Reached: ${state.world.day} · Trades: ${st.tradesCompleted}`, '#e2dcd0', '15'],
      [170, `Repelled: ${st.wolvesRepelled} · Built: ${st.structuresBuilt}`, '#e2dcd0', '15']]);
    btn('PLAY AGAIN [R]', '#c94a4a', 'restartBtn');
  } else if (state.paused) {
    lines([[135, 'PAUSED', COL_GOLD, 'b36'], [178, 'Press [P] to resume · [R] to restart', '#e2dcd0', '16']]);
  }
  ctx.restore();
}

export function renderFrame(renderer, state, now) {
  renderWorldScene(renderer, state, now);
  renderLightingPass(renderer, state, now);
  if (state.mode === 'playing') { renderOffscreenThreatArrows(renderer, state, now); renderPixelHud(renderer, state, now); }
  renderOverlay(renderer, state);
}
