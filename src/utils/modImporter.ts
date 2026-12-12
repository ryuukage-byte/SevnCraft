import JSZip from 'jszip';
import {
  CustomBlock,
  CustomItem,
  CustomUiScreen,
  ModLoader,
  ModProject,
  PixelGrid,
} from '../types/mod';
import {
  createEmptyGrid,
  createStarterEffects,
  createStarterProject,
  generateBlockTexture,
  generateItemTexture,
  sanitizeRegistryName,
} from '../data/presets';
import { createStarterSkins } from './skinEngine';

export interface ModImportSummary {
  project: ModProject;
  importedBlocks: number;
  importedItems: number;
  importedRecipes: number;
  importedScreens: number;
  detectedLoader: ModLoader;
}

async function decodePngBytesTo16x16(bytes: Uint8Array): Promise<PixelGrid> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: 'image/png' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('PNG decode error'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 16;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    // If animated strip (e.g. 16x64), read top 16x16 frame
    const srcSize = Math.min(img.width, img.height);
    ctx.drawImage(img, 0, 0, srcSize, srcSize, 0, 0, 16, 16);
    const data = ctx.getImageData(0, 0, 16, 16).data;
    const grid = createEmptyGrid();
    for (let i = 0; i < 256; i++) {
      if (data[i * 4 + 3] < 20) continue;
      const r = data[i * 4].toString(16).padStart(2, '0');
      const g = data[i * 4 + 1].toString(16).padStart(2, '0');
      const b = data[i * 4 + 2].toString(16).padStart(2, '0');
      grid[i] = `#${r}${g}${b}`;
    }
    return grid;
  } catch {
    return createEmptyGrid();
  } finally {
    URL.revokeObjectURL(url);
  }
}

function parseTomlField(toml: string, key: string): string | null {
  const re = new RegExp(`${key}\\s*=\\s*["']([^"']+)["']`);
  const m = toml.match(re);
  return m ? m[1] : null;
}

function humanizeName(reg: string): string {
  return reg
    .split('_')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/**
 * Imports an existing Minecraft mod (.jar or .zip) from NeoForge, Fabric, or Forge
 * into an editable Blockforge Studio project, decoding real PNG textures, lang names,
 * blockstates/models, shaped recipes, and GUI textures.
 */
export async function importExistingModArchive(file: File): Promise<ModImportSummary> {
  const zip = await JSZip.loadAsync(file);
  const allPaths = Object.keys(zip.files);

  const findEntry = (suffix: string) =>
    allPaths.find((p) => p.endsWith(suffix) && !zip.files[p].dir);

  let loader: ModLoader = 'neoforge';
  let modId = sanitizeRegistryName(file.name.replace(/\.(jar|zip)$/i, ''));
  let modName = humanizeName(modId);
  let version = '1.0.0';
  let author = 'ModAuthor';
  let description = `Imported from ${file.name}`;

  // 1. Detect Fabric metadata
  const fabricEntry = findEntry('fabric.mod.json');
  if (fabricEntry) {
    loader = 'fabric';
    try {
      const json = JSON.parse(await zip.files[fabricEntry].async('string'));
      if (json.id) modId = sanitizeRegistryName(String(json.id));
      if (json.name) modName = String(json.name);
      if (json.version) version = String(json.version);
      if (json.description) description = String(json.description);
      if (Array.isArray(json.authors) && json.authors[0]) {
        author = typeof json.authors[0] === 'string' ? json.authors[0] : json.authors[0].name || author;
      }
    } catch {
      // Ignore malformed json
    }
  }

  // 2. Detect NeoForge / Forge metadata
  const neoEntry = findEntry('META-INF/neoforge.mods.toml') || findEntry('META-INF/mods.toml');
  if (neoEntry) {
    loader = 'neoforge';
    try {
      const toml = await zip.files[neoEntry].async('string');
      modId = sanitizeRegistryName(parseTomlField(toml, 'modId') || modId);
      modName = parseTomlField(toml, 'displayName') || modName;
      version = parseTomlField(toml, 'version') || version;
      author = parseTomlField(toml, 'authors') || author;
    } catch {
      // Ignore malformed toml
    }
  }

  // Find actual assets/<namespace>/ prefix if different
  const assetMatch = allPaths.find((p) => /assets\/([^/]+)\/(textures|models|lang|blockstates)\//.test(p));
  if (assetMatch) {
    const m = assetMatch.match(/assets\/([^/]+)\//);
    if (m && m[1] && m[1] !== 'minecraft') {
      modId = sanitizeRegistryName(m[1]);
    }
  }

  // 3. Load en_us.json translations
  const langMap: Record<string, string> = {};
  const langPath = allPaths.find((p) => p.endsWith(`assets/${modId}/lang/en_us.json`));
  if (langPath) {
    try {
      Object.assign(langMap, JSON.parse(await zip.files[langPath].async('string')));
    } catch {
      // Ignore
    }
  }

  // 4. Load shaped recipes mapped by result id
  const recipeMap = new Map<string, { grid: string[]; outputCount: number }>();
  const recipePaths = allPaths.filter((p) =>
    new RegExp(`data/${modId}/recipes?/[^/]+\\.json$`).test(p)
  );
  let importedRecipes = 0;

  for (const rp of recipePaths) {
    try {
      const rJson = JSON.parse(await zip.files[rp].async('string'));
      if (rJson.type === 'minecraft:crafting_shaped' && Array.isArray(rJson.pattern) && rJson.key) {
        const resultIdRaw: string =
          typeof rJson.result === 'string'
            ? rJson.result
            : rJson.result?.id || rJson.result?.item || '';
        const resultReg = resultIdRaw.includes(':') ? resultIdRaw.split(':')[1] : resultIdRaw;
        if (!resultReg) continue;

        const grid = Array(9).fill('');
        for (let r = 0; r < Math.min(3, rJson.pattern.length); r++) {
          const row = String(rJson.pattern[r]);
          for (let c = 0; c < Math.min(3, row.length); c++) {
            const sym = row[c];
            if (sym && sym !== ' ' && rJson.key[sym]) {
              const ing = rJson.key[sym];
              grid[r * 3 + c] = ing.item || ing.tag || '';
            }
          }
        }
        recipeMap.set(resultReg, {
          grid,
          outputCount: Number(rJson.result?.count || 1),
        });
        importedRecipes++;
      }
    } catch {
      // Ignore invalid recipe
    }
  }

  // 5. Decode block textures & block entries
  const blockTexturePaths = allPaths.filter((p) =>
    new RegExp(`assets/${modId}/textures/block/[^/]+\\.png$`).test(p)
  );
  const blockStatePaths = allPaths.filter((p) =>
    new RegExp(`assets/${modId}/blockstates/[^/]+\\.json$`).test(p)
  );

  const blockNames = new Set<string>();
  blockStatePaths.forEach((p) => {
    const name = p.split('/').pop()!.replace(/\.json$/, '');
    blockNames.add(name);
  });
  if (blockNames.size === 0) {
    blockTexturePaths.forEach((p) => {
      const base = p
        .split('/')
        .pop()!
        .replace(/(_top|_side|_bottom)?\.png$/, '');
      blockNames.add(base);
    });
  }

  const decodeTexBySuffix = async (suffix: string): Promise<PixelGrid | null> => {
    const entry = allPaths.find((p) => p.endsWith(suffix));
    if (!entry) return null;
    const bytes = await zip.files[entry].async('uint8array');
    return decodePngBytesTo16x16(bytes);
  };

  const blocks: CustomBlock[] = [];
  for (const regName of Array.from(blockNames).slice(0, 40)) {
    const allTex = await decodeTexBySuffix(`assets/${modId}/textures/block/${regName}.png`);
    const topTex = await decodeTexBySuffix(`assets/${modId}/textures/block/${regName}_top.png`);
    const sideTex = await decodeTexBySuffix(`assets/${modId}/textures/block/${regName}_side.png`);
    const bottomTex = await decodeTexBySuffix(`assets/${modId}/textures/block/${regName}_bottom.png`);

    const multiFace = Boolean(topTex || sideTex || bottomTex);
    const fallbackTex = allTex || sideTex || topTex || generateBlockTexture('bricks', '#525866', '#2dd4bf', regName.length * 7);
    const recipe = recipeMap.get(regName);

    blocks.push({
      id: `blk_imp_${regName}_${blocks.length}`,
      name: langMap[`block.${modId}.${regName}`] || humanizeName(regName),
      registryName: sanitizeRegistryName(regName),
      shape: regName.includes('slab')
        ? 'slab'
        : regName.includes('stair')
        ? 'stairs'
        : regName.includes('lantern')
        ? 'lantern'
        : multiFace
        ? 'pillar'
        : 'cube',
      multiFaceTextures: multiFace,
      textures: {
        all: fallbackTex,
        top: topTex || fallbackTex,
        side: sideTex || fallbackTex,
        bottom: bottomTex || fallbackTex,
      },
      hardness: 3.5,
      blastResistance: 6.0,
      lightLevel: regName.includes('lantern') || regName.includes('glow') || regName.includes('ore') ? 7 : 0,
      sound: regName.includes('wood') || regName.includes('plank') ? 'wood' : 'stone',
      toolType: 'pickaxe',
      harvestTier: 'iron',
      requiresTool: true,
      transparent: regName.includes('glass') || regName.includes('lantern'),
      flammable: false,
      dropItem: 'self',
      dropCount: 1,
      recipe: recipe
        ? { enabled: true, grid: recipe.grid, outputCount: recipe.outputCount }
        : { enabled: false, grid: Array(9).fill(''), outputCount: 1 },
    });
  }

  // 6. Decode item textures & item entries
  const itemTexturePaths = allPaths.filter((p) =>
    new RegExp(`assets/${modId}/textures/item/[^/]+\\.png$`).test(p)
  );
  const items: CustomItem[] = [];
  for (const tp of itemTexturePaths.slice(0, 50)) {
    const regName = tp.split('/').pop()!.replace(/\.png$/, '');
    if (blockNames.has(regName)) continue;
    const bytes = await zip.files[tp].async('uint8array');
    const texture = await decodePngBytesTo16x16(bytes);
    const recipe = recipeMap.get(regName);
    const isSword = /sword|blade|katana|dagger/i.test(regName);
    const isTool = /pickaxe|axe|shovel|hoe/i.test(regName);
    const isFood = /berry|apple|bread|stew|pie|meat|fruit/i.test(regName);

    items.push({
      id: `itm_imp_${regName}_${items.length}`,
      name: langMap[`item.${modId}.${regName}`] || humanizeName(regName),
      registryName: sanitizeRegistryName(regName),
      category: isSword ? 'sword' : isTool ? 'tool' : isFood ? 'food' : 'material',
      texture: texture.some(Boolean) ? texture : generateItemTexture('crystal', '#2dd4bf', '#99f6e4'),
      maxStackSize: isSword || isTool ? 1 : 64,
      rarity: isSword ? 'rare' : 'common',
      durability: isSword || isTool ? 1200 : 0,
      attackDamage: isSword ? 8 : isTool ? 5 : 1,
      attackSpeed: isSword ? 1.6 : 4.0,
      miningSpeed: isTool ? 7.0 : 1.0,
      nutrition: isFood ? 6 : 0,
      saturation: isFood ? 0.6 : 0,
      foodEffect: 'none',
      hasGlint: false,
      tooltip: '',
      recipe: recipe
        ? { enabled: true, grid: recipe.grid, outputCount: recipe.outputCount }
        : { enabled: false, grid: Array(9).fill(''), outputCount: 1 },
    });
  }

  // 7. Detect existing GUI screens from textures/gui/*.png
  const guiPaths = allPaths.filter((p) =>
    new RegExp(`assets/${modId}/textures/gui/[^/]+\\.png$`).test(p)
  );
  const screens: CustomUiScreen[] = guiPaths.slice(0, 10).map((gp, idx) => {
    const regName = gp.split('/').pop()!.replace(/\.png$/, '');
    return {
      id: `ui_imp_${regName}_${idx}`,
      name: langMap[`container.${modId}.${regName}`] || humanizeName(regName),
      registryName: sanitizeRegistryName(regName),
      width: 176,
      height: 166,
      theme: 'stone',
      linkedBlockId: blocks[0]?.id || '',
      showTitle: true,
      widgets: [
        { id: `w_lbl_${idx}`, type: 'label', label: humanizeName(regName), x: 8, y: 6, width: 96, height: 12 },
        { id: `w_in_${idx}`, type: 'slot', label: 'Input Slot', x: 48, y: 34, width: 18, height: 18, slotRole: 'input' },
        { id: `w_prog_${idx}`, type: 'progress', label: 'Progress', x: 76, y: 35, width: 24, height: 17, accentColor: '#22c55e' },
        { id: `w_out_${idx}`, type: 'slot', label: 'Output Slot', x: 112, y: 34, width: 18, height: 18, slotRole: 'output' },
        { id: `w_inv_${idx}`, type: 'player_inventory', label: 'Player Inventory', x: 7, y: 83, width: 162, height: 76 },
      ],
    };
  });

  const starter = createStarterProject();
  const project: ModProject = {
    meta: {
      modName,
      modId,
      version,
      author,
      description,
      license: 'MIT',
      minecraftVersion: '1.21.1',
      loader,
      packageName: `com.${sanitizeRegistryName(author)}.${modId}`,
    },
    blocks: blocks.length > 0 ? blocks : starter.blocks,
    items: items.length > 0 ? items : starter.items,
    mobs: starter.mobs,
    screens: screens.length > 0 ? screens : starter.screens,
    skins: createStarterSkins(),
    effects: createStarterEffects(),
  };

  return {
    project,
    importedBlocks: blocks.length,
    importedItems: items.length,
    importedRecipes,
    importedScreens: screens.length,
    detectedLoader: loader,
  };
}
