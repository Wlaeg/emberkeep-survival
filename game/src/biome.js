// Ash Wastes second biome generation, transition border, iron/ember shard nodes, and biome queries.

export const BIOME_TILES = {
  SCORCHED: 5,
  ASH: 6,
  EMBER_CRACK: 7,
};

export const ASH_BORDER_BASE_Y = 17;

export function getAshBorderY(tx) {
  return Math.round(ASH_BORDER_BASE_Y + Math.sin(tx * 0.28) * 1.4 - (tx < 26 ? 2.5 : 0));
}

export function getBiomeAt(world, x, y) {
  const tx = Math.floor(x / world.tileSize);
  const ty = Math.floor(y / world.tileSize);
  const borderY = getAshBorderY(tx);
  if (ty <= borderY - 2) return 'ash_wastes';
  if (ty <= borderY + 1) return 'transition';
  return 'forest';
}

export function applyAshWastesBiome(world, occupied, tryPlaceResource) {
  const { cols, tiles, tileDecor, rng } = world;

  for (let ty = 0; ty <= ASH_BORDER_BASE_Y + 3; ty++) {
    for (let tx = 0; tx < cols; tx++) {
      const idx = ty * cols + tx;
      if (tiles[idx] === 4) continue; // preserve NW pond
      const borderY = getAshBorderY(tx);
      const jitter = (rng() - 0.5) * 1.2;
      if (ty < borderY - 1 + jitter) {
        tiles[idx] = rng() < 0.055 ? BIOME_TILES.EMBER_CRACK : BIOME_TILES.ASH;
        tileDecor[idx] = Math.floor(rng() * 16);
      } else if (ty <= borderY + 1 + jitter * 0.5) {
        tiles[idx] = BIOME_TILES.SCORCHED;
        tileDecor[idx] = Math.floor(rng() * 16);
      }
    }
  }

  // Convert forest trees/bushes inside Ash Wastes/scorched edge to charred dead trees or remove bushes
  for (let i = world.resources.length - 1; i >= 0; i--) {
    const r = world.resources[i];
    const borderY = getAshBorderY(r.tx);
    if (r.ty <= borderY + 1) {
      if (r.kind === 'bush' && r.ty < borderY) {
        occupied.delete(`${r.tx},${r.ty}`);
        world.resources.splice(i, 1);
      } else if (r.kind === 'tree') {
        r.kind = 'dead_tree';
        r.hp = 2;
        r.maxHp = 2;
      }
    }
  }

  // Guarantee accessible starter Iron Ore, Ember Shard, Cinder Mushroom & deep Obsidian nodes
  const starterAshNodes = [
    [28, 15, 'iron_ore'],
    [34, 15, 'iron_ore'],
    [31, 13, 'iron_ore'],
    [30, 15, 'ember_node'],
    [35, 13, 'ember_node'],
    [29, 15, 'cinder_mushroom'],
    [33, 14, 'cinder_mushroom'],
    [36, 15, 'cinder_mushroom'],
    [27, 14, 'dead_tree'],
    [36, 16, 'dead_tree'],
    [30, 8, 'obsidian'],
    [34, 7, 'obsidian'],
  ];
  for (const [tx, ty, kind] of starterAshNodes) {
    if (tiles[ty * cols + tx] === 4) continue;
    if (tiles[ty * cols + tx] < BIOME_TILES.SCORCHED) {
      tiles[ty * cols + tx] = BIOME_TILES.ASH;
    }
    tryPlaceResource(tx, ty, kind);
  }

  // Scatter deeper Ash Wastes nodes (iron ore, ember crystals, cinder mushrooms, obsidian & dead trees)
  for (let i = 0; i < 115; i++) {
    const tx = 3 + Math.floor(rng() * (cols - 6));
    const borderY = getAshBorderY(tx);
    const maxTy = Math.max(4, borderY - 1);
    const ty = 2 + Math.floor(rng() * (maxTy - 2));
    if (tiles[ty * cols + tx] === 4) continue;
    const roll = rng();
    const kind = ty <= 9 && roll < 0.16
      ? 'obsidian'
      : roll < 0.34
        ? 'iron_ore'
        : roll < 0.56
          ? 'ember_node'
          : roll < 0.78
            ? 'cinder_mushroom'
            : 'dead_tree';
    tryPlaceResource(tx, ty, kind);
  }
}
