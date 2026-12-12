import readline from 'readline';
import {
  BlockPatternPreset,
  ItemShapePreset,
  generateBlockTexture,
  generateItemTexture,
  generateMobFaceTexture,
  sanitizeRegistryName,
} from './src/data/presets';
import {
  exportProjectToDisk,
  exportSkinToDisk,
  loadProjectFromDisk,
  saveProjectToDisk,
  validateBlock,
  validateEffect,
  validateItem,
  validateMob,
  validateScreen,
} from './src/server/projectStore';
import { SkinPresetId, generateSkinPreset } from './src/utils/skinEngine';
import type { ModLoader, MobArchetype, MobBehavior, UiTheme, UiWidget } from './src/types/mod';

interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

const TOOLS = [
  {
    name: 'get_mod_project',
    description:
      'Read the current Blockforge Studio Minecraft mod project metadata, blocks, items, mobs, and UI screens.',
    inputSchema: {
      type: 'object',
      properties: {
        includePixelGrids: {
          type: 'boolean',
          description: 'Include raw 256-pixel texture arrays (default false to keep responses compact).',
        },
      },
    },
  },
  {
    name: 'update_mod_metadata',
    description: 'Update mod name, modId, target loader (neoforge or fabric), Minecraft version, author, or description.',
    inputSchema: {
      type: 'object',
      properties: {
        modName: { type: 'string' },
        modId: { type: 'string' },
        loader: { type: 'string', enum: ['neoforge', 'fabric'] },
        minecraftVersion: { type: 'string', enum: ['1.21.1', '1.21.4'] },
        version: { type: 'string' },
        author: { type: 'string' },
        description: { type: 'string' },
      },
    },
  },
  {
    name: 'upsert_block',
    description:
      'Create or update a custom Minecraft block with procedural pixel textures, 3D shape, lighting, mining stats, and optional crafting recipe.',
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: {
        name: { type: 'string', description: 'Display name, e.g. "Obsidian Forge"' },
        registryName: { type: 'string', description: 'Optional snake_case registry id' },
        shape: { type: 'string', enum: ['cube', 'slab', 'stairs', 'pillar', 'lantern'] },
        texturePreset: {
          type: 'string',
          enum: ['ore', 'bricks', 'planks', 'rune_side', 'rune_top', 'lantern', 'crystal', 'foliage'],
        },
        primaryColor: { type: 'string', description: 'Hex color like #363b47' },
        accentColor: { type: 'string', description: 'Hex accent color like #2dd4bf' },
        hardness: { type: 'number' },
        blastResistance: { type: 'number' },
        lightLevel: { type: 'number', minimum: 0, maximum: 15 },
        sound: { type: 'string', enum: ['stone', 'wood', 'metal', 'glass', 'amethyst', 'grass', 'deepslate'] },
        dropItem: { type: 'string', description: '"self" or registry id like "minecraft:diamond"' },
      },
    },
  },
  {
    name: 'upsert_item',
    description:
      'Create or update a custom Minecraft item (sword, tool, food, material, armor) with procedural 16x16 pixel sprite that auto-extrudes into 3D.',
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: {
        name: { type: 'string', description: 'Display name, e.g. "Solar Katana"' },
        registryName: { type: 'string' },
        category: { type: 'string', enum: ['material', 'sword', 'tool', 'food', 'armor', 'throwable'] },
        rarity: { type: 'string', enum: ['common', 'uncommon', 'rare', 'epic'] },
        texturePreset: {
          type: 'string',
          enum: ['sword', 'pickaxe', 'crystal', 'berry', 'potion', 'ingot', 'wand'],
        },
        primaryColor: { type: 'string' },
        accentColor: { type: 'string' },
        attackDamage: { type: 'number' },
        attackSpeed: { type: 'number' },
        durability: { type: 'number' },
        nutrition: { type: 'number' },
        saturation: { type: 'number' },
        hasGlint: { type: 'boolean' },
        tooltip: { type: 'string' },
      },
    },
  },
  {
    name: 'upsert_mob',
    description:
      'Create or update a custom 3D articulated Minecraft mob entity with archetype rig, AI behavior, stats, colors, and spawn biomes.',
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: {
        name: { type: 'string' },
        registryName: { type: 'string' },
        archetype: { type: 'string', enum: ['biped', 'quadruped', 'golem', 'flying', 'slime'] },
        behavior: { type: 'string', enum: ['passive', 'neutral', 'hostile', 'boss'] },
        maxHealth: { type: 'number' },
        attackDamage: { type: 'number' },
        armor: { type: 'number' },
        movementSpeed: { type: 'number' },
        scale: { type: 'number' },
        bodyColor: { type: 'string' },
        accentColor: { type: 'string' },
        eyeColor: { type: 'string' },
        fireImmune: { type: 'boolean' },
        spawnBiomes: { type: 'array', items: { type: 'string' } },
      },
    },
  },
  {
    name: 'upsert_ui_screen',
    description:
      'Create or update a custom Minecraft container GUI screen with slots, progress arrows, energy bars, buttons, and labels.',
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: {
        name: { type: 'string' },
        registryName: { type: 'string' },
        theme: { type: 'string', enum: ['stone', 'dark', 'runic'] },
        width: { type: 'number' },
        height: { type: 'number' },
        linkedBlockRegistryName: { type: 'string' },
        widgets: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              type: { type: 'string', enum: ['slot', 'progress', 'energy', 'button', 'label', 'player_inventory'] },
              label: { type: 'string' },
              x: { type: 'number' },
              y: { type: 'number' },
              width: { type: 'number' },
              height: { type: 'number' },
              slotRole: { type: 'string', enum: ['input', 'output', 'fuel', 'catalyst'] },
              accentColor: { type: 'string' },
              action: { type: 'string', enum: ['craft', 'smelt', 'clear', 'toggle_mode'] },
            },
          },
        },
      },
    },
  },
  {
    name: 'upsert_effect',
    description:
      'Create or update a custom Minecraft combat VFX / weapon slash effect (swing animation, slash trail arc, hit-stop, impact burst, particles, and sound).',
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: {
        name: { type: 'string', description: 'Display name, e.g. "Crimson Crescent Slash"' },
        registryName: { type: 'string' },
        archetype: {
          type: 'string',
          enum: ['sword_slash', 'heavy_cleave', 'pierce_thrust', 'spin_whirlwind', 'ground_slam', 'magic_burst'],
        },
        swingStyle: {
          type: 'string',
          enum: ['diagonal_right', 'diagonal_left', 'horizontal_sweep', 'overhead_chop', 'double_cross', 'thrust_lunge'],
        },
        easing: { type: 'string', enum: ['snap_out', 'heavy_windup', 'whip', 'linear'] },
        slashPixelStyle: {
          type: 'string',
          enum: ['voxel_crescent', 'smooth_arc', 'jagged_lightning', 'runic_ribbon'],
        },
        arcAngle: { type: 'number', minimum: 30, maximum: 360 },
        arcRadius: { type: 'number', minimum: 0.8, maximum: 6.0 },
        durationMs: { type: 'number', minimum: 100, maximum: 2000 },
        trailColorStart: { type: 'string', description: 'Hex color like #5eead4' },
        trailColorEnd: { type: 'string', description: 'Hex color like #0d9488' },
        impactType: {
          type: 'string',
          enum: ['cross_flash', 'shockwave_ring', 'spark_burst', 'ground_crater', 'void_implosion'],
        },
        impactColor: { type: 'string' },
        hitStopMs: { type: 'number', minimum: 0, maximum: 300 },
        particleShape: {
          type: 'string',
          enum: ['pixel_spark', 'star_glint', 'flame_ember', 'rune_cube', 'smoke_puff'],
        },
        particleCount: { type: 'number', minimum: 4, maximum: 120 },
        particleColor: { type: 'string' },
        soundEffect: {
          type: 'string',
          enum: ['sweep_blade', 'heavy_anvil', 'amethyst_chime', 'thunder_crack', 'blaze_whoosh', 'warden_sonic'],
        },
        knockback: { type: 'number', minimum: 0, maximum: 5 },
        aoeRadius: { type: 'number', minimum: 0.5, maximum: 8 },
        linkedItemRegistryName: { type: 'string', description: 'Optional weapon item registryName to bind' },
      },
    },
  },
  {
    name: 'delete_asset',
    description: 'Delete a block, item, mob, combat VFX effect, or UI screen from the mod project by registryName.',
    inputSchema: {
      type: 'object',
      required: ['kind', 'registryName'],
      properties: {
        kind: { type: 'string', enum: ['blocks', 'items', 'mobs', 'effects', 'screens'] },
        registryName: { type: 'string' },
      },
    },
  },
  {
    name: 'upsert_skin',
    description:
      'Create or update a 64x64 Minecraft player skin (Classic 4px or Slim 3px Alex) from a starter preset.',
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: {
        name: { type: 'string' },
        slimModel: { type: 'boolean', description: 'true for Slim 3px Alex arms, false for Classic 4px Steve arms' },
        preset: {
          type: 'string',
          enum: ['emerald_knight', 'cyber_explorer', 'forest_ranger', 'classic_blank'],
        },
      },
    },
  },
  {
    name: 'export_skin_to_disk',
    description: 'Export a 64x64 Minecraft player skin PNG ready for Minecraft Java/Bedrock to workspace/exports/skins/.',
    inputSchema: {
      type: 'object',
      properties: {
        skinName: { type: 'string', description: 'Optional skin name or ID (defaults to first skin)' },
      },
    },
  },
  {
    name: 'export_mod_to_disk',
    description:
      'Generate and write the full NeoForge or Fabric Gradle mod project (Java sources, JSON models/recipes/loot tables, and PNG textures) to workspace/exports/.',
    inputSchema: {
      type: 'object',
      properties: {
        loader: { type: 'string', enum: ['neoforge', 'fabric'] },
      },
    },
  },
];

function sendMessage(payload: Record<string, unknown>) {
  process.stdout.write(JSON.stringify(payload) + '\n');
}

function handleToolCall(name: string, args: Record<string, unknown>) {
  if (name === 'get_mod_project') {
    const { project, updatedAt } = loadProjectFromDisk();
    const includePixels = Boolean(args.includePixelGrids);
    const summary = includePixels
      ? project
      : {
          meta: project.meta,
          blocks: project.blocks.map(({ textures: _t, ...rest }) => rest),
          items: project.items.map(({ texture: _t, ...rest }) => rest),
          mobs: project.mobs.map(({ headFaceTexture: _t, ...rest }) => rest),
          effects: project.effects || [],
          screens: project.screens,
        };
    return {
      content: [{ type: 'text', text: JSON.stringify({ updatedAt, ...summary }, null, 2) }],
    };
  }

  if (name === 'update_mod_metadata') {
    const { project } = loadProjectFromDisk();
    const modName = typeof args.modName === 'string' ? args.modName : project.meta.modName;
    const modId = sanitizeRegistryName(
      typeof args.modId === 'string' ? args.modId : typeof args.modName === 'string' ? modName : project.meta.modId
    );
    const author = typeof args.author === 'string' ? args.author : project.meta.author;
    project.meta = {
      ...project.meta,
      modName,
      modId,
      author,
      version: typeof args.version === 'string' ? args.version : project.meta.version,
      description: typeof args.description === 'string' ? args.description : project.meta.description,
      loader: args.loader === 'fabric' || args.loader === 'neoforge' ? args.loader : project.meta.loader,
      minecraftVersion:
        args.minecraftVersion === '1.21.4' || args.minecraftVersion === '1.21.1'
          ? args.minecraftVersion
          : project.meta.minecraftVersion,
      packageName: `com.${sanitizeRegistryName(author)}.${modId}`,
    };
    saveProjectToDisk(project);
    return {
      content: [{ type: 'text', text: JSON.stringify({ ok: true, meta: project.meta }, null, 2) }],
    };
  }

  if (name === 'upsert_block') {
    const { project } = loadProjectFromDisk();
    const displayName = String(args.name || 'Custom Block');
    const regName = sanitizeRegistryName(String(args.registryName || displayName));
    const existing = project.blocks.find((b) => b.registryName === regName);

    const preset = (args.texturePreset || 'ore') as BlockPatternPreset;
    const primary = typeof args.primaryColor === 'string' ? args.primaryColor : '#464a57';
    const accent = typeof args.accentColor === 'string' ? args.accentColor : '#2dd4bf';

    const shouldGenTex = !existing || Boolean(args.texturePreset || args.primaryColor || args.accentColor);
    const block = validateBlock(
      {
        name: displayName,
        registryName: regName,
        shape: (args.shape as typeof project.blocks[0]['shape']) || existing?.shape || 'cube',
        hardness: args.hardness !== undefined ? Number(args.hardness) : existing?.hardness,
        blastResistance:
          args.blastResistance !== undefined ? Number(args.blastResistance) : existing?.blastResistance,
        lightLevel: args.lightLevel !== undefined ? Number(args.lightLevel) : existing?.lightLevel,
        sound: (args.sound as typeof project.blocks[0]['sound']) || existing?.sound,
        dropItem: typeof args.dropItem === 'string' ? args.dropItem : existing?.dropItem || 'self',
        ...(shouldGenTex
          ? {
              textures: {
                all: generateBlockTexture(preset, primary, accent, regName.length * 13),
                top: generateBlockTexture('rune_top', primary, accent, regName.length * 19),
                side: generateBlockTexture(preset, primary, accent, regName.length * 23),
                bottom: generateBlockTexture('bricks', primary, accent, regName.length * 29),
              },
            }
          : {}),
      },
      existing
    );

    project.blocks = existing
      ? project.blocks.map((b) => (b.id === existing.id ? block : b))
      : [...project.blocks, block];
    saveProjectToDisk(project);
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ ok: true, action: existing ? 'updated' : 'created', id: block.id, registryName: block.registryName }),
        },
      ],
    };
  }

  if (name === 'upsert_item') {
    const { project } = loadProjectFromDisk();
    const displayName = String(args.name || 'Custom Item');
    const regName = sanitizeRegistryName(String(args.registryName || displayName));
    const existing = project.items.find((i) => i.registryName === regName);

    const preset = (args.texturePreset || (args.category === 'sword' ? 'sword' : args.category === 'food' ? 'berry' : 'crystal')) as ItemShapePreset;
    const primary = typeof args.primaryColor === 'string' ? args.primaryColor : '#2dd4bf';
    const accent = typeof args.accentColor === 'string' ? args.accentColor : '#f59e0b';
    const shouldGenTex = !existing || Boolean(args.texturePreset || args.primaryColor || args.accentColor);

    const item = validateItem(
      {
        name: displayName,
        registryName: regName,
        category: (args.category as typeof project.items[0]['category']) || existing?.category || 'material',
        rarity: (args.rarity as typeof project.items[0]['rarity']) || existing?.rarity || 'common',
        attackDamage: args.attackDamage !== undefined ? Number(args.attackDamage) : existing?.attackDamage,
        attackSpeed: args.attackSpeed !== undefined ? Number(args.attackSpeed) : existing?.attackSpeed,
        durability: args.durability !== undefined ? Number(args.durability) : existing?.durability,
        nutrition: args.nutrition !== undefined ? Number(args.nutrition) : existing?.nutrition,
        saturation: args.saturation !== undefined ? Number(args.saturation) : existing?.saturation,
        hasGlint: args.hasGlint !== undefined ? Boolean(args.hasGlint) : existing?.hasGlint,
        tooltip: typeof args.tooltip === 'string' ? args.tooltip : existing?.tooltip || '',
        ...(shouldGenTex ? { texture: generateItemTexture(preset, primary, accent) } : {}),
      },
      existing
    );

    project.items = existing
      ? project.items.map((i) => (i.id === existing.id ? item : i))
      : [...project.items, item];
    saveProjectToDisk(project);
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ ok: true, action: existing ? 'updated' : 'created', id: item.id, registryName: item.registryName }),
        },
      ],
    };
  }

  if (name === 'upsert_mob') {
    const { project } = loadProjectFromDisk();
    const displayName = String(args.name || 'Custom Mob');
    const regName = sanitizeRegistryName(String(args.registryName || displayName));
    const existing = project.mobs.find((m) => m.registryName === regName);

    const archetype = (args.archetype as MobArchetype) || existing?.archetype || 'golem';
    const bodyColor = typeof args.bodyColor === 'string' ? args.bodyColor : existing?.parts.body.color || '#475569';
    const accentColor = typeof args.accentColor === 'string' ? args.accentColor : existing?.parts.accent.color || '#14b8a6';
    const eyeColor = typeof args.eyeColor === 'string' ? args.eyeColor : existing?.eyeColor || '#2dd4bf';

    const baseParts = existing?.parts || project.mobs[0]?.parts;
    const mob = validateMob(
      {
        name: displayName,
        registryName: regName,
        archetype,
        behavior: (args.behavior as MobBehavior) || existing?.behavior || 'neutral',
        maxHealth: args.maxHealth !== undefined ? Number(args.maxHealth) : existing?.maxHealth,
        attackDamage: args.attackDamage !== undefined ? Number(args.attackDamage) : existing?.attackDamage,
        armor: args.armor !== undefined ? Number(args.armor) : existing?.armor,
        movementSpeed: args.movementSpeed !== undefined ? Number(args.movementSpeed) : existing?.movementSpeed,
        scale: args.scale !== undefined ? Number(args.scale) : existing?.scale,
        fireImmune: args.fireImmune !== undefined ? Boolean(args.fireImmune) : existing?.fireImmune,
        canFly: archetype === 'flying',
        eyeColor,
        spawnEggPrimary: bodyColor,
        spawnEggSecondary: accentColor,
        spawnBiomes: Array.isArray(args.spawnBiomes) ? args.spawnBiomes.map(String) : existing?.spawnBiomes,
        headFaceTexture: generateMobFaceTexture(
          bodyColor,
          eyeColor,
          archetype === 'flying' ? 'sentinel' : archetype === 'biped' ? 'biped' : 'golem'
        ),
        parts: baseParts
          ? {
              ...baseParts,
              head: { ...baseParts.head, color: bodyColor },
              body: { ...baseParts.body, color: bodyColor },
              arms: { ...baseParts.arms, color: bodyColor },
              accent: { ...baseParts.accent, color: accentColor },
            }
          : undefined,
      },
      existing
    );

    project.mobs = existing
      ? project.mobs.map((m) => (m.id === existing.id ? mob : m))
      : [...project.mobs, mob];
    saveProjectToDisk(project);
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ ok: true, action: existing ? 'updated' : 'created', id: mob.id, registryName: mob.registryName }),
        },
      ],
    };
  }

  if (name === 'upsert_ui_screen') {
    const { project } = loadProjectFromDisk();
    const displayName = String(args.name || 'Custom Screen');
    const regName = sanitizeRegistryName(String(args.registryName || displayName));
    const existing = project.screens.find((s) => s.registryName === regName);

    const linkedBlock = typeof args.linkedBlockRegistryName === 'string'
      ? project.blocks.find((b) => b.registryName === sanitizeRegistryName(String(args.linkedBlockRegistryName)))
      : undefined;

    const widgets: UiWidget[] | undefined = Array.isArray(args.widgets)
      ? (args.widgets as Array<Record<string, unknown>>).map((w, idx) => ({
          id: `w_${idx}_${Date.now().toString(36)}`,
          type: (w.type as UiWidget['type']) || 'slot',
          label: String(w.label || 'Widget'),
          x: Number(w.x ?? 16),
          y: Number(w.y ?? 24),
          width: Number(w.width ?? (w.type === 'slot' ? 18 : w.type === 'player_inventory' ? 162 : 24)),
          height: Number(w.height ?? (w.type === 'slot' ? 18 : w.type === 'player_inventory' ? 76 : 18)),
          slotRole: w.slotRole as UiWidget['slotRole'],
          accentColor: typeof w.accentColor === 'string' ? w.accentColor : undefined,
          action: w.action as UiWidget['action'],
        }))
      : undefined;

    const screen = validateScreen(
      {
        name: displayName,
        registryName: regName,
        theme: (args.theme as UiTheme) || existing?.theme || 'stone',
        width: args.width !== undefined ? Number(args.width) : existing?.width,
        height: args.height !== undefined ? Number(args.height) : existing?.height,
        linkedBlockId: linkedBlock?.id ?? existing?.linkedBlockId ?? '',
        ...(widgets ? { widgets } : {}),
      },
      existing
    );

    project.screens = existing
      ? project.screens.map((s) => (s.id === existing.id ? screen : s))
      : [...project.screens, screen];
    saveProjectToDisk(project);
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ ok: true, action: existing ? 'updated' : 'created', id: screen.id, registryName: screen.registryName }),
        },
      ],
    };
  }

  if (name === 'upsert_effect') {
    const { project } = loadProjectFromDisk();
    const displayName = String(args.name || 'Custom Slash');
    const regName = sanitizeRegistryName(String(args.registryName || displayName));
    const existing = (project.effects || []).find((fx) => fx.registryName === regName);

    const linkedItem =
      typeof args.linkedItemRegistryName === 'string'
        ? project.items.find(
            (i) => i.registryName === sanitizeRegistryName(String(args.linkedItemRegistryName))
          )
        : undefined;

    const effect = validateEffect(
      {
        ...(args as Record<string, unknown>),
        name: displayName,
        registryName: regName,
        ...(linkedItem ? { linkedItemId: linkedItem.id } : {}),
      },
      existing
    );

    project.effects = existing
      ? (project.effects || []).map((fx) => (fx.id === existing.id ? effect : fx))
      : [...(project.effects || []), effect];
    saveProjectToDisk(project);
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            ok: true,
            action: existing ? 'updated' : 'created',
            id: effect.id,
            registryName: effect.registryName,
            swingStyle: effect.swingStyle,
            impactType: effect.impactType,
          }),
        },
      ],
    };
  }

  if (name === 'delete_asset') {
    const { project } = loadProjectFromDisk();
    const kind = String(args.kind);
    const target = sanitizeRegistryName(String(args.registryName || ''));
    if (kind === 'blocks') project.blocks = project.blocks.filter((b) => b.registryName !== target);
    else if (kind === 'items') project.items = project.items.filter((i) => i.registryName !== target);
    else if (kind === 'mobs') project.mobs = project.mobs.filter((m) => m.registryName !== target);
    else if (kind === 'effects')
      project.effects = (project.effects || []).filter((fx) => fx.registryName !== target);
    else if (kind === 'screens') project.screens = project.screens.filter((s) => s.registryName !== target);
    else throw new Error(`Unsupported asset kind: ${kind}`);

    saveProjectToDisk(project);
    return {
      content: [{ type: 'text', text: JSON.stringify({ ok: true, deleted: target, kind }) }],
    };
  }

  if (name === 'upsert_skin') {
    const { project } = loadProjectFromDisk();
    const skinName = String(args.name || 'Custom Skin');
    const slimModel = Boolean(args.slimModel);
    const preset = (args.preset as SkinPresetId) || 'emerald_knight';
    const existing = project.skins.find(
      (s) => sanitizeRegistryName(s.name) === sanitizeRegistryName(skinName)
    );
    const nextSkin = {
      id: existing?.id || `skin_${Date.now().toString(36)}`,
      name: skinName,
      slimModel,
      pixels: generateSkinPreset(preset, slimModel),
    };
    project.skins = existing
      ? project.skins.map((s) => (s.id === existing.id ? nextSkin : s))
      : [...project.skins, nextSkin];
    saveProjectToDisk(project);
    return {
      content: [{ type: 'text', text: JSON.stringify({ ok: true, id: nextSkin.id, name: nextSkin.name, slimModel }) }],
    };
  }

  if (name === 'export_skin_to_disk') {
    const { project } = loadProjectFromDisk();
    const res = exportSkinToDisk(project, typeof args.skinName === 'string' ? args.skinName : undefined);
    return {
      content: [{ type: 'text', text: JSON.stringify({ ok: true, ...res }, null, 2) }],
    };
  }

  if (name === 'export_mod_to_disk') {
    const { project } = loadProjectFromDisk();
    const loader = (args.loader === 'fabric' || args.loader === 'neoforge'
      ? args.loader
      : project.meta.loader) as ModLoader;
    const result = exportProjectToDisk(project, loader);
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ ok: true, loader, ...result }, null, 2),
        },
      ],
    };
  }

  throw new Error(`Unknown MCP tool: ${name}`);
}

const rl = readline.createInterface({ input: process.stdin, terminal: false });

rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;

  let req: JsonRpcRequest;
  try {
    req = JSON.parse(trimmed) as JsonRpcRequest;
  } catch {
    return;
  }

  if (req.method === 'notifications/initialized') {
    return;
  }

  try {
    if (req.method === 'initialize') {
      sendMessage({
        jsonrpc: '2.0',
        id: req.id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: {
            tools: {},
            resources: {},
          },
          serverInfo: {
            name: 'blockforge-studio-mcp',
            version: '1.0.0',
          },
        },
      });
    } else if (req.method === 'tools/list') {
      sendMessage({
        jsonrpc: '2.0',
        id: req.id,
        result: { tools: TOOLS },
      });
    } else if (req.method === 'tools/call') {
      const toolName = String(req.params?.name || '');
      const toolArgs = (req.params?.arguments || {}) as Record<string, unknown>;
      const result = handleToolCall(toolName, toolArgs);
      sendMessage({ jsonrpc: '2.0', id: req.id, result });
    } else if (req.method === 'resources/list') {
      sendMessage({
        jsonrpc: '2.0',
        id: req.id,
        result: {
          resources: [
            {
              uri: 'blockforge://project',
              name: 'Active Minecraft Mod Project',
              mimeType: 'application/json',
            },
          ],
        },
      });
    } else if (req.method === 'resources/read') {
      const { project } = loadProjectFromDisk();
      sendMessage({
        jsonrpc: '2.0',
        id: req.id,
        result: {
          contents: [
            {
              uri: 'blockforge://project',
              mimeType: 'application/json',
              text: JSON.stringify(
                {
                  meta: project.meta,
                  blocks: project.blocks.map((b) => ({ name: b.name, registryName: b.registryName, shape: b.shape, lightLevel: b.lightLevel })),
                  items: project.items.map((i) => ({ name: i.name, registryName: i.registryName, category: i.category })),
                  mobs: project.mobs.map((m) => ({ name: m.name, registryName: m.registryName, archetype: m.archetype, maxHealth: m.maxHealth })),
                  effects: (project.effects || []).map((fx) => ({ name: fx.name, registryName: fx.registryName, swingStyle: fx.swingStyle, impactType: fx.impactType, durationMs: fx.durationMs })),
                  screens: project.screens.map((s) => ({ name: s.name, registryName: s.registryName, width: s.width, height: s.height })),
                },
                null,
                2
              ),
            },
          ],
        },
      });
    } else if (req.id !== undefined) {
      sendMessage({
        jsonrpc: '2.0',
        id: req.id,
        error: { code: -32601, message: `Method not found: ${req.method}` },
      });
    }
  } catch (err) {
    if (req.id !== undefined) {
      sendMessage({
        jsonrpc: '2.0',
        id: req.id,
        error: {
          code: -32000,
          message: err instanceof Error ? err.message : 'Internal MCP error',
        },
      });
    }
  }
});
