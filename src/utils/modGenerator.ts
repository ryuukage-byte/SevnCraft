import {
  CustomBlock,
  CustomEffect,
  CustomMob,
  ModProject,
} from '../types/mod';
import {
  encodeEffectParticleToPng,
  encodeEffectSlashToPng,
  encodeGuiBackgroundToPng,
  encodePixelGridToPng,
} from './purePng';
import { encodeSkinToPngBytes } from './skinEngine';

export interface GeneratedFile {
  path: string;
  content: string;
  language: 'java' | 'json' | 'toml' | 'gradle' | 'properties' | 'markdown';
}

export interface GeneratedBinaryFile {
  path: string;
  bytes: Uint8Array;
}

function toPascalCase(str: string): string {
  return (
    str
      .replace(/[^a-zA-Z0-9]+/g, ' ')
      .trim()
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join('') || 'CustomMod'
  );
}

function toConstName(str: string): string {
  return str.replace(/[^a-zA-Z0-9]+/g, '_').toUpperCase();
}

function buildRecipeJson(
  modId: string,
  resultId: string,
  grid: string[],
  outputCount: number
): string | null {
  if (!grid.some((c) => c)) return null;
  const keyMap = new Map<string, string>();
  const symbols = 'ABCDEFGHI';
  let symIdx = 0;

  const rows: string[] = [];
  for (let r = 0; r < 3; r++) {
    let row = '';
    for (let c = 0; c < 3; c++) {
      const cell = grid[r * 3 + c];
      if (!cell) {
        row += ' ';
      } else {
        let sym = keyMap.get(cell);
        if (!sym) {
          sym = symbols[symIdx++];
          keyMap.set(cell, sym);
        }
        row += sym;
      }
    }
    rows.push(row);
  }

  const keyObj: Record<string, { item: string }> = {};
  keyMap.forEach((sym, itemId) => {
    keyObj[sym] = { item: itemId };
  });

  return JSON.stringify(
    {
      type: 'minecraft:crafting_shaped',
      pattern: rows,
      key: keyObj,
      result: {
        id: resultId.includes(':') ? resultId : `${modId}:${resultId}`,
        count: outputCount,
      },
    },
    null,
    2
  );
}

function buildBlockLootTable(modId: string, block: CustomBlock): string {
  const dropName =
    block.dropItem === 'self' ? `${modId}:${block.registryName}` : block.dropItem;
  return JSON.stringify(
    {
      type: 'minecraft:block',
      pools: [
        {
          rolls: 1,
          bonus_rolls: 0,
          entries: [
            {
              type: 'minecraft:item',
              name: dropName,
              functions:
                block.dropCount > 1
                  ? [
                      {
                        function: 'minecraft:set_count',
                        count: block.dropCount,
                      },
                    ]
                  : undefined,
            },
          ],
          conditions: [{ condition: 'minecraft:survives_explosion' }],
        },
      ],
    },
    null,
    2
  );
}

function buildMobLootTable(mob: CustomMob): string {
  return JSON.stringify(
    {
      type: 'minecraft:entity',
      pools: mob.drops.map((drop) => ({
        rolls: 1,
        entries: [
          {
            type: 'minecraft:item',
            name: drop.item,
            functions: [
              {
                function: 'minecraft:set_count',
                count: { min: drop.minCount, max: drop.maxCount },
              },
            ],
          },
        ],
        conditions:
          drop.chance < 100
            ? [{ condition: 'minecraft:random_chance', chance: +(drop.chance / 100).toFixed(2) }]
            : [],
      })),
    },
    null,
    2
  );
}

function hexToFloatRgb(hex: string): [string, string, string] {
  const clean = (hex || '#2dd4bf').replace('#', '');
  const n = parseInt(clean.length === 6 ? clean : '2dd4bf', 16);
  const r = (((n >> 16) & 255) / 255).toFixed(3);
  const g = (((n >> 8) & 255) / 255).toFixed(3);
  const b = ((n & 255) / 255).toFixed(3);
  return [`${r}f`, `${g}f`, `${b}f`];
}

function mapNeoforgeSound(sound: CustomEffect['soundEffect']): string {
  switch (sound) {
    case 'heavy_anvil':
      return 'SoundEvents.ANVIL_LAND';
    case 'amethyst_chime':
      return 'SoundEvents.AMETHYST_BLOCK_CHIME';
    case 'thunder_crack':
      return 'SoundEvents.LIGHTNING_BOLT_IMPACT';
    case 'blaze_whoosh':
      return 'SoundEvents.BLAZE_SHOOT';
    case 'warden_sonic':
      return 'SoundEvents.WARDEN_SONIC_BOOM';
    default:
      return 'SoundEvents.PLAYER_ATTACK_SWEEP';
  }
}

function mapFabricSound(sound: CustomEffect['soundEffect']): string {
  switch (sound) {
    case 'heavy_anvil':
      return 'SoundEvents.BLOCK_ANVIL_LAND';
    case 'amethyst_chime':
      return 'SoundEvents.BLOCK_AMETHYST_BLOCK_CHIME';
    case 'thunder_crack':
      return 'SoundEvents.ENTITY_LIGHTNING_BOLT_IMPACT';
    case 'blaze_whoosh':
      return 'SoundEvents.ENTITY_BLAZE_SHOOT';
    case 'warden_sonic':
      return 'SoundEvents.ENTITY_WARDEN_SONIC_BOOM';
    default:
      return 'SoundEvents.ENTITY_PLAYER_ATTACK_SWEEP';
  }
}

function buildNeoforgeCombatVfxFile(project: ModProject): GeneratedFile {
  const { meta, effects = [] } = project;
  const pkgPath = meta.packageName.replace(/\./g, '/');

  const methods = effects
    .map((fx) => {
      const mName = `trigger${toPascalCase(fx.registryName)}`;
      const [tr, tg, tb] = hexToFloatRgb(fx.trailColorStart);
      const [ir, ig, ib] = hexToFloatRgb(fx.impactColor);
      const soundExpr = mapNeoforgeSound(fx.soundEffect);
      const halfRad = ((fx.arcAngle * Math.PI) / 360).toFixed(3);
      return `    /**
     * ${fx.name} (${fx.archetype} / ${fx.swingStyle} / ${fx.impactType})
     * Duration: ${fx.durationMs}ms · Hit-Stop: ${fx.hitStopMs}ms · AoE Radius: ${fx.aoeRadius}m
     */
    public static void ${mName}(ServerLevel level, LivingEntity wielder) {
        Vec3 eye = wielder.getEyePosition().add(0.0, -0.35, 0.0);
        Vec3 forward = wielder.getLookAngle().normalize();
        Vec3 right = forward.cross(new Vec3(0.0, 1.0, 0.0)).normalize();
        if (right.lengthSqr() < 0.001) right = new Vec3(1.0, 0.0, 0.0);
        Vec3 up = right.cross(forward).normalize();

        DustParticleOptions trailDust = new DustParticleOptions(new Vector3f(${tr}, ${tg}, ${tb}), ${(fx.particleSize * 1.15).toFixed(2)}f);
        DustParticleOptions impactDust = new DustParticleOptions(new Vector3f(${ir}, ${ig}, ${ib}), ${(fx.impactScale * 1.1).toFixed(2)}f);

        int steps = ${Math.max(12, Math.min(40, Math.round(fx.arcAngle / 7)))};
        double radius = ${fx.arcRadius.toFixed(2)};
        double halfArc = ${halfRad};
        double tilt = ${fx.swingStyle === 'diagonal_right' ? '0.45' : fx.swingStyle === 'diagonal_left' ? '-0.45' : fx.swingStyle === 'overhead_chop' ? '1.35' : '0.0'};

        for (int i = 0; i <= steps; i++) {
            double t = (double) i / steps;
            double angle = -halfArc + t * (halfArc * 2.0);
            Vec3 local = forward.scale(Math.cos(angle) * radius)
                    .add(right.scale(Math.sin(angle) * Math.cos(tilt) * radius))
                    .add(up.scale(Math.sin(angle) * Math.sin(tilt) * radius));
            Vec3 pos = eye.add(local);
            level.sendParticles(trailDust, pos.x, pos.y, pos.z, 2, 0.05, 0.05, 0.05, 0.01);
        }

        // Impact burst & AoE knockback at focal point
        Vec3 impactCenter = eye.add(forward.scale(radius * 0.9));
        level.sendParticles(impactDust, impactCenter.x, impactCenter.y, impactCenter.z, ${fx.particleCount}, 0.35, 0.35, 0.35, ${(fx.particleSpeed * 0.08).toFixed(3)});
        level.sendParticles(ParticleTypes.SWEEP_ATTACK, impactCenter.x, impactCenter.y, impactCenter.z, 1, 0.0, 0.0, 0.0, 0.0);
        level.playSound(null, impactCenter.x, impactCenter.y, impactCenter.z, ${soundExpr}, SoundSource.PLAYERS, 1.0f, 1.0f);

        AABB area = AABB.ofSize(impactCenter, ${(fx.aoeRadius * 2).toFixed(2)}, 2.5, ${(fx.aoeRadius * 2).toFixed(2)});
        for (LivingEntity target : level.getEntitiesOfClass(LivingEntity.class, area, e -> e != wielder && e.isAlive())) {
            Vec3 push = target.position().subtract(wielder.position()).normalize();
            target.push(push.x * ${(fx.knockback * 0.45).toFixed(2)}, 0.25, push.z * ${(fx.knockback * 0.45).toFixed(2)});
        }
    }`;
    })
    .join('\n\n');

  return {
    path: `src/main/java/${pkgPath}/vfx/ModCombatEffects.java`,
    language: 'java',
    content: `package ${meta.packageName}.vfx;

import net.minecraft.core.particles.DustParticleOptions;
import net.minecraft.core.particles.ParticleTypes;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.sounds.SoundEvents;
import net.minecraft.sounds.SoundSource;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.Vec3;
import org.joml.Vector3f;

/**
 * Generated by Blockforge Studio FX / Slash Designer.
 * Call any trigger* method from a custom SwordItem#hurtEnemy or UseItem event.
 */
public class ModCombatEffects {
${methods || '    // No custom combat effects configured yet.'}
}
`,
  };
}

function buildFabricCombatVfxFile(project: ModProject): GeneratedFile {
  const { meta, effects = [] } = project;
  const pkgPath = meta.packageName.replace(/\./g, '/');

  const methods = effects
    .map((fx) => {
      const mName = `trigger${toPascalCase(fx.registryName)}`;
      const [tr, tg, tb] = hexToFloatRgb(fx.trailColorStart);
      const [ir, ig, ib] = hexToFloatRgb(fx.impactColor);
      const soundExpr = mapFabricSound(fx.soundEffect);
      const halfRad = ((fx.arcAngle * Math.PI) / 360).toFixed(3);
      return `    /**
     * ${fx.name} (${fx.archetype} / ${fx.swingStyle} / ${fx.impactType})
     * Duration: ${fx.durationMs}ms · Hit-Stop: ${fx.hitStopMs}ms · AoE Radius: ${fx.aoeRadius}m
     */
    public static void ${mName}(ServerWorld world, LivingEntity wielder) {
        Vec3d eye = wielder.getEyePos().add(0.0, -0.35, 0.0);
        Vec3d forward = wielder.getRotationVector().normalize();
        Vec3d right = forward.crossProduct(new Vec3d(0.0, 1.0, 0.0)).normalize();
        if (right.lengthSquared() < 0.001) right = new Vec3d(1.0, 0.0, 0.0);
        Vec3d up = right.crossProduct(forward).normalize();

        DustParticleEffect trailDust = new DustParticleEffect(new Vector3f(${tr}, ${tg}, ${tb}), ${(fx.particleSize * 1.15).toFixed(2)}f);
        DustParticleEffect impactDust = new DustParticleEffect(new Vector3f(${ir}, ${ig}, ${ib}), ${(fx.impactScale * 1.1).toFixed(2)}f);

        int steps = ${Math.max(12, Math.min(40, Math.round(fx.arcAngle / 7)))};
        double radius = ${fx.arcRadius.toFixed(2)};
        double halfArc = ${halfRad};
        double tilt = ${fx.swingStyle === 'diagonal_right' ? '0.45' : fx.swingStyle === 'diagonal_left' ? '-0.45' : fx.swingStyle === 'overhead_chop' ? '1.35' : '0.0'};

        for (int i = 0; i <= steps; i++) {
            double t = (double) i / steps;
            double angle = -halfArc + t * (halfArc * 2.0);
            Vec3d local = forward.multiply(Math.cos(angle) * radius)
                    .add(right.multiply(Math.sin(angle) * Math.cos(tilt) * radius))
                    .add(up.multiply(Math.sin(angle) * Math.sin(tilt) * radius));
            Vec3d pos = eye.add(local);
            world.spawnParticles(trailDust, pos.x, pos.y, pos.z, 2, 0.05, 0.05, 0.05, 0.01);
        }

        Vec3d impactCenter = eye.add(forward.multiply(radius * 0.9));
        world.spawnParticles(impactDust, impactCenter.x, impactCenter.y, impactCenter.z, ${fx.particleCount}, 0.35, 0.35, 0.35, ${(fx.particleSpeed * 0.08).toFixed(3)});
        world.spawnParticles(ParticleTypes.SWEEP_ATTACK, impactCenter.x, impactCenter.y, impactCenter.z, 1, 0.0, 0.0, 0.0, 0.0);
        world.playSound(null, impactCenter.x, impactCenter.y, impactCenter.z, ${soundExpr}, SoundCategory.PLAYERS, 1.0f, 1.0f);

        Box area = Box.of(impactCenter, ${(fx.aoeRadius * 2).toFixed(2)}, 2.5, ${(fx.aoeRadius * 2).toFixed(2)});
        for (LivingEntity target : world.getEntitiesByClass(LivingEntity.class, area, e -> e != wielder && e.isAlive())) {
            Vec3d push = target.getPos().subtract(wielder.getPos()).normalize();
            target.addVelocity(push.x * ${(fx.knockback * 0.45).toFixed(2)}, 0.25, push.z * ${(fx.knockback * 0.45).toFixed(2)});
        }
    }`;
    })
    .join('\n\n');

  return {
    path: `src/main/java/${pkgPath}/vfx/ModCombatEffects.java`,
    language: 'java',
    content: `package ${meta.packageName}.vfx;

import net.minecraft.entity.LivingEntity;
import net.minecraft.particle.DustParticleEffect;
import net.minecraft.particle.ParticleTypes;
import net.minecraft.server.world.ServerWorld;
import net.minecraft.sound.SoundCategory;
import net.minecraft.sound.SoundEvents;
import net.minecraft.util.math.Box;
import net.minecraft.util.math.Vec3d;
import org.joml.Vector3f;

/**
 * Generated by Blockforge Studio FX / Slash Designer.
 * Call any trigger* method from a custom SwordItem#postHit or UseItemCallback.
 */
public class ModCombatEffects {
${methods || '    // No custom combat effects configured yet.'}
}
`,
  };
}

function generateNeoforgeFiles(project: ModProject): GeneratedFile[] {
  const { meta, blocks, items, mobs, screens } = project;
  const modClass = toPascalCase(meta.modName);
  const pkgPath = meta.packageName.replace(/\./g, '/');
  const files: GeneratedFile[] = [];

  files.push({
    path: 'gradle.properties',
    language: 'properties',
    content: `org.gradle.jvmargs=-Xmx2G
minecraft_version=${meta.minecraftVersion}
neo_version=21.1.72
mod_id=${meta.modId}
mod_name=${meta.modName}
mod_license=${meta.license}
mod_version=${meta.version}
mod_group_id=${meta.packageName}
mod_authors=${meta.author}
`,
  });

  files.push({
    path: 'settings.gradle',
    language: 'gradle',
    content: `pluginManagement {
    repositories {
        mavenLocal()
        gradlePluginPortal()
        maven { url = 'https://maven.neoforged.net/releases' }
    }
}

plugins {
    id 'org.gradle.toolchains.foojay-resolver-convention' version '0.8.0'
}

rootProject.name = '${meta.modId}'
`,
  });

  files.push({
    path: 'build.gradle',
    language: 'gradle',
    content: `plugins {
    id 'java-library'
    id 'net.neoforged.moddev' version '2.0.42-beta'
}

version = mod_version
group = mod_group_id

java.toolchain.languageVersion = JavaLanguageVersion.of(21)

neoForge {
    version = project.neo_version
    runs {
        client {
            client()
        }
        server {
            server()
            programArgument '--nogui'
        }
    }
    mods {
        "${meta.modId}" {
            sourceSet(sourceSets.main)
        }
    }
}
`,
  });

  files.push({
    path: 'src/main/resources/META-INF/neoforge.mods.toml',
    language: 'toml',
    content: `modLoader="javafml"
loaderVersion="[4,)"
license="${meta.license}"

[[mods]]
modId="${meta.modId}"
version="${meta.version}"
displayName="${meta.modName}"
authors="${meta.author}"
description='''${meta.description}'''

[[dependencies.${meta.modId}]]
modId="neoforge"
type="required"
versionRange="[21.1,)"
ordering="NONE"
side="BOTH"

[[dependencies.${meta.modId}]]
modId="minecraft"
type="required"
versionRange="[${meta.minecraftVersion},)"
ordering="NONE"
side="BOTH"
`,
  });

  files.push({
    path: `src/main/java/${pkgPath}/${modClass}.java`,
    language: 'java',
    content: `package ${meta.packageName};

import ${meta.packageName}.registry.ModBlocks;
import ${meta.packageName}.registry.ModItems;
import ${meta.packageName}.registry.ModEntities;
import ${meta.packageName}.registry.ModMenus;
import net.minecraft.core.registries.Registries;
import net.minecraft.network.chat.Component;
import net.minecraft.world.item.CreativeModeTab;
import net.minecraft.world.item.ItemStack;
import net.neoforged.bus.api.IEventBus;
import net.neoforged.fml.common.Mod;
import net.neoforged.neoforge.registries.DeferredHolder;
import net.neoforged.neoforge.registries.DeferredRegister;

@Mod(${modClass}.MODID)
public class ${modClass} {
    public static final String MODID = "${meta.modId}";

    public static final DeferredRegister<CreativeModeTab> CREATIVE_TABS =
            DeferredRegister.create(Registries.CREATIVE_MODE_TAB, MODID);

    public static final DeferredHolder<CreativeModeTab, CreativeModeTab> MAIN_TAB =
            CREATIVE_TABS.register("main_tab", () -> CreativeModeTab.builder()
                    .title(Component.translatable("itemGroup." + MODID))
                    .icon(() -> new ItemStack(${
                      items[0]
                        ? `ModItems.${toConstName(items[0].registryName)}.get()`
                        : blocks[0]
                        ? `ModBlocks.${toConstName(blocks[0].registryName)}.get()`
                        : 'net.minecraft.world.item.Items.DIAMOND'
                    }))
                    .displayItems((params, output) -> {
${blocks.map((b) => `                        output.accept(ModBlocks.${toConstName(b.registryName)}.get());`).join('\n')}
${items.map((i) => `                        output.accept(ModItems.${toConstName(i.registryName)}.get());`).join('\n')}
                    })
                    .build());

    public ${modClass}(IEventBus modEventBus) {
        ModBlocks.BLOCKS.register(modEventBus);
        ModItems.ITEMS.register(modEventBus);
        ModEntities.ENTITIES.register(modEventBus);
        ModMenus.MENUS.register(modEventBus);
        CREATIVE_TABS.register(modEventBus);
    }
}
`,
  });

  const blockDefs = blocks
    .map((b) => {
      const cName = toConstName(b.registryName);
      const soundMap: Record<string, string> = {
        stone: 'SoundType.STONE',
        deepslate: 'SoundType.DEEPSLATE',
        wood: 'SoundType.WOOD',
        metal: 'SoundType.METAL',
        glass: 'SoundType.GLASS',
        amethyst: 'SoundType.AMETHYST',
        grass: 'SoundType.GRASS',
      };
      const blockClass =
        b.shape === 'slab'
          ? 'SlabBlock'
          : b.shape === 'pillar'
          ? 'RotatedPillarBlock'
          : b.shape === 'lantern'
          ? 'LanternBlock'
          : 'Block';
      const props = [
        `BlockBehaviour.Properties.of()`,
        `.strength(${b.hardness}f, ${b.blastResistance}f)`,
        `.sound(${soundMap[b.sound] || 'SoundType.STONE'})`,
        b.lightLevel > 0 ? `.lightLevel(state -> ${b.lightLevel})` : '',
        b.requiresTool ? `.requiresCorrectToolForDrops()` : '',
        b.transparent ? `.noOcclusion()` : '',
      ]
        .filter(Boolean)
        .join('');

      return `    public static final DeferredBlock<Block> ${cName} = registerBlock("${b.registryName}",
            () -> new ${blockClass}(${props}));`;
    })
    .join('\n\n');

  files.push({
    path: `src/main/java/${pkgPath}/registry/ModBlocks.java`,
    language: 'java',
    content: `package ${meta.packageName}.registry;

import ${meta.packageName}.${modClass};
import net.minecraft.world.item.BlockItem;
import net.minecraft.world.item.Item;
import net.minecraft.world.level.block.*;
import net.minecraft.world.level.block.state.BlockBehaviour;
import net.neoforged.neoforge.registries.DeferredBlock;
import net.neoforged.neoforge.registries.DeferredRegister;
import java.util.function.Supplier;

public class ModBlocks {
    public static final DeferredRegister.Blocks BLOCKS =
            DeferredRegister.createBlocks(${modClass}.MODID);

${blockDefs}

    private static <T extends Block> DeferredBlock<T> registerBlock(String name, Supplier<T> block) {
        DeferredBlock<T> registered = BLOCKS.register(name, block);
        ModItems.ITEMS.register(name, () -> new BlockItem(registered.get(), new Item.Properties()));
        return registered;
    }
}
`,
  });

  const itemDefs = items
    .map((it) => {
      const cName = toConstName(it.registryName);
      const rarity = `Rarity.${it.rarity.toUpperCase()}`;
      const props = [
        `new Item.Properties()`,
        `.stacksTo(${it.maxStackSize})`,
        `.rarity(${rarity})`,
        it.durability > 0 ? `.durability(${it.durability})` : '',
        it.category === 'food'
          ? `.food(new FoodProperties.Builder().nutrition(${it.nutrition}).saturationModifier(${it.saturation}f).build())`
          : '',
      ]
        .filter(Boolean)
        .join('');

      if (it.category === 'sword') {
        return `    public static final DeferredItem<Item> ${cName} = ITEMS.register("${it.registryName}",
            () -> new SwordItem(Tiers.DIAMOND, ${props}.attributes(SwordItem.createAttributes(Tiers.DIAMOND, ${Math.round(it.attackDamage - 4)}, ${(it.attackSpeed - 4).toFixed(1)}f))));`;
      }
      return `    public static final DeferredItem<Item> ${cName} = ITEMS.register("${it.registryName}",
            () -> new Item(${props}));`;
    })
    .join('\n\n');

  files.push({
    path: `src/main/java/${pkgPath}/registry/ModItems.java`,
    language: 'java',
    content: `package ${meta.packageName}.registry;

import ${meta.packageName}.${modClass};
import net.minecraft.world.food.FoodProperties;
import net.minecraft.world.item.*;
import net.neoforged.neoforge.registries.DeferredItem;
import net.neoforged.neoforge.registries.DeferredRegister;

public class ModItems {
    public static final DeferredRegister.Items ITEMS =
            DeferredRegister.createItems(${modClass}.MODID);

${itemDefs}
}
`,
  });

  const entityEntries = mobs
    .map((m) => {
      const cName = toConstName(m.registryName);
      const clsName = `${toPascalCase(m.registryName)}Entity`;
      const category = m.behavior === 'hostile' || m.behavior === 'boss' ? 'MobCategory.MONSTER' : 'MobCategory.CREATURE';
      const w = +((m.parts.body.width / 16) * m.scale).toFixed(2);
      const h = +(((m.parts.body.height + m.parts.legs.height + m.parts.head.height) / 16) * m.scale).toFixed(2);
      return `    public static final DeferredHolder<EntityType<?>, EntityType<${clsName}>> ${cName} =
            ENTITIES.register("${m.registryName}", () -> EntityType.Builder.of(${clsName}::new, ${category})
                    .sized(${Math.max(0.5, w)}f, ${Math.max(0.6, h)}f)
                    ${m.fireImmune ? '.fireImmune()' : ''}
                    .build("${m.registryName}"));`;
    })
    .join('\n\n');

  files.push({
    path: `src/main/java/${pkgPath}/registry/ModEntities.java`,
    language: 'java',
    content: `package ${meta.packageName}.registry;

import ${meta.packageName}.${modClass};
${mobs.map((m) => `import ${meta.packageName}.entity.${toPascalCase(m.registryName)}Entity;`).join('\n')}
import net.minecraft.core.registries.Registries;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.MobCategory;
import net.neoforged.neoforge.registries.DeferredHolder;
import net.neoforged.neoforge.registries.DeferredRegister;

public class ModEntities {
    public static final DeferredRegister<EntityType<?>> ENTITIES =
            DeferredRegister.create(Registries.ENTITY_TYPE, ${modClass}.MODID);

${entityEntries}
}
`,
  });

  for (const m of mobs) {
    const clsName = `${toPascalCase(m.registryName)}Entity`;
    const superCls = m.behavior === 'hostile' || m.behavior === 'boss' ? 'Monster' : 'PathfinderMob';
    files.push({
      path: `src/main/java/${pkgPath}/entity/${clsName}.java`,
      language: 'java',
      content: `package ${meta.packageName}.entity;

import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.PathfinderMob;
import net.minecraft.world.entity.ai.attributes.AttributeSupplier;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.entity.ai.goal.*;
import net.minecraft.world.entity.ai.goal.target.HurtByTargetGoal;
import net.minecraft.world.entity.ai.goal.target.NearestAttackableTargetGoal;
import net.minecraft.world.entity.monster.Monster;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.Level;

public class ${clsName} extends ${superCls} {
    public ${clsName}(EntityType<? extends ${superCls}> type, Level level) {
        super(type, level);
    }

    @Override
    protected void registerGoals() {
        this.goalSelector.addGoal(0, new FloatGoal(this));
        ${m.behavior !== 'passive' ? `this.goalSelector.addGoal(2, new MeleeAttackGoal(this, 1.15D, false));` : ''}
        this.goalSelector.addGoal(5, new WaterAvoidingRandomStrollGoal(this, 1.0D));
        this.goalSelector.addGoal(6, new LookAtPlayerGoal(this, Player.class, 8.0F));
        this.goalSelector.addGoal(7, new RandomLookAroundGoal(this));
        ${m.behavior === 'neutral' ? `this.targetSelector.addGoal(1, new HurtByTargetGoal(this));` : ''}
        ${m.behavior === 'hostile' || m.behavior === 'boss' ? `this.targetSelector.addGoal(1, new NearestAttackableTargetGoal<>(this, Player.class, true));` : ''}
    }

    public static AttributeSupplier.Builder createAttributes() {
        return ${superCls}.createMobAttributes()
                .add(Attributes.MAX_HEALTH, ${m.maxHealth}.0D)
                .add(Attributes.MOVEMENT_SPEED, ${m.movementSpeed}D)
                .add(Attributes.ATTACK_DAMAGE, ${m.attackDamage}.0D)
                .add(Attributes.ARMOR, ${m.armor}.0D)
                .add(Attributes.FOLLOW_RANGE, ${m.followRange}.0D);
    }
}
`,
    });
  }

  files.push({
    path: `src/main/java/${pkgPath}/registry/ModMenus.java`,
    language: 'java',
    content: `package ${meta.packageName}.registry;

import ${meta.packageName}.${modClass};
${screens.map((s) => `import ${meta.packageName}.screen.${toPascalCase(s.registryName)}Menu;`).join('\n')}
import net.minecraft.core.registries.Registries;
import net.minecraft.world.inventory.MenuType;
import net.neoforged.neoforge.common.extensions.IMenuTypeExtension;
import net.neoforged.neoforge.registries.DeferredHolder;
import net.neoforged.neoforge.registries.DeferredRegister;

public class ModMenus {
    public static final DeferredRegister<MenuType<?>> MENUS =
            DeferredRegister.create(Registries.MENU, ${modClass}.MODID);

${screens
  .map(
    (s) =>
      `    public static final DeferredHolder<MenuType<?>, MenuType<${toPascalCase(s.registryName)}Menu>> ${toConstName(s.registryName)} =
            MENUS.register("${s.registryName}", () -> IMenuTypeExtension.create(${toPascalCase(s.registryName)}Menu::new));`
  )
  .join('\n\n')}
}
`,
  });

  for (const sc of screens) {
    const clsBase = toPascalCase(sc.registryName);
    const slotWidgets = sc.widgets.filter((w) => w.type === 'slot');
    const buttonWidgets = sc.widgets.filter((w) => w.type === 'button');
    const invWidget = sc.widgets.find((w) => w.type === 'player_inventory');

    files.push({
      path: `src/main/java/${pkgPath}/screen/${clsBase}Menu.java`,
      language: 'java',
      content: `package ${meta.packageName}.screen;

import ${meta.packageName}.registry.ModMenus;
import net.minecraft.network.FriendlyByteBuf;
import net.minecraft.world.Container;
import net.minecraft.world.SimpleContainer;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.Slot;
import net.minecraft.world.item.ItemStack;

public class ${clsBase}Menu extends AbstractContainerMenu {
    private final Container container;

    public ${clsBase}Menu(int containerId, Inventory playerInv, FriendlyByteBuf extraData) {
        this(containerId, playerInv, new SimpleContainer(${Math.max(1, slotWidgets.length)}));
    }

    public ${clsBase}Menu(int containerId, Inventory playerInv, Container container) {
        super(ModMenus.${toConstName(sc.registryName)}.get(), containerId);
        this.container = container;

${slotWidgets
  .map((w, idx) => `        this.addSlot(new Slot(container, ${idx}, ${w.x + 1}, ${w.y + 1})); // ${w.label} (${w.slotRole})`)
  .join('\n')}
${
  invWidget
    ? `
        for (int row = 0; row < 3; ++row) {
            for (int col = 0; col < 9; ++col) {
                this.addSlot(new Slot(playerInv, col + row * 9 + 9, ${invWidget.x + 1} + col * 18, ${invWidget.y + 1} + row * 18));
            }
        }
        for (int col = 0; col < 9; ++col) {
            this.addSlot(new Slot(playerInv, col, ${invWidget.x + 1} + col * 18, ${invWidget.y + 59}));
        }`
    : ''
}
    }

    @Override
    public ItemStack quickMoveStack(Player player, int index) {
        return ItemStack.EMPTY;
    }

    @Override
    public boolean stillValid(Player player) {
        return this.container.stillValid(player);
    }
}
`,
    });

    files.push({
      path: `src/main/java/${pkgPath}/screen/${clsBase}Screen.java`,
      language: 'java',
      content: `package ${meta.packageName}.screen;

import ${meta.packageName}.${modClass};
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.inventory.AbstractContainerScreen;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.entity.player.Inventory;

public class ${clsBase}Screen extends AbstractContainerScreen<${clsBase}Menu> {
    private static final ResourceLocation TEXTURE =
            ResourceLocation.fromNamespaceAndPath(${modClass}.MODID, "textures/gui/${sc.registryName}.png");

    public ${clsBase}Screen(${clsBase}Menu menu, Inventory playerInv, Component title) {
        super(menu, playerInv, title);
        this.imageWidth = ${sc.width};
        this.imageHeight = ${sc.height};
    }

    @Override
    protected void init() {
        super.init();
${buttonWidgets
  .map(
    (b) => `        this.addRenderableWidget(Button.builder(Component.literal("${b.label}"), btn -> {
            // Handle "${b.action || 'craft'}" packet action
        }).bounds(this.leftPos + ${b.x}, this.topPos + ${b.y}, ${b.width}, ${b.height}).build());`
  )
  .join('\n')}
    }

    @Override
    protected void renderBg(GuiGraphics graphics, float partialTick, int mouseX, int mouseY) {
        graphics.blit(TEXTURE, this.leftPos, this.topPos, 0, 0, this.imageWidth, this.imageHeight);
    }

    @Override
    public void render(GuiGraphics graphics, int mouseX, int mouseY, float partialTick) {
        super.render(graphics, mouseX, mouseY, partialTick);
        this.renderTooltip(graphics, mouseX, mouseY);
    }
}
`,
    });
  }

  if ((project.effects || []).length > 0) {
    files.push(buildNeoforgeCombatVfxFile(project));
  }

  return files;
}

function generateFabricFiles(project: ModProject): GeneratedFile[] {
  const { meta, blocks, items, mobs, screens } = project;
  const modClass = toPascalCase(meta.modName);
  const pkgPath = meta.packageName.replace(/\./g, '/');
  const files: GeneratedFile[] = [];

  files.push({
    path: 'gradle.properties',
    language: 'properties',
    content: `org.gradle.jvmargs=-Xmx2G
minecraft_version=${meta.minecraftVersion}
yarn_mappings=${meta.minecraftVersion}+build.3
loader_version=0.16.9
fabric_version=0.107.0+${meta.minecraftVersion}
mod_version=${meta.version}
maven_group=${meta.packageName}
archives_base_name=${meta.modId}
`,
  });

  files.push({
    path: 'settings.gradle',
    language: 'gradle',
    content: `pluginManagement {
    repositories {
        maven { name = 'Fabric'; url = 'https://maven.fabricmc.net/' }
        mavenCentral()
        gradlePluginPortal()
    }
}
rootProject.name = '${meta.modId}'
`,
  });

  files.push({
    path: 'build.gradle',
    language: 'gradle',
    content: `plugins {
    id 'fabric-loom' version '1.8-SNAPSHOT'
    id 'maven-publish'
}

version = project.mod_version
group = project.maven_group

dependencies {
    minecraft "com.mojang:minecraft:\${project.minecraft_version}"
    mappings "net.fabricmc:yarn:\${project.yarn_mappings}:v2"
    modImplementation "net.fabricmc:fabric-loader:\${project.loader_version}"
    modImplementation "net.fabricmc.fabric-api:fabric-api:\${project.fabric_version}"
}

java {
    withSourcesJar()
    sourceCompatibility = JavaVersion.VERSION_21
    targetCompatibility = JavaVersion.VERSION_21
}
`,
  });

  files.push({
    path: 'src/main/resources/fabric.mod.json',
    language: 'json',
    content: JSON.stringify(
      {
        schemaVersion: 1,
        id: meta.modId,
        version: meta.version,
        name: meta.modName,
        description: meta.description,
        authors: [meta.author],
        license: meta.license,
        environment: '*',
        entrypoints: {
          main: [`${meta.packageName}.${modClass}`],
          client: [`${meta.packageName}.${modClass}Client`],
        },
        depends: {
          fabricloader: '>=0.16.0',
          minecraft: `~${meta.minecraftVersion}`,
          java: '>=21',
          'fabric-api': '*',
        },
      },
      null,
      2
    ),
  });

  files.push({
    path: `src/main/java/${pkgPath}/${modClass}.java`,
    language: 'java',
    content: `package ${meta.packageName};

import ${meta.packageName}.registry.ModBlocks;
import ${meta.packageName}.registry.ModItems;
import ${meta.packageName}.registry.ModEntities;
import net.fabricmc.api.ModInitializer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

public class ${modClass} implements ModInitializer {
    public static final String MOD_ID = "${meta.modId}";
    public static final Logger LOGGER = LoggerFactory.getLogger(MOD_ID);

    @Override
    public void onInitialize() {
        ModBlocks.registerBlocks();
        ModItems.registerItems();
        ModEntities.registerEntities();
        LOGGER.info("Initialized ${meta.modName} for Fabric!");
    }
}
`,
  });

  files.push({
    path: `src/main/java/${pkgPath}/${modClass}Client.java`,
    language: 'java',
    content: `package ${meta.packageName};

import net.fabricmc.api.ClientModInitializer;

public class ${modClass}Client implements ClientModInitializer {
    @Override
    public void onInitializeClient() {
        // Register custom entity renderers and HandledScreens here
    }
}
`,
  });

  files.push({
    path: `src/main/java/${pkgPath}/registry/ModBlocks.java`,
    language: 'java',
    content: `package ${meta.packageName}.registry;

import ${meta.packageName}.${modClass};
import net.minecraft.block.*;
import net.minecraft.item.BlockItem;
import net.minecraft.item.Item;
import net.minecraft.registry.Registries;
import net.minecraft.registry.Registry;
import net.minecraft.sound.BlockSoundGroup;
import net.minecraft.util.Identifier;

public class ModBlocks {
${blocks
  .map((b) => {
    const cName = toConstName(b.registryName);
    const cls =
      b.shape === 'slab'
        ? 'SlabBlock'
        : b.shape === 'pillar'
        ? 'PillarBlock'
        : b.shape === 'lantern'
        ? 'LanternBlock'
        : 'Block';
    return `    public static final Block ${cName} = registerBlock("${b.registryName}",
            new ${cls}(AbstractBlock.Settings.create().strength(${b.hardness}f, ${b.blastResistance}f)${
      b.lightLevel > 0 ? `.luminance(state -> ${b.lightLevel})` : ''
    }${b.requiresTool ? '.requiresTool()' : ''}${b.transparent ? '.nonOpaque()' : ''}.sounds(BlockSoundGroup.STONE)));`;
  })
  .join('\n\n')}

    private static Block registerBlock(String name, Block block) {
        Registry.register(Registries.ITEM, Identifier.of(${modClass}.MOD_ID, name),
                new BlockItem(block, new Item.Settings()));
        return Registry.register(Registries.BLOCK, Identifier.of(${modClass}.MOD_ID, name), block);
    }

    public static void registerBlocks() {}
}
`,
  });

  files.push({
    path: `src/main/java/${pkgPath}/registry/ModItems.java`,
    language: 'java',
    content: `package ${meta.packageName}.registry;

import ${meta.packageName}.${modClass};
import net.minecraft.component.type.FoodComponent;
import net.minecraft.item.Item;
import net.minecraft.item.SwordItem;
import net.minecraft.item.ToolMaterials;
import net.minecraft.registry.Registries;
import net.minecraft.registry.Registry;
import net.minecraft.util.Identifier;
import net.minecraft.util.Rarity;

public class ModItems {
${items
  .map((it) => {
    const cName = toConstName(it.registryName);
    const settings = `new Item.Settings().maxCount(${it.maxStackSize}).rarity(Rarity.${it.rarity.toUpperCase()})${
      it.durability > 0 ? `.maxDamage(${it.durability})` : ''
    }${
      it.category === 'food'
        ? `.food(new FoodComponent.Builder().nutrition(${it.nutrition}).saturationModifier(${it.saturation}f).build())`
        : ''
    }`;
    if (it.category === 'sword') {
      return `    public static final Item ${cName} = registerItem("${it.registryName}",
            new SwordItem(ToolMaterials.DIAMOND, ${settings}));`;
    }
    return `    public static final Item ${cName} = registerItem("${it.registryName}",
            new Item(${settings}));`;
  })
  .join('\n\n')}

    private static Item registerItem(String name, Item item) {
        return Registry.register(Registries.ITEM, Identifier.of(${modClass}.MOD_ID, name), item);
    }

    public static void registerItems() {}
}
`,
  });

  files.push({
    path: `src/main/java/${pkgPath}/registry/ModEntities.java`,
    language: 'java',
    content: `package ${meta.packageName}.registry;

import ${meta.packageName}.${modClass};
${mobs.map((m) => `import ${meta.packageName}.entity.${toPascalCase(m.registryName)}Entity;`).join('\n')}
import net.fabricmc.fabric.api.object.builder.v1.entity.FabricDefaultAttributeRegistry;
import net.minecraft.entity.EntityType;
import net.minecraft.entity.SpawnGroup;
import net.minecraft.registry.Registries;
import net.minecraft.registry.Registry;
import net.minecraft.util.Identifier;

public class ModEntities {
${mobs
  .map((m) => {
    const cName = toConstName(m.registryName);
    const clsName = `${toPascalCase(m.registryName)}Entity`;
    const grp = m.behavior === 'hostile' || m.behavior === 'boss' ? 'SpawnGroup.MONSTER' : 'SpawnGroup.CREATURE';
    return `    public static final EntityType<${clsName}> ${cName} = Registry.register(
            Registries.ENTITY_TYPE,
            Identifier.of(${modClass}.MOD_ID, "${m.registryName}"),
            EntityType.Builder.create(${clsName}::new, ${grp}).dimensions(0.9f, 1.8f).build());`;
  })
  .join('\n\n')}

    public static void registerEntities() {
${mobs
  .map(
    (m) =>
      `        FabricDefaultAttributeRegistry.register(${toConstName(m.registryName)}, ${toPascalCase(m.registryName)}Entity.createAttributes());`
  )
  .join('\n')}
    }
}
`,
  });

  for (const m of mobs) {
    const clsName = `${toPascalCase(m.registryName)}Entity`;
    const superCls = m.behavior === 'hostile' || m.behavior === 'boss' ? 'HostileEntity' : 'PathAwareEntity';
    files.push({
      path: `src/main/java/${pkgPath}/entity/${clsName}.java`,
      language: 'java',
      content: `package ${meta.packageName}.entity;

import net.minecraft.entity.EntityType;
import net.minecraft.entity.attribute.DefaultAttributeContainer;
import net.minecraft.entity.attribute.EntityAttributes;
import net.minecraft.entity.mob.HostileEntity;
import net.minecraft.entity.mob.PathAwareEntity;
import net.minecraft.world.World;

public class ${clsName} extends ${superCls} {
    public ${clsName}(EntityType<? extends ${superCls}> type, World world) {
        super(type, world);
    }

    public static DefaultAttributeContainer.Builder createAttributes() {
        return ${superCls}.createMobAttributes()
                .add(EntityAttributes.GENERIC_MAX_HEALTH, ${m.maxHealth}.0)
                .add(EntityAttributes.GENERIC_MOVEMENT_SPEED, ${m.movementSpeed})
                .add(EntityAttributes.GENERIC_ATTACK_DAMAGE, ${m.attackDamage}.0)
                .add(EntityAttributes.GENERIC_ARMOR, ${m.armor}.0)
                .add(EntityAttributes.GENERIC_FOLLOW_RANGE, ${m.followRange}.0);
    }
}
`,
    });
  }

  for (const sc of screens) {
    const clsBase = toPascalCase(sc.registryName);
    const slotWidgets = sc.widgets.filter((w) => w.type === 'slot');
    files.push({
      path: `src/main/java/${pkgPath}/screen/${clsBase}Screen.java`,
      language: 'java',
      content: `package ${meta.packageName}.screen;

import ${meta.packageName}.${modClass};
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.ingame.HandledScreen;
import net.minecraft.entity.player.PlayerInventory;
import net.minecraft.screen.ScreenHandler;
import net.minecraft.text.Text;
import net.minecraft.util.Identifier;

public class ${clsBase}Screen extends HandledScreen<ScreenHandler> {
    private static final Identifier TEXTURE =
            Identifier.of(${modClass}.MOD_ID, "textures/gui/${sc.registryName}.png");

    // Layout generated from Blockforge Studio (${slotWidgets.length} custom slots, ${sc.width}x${sc.height}px)
    public ${clsBase}Screen(ScreenHandler handler, PlayerInventory inventory, Text title) {
        super(handler, inventory, title);
        this.backgroundWidth = ${sc.width};
        this.backgroundHeight = ${sc.height};
    }

    @Override
    protected void drawBackground(DrawContext context, float delta, int mouseX, int mouseY) {
        context.drawTexture(TEXTURE, this.x, this.y, 0, 0, this.backgroundWidth, this.backgroundHeight);
    }
}
`,
    });
  }

  if ((project.effects || []).length > 0) {
    files.push(buildFabricCombatVfxFile(project));
  }

  return files;
}

export function generateModSourceFiles(project: ModProject): GeneratedFile[] {
  const { meta, blocks, items, mobs, screens } = project;
  const loaderFiles =
    meta.loader === 'neoforge'
      ? generateNeoforgeFiles(project)
      : generateFabricFiles(project);

  const resourceFiles: GeneratedFile[] = [];
  const modId = meta.modId;

  const lang: Record<string, string> = {
    [`itemGroup.${modId}`]: meta.modName,
  };
  blocks.forEach((b) => {
    lang[`block.${modId}.${b.registryName}`] = b.name;
  });
  items.forEach((i) => {
    lang[`item.${modId}.${i.registryName}`] = i.name;
  });
  mobs.forEach((m) => {
    lang[`entity.${modId}.${m.registryName}`] = m.name;
  });
  screens.forEach((s) => {
    lang[`container.${modId}.${s.registryName}`] = s.name;
  });
  (project.effects || []).forEach((fx) => {
    lang[`vfx.${modId}.${fx.registryName}`] = fx.name;
  });

  resourceFiles.push({
    path: `src/main/resources/assets/${modId}/lang/en_us.json`,
    language: 'json',
    content: JSON.stringify(lang, null, 2),
  });

  for (const b of blocks) {
    resourceFiles.push({
      path: `src/main/resources/assets/${modId}/blockstates/${b.registryName}.json`,
      language: 'json',
      content: JSON.stringify(
        { variants: { '': { model: `${modId}:block/${b.registryName}` } } },
        null,
        2
      ),
    });

    const blockModel = b.multiFaceTextures
      ? {
          parent: 'minecraft:block/cube_bottom_top',
          textures: {
            top: `${modId}:block/${b.registryName}_top`,
            side: `${modId}:block/${b.registryName}_side`,
            bottom: `${modId}:block/${b.registryName}_bottom`,
          },
        }
      : {
          parent: 'minecraft:block/cube_all',
          textures: { all: `${modId}:block/${b.registryName}` },
        };

    resourceFiles.push({
      path: `src/main/resources/assets/${modId}/models/block/${b.registryName}.json`,
      language: 'json',
      content: JSON.stringify(blockModel, null, 2),
    });

    resourceFiles.push({
      path: `src/main/resources/assets/${modId}/models/item/${b.registryName}.json`,
      language: 'json',
      content: JSON.stringify({ parent: `${modId}:block/${b.registryName}` }, null, 2),
    });

    resourceFiles.push({
      path: `src/main/resources/data/${modId}/loot_table/blocks/${b.registryName}.json`,
      language: 'json',
      content: buildBlockLootTable(modId, b),
    });

    if (b.recipe.enabled) {
      const rJson = buildRecipeJson(modId, b.registryName, b.recipe.grid, b.recipe.outputCount);
      if (rJson) {
        resourceFiles.push({
          path: `src/main/resources/data/${modId}/recipe/${b.registryName}.json`,
          language: 'json',
          content: rJson,
        });
      }
    }
  }

  for (const it of items) {
    const parent =
      it.category === 'sword' || it.category === 'tool'
        ? 'minecraft:item/handheld'
        : 'minecraft:item/generated';
    resourceFiles.push({
      path: `src/main/resources/assets/${modId}/models/item/${it.registryName}.json`,
      language: 'json',
      content: JSON.stringify(
        { parent, textures: { layer0: `${modId}:item/${it.registryName}` } },
        null,
        2
      ),
    });

    if (it.recipe.enabled) {
      const rJson = buildRecipeJson(modId, it.registryName, it.recipe.grid, it.recipe.outputCount);
      if (rJson) {
        resourceFiles.push({
          path: `src/main/resources/data/${modId}/recipe/${it.registryName}.json`,
          language: 'json',
          content: rJson,
        });
      }
    }
  }

  for (const m of mobs) {
    resourceFiles.push({
      path: `src/main/resources/data/${modId}/loot_table/entities/${m.registryName}.json`,
      language: 'json',
      content: buildMobLootTable(m),
    });
  }

  for (const fx of project.effects || []) {
    resourceFiles.push({
      path: `src/main/resources/assets/${modId}/particles/${fx.registryName}.json`,
      language: 'json',
      content: JSON.stringify(
        {
          textures: [
            `${modId}:${fx.registryName}_spark`,
            `${modId}:${fx.registryName}_slash`,
          ],
        },
        null,
        2
      ),
    });
  }

  resourceFiles.push({
    path: 'README.md',
    language: 'markdown',
    content: `# ${meta.modName} (${meta.loader === 'neoforge' ? 'NeoForge' : 'Fabric'} ${meta.minecraftVersion})

Generated with Blockforge Studio.

## Build & Run
1. Install JDK 21 and Gradle 8.10+.
2. Run \`gradle build\` inside this folder.
3. Copy the JAR from \`build/libs/\` into your Minecraft \`mods/\` folder.
`,
  });

  return [...loaderFiles, ...resourceFiles];
}

export function generateModBinaryFiles(project: ModProject): GeneratedBinaryFile[] {
  const files: GeneratedBinaryFile[] = [];
  const modId = project.meta.modId;

  for (const b of project.blocks) {
    if (b.multiFaceTextures) {
      files.push({
        path: `src/main/resources/assets/${modId}/textures/block/${b.registryName}_top.png`,
        bytes: encodePixelGridToPng(b.textures.top, 1),
      });
      files.push({
        path: `src/main/resources/assets/${modId}/textures/block/${b.registryName}_side.png`,
        bytes: encodePixelGridToPng(b.textures.side, 1),
      });
      files.push({
        path: `src/main/resources/assets/${modId}/textures/block/${b.registryName}_bottom.png`,
        bytes: encodePixelGridToPng(b.textures.bottom, 1),
      });
    } else {
      files.push({
        path: `src/main/resources/assets/${modId}/textures/block/${b.registryName}.png`,
        bytes: encodePixelGridToPng(b.textures.all, 1),
      });
    }
  }

  for (const it of project.items) {
    files.push({
      path: `src/main/resources/assets/${modId}/textures/item/${it.registryName}.png`,
      bytes: encodePixelGridToPng(it.texture, 1),
    });
  }

  for (const m of project.mobs) {
    files.push({
      path: `src/main/resources/assets/${modId}/textures/entity/${m.registryName}.png`,
      bytes: encodePixelGridToPng(m.headFaceTexture, 2),
    });
  }

  for (const sc of project.screens) {
    files.push({
      path: `src/main/resources/assets/${modId}/textures/gui/${sc.registryName}.png`,
      bytes: encodeGuiBackgroundToPng(sc),
    });
  }

  for (const sk of project.skins || []) {
    const safeSkin = sk.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'custom_skin';
    files.push({
      path: `src/main/resources/assets/${modId}/textures/skins/${safeSkin}.png`,
      bytes: encodeSkinToPngBytes(sk.pixels),
    });
  }

  for (const fx of project.effects || []) {
    files.push({
      path: `src/main/resources/assets/${modId}/textures/particle/${fx.registryName}_spark.png`,
      bytes: encodeEffectParticleToPng(fx.particleColor, fx.impactColor, fx.particleShape),
    });
    files.push({
      path: `src/main/resources/assets/${modId}/textures/particle/${fx.registryName}_slash.png`,
      bytes: encodeEffectSlashToPng(fx.trailColorStart, fx.trailColorEnd),
    });
  }

  return files;
}
