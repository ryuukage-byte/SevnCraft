import { CustomBlock, CustomEffect, CustomItem, CustomMob, CustomUiScreen, ModProject, PixelGrid } from '../types/mod';
import { createStarterSkins } from '../utils/skinEngine';

export function createEmptyGrid(): PixelGrid {
  return Array(256).fill('');
}

export function cloneGrid(grid: PixelGrid): PixelGrid {
  return [...grid];
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

export function shadeColor(hex: string, amount: number): string {
  if (!hex) return '';
  const [r, g, b] = hexToRgb(hex);
  return rgbToHex(r + amount, g + amount, b + amount);
}

export type BlockPatternPreset = 'ore' | 'bricks' | 'planks' | 'rune_side' | 'rune_top' | 'lantern' | 'crystal' | 'foliage';

export function generateBlockTexture(
  preset: BlockPatternPreset,
  primaryHex: string,
  accentHex: string,
  seed = 42
): PixelGrid {
  const rand = seededRandom(seed);
  const grid = createEmptyGrid();

  const set = (x: number, y: number, color: string) => {
    if (x >= 0 && x < 16 && y >= 0 && y < 16) {
      grid[y * 16 + x] = color;
    }
  };

  if (preset === 'ore') {
    // Deepslate / stone base with pixel-grain speckles and glowing ore veins
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const n = (rand() - 0.5) * 28;
        const ridge = (x + y * 2) % 7 === 0 ? -12 : 0;
        set(x, y, shadeColor(primaryHex, n + ridge));
      }
    }
    const clusters = [
      [3, 3], [4, 3], [4, 4], [5, 4], [3, 5],
      [10, 2], [11, 2], [11, 3], [12, 3],
      [7, 8], [8, 8], [8, 9], [9, 9], [7, 10],
      [2, 11], [3, 11], [3, 12], [4, 12],
      [11, 11], [12, 11], [12, 12], [13, 12], [11, 13],
    ];
    clusters.forEach(([cx, cy], idx) => {
      set(cx, cy, idx % 3 === 0 ? shadeColor(accentHex, 40) : accentHex);
      if (cy + 1 < 16 && grid[(cy + 1) * 16 + cx] !== accentHex) {
        set(cx, cy + 1, shadeColor(primaryHex, -24));
      }
    });
  } else if (preset === 'bricks') {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const mortarY = y % 4 === 0;
        const offset = Math.floor(y / 4) % 2 === 0 ? 0 : 4;
        const mortarX = (x + offset) % 8 === 0;
        if (mortarY || mortarX) {
          set(x, y, shadeColor(primaryHex, -36 + (rand() - 0.5) * 10));
        } else {
          const highlight = y % 4 === 1 ? 12 : 0;
          set(x, y, shadeColor(primaryHex, highlight + (rand() - 0.5) * 20));
        }
      }
    }
  } else if (preset === 'planks') {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const seam = y % 4 === 0;
        const endJoint = (y < 4 && x === 11) || (y >= 4 && y < 8 && x === 4) || (y >= 8 && y < 12 && x === 13) || (y >= 12 && x === 6);
        if (seam || endJoint) {
          set(x, y, shadeColor(primaryHex, -38));
        } else {
          const grain = Math.sin(x * 0.6 + y * 1.4) * 8 + (rand() - 0.5) * 14;
          set(x, y, shadeColor(primaryHex, grain));
        }
      }
    }
  } else if (preset === 'rune_side') {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const border = x === 0 || x === 15 || y === 0 || y === 15;
        const trim = y === 2 || y === 13;
        if (border) {
          set(x, y, shadeColor(primaryHex, -28));
        } else if (trim) {
          set(x, y, shadeColor(primaryHex, 24));
        } else {
          set(x, y, shadeColor(primaryHex, (rand() - 0.5) * 18));
        }
      }
    }
    // Carved glowing rune glyph
    const glyph = [
      [7, 4], [8, 4],
      [6, 5], [9, 5],
      [5, 6], [10, 6],
      [5, 7], [7, 7], [8, 7], [10, 7],
      [5, 8], [7, 8], [8, 8], [10, 8],
      [6, 9], [9, 9],
      [7, 10], [8, 10],
      [7, 11], [8, 11],
    ];
    glyph.forEach(([x, y]) => set(x, y, accentHex));
  } else if (preset === 'rune_top') {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const edge = x === 0 || x === 15 || y === 0 || y === 15;
        const inner = x === 2 || x === 13 || y === 2 || y === 13;
        const centerRing = (x === 5 || x === 10) && y >= 5 && y <= 10 || (y === 5 || y === 10) && x >= 5 && x <= 10;
        if (edge) {
          set(x, y, shadeColor(primaryHex, -30));
        } else if (inner) {
          set(x, y, shadeColor(primaryHex, 20));
        } else if (centerRing) {
          set(x, y, accentHex);
        } else if (x >= 7 && x <= 8 && y >= 7 && y <= 8) {
          set(x, y, shadeColor(accentHex, 40));
        } else {
          set(x, y, shadeColor(primaryHex, (rand() - 0.5) * 16));
        }
      }
    }
  } else if (preset === 'lantern') {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const frame = x <= 1 || x >= 14 || y <= 1 || y >= 14 || (x === 7 && (y <= 3 || y >= 12)) || (x === 8 && (y <= 3 || y >= 12));
        if (frame) {
          set(x, y, shadeColor(primaryHex, (rand() - 0.5) * 20));
        } else {
          const dist = Math.hypot(x - 7.5, y - 7.5);
          const glow = Math.max(0, 65 - dist * 11);
          set(x, y, shadeColor(accentHex, glow + (rand() - 0.5) * 12));
        }
      }
    }
  } else if (preset === 'crystal') {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const facet = ((x * 3 + y * 5) % 11) - 5;
        const highlight = (x === y || x + y === 15) ? 35 : 0;
        set(x, y, shadeColor(primaryHex, facet * 7 + highlight + (rand() - 0.5) * 16));
      }
    }
  } else if (preset === 'foliage') {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        if (rand() < 0.14) {
          set(x, y, shadeColor(primaryHex, -45));
        } else {
          const leaf = (x * 7 + y * 13) % 5 === 0 ? 22 : (rand() - 0.5) * 32;
          set(x, y, shadeColor(primaryHex, leaf));
        }
      }
    }
  }

  return grid;
}

export type ItemShapePreset = 'sword' | 'pickaxe' | 'crystal' | 'berry' | 'potion' | 'ingot' | 'wand';

export function generateItemTexture(
  preset: ItemShapePreset,
  primaryHex: string,
  accentHex: string
): PixelGrid {
  const grid = createEmptyGrid();
  const set = (x: number, y: number, color: string) => {
    if (x >= 0 && x < 16 && y >= 0 && y < 16) {
      grid[y * 16 + x] = color;
    }
  };

  const darkPrimary = shadeColor(primaryHex, -42);
  const lightPrimary = shadeColor(primaryHex, 45);
  const darkAccent = shadeColor(accentHex, -35);

  if (preset === 'sword') {
    // Diagonal iconic 16x16 Minecraft sword
    for (let i = 0; i < 9; i++) {
      const x = 13 - i;
      const y = 2 + i;
      set(x, y, primaryHex);
      set(x + 1, y, darkPrimary);
      set(x, y - 1, lightPrimary);
    }
    set(14, 1, lightPrimary);
    set(14, 2, primaryHex);
    set(13, 1, lightPrimary);
    // Crossguard
    const guard = [[3, 9], [4, 10], [5, 11], [6, 12], [4, 9], [5, 10], [6, 11]];
    guard.forEach(([x, y]) => set(x, y, accentHex));
    // Handle & pommel
    set(4, 11, darkAccent);
    set(3, 12, '#6b4c35');
    set(2, 13, '#523825');
    set(1, 14, accentHex);
    set(2, 14, darkAccent);
    set(1, 13, darkAccent);
  } else if (preset === 'pickaxe') {
    // Handle
    for (let i = 0; i < 10; i++) {
      set(2 + i, 13 - i, i % 2 === 0 ? '#78553a' : '#5e402a');
    }
    // Head arc
    const head = [
      [5, 2], [6, 2], [7, 2], [8, 2], [9, 2], [10, 2], [11, 3],
      [12, 4], [12, 5], [13, 6], [13, 7], [13, 8], [13, 9], [12, 10],
      [6, 3], [7, 3], [8, 3], [9, 3], [10, 3], [11, 4], [11, 5], [12, 6], [12, 7], [12, 8], [12, 9],
    ];
    head.forEach(([x, y], idx) => set(x, y, idx < 14 ? lightPrimary : primaryHex));
    set(10, 4, accentHex);
    set(11, 3, accentHex);
  } else if (preset === 'crystal') {
    const pts: Array<[number, number, string]> = [
      [7, 1, lightPrimary], [8, 1, primaryHex],
      [6, 2, lightPrimary], [7, 2, '#ffffff'], [8, 2, primaryHex], [9, 2, darkPrimary],
      [5, 3, lightPrimary], [6, 3, primaryHex], [7, 3, lightPrimary], [8, 3, primaryHex], [9, 3, primaryHex], [10, 3, darkPrimary],
      [4, 4, primaryHex], [5, 4, lightPrimary], [6, 4, primaryHex], [7, 4, accentHex], [8, 4, primaryHex], [9, 4, darkPrimary], [10, 4, darkPrimary], [11, 4, darkPrimary],
      [4, 5, primaryHex], [5, 5, primaryHex], [6, 5, accentHex], [7, 5, '#ffffff'], [8, 5, accentHex], [9, 5, primaryHex], [10, 5, darkPrimary], [11, 5, darkPrimary],
      [4, 6, darkPrimary], [5, 6, primaryHex], [6, 6, primaryHex], [7, 6, accentHex], [8, 6, primaryHex], [9, 6, darkPrimary], [10, 6, darkPrimary], [11, 6, darkPrimary],
      [5, 7, darkPrimary], [6, 7, primaryHex], [7, 7, primaryHex], [8, 7, primaryHex], [9, 7, darkPrimary], [10, 7, darkPrimary],
      [5, 8, darkPrimary], [6, 8, primaryHex], [7, 8, accentHex], [8, 8, primaryHex], [9, 8, darkPrimary], [10, 8, darkPrimary],
      [6, 9, darkPrimary], [7, 9, primaryHex], [8, 9, darkPrimary], [9, 9, darkPrimary],
      [6, 10, darkPrimary], [7, 10, primaryHex], [8, 10, darkPrimary], [9, 10, darkPrimary],
      [7, 11, primaryHex], [8, 11, darkPrimary],
      [7, 12, darkPrimary], [8, 12, darkPrimary],
      [7, 13, darkPrimary],
    ];
    pts.forEach(([x, y, c]) => set(x, y, c));
  } else if (preset === 'berry') {
    // Stem & leaf
    set(7, 2, '#5c4028');
    set(8, 3, '#5c4028');
    set(9, 2, accentHex);
    set(10, 2, accentHex);
    set(10, 3, shadeColor(accentHex, -25));
    set(11, 2, shadeColor(accentHex, 20));
    // Berry body
    for (let y = 4; y <= 13; y++) {
      for (let x = 3; x <= 12; x++) {
        const dx = (x - 7.5) / 4.8;
        const dy = (y - 8.5) / 4.8;
        const d = dx * dx + dy * dy;
        if (d <= 1.0) {
          if (d > 0.78) set(x, y, darkPrimary);
          else if (x <= 6 && y <= 7) set(x, y, lightPrimary);
          else set(x, y, primaryHex);
        }
      }
    }
    set(5, 6, '#ffffff');
    set(6, 6, lightPrimary);
  } else if (preset === 'potion') {
    // Cork & neck
    set(7, 2, '#a87c4f');
    set(8, 2, '#8a633c');
    set(6, 3, '#cbd5e1');
    set(7, 3, '#e2e8f0');
    set(8, 3, '#e2e8f0');
    set(9, 3, '#94a3b8');
    set(7, 4, '#cbd5e1');
    set(8, 4, '#94a3b8');
    // Flask body
    for (let y = 5; y <= 13; y++) {
      for (let x = 4; x <= 11; x++) {
        const dx = (x - 7.5) / 4;
        const dy = (y - 9.2) / 4.2;
        const d = dx * dx + dy * dy;
        if (d <= 1.05) {
          if (d > 0.72) set(x, y, '#94a3b8');
          else if (y >= 8) set(x, y, x <= 6 ? lightPrimary : primaryHex);
          else set(x, y, '#cbd5e1');
        }
      }
    }
    set(6, 9, '#ffffff');
  } else if (preset === 'ingot') {
    for (let y = 5; y <= 11; y++) {
      for (let x = 2; x <= 13; x++) {
        if ((y === 5 && (x < 4 || x > 11)) || (y === 11 && (x < 3 || x > 12))) continue;
        if (y === 5 || x === 2) set(x, y, darkPrimary);
        else if (y === 6 || y === 7) set(x, y, lightPrimary);
        else if (y === 11 || x === 13) set(x, y, darkPrimary);
        else set(x, y, primaryHex);
      }
    }
    set(5, 6, '#ffffff');
    set(6, 6, '#ffffff');
  } else if (preset === 'wand') {
    for (let i = 0; i < 10; i++) {
      set(2 + i, 13 - i, i % 2 === 0 ? '#5b3f2b' : '#422c1d');
    }
    const tip = [[11, 3], [12, 2], [13, 2], [13, 3], [12, 4], [11, 2], [13, 4]];
    tip.forEach(([x, y], i) => set(x, y, i < 3 ? lightPrimary : primaryHex));
    set(12, 3, accentHex);
  }

  return grid;
}

export function generateMobFaceTexture(baseHex: string, eyeHex: string, style: 'golem' | 'sentinel' | 'biped' = 'golem'): PixelGrid {
  const grid = createEmptyGrid();
  const rand = seededRandom(101);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const border = x === 0 || x === 15 || y === 0 || y === 15;
      grid[y * 16 + x] = shadeColor(baseHex, (border ? -22 : 0) + (rand() - 0.5) * 20);
    }
  }
  const set = (x: number, y: number, color: string) => {
    if (x >= 0 && x < 16 && y >= 0 && y < 16) grid[y * 16 + x] = color;
  };
  if (style === 'golem') {
    // Brow ridge
    for (let x = 2; x <= 13; x++) set(x, 4, shadeColor(baseHex, -35));
    // Glowing eyes
    [[3, 6], [4, 6], [5, 6], [3, 7], [4, 7], [5, 7], [10, 6], [11, 6], [12, 6], [10, 7], [11, 7], [12, 7]].forEach(([x, y]) =>
      set(x, y, eyeHex)
    );
    set(4, 6, '#ffffff');
    set(11, 6, '#ffffff');
    // Nose / rune mark
    for (let y = 8; y <= 12; y++) {
      set(7, y, shadeColor(baseHex, -28));
      set(8, y, shadeColor(baseHex, -28));
    }
    set(7, 10, eyeHex);
    set(8, 10, eyeHex);
  } else if (style === 'sentinel') {
    for (let x = 3; x <= 12; x++) {
      set(x, 6, '#0f172a');
      set(x, 7, '#0f172a');
      set(x, 8, '#0f172a');
    }
    for (let x = 5; x <= 10; x++) {
      set(x, 7, eyeHex);
    }
    set(7, 7, '#ffffff');
    set(8, 7, '#ffffff');
  } else {
    [[3, 6], [4, 6], [5, 6], [3, 7], [4, 7], [5, 7]].forEach(([x, y]) => set(x, y, eyeHex));
    [[10, 6], [11, 6], [12, 6], [10, 7], [11, 7], [12, 7]].forEach(([x, y]) => set(x, y, eyeHex));
    for (let x = 5; x <= 10; x++) set(x, 11, shadeColor(baseHex, -32));
  }
  return grid;
}

export function sanitizeRegistryName(input: string): string {
  return (
    input
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'custom_entry'
  );
}

export function createStarterProject(): ModProject {
  const oreBlock: CustomBlock = {
    id: 'blk_aetherium_ore',
    name: 'Aetherium Ore',
    registryName: 'aetherium_ore',
    shape: 'cube',
    multiFaceTextures: false,
    textures: {
      all: generateBlockTexture('ore', '#363b47', '#2dd4bf', 12),
      top: generateBlockTexture('ore', '#363b47', '#2dd4bf', 13),
      side: generateBlockTexture('ore', '#363b47', '#2dd4bf', 14),
      bottom: generateBlockTexture('ore', '#363b47', '#2dd4bf', 15),
    },
    hardness: 4.5,
    blastResistance: 6.0,
    lightLevel: 7,
    sound: 'deepslate',
    toolType: 'pickaxe',
    harvestTier: 'iron',
    requiresTool: true,
    transparent: false,
    flammable: false,
    dropItem: 'aetherium_realms:aetherium_shard',
    dropCount: 2,
    recipe: {
      enabled: false,
      grid: Array(9).fill(''),
      outputCount: 1,
    },
  };

  const runicPedestal: CustomBlock = {
    id: 'blk_runic_pedestal',
    name: 'Runic Pedestal',
    registryName: 'runic_pedestal',
    shape: 'pillar',
    multiFaceTextures: true,
    textures: {
      all: generateBlockTexture('rune_side', '#464a57', '#34d399', 22),
      top: generateBlockTexture('rune_top', '#4c5160', '#34d399', 23),
      side: generateBlockTexture('rune_side', '#464a57', '#34d399', 24),
      bottom: generateBlockTexture('bricks', '#393d48', '#34d399', 25),
    },
    hardness: 3.5,
    blastResistance: 9.0,
    lightLevel: 5,
    sound: 'stone',
    toolType: 'pickaxe',
    harvestTier: 'stone',
    requiresTool: true,
    transparent: false,
    flammable: false,
    dropItem: 'self',
    dropCount: 1,
    recipe: {
      enabled: true,
      grid: [
        'minecraft:deepslate_bricks', 'aetherium_realms:aetherium_shard', 'minecraft:deepslate_bricks',
        '', 'minecraft:deepslate_bricks', '',
        'minecraft:deepslate_bricks', 'minecraft:deepslate_bricks', 'minecraft:deepslate_bricks',
      ],
      outputCount: 1,
    },
  };

  const luminaLantern: CustomBlock = {
    id: 'blk_lumina_lantern',
    name: 'Lumina Lantern',
    registryName: 'lumina_lantern',
    shape: 'lantern',
    multiFaceTextures: false,
    textures: {
      all: generateBlockTexture('lantern', '#504b44', '#fbbf24', 33),
      top: generateBlockTexture('lantern', '#504b44', '#fbbf24', 34),
      side: generateBlockTexture('lantern', '#504b44', '#fbbf24', 35),
      bottom: generateBlockTexture('lantern', '#504b44', '#fbbf24', 36),
    },
    hardness: 2.0,
    blastResistance: 3.5,
    lightLevel: 15,
    sound: 'metal',
    toolType: 'pickaxe',
    harvestTier: 'wood',
    requiresTool: false,
    transparent: true,
    flammable: false,
    dropItem: 'self',
    dropCount: 1,
    recipe: {
      enabled: true,
      grid: [
        '', 'minecraft:iron_nugget', '',
        'minecraft:iron_nugget', 'aetherium_realms:aetherium_shard', 'minecraft:iron_nugget',
        '', 'minecraft:torch', '',
      ],
      outputCount: 2,
    },
  };

  const aetheriumBlade: CustomItem = {
    id: 'itm_aetherium_blade',
    name: 'Aetherium Blade',
    registryName: 'aetherium_blade',
    category: 'sword',
    texture: generateItemTexture('sword', '#2dd4bf', '#f59e0b'),
    maxStackSize: 1,
    rarity: 'rare',
    durability: 1850,
    attackDamage: 9,
    attackSpeed: 1.7,
    miningSpeed: 1.5,
    nutrition: 0,
    saturation: 0,
    foodEffect: 'none',
    hasGlint: true,
    tooltip: 'Forged from resonant Aetherium shards.',
    recipe: {
      enabled: true,
      grid: [
        '', 'aetherium_realms:aetherium_shard', '',
        '', 'aetherium_realms:aetherium_shard', '',
        '', 'minecraft:blaze_rod', '',
      ],
      outputCount: 1,
    },
  };

  const aetheriumShard: CustomItem = {
    id: 'itm_aetherium_shard',
    name: 'Aetherium Shard',
    registryName: 'aetherium_shard',
    category: 'material',
    texture: generateItemTexture('crystal', '#14b8a6', '#99f6e4'),
    maxStackSize: 64,
    rarity: 'uncommon',
    durability: 0,
    attackDamage: 1,
    attackSpeed: 4.0,
    miningSpeed: 1.0,
    nutrition: 0,
    saturation: 0,
    foodEffect: 'none',
    hasGlint: false,
    tooltip: 'Hums faintly with deep subterranean energy.',
    recipe: {
      enabled: false,
      grid: Array(9).fill(''),
      outputCount: 1,
    },
  };

  const starlightBerry: CustomItem = {
    id: 'itm_starlight_berry',
    name: 'Starlight Berry',
    registryName: 'starlight_berry',
    category: 'food',
    texture: generateItemTexture('berry', '#38bdf8', '#22c55e'),
    maxStackSize: 64,
    rarity: 'common',
    durability: 0,
    attackDamage: 1,
    attackSpeed: 4.0,
    miningSpeed: 1.0,
    nutrition: 6,
    saturation: 0.8,
    foodEffect: 'speed',
    hasGlint: false,
    tooltip: 'Grants brief swiftness when eaten.',
    recipe: {
      enabled: false,
      grid: Array(9).fill(''),
      outputCount: 1,
    },
  };

  const crystalGolem: CustomMob = {
    id: 'mob_crystal_golem',
    name: 'Crystal Golem',
    registryName: 'crystal_golem',
    archetype: 'golem',
    behavior: 'neutral',
    maxHealth: 80,
    movementSpeed: 0.24,
    attackDamage: 12,
    armor: 8,
    followRange: 24,
    fireImmune: true,
    canFly: false,
    scale: 1.0,
    eyeColor: '#2dd4bf',
    eyeGlow: true,
    headFaceTexture: generateMobFaceTexture('#475569', '#2dd4bf', 'golem'),
    parts: {
      head: { width: 8, height: 8, depth: 8, color: '#475569', pattern: 'cracked' },
      body: { width: 16, height: 14, depth: 10, color: '#334155', pattern: 'cracked' },
      arms: { width: 5, height: 16, depth: 6, color: '#475569', pattern: 'noise' },
      legs: { width: 6, height: 12, depth: 6, color: '#3b4252', pattern: 'noise' },
      accent: { width: 6, height: 6, depth: 3, color: '#14b8a6', pattern: 'crystal' },
    },
    spawnEggPrimary: '#334155',
    spawnEggSecondary: '#2dd4bf',
    spawnBiomes: ['deep_dark', 'dripstone_caves', 'stony_peaks'],
    spawnWeight: 18,
    drops: [
      { item: 'aetherium_realms:aetherium_shard', minCount: 2, maxCount: 4, chance: 100 },
      { item: 'minecraft:deepslate', minCount: 1, maxCount: 3, chance: 65 },
    ],
  };

  const wispSentinel: CustomMob = {
    id: 'mob_wisp_sentinel',
    name: 'Wisp Sentinel',
    registryName: 'wisp_sentinel',
    archetype: 'flying',
    behavior: 'hostile',
    maxHealth: 24,
    movementSpeed: 0.38,
    attackDamage: 5,
    armor: 2,
    followRange: 32,
    fireImmune: true,
    canFly: true,
    scale: 0.85,
    eyeColor: '#fbbf24',
    eyeGlow: true,
    headFaceTexture: generateMobFaceTexture('#1e293b', '#fbbf24', 'sentinel'),
    parts: {
      head: { width: 8, height: 8, depth: 8, color: '#1e293b', pattern: 'noise' },
      body: { width: 6, height: 10, depth: 6, color: '#0f766e', pattern: 'crystal' },
      arms: { width: 12, height: 3, depth: 6, color: '#5eead4', pattern: 'crystal' },
      legs: { width: 4, height: 6, depth: 4, color: '#134e4a', pattern: 'solid' },
      accent: { width: 4, height: 4, depth: 4, color: '#fbbf24', pattern: 'crystal' },
    },
    spawnEggPrimary: '#0f766e',
    spawnEggSecondary: '#fbbf24',
    spawnBiomes: ['lush_caves', 'dark_forest'],
    spawnWeight: 25,
    drops: [
      { item: 'aetherium_realms:aetherium_shard', minCount: 1, maxCount: 2, chance: 80 },
    ],
  };

  const runicInfuserUi: CustomUiScreen = {
    id: 'ui_runic_infuser',
    name: 'Runic Infuser',
    registryName: 'runic_infuser_screen',
    width: 176,
    height: 166,
    theme: 'stone',
    linkedBlockId: 'blk_runic_pedestal',
    showTitle: true,
    widgets: [
      { id: 'w_lbl_title', type: 'label', label: 'Runic Infuser', x: 8, y: 6, width: 92, height: 12 },
      { id: 'w_energy', type: 'energy', label: 'Aether Energy', x: 14, y: 22, width: 14, height: 48, accentColor: '#14b8a6' },
      { id: 'w_slot_in1', type: 'slot', label: 'Primary Input', x: 46, y: 22, width: 18, height: 18, slotRole: 'input' },
      { id: 'w_slot_cat', type: 'slot', label: 'Shard Catalyst', x: 46, y: 50, width: 18, height: 18, slotRole: 'catalyst' },
      { id: 'w_prog', type: 'progress', label: 'Infusion Progress', x: 76, y: 36, width: 24, height: 17, accentColor: '#22c55e' },
      { id: 'w_slot_out', type: 'slot', label: 'Infused Output', x: 112, y: 35, width: 18, height: 18, slotRole: 'output' },
      { id: 'w_btn_infuse', type: 'button', label: 'Infuse', x: 136, y: 34, width: 32, height: 20, action: 'craft' },
      { id: 'w_inv', type: 'player_inventory', label: 'Player Inventory', x: 7, y: 83, width: 162, height: 76 },
    ],
  };

  return {
    meta: {
      modName: 'Aetherium Realms',
      modId: 'aetherium_realms',
      version: '1.0.0',
      author: 'CraftArchitect',
      description: 'Adds glowing Aetherium ores, runic pedestals, crystal tools, guardian mobs, and an interactive Runic Infuser.',
      license: 'MIT',
      minecraftVersion: '1.21.1',
      loader: 'neoforge',
      packageName: 'com.craftarchitect.aetherium_realms',
    },
    blocks: [oreBlock, runicPedestal, luminaLantern],
    items: [aetheriumBlade, aetheriumShard, starlightBerry],
    mobs: [crystalGolem, wispSentinel],
    screens: [runicInfuserUi],
    skins: createStarterSkins(),
    effects: createStarterEffects(),
  };
}

export function createStarterEffects(): CustomEffect[] {
  return [
    {
      id: 'fx_aetherium_slash',
      name: 'Aetherium Crescent Slash',
      registryName: 'aetherium_crescent_slash',
      archetype: 'sword_slash',
      linkedItemId: 'itm_aetherium_blade',
      swingStyle: 'diagonal_right',
      easing: 'snap_out',
      slashPixelStyle: 'voxel_crescent',
      arcAngle: 165,
      arcRadius: 2.2,
      arcThickness: 0.55,
      durationMs: 360,
      trailColorStart: '#5eead4',
      trailColorEnd: '#0f766e',
      glowIntensity: 1.4,
      impactType: 'cross_flash',
      impactColor: '#99f6e4',
      impactScale: 1.4,
      hitStopMs: 65,
      cameraShake: 0.35,
      particleShape: 'pixel_spark',
      particleCount: 36,
      particleSpeed: 2.8,
      particleGravity: 0.5,
      particleSize: 0.11,
      particleColor: '#2dd4bf',
      soundEffect: 'sweep_blade',
      knockback: 0.9,
      aoeRadius: 2.4,
    },
    {
      id: 'fx_solar_cleave',
      name: 'Solar Overhead Cleave',
      registryName: 'solar_overhead_cleave',
      archetype: 'heavy_cleave',
      linkedItemId: 'itm_aetherium_blade',
      swingStyle: 'overhead_chop',
      easing: 'heavy_windup',
      slashPixelStyle: 'runic_ribbon',
      arcAngle: 145,
      arcRadius: 2.6,
      arcThickness: 0.72,
      durationMs: 520,
      trailColorStart: '#fde047',
      trailColorEnd: '#ea580c',
      glowIntensity: 1.7,
      impactType: 'ground_crater',
      impactColor: '#fb923c',
      impactScale: 2.1,
      hitStopMs: 110,
      cameraShake: 0.75,
      particleShape: 'flame_ember',
      particleCount: 48,
      particleSpeed: 3.4,
      particleGravity: -0.35,
      particleSize: 0.14,
      particleColor: '#f59e0b',
      soundEffect: 'heavy_anvil',
      knockback: 1.8,
      aoeRadius: 3.5,
    },
    {
      id: 'fx_void_whirlwind',
      name: 'Void Whirlwind Nova',
      registryName: 'void_whirlwind_nova',
      archetype: 'spin_whirlwind',
      linkedItemId: 'itm_aetherium_blade',
      swingStyle: 'horizontal_sweep',
      easing: 'whip',
      slashPixelStyle: 'jagged_lightning',
      arcAngle: 340,
      arcRadius: 2.9,
      arcThickness: 0.62,
      durationMs: 440,
      trailColorStart: '#c084fc',
      trailColorEnd: '#4f46e5',
      glowIntensity: 1.8,
      impactType: 'void_implosion',
      impactColor: '#a855f7',
      impactScale: 1.8,
      hitStopMs: 80,
      cameraShake: 0.55,
      particleShape: 'rune_cube',
      particleCount: 44,
      particleSpeed: 2.4,
      particleGravity: -0.2,
      particleSize: 0.13,
      particleColor: '#c084fc',
      soundEffect: 'warden_sonic',
      knockback: 1.4,
      aoeRadius: 3.8,
    },
  ];
}
