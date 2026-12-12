export type ModLoader = 'neoforge' | 'fabric';

export type WorkspaceTab = 'blocks' | 'items' | 'mobs' | 'fx' | 'skins' | 'ui' | 'export';

export interface MinecraftSkin {
  id: string;
  name: string;
  slimModel: boolean;
  /** 64x64 pixel array (length 4096), "" means transparent, "#rrggbb" means opaque */
  pixels: string[];
}

/** 16x16 pixel grid stored row-major; "" means transparent, "#rrggbb" means opaque pixel */
export type PixelGrid = string[];

export type BlockShape = 'cube' | 'slab' | 'stairs' | 'pillar' | 'lantern';
export type BlockSound = 'stone' | 'wood' | 'metal' | 'glass' | 'amethyst' | 'grass' | 'deepslate';
export type HarvestTier = 'none' | 'wood' | 'stone' | 'iron' | 'diamond' | 'netherite';
export type ToolType = 'pickaxe' | 'axe' | 'shovel' | 'hoe' | 'none';

export interface CraftingRecipe {
  enabled: boolean;
  /** 9 slots (3x3 grid), each holding an item/block registry id like "minecraft:iron_ingot" or "mod:aetherium_shard" or "" */
  grid: string[];
  outputCount: number;
}

export interface CustomBlock {
  id: string;
  name: string;
  registryName: string;
  shape: BlockShape;
  multiFaceTextures: boolean;
  textures: {
    all: PixelGrid;
    top: PixelGrid;
    side: PixelGrid;
    bottom: PixelGrid;
  };
  hardness: number;
  blastResistance: number;
  lightLevel: number;
  sound: BlockSound;
  toolType: ToolType;
  harvestTier: HarvestTier;
  requiresTool: boolean;
  transparent: boolean;
  flammable: boolean;
  dropItem: string;
  dropCount: number;
  recipe: CraftingRecipe;
}

export type ItemCategory = 'material' | 'sword' | 'tool' | 'food' | 'armor' | 'throwable';
export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic';
export type FoodEffect = 'none' | 'speed' | 'regeneration' | 'night_vision' | 'fire_resistance' | 'strength';

export interface CustomItem {
  id: string;
  name: string;
  registryName: string;
  category: ItemCategory;
  texture: PixelGrid;
  maxStackSize: number;
  rarity: ItemRarity;
  durability: number;
  attackDamage: number;
  attackSpeed: number;
  miningSpeed: number;
  nutrition: number;
  saturation: number;
  foodEffect: FoodEffect;
  hasGlint: boolean;
  tooltip: string;
  recipe: CraftingRecipe;
}

export type MobArchetype = 'biped' | 'quadruped' | 'golem' | 'flying' | 'slime';
export type MobBehavior = 'passive' | 'neutral' | 'hostile' | 'boss';
export type MobPattern = 'solid' | 'noise' | 'cracked' | 'crystal' | 'scales';
export type MobPartKey = 'head' | 'body' | 'arms' | 'legs' | 'accent';

export interface MobPartConfig {
  width: number;
  height: number;
  depth: number;
  color: string;
  pattern: MobPattern;
}

export interface MobLootDrop {
  item: string;
  minCount: number;
  maxCount: number;
  chance: number;
}

export interface CustomMob {
  id: string;
  name: string;
  registryName: string;
  archetype: MobArchetype;
  behavior: MobBehavior;
  maxHealth: number;
  movementSpeed: number;
  attackDamage: number;
  armor: number;
  followRange: number;
  fireImmune: boolean;
  canFly: boolean;
  scale: number;
  eyeColor: string;
  eyeGlow: boolean;
  headFaceTexture: PixelGrid;
  parts: Record<MobPartKey, MobPartConfig>;
  spawnEggPrimary: string;
  spawnEggSecondary: string;
  spawnBiomes: string[];
  spawnWeight: number;
  drops: MobLootDrop[];
}

export type UiTheme = 'stone' | 'dark' | 'runic';
export type UiWidgetType = 'slot' | 'progress' | 'energy' | 'button' | 'label' | 'player_inventory';
export type SlotRole = 'input' | 'output' | 'fuel' | 'catalyst';

export interface UiWidget {
  id: string;
  type: UiWidgetType;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  slotRole?: SlotRole;
  accentColor?: string;
  action?: 'craft' | 'smelt' | 'clear' | 'toggle_mode';
}

export interface CustomUiScreen {
  id: string;
  name: string;
  registryName: string;
  width: number;
  height: number;
  theme: UiTheme;
  linkedBlockId: string;
  showTitle: boolean;
  widgets: UiWidget[];
}

export interface ModMetadata {
  modName: string;
  modId: string;
  version: string;
  author: string;
  description: string;
  license: string;
  minecraftVersion: '1.21.1' | '1.21.4';
  loader: ModLoader;
  packageName: string;
}

export type EffectArchetype =
  | 'sword_slash'
  | 'heavy_cleave'
  | 'pierce_thrust'
  | 'spin_whirlwind'
  | 'ground_slam'
  | 'magic_burst';

export type SwingStyle =
  | 'diagonal_right'
  | 'diagonal_left'
  | 'horizontal_sweep'
  | 'overhead_chop'
  | 'double_cross'
  | 'thrust_lunge';

export type SwingEasing = 'snap_out' | 'heavy_windup' | 'whip' | 'linear';
export type SlashPixelStyle = 'voxel_crescent' | 'smooth_arc' | 'jagged_lightning' | 'runic_ribbon';
export type ImpactType = 'cross_flash' | 'shockwave_ring' | 'spark_burst' | 'ground_crater' | 'void_implosion';
export type ParticleShape = 'pixel_spark' | 'star_glint' | 'flame_ember' | 'rune_cube' | 'smoke_puff';
export type EffectSound = 'sweep_blade' | 'heavy_anvil' | 'amethyst_chime' | 'thunder_crack' | 'blaze_whoosh' | 'warden_sonic';

export interface CustomEffect {
  id: string;
  name: string;
  registryName: string;
  archetype: EffectArchetype;
  linkedItemId: string;
  swingStyle: SwingStyle;
  easing: SwingEasing;
  slashPixelStyle: SlashPixelStyle;
  arcAngle: number;
  arcRadius: number;
  arcThickness: number;
  durationMs: number;
  trailColorStart: string;
  trailColorEnd: string;
  glowIntensity: number;
  impactType: ImpactType;
  impactColor: string;
  impactScale: number;
  hitStopMs: number;
  cameraShake: number;
  particleShape: ParticleShape;
  particleCount: number;
  particleSpeed: number;
  particleGravity: number;
  particleSize: number;
  particleColor: string;
  soundEffect: EffectSound;
  knockback: number;
  aoeRadius: number;
}

export interface ModProject {
  meta: ModMetadata;
  blocks: CustomBlock[];
  items: CustomItem[];
  mobs: CustomMob[];
  screens: CustomUiScreen[];
  skins: MinecraftSkin[];
  effects: CustomEffect[];
}
