import React, { useState } from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import {
  CustomMob,
  MobArchetype,
  MobBehavior,
  MobPartKey,
  MobPattern,
  ModProject,
} from '../types/mod';
import { generateMobFaceTexture, sanitizeRegistryName } from '../data/presets';
import { PixelEditor } from './PixelEditor';
import { PixelThumb } from './PixelThumb';
import { StudioViewport3D } from './StudioViewport3D';

const BIOMES = [
  'plains',
  'forest',
  'dark_forest',
  'taiga',
  'desert',
  'swamp',
  'lush_caves',
  'dripstone_caves',
  'deep_dark',
  'stony_peaks',
  'nether_wastes',
  'end_highlands',
];

const PART_LABELS: Record<MobPartKey, string> = {
  head: 'Head',
  body: 'Torso / Shell',
  arms: 'Arms / Wings',
  legs: 'Legs / Tail',
  accent: 'Core / Trim',
};

interface MobDesignerProps {
  project: ModProject;
  selectedId: string;
  onSelect: (id: string) => void;
  onUpdate: (mob: CustomMob) => void;
  onAdd: () => void;
  onDuplicate: (mob: CustomMob) => void;
  onDelete: (id: string) => void;
}

export const MobDesigner: React.FC<MobDesignerProps> = ({
  project,
  selectedId,
  onSelect,
  onUpdate,
  onAdd,
  onDuplicate,
  onDelete,
}) => {
  const [selectedPart, setSelectedPart] = useState<MobPartKey>('body');
  const [centerMode, setCenterMode] = useState<'sculpt' | 'face'>('sculpt');
  const [inspectorTab, setInspectorTab] = useState<'stats' | 'spawning'>('stats');

  const mob = project.mobs.find((m) => m.id === selectedId) || project.mobs[0];

  if (!mob) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
        <p className="text-base font-medium text-slate-200 mb-2">No custom mobs yet</p>
        <p className="text-sm text-slate-400 mb-4 max-w-sm">
          Sculpt articulated 3D Minecraft entities with custom rigs, AI goals, spawn eggs, and loot tables.
        </p>
        <button
          type="button"
          onClick={onAdd}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Create First Mob</span>
        </button>
      </div>
    );
  }

  const partConfig = mob.parts[selectedPart];

  const updatePart = (patch: Partial<typeof partConfig>) => {
    onUpdate({
      ...mob,
      parts: {
        ...mob.parts,
        [selectedPart]: { ...partConfig, ...patch },
      },
    });
  };

  const toggleBiome = (biome: string) => {
    const exists = mob.spawnBiomes.includes(biome);
    onUpdate({
      ...mob,
      spawnBiomes: exists
        ? mob.spawnBiomes.filter((b) => b !== biome)
        : [...mob.spawnBiomes, biome],
    });
  };

  return (
    <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[248px_minmax(0,1fr)_328px] divide-y lg:divide-y-0 lg:divide-x divide-[#222733]">
      {/* Left Mob List */}
      <aside className="flex flex-col min-h-0 bg-[#14171F]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#222733]">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="font-semibold text-slate-200">Mobs</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{project.mobs.length}</span>
          </div>
          <button
            type="button"
            onClick={onAdd}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {project.mobs.map((m) => {
            const active = m.id === mob.id;
            return (
              <div
                key={m.id}
                onClick={() => onSelect(m.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && onSelect(m.id)}
                className={`group flex items-center gap-2.5 px-2.5 py-2 rounded-lg cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#1F2532] text-slate-100 border border-[#323B4E]'
                    : 'text-slate-300 hover:bg-[#191D27] border border-transparent'
                }`}
              >
                <PixelThumb
                  grid={m.headFaceTexture}
                  size={30}
                  className="border border-white/10 bg-[#0F1116]"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium truncate">{m.name}</p>
                  <p className="text-[11px] font-mono text-slate-500 truncate capitalize">
                    {m.archetype} · {m.maxHealth} HP
                  </p>
                </div>
                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDuplicate(m);
                    }}
                    title="Duplicate mob"
                    className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-[#2A3142]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {project.mobs.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(m.id);
                      }}
                      title="Delete mob"
                      className="p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-[#2A3142]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </aside>

      {/* Center Stage: Live 3D Articulated Mob Viewport + Part Sculptor / Face Painter */}
      <section className="flex flex-col min-h-0 overflow-y-auto p-4 gap-4 bg-[#101319]">
        <div className="h-[320px] xl:h-[360px] shrink-0">
          <StudioViewport3D
            mode="mob"
            mob={mob}
            selectedMobPart={centerMode === 'sculpt' ? selectedPart : undefined}
          />
        </div>

        <div className="rounded-xl border border-[#232834] bg-[#161922] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#232834]">
            <div className="flex items-center gap-1 bg-[#11141B] p-1 rounded-lg border border-[#232834]">
              {(['golem', 'biped', 'quadruped', 'flying', 'slime'] as MobArchetype[]).map((arch) => (
                <button
                  key={arch}
                  type="button"
                  onClick={() =>
                    onUpdate({
                      ...mob,
                      archetype: arch,
                      canFly: arch === 'flying',
                    })
                  }
                  className={`px-2.5 py-1 rounded text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                    mob.archetype === arch
                      ? 'bg-[#252B3A] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {arch}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 bg-[#11141B] p-1 rounded-lg border border-[#232834]">
              <button
                type="button"
                onClick={() => setCenterMode('sculpt')}
                className={`px-3 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  centerMode === 'sculpt'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Body Parts
              </button>
              <button
                type="button"
                onClick={() => setCenterMode('face')}
                className={`px-3 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  centerMode === 'face'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Paint Head Face
              </button>
            </div>
          </div>

          {centerMode === 'sculpt' ? (
            <div className="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-4">
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-slate-400 mb-2">Model Bones</p>
                {(Object.keys(PART_LABELS) as MobPartKey[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedPart(key)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                      selectedPart === key
                        ? 'bg-[#222838] text-white border border-emerald-500/50'
                        : 'bg-[#12151C] text-slate-400 hover:text-slate-200 border border-[#222733]'
                    }`}
                  >
                    <span>{PART_LABELS[key]}</span>
                    <span
                      className="w-3.5 h-3.5 rounded-sm border border-white/20"
                      style={{ backgroundColor: mob.parts[key].color }}
                    />
                  </button>
                ))}
              </div>

              <div className="space-y-4 bg-[#12151C] border border-[#222733] rounded-lg p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-200">
                    {PART_LABELS[selectedPart]} Geometry & Finish
                  </span>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                    {partConfig.width}×{partConfig.height}×{partConfig.depth} px
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  {(['width', 'height', 'depth'] as const).map((dim) => (
                    <div key={dim}>
                      <div className="flex justify-between text-[11px] mb-1">
                        <span className="text-slate-400 capitalize">{dim}</span>
                        <span className="font-mono text-slate-200 tabular-nums">
                          {partConfig[dim]}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={2}
                        max={22}
                        step={1}
                        value={partConfig[dim]}
                        onChange={(e) => updatePart({ [dim]: Number(e.target.value) })}
                        className="w-full accent-emerald-500"
                      />
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#202532]">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Part Base Color</label>
                    <label className="flex items-center gap-2 bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 cursor-pointer">
                      <span
                        className="w-5 h-5 rounded border border-white/20 shrink-0"
                        style={{ backgroundColor: partConfig.color }}
                      />
                      <span className="font-mono text-xs text-slate-200 uppercase">
                        {partConfig.color}
                      </span>
                      <input
                        type="color"
                        value={partConfig.color}
                        onChange={(e) => updatePart({ color: e.target.value })}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Surface Pattern</label>
                    <select
                      value={partConfig.pattern}
                      onChange={(e) => updatePart({ pattern: e.target.value as MobPattern })}
                      className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs text-slate-200 capitalize"
                    >
                      {(['solid', 'noise', 'cracked', 'crystal', 'scales'] as MobPattern[]).map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#202532]">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-400">Overall Scale</span>
                    <input
                      type="range"
                      min={0.5}
                      max={1.8}
                      step={0.05}
                      value={mob.scale}
                      onChange={(e) => onUpdate({ ...mob, scale: Number(e.target.value) })}
                      className="w-28 accent-emerald-500"
                    />
                    <span className="font-mono text-xs text-slate-200 tabular-nums">
                      {mob.scale.toFixed(2)}x
                    </span>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mob.eyeGlow}
                      onChange={(e) => onUpdate({ ...mob, eyeGlow: e.target.checked })}
                      className="accent-emerald-500 rounded"
                    />
                    <span>Emissive Eyes</span>
                  </label>
                </div>
              </div>
            </div>
          ) : (
            <PixelEditor
              grid={mob.headFaceTexture}
              onChange={(headFaceTexture) => onUpdate({ ...mob, headFaceTexture })}
              title="16×16 Mob Head Front Face"
              allowTransparent={false}
              quickGenerators={[
                {
                  label: 'Golem Face',
                  onClick: () =>
                    onUpdate({
                      ...mob,
                      headFaceTexture: generateMobFaceTexture(mob.parts.head.color, mob.eyeColor, 'golem'),
                    }),
                },
                {
                  label: 'Visor Sentinel',
                  onClick: () =>
                    onUpdate({
                      ...mob,
                      headFaceTexture: generateMobFaceTexture(mob.parts.head.color, mob.eyeColor, 'sentinel'),
                    }),
                },
                {
                  label: 'Classic Biped',
                  onClick: () =>
                    onUpdate({
                      ...mob,
                      headFaceTexture: generateMobFaceTexture(mob.parts.head.color, mob.eyeColor, 'biped'),
                    }),
                },
              ]}
            />
          )}
        </div>
      </section>

      {/* Right Mob Stats & AI Inspector */}
      <aside className="flex flex-col min-h-0 bg-[#14171F]">
        <div className="flex items-center gap-1 p-2 border-b border-[#222733]">
          <button
            type="button"
            onClick={() => setInspectorTab('stats')}
            className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-colors ${
              inspectorTab === 'stats'
                ? 'bg-[#212634] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Attributes & AI
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab('spawning')}
            className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-colors ${
              inspectorTab === 'spawning'
                ? 'bg-[#212634] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Spawning & Drops
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {inspectorTab === 'stats' ? (
            <>
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">Mob Name</label>
                  <input
                    type="text"
                    value={mob.name}
                    onChange={(e) =>
                      onUpdate({
                        ...mob,
                        name: e.target.value,
                        registryName: sanitizeRegistryName(e.target.value),
                      })
                    }
                    className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-3 py-1.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">Entity ID</label>
                  <div className="flex items-center bg-[#0F1218] border border-[#282E3C] rounded-lg overflow-hidden">
                    <span className="px-2.5 py-1.5 text-xs font-mono text-slate-500 bg-[#181C26] border-r border-[#282E3C] shrink-0">
                      {project.meta.modId}:
                    </span>
                    <input
                      type="text"
                      value={mob.registryName}
                      onChange={(e) =>
                        onUpdate({ ...mob, registryName: sanitizeRegistryName(e.target.value) })
                      }
                      className="w-full bg-transparent px-2.5 py-1.5 text-xs font-mono text-slate-200 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    AI Behavior Temperament
                  </label>
                  <div className="grid grid-cols-4 gap-1 bg-[#0F1218] p-1 rounded-lg border border-[#282E3C]">
                    {(['passive', 'neutral', 'hostile', 'boss'] as MobBehavior[]).map((beh) => (
                      <button
                        key={beh}
                        type="button"
                        onClick={() => onUpdate({ ...mob, behavior: beh })}
                        className={`py-1 rounded text-[11px] font-medium capitalize transition-colors ${
                          mob.behavior === beh
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {beh}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-[#222733] space-y-3">
                {[
                  { key: 'maxHealth' as const, label: 'Max Health (HP)', min: 4, max: 300, step: 2 },
                  { key: 'attackDamage' as const, label: 'Attack Damage', min: 0, max: 35, step: 1 },
                  { key: 'armor' as const, label: 'Armor Points', min: 0, max: 20, step: 1 },
                  { key: 'followRange' as const, label: 'Follow Range (Blocks)', min: 8, max: 64, step: 2 },
                ].map((stat) => (
                  <div key={stat.key}>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-slate-400">{stat.label}</span>
                      <span className="font-mono text-slate-200 tabular-nums">{mob[stat.key]}</span>
                    </div>
                    <input
                      type="range"
                      min={stat.min}
                      max={stat.max}
                      step={stat.step}
                      value={mob[stat.key]}
                      onChange={(e) => onUpdate({ ...mob, [stat.key]: Number(e.target.value) })}
                      className="w-full accent-emerald-500"
                    />
                  </div>
                ))}

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-400">Movement Speed</span>
                    <span className="font-mono text-slate-200 tabular-nums">
                      {mob.movementSpeed.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.12}
                    max={0.65}
                    step={0.02}
                    value={mob.movementSpeed}
                    onChange={(e) => onUpdate({ ...mob, movementSpeed: Number(e.target.value) })}
                    className="w-full accent-emerald-500"
                  />
                </div>

                <div className="space-y-2 pt-1">
                  <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                    <span>Fire & Lava Immune</span>
                    <input
                      type="checkbox"
                      checked={mob.fireImmune}
                      onChange={(e) => onUpdate({ ...mob, fireImmune: e.target.checked })}
                      className="accent-emerald-500 w-4 h-4 rounded"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                    <span>Flying Navigation AI</span>
                    <input
                      type="checkbox"
                      checked={mob.canFly}
                      onChange={(e) => onUpdate({ ...mob, canFly: e.target.checked })}
                      className="accent-emerald-500 w-4 h-4 rounded"
                    />
                  </label>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              {/* Authentic Minecraft Spawn Egg Designer */}
              <div className="flex items-center gap-3 p-3 rounded-lg bg-[#10131A] border border-[#232834]">
                <svg viewBox="0 0 16 16" className="w-11 h-11 shrink-0 pixelated">
                  <path
                    d="M6 2h4v1h2v2h1v3h1v4h-1v2h-2v1H5v-1H3v-2H2V8h1V5h1V3h2V2z"
                    fill={mob.spawnEggPrimary}
                  />
                  <rect x="5" y="4" width="2" height="2" fill={mob.spawnEggSecondary} />
                  <rect x="9" y="5" width="2" height="3" fill={mob.spawnEggSecondary} />
                  <rect x="4" y="9" width="3" height="2" fill={mob.spawnEggSecondary} />
                  <rect x="8" y="10" width="2" height="2" fill={mob.spawnEggSecondary} />
                  <rect x="11" y="9" width="1" height="2" fill={mob.spawnEggSecondary} />
                </svg>
                <div className="flex-1 space-y-1.5">
                  <p className="text-xs font-medium text-slate-200">Spawn Egg Colors</p>
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer">
                      <input
                        type="color"
                        value={mob.spawnEggPrimary}
                        onChange={(e) => onUpdate({ ...mob, spawnEggPrimary: e.target.value })}
                        className="w-5 h-5 bg-transparent border-0 cursor-pointer"
                      />
                      <span>Base</span>
                    </label>
                    <label className="flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer">
                      <input
                        type="color"
                        value={mob.spawnEggSecondary}
                        onChange={(e) => onUpdate({ ...mob, spawnEggSecondary: e.target.value })}
                        className="w-5 h-5 bg-transparent border-0 cursor-pointer"
                      />
                      <span>Spots</span>
                    </label>
                  </div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-slate-400">Natural Spawn Weight</span>
                  <span className="font-mono text-slate-200 tabular-nums">{mob.spawnWeight}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={100}
                  value={mob.spawnWeight}
                  onChange={(e) => onUpdate({ ...mob, spawnWeight: Number(e.target.value) })}
                  className="w-full accent-emerald-500"
                />
              </div>

              <div>
                <p className="text-[11px] font-medium text-slate-400 mb-2">Spawn Biomes</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {BIOMES.map((biome) => {
                    const active = mob.spawnBiomes.includes(biome);
                    return (
                      <button
                        key={biome}
                        type="button"
                        onClick={() => toggleBiome(biome)}
                        className={`px-2 py-1.5 rounded text-[11px] text-left font-mono truncate border transition-colors ${
                          active
                            ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200'
                            : 'bg-[#0F1218] border-[#242936] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {biome}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-[#222733] space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-200">Loot Drops</p>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate({
                        ...mob,
                        drops: [
                          ...mob.drops,
                          {
                            item: project.items[0]
                              ? `${project.meta.modId}:${project.items[0].registryName}`
                              : 'minecraft:iron_ingot',
                            minCount: 1,
                            maxCount: 2,
                            chance: 50,
                          },
                        ],
                      })
                    }
                    className="text-[11px] font-medium text-emerald-400 hover:text-emerald-300"
                  >
                    + Add Drop
                  </button>
                </div>

                {mob.drops.map((drop, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-lg bg-[#0F1218] border border-[#242936] space-y-2"
                  >
                    <div className="flex items-center gap-1.5">
                      <select
                        value={drop.item}
                        onChange={(e) => {
                          const drops = [...mob.drops];
                          drops[idx] = { ...drop, item: e.target.value };
                          onUpdate({ ...mob, drops });
                        }}
                        className="flex-1 min-w-0 bg-[#171B24] border border-[#2B3242] rounded px-2 py-1 text-[11px] text-slate-200"
                      >
                        {project.items.map((it) => (
                          <option key={it.id} value={`${project.meta.modId}:${it.registryName}`}>
                            {it.name} (Mod)
                          </option>
                        ))}
                        <option value="minecraft:iron_ingot">Iron Ingot</option>
                        <option value="minecraft:gold_ingot">Gold Ingot</option>
                        <option value="minecraft:emerald">Emerald</option>
                        <option value="minecraft:deepslate">Deepslate</option>
                        <option value="minecraft:ender_pearl">Ender Pearl</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdate({ ...mob, drops: mob.drops.filter((_, i) => i !== idx) })
                        }
                        className="p-1 text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                      <label className="flex flex-col text-slate-400">
                        Min
                        <input
                          type="number"
                          min={1}
                          max={64}
                          value={drop.minCount}
                          onChange={(e) => {
                            const drops = [...mob.drops];
                            drops[idx] = { ...drop, minCount: Number(e.target.value) || 1 };
                            onUpdate({ ...mob, drops });
                          }}
                          className="mt-0.5 bg-[#171B24] border border-[#2B3242] rounded px-1.5 py-0.5 font-mono text-slate-200 tabular-nums"
                        />
                      </label>
                      <label className="flex flex-col text-slate-400">
                        Max
                        <input
                          type="number"
                          min={1}
                          max={64}
                          value={drop.maxCount}
                          onChange={(e) => {
                            const drops = [...mob.drops];
                            drops[idx] = { ...drop, maxCount: Number(e.target.value) || 1 };
                            onUpdate({ ...mob, drops });
                          }}
                          className="mt-0.5 bg-[#171B24] border border-[#2B3242] rounded px-1.5 py-0.5 font-mono text-slate-200 tabular-nums"
                        />
                      </label>
                      <label className="flex flex-col text-slate-400">
                        Chance %
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={drop.chance}
                          onChange={(e) => {
                            const drops = [...mob.drops];
                            drops[idx] = { ...drop, chance: Number(e.target.value) || 100 };
                            onUpdate({ ...mob, drops });
                          }}
                          className="mt-0.5 bg-[#171B24] border border-[#2B3242] rounded px-1.5 py-0.5 font-mono text-slate-200 tabular-nums"
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
