import fs from 'fs';
import path from 'path';
import {
  CustomBlock,
  CustomEffect,
  CustomItem,
  CustomMob,
  CustomUiScreen,
  EffectArchetype,
  EffectSound,
  ImpactType,
  ModLoader,
  ModProject,
  ParticleShape,
  SlashPixelStyle,
  SwingEasing,
  SwingStyle,
} from '../types/mod';
import { createStarterEffects, createStarterProject, sanitizeRegistryName } from '../data/presets';
import { generateModBinaryFiles, generateModSourceFiles } from '../utils/modGenerator';
import { createStarterSkins, encodeSkinToPngBytes } from '../utils/skinEngine';

export const WORKSPACE_ROOT = path.resolve(process.cwd(), 'workspace');
const PROJECT_FILE = path.resolve(WORKSPACE_ROOT, 'mod-project.json');
const EXPORTS_ROOT = path.resolve(WORKSPACE_ROOT, 'exports');

function ensureWithin(baseDir: string, targetPath: string): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(targetPath);
  if (
    resolvedTarget !== resolvedBase &&
    !resolvedTarget.startsWith(resolvedBase + path.sep)
  ) {
    throw new Error('Blocked path outside workspace directory');
  }
  return resolvedTarget;
}

function ensureWorkspace(): void {
  fs.mkdirSync(WORKSPACE_ROOT, { recursive: true });
  fs.mkdirSync(EXPORTS_ROOT, { recursive: true });
}

export function loadProjectFromDisk(): { project: ModProject; updatedAt: number } {
  ensureWorkspace();
  if (!fs.existsSync(PROJECT_FILE)) {
    const starter = createStarterProject();
    saveProjectToDisk(starter);
    return { project: starter, updatedAt: Date.now() };
  }
  try {
    const raw = fs.readFileSync(PROJECT_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as ModProject;
    if (!parsed || !parsed.meta || !Array.isArray(parsed.blocks)) {
      const starter = createStarterProject();
      saveProjectToDisk(starter);
      return { project: starter, updatedAt: Date.now() };
    }
    const stat = fs.statSync(PROJECT_FILE);
    if (!Array.isArray(parsed.skins) || parsed.skins.length === 0) {
      parsed.skins = createStarterSkins();
    }
    if (!Array.isArray(parsed.effects) || parsed.effects.length === 0) {
      parsed.effects = createStarterEffects();
    }
    return { project: parsed, updatedAt: stat.mtimeMs };
  } catch {
    const starter = createStarterProject();
    saveProjectToDisk(starter);
    return { project: starter, updatedAt: Date.now() };
  }
}

export function saveProjectToDisk(project: ModProject): number {
  ensureWorkspace();
  const safePath = ensureWithin(WORKSPACE_ROOT, PROJECT_FILE);
  const sanitized: ModProject = {
    ...project,
    meta: {
      ...project.meta,
      modId: sanitizeRegistryName(project.meta.modId || project.meta.modName),
    },
  };
  fs.writeFileSync(safePath, JSON.stringify(sanitized, null, 2), 'utf-8');
  return fs.statSync(safePath).mtimeMs;
}

export function validateBlock(input: Partial<CustomBlock>, existing?: CustomBlock): CustomBlock {
  const name = String(input.name || existing?.name || 'Custom Block').slice(0, 64);
  const registryName = sanitizeRegistryName(input.registryName || name);
  const starter = createStarterProject().blocks[0];
  return {
    ...(existing || starter),
    ...input,
    id: existing?.id || input.id || `blk_${Date.now().toString(36)}`,
    name,
    registryName,
    hardness: Math.max(0.1, Math.min(100, Number(input.hardness ?? existing?.hardness ?? 3.0))),
    blastResistance: Math.max(0.1, Math.min(2000, Number(input.blastResistance ?? existing?.blastResistance ?? 6.0))),
    lightLevel: Math.max(0, Math.min(15, Math.round(Number(input.lightLevel ?? existing?.lightLevel ?? 0)))),
  };
}

export function validateItem(input: Partial<CustomItem>, existing?: CustomItem): CustomItem {
  const name = String(input.name || existing?.name || 'Custom Item').slice(0, 64);
  const registryName = sanitizeRegistryName(input.registryName || name);
  const starter = createStarterProject().items[0];
  return {
    ...(existing || starter),
    ...input,
    id: existing?.id || input.id || `itm_${Date.now().toString(36)}`,
    name,
    registryName,
    maxStackSize: Math.max(1, Math.min(64, Math.round(Number(input.maxStackSize ?? existing?.maxStackSize ?? 64)))),
    durability: Math.max(0, Math.min(10000, Math.round(Number(input.durability ?? existing?.durability ?? 0)))),
    attackDamage: Math.max(0, Math.min(100, Number(input.attackDamage ?? existing?.attackDamage ?? 4))),
  };
}

export function validateMob(input: Partial<CustomMob>, existing?: CustomMob): CustomMob {
  const name = String(input.name || existing?.name || 'Custom Mob').slice(0, 64);
  const registryName = sanitizeRegistryName(input.registryName || name);
  const starter = createStarterProject().mobs[0];
  return {
    ...(existing || starter),
    ...input,
    id: existing?.id || input.id || `mob_${Date.now().toString(36)}`,
    name,
    registryName,
    maxHealth: Math.max(2, Math.min(1000, Number(input.maxHealth ?? existing?.maxHealth ?? 30))),
    attackDamage: Math.max(0, Math.min(100, Number(input.attackDamage ?? existing?.attackDamage ?? 5))),
    armor: Math.max(0, Math.min(30, Number(input.armor ?? existing?.armor ?? 2))),
    scale: Math.max(0.4, Math.min(3.0, Number(input.scale ?? existing?.scale ?? 1.0))),
  };
}

export function validateScreen(input: Partial<CustomUiScreen>, existing?: CustomUiScreen): CustomUiScreen {
  const name = String(input.name || existing?.name || 'Custom Screen').slice(0, 64);
  const registryName = sanitizeRegistryName(input.registryName || name);
  const starter = createStarterProject().screens[0];
  return {
    ...(existing || starter),
    ...input,
    id: existing?.id || input.id || `ui_${Date.now().toString(36)}`,
    name,
    registryName,
    width: Math.max(140, Math.min(256, Math.round(Number(input.width ?? existing?.width ?? 176)))),
    height: Math.max(100, Math.min(220, Math.round(Number(input.height ?? existing?.height ?? 166)))),
  };
}

const VALID_ARCHETYPES: EffectArchetype[] = ['sword_slash', 'heavy_cleave', 'pierce_thrust', 'spin_whirlwind', 'ground_slam', 'magic_burst'];
const VALID_SWING_STYLES: SwingStyle[] = ['diagonal_right', 'diagonal_left', 'horizontal_sweep', 'overhead_chop', 'double_cross', 'thrust_lunge'];
const VALID_EASINGS: SwingEasing[] = ['snap_out', 'heavy_windup', 'whip', 'linear'];
const VALID_PIXEL_STYLES: SlashPixelStyle[] = ['voxel_crescent', 'smooth_arc', 'jagged_lightning', 'runic_ribbon'];
const VALID_IMPACTS: ImpactType[] = ['cross_flash', 'shockwave_ring', 'spark_burst', 'ground_crater', 'void_implosion'];
const VALID_PARTICLES: ParticleShape[] = ['pixel_spark', 'star_glint', 'flame_ember', 'rune_cube', 'smoke_puff'];
const VALID_SOUNDS: EffectSound[] = ['sweep_blade', 'heavy_anvil', 'amethyst_chime', 'thunder_crack', 'blaze_whoosh', 'warden_sonic'];

function clampNum(val: unknown, fallback: number, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function safeHex(val: unknown, fallback: string): string {
  if (typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim())) {
    return val.trim().toLowerCase();
  }
  return fallback;
}

function safeEnum<T extends string>(val: unknown, allowed: readonly T[], fallback: T): T {
  return typeof val === 'string' && (allowed as readonly string[]).includes(val) ? (val as T) : fallback;
}

export function validateEffect(input: Partial<CustomEffect>, existing?: CustomEffect): CustomEffect {
  const base = existing || createStarterEffects()[0];
  const rawName = String(input.name || base.name || 'Custom Slash').replace(/[\r\n]|\*\//g, ' ').trim();
  const name = (rawName || 'Custom Slash').slice(0, 64);
  const registryName = sanitizeRegistryName(input.registryName || name);

  return {
    ...base,
    id: existing?.id || (typeof input.id === 'string' && input.id.slice(0, 48)) || `fx_${Date.now().toString(36)}`,
    name,
    registryName,
    linkedItemId: typeof input.linkedItemId === 'string' ? input.linkedItemId.slice(0, 64) : base.linkedItemId,
    archetype: safeEnum(input.archetype, VALID_ARCHETYPES, base.archetype),
    swingStyle: safeEnum(input.swingStyle, VALID_SWING_STYLES, base.swingStyle),
    easing: safeEnum(input.easing, VALID_EASINGS, base.easing),
    slashPixelStyle: safeEnum(input.slashPixelStyle, VALID_PIXEL_STYLES, base.slashPixelStyle),
    arcAngle: Math.round(clampNum(input.arcAngle, base.arcAngle, 30, 360)),
    arcRadius: +clampNum(input.arcRadius, base.arcRadius, 0.8, 6.0).toFixed(2),
    arcThickness: +clampNum(input.arcThickness, base.arcThickness, 0.1, 2.0).toFixed(2),
    durationMs: Math.round(clampNum(input.durationMs, base.durationMs, 100, 2000)),
    trailColorStart: safeHex(input.trailColorStart, base.trailColorStart),
    trailColorEnd: safeHex(input.trailColorEnd, base.trailColorEnd),
    glowIntensity: +clampNum(input.glowIntensity, base.glowIntensity, 0.1, 3.0).toFixed(2),
    impactType: safeEnum(input.impactType, VALID_IMPACTS, base.impactType),
    impactColor: safeHex(input.impactColor, base.impactColor),
    impactScale: +clampNum(input.impactScale, base.impactScale, 0.3, 4.0).toFixed(2),
    hitStopMs: Math.round(clampNum(input.hitStopMs, base.hitStopMs, 0, 300)),
    cameraShake: +clampNum(input.cameraShake, base.cameraShake, 0, 2.0).toFixed(2),
    particleShape: safeEnum(input.particleShape, VALID_PARTICLES, base.particleShape),
    particleCount: Math.round(clampNum(input.particleCount, base.particleCount, 4, 120)),
    particleSpeed: +clampNum(input.particleSpeed, base.particleSpeed, 0.2, 6.0).toFixed(2),
    particleGravity: +clampNum(input.particleGravity, base.particleGravity, -2.0, 3.0).toFixed(2),
    particleSize: +clampNum(input.particleSize, base.particleSize, 0.2, 2.5).toFixed(2),
    particleColor: safeHex(input.particleColor, base.particleColor),
    soundEffect: safeEnum(input.soundEffect, VALID_SOUNDS, base.soundEffect),
    knockback: +clampNum(input.knockback, base.knockback, 0, 5.0).toFixed(2),
    aoeRadius: +clampNum(input.aoeRadius, base.aoeRadius, 0.5, 8.0).toFixed(2),
  };
}

export function exportProjectToDisk(
  project: ModProject,
  loaderOverride?: ModLoader
): { outputDir: string; fileCount: number; textureCount: number } {
  ensureWorkspace();
  const targetLoader: ModLoader = loaderOverride === 'fabric' || loaderOverride === 'neoforge'
    ? loaderOverride
    : project.meta.loader;

  const exportProject: ModProject = {
    ...project,
    meta: {
      ...project.meta,
      modId: sanitizeRegistryName(project.meta.modId),
      loader: targetLoader,
    },
  };

  const folderName = `${exportProject.meta.modId}-${targetLoader}-${exportProject.meta.minecraftVersion}`;
  const outDir = ensureWithin(EXPORTS_ROOT, path.resolve(EXPORTS_ROOT, folderName));
  fs.mkdirSync(outDir, { recursive: true });

  const textFiles = generateModSourceFiles(exportProject);
  const binaryFiles = generateModBinaryFiles(exportProject);

  for (const f of textFiles) {
    const dest = ensureWithin(outDir, path.resolve(outDir, f.path));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, f.content, 'utf-8');
  }

  for (const b of binaryFiles) {
    const dest = ensureWithin(outDir, path.resolve(outDir, b.path));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, b.bytes);
  }

  return {
    outputDir: outDir,
    fileCount: textFiles.length,
    textureCount: binaryFiles.length,
  };
}

export function exportSkinToDisk(project: ModProject, skinNameOrId?: string): { outputPath: string; skinName: string } {
  ensureWorkspace();
  const skinsDir = ensureWithin(EXPORTS_ROOT, path.resolve(EXPORTS_ROOT, 'skins'));
  fs.mkdirSync(skinsDir, { recursive: true });
  const skin =
    (skinNameOrId &&
      project.skins.find(
        (s) =>
          s.id === skinNameOrId ||
          sanitizeRegistryName(s.name) === sanitizeRegistryName(skinNameOrId)
      )) ||
    project.skins[0];
  if (!skin) throw new Error('No skin found in project');
  const safeName = sanitizeRegistryName(skin.name);
  const outPath = ensureWithin(skinsDir, path.resolve(skinsDir, `${safeName}_64x64.png`));
  fs.writeFileSync(outPath, encodeSkinToPngBytes(skin.pixels));
  return { outputPath: outPath, skinName: skin.name };
}
