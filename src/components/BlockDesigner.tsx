import React, { useState } from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import {
  BlockShape,
  BlockSound,
  CustomBlock,
  HarvestTier,
  ModProject,
  PixelGrid,
  ToolType,
} from '../types/mod';
import { generateBlockTexture, sanitizeRegistryName } from '../data/presets';
import { PixelEditor } from './PixelEditor';
import { PixelThumb } from './PixelThumb';
import { RecipeEditor } from './RecipeEditor';
import { StudioViewport3D } from './StudioViewport3D';

type FaceTab = 'all' | 'top' | 'side' | 'bottom';
type InspectorTab = 'properties' | 'recipe';

interface BlockDesignerProps {
  project: ModProject;
  selectedId: string;
  onSelect: (id: string) => void;
  onUpdate: (block: CustomBlock) => void;
  onAdd: () => void;
  onDuplicate: (block: CustomBlock) => void;
  onDelete: (id: string) => void;
}

export const BlockDesigner: React.FC<BlockDesignerProps> = ({
  project,
  selectedId,
  onSelect,
  onUpdate,
  onAdd,
  onDuplicate,
  onDelete,
}) => {
  const [faceTab, setFaceTab] = useState<FaceTab>('all');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('properties');

  const block = project.blocks.find((b) => b.id === selectedId) || project.blocks[0];

  if (!block) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
        <p className="text-base font-medium text-slate-200 mb-2">No custom blocks yet</p>
        <p className="text-sm text-slate-400 mb-4 max-w-sm">
          Create your first block to design its 3D geometry, pixel textures, mining stats, and crafting recipe.
        </p>
        <button
          type="button"
          onClick={onAdd}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Create First Block</span>
        </button>
      </div>
    );
  }

  const activeFace: FaceTab = block.multiFaceTextures
    ? faceTab === 'all'
      ? 'side'
      : faceTab
    : 'all';

  const activeGrid = block.textures[activeFace];

  const updateTexture = (nextGrid: PixelGrid) => {
    onUpdate({
      ...block,
      textures: {
        ...block.textures,
        [activeFace]: nextGrid,
      },
    });
  };

  const customEntries = [
    ...project.items.map((i) => ({ registryName: i.registryName, name: i.name })),
    ...project.blocks.map((b) => ({ registryName: b.registryName, name: b.name })),
  ];

  return (
    <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[248px_minmax(0,1fr)_328px] divide-y lg:divide-y-0 lg:divide-x divide-[#222733]">
      {/* Left Asset Explorer */}
      <aside className="flex flex-col min-h-0 bg-[#14171F]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#222733]">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="font-semibold text-slate-200">Blocks</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{project.blocks.length}</span>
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
          {project.blocks.map((b) => {
            const active = b.id === block.id;
            return (
              <div
                key={b.id}
                onClick={() => onSelect(b.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && onSelect(b.id)}
                className={`group flex items-center gap-2.5 px-2.5 py-2 rounded-lg cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#1F2532] text-slate-100 border border-[#323B4E]'
                    : 'text-slate-300 hover:bg-[#191D27] border border-transparent'
                }`}
              >
                <PixelThumb
                  grid={b.multiFaceTextures ? b.textures.side : b.textures.all}
                  size={30}
                  className="border border-white/10 bg-[#0F1116]"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium truncate">{b.name}</p>
                  <p className="text-[11px] font-mono text-slate-500 truncate">
                    {b.shape} · L{b.lightLevel}
                  </p>
                </div>
                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDuplicate(b);
                    }}
                    title="Duplicate block"
                    className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-[#2A3142]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {project.blocks.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(b.id);
                      }}
                      title="Delete block"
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

      {/* Center Stage: 3D Preview + Pixel Texture Studio */}
      <section className="flex flex-col min-h-0 overflow-y-auto p-4 gap-4 bg-[#101319]">
        {/* Top 3D Viewport */}
        <div className="h-[310px] xl:h-[340px] shrink-0">
          <StudioViewport3D mode="block" block={block} />
        </div>

        {/* Shape Selector + Face Texture Editor */}
        <div className="rounded-xl border border-[#232834] bg-[#161922] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#232834]">
            <div className="flex items-center gap-1 bg-[#11141B] p-1 rounded-lg border border-[#232834]">
              {(['cube', 'slab', 'stairs', 'pillar', 'lantern'] as BlockShape[]).map((sh) => (
                <button
                  key={sh}
                  type="button"
                  onClick={() => onUpdate({ ...block, shape: sh })}
                  className={`px-2.5 py-1 rounded text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                    block.shape === sh
                      ? 'bg-[#252B3A] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {sh}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={block.multiFaceTextures}
                  onChange={(e) => {
                    const multi = e.target.checked;
                    onUpdate({ ...block, multiFaceTextures: multi });
                    setFaceTab(multi ? 'side' : 'all');
                  }}
                  className="accent-emerald-500 rounded"
                />
                <span>Per-face textures</span>
              </label>

              {block.multiFaceTextures && (
                <div className="flex items-center gap-1 bg-[#11141B] p-0.5 rounded-lg border border-[#232834]">
                  {(['top', 'side', 'bottom'] as const).map((face) => (
                    <button
                      key={face}
                      type="button"
                      onClick={() => setFaceTab(face)}
                      className={`px-2 py-0.5 rounded text-[11px] font-medium capitalize transition-colors ${
                        activeFace === face
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {face}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <PixelEditor
            grid={activeGrid}
            onChange={updateTexture}
            title={`16×16 Block Texture (${activeFace === 'all' ? 'All Faces' : `${activeFace} face`})`}
            allowTransparent={block.transparent}
            quickGenerators={[
              {
                label: 'Ore Vein',
                onClick: () =>
                  updateTexture(
                    generateBlockTexture('ore', '#363b47', '#2dd4bf', Math.floor(Math.random() * 999))
                  ),
              },
              {
                label: 'Stone Bricks',
                onClick: () =>
                  updateTexture(
                    generateBlockTexture('bricks', '#525866', '#94a3b8', Math.floor(Math.random() * 999))
                  ),
              },
              {
                label: 'Wood Planks',
                onClick: () =>
                  updateTexture(
                    generateBlockTexture('planks', '#8b5e3c', '#a87c4f', Math.floor(Math.random() * 999))
                  ),
              },
              {
                label: 'Carved Rune',
                onClick: () =>
                  updateTexture(
                    generateBlockTexture('rune_side', '#464a57', '#34d399', Math.floor(Math.random() * 999))
                  ),
              },
              {
                label: 'Crystal',
                onClick: () =>
                  updateTexture(
                    generateBlockTexture('crystal', '#0ea5e9', '#bae6fd', Math.floor(Math.random() * 999))
                  ),
              },
              {
                label: 'Lantern Glow',
                onClick: () =>
                  updateTexture(
                    generateBlockTexture('lantern', '#47423c', '#fbbf24', Math.floor(Math.random() * 999))
                  ),
              },
              {
                label: 'Foliage',
                onClick: () =>
                  updateTexture(
                    generateBlockTexture('foliage', '#228b44', '#4ade80', Math.floor(Math.random() * 999))
                  ),
              },
            ]}
          />
        </div>
      </section>

      {/* Right Properties Inspector */}
      <aside className="flex flex-col min-h-0 bg-[#14171F]">
        <div className="flex items-center gap-1 p-2 border-b border-[#222733]">
          <button
            type="button"
            onClick={() => setInspectorTab('properties')}
            className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-colors ${
              inspectorTab === 'properties'
                ? 'bg-[#212634] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Block Properties
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab('recipe')}
            className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-colors ${
              inspectorTab === 'recipe'
                ? 'bg-[#212634] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Drops & Recipe
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {inspectorTab === 'properties' ? (
            <>
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    Display Name
                  </label>
                  <input
                    type="text"
                    value={block.name}
                    onChange={(e) =>
                      onUpdate({
                        ...block,
                        name: e.target.value,
                        registryName: sanitizeRegistryName(e.target.value),
                      })
                    }
                    className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-3 py-1.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    Registry ID
                  </label>
                  <div className="flex items-center bg-[#0F1218] border border-[#282E3C] rounded-lg overflow-hidden">
                    <span className="px-2.5 py-1.5 text-xs font-mono text-slate-500 bg-[#181C26] border-r border-[#282E3C] shrink-0">
                      {project.meta.modId}:
                    </span>
                    <input
                      type="text"
                      value={block.registryName}
                      onChange={(e) =>
                        onUpdate({ ...block, registryName: sanitizeRegistryName(e.target.value) })
                      }
                      className="w-full bg-transparent px-2.5 py-1.5 text-xs font-mono text-slate-200 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-[#222733] space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-slate-400">Hardness</span>
                      <span className="font-mono text-slate-200 tabular-nums">{block.hardness.toFixed(1)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={50}
                      step={0.5}
                      value={block.hardness}
                      onChange={(e) => onUpdate({ ...block, hardness: Number(e.target.value) })}
                      className="w-full accent-emerald-500"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-slate-400">Blast Res.</span>
                      <span className="font-mono text-slate-200 tabular-nums">{block.blastResistance.toFixed(1)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={1200}
                      step={1}
                      value={block.blastResistance}
                      onChange={(e) => onUpdate({ ...block, blastResistance: Number(e.target.value) })}
                      className="w-full accent-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-400">Light Emission</span>
                    <span className="font-mono text-amber-300 tabular-nums">{block.lightLevel} / 15</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={15}
                    step={1}
                    value={block.lightLevel}
                    onChange={(e) => onUpdate({ ...block, lightLevel: Number(e.target.value) })}
                    className="w-full accent-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Sound Group
                    </label>
                    <select
                      value={block.sound}
                      onChange={(e) => onUpdate({ ...block, sound: e.target.value as BlockSound })}
                      className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs text-slate-200 capitalize"
                    >
                      {(['stone', 'deepslate', 'wood', 'metal', 'glass', 'amethyst', 'grass'] as BlockSound[]).map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Tool Type
                    </label>
                    <select
                      value={block.toolType}
                      onChange={(e) => onUpdate({ ...block, toolType: e.target.value as ToolType })}
                      className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs text-slate-200 capitalize"
                    >
                      {(['pickaxe', 'axe', 'shovel', 'hoe', 'none'] as ToolType[]).map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    Minimum Harvest Tier
                  </label>
                  <select
                    value={block.harvestTier}
                    onChange={(e) => onUpdate({ ...block, harvestTier: e.target.value as HarvestTier })}
                    className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs text-slate-200 capitalize"
                  >
                    {(['none', 'wood', 'stone', 'iron', 'diamond', 'netherite'] as HarvestTier[]).map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2 pt-2">
                  {[
                    { key: 'requiresTool' as const, label: 'Requires Correct Tool for Drops' },
                    { key: 'transparent' as const, label: 'Non-Opaque / Transparent Cutout' },
                    { key: 'flammable' as const, label: 'Flammable Material' },
                  ].map((toggle) => (
                    <label
                      key={toggle.key}
                      className="flex items-center justify-between text-xs text-slate-300 cursor-pointer py-1"
                    >
                      <span>{toggle.label}</span>
                      <input
                        type="checkbox"
                        checked={block[toggle.key]}
                        onChange={(e) => onUpdate({ ...block, [toggle.key]: e.target.checked })}
                        className="accent-emerald-500 w-4 h-4 rounded"
                      />
                    </label>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-5">
              <div className="space-y-3">
                <p className="text-xs font-medium text-slate-200">Block Loot Drop</p>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Drops When Broken</label>
                  <select
                    value={block.dropItem}
                    onChange={(e) => onUpdate({ ...block, dropItem: e.target.value })}
                    className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                  >
                    <option value="self">Itself ({block.name})</option>
                    {project.items.map((item) => (
                      <option key={item.id} value={`${project.meta.modId}:${item.registryName}`}>
                        {item.name} ({project.meta.modId}:{item.registryName})
                      </option>
                    ))}
                    <option value="minecraft:diamond">Minecraft Diamond</option>
                    <option value="minecraft:emerald">Minecraft Emerald</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Drop Quantity</label>
                  <input
                    type="number"
                    min={1}
                    max={16}
                    value={block.dropCount}
                    onChange={(e) =>
                      onUpdate({
                        ...block,
                        dropCount: Math.max(1, Math.min(16, Number(e.target.value) || 1)),
                      })
                    }
                    className="w-24 bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-200 tabular-nums"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-[#222733]">
                <RecipeEditor
                  recipe={block.recipe}
                  onChange={(next) => onUpdate({ ...block, recipe: next })}
                  modId={project.meta.modId}
                  customEntries={customEntries}
                  resultLabel={block.name}
                />
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
