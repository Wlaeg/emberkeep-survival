// Procedural pixel-art sprite atlas, day/night dynamic lighting pass, world rendering, and unified pixel HUD.

import { CRAFT_RECIPES, canCraftRecipe, getCampfireUpgradeCost, validatePlacement } from './craft.js';
import { HOTBAR_SLOTS } from './player.js';
import { getLightSources } from './world.js';
import { getWeatherModifiers } from './weather.js';
import { getBiomeAt } from './biome.js';
import { getBeaconQuestStatus, MAX_NIGHTS } from './quest.js';

const WORLD_SCALE = 2;

function makeSprite(w, h, drawFn) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  drawFn(ctx, w, h);
  return c;
}

function drawPixelGrid(ctx, rows, palette, ox = 0, oy = 0) {
  const list = typeof rows === 'string' ? rows.split('|') : rows;
  for (let y = 0; y < list.length; y++) {
    const row = list[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || !palette[ch]) continue;
      ctx.fillStyle = palette[ch];
      ctx.fillRect(ox + x, oy + y, 1, 1);
    }
  }
}

export function buildPixelSprites() {
  const sprites = {};

  // Keeper (16x18)
  const keeperPal = {
    k: '#14101d', // ink outline
    h: '#4a6b53', // hood mid
    H: '#6b9470', // hood highlight
    d: '#2f4538', // hood shadow
    s: '#f2c9a0', // skin
    e: '#201a29', // eyes
    c: '#c97a3d', // scarf / trim
    C: '#e8a254', // scarf highlight
    b: '#5c4033', // boots / belt
    l: '#3b2820', // dark boots
  };
  sprites.keeperIdle = makeSprite(16, 18, (ctx) => {
    drawPixelGrid(ctx, '......kkkk......|.....kHHHHk.....|....kHHhhhHk....|....kHhssshk....|....kHseseek....|....kHssssHk....|.....kCCCCk.....|....kcccccck....|...kdhhhhhhdk...|...kdhhbbhhdk...|...kdhhhhhhdk...|....kddddddk....|....kddkkddk....|.....kb..bk.....|.....kl..lk.....|.....kk..kk.....', keeperPal, 0, 1);
  });

  sprites.keeperWalk = makeSprite(16, 18, (ctx) => {
    drawPixelGrid(ctx, '......kkkk......|.....kHHHHk.....|....kHHhhhHk....|....kHhssshk....|....kHseseek....|....kHssssHk....|.....kCCCCk.....|....kcccccck....|...kdhhhhhhdk...|...kdhhbbhhdk...|...kdhhhhhhdk...|....kddddddk....|....kddkkddk....|....kb....bk....|....kl....lk....|....kk....kk....', keeperPal, 0, 1);
  });

  // Pine Tree (24x28)
  const treePal = { k: '#13171d', t: '#5a3d28', T: '#785337', d: '#1d4030', m: '#2c5c3e', l: '#46824e', h: '#6ba85a' };
  sprites.tree = makeSprite(24, 28, (ctx) => {
    drawPixelGrid(ctx, '...........kk...........|..........khhk..........|.........khllhk.........|........khlmmllk........|........kmmmmmmdk.......|.......khllmmmdk........|......khlllmmmmdk.......|.....khlmmmmmmmddk......|....kmmmmmmdddddk.......|.....khllmmmmmddk.......|....khlllmmmmmmmdk......|...khlmmmmmmmmmdddk.....|..kmmmmmmdddddddk.......|....khllmmmmmmmddk......|...khlllmmmmmmmmmdk.....|..khlmmmmmmmmmmmdddk....|.kmmmmdddddddddddddk....|..kkkkkkkkkTTkkkkkkkk...|..........kTTk..........|..........kTtk..........|..........kTtk..........|..........kttk..........|.........kTtttk.........|.........kkkkkk.........', treePal, 0, 2);
  });

  // Berry Bush (18x16)
  const bushPal = { k: '#13171d', d: '#244d33', m: '#377043', l: '#569c55', r: '#e63956', R: '#ff8fa3' };
  sprites.bushFull = makeSprite(18, 16, (ctx) => {
    drawPixelGrid(ctx, '.....kkkkkkk......|...kklllllllkk....|..klllmllmmlmlk...|.kllRrlmmmrRmmlk..|.kmrrlmmmmrrlmdk..|klmmmmllmmmmllmdk.|kmmmmlrRlmmlrRlmdk|kmmmmlrrlmmlrrlmdk|kdmmdmmmmmmmmmmddk|.kddmmmmRrmmmmddk.|.kdddddmmrrdddddk.|..kddddddddddddk..|...kkkkkkkkkkkk...', bushPal, 0, 2);
  });
  sprites.bushEmpty = makeSprite(18, 16, (ctx) => {
    drawPixelGrid(ctx, '.....kkkkkkk......|...kkmmmmmmmkk....|..kmmmdmmddmdmk...|.kmmmdmddmmdmmdk..|.kmddmddddmddmdk..|kdmddddddddddmdkk.|kdddddddddddddddk.|.kdddddddddddddk..|..kdddddddddddk...|...kkkkkkkkkkk....', bushPal, 0, 4);
  });

  // Granite Boulder (20x18)
  const rockPal = { k: '#181822', h: '#c0cbdc', m: '#8b9bb4', d: '#5a6988', s: '#3a4466' };
  sprites.rock = makeSprite(20, 18, (ctx) => {
    drawPixelGrid(ctx, '......kkkkkkk.......|....kkhhhhhhhkk.....|...khhhhmmmmmmmk....|..khhmmmmmmmmddmk...|.khhmmmmmmddddddmk..|.khmmmdddddddddssk..|kmmmmdddddsssssssk..|kmddddddsssssssssk..|kddsssssssssssssk...|.ksssssssssssssk....|..kkkkkkkkkkkkk.....', rockPal, 0, 5);
  });

  // Campfire base tiers (24x22)
  const fireBasePal = { k: '#14101d', w: '#6e472b', W: '#96633c', a: '#2c2533', s: '#7e8ba3', S: '#b5c2d6', d: '#4f5a70', g: '#ff922b', G: '#ffd166' };
  sprites.campfireT1 = makeSprite(24, 22, (ctx) => {
    drawPixelGrid(ctx, '........kkkkkk........|......kksssssskk......|.....ksSaaaaaaaSdk....|....ksaaWwwwwWaaSdk...|...kssawWwwwwWwaassk..|...kddaaaaaaaaaaaddk..|....kdddddddddddddk...|.....kkkkkkkkkkkkk....', fireBasePal, 1, 11);
  });
  sprites.campfireT2 = makeSprite(24, 22, (ctx) => {
    drawPixelGrid(ctx, '......kkkkkkkkkk......|....kkSSssssssSSkk....|...kSSssaaaaaaassSk...|..kSsaWwwwwwwwwwWaSk..|..kssawwaaaaaaawassk..|..kddaaaaWwwwWaaaadk..|...kddssaaaaaaaasdk...|....kkddddddddddkk....|......kkkkkkkkkk......', fireBasePal, 1, 10);
  });
  sprites.campfireT3 = makeSprite(24, 22, (ctx) => {
    drawPixelGrid(ctx, '.....kkkkkkkkkkkk.....|...kkSSGgssssgGSSkk...|..kSSsGaaaaaaaaGsSSk..|.kSsaaWwwwwwwwwWaaSSk.|.kSgaawwwwwwwwwWaagSk.|.kddaagaaaaaaaaagaddk.|..kddssGgssssgGssddk..|...kkddddddddddddkk...|.....kkkkkkkkkkkk.....', fireBasePal, 1, 10);
  });

  // Standing Torch (12x20)
  sprites.standingTorch = makeSprite(12, 20, (ctx) => {
    drawPixelGrid(ctx, '....kkkk....|...kssssk...|...kwwwwk...|....kwwk....|....kwwk....|....kwwk....|....kwwk....|....kwwk....|....kkkk....', { k: '#14101d', s: '#5c6b82', w: '#7c5333' }, 0, 9);
  });

  // Wooden Spikes (20x18)
  sprites.spikes = makeSprite(20, 18, (ctx) => {
    drawPixelGrid(ctx, '....kk......kk....|...kllk....kllk...|...klwk....klwk...|..kllwk....klwdk..|..klwwk.kk.kwwdk..|.kllwwkkllkkwwddk.|.klwwwklwwlkwwddk.|.kwwwwklwwlkwwwdk.|kkbbbbkwwwwkbbbdkk|kddddddwwwwdddddk.|.kkkkkkkkkkkkkkkk.', { k: '#14101d', l: '#e2b679', w: '#b07b48', d: '#6e472b', b: '#4a3121' }, 1, 5);
  });

  // Shadow Wolf (22x16) & Ash Alpha (24x18)
  const wolfPal = { k: '#090810', d: '#1b182b', m: '#2c2845', h: '#443f66', e: '#ff3b4e', E: '#ffd166' };
  sprites.wolfA = makeSprite(22, 16, (ctx) => {
    drawPixelGrid(ctx, '...........kk..kk....|..........kmmkkmmk...|....kkkkkkmmmmmmmk...|..kkmmmmmmmmmmmmmhk..|.kddmmmmmmmmmmmeEmk..|kddmmmmmmmmmmmmmmmk..|kdmmmmmmmmmmdddddk...|.kkdmmddddmmkkkkk....|..kdkdk..kdkdk.......|.kdk.dk..kdk.dk......|.kk..kk..kk..kk......', wolfPal, 0, 3);
  });
  sprites.wolfB = makeSprite(22, 16, (ctx) => {
    drawPixelGrid(ctx, '...........kk..kk....|..........kmmkkmmk...|....kkkkkkmmmmmmmk...|..kkmmmmmmmmmmmmmhk..|.kddmmmmmmmmmmmeEmk..|kddmmmmmmmmmmmmmmmk..|kdmmmmmmmmmmdddddk...|.kkdmmddddmmkkkkk....|...kdkdk.kdkdk.......|..kdk..dk..kdk.......|..kk...kk...kk.......', wolfPal, 0, 3);
  });

  const alphaPal = { k: '#090810', d: '#242038', m: '#3d375c', h: '#c8c4dc', e: '#38d9ff', E: '#e7f9ff' };
  sprites.alphaWolf = makeSprite(24, 18, (ctx) => {
    drawPixelGrid(ctx, '............kk..kk.....|.....kh..khkmmkkmmk....|...kkhmkhmkmmmmmmmk....|..kddmmmmmmmmmmmmmhk...|.kddmmmmmmmmmmmmmmeEk..|kddmmmmmmmmmmmmmmmmmk..|kddmmmmmmmmmmmmddddk...|.kkdmmmddddmmmkkkkk....|..kdkdk...kdkdk........|.kdk.dk...kdk.dk.......|.kk..kk...kk..kk.......', alphaPal, 0, 4);
  });

  // Workbench (22x20)
  sprites.workbench = makeSprite(22, 20, (ctx) => {
    drawPixelGrid(ctx, '....kkkkkkkkkkkkkk....|...kWWWWWWWWWWWWWWk...|..kWWwwwwwTTwwwwwWWk..|..kWWwwHwwTTwwmmwWWk..|..kddddddddddddddddk..|...kbbk........kbbk...|...kbbkkkkkkkkkkbbk...|...kddkbbbbbbbbkddk...|...kbbk........kbbk...|...kddk........kddk...|...kkkk........kkkk...', { k: '#14101d', W: '#d9a36a', w: '#a36f41', d: '#664023', b: '#4a3121', T: '#8c9eb5', H: '#e2ebf5', m: '#5d6c82' }, 0, 7);
  });

  // Bear Trap Open & Snapped (18x16)
  sprites.bearTrapOpen = makeSprite(18, 16, (ctx) => {
    drawPixelGrid(ctx, '....kk......kk....|...ksskk..kkssk...|..kskksskksskksk..|.ksdk..kkkk..kdsk.|.ksdk.krrrrk.kdsk.|.ksdk..kkkk..kdsk.|..kskksskksskksk..|...ksskk..kkssk...|....kkkkkkkkkk....', { k: '#14101d', s: '#b8c4d4', d: '#66758c', r: '#d64550' }, 0, 5);
  });
  sprites.bearTrapSnapped = makeSprite(18, 16, (ctx) => {
    drawPixelGrid(ctx, '..................|.....kkkkkkkk.....|....ksskkkkssk....|...ksdskkkksksk...|...krrrrrrrrrrk...|....kddddddddk....|.....kkkkkkkk.....', { k: '#14101d', s: '#d0dbe8', d: '#5d6b80', r: '#e03e52' }, 0, 6);
  });

  // Ember Bat (18x14, 2 frames)
  const batPal = { k: '#14101d', d: '#3b1d2a', m: '#6e2c3e', f: '#ff7b29', e: '#ffd166' };
  sprites.emberBatA = makeSprite(18, 14, (ctx) => {
    drawPixelGrid(ctx, '.kk............kk.|kmmk..........kmmk|kmmmk..kkkk..kmmmk|.kmmmkkmddmkkmmmk.|..kdddmdeedmdddk..|...kkddmmmmddkk...|.....kkffffkk.....|.......kkkk.......', batPal, 0, 3);
  });
  sprites.emberBatB = makeSprite(18, 14, (ctx) => {
    drawPixelGrid(ctx, '.......kkkk.......|.....kkmddmkk.....|....kdmdeedmdk....|..kkddmmmmmmddkk..|.kmmmkdffffdkmmmk.|kmmkk..kkkk..kkmmk|.kk............kk.', batPal, 0, 4);
  });

  // Fog Stalker (24x24, 2 frames)
  const fogPal = { k: '#090c12', d: '#1f2d38', m: '#38515e', h: '#7da1ab', e: '#74f2ce', E: '#e6fff9' };
  sprites.fogStalkerA = makeSprite(24, 24, (ctx) => {
    drawPixelGrid(ctx, '........kkkkkk........|......kkhhhhhhkk......|.....khhmmmmmmhhk.....|....khmddkkkkddmhk....|....khdkeEkkEekdhk....|....khmddddddddmhk....|...kddmmmmmmmmmmddk...|..kddmmhhhhhhhhmmddk..|.khdmmddddddddddmmdhk.|.kdmmdmmmmmmmmmmmdmdk.|..kdkdmmddddddddmdkdk.|..kk.kdddk..kdddk..kk.|.....kddk....kddk.....|.....kddk....kddk.....|.....kkkk....kkkk.....', fogPal, 1, 5);
  });
  sprites.fogStalkerB = makeSprite(24, 24, (ctx) => {
    drawPixelGrid(ctx, '........kkkkkk........|......kkhhhhhhkk......|.....khhmmmmmmhhk.....|....khmddkkkkddmhk....|....khdkeEkkEekdhk....|....khmddddddddmhk....|...kddmmmmmmmmmmddk...|..kddmmhhhhhhhhmmddk..|.khdmmddddddddddmmdhk.|.kdmmdmmmmmmmmmmmdmdk.|..kdkdmmddddddddmdkdk.|....kkdddk..kdddkk....|....kddk......kddk....|....kkkk......kkkk....', fogPal, 1, 5);
  });

  // Small item icons (12x12) for pickups & HUD
  sprites.iconWood = makeSprite(12, 12, (ctx) => {
    drawPixelGrid(ctx, '............|...kkkkkk...|..kWWWWWWk..|.kWwwwwwWck.|.kwwwwwwcck.|..kkkkkkkk..|..kWWWWWWk..|.kWwwwwwWck.|.kwwwwwwcck.|..kkkkkkkk..', { k: '#14101d', W: '#c68b59', w: '#8c5834', c: '#e6be8a' }, 0, 1);
  });
  sprites.iconBerry = makeSprite(12, 12, (ctx) => {
    drawPixelGrid(ctx, '.....kkk....|....kgggk...|...kkkkkk...|..kRRrrRRk..|.kRrrrrrrrk.|.krrrrrrrrk.|..krrrrddk..|...kddddk...|....kkkk....', { k: '#14101d', g: '#52b788', R: '#ff8fa3', r: '#e63956', d: '#9e1932' }, 0, 1);
  });
  sprites.iconStone = makeSprite(12, 12, (ctx) => {
    drawPixelGrid(ctx, '............|....kkkk....|..kkHHHHkk..|.kHHmmmmddk.|.kHmmmmmddk.|.kmddddddsk.|..kssssssk..|...kkkkkk...', { k: '#14101d', H: '#d8e2ef', m: '#9ba9be', d: '#66758c', s: '#434d61' }, 0, 2);
  });
  sprites.iconTorch = makeSprite(12, 12, (ctx) => {
    drawPixelGrid(ctx, '.....kk.....|....kYYk....|...kYOOYk...|....kOOk....|....kssk....|....kwwk....|....kwwk....|....kwwk....|....kwwk....|.....kk.....', { k: '#14101d', Y: '#fff3bf', O: '#ff922b', s: '#7d8ca3', w: '#8c5834' }, 0, 1);
  });
  sprites.iconAxe = makeSprite(12, 12, (ctx) => {
    drawPixelGrid(ctx, '......kkkk..|.....kHHmmk.|....kHHmmmk.|....kmmwwdk.|.....kkwwk..|......kwwk..|.....kwwk...|....kwwk....|...kwwk.....|...kkk......', { k: '#14101d', H: '#dee7f2', m: '#8b9bb4', w: '#9c663b', d: '#664023' }, 0, 1);
  });
  sprites.iconSpikes = makeSprite(12, 12, (ctx) => {
    drawPixelGrid(ctx, '..kk....kk..|.kllk..kllk.|.klwk..klwk.|kllwk..klwdk|klwwk.kkwwdk|kwwbkkllkwdk|kbbwklwwkbdk|kddwklwwkddk|.kkkkkkkkkk.', { k: '#14101d', l: '#e6be8a', w: '#b07b48', d: '#6e472b', b: '#4a3121' }, 0, 2);
  });
  sprites.iconPelt = makeSprite(12, 12, (ctx) => {
    drawPixelGrid(ctx, '...kk..kk...|..khhkkhhk..|..khmddmhk..|.khhmmmmhhk.|.khddddddhk.|.kddddddddk.|..kddkkddk..|..kk....kk..', { k: '#14101d', h: '#c5b4d9', m: '#7d6c96', d: '#483b5c' }, 0, 2);
  });
  sprites.iconTrap = makeSprite(12, 12, (ctx) => {
    drawPixelGrid(ctx, '..kk....kk..|.kssk..kssk.|ksksskksskxk|ksdkrrrrkdsk|ksksskkssksk|.ksskkkkssk.|..kkkkkkkk..', { k: '#14101d', s: '#cbd5e1', d: '#64748b', r: '#e03e52', x: '#94a3b8' }, 0, 2);
  });
  sprites.iconCanteen = makeSprite(12, 12, (ctx) => {
    drawPixelGrid(ctx, '....kkkk....|....kWWk....|...kkkkkk...|..kBBBBBBk..|.kBbbHHbbBk.|.kBbbbbbbBk.|.kBddddddBk.|..kBBBBBBk..|...kkkkkk...', { k: '#14101d', W: '#c68b59', B: '#4dabf7', b: '#228be6', H: '#d0ebff', d: '#1864ab' }, 0, 1);
  });

  // v3 Sprites: Charred dead tree, Iron Ore, Ember Shard node, Beacon, Ash Spitter, Boss, Iron Axe, Lantern, Bandage
  sprites.deadTree = makeSprite(24, 28, (ctx) => {
    drawPixelGrid(ctx, '.........kk.............|........kddk.....kk.....|.......kdmddk...kddk....|........kkmdk..kdmdk....|....kk....kmkkkdmk......|...kddk...kmmmmddk......|...kdmdkkkmmddmmk.......|....kkdmmmmmddmk........|......kkkmmddmdk........|........kmmddmdk........|........kmmddmdk........|........kmddEmdk........|........kmmddmdk........|.......kdmddddmdk.......|......kkkkkkkkkkkk......', { k: '#14101d', d: '#362a33', m: '#594854', E: '#ff7b29' }, 0, 10);
  });
  sprites.ironOre = makeSprite(20, 18, (ctx) => {
    ctx.fillStyle = '#14101d';
    ctx.fillRect(3, 5, 14, 10);
    ctx.fillRect(5, 3, 10, 13);
    ctx.fillStyle = '#495057';
    ctx.fillRect(4, 6, 12, 8);
    ctx.fillRect(6, 4, 8, 10);
    ctx.fillStyle = '#748ffc';
    ctx.fillRect(6, 6, 3, 4);
    ctx.fillRect(11, 8, 3, 4);
    ctx.fillStyle = '#a5d8ff';
    ctx.fillRect(7, 7, 2, 2);
    ctx.fillRect(12, 9, 2, 1);
  });
  sprites.emberNode = makeSprite(18, 18, (ctx) => {
    ctx.fillStyle = '#14101d';
    ctx.fillRect(3, 6, 12, 10);
    ctx.fillRect(7, 2, 4, 14);
    ctx.fillStyle = '#2b2433';
    ctx.fillRect(4, 8, 10, 7);
    ctx.fillStyle = '#ff7b29';
    ctx.fillRect(8, 3, 2, 9);
    ctx.fillRect(5, 6, 2, 6);
    ctx.fillRect(11, 7, 2, 5);
    ctx.fillStyle = '#ffe066';
    ctx.fillRect(8, 5, 2, 4);
  });
  sprites.beaconUnlit = makeSprite(22, 26, (ctx) => {
    ctx.fillStyle = '#14101d';
    ctx.fillRect(5, 8, 12, 16);
    ctx.fillRect(3, 18, 16, 6);
    ctx.fillStyle = '#5c6670';
    ctx.fillRect(6, 9, 10, 13);
    ctx.fillRect(4, 19, 14, 4);
    ctx.fillStyle = '#8b9bb4';
    ctx.fillRect(7, 10, 8, 4);
    ctx.fillStyle = '#ff922b';
    ctx.fillRect(9, 12, 4, 2);
  });
  sprites.ashSpitter = makeSprite(18, 18, (ctx) => {
    drawPixelGrid(ctx, [
      '....kkkkkk....',
      '...kOOooOOk...',
      '..kOdddddddok.',
      '..kOdkYYkdOok.',
      '...kdddddddok.',
      '..kkddOOddkk..',
      '.kddddOOddddk.',
      '..kddkkkkddk..',
      '...kk....kk...',
    ], { k: '#14101d', O: '#ff7b29', o: '#c95322', d: '#3d2c3e', Y: '#fff3bf' }, 2, 4);
  });
  sprites.ashLord = makeSprite(26, 26, (ctx) => {
    ctx.fillStyle = '#14101d';
    ctx.fillRect(3, 6, 20, 16);
    ctx.fillRect(1, 2, 4, 7);
    ctx.fillRect(21, 2, 4, 7);
    ctx.fillStyle = '#3c2a42';
    ctx.fillRect(5, 7, 16, 13);
    ctx.fillStyle = '#ff922b';
    ctx.fillRect(2, 3, 2, 4);
    ctx.fillRect(22, 3, 2, 4);
    ctx.fillRect(9, 12, 8, 5);
    ctx.fillStyle = '#ffe066';
    ctx.fillRect(7, 9, 3, 2);
    ctx.fillRect(16, 9, 3, 2);
    ctx.fillRect(11, 13, 4, 3);
  });
  sprites.iconIronAxe = makeSprite(12, 12, (ctx) => {
    drawPixelGrid(ctx, [
      '.....kkkkk..',
      '....kIIBBmk.',
      '...kIIBBmmk.',
      '...kmmwwdk..',
      '....kkwwk...',
      '.....kwwk...',
      '....kwwk....',
      '...kwwk.....',
      '..kwwk......',
      '..kkk.......',
    ], { k: '#14101d', I: '#e7f5ff', B: '#74c0fc', m: '#5c7cfa', w: '#9c663b', d: '#664023' }, 0, 1);
  });
  sprites.iconLantern = makeSprite(12, 12, (ctx) => {
    ctx.fillStyle = '#14101d';
    ctx.fillRect(3, 1, 6, 10);
    ctx.fillRect(2, 3, 8, 7);
    ctx.fillStyle = '#e69f3a';
    ctx.fillRect(4, 2, 4, 8);
    ctx.fillStyle = '#fff3bf';
    ctx.fillRect(4, 4, 4, 4);
    ctx.fillStyle = '#ff922b';
    ctx.fillRect(5, 5, 2, 2);
  });
  sprites.iconBandage = makeSprite(12, 12, (ctx) => {
    ctx.fillStyle = '#14101d';
    ctx.fillRect(2, 2, 8, 8);
    ctx.fillStyle = '#f8f9fa';
    ctx.fillRect(3, 3, 6, 6);
    ctx.fillStyle = '#ff4d6d';
    ctx.fillRect(5, 4, 2, 4);
    ctx.fillRect(4, 5, 4, 2);
  });

  return sprites;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  const lightCtx = lightCanvas.getContext('2d');
  return {
    canvas,
    ctx,
    lightCanvas,
    lightCtx,
    sprites: buildPixelSprites(),
    uiHits: {
      craftCards: [],
      hotbarSlots: [],
      playBtn: null,
      restartBtn: null,
      bandageBtn: null,
    },
  };
}

function drawFlameSprite(ctx, x, y, scale, now, power = 1) {
  const f = Math.sin(now * 0.015) * 1.4;
  const h = (10 + Math.cos(now * 0.021) * 2.5) * scale * power;
  const w = 6 * scale * power;

  ctx.fillStyle = '#ff6b2c';
  ctx.fillRect(Math.round(x - w), Math.round(y - h * 0.45), Math.round(w * 2), Math.round(h * 0.55));
  ctx.fillRect(Math.round(x - w * 0.65 + f * 0.5), Math.round(y - h * 0.85), Math.round(w * 1.3), Math.round(h * 0.5));

  ctx.fillStyle = '#ffd166';
  ctx.fillRect(Math.round(x - w * 0.55), Math.round(y - h * 0.38), Math.round(w * 1.1), Math.round(h * 0.42));
  ctx.fillRect(Math.round(x - w * 0.3 + f * 0.7), Math.round(y - h * 0.72), Math.round(w * 0.6), Math.round(h * 0.35));

  ctx.fillStyle = '#fff9db';
  ctx.fillRect(Math.round(x - w * 0.22), Math.round(y - h * 0.25), Math.round(w * 0.44), Math.round(h * 0.25));
}

export function renderWorldScene(renderer, state, now) {
  const { ctx, sprites } = renderer;
  const { world, player, enemyManager, camera, input } = state;
  const ts = world.tileSize;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.scale(WORLD_SCALE, WORLD_SCALE);
  const shakeX = player.shakePower > 0.2 ? (Math.sin(now * 0.09) * player.shakePower) : 0;
  const shakeY = player.shakePower > 0.2 ? (Math.cos(now * 0.11) * player.shakePower) : 0;
  ctx.translate(-Math.round(camera.x + shakeX), -Math.round(camera.y + shakeY));

  const startTx = Math.max(0, Math.floor(camera.x / ts) - 1);
  const endTx = Math.min(world.cols - 1, Math.ceil((camera.x + camera.viewW) / ts) + 1);
  const startTy = Math.max(0, Math.floor(camera.y / ts) - 1);
  const endTy = Math.min(world.rows - 1, Math.ceil((camera.y + camera.viewH) / ts) + 1);

  for (let ty = startTy; ty <= endTy; ty++) {
    for (let tx = startTx; tx <= endTx; tx++) {
      const idx = ty * world.cols + tx;
      const tile = world.tiles[idx];
      const decor = world.tileDecor[idx];
      const px = tx * ts;
      const py = ty * ts;

      if (tile === 0) ctx.fillStyle = (tx + ty) % 2 === 0 ? '#4a7645' : '#467041';
      else if (tile === 1) ctx.fillStyle = (tx + ty) % 2 === 0 ? '#365a3b' : '#335538';
      else if (tile === 2) ctx.fillStyle = (tx + ty) % 2 === 0 ? '#70553e' : '#6c523b';
      else if (tile === 3) ctx.fillStyle = '#5c665f';
      else if (tile === 5) ctx.fillStyle = (tx + ty) % 2 === 0 ? '#544643' : '#4b3e3c';
      else if (tile === 6 || tile === 7) ctx.fillStyle = (tx + ty) % 2 === 0 ? '#3f3b47' : '#383440';
      else ctx.fillStyle = ((tx + ty + Math.floor(now / 600)) % 2 === 0) ? '#2b5876' : '#316282';

      ctx.fillRect(px, py, ts, ts);

      if (tile === 0 && decor < 4) {
        ctx.fillStyle = decor === 0 ? '#ffd166' : '#6ea84f';
        ctx.fillRect(px + 5 + (decor * 4), py + 7, 2, 2);
        ctx.fillRect(px + 14, py + 16, 2, 1);
      } else if (tile === 1 && decor < 3) {
        ctx.fillStyle = '#29442e';
        ctx.fillRect(px + 6 + decor * 4, py + 14, 3, 2);
      } else if (tile === 2 && decor < 4) {
        ctx.fillStyle = '#856950';
        ctx.fillRect(px + 5 + decor * 3, py + 11, 3, 2);
      } else if (tile === 5 && decor < 4) {
        ctx.fillStyle = '#6b5954';
        ctx.fillRect(px + 4 + decor * 4, py + 9, 3, 2);
      } else if (tile === 6 && decor < 4) {
        ctx.fillStyle = '#534d5e';
        ctx.fillRect(px + 5 + decor * 4, py + 13, 3, 2);
      } else if (tile === 7) {
        ctx.fillStyle = '#5a2214';
        ctx.fillRect(px + 3, py + 9, 6, 3);
        ctx.fillRect(px + 8, py + 11, 7, 3);
        ctx.fillRect(px + 14, py + 13, 6, 3);
        ctx.fillStyle = Math.floor(now / 360 + tx) % 2 === 0 ? '#e85d22' : '#ff922b';
        ctx.fillRect(px + 4, py + 10, 4, 1);
        ctx.fillRect(px + 9, py + 12, 5, 1);
        ctx.fillRect(px + 15, py + 14, 4, 1);
      } else if (tile === 4) {
        if (decor < 6) {
          ctx.fillStyle = '#73cbe6';
          const waveOff = Math.floor(Math.sin(now * 0.004 + tx) * 2);
          ctx.fillRect(px + 6 + waveOff, py + 10, 6, 1);
        }
        // Subtle water shimmer sparkles
        if ((tx * 7 + ty * 13 + Math.floor(now / 360)) % 11 === 0) {
          ctx.fillStyle = '#d8f5ff';
          ctx.fillRect(px + 14, py + 6, 2, 1);
        }
      }
    }
  }

  // Pond rain ripples & ambient water rings
  for (const rip of world.waterRipples) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(0.85, rip.life / rip.maxLife));
    ctx.strokeStyle = '#bce6ff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(rip.x, rip.y, rip.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Soft dashed safe-perimeter guide around the campfire at dusk & night
  if (world.campfire.fuel > 0 && world.darkness > 0.12) {
    ctx.save();
    ctx.strokeStyle = world.campfire.fuel < 22 ? 'rgba(255, 95, 70, 0.45)' : 'rgba(255, 195, 92, 0.28)';
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(world.campfire.x, world.campfire.y, world.campfire.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Placement ghost preview for spikes, bear trap, workbench, and beacon
  const activeSlot = HOTBAR_SLOTS[player.activeSlot];
  const previewKind = state.mode !== 'playing'
    ? null
    : player.pendingBuild === 'workbench' || player.pendingBuild === 'beacon'
      ? player.pendingBuild
      : activeSlot && activeSlot.id === 'spikes' && player.inventory.spikes > 0
        ? 'wooden_spikes'
        : activeSlot && activeSlot.id === 'trap' && (player.inventory.trap ?? 0) > 0
          ? 'bear_trap'
          : null;
  if (previewKind) {
    const htx = Math.floor(input.mouseWorldX / ts);
    const hty = Math.floor(input.mouseWorldY / ts);
    const check = validatePlacement(world, player, previewKind, htx, hty);
    ctx.fillStyle = check.ok ? 'rgba(130, 235, 145, 0.35)' : 'rgba(255, 90, 90, 0.35)';
    ctx.fillRect(htx * ts, hty * ts, ts, ts);
    ctx.globalAlpha = 0.75;
    const prevSpr = previewKind === 'beacon'
      ? sprites.beaconUnlit
      : previewKind === 'workbench'
        ? sprites.workbench
        : previewKind === 'bear_trap'
          ? sprites.bearTrapOpen
          : sprites.spikes;
    ctx.drawImage(prevSpr, htx * ts + 2, hty * ts + 3);
    ctx.globalAlpha = 1;
  }

  // Depth-sorted world drawables
  const drawables = [];

  for (const node of world.resources) {
    if (node.depleted) continue;
    drawables.push({
      y: node.y,
      draw: () => {
        const jx = node.shake > 0 ? Math.sin(now * 0.14) * 2 : 0;
        ctx.fillStyle = 'rgba(12, 14, 22, 0.32)';
        ctx.beginPath();
        ctx.ellipse(node.x, node.y + 7, 10, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        if (node.kind === 'tree') {
          ctx.drawImage(sprites.tree, Math.round(node.x - 12 + jx), Math.round(node.y - 21));
        } else if (node.kind === 'dead_tree') {
          ctx.drawImage(sprites.deadTree, Math.round(node.x - 12 + jx), Math.round(node.y - 21));
        } else if (node.kind === 'iron_ore') {
          ctx.drawImage(sprites.ironOre, Math.round(node.x - 10 + jx), Math.round(node.y - 10));
        } else if (node.kind === 'ember_node') {
          ctx.drawImage(sprites.emberNode, Math.round(node.x - 9 + jx), Math.round(node.y - 11));
        } else if (node.kind === 'bush') {
          ctx.drawImage(sprites.bushFull, Math.round(node.x - 9 + jx), Math.round(node.y - 9));
        } else {
          ctx.drawImage(sprites.rock, Math.round(node.x - 10 + jx), Math.round(node.y - 10));
        }
        if (node.hp < node.maxHp) {
          ctx.fillStyle = '#14101d';
          ctx.fillRect(node.x - 9, node.y - 17, 18, 3);
          ctx.fillStyle = '#ffd166';
          ctx.fillRect(node.x - 8, node.y - 16, Math.round(16 * (node.hp / node.maxHp)), 1);
        }
      },
    });
  }

  for (const s of world.structures) {
    drawables.push({
      y: s.kind === 'bear_trap' ? s.y - 6 : s.y,
      draw: () => {
        if (s.kind === 'wooden_spikes') {
          ctx.fillStyle = 'rgba(12, 14, 22, 0.3)';
          ctx.fillRect(Math.round(s.x - 7), Math.round(s.y + 4), 14, 3);
          ctx.drawImage(sprites.spikes, Math.round(s.x - 10), Math.round(s.y - 10));
          if (s.hp < s.maxHp) {
            ctx.fillStyle = '#14101d';
            ctx.fillRect(s.x - 8, s.y - 14, 16, 3);
            ctx.fillStyle = '#e8a254';
            ctx.fillRect(s.x - 7, s.y - 13, Math.round(14 * (s.hp / s.maxHp)), 1);
          }
        } else if (s.kind === 'workbench') {
          ctx.fillStyle = 'rgba(12, 14, 22, 0.36)';
          ctx.fillRect(Math.round(s.x - 9), Math.round(s.y + 5), 18, 4);
          ctx.drawImage(sprites.workbench, Math.round(s.x - 11), Math.round(s.y - 11));
        } else if (s.kind === 'beacon') {
          ctx.fillStyle = 'rgba(12, 14, 22, 0.4)';
          ctx.fillRect(Math.round(s.x - 9), Math.round(s.y + 5), 18, 4);
          ctx.drawImage(sprites.beaconUnlit, Math.round(s.x - 11), Math.round(s.y - 17));
          if (s.lit) drawFlameSprite(ctx, s.x, s.y - 10, 1.3, now, 1.5);
        } else if (s.kind === 'bear_trap') {
          const spr = s.armed ? sprites.bearTrapOpen : sprites.bearTrapSnapped;
          ctx.drawImage(spr, Math.round(s.x - 9), Math.round(s.y - 8));
        } else {
          ctx.fillStyle = 'rgba(12, 14, 22, 0.3)';
          ctx.fillRect(Math.round(s.x - 7), Math.round(s.y + 4), 14, 3);
          ctx.drawImage(sprites.standingTorch, Math.round(s.x - 6), Math.round(s.y - 14));
          drawFlameSprite(ctx, s.x, s.y - 8, 0.62, now + s.id * 97, 0.9);
        }
      },
    });
  }

  for (const p of world.pickups) {
    drawables.push({
      y: p.y,
      draw: () => {
        const bob = Math.sin(now * 0.006 + p.id) * 1.5;
        ctx.fillStyle = 'rgba(12, 14, 22, 0.3)';
        ctx.fillRect(Math.round(p.x - 4), Math.round(p.y + 4), 8, 2);
        if (p.kind === 'iron') {
          ctx.fillStyle = '#14101d';
          ctx.fillRect(Math.round(p.x - 5), Math.round(p.y - 4 + bob), 10, 7);
          ctx.fillStyle = '#74c0fc';
          ctx.fillRect(Math.round(p.x - 4), Math.round(p.y - 3 + bob), 8, 5);
        } else if (p.kind === 'ember_shard') {
          ctx.fillStyle = '#14101d';
          ctx.fillRect(Math.round(p.x - 4), Math.round(p.y - 6 + bob), 8, 9);
          ctx.fillStyle = '#ff922b';
          ctx.fillRect(Math.round(p.x - 3), Math.round(p.y - 5 + bob), 6, 7);
          ctx.fillStyle = '#ffe066';
          ctx.fillRect(Math.round(p.x - 1), Math.round(p.y - 4 + bob), 2, 4);
        } else {
          const icon = p.kind === 'wood'
            ? sprites.iconWood
            : p.kind === 'berries'
              ? sprites.iconBerry
              : p.kind === 'pelt'
                ? sprites.iconPelt
                : sprites.iconStone;
          ctx.drawImage(icon, Math.round(p.x - 6), Math.round(p.y - 7 + bob));
        }
      },
    });
  }

  // Campfire
  drawables.push({
    y: world.campfire.y,
    draw: () => {
      const fire = world.campfire;
      const base = fire.tier >= 3 ? sprites.campfireT3 : fire.tier === 2 ? sprites.campfireT2 : sprites.campfireT1;
      ctx.fillStyle = 'rgba(12, 10, 18, 0.35)';
      ctx.beginPath();
      ctx.ellipse(fire.x, fire.y + 5, 13, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(base, Math.round(fire.x - 12), Math.round(fire.y - 11));
      if (fire.fuel > 0) {
        const power = 0.65 + 0.55 * (fire.fuel / fire.maxFuel) + (fire.tier - 1) * 0.22;
        drawFlameSprite(ctx, fire.x, fire.y - 1, 1.0, now, power);
      }
    },
  });

  // Player
  drawables.push({
    y: player.y,
    draw: () => {
      const bob = player.walkPhase > 0 ? Math.sin(player.walkPhase) * 1.4 : 0;
      const spr = player.walkPhase > 0 && Math.floor(player.walkPhase / 3) % 2 === 1 ? sprites.keeperWalk : sprites.keeperIdle;
      ctx.fillStyle = 'rgba(12, 14, 22, 0.36)';
      ctx.beginPath();
      ctx.ellipse(player.x, player.y + 7, 7, 3, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(Math.round(player.x), Math.round(player.y - 9 + bob));
      if (player.facingX < 0) ctx.scale(-1, 1);
      if (player.hitFlash > 0 && Math.floor(now / 60) % 2 === 0) {
        ctx.globalAlpha = 0.55;
      }
      ctx.drawImage(spr, -8, -8);
      if (player.armor > 0) {
        ctx.fillStyle = '#c5b4d9';
        ctx.fillRect(-5, -1, 10, 3);
        ctx.fillStyle = '#7d6c96';
        ctx.fillRect(-4, 1, 8, 2);
      }
      ctx.restore();

      // Held item indicator in hand
      const slotId = activeSlot ? activeSlot.id : 'axe';
      if (slotId === 'torch' && player.inventory.torch > 0) {
        const tx = player.x + Math.cos(player.aimAngle) * 10;
        const ty = player.y - 4 + Math.sin(player.aimAngle) * 8;
        ctx.drawImage(sprites.iconTorch, Math.round(tx - 6), Math.round(ty - 6));
      } else if (slotId === 'axe') {
        const ax = player.x + Math.cos(player.aimAngle) * 9;
        const ay = player.y - 3 + Math.sin(player.aimAngle) * 7;
        ctx.drawImage(player.axeTier >= 2 ? sprites.iconIronAxe : sprites.iconAxe, Math.round(ax - 6), Math.round(ay - 6));
      }
      if (player.hasLantern) {
        ctx.fillStyle = '#ffe066';
        ctx.fillRect(Math.round(player.x - (player.facingX >= 0 ? 7 : -5)), Math.round(player.y - 3), 3, 4);
      }

      // Axe slash arc
      if (player.swingTimer > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(235, 244, 255, 0.85)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(player.x, player.y - 3, 20, player.swingAngle - 0.8, player.swingAngle + 0.8);
        ctx.stroke();
        ctx.restore();
      }

      // Fiery torch sweep arc
      if (player.torchSwingTimer > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 130, 35, 0.9)';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(player.x, player.y - 3, 32, player.torchSwingAngle - 1.0, player.torchSwingAngle + 1.0);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 232, 128, 0.95)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(player.x, player.y - 3, 30, player.torchSwingAngle - 0.9, player.torchSwingAngle + 0.9);
        ctx.stroke();
        ctx.restore();
      }
    },
  });

  // Enemies (Shadow Wolf, Ash Alpha, Ember Bat, Fog Stalker, Ash Spitter, Ash Chieftain Boss)
  for (const wolf of enemyManager.wolves) {
    drawables.push({
      y: wolf.y,
      draw: () => {
        const hover = wolf.flying ? -6 + Math.sin(now * 0.012 + wolf.id) * 2.5 : 0;
        ctx.fillStyle = 'rgba(8, 8, 16, 0.4)';
        ctx.beginPath();
        ctx.ellipse(wolf.x, wolf.y + 6, wolf.isBoss ? 14 : wolf.flying ? 6 : 9, wolf.isBoss ? 5 : 3, 0, 0, Math.PI * 2);
        ctx.fill();

        let spr;
        if (wolf.kind === 'ash_lord') {
          spr = sprites.ashLord;
        } else if (wolf.kind === 'ash_spitter') {
          spr = sprites.ashSpitter;
        } else if (wolf.kind === 'ash_alpha') {
          spr = sprites.alphaWolf;
        } else if (wolf.kind === 'ember_bat') {
          spr = Math.floor(wolf.animPhase * 1.3) % 2 === 0 ? sprites.emberBatA : sprites.emberBatB;
        } else if (wolf.kind === 'fog_stalker') {
          spr = Math.floor(wolf.animPhase * 0.65) % 2 === 0 ? sprites.fogStalkerA : sprites.fogStalkerB;
        } else {
          spr = Math.floor(wolf.animPhase) % 2 === 0 ? sprites.wolfA : sprites.wolfB;
        }

        ctx.save();
        ctx.translate(Math.round(wolf.x), Math.round(wolf.y - 2 + hover));
        if (wolf.facingX < 0) ctx.scale(-1, 1);
        if (wolf.hitFlash > 0) ctx.globalAlpha = 0.65;
        ctx.drawImage(spr, -Math.round(spr.width / 2), -Math.round(spr.height / 2));
        ctx.restore();

        if (wolf.rootedTimer > 0) {
          ctx.strokeStyle = '#ffd166';
          ctx.lineWidth = 1;
          ctx.strokeRect(Math.round(wolf.x - 8), Math.round(wolf.y + 2), 16, 4);
        }

        if (wolf.hp < wolf.maxHp) {
          const bw = wolf.isBoss ? 28 : 16;
          ctx.fillStyle = '#14101d';
          ctx.fillRect(wolf.x - bw / 2 - 1, wolf.y - (wolf.isBoss ? 19 : 14) + hover, bw + 2, 3);
          ctx.fillStyle = wolf.burningTimer > 0 ? '#ff922b' : wolf.isBoss ? '#ffd166' : '#ff4d6d';
          ctx.fillRect(wolf.x - bw / 2, wolf.y - (wolf.isBoss ? 18 : 13) + hover, Math.round(bw * (wolf.hp / wolf.maxHp)), 1);
        }
      },
    });
  }

  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();

  // Unlit world particles
  for (const pt of world.particles) {
    if (pt.lit) continue;
    ctx.globalAlpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
    ctx.fillStyle = pt.color;
    ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

export function renderLightingPass(renderer, state, now) {
  const { ctx, lightCanvas, lightCtx } = renderer;
  const { world, player, enemyManager, camera } = state;
  const w = renderer.canvas.width;
  const h = renderer.canvas.height;

  if (lightCanvas.width !== w || lightCanvas.height !== h) {
    lightCanvas.width = w;
    lightCanvas.height = h;
  }

  // Ambient day/dusk/night tint
  lightCtx.globalCompositeOperation = 'source-over';
  lightCtx.clearRect(0, 0, w, h);

  let ambientColor = `rgba(255, 224, 150, ${Math.max(0.04, world.darkness * 0.25).toFixed(3)})`;
  if (world.phase === 'dusk') {
    ambientColor = `rgba(48, 26, 56, ${world.darkness.toFixed(3)})`;
  } else if (world.phase === 'night') {
    ambientColor = world.weather.kind === 'fog'
      ? `rgba(18, 28, 38, ${world.darkness.toFixed(3)})`
      : `rgba(9, 14, 34, ${world.darkness.toFixed(3)})`;
  } else if (world.phase === 'dawn') {
    ambientColor = `rgba(44, 28, 52, ${world.darkness.toFixed(3)})`;
  } else if (world.weather.kind === 'fog') {
    ambientColor = `rgba(140, 165, 178, ${world.darkness.toFixed(3)})`;
  } else if (world.weather.kind === 'rain') {
    ambientColor = `rgba(28, 42, 72, ${world.darkness.toFixed(3)})`;
  }
  lightCtx.fillStyle = ambientColor;
  lightCtx.fillRect(0, 0, w, h);

  // Carve warm firelight pools out of darkness
  const lights = getLightSources(world, player);
  if (world.darkness > 0.08) {
    lightCtx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < lights.length; i++) {
      const l = lights[i];
      const sx = (l.x - camera.x) * WORLD_SCALE;
      const sy = (l.y - camera.y) * WORLD_SCALE;
      const flicker = 1 + Math.sin(now * 0.011 + i * 2.1) * 0.035;
      const sr = l.radius * WORLD_SCALE * flicker;
      const grad = lightCtx.createRadialGradient(sx, sy, sr * 0.18, sx, sy, sr);
      grad.addColorStop(0, `rgba(0, 0, 0, ${l.strength})`);
      grad.addColorStop(0.55, `rgba(0, 0, 0, ${l.strength * 0.72})`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      lightCtx.fillStyle = grad;
      lightCtx.beginPath();
      lightCtx.arc(sx, sy, sr, 0, Math.PI * 2);
      lightCtx.fill();
    }
  }
  ctx.drawImage(lightCanvas, 0, 0);

  // Additive warm ember glow around fires
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < lights.length; i++) {
    const l = lights[i];
    if (l.strength < 0.6) continue;
    const sx = (l.x - camera.x) * WORLD_SCALE;
    const sy = (l.y - camera.y) * WORLD_SCALE;
    const sr = l.radius * WORLD_SCALE * 0.72;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, sr);
    glow.addColorStop(0, 'rgba(255, 148, 45, 0.24)');
    glow.addColorStop(0.5, 'rgba(255, 100, 28, 0.09)');
    glow.addColorStop(1, 'rgba(255, 80, 20, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Drifting fog mist bands & slanted pixel rain streaks
  renderWeatherPass(renderer, state, now);

  // Render glowing eyes, telegraph '!', lit flame particles, and floating popups above darkness & fog!
  ctx.save();
  ctx.scale(WORLD_SCALE, WORLD_SCALE);
  ctx.translate(-Math.round(camera.x), -Math.round(camera.y));

  for (const wolf of enemyManager.wolves) {
    if (wolf.hp <= 0) continue;
    const hover = wolf.flying ? -6 + Math.sin(now * 0.012 + wolf.id) * 2.5 : 0;
    if (world.darkness > 0.20 || world.weather.kind === 'fog') {
      const eyeColor = wolf.kind === 'ash_alpha'
        ? '#5ae2ff'
        : wolf.kind === 'ember_bat'
          ? '#ffb703'
          : wolf.kind === 'fog_stalker'
            ? '#74f2ce'
            : wolf.state === 'flee'
              ? '#ffd166'
              : '#ff3b4e';
      ctx.fillStyle = eyeColor;
      const ex = wolf.x + wolf.facingX * 6;
      const ey = wolf.y - 3 + hover;
      ctx.fillRect(Math.round(ex - 1), Math.round(ey), 2, 2);
      ctx.fillRect(Math.round(ex + wolf.facingX * 2), Math.round(ey), 2, 2);
    }

    // Lunge / Spitter windup telegraph '!' cue above enemy head
    if (wolf.state === 'telegraph' || wolf.state === 'windup') {
      const pulse = Math.floor(now / 70) % 2 === 0;
      const topY = wolf.isBoss ? 28 : 22;
      ctx.fillStyle = '#0b0912';
      ctx.fillRect(Math.round(wolf.x - 3), Math.round(wolf.y - topY), 6, 10);
      ctx.fillStyle = pulse ? (wolf.state === 'windup' ? '#ff7b29' : '#ff3b4e') : '#ffd166';
      ctx.fillRect(Math.round(wolf.x - 1), Math.round(wolf.y - topY + 1), 2, 5);
      ctx.fillRect(Math.round(wolf.x - 1), Math.round(wolf.y - topY + 8), 2, 2);
      if (wolf.state === 'windup') {
        ctx.fillStyle = pulse ? '#fff3bf' : '#ff7b29';
        ctx.fillRect(Math.round(wolf.x + wolf.facingX * 8 - 2), Math.round(wolf.y - 5), 4, 4);
      }
    }
  }

  // Ranged ember projectiles rendered brightly above darkness
  for (const proj of world.projectiles) {
    ctx.fillStyle = '#ff6b2c';
    ctx.fillRect(Math.round(proj.x - 4), Math.round(proj.y - 4), 8, 8);
    ctx.fillStyle = '#ffe066';
    ctx.fillRect(Math.round(proj.x - 2), Math.round(proj.y - 2), 4, 4);
  }

  for (const pt of world.particles) {
    if (!pt.lit) continue;
    ctx.globalAlpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
    ctx.fillStyle = pt.color;
    ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
  }
  ctx.globalAlpha = 1;

  ctx.font = 'bold 7px monospace';
  ctx.textAlign = 'center';
  for (const pop of world.popups) {
    ctx.globalAlpha = Math.max(0, Math.min(1, pop.life / pop.maxLife));
    ctx.fillStyle = '#0c0a14';
    ctx.fillText(pop.text, Math.round(pop.x) + 1, Math.round(pop.y) + 1);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, Math.round(pop.x), Math.round(pop.y));
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

export function renderWeatherPass(renderer, state, now) {
  const { ctx } = renderer;
  const { world, camera } = state;
  const cw = renderer.canvas.width;
  const ch = renderer.canvas.height;

  if (world.weather.kind === 'rain') {
    ctx.save();
    ctx.strokeStyle = 'rgba(165, 210, 255, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const drop of world.rainDrops) {
      const sx = (drop.x - camera.x) * WORLD_SCALE;
      const sy = (drop.y - camera.y) * WORLD_SCALE;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 4, sy + 14);
    }
    ctx.stroke();
    ctx.restore();
  } else if (world.weather.kind === 'fog') {
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const drift = ((world.weather.fogPhase * (18 + i * 7) + i * 260) % (cw + 480)) - 240;
      const fy = 110 + i * 155 + Math.sin(now * 0.0008 + i) * 18;
      const grad = ctx.createRadialGradient(drift, fy, 20, drift, fy, 260);
      grad.addColorStop(0, 'rgba(182, 208, 222, 0.22)');
      grad.addColorStop(0.6, 'rgba(155, 185, 202, 0.10)');
      grad.addColorStop(1, 'rgba(140, 170, 190, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cw, ch);
    }
    ctx.restore();
  }
}

export function renderOffscreenThreatArrows(renderer, state, now) {
  const { ctx } = renderer;
  const { enemyManager, camera } = state;
  const cw = renderer.canvas.width;
  const ch = renderer.canvas.height;
  const margin = 24;

  for (const wolf of enemyManager.wolves) {
    if (wolf.hp <= 0 || wolf.state === 'retreat') continue;
    const sx = (wolf.x - camera.x) * WORLD_SCALE;
    const sy = (wolf.y - camera.y) * WORLD_SCALE;
    if (sx >= 10 && sx <= cw - 10 && sy >= 10 && sy <= ch - 10) continue;

    const ang = Math.atan2(sy - ch / 2, sx - cw / 2);
    const ax = Math.max(margin, Math.min(cw - margin, sx));
    const ay = Math.max(margin, Math.min(ch - margin, sy));
    const pulse = 0.72 + 0.28 * Math.sin(now * 0.012 + wolf.id);

    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(ang);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#0b0912';
    ctx.beginPath();
    ctx.moveTo(15, 0);
    ctx.lineTo(-10, -10);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = wolf.isBoss ? '#ffd166' : wolf.kind === 'ash_spitter' ? '#ff922b' : wolf.kind === 'fog_stalker' ? '#74f2ce' : '#ff3b4e';
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(-8, -7);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawPanel(ctx, x, y, w, h, borderColor = '#5a4e6e') {
  ctx.fillStyle = 'rgba(18, 16, 26, 0.88)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#0b0912';
  ctx.lineWidth = 4;
  ctx.strokeRect(x, y, w, h);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
}

function drawMeterBar(ctx, x, y, w, h, label, value, maxValue, fillColor, warnPulse = false) {
  ctx.fillStyle = '#e9e2d0';
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y + 13);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#f8f9fa';
  ctx.fillText(`${Math.ceil(value)}/${maxValue}`, x + w, y + 13);

  const bx = x;
  const by = y + 18;
  const bh = h - 18;
  ctx.fillStyle = '#0e0c16';
  ctx.fillRect(bx, by, w, bh);
  const pct = Math.max(0, Math.min(1, value / maxValue));
  ctx.fillStyle = warnPulse ? '#ff4d4d' : fillColor;
  ctx.fillRect(bx + 2, by + 2, Math.round((w - 4) * pct), bh - 4);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(bx + 2, by + 2, Math.round((w - 4) * pct), 3);
}

export function renderPixelHud(renderer, state, now) {
  const { ctx, sprites, uiHits } = renderer;
  const { world, player, enemyManager } = state;
  const cw = renderer.canvas.width;
  const ch = renderer.canvas.height;

  uiHits.craftCards = [];
  uiHits.hotbarSlots = [];
  uiHits.bandageBtn = null;

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // 1. Top-Left Survival Meters (HP, Hunger, Thirst, Fire Fuel)
  drawPanel(ctx, 16, 12, 250, 162);
  const fireWarn = world.campfire.fuel < 22 && Math.floor(now / 260) % 2 === 0;
  const thirstWarn = player.thirst < 22 && Math.floor(now / 260) % 2 === 0;
  const hpLabel = player.armor > 0 ? 'HP [ARMOR]' : 'HP';
  drawMeterBar(ctx, 30, 20, 222, 30, hpLabel, player.hp, player.maxHp, '#e04f5f');
  drawMeterBar(ctx, 30, 56, 222, 30, 'HUNGER', player.hunger, player.maxHunger, '#e69f3a');
  drawMeterBar(ctx, 30, 92, 222, 30, 'THIRST', player.thirst, player.maxThirst, '#4dabf7', thirstWarn);
  drawMeterBar(
    ctx,
    30,
    128,
    222,
    30,
    `FIRE T${world.campfire.tier}`,
    world.campfire.fuel,
    world.campfire.maxFuel,
    '#ff7b29',
    fireWarn,
  );

  // 2. Top-Right Day/Night 7-Night Clock, Weather, Biome & Beacon Quest Tracker
  drawPanel(ctx, cw - 270, 12, 254, 152);
  const phaseMap = {
    day: { text: 'DAYLIGHT', color: '#ffd166' },
    dusk: { text: 'DUSK FALLS', color: '#ff924c' },
    night: { text: 'NIGHT HUNT', color: '#8bb8ff' },
    dawn: { text: 'DAWN BREAKS', color: '#ffb5a7' },
  };
  const ph = phaseMap[world.phase] ?? phaseMap.day;
  const dayShown = Math.min(MAX_NIGHTS, world.day);
  ctx.textAlign = 'left';
  ctx.font = 'bold 15px monospace';
  ctx.fillStyle = ph.color;
  ctx.fillText(`NIGHT ${dayShown}/${MAX_NIGHTS} · ${ph.text}`, cw - 254, 34);

  // Progress bar of day/night clock
  ctx.fillStyle = '#0d0b14';
  ctx.fillRect(cw - 254, 42, 222, 10);
  ctx.fillStyle = '#e09f3e';
  ctx.fillRect(cw - 252, 44, 109, 6);
  ctx.fillStyle = '#3a5a99';
  ctx.fillRect(cw - 143, 44, 109, 6);
  const markerX = cw - 252 + Math.round(world.timeOfDay * 218);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(markerX - 2, 40, 4, 14);

  const biome = getBiomeAt(world, player.x, player.y);
  const biomeLabel = biome === 'ash_wastes' ? 'ASH WASTES' : biome === 'transition' ? 'SCORCH EDGE' : 'FOREST';
  const weatherLabel = world.weather.kind === 'rain' ? 'RAIN' : world.weather.kind === 'fog' ? 'FOG' : 'CLEAR';
  ctx.font = 'bold 11px monospace';
  ctx.fillStyle = world.weather.kind === 'rain' ? '#74c0fc' : world.weather.kind === 'fog' ? '#9be7d8' : '#ffe066';
  ctx.fillText(`${weatherLabel} · ${biomeLabel}`, cw - 254, 71);

  const quest = getBeaconQuestStatus(world, player);
  ctx.font = 'bold 12px monospace';
  ctx.fillStyle = quest.stage === 'unlit' || quest.stage === 'lit' ? '#ffe066' : quest.stage === 'ready' ? '#8ce99a' : '#ff922b';
  ctx.fillText(quest.label, cw - 254, 94);
  ctx.font = '11px monospace';
  ctx.fillStyle = '#d4d0e0';
  ctx.fillText(quest.detail, cw - 254, 111);

  ctx.font = 'bold 12px monospace';
  ctx.fillStyle = '#d4d0e0';
  ctx.fillText(`REPELLED: ${world.stats.wolvesRepelled}`, cw - 254, 142);
  ctx.textAlign = 'right';
  ctx.fillText(`BUILT: ${world.stats.structuresBuilt}`, cw - 30, 142);

  // Top-Center Dusk Threat Forecast Banner
  const bannerOn = world.threatBanner && world.threatBanner.timer > 0;
  if (bannerOn) {
    const bw = 460;
    const bx = Math.round((cw - bw) / 2);
    drawPanel(ctx, bx, 14, bw, 52, '#ff6b4a');
    ctx.textAlign = 'center';
    ctx.font = 'bold 14px monospace';
    ctx.fillStyle = '#ffd166';
    ctx.fillText(world.threatBanner.title, cw / 2, 35);
    ctx.font = '11px monospace';
    ctx.fillStyle = '#f1ece1';
    ctx.fillText(world.threatBanner.detail, cw / 2, 53);
  }

  // Boss HP Bar when Ash Chieftain is active
  const boss = enemyManager.wolves.find((w) => w.isBoss && w.hp > 0);
  if (boss) {
    const bw = 340;
    const bx = Math.round((cw - bw) / 2);
    const by = bannerOn ? 72 : 14;
    drawPanel(ctx, bx, by, bw, 38, '#ffd166');
    drawMeterBar(ctx, bx + 12, by + 4, bw - 24, 28, 'ASH CHIEFTAIN BOSS', boss.hp, boss.maxHp, '#ff922b');
  }

  // 3. Left 2-Column Craft / Build Panel (T1 Camp Left, T2 Workbench Right)
  const craftX = 16;
  const craftY = 180;
  const cardW = 144;
  const cardH = 32;
  const gap = 3;
  const t1 = CRAFT_RECIPES.filter((r) => r.tier === 1);
  const t2 = CRAFT_RECIPES.filter((r) => r.tier === 2);
  const maxRows = Math.max(t1.length, t2.length);
  drawPanel(ctx, craftX, craftY, cardW * 2 + 22, maxRows * (cardH + gap) + 30);
  ctx.textAlign = 'left';
  ctx.font = 'bold 11px monospace';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('T1 CAMP', craftX + 10, craftY + 18);
  ctx.fillStyle = '#74f2ce';
  ctx.fillText('T2 BENCH', craftX + cardW + 14, craftY + 18);

  const drawCol = (list, colX) => {
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      const ry = craftY + 25 + i * (cardH + gap);
      const check = canCraftRecipe(world, player, r.id);
      let costLabel = r.shortCost;
      if (r.id === 'upgrade_fire') {
        const up = getCampfireUpgradeCost(world.campfire.tier);
        costLabel = up ? up.label : 'MAX';
      }
      ctx.fillStyle = check.ok
        ? (r.requiresWorkbench ? 'rgba(42, 92, 98, 0.85)' : 'rgba(65, 92, 68, 0.80)')
        : 'rgba(30, 26, 42, 0.86)';
      ctx.fillRect(colX, ry, cardW, cardH);
      ctx.strokeStyle = check.ok ? (r.requiresWorkbench ? '#74f2ce' : '#8ce99a') : '#4a4158';
      ctx.lineWidth = 2;
      ctx.strokeRect(colX, ry, cardW, cardH);

      ctx.font = 'bold 11px monospace';
      ctx.fillStyle = check.ok ? '#fff3bf' : '#8d869e';
      ctx.fillText(`[${r.key}] ${r.label}`, colX + 5, ry + 13);

      ctx.font = '10px monospace';
      ctx.fillStyle = check.ok ? '#b2f2bb' : '#736c84';
      ctx.fillText(`${costLabel} > ${r.resultLabel}`, colX + 5, ry + 26);

      uiHits.craftCards.push({ id: r.id, x: colX, y: ry, w: cardW, h: cardH });
    }
  };
  drawCol(t1, craftX + 8);
  drawCol(t2, craftX + 14 + cardW);

  // 4. Bottom-Center Supplies Strip + 8-Slot Hotbar + Canteen Indicator
  const slotSize = 52;
  const gapX = 6;
  const totalW = HOTBAR_SLOTS.length * slotSize + (HOTBAR_SLOTS.length - 1) * gapX;
  const barX = Math.round((cw - totalW) / 2);
  const barY = ch - 88;

  // Compact non-hotbar resources & gear strip above hotbar
  const stripW = 478;
  const stripX = Math.round((cw - stripW) / 2);
  const stripY = barY - 40;
  drawPanel(ctx, stripX, stripY, stripW, 26, '#5c6670');
  ctx.textAlign = 'left';
  ctx.font = 'bold 11px monospace';
  ctx.fillStyle = '#a5d8ff';
  ctx.fillText(`IRON:${player.inventory.iron ?? 0}`, stripX + 12, stripY + 17);
  ctx.fillStyle = '#ff922b';
  ctx.fillText(`SHARDS:${player.inventory.ember_shard ?? 0}`, stripX + 82, stripY + 17);

  const bdgCount = player.inventory.bandage ?? 0;
  const bdgBox = { x: stripX + 174, y: stripY + 4, w: 120, h: 18 };
  ctx.fillStyle = bdgCount > 0 ? '#2b5838' : '#262134';
  ctx.fillRect(bdgBox.x, bdgBox.y, bdgBox.w, bdgBox.h);
  ctx.fillStyle = bdgCount > 0 ? '#8ce99a' : '#8d869e';
  ctx.fillText(`[Z] BANDAGE:${bdgCount}`, bdgBox.x + 6, stripY + 17);
  uiHits.bandageBtn = bdgBox;

  ctx.fillStyle = player.axeTier >= 2 ? '#74c0fc' : '#6c657d';
  ctx.fillText(player.axeTier >= 2 ? 'IRON AXE' : 'STONE AXE', stripX + 306, stripY + 17);
  ctx.fillStyle = player.hasLantern ? '#ffe066' : '#6c657d';
  ctx.fillText(player.hasLantern ? 'LANTERN:ON' : 'NO LANTERN', stripX + 384, stripY + 17);

  drawPanel(ctx, barX - 10, barY - 10, totalW + 20, slotSize + 36);

  const iconMap = {
    axe: player.axeTier >= 2 ? sprites.iconIronAxe : sprites.iconAxe,
    torch: sprites.iconTorch,
    wood: sprites.iconWood,
    berries: sprites.iconBerry,
    stone: sprites.iconStone,
    pelt: sprites.iconPelt,
    spikes: sprites.iconSpikes,
    trap: sprites.iconTrap,
  };

  for (let i = 0; i < HOTBAR_SLOTS.length; i++) {
    const slot = HOTBAR_SLOTS[i];
    const sx = barX + i * (slotSize + gapX);
    const sy = barY;
    const isActive = player.activeSlot === i;

    ctx.fillStyle = isActive ? '#3a334d' : '#1f1c2c';
    ctx.fillRect(sx, sy, slotSize, slotSize);
    ctx.strokeStyle = isActive ? '#ffd166' : '#534a66';
    ctx.lineWidth = isActive ? 3 : 2;
    ctx.strokeRect(sx, sy, slotSize, slotSize);

    const icon = iconMap[slot.id];
    if (icon) {
      ctx.drawImage(icon, sx + 10, sy + 6, 32, 32);
    }

    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#c5bfd4';
    ctx.fillText(slot.key, sx + 4, sy + 12);

    const count = slot.infinite ? 'INF' : String(player.inventory[slot.id] ?? 0);
    ctx.textAlign = 'right';
    ctx.font = 'bold 12px monospace';
    ctx.fillStyle = slot.infinite || Number(count) > 0 ? '#ffffff' : '#6c657d';
    ctx.fillText(count, sx + slotSize - 4, sy + slotSize - 4);

    uiHits.hotbarSlots.push({ index: i, x: sx, y: sy, w: slotSize, h: slotSize });
  }

  if (player.hasCanteen) {
    const cx = barX + totalW + 22;
    drawPanel(ctx, cx, barY - 6, 118, 48, '#4dabf7');
    ctx.drawImage(sprites.iconCanteen, cx + 8, barY + 4, 28, 28);
    ctx.textAlign = 'left';
    ctx.font = 'bold 11px monospace';
    ctx.fillStyle = '#a5d8ff';
    ctx.fillText('CANTEEN', cx + 42, barY + 15);
    ctx.font = 'bold 13px monospace';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${player.canteenCharges}/${player.canteenMax} [E]`, cx + 42, barY + 32);
  }

  ctx.textAlign = 'center';
  ctx.font = '11px monospace';
  ctx.fillStyle = '#d4cedf';
  ctx.fillText(
    'WASD Move · LMB Gather/Attack/Place · E Drink/Eat/Light · Z Bandage · SPACE Sweep · V Torch · N Beacon',
    cw / 2,
    barY + slotSize + 19,
  );

  ctx.restore();
}

export function renderOverlay(renderer, state) {
  const { ctx, uiHits } = renderer;
  const cw = renderer.canvas.width;
  const ch = renderer.canvas.height;
  uiHits.playBtn = null;
  uiHits.restartBtn = null;

  if (state.mode === 'playing' && !state.paused) return;

  ctx.save();
  ctx.fillStyle = 'rgba(10, 11, 20, 0.64)';
  ctx.fillRect(0, 0, cw, ch);

  const boxW = 500;
  const boxH = 300;
  const bx = Math.round((cw - boxW) / 2);
  const by = Math.round((ch - boxH) / 2);
  drawPanel(ctx, bx, by, boxW, boxH, '#ff922b');

  ctx.textAlign = 'center';
  if (state.mode === 'title') {
    ctx.font = 'bold 42px monospace';
    ctx.fillStyle = '#ffd166';
    ctx.fillText('EMBERKEEP', cw / 2, by + 68);

    ctx.font = 'bold 15px monospace';
    ctx.fillStyle = '#e2dcd0';
    ctx.fillText('KEEPER OF THE LAST CAMPFIRE', cw / 2, by + 98);

    ctx.font = '14px monospace';
    ctx.fillStyle = '#b9b2c9';
    ctx.fillText('Gather wood, iron & ember shards across forest and Ash Wastes.', cw / 2, by + 138);
    ctx.fillText('Craft gear, drive back 6 night threats, survive 7 nights', cw / 2, by + 160);
    ctx.fillText('or build & light the Beacon to save Emberkeep.', cw / 2, by + 182);

    const btnW = 200;
    const btnH = 50;
    const btnX = Math.round((cw - btnW) / 2);
    const btnY = by + 216;
    ctx.fillStyle = '#d96b27';
    ctx.fillRect(btnX, btnY, btnW, btnH);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3;
    ctx.strokeRect(btnX, btnY, btnW, btnH);
    ctx.font = 'bold 20px monospace';
    ctx.fillStyle = '#fff9db';
    ctx.fillText('START SURVIVAL', cw / 2, btnY + 32);
    uiHits.playBtn = { x: btnX, y: btnY, w: btnW, h: btnH };
  } else if (state.mode === 'victory') {
    const winText = state.world.quest?.victoryReason === 'beacon_lit'
      ? 'THE BEACON BLAZES ACROSS THE WASTES!'
      : 'YOU ENDURED ALL 7 NIGHTS!';
    ctx.font = 'bold 34px monospace';
    ctx.fillStyle = '#ffd166';
    ctx.fillText('EMBERKEEP SAVED', cw / 2, by + 64);

    ctx.font = 'bold 16px monospace';
    ctx.fillStyle = '#8ce99a';
    ctx.fillText(winText, cw / 2, by + 98);

    ctx.font = '14px monospace';
    ctx.fillStyle = '#e2dcd0';
    ctx.fillText(`Day ${Math.min(MAX_NIGHTS, state.world.day)}/${MAX_NIGHTS}  ·  Slain: ${state.world.stats.wolvesSlain}  ·  Built: ${state.world.stats.structuresBuilt}`, cw / 2, by + 142);
    ctx.fillText(`Iron: ${state.world.stats.gatheredIron}  ·  Shards: ${state.world.stats.gatheredShards}  ·  Bosses: ${state.world.stats.bossesSlain}`, cw / 2, by + 170);

    const btnW = 220;
    const btnH = 48;
    const btnX = Math.round((cw - btnW) / 2);
    const btnY = by + 212;
    ctx.fillStyle = '#2b8a3e';
    ctx.fillRect(btnX, btnY, btnW, btnH);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3;
    ctx.strokeRect(btnX, btnY, btnW, btnH);
    ctx.font = 'bold 18px monospace';
    ctx.fillStyle = '#fff9db';
    ctx.fillText('PLAY AGAIN [R]', cw / 2, btnY + 31);
    uiHits.restartBtn = { x: btnX, y: btnY, w: btnW, h: btnH };
  } else if (state.mode === 'gameover') {
    const reasonText = state.world.gameOverReason === 'fire_out'
      ? 'THE LAST CAMPFIRE WENT OUT'
      : state.world.gameOverReason === 'starved'
        ? 'STARVED IN THE WILDERNESS'
        : state.world.gameOverReason === 'dehydrated'
          ? 'PARCHED IN THE WILDERNESS'
          : 'CLAIMED BY NIGHT CREATURES';
    ctx.font = 'bold 34px monospace';
    ctx.fillStyle = '#ff6b6b';
    ctx.fillText('NIGHT PREVAILED', cw / 2, by + 64);

    ctx.font = 'bold 16px monospace';
    ctx.fillStyle = '#ffd166';
    ctx.fillText(reasonText, cw / 2, by + 98);

    ctx.font = '15px monospace';
    ctx.fillStyle = '#e2dcd0';
    ctx.fillText(`Days Reached: ${state.world.day}`, cw / 2, by + 142);
    ctx.fillText(`Wolves Repelled: ${state.world.stats.wolvesRepelled}   ·   Structures Built: ${state.world.stats.structuresBuilt}`, cw / 2, by + 170);

    const btnW = 220;
    const btnH = 48;
    const btnX = Math.round((cw - btnW) / 2);
    const btnY = by + 212;
    ctx.fillStyle = '#c94a4a';
    ctx.fillRect(btnX, btnY, btnW, btnH);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3;
    ctx.strokeRect(btnX, btnY, btnW, btnH);
    ctx.font = 'bold 18px monospace';
    ctx.fillStyle = '#fff9db';
    ctx.fillText('PLAY AGAIN [R]', cw / 2, btnY + 31);
    uiHits.restartBtn = { x: btnX, y: btnY, w: btnW, h: btnH };
  } else if (state.paused) {
    ctx.font = 'bold 36px monospace';
    ctx.fillStyle = '#ffd166';
    ctx.fillText('PAUSED', cw / 2, by + 135);
    ctx.font = '16px monospace';
    ctx.fillStyle = '#e2dcd0';
    ctx.fillText('Press [P] to resume · [R] to restart', cw / 2, by + 178);
  }

  ctx.restore();
}

export function renderFrame(renderer, state, now) {
  renderWorldScene(renderer, state, now);
  renderLightingPass(renderer, state, now);
  if (state.mode === 'playing') {
    renderOffscreenThreatArrows(renderer, state, now);
    renderPixelHud(renderer, state, now);
  }
  renderOverlay(renderer, state);
}
