// Procedural pixel-art sprites (RLE-packed), lighting pass, world rendering, and pixel HUD.

import { BUILD_RECIPES, CRAFT_RECIPES, canCraftRecipe, getCampfireUpgradeCost, validatePlacement } from './craft.js';
import { getActiveHotbarCount, HOTBAR_SLOTS } from './player.js';
import { getLightSources } from './world.js';
import { getBiomeAt } from './biome.js';
import { getBeaconQuestStatus, MAX_NIGHTS } from './quest.js';
import { canExecuteTrade, getMerchantLine, getOfferDetails, MERCHANT_OFFERS } from './merchant.js';

const WORLD_SCALE = 2;
const R = Math.round;
const K = '#14101d';
const F = (c, x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
const ST = (c, x, y, w, h, col, lw = 2) => { c.strokeStyle = col; c.lineWidth = lw; c.strokeRect(x, y, w, h); };
const T = (c, txt, x, y, col, f = '11', al = 'l') => {
  c.font = f[0] === 'b' ? `bold ${f.slice(1)}px monospace` : `${f}px monospace`;
  c.fillStyle = col;
  c.textAlign = al === 'r' ? 'right' : al === 'c' ? 'center' : 'left';
  c.fillText(txt, x, y);
};
const shad = (c, x, y, rx, ry, a = 0.35) => {
  c.fillStyle = `rgba(12,14,22,${a})`;
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill();
};

function makeSprite(w, h, fn) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false; fn(ctx); return c;
}

function drawPixelGrid(ctx, rows, pal, ox = 0, oy = 0) {
  const list = rows.split('|');
  for (let y = 0; y < list.length; y++) {
    const row = list[y].replace(/(\d+)([^\d|])/g, (_, n, ch) => ch.repeat(Number(n)));
    for (let x = 0; x < row.length; x++) {
      const col = pal[row[x]];
      if (col) F(ctx, ox + x, oy + y, 1, 1, col);
    }
  }
}

export function buildPixelSprites() {
  const s = {};
  const keepP = { k: K, h: '#4a6b53', H: '#6b9470', d: '#2f4538', s: '#f2c9a0', e: '#201a29', c: '#c97a3d', C: '#e8a254', b: '#5c4033', l: '#3b2820' };
  const fireP = { k: K, w: '#6e472b', W: '#96633c', a: '#2c2533', s: '#7e8ba3', S: '#b5c2d6', d: '#4f5a70', g: '#ff922b', G: '#ffd166' };
  const wolfP = { k: '#090810', d: '#1b182b', m: '#2c2845', h: '#443f66', e: '#ff3b4e', E: '#ffd166' };
  const batP = { k: K, d: '#3b1d2a', m: '#6e2c3e', f: '#ff7b29', e: '#ffd166' };
  const fogP = { k: '#090c12', d: '#1f2d38', m: '#38515e', h: '#7da1ab', e: '#74f2ce', E: '#e6fff9' };
  const crowP = { k: K, d: '#2d232e', o: '#ff7b29', e: '#ffd166', b: '#e8a254' };

  const grids = [
    ['keeperIdle', 16, 18, 0, 1, keepP, '6.4k|5.k4Hk|4.kHH3hHk|4.kHh3shk|4.kHseseek|4.kH4sHk|5.k4Ck|4.k6ck|3.kd6hdk|3.kdhhbbhhdk|3.kd6hdk|4.k6dk|4.kddkkddk|5.kb..bk|5.kl..lk|5.kk..kk'],
    ['keeperWalk', 16, 18, 0, 1, keepP, '6.4k|5.k4Hk|4.kHH3hHk|4.kHh3shk|4.kHseseek|4.kH4sHk|5.k4Ck|4.k6ck|3.kd6hdk|3.kdhhbbhhdk|3.kd6hdk|4.k6dk|4.kddkkddk|4.kb4.bk|4.kl4.lk|4.kk4.kk'],
    ['merchant', 16, 18, 0, 2, { k: K, i: '#3b4a7a', G: '#ffd166', s: '#f2c9a0', e: '#201a29', b: '#8c5834', d: '#283154' }, '5.6k|4.k6ik|3.kiGG4ik|3.kGssssGk|3.kiseseik|4.k4sk|3.k6ik|2.kbk4ik|2.kbkGGbbk|2.kbk4ik|3.k6dk|4.kddkkddk|5.kb..bk|5.kk..kk'],
    ['tree', 24, 28, 0, 2, { k: '#13171d', T: '#785337', d: '#1d4030', m: '#2c5c3e', l: '#46824e', h: '#6ba85a', t: '#5a3d28' }, '11.kk|10.khhk|9.khllhk|8.khlmmllk|8.k6mdk|7.khll3mdk|6.kh3l4mdk|5.khl7mddk|4.k6m5dk|5.khll5mddk|4.kh3l7mdk|3.khl9m3dk|2.k6m7dk|4.khll7mddk|3.kh3l9mdk|2.khl11m3dk|.k4m13dk|2.9kTT8k|10.kTTk|10.kTtk|10.kTtk|10.kttk|9.kT3tk|9.6k'],
    ['deadTree', 24, 28, 0, 10, { k: K, d: '#362a33', m: '#594854', E: '#ff7b29' }, '9.kk|8.kddk5.kk|7.kdmddk3.kddk|8.kkmdk2.kdmdk|4.kk4.km3kdmk|3.kddk3.k4mddk|3.kdmd3kmmddmmk|4.kkd5mddmk|6.3kmmddmdk|8.kmmddmdk|8.kmmddmdk|8.kmddEmdk|8.kmmddmdk|7.kdm4dmdk|6.12k'],
    ['bushFull', 18, 16, 0, 2, { k: '#13171d', d: '#244d33', m: '#377043', l: '#569c55', r: '#e63956', R: '#ff8fa3' }, '5.7k|3.kk7lkk|2.k3lmllmmlmlk|.kllRrl3mrRmmlk|.kmrrl4mrrlmdk|kl4mll4mllmdk|k4mlrRlmmlrRlmdk|k4mlrrlmmlrrlmdk|kdmmd10mddk|.kdd4mRr4mddk|.k5dmmrr5dk|2.k12dk|3.12k'],
    ['rock', 20, 18, 0, 5, { k: '#181822', h: '#c0cbdc', m: '#8b9bb4', d: '#5a6988', s: '#3a4466' }, '6.7k|4.kk7hkk|3.k4h7mk|2.khh8mddmk|.khh6m6dmk|.kh3m9dssk|k4m5d7sk|km6d9sk|kdd13sk|.k13sk|2.13k'],
    ['cinderMushroom', 16, 14, 1, 3, { k: K, O: '#ff7b29', Y: '#ffd166', s: '#9d95ad', d: '#5c5470' }, '4.6k|2.kkOYYOkk|.kOO4OOk|.kO6OOk|2.6k|5.kssk|5.kssk|4.kkddkk|4.6k'],
    ['campfireT1', 24, 22, 1, 11, fireP, '8.6k|6.kk6skk|5.ksS7aSdk|4.ksaaW4wWaaSdk|3.kssawW4wWwaassk|3.kdd11addk|4.k13dk|5.13k'],
    ['campfireT2', 24, 22, 1, 10, fireP, '6.10k|4.kkSS6sSSkk|3.kSSss7assSk|2.kSsaW9wWaSk|2.kssaww7awassk|2.kdd4aW3wW4adk|3.kddss8asdk|4.kk10dkk|6.10k'],
    ['campfireT3', 24, 22, 1, 10, fireP, '5.12k|3.kkSSGg4sgGSSkk|2.kSSsG8aGsSSk|.kSsaaW8wWaaSSk|.kSgaa9wWaagSk|.kddaag9agaddk|2.kddssGg4sgGssddk|3.kk12dkk|5.12k'],
    ['standingTorch', 12, 20, 0, 9, { k: K, s: '#5c6b82', w: '#7c5333' }, '4.4k|3.k4sk|3.k4wk|4.kwwk|4.kwwk|4.kwwk|4.kwwk|4.kwwk|4.4k'],
    ['spikes', 20, 18, 1, 5, { k: K, l: '#e2b679', w: '#b07b48', d: '#6e472b', b: '#4a3121' }, '4.kk6.kk|3.kllk4.kllk|3.klwk4.klwk|2.kllwk4.klwdk|2.klwwk.kk.kwwdk|.kllwwkkllkkwwddk|.kl3wklwwlkwwddk|.k4wklwwlk3wdk|kk4bk4wk3bdkk|k6d4w5dk|.16k'],
    ['spikesMk2', 20, 18, 1, 5, { k: K, H: '#e7f5ff', B: '#74c0fc', w: '#8c5834', d: '#4f3320', b: '#3b4459', l: '#b8c4d4' }, '4.kk6.kk|3.kHHk4.kHHk|3.kBBk4.kBBk|2.kHHBk4.kBBdk|2.kBBwk.kk.kwwdk|.kHHwwkkHHkkwwddk|.kB3wklwwlkwwddk|kk4bk4wk3bdkk|k6d4w5dk|.16k'],
    ['workbench', 22, 20, 0, 7, { k: K, W: '#d9a36a', w: '#a36f41', d: '#664023', b: '#4a3121', T: '#8c9eb5', H: '#e2ebf5', m: '#5d6c82' }, '4.14k|3.k14Wk|2.kWW5wTT5wWWk|2.kWWwwHwwTTwwmmwWWk|2.k16dk|3.kbbk8.kbbk|3.kbb10kbbk|3.kddk8bkddk|3.kbbk8.kbbk|3.kddk8.kddk|3.4k8.4k'],
    ['bearTrapOpen', 18, 16, 0, 5, { k: K, s: '#b8c4d4', d: '#66758c', r: '#d64550' }, '4.kk6.kk|3.ksskk2.kkssk|2.kskksskksskksk|.ksdk2.4k2.kdsk|.ksdk.k4rk.kdsk|.ksdk2.4k2.kdsk|2.kskksskksskksk|3.ksskk2.kkssk|4.10k'],
    ['bearTrapSnapped', 18, 16, 0, 6, { k: K, s: '#d0dbe8', d: '#5d6b80', r: '#e03e52' }, '|5.8k|4.kss4kssk|3.ksds4ksksk|3.k10rk|4.k8dk|5.8k'],
    ['snare', 18, 14, 1, 5, { k: K, c: '#e6be8a', w: '#8c5834', R: '#e63956' }, '12.kk|3.6k3.kwk|2.kcc4ck2.kwk|.kc6.ck.kwk|2.kccRRck2.kwk|3.6k3.kk'],
    ['wolfA', 22, 16, 0, 3, wolfP, '11.kk..kk|10.kmmkkmmk|4.6k7mk|2.kk13mhk|.kdd11meEmk|kdd15mk|kd10m5dk|.kkdmm4dmm5k|2.kdkdk..kdkdk|.kdk.dk..kdk.dk|.kk..kk..kk..kk'],
    ['wolfB', 22, 16, 0, 3, wolfP, '11.kk..kk|10.kmmkkmmk|4.6k7mk|2.kk13mhk|.kdd11meEmk|kdd15mk|kd10m5dk|.kkdmm4dmm5k|3.kdkdk.kdkdk|2.kdk..dk..kdk|2.kk3.kk3.kk'],
    ['alphaWolf', 24, 18, 0, 4, { k: '#090810', d: '#242038', m: '#3d375c', h: '#c8c4dc', e: '#38d9ff', E: '#e7f9ff' }, '12.kk..kk|5.kh..khkmmkkmmk|3.kkhmkhmk7mk|2.kdd13mhk|.kdd14meEk|kdd17mk|kdd12m4dk|.kkd3m4d3m5k|2.kdkdk3.kdkdk|.kdk.dk3.kdk.dk|.kk..kk3.kk..kk'],
    ['emberBatA', 18, 14, 0, 3, batP, '.kk12.kk|kmmk10.kmmk|k3mk2.4k2.k3mk|.k3mkkmddmkk3mk|2.k3dmdeedm3dk|3.kkdd4mddkk|5.kk4fkk|7.4k'],
    ['emberBatB', 18, 14, 0, 4, batP, '7.4k|5.kkmddmkk|4.kdmdeedmdk|2.kkdd6mddkk|.k3mkd4fdk3mk|kmmkk2.4k2.kkmmk|.kk12.kk'],
    ['fogStalkerA', 24, 24, 1, 5, fogP, '8.6k|6.kk6hkk|5.khh6mhhk|4.khmdd4kddmhk|4.khdkeEkkEekdhk|4.khm8dmhk|3.kdd10mddk|2.kddmm8hmmddk|.khdmm10dmmdhk|.kdmmd11mdmdk|2.kdkdmm8dmdkdk|2.kk.k3dk..k3dk..kk|5.kddk4.kddk|5.kddk4.kddk|5.4k4.4k'],
    ['fogStalkerB', 24, 24, 1, 5, fogP, '8.6k|6.kk6hkk|5.khh6mhhk|4.khmdd4kddmhk|4.khdkeEkkEekdhk|4.khm8dmhk|3.kdd10mddk|2.kddmm8hmmddk|.khdmm10dmmdhk|.kdmmd11mdmdk|2.kdkdmm8dmdkdk|4.kk3dk..k3dkk|4.kddk6.kddk|4.4k6.4k'],
    ['ashSpitter', 18, 18, 2, 4, { k: K, O: '#ff7b29', o: '#c95322', d: '#3d2c3e', Y: '#fff3bf' }, '4.6k|3.kOOooOOk|2.kO7dok|2.kOdkYYkdOok|3.k7dok|2.kkddOOddkk|.k4dOO4dk|2.kdd4kddk|3.kk4.kk'],
    ['cinderCrow', 18, 14, 0, 3, crowP, '2.kk8.kk|.koook4.koook|kddddkk4kddddk|.kddddkddedddkbb|2.kkdd6dk|5.kddkddk|5.kk2.kk'],
    ['cinderCrowDive', 18, 14, 1, 4, crowP, '5.4k|3.kkddddkk|2.koodddedkbb|.koood6dk|3.kk6dk|6.4k'],
    ['brambleHound', 18, 14, 1, 3, { k: K, d: '#3d5234', g: '#82b356', e: '#ff3b4e' }, '8.kk.kk|5.kggkddk|2.kkdddddkdddk|.kdgddddddeddk|kdddddddddk|kdd4d3dk|.kdkdk.kdkdk|.kk.kk.kk.kk'],
    ['ashWisp', 16, 18, 0, 2, { k: K, c: '#4dabf7', C: '#a5f3fc', e: '#ffe066', d: '#343a40' }, '4.6k|3.k6ck|2.kcCCCCck|2.kcCeeCck|2.kcccccck|3.k4dk|3.kdCCdk|2.kddCCddk|2.kd.dd.dk|4.k..k'],
    ['iconWood', 12, 12, 0, 1, { k: K, W: '#c68b59', w: '#8c5834', c: '#e6be8a' }, '|3.6k|2.k6Wk|.kW5wWck|.k6wcck|2.8k|2.k6Wk|.kW5wWck|.k6wcck|2.8k'],
    ['iconBerry', 12, 12, 0, 1, { k: K, g: '#52b788', R: '#ff8fa3', r: '#e63956', d: '#9e1932' }, '5.3k|4.k3gk|3.6k|2.kRRrrRRk|.kR7rk|.k8rk|2.k4rddk|3.k4dk|4.4k'],
    ['iconStone', 12, 12, 0, 2, { k: K, H: '#d8e2ef', m: '#9ba9be', d: '#66758c', s: '#434d61' }, '|4.4k|2.kk4Hkk|.kHH4mddk|.kH5mddk|.km6dsk|2.k6sk|3.6k'],
    ['iconTorch', 12, 12, 0, 1, { k: K, Y: '#fff3bf', O: '#ff922b', s: '#7d8ca3', w: '#8c5834' }, '5.kk|4.kYYk|3.kYOOYk|4.kOOk|4.kssk|4.kwwk|4.kwwk|4.kwwk|4.kwwk|5.kk'],
    ['iconAxe', 12, 12, 0, 1, { k: K, H: '#dee7f2', m: '#8b9bb4', w: '#9c663b', d: '#664023' }, '6.4k|5.kHHmmk|4.kHH3mk|4.kmmwwdk|5.kkwwk|6.kwwk|5.kwwk|4.kwwk|3.kwwk|3.3k'],
    ['iconIronAxe', 12, 12, 0, 1, { k: K, I: '#e7f5ff', B: '#74c0fc', m: '#5c7cfa', w: '#9c663b', d: '#664023' }, '5.5k|4.kIIBBmk|3.kIIBBmmk|3.kmmwwdk|4.kkwwk|5.kwwk|4.kwwk|3.kwwk|2.kwwk|2.3k'],
    ['iconObsidianBlade', 12, 12, 0, 1, { k: K, p: '#5f3dc4', P: '#9775fa', h: '#e5dbff', g: '#ffd166', w: '#6e472b' }, '8.3k|6.kkppk|5.kppPhk|4.kppPhk|3.kppPhk|2.kkwwk|.kggk|2.kwwk|.kwwk|.kk'],
    ['iconSpikes', 12, 12, 0, 2, { k: K, l: '#e6be8a', w: '#b07b48', d: '#6e472b', b: '#4a3121' }, '2.kk4.kk|.kllk..kllk|.klwk..klwk|kllwk..klwdk|klwwk.kkwwdk|kwwbkkllkwdk|kbbwklwwkbdk|kddwklwwkddk|.10k'],
    ['iconSpikesMk2', 12, 12, 0, 2, { k: K, I: '#e7f5ff', B: '#74c0fc', w: '#8c5834', d: '#4f3320', b: '#3b4459', l: '#b8c4d4' }, '2.kk4.kk|.kIIk..kIIk|.kBBk..kBBk|kIIwk..kBBdk|kBBwk.kkwwdk|kwwbkkIIkwdk|kddwklwwkddk|.10k'],
    ['iconPelt', 12, 12, 0, 2, { k: K, h: '#c5b4d9', m: '#7d6c96', d: '#483b5c' }, '3.kk..kk|2.khhkkhhk|2.khmddmhk|.khh4mhhk|.kh6dhk|.k8dk|2.kddkkddk|2.kk4.kk'],
    ['iconTrap', 12, 12, 0, 2, { k: K, s: '#cbd5e1', d: '#64748b', r: '#e03e52', x: '#94a3b8' }, '2.kk4.kk|.kssk..kssk|ksksskksskxk|ksdk4rkdsk|ksksskkssksk|.kss4kssk|2.8k'],
    ['iconSnare', 12, 12, 0, 3, { k: K, c: '#e6be8a', w: '#8c5834', R: '#e63956' }, '8.kk|2.5k.kwk|.kcc3ckwk|.kc3.ckwk|.kccRcckwk|2.5k.kk'],
    ['iconCanteen', 12, 12, 0, 1, { k: K, W: '#c68b59', B: '#4dabf7', b: '#228be6', H: '#d0ebff', d: '#1864ab' }, '4.4k|4.kWWk|3.6k|2.k6Bk|.kBbbHHbbBk|.kB6bBk|.kB6dBk|2.k6Bk|3.6k'],
    ['iconMushroom', 12, 12, 0, 2, { k: K, O: '#ff7b29', Y: '#ffd166', s: '#9d95ad' }, '3.6k|2.kOYYOOk|.kO4OOk|2.6k|4.kssk|4.kssk|4.4k'],
  ];
  for (const [name, w, h, ox, oy, pal, g] of grids) s[name] = makeSprite(w, h, (c) => drawPixelGrid(c, g, pal, ox, oy));

  const rects = [
    ['ironOre', 20, 18, { g: '#495057', b: '#748ffc', h: '#a5d8ff' }, [[3,5,14,10,K],[5,3,10,13,K],[4,6,12,8,'g'],[6,4,8,10,'g'],[6,6,3,4,'b'],[11,8,3,4,'b'],[7,7,2,2,'h'],[12,9,2,1,'h']]],
    ['emberNode', 18, 18, { d: '#2b2433', o: '#ff7b29', y: '#ffe066' }, [[3,6,12,10,K],[7,2,4,14,K],[4,8,10,7,'d'],[8,3,2,9,'o'],[5,6,2,6,'o'],[11,7,2,5,'o'],[8,5,2,4,'y']]],
    ['obsidian', 20, 18, { d: '#2c1b47', p: '#7048e8', h: '#d0bfff' }, [[5,2,5,14,K],[2,7,5,9,K],[11,5,5,11,K],[6,3,3,12,'d'],[3,8,3,7,'d'],[12,6,3,9,'d'],[6,4,2,8,'p'],[12,7,2,6,'p'],[7,4,1,4,'h']]],
    ['beaconUnlit', 22, 26, { d: '#5c6670', s: '#8b9bb4', o: '#ff922b' }, [[5,8,12,16,K],[3,18,16,6,K],[6,9,10,13,'d'],[4,19,14,4,'d'],[7,10,8,4,'s'],[9,12,4,2,'o']]],
    ['watchtower', 24, 34, { w: '#9c663b', d: '#5a3d28', s: '#8b9bb4', y: '#7c5333', g: '#ffd166', r: '#ff7b29' }, [[7,2,10,12,K],[4,12,16,4,K],[6,15,12,17,K],[8,3,8,9,'y'],[10,5,4,5,'g'],[5,13,14,2,'d'],[7,16,3,15,'w'],[14,16,3,15,'w'],[10,20,4,3,'s'],[10,26,4,3,'s'],[17,2,5,4,'r']]],
    ['fence', 24, 20, { w: '#b07b48', d: '#7c5333', s: '#9ba9be' }, [[2,4,5,15,K],[9,3,6,16,K],[17,4,5,15,K],[1,8,22,6,K],[3,5,3,13,'w'],[10,4,4,14,'w'],[18,5,3,13,'w'],[2,9,20,4,'d'],[2,10,20,1,'s']]],
    ['storageChest', 20, 18, { w: '#a36f41', s: '#b8c4d4', g: '#ffd166' }, [[2,4,16,12,K],[3,5,14,10,'w'],[3,8,14,2,'s'],[5,5,2,10,'s'],[13,5,2,10,'s'],[8,8,4,3,'g']]],
    ['rainCollectorEmpty', 20, 20, { w: '#8c5834', s: '#7e8ba3', d: '#252130' }, [[3,3,14,15,K],[4,4,12,13,'w'],[4,7,12,2,'s'],[4,13,12,2,'s'],[5,4,10,3,'d']]],
    ['rainCollectorFull', 20, 20, { w: '#8c5834', s: '#7e8ba3', b: '#4dabf7', h: '#d0ebff' }, [[3,3,14,15,K],[4,4,12,13,'w'],[4,7,12,2,'s'],[4,13,12,2,'s'],[5,4,10,3,'b'],[6,5,5,1,'h']]],
    ['ashLord', 26, 26, { d: '#3c2a42', o: '#ff922b', y: '#ffe066' }, [[3,6,20,16,K],[1,2,4,7,K],[21,2,4,7,K],[5,7,16,13,'d'],[2,3,2,4,'o'],[22,3,2,4,'o'],[9,12,8,5,'o'],[7,9,3,2,'y'],[16,9,3,2,'y'],[11,13,4,3,'y']]],
    ['iconObsidian', 12, 12, { d: '#3c2459', p: '#7048e8', h: '#d0bfff' }, [[3,2,5,8,K],[1,5,3,5,K],[7,4,4,6,K],[4,3,3,6,'p'],[2,6,2,3,'d'],[8,5,2,4,'p'],[5,3,1,3,'h']]],
  ];
  for (const [name, w, h, pal, rs] of rects) s[name] = makeSprite(w, h, (c) => { for (const [x, y, rw, rh, col] of rs) F(c, x, y, rw, rh, pal[col] || col); });
  return s;
}

export function createRenderer(canvas) {
  const lc = document.createElement('canvas');
  return {
    canvas, ctx: canvas.getContext('2d'), lightCanvas: lc, lightCtx: lc.getContext('2d'),
    sprites: buildPixelSprites(),
    uiHits: { craftCards: [], craftTabs: [], hotbarSlots: [], playBtn: null, restartBtn: null, bandageBtn: null, salveBtn: null, merchantOffers: [], merchantCloseBtn: null },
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
  ]) F(ctx, R(x + ox), R(y + oy), R(rw), R(rh), col);
}

function drawPipBar(ctx, x, y, w, hp, maxHp, col = '#ffd166') {
  if (hp >= maxHp) return;
  F(ctx, R(x - w / 2 - 1), R(y - 1), w + 2, 3, K);
  F(ctx, R(x - w / 2), R(y), R(w * Math.max(0, hp / maxHp)), 1, col);
}

export function renderWorldScene(renderer, state, now) {
  const { ctx, sprites } = renderer; const { world, player, enemyManager, camera, input } = state; const ts = world.tileSize;
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.scale(WORLD_SCALE, WORLD_SCALE);
  ctx.translate(-R(camera.x + (player.shakePower > 0.2 ? Math.sin(now * 0.09) * player.shakePower : 0)), -R(camera.y + (player.shakePower > 0.2 ? Math.cos(now * 0.11) * player.shakePower : 0)));

  const x0 = Math.max(0, Math.floor(camera.x / ts) - 1); const x1 = Math.min(world.cols - 1, Math.ceil((camera.x + camera.viewW) / ts) + 1);
  const y0 = Math.max(0, Math.floor(camera.y / ts) - 1); const y1 = Math.min(world.rows - 1, Math.ceil((camera.y + camera.viewH) / ts) + 1);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const idx = ty * world.cols + tx; const t = world.tiles[idx]; const d = world.tileDecor[idx];
      const px = tx * ts; const py = ty * ts; const alt = (tx + ty) % 2 === 0;
      const bg = t === 0 ? (alt ? '#4a7645' : '#467041') : t === 1 ? (alt ? '#365a3b' : '#335538')
        : t === 2 ? (alt ? '#70553e' : '#6c523b') : t === 3 ? '#5c665f'
          : t === 5 ? (alt ? '#544643' : '#4b3e3c') : (t === 6 || t === 7) ? (alt ? '#3f3b47' : '#383440')
            : (((tx + ty + Math.floor(now / 600)) % 2 === 0) ? '#2b5876' : '#316282');
      F(ctx, px, py, ts, ts, bg);
      if (t === 0 && d < 4) F(ctx, px + 5 + d * 4, py + 7, 2, 2, d === 0 ? '#ffd166' : '#6ea84f');
      else if (t === 1 && d < 3) F(ctx, px + 6 + d * 4, py + 14, 3, 2, '#29442e');
      else if ((t === 2 || t === 5 || t === 6) && d < 4) F(ctx, px + 4 + d * 4, py + 11, 3, 2, t === 2 ? '#856950' : t === 5 ? '#6b5954' : '#534d5e');
      else if (t === 7) { F(ctx, px + 3, py + 9, 10, 3, '#5a2214'); F(ctx, px + 4, py + 10, 7, 1, Math.floor(now / 360 + tx) % 2 === 0 ? '#e85d22' : '#ff922b'); }
      else if (t === 4 && d < 6) F(ctx, px + 6 + Math.floor(Math.sin(now * 0.004 + tx) * 2), py + 10, 6, 1, '#73cbe6');
    }
  }

  for (const rip of world.waterRipples) {
    ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(0.85, rip.life / rip.maxLife));
    ctx.strokeStyle = '#bce6ff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(rip.x, rip.y, rip.radius, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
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
    F(ctx, htx * ts, hty * ts, ts, ts, validatePlacement(world, player, prevK, htx, hty).ok ? 'rgba(130,235,145,0.35)' : 'rgba(255,90,90,0.35)');
    ctx.globalAlpha = 0.75; ctx.drawImage(structSpr[prevK] ?? sprites.spikes, htx * ts + 2, hty * ts + 2); ctx.globalAlpha = 1;
  }

  const drawables = [];
  const resM = {
    tree: [sprites.tree, -12, -21], dead_tree: [sprites.deadTree, -12, -21], iron_ore: [sprites.ironOre, -10, -10],
    ember_node: [sprites.emberNode, -9, -11], bush: [sprites.bushFull, -9, -9], cinder_mushroom: [sprites.cinderMushroom, -8, -8],
    obsidian: [sprites.obsidian, -10, -11], rock: [sprites.rock, -10, -10],
  };
  for (const n of world.resources) {
    if (n.depleted) continue;
    drawables.push({
      y: n.y,
      draw: () => {
        const jx = n.shake > 0 ? Math.sin(now * 0.14) * 2 : 0;
        shad(ctx, n.x, n.y + 7, 10, 4, 0.32);
        const [spr, ox, oy] = resM[n.kind] ?? resM.rock;
        ctx.drawImage(spr, R(n.x + ox + jx), R(n.y + oy));
        drawPipBar(ctx, n.x, n.y - 16, 16, n.hp, n.maxHp);
      },
    });
  }

  for (const s of world.structures) {
    drawables.push({
      y: s.kind === 'bear_trap' || s.kind === 'snare' ? s.y - 6 : s.y,
      draw: () => {
        if (s.kind !== 'bear_trap' && s.kind !== 'snare') F(ctx, R(s.x - 8), R(s.y + 5), 16, 3, 'rgba(12,14,22,0.34)');
        if (s.kind === 'bear_trap') ctx.drawImage(s.armed ? sprites.bearTrapOpen : sprites.bearTrapSnapped, R(s.x - 9), R(s.y - 8));
        else if (s.kind === 'snare') ctx.drawImage(sprites.snare, R(s.x - 9), R(s.y - 7));
        else if (s.kind === 'watchtower') { ctx.drawImage(sprites.watchtower, R(s.x - 12), R(s.y - 26)); drawPipBar(ctx, s.x, s.y - 28, 18, s.hp, s.maxHp); }
        else if (s.kind === 'beacon') { ctx.drawImage(sprites.beaconUnlit, R(s.x - 11), R(s.y - 17)); if (s.lit) drawFlameSprite(ctx, s.x, s.y - 10, 1.3, now, 1.5); }
        else if (s.kind === 'rain_collector') {
          ctx.drawImage((s.waterCharges ?? 0) > 0 ? sprites.rainCollectorFull : sprites.rainCollectorEmpty, R(s.x - 10), R(s.y - 12));
          for (let c = 0; c < (s.maxCharges ?? 3); c++) F(ctx, R(s.x - 7 + c * 5), R(s.y - 15), 4, 2, c < (s.waterCharges ?? 0) ? '#74c0fc' : '#2c2638');
        } else if (s.kind === 'storage_chest') {
          ctx.drawImage(sprites.storageChest, R(s.x - 10), R(s.y - 10));
          if (Math.hypot(player.x - s.x, player.y - s.y) <= 58) T(ctx, '[E] STASH', s.x, s.y - 13, '#ffe8a3', 'b6', 'c');
        } else if (s.kind === 'fence' || s.kind === 'wooden_spikes' || s.kind === 'spikes_mk2') {
          const isF = s.kind === 'fence';
          ctx.drawImage(structSpr[s.kind], R(s.x - (isF ? 12 : 10)), R(s.y - (isF ? 12 : 10)));
          drawPipBar(ctx, s.x, s.y - 14, 15, s.hp, s.maxHp, s.kind === 'spikes_mk2' ? '#74c0fc' : '#e8a254');
        } else if (s.kind === 'workbench') ctx.drawImage(sprites.workbench, R(s.x - 11), R(s.y - 11));
        else { ctx.drawImage(sprites.standingTorch, R(s.x - 6), R(s.y - 14)); drawFlameSprite(ctx, s.x, s.y - 8, 0.62, now + s.id * 97, 0.9); }
      },
    });
  }

  const pSprM = { wood: sprites.iconWood, berries: sprites.iconBerry, pelt: sprites.iconPelt, cinder_mushroom: sprites.iconMushroom, obsidian: sprites.iconObsidian, stone: sprites.iconStone };
  for (const p of world.pickups) {
    drawables.push({
      y: p.y,
      draw: () => {
        const bob = Math.sin(now * 0.006 + p.id) * 1.5;
        F(ctx, R(p.x - 4), R(p.y + 4), 8, 2, 'rgba(12,14,22,0.3)');
        if (p.kind === 'iron' || p.kind === 'ember_shard') {
          F(ctx, R(p.x - 4), R(p.y - 5 + bob), 8, 8, K);
          F(ctx, R(p.x - 3), R(p.y - 4 + bob), 6, 6, p.kind === 'ember_shard' ? '#ff922b' : '#74c0fc');
          if (p.kind === 'ember_shard') F(ctx, R(p.x - 1), R(p.y - 3 + bob), 2, 4, '#ffe066');
        } else ctx.drawImage(pSprM[p.kind] ?? sprites.iconStone, R(p.x - 6), R(p.y - 7 + bob));
      },
    });
  }

  if (world.merchant?.present) {
    const m = world.merchant;
    drawables.push({
      y: m.y,
      draw: () => {
        const mb = Math.sin(m.bobPhase) * 0.8;
        shad(ctx, m.x, m.y + 7, 7, 3);
        ctx.drawImage(sprites.merchant, R(m.x - 8), R(m.y - 16 + mb));
        F(ctx, R(m.x + 6), R(m.y - 4 + mb), 3, 4, '#ffe066');
        F(ctx, R(m.x - 46), R(m.y - 28), 92, 10, 'rgba(16,14,24,0.82)');
        T(ctx, getMerchantLine(m), R(m.x), R(m.y - 21), '#ffd166', 'b6', 'c');
      },
    });
  }

  drawables.push({
    y: world.campfire.y,
    draw: () => {
      const f = world.campfire; shad(ctx, f.x, f.y + 5, 13, 5);
      ctx.drawImage(f.tier >= 3 ? sprites.campfireT3 : f.tier === 2 ? sprites.campfireT2 : sprites.campfireT1, R(f.x - 12), R(f.y - 11));
      if (f.fuel > 0) drawFlameSprite(ctx, f.x, f.y - 1, 1.0, now, 0.65 + 0.55 * (f.fuel / f.maxFuel) + (f.tier - 1) * 0.22);
    },
  });

  drawables.push({
    y: player.y,
    draw: () => {
      const bob = player.walkPhase > 0 ? Math.sin(player.walkPhase) * 1.4 : 0;
      shad(ctx, player.x, player.y + 7, 7, 3);
      ctx.save(); ctx.translate(R(player.x), R(player.y - 9 + bob));
      if (player.facingX < 0) ctx.scale(-1, 1);
      if (player.hitFlash > 0 && Math.floor(now / 60) % 2 === 0) ctx.globalAlpha = 0.55;
      ctx.drawImage(player.walkPhase > 0 && Math.floor(player.walkPhase / 3) % 2 === 1 ? sprites.keeperWalk : sprites.keeperIdle, -8, -8);
      if (player.hasRainCloak) F(ctx, -6, -2, 12, 4, '#228be6');
      if (player.armor > 0) { F(ctx, -5, -1, 10, 3, '#c5b4d9'); F(ctx, -4, 1, 8, 2, '#7d6c96'); }
      ctx.restore();

      const sid = activeSlot ? activeSlot.id : 'axe';
      if (sid === 'torch' && player.inventory.torch > 0) ctx.drawImage(sprites.iconTorch, R(player.x + Math.cos(player.aimAngle) * 10 - 6), R(player.y - 4 + Math.sin(player.aimAngle) * 8 - 6));
      else if (sid === 'axe') ctx.drawImage(player.weaponTier >= 2 ? sprites.iconObsidianBlade : player.axeTier >= 2 ? sprites.iconIronAxe : sprites.iconAxe, R(player.x + Math.cos(player.aimAngle) * 9 - 6), R(player.y - 3 + Math.sin(player.aimAngle) * 7 - 6));
      if (player.hasLantern) F(ctx, R(player.x - (player.facingX >= 0 ? 7 : -5)), R(player.y - 3), 3, 4, '#ffe066');
      if (player.swingTimer > 0) {
        ctx.save(); ctx.strokeStyle = player.weaponTier >= 2 ? 'rgba(177,151,252,0.9)' : 'rgba(235,244,255,0.85)';
        ctx.lineWidth = player.weaponTier >= 2 ? 4 : 3; ctx.beginPath(); ctx.arc(player.x, player.y - 3, player.weaponTier >= 2 ? 24 : 20, player.swingAngle - 0.85, player.swingAngle + 0.85); ctx.stroke(); ctx.restore();
      }
      if (player.torchSwingTimer > 0) {
        ctx.save();
        for (const [col, lw, rad, sp] of [['rgba(255,130,35,0.9)', 7, 32, 1], ['rgba(255,232,128,0.95)', 3, 30, 0.9]]) {
          ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(player.x, player.y - 3, rad, player.torchSwingAngle - sp, player.torchSwingAngle + sp); ctx.stroke();
        }
        ctx.restore();
      }
    },
  });

  for (const w of enemyManager.wolves) {
    drawables.push({
      y: w.y,
      draw: () => {
        const hover = w.flying ? -6 + Math.sin(now * 0.012 + w.id) * 2.5 : 0;
        shad(ctx, w.x, w.y + 6, w.isBoss ? 14 : w.flying ? 6 : 9, w.isBoss ? 5 : 3, 0.4);
        const spr = w.kind === 'ash_lord' ? sprites.ashLord : w.kind === 'ash_spitter' ? sprites.ashSpitter
          : w.kind === 'ash_alpha' ? sprites.alphaWolf : w.kind === 'cinder_crow' ? (w.state === 'dive' ? sprites.cinderCrowDive : sprites.cinderCrow)
            : w.kind === 'bramble_hound' ? sprites.brambleHound : w.kind === 'ash_wisp' ? sprites.ashWisp
              : w.kind === 'ember_bat' ? (Math.floor(w.animPhase * 1.3) % 2 === 0 ? sprites.emberBatA : sprites.emberBatB)
                : w.kind === 'fog_stalker' ? (Math.floor(w.animPhase * 0.65) % 2 === 0 ? sprites.fogStalkerA : sprites.fogStalkerB)
                  : (Math.floor(w.animPhase) % 2 === 0 ? sprites.wolfA : sprites.wolfB);
        ctx.save(); ctx.translate(R(w.x), R(w.y - 2 + hover));
        if (w.facingX < 0) ctx.scale(-1, 1);
        if (w.hitFlash > 0) ctx.globalAlpha = 0.65;
        ctx.drawImage(spr, -R(spr.width / 2), -R(spr.height / 2)); ctx.restore();
        if (w.rootedTimer > 0) ST(ctx, R(w.x - 8), R(w.y + 2), 16, 4, '#ffd166', 1);
        if (w.slowTimer > 0) F(ctx, R(w.x - 3), R(w.y + 3), 6, 2, '#74c0fc');
        drawPipBar(ctx, w.x, w.y - (w.isBoss ? 18 : 13) + hover, w.isBoss ? 28 : 16, w.hp, w.maxHp, w.burningTimer > 0 ? '#ff922b' : w.isBoss ? '#ffd166' : '#ff4d6d');
      },
    });
  }

  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();
  for (const pt of world.particles) if (!pt.lit) { ctx.globalAlpha = Math.max(0, Math.min(1, pt.life / pt.maxLife)); F(ctx, R(pt.x), R(pt.y), pt.size, pt.size, pt.color); }
  ctx.globalAlpha = 1; ctx.restore();
}

export function renderLightingPass(renderer, state, now) {
  const { ctx, lightCanvas, lightCtx } = renderer; const { world, player, enemyManager, camera } = state;
  const w = renderer.canvas.width; const h = renderer.canvas.height;
  if (lightCanvas.width !== w || lightCanvas.height !== h) { lightCanvas.width = w; lightCanvas.height = h; }

  lightCtx.globalCompositeOperation = 'source-over'; lightCtx.clearRect(0, 0, w, h);
  const dStr = world.darkness.toFixed(3);
  const amb = world.phase === 'dusk' ? `rgba(48,26,56,${dStr})`
    : world.phase === 'night' ? (world.weather.kind === 'fog' ? `rgba(18,28,38,${dStr})` : `rgba(9,14,34,${dStr})`)
      : world.phase === 'dawn' ? `rgba(44,28,52,${dStr})` : world.weather.kind === 'fog' ? `rgba(140,165,178,${dStr})`
        : world.weather.kind === 'rain' ? `rgba(28,42,72,${dStr})` : `rgba(255,224,150,${Math.max(0.04, world.darkness * 0.25).toFixed(3)})`;
  F(lightCtx, 0, 0, w, h, amb);

  const lights = getLightSources(world, player);
  if (world.darkness > 0.08) {
    lightCtx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < lights.length; i++) {
      const l = lights[i]; const sx = (l.x - camera.x) * WORLD_SCALE; const sy = (l.y - camera.y) * WORLD_SCALE;
      const sr = l.radius * WORLD_SCALE * (1 + Math.sin(now * 0.011 + i * 2.1) * 0.035);
      const grad = lightCtx.createRadialGradient(sx, sy, sr * 0.18, sx, sy, sr);
      grad.addColorStop(0, `rgba(0,0,0,${l.strength})`); grad.addColorStop(0.55, `rgba(0,0,0,${l.strength * 0.72})`); grad.addColorStop(1, 'rgba(0,0,0,0)');
      lightCtx.fillStyle = grad; lightCtx.beginPath(); lightCtx.arc(sx, sy, sr, 0, Math.PI * 2); lightCtx.fill();
    }
  }
  ctx.drawImage(lightCanvas, 0, 0);

  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const l of lights) {
    if (l.strength < 0.6) continue;
    const sx = (l.x - camera.x) * WORLD_SCALE; const sy = (l.y - camera.y) * WORLD_SCALE; const sr = l.radius * WORLD_SCALE * 0.72;
    const g = ctx.createRadialGradient(sx, sy, 4, sx, sy, sr);
    g.addColorStop(0, 'rgba(255,148,45,0.24)'); g.addColorStop(0.5, 'rgba(255,100,28,0.09)'); g.addColorStop(1, 'rgba(255,80,20,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  renderWeatherPass(renderer, state, now);

  ctx.save(); ctx.scale(WORLD_SCALE, WORLD_SCALE); ctx.translate(-R(camera.x), -R(camera.y));
  for (const w of enemyManager.wolves) {
    if (w.hp <= 0) continue;
    const hover = w.flying ? -6 + Math.sin(now * 0.012 + w.id) * 2.5 : 0;
    if (world.darkness > 0.20 || world.weather.kind === 'fog') {
      const eyeC = w.kind === 'ash_alpha' ? '#5ae2ff' : (w.kind === 'ember_bat' || w.kind === 'cinder_crow') ? '#ffb703'
        : (w.kind === 'fog_stalker' || w.kind === 'ash_wisp') ? '#74f2ce' : w.state === 'flee' ? '#ffd166' : '#ff3b4e';
      const ex = w.x + w.facingX * 6; const ey = w.y - 3 + hover;
      F(ctx, R(ex - 1), R(ey), 2, 2, eyeC); F(ctx, R(ex + w.facingX * 2), R(ey), 2, 2, eyeC);
    }
    if (w.state === 'telegraph' || w.state === 'windup') {
      const topY = w.isBoss ? 28 : 22;
      const col = Math.floor(now / 70) % 2 === 0 ? (w.state === 'windup' ? '#ff7b29' : '#ff3b4e') : '#ffd166';
      F(ctx, R(w.x - 3), R(w.y - topY), 6, 10, '#0b0912');
      F(ctx, R(w.x - 1), R(w.y - topY + 1), 2, 5, col); F(ctx, R(w.x - 1), R(w.y - topY + 8), 2, 2, col);
    }
  }
  for (const p of world.projectiles) { F(ctx, R(p.x - 4), R(p.y - 4), 8, 8, '#ff6b2c'); F(ctx, R(p.x - 2), R(p.y - 2), 4, 4, '#ffe066'); }
  for (const pt of world.particles) if (pt.lit) { ctx.globalAlpha = Math.max(0, Math.min(1, pt.life / pt.maxLife)); F(ctx, R(pt.x), R(pt.y), pt.size, pt.size, pt.color); }
  ctx.globalAlpha = 1;
  for (const pop of world.popups) {
    ctx.globalAlpha = Math.max(0, Math.min(1, pop.life / pop.maxLife));
    T(ctx, pop.text, R(pop.x) + 1, R(pop.y) + 1, '#0c0a14', 'b7', 'c');
    T(ctx, pop.text, R(pop.x), R(pop.y), pop.color, 'b7', 'c');
  }
  ctx.globalAlpha = 1; ctx.restore();
}

export function renderWeatherPass(renderer, state, now) {
  const { ctx } = renderer; const { world, camera } = state;
  const cw = renderer.canvas.width; const ch = renderer.canvas.height;
  if (world.weather.kind === 'rain') {
    ctx.save(); ctx.strokeStyle = 'rgba(165,210,255,0.45)'; ctx.lineWidth = 2; ctx.beginPath();
    for (const d of world.rainDrops) { const sx = (d.x - camera.x) * WORLD_SCALE; const sy = (d.y - camera.y) * WORLD_SCALE; ctx.moveTo(sx, sy); ctx.lineTo(sx - 4, sy + 14); }
    ctx.stroke(); ctx.restore();
  } else if (world.weather.kind === 'fog') {
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const drift = ((world.weather.fogPhase * (18 + i * 7) + i * 260) % (cw + 480)) - 240;
      const g = ctx.createRadialGradient(drift, 110 + i * 155 + Math.sin(now * 0.0008 + i) * 18, 20, drift, 110 + i * 155, 260);
      g.addColorStop(0, 'rgba(182,208,222,0.22)'); g.addColorStop(1, 'rgba(140,170,190,0)'); F(ctx, 0, 0, cw, ch, g);
    }
    ctx.restore();
  }
}

export function renderOffscreenThreatArrows(renderer, state, now) {
  const { ctx } = renderer; const { world, player, enemyManager, camera } = state;
  const cw = renderer.canvas.width; const ch = renderer.canvas.height;
  const hasTower = world.structures.some((s) => s.kind === 'watchtower' && s.hp > 0);
  const maxDetect = hasTower ? 860 : 340;
  const tagMap = { ash_lord: 'BOSS', ash_wisp: 'WISP', bramble_hound: 'HND', cinder_crow: 'CROW', ash_spitter: 'SPIT', fog_stalker: 'STLK', ember_bat: 'BAT' };

  for (const w of enemyManager.wolves) {
    if (w.hp <= 0 || w.state === 'retreat' || Math.hypot(w.x - player.x, w.y - player.y) > maxDetect) continue;
    const sx = (w.x - camera.x) * WORLD_SCALE; const sy = (w.y - camera.y) * WORLD_SCALE;
    if (sx >= 10 && sx <= cw - 10 && sy >= 10 && sy <= ch - 10) continue;
    const ax = Math.max(24, Math.min(cw - 24, sx)); const ay = Math.max(24, Math.min(ch - 24, sy));
    const col = w.isBoss ? '#ffd166' : w.kind === 'ash_spitter' ? '#ff922b' : (w.kind === 'fog_stalker' || w.kind === 'ash_wisp') ? '#74f2ce' : '#ff3b4e';
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(Math.atan2(sy - ch / 2, sx - cw / 2));
    ctx.globalAlpha = 0.72 + 0.28 * Math.sin(now * 0.012 + w.id);
    for (const [c, pts] of [['#0b0912', [15,0,-10,-10,-5,0,-10,10]], [col, [12,0,-8,-7,-4,0,-8,7]]]) {
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); ctx.lineTo(pts[2], pts[3]); ctx.lineTo(pts[4], pts[5]); ctx.lineTo(pts[6], pts[7]); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    if (hasTower) T(ctx, tagMap[w.kind] ?? 'WOLF', ax, ay + 18, col, 'b9', 'c');
  }
}

function drawPanel(ctx, x, y, w, h, border = '#5a4e6e') {
  F(ctx, x, y, w, h, 'rgba(18,16,26,0.88)');
  ST(ctx, x, y, w, h, '#0b0912', 4);
  ST(ctx, x + 2, y + 2, w - 4, h - 4, border, 2);
}

function drawMeterBar(ctx, x, y, w, h, label, val, maxVal, col, warn = false) {
  T(ctx, label, x, y + 13, '#e9e2d0', 'b13');
  T(ctx, `${Math.ceil(val)}/${maxVal}`, x + w, y + 13, '#f8f9fa', 'b13', 'r');
  const by = y + 18; const bh = h - 18; const pw = R((w - 4) * Math.max(0, Math.min(1, val / maxVal)));
  F(ctx, x, by, w, bh, '#0e0c16');
  F(ctx, x + 2, by + 2, pw, bh - 4, warn ? '#ff4d4d' : col);
  F(ctx, x + 2, by + 2, pw, 3, 'rgba(255,255,255,0.22)');
}

export function renderPixelHud(renderer, state, now) {
  const { ctx, sprites, uiHits } = renderer; const { world, player, enemyManager } = state;
  const cw = renderer.canvas.width; const ch = renderer.canvas.height;
  uiHits.craftCards = []; uiHits.craftTabs = []; uiHits.hotbarSlots = [];
  uiHits.bandageBtn = null; uiHits.salveBtn = null; uiHits.merchantOffers = []; uiHits.merchantCloseBtn = null;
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

  drawPanel(ctx, cw - 270, 12, 254, 152);
  const [pTxt, pCol] = ({ day: ['DAYLIGHT', '#ffd166'], dusk: ['DUSK FALLS', '#ff924c'], night: ['NIGHT HUNT', '#8bb8ff'], dawn: ['DAWN BREAKS', '#ffb5a7'] })[world.phase] ?? ['DAYLIGHT', '#ffd166'];
  T(ctx, `NIGHT ${Math.min(MAX_NIGHTS, world.day)}/${MAX_NIGHTS} · ${pTxt}`, cw - 254, 34, pCol, 'b15');
  F(ctx, cw - 254, 42, 222, 10, '#0d0b14'); F(ctx, cw - 252, 44, 109, 6, '#e09f3e'); F(ctx, cw - 143, 44, 109, 6, '#3a5a99');
  F(ctx, cw - 254 + R(world.timeOfDay * 218), 40, 4, 14, '#ffffff');
  const biome = getBiomeAt(world, player.x, player.y); const wKind = world.weather.kind;
  T(ctx, `${wKind.toUpperCase()} · ${biome === 'ash_wastes' ? 'ASH WASTES' : biome === 'transition' ? 'SCORCH EDGE' : 'FOREST'}`, cw - 254, 71, wKind === 'rain' ? '#74c0fc' : wKind === 'fog' ? '#9be7d8' : '#ffe066', 'b11');
  const q = getBeaconQuestStatus(world, player);
  T(ctx, q.label, cw - 254, 94, (q.stage === 'unlit' || q.stage === 'lit') ? '#ffe066' : q.stage === 'ready' ? '#8ce99a' : '#ff922b', 'b12');
  T(ctx, q.detail, cw - 254, 111, '#d4d0e0');
  T(ctx, `REPELLED:${world.stats.wolvesRepelled}`, cw - 254, 142, '#d4d0e0', 'b12');
  T(ctx, `BUILT:${world.stats.structuresBuilt}`, cw - 30, 142, '#d4d0e0', 'b12', 'r');

  const bannerOn = world.threatBanner && world.threatBanner.timer > 0;
  if (bannerOn) {
    const bx = R((cw - 480) / 2); drawPanel(ctx, bx, 14, 480, 52, '#ff6b4a');
    T(ctx, world.threatBanner.title, cw / 2, 35, '#ffd166', 'b14', 'c');
    T(ctx, world.threatBanner.detail, cw / 2, 53, '#f1ece1', '11', 'c');
  }
  const boss = enemyManager.wolves.find((w) => w.isBoss && w.hp > 0);
  if (boss) {
    const bx = R((cw - 340) / 2); const by = bannerOn ? 72 : 14;
    drawPanel(ctx, bx, by, 340, 38, '#ffd166');
    drawMeterBar(ctx, bx + 12, by + 4, 316, 28, 'ASH CHIEFTAIN BOSS', boss.hp, boss.maxHp, '#ff922b');
  }

  // Left 3-Tab Craft / Build Panel
  const cx0 = 16; const cy0 = 180; const tab = state.ui?.craftTab || 'camp';
  drawPanel(ctx, cx0, cy0, 312, 210);
  [['camp', 'CAMP(10)', '#ffd166'], ['gear', 'GEAR(10)', '#74f2ce'], ['build', 'BUILD(4)', '#ffa94d']].forEach(([tid, tlbl, tcol], i) => {
    const tx = cx0 + 8 + i * 82; const ty = cy0 + 6; const act = tab === tid;
    F(ctx, tx, ty, 78, 20, act ? '#352e4a' : '#1b1828');
    ST(ctx, tx, ty, 78, 20, act ? tcol : '#4a4158');
    T(ctx, tlbl, tx + 39, ty + 14, act ? tcol : '#8d869e', 'b10', 'c');
    uiHits.craftTabs.push({ id: tid, x: tx, y: ty, w: 78, h: 20 });
  });
  T(ctx, '[Tab]', cx0 + 302, cy0 + 20, '#9d95ad', 'b10', 'r');

  if (tab === 'build') {
    BUILD_RECIPES.forEach((r, i) => {
      const ry = cy0 + 32 + i * 42; const ok = canCraftRecipe(world, player, r.id).ok;
      F(ctx, cx0 + 10, ry, 292, 38, ok ? 'rgba(72,62,44,0.88)' : 'rgba(30,26,42,0.86)');
      ST(ctx, cx0 + 10, ry, 292, 38, ok ? '#ffa94d' : '#4a4158');
      T(ctx, r.label, cx0 + 18, ry + 15, ok ? '#fff3bf' : '#8d869e', 'b12');
      T(ctx, r.shortCost, cx0 + 294, ry + 15, ok ? '#ffd166' : '#736c84', 'b11', 'r');
      T(ctx, r.resultLabel, cx0 + 18, ry + 30, ok ? '#b2f2bb' : '#736c84', '10');
      uiHits.craftCards.push({ id: r.id, x: cx0 + 10, y: ry, w: 292, h: 38 });
    });
  } else {
    CRAFT_RECIPES.filter((r) => r.tier === (tab === 'gear' ? 2 : 1)).forEach((r, i) => {
      const rx = cx0 + 8 + Math.floor(i / 5) * 152; const ry = cy0 + 32 + (i % 5) * 34;
      const ok = canCraftRecipe(world, player, r.id).ok;
      const costL = r.id === 'upgrade_fire' ? (getCampfireUpgradeCost(world.campfire.tier)?.label ?? 'MAX') : r.shortCost;
      F(ctx, rx, ry, 144, 31, ok ? (r.requiresWorkbench ? 'rgba(42,92,98,0.85)' : 'rgba(65,92,68,0.80)') : 'rgba(30,26,42,0.86)');
      ST(ctx, rx, ry, 144, 31, ok ? (r.requiresWorkbench ? '#74f2ce' : '#8ce99a') : '#4a4158');
      T(ctx, r.key ? `[${r.key}] ${r.label}` : r.label, rx + 5, ry + 12, ok ? '#fff3bf' : '#8d869e', 'b11');
      T(ctx, `${costL} > ${r.resultLabel}`, rx + 5, ry + 25, ok ? '#b2f2bb' : '#736c84', '10');
      uiHits.craftCards.push({ id: r.id, x: rx, y: ry, w: 144, h: 31 });
    });
  }

  if (state.ui?.merchantOpen && world.merchant?.present) {
    const mx = cw - 286; const my = 174;
    drawPanel(ctx, mx, my, 270, 214, '#ffd166');
    T(ctx, 'WANDERING MERCHANT', mx + 12, my + 20, '#ffd166', 'b12');
    const cb = { x: mx + 242, y: my + 7, w: 20, h: 18 };
    F(ctx, cb.x, cb.y, cb.w, cb.h, '#4a2b34'); T(ctx, 'X', cb.x + 10, cb.y + 13, '#ffd166', 'b11', 'c');
    uiHits.merchantCloseBtn = cb;
    MERCHANT_OFFERS.forEach((off, i) => {
      const det = getOfferDetails(player, off); const ok = canExecuteTrade(world, player, off.id).ok;
      const box = { id: off.id, x: mx + 10, y: my + 32 + i * 50, w: 250, h: 44 };
      F(ctx, box.x, box.y, box.w, box.h, ok ? 'rgba(56,82,64,0.88)' : 'rgba(30,26,42,0.88)');
      ST(ctx, box.x, box.y, box.w, box.h, ok ? '#8ce99a' : '#4a4158');
      T(ctx, `[${i + 1}] ${det.label}`, box.x + 8, box.y + 16, ok ? '#fff3bf' : '#8d869e', 'b11');
      T(ctx, det.rewardLabel, box.x + box.w - 8, box.y + 16, '#8ce99a', 'b11', 'r');
      T(ctx, `Cost: ${det.costLabel}`, box.x + 8, box.y + 33, ok ? '#ffd166' : '#736c84', '10');
      uiHits.merchantOffers.push(box);
    });
    T(ctx, 'Click offer or [1]-[3] · [O] Close', mx + 135, my + 200, '#cfc9dc', '10', 'c');
  }

  const slotCount = getActiveHotbarCount(player); const slotS = 46; const totalW = slotCount * slotS + (slotCount - 1) * 5;
  const barX = R((cw - totalW) / 2); const barY = ch - 82;
  const sX = R((cw - 708) / 2); const sY = barY - 38;
  drawPanel(ctx, sX, sY, 708, 26, '#5c6670');
  for (const [ox, txt, col] of [
    [10, `FE:${player.inventory.iron ?? 0}`, '#a5d8ff'], [60, `SH:${player.inventory.ember_shard ?? 0}`, '#ff922b'],
    [112, `MUSH:${player.inventory.cinder_mushroom ?? 0}`, '#ffa94d'], [178, `OBS:${player.inventory.obsidian ?? 0}`, '#b197fc'],
    [236, `FUEL:${player.inventory.beacon_fuel ?? 0}`, '#ffd166'],
    [486, player.weaponTier >= 2 ? 'OBS BLADE' : player.axeTier >= 2 ? 'IRON AXE' : 'STONE AXE', player.weaponTier >= 2 ? '#d0bfff' : player.axeTier >= 2 ? '#74c0fc' : '#6c657d'],
    [566, player.hasLantern ? 'LANTERN' : 'NO LANT', player.hasLantern ? '#ffe066' : '#6c657d'],
    [634, player.hasRainCloak ? 'CLOAK' : 'NO CLK', player.hasRainCloak ? '#74c0fc' : '#6c657d'],
  ]) T(ctx, txt, sX + ox, sY + 17, col, 'b11');

  const bdgC = player.inventory.bandage ?? 0; const slvC = player.inventory.healing_salve ?? 0;
  uiHits.bandageBtn = { x: sX + 298, y: sY + 4, w: 86, h: 18 };
  F(ctx, uiHits.bandageBtn.x, uiHits.bandageBtn.y, 86, 18, bdgC > 0 ? '#2b5838' : '#262134');
  T(ctx, `[Z] BDG:${bdgC}`, sX + 304, sY + 17, bdgC > 0 ? '#8ce99a' : '#8d869e', 'b11');
  uiHits.salveBtn = { x: sX + 390, y: sY + 4, w: 86, h: 18 };
  F(ctx, uiHits.salveBtn.x, uiHits.salveBtn.y, 86, 18, slvC > 0 ? '#1f5e52' : '#262134');
  T(ctx, `[Y] SLV:${slvC}`, sX + 396, sY + 17, slvC > 0 ? '#74f2ce' : '#8d869e', 'b11');

  drawPanel(ctx, barX - 10, barY - 8, totalW + 20, slotS + 34);
  const iconM = {
    axe: player.weaponTier >= 2 ? sprites.iconObsidianBlade : player.axeTier >= 2 ? sprites.iconIronAxe : sprites.iconAxe,
    torch: sprites.iconTorch, wood: sprites.iconWood, berries: sprites.iconBerry, stone: sprites.iconStone,
    pelt: sprites.iconPelt, spikes: sprites.iconSpikes, trap: sprites.iconTrap, spikes_mk2: sprites.iconSpikesMk2, snare: sprites.iconSnare,
  };
  for (let i = 0; i < slotCount; i++) {
    const slot = HOTBAR_SLOTS[i]; const sx = barX + i * (slotS + 5); const act = player.activeSlot === i;
    F(ctx, sx, barY, slotS, slotS, act ? '#3a334d' : '#1f1c2c');
    ST(ctx, sx, barY, slotS, slotS, act ? '#ffd166' : '#534a66', act ? 3 : 2);
    if (iconM[slot.id]) ctx.drawImage(iconM[slot.id], sx + 8, barY + 5, 30, 30);
    T(ctx, slot.key, sx + 4, barY + 12, '#c5bfd4', 'b11');
    const cnt = slot.infinite ? 'INF' : String(player.inventory[slot.id] ?? 0);
    T(ctx, cnt, sx + slotS - 4, barY + slotS - 4, (slot.infinite || Number(cnt) > 0) ? '#ffffff' : '#6c657d', 'b11', 'r');
    uiHits.hotbarSlots.push({ index: i, x: sx, y: barY, w: slotS, h: slotS });
  }
  if (player.hasCanteen) {
    const cx = barX + totalW + 18; drawPanel(ctx, cx, barY - 6, 118, 48, '#4dabf7');
    ctx.drawImage(sprites.iconCanteen, cx + 8, barY + 4, 28, 28);
    T(ctx, 'CANTEEN', cx + 42, barY + 15, '#a5d8ff', 'b11');
    T(ctx, `${player.canteenCharges}/${player.canteenMax} [E]`, cx + 42, barY + 32, '#ffffff', 'b13');
  }
  T(ctx, 'WASD Move · LMB Act/Place · Tab Panel · O Trade · E Interact · Z Bandage · Y Salve · SPACE Torch · N Beacon', cw / 2, barY + slotS + 18, '#d4cedf', '11', 'c');
  ctx.restore();
}

export function renderOverlay(renderer, state) {
  const { ctx, uiHits } = renderer; const cw = renderer.canvas.width; const ch = renderer.canvas.height;
  uiHits.playBtn = null; uiHits.restartBtn = null;
  if (state.mode === 'playing' && !state.paused) return;
  ctx.save(); F(ctx, 0, 0, cw, ch, 'rgba(10,11,20,0.64)');
  const bx = R((cw - 520) / 2); const by = R((ch - 300) / 2);
  drawPanel(ctx, bx, by, 520, 300, '#ff922b');
  const btn = (lbl, fill, key) => {
    const x = R((cw - 220) / 2); const y = by + 214;
    F(ctx, x, y, 220, 48, fill); ST(ctx, x, y, 220, 48, '#ffd166', 3);
    T(ctx, lbl, cw / 2, y + 31, '#fff9db', 'b19', 'c'); uiHits[key] = { x, y, w: 220, h: 48 };
  };
  if (state.mode === 'title') {
    T(ctx, 'EMBERKEEP', cw / 2, by + 66, '#ffd166', 'b42', 'c');
    T(ctx, 'KEEPER OF THE LAST CAMPFIRE', cw / 2, by + 96, '#e2dcd0', 'b15', 'c');
    T(ctx, 'Forage forest & Ash Wastes for iron, shards, mushrooms & obsidian.', cw / 2, by + 134, '#b9b2c9', '13', 'c');
    T(ctx, 'Craft 20 recipes, build 4 camp structures, trade with the Merchant,', cw / 2, by + 156, '#b9b2c9', '13', 'c');
    T(ctx, 'repel 9 threats & endure 7 nights or light the Beacon!', cw / 2, by + 178, '#b9b2c9', '13', 'c');
    btn('START SURVIVAL', '#d96b27', 'playBtn');
  } else if (state.mode === 'victory') {
    const st = state.world.stats;
    T(ctx, 'EMBERKEEP SAVED', cw / 2, by + 64, '#ffd166', 'b34', 'c');
    T(ctx, state.world.quest?.victoryReason === 'beacon_lit' ? 'THE BEACON BLAZES ACROSS THE WASTES!' : 'YOU ENDURED ALL 7 NIGHTS!', cw / 2, by + 98, '#8ce99a', 'b16', 'c');
    T(ctx, `Day ${Math.min(MAX_NIGHTS, state.world.day)}/${MAX_NIGHTS} · Slain:${st.wolvesSlain} · Built:${st.structuresBuilt}`, cw / 2, by + 142, '#e2dcd0', '14', 'c');
    T(ctx, `Iron:${st.gatheredIron} · Obs:${st.gatheredObsidian} · Trades:${st.tradesCompleted}`, cw / 2, by + 170, '#e2dcd0', '14', 'c');
    btn('PLAY AGAIN [R]', '#2b8a3e', 'restartBtn');
  } else if (state.mode === 'gameover') {
    const st = state.world.stats;
    const msg = ({ fire_out: 'THE LAST CAMPFIRE WENT OUT', starved: 'STARVED IN THE WILDERNESS', dehydrated: 'PARCHED IN THE WILDERNESS' })[state.world.gameOverReason] ?? 'CLAIMED BY NIGHT CREATURES';
    T(ctx, 'NIGHT PREVAILED', cw / 2, by + 64, '#ff6b6b', 'b34', 'c');
    T(ctx, msg, cw / 2, by + 98, '#ffd166', 'b16', 'c');
    T(ctx, `Days Reached: ${state.world.day} · Trades: ${st.tradesCompleted}`, cw / 2, by + 142, '#e2dcd0', '15', 'c');
    T(ctx, `Repelled: ${st.wolvesRepelled} · Built: ${st.structuresBuilt}`, cw / 2, by + 170, '#e2dcd0', '15', 'c');
    btn('PLAY AGAIN [R]', '#c94a4a', 'restartBtn');
  } else if (state.paused) {
    T(ctx, 'PAUSED', cw / 2, by + 135, '#ffd166', 'b36', 'c');
    T(ctx, 'Press [P] to resume · [R] to restart', cw / 2, by + 178, '#e2dcd0', '16', 'c');
  }
  ctx.restore();
}

export function renderFrame(renderer, state, now) {
  renderWorldScene(renderer, state, now);
  renderLightingPass(renderer, state, now);
  if (state.mode === 'playing') { renderOffscreenThreatArrows(renderer, state, now); renderPixelHud(renderer, state, now); }
  renderOverlay(renderer, state);
}
