import React, { useState } from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import {
  CustomItem,
  FoodEffect,
  ItemCategory,
  ItemRarity,
  ModProject,
} from '../types/mod';
import { generateItemTexture, sanitizeRegistryName } from '../data/presets';
import { PixelEditor } from './PixelEditor';
import { PixelThumb } from './PixelThumb';
import { RecipeEditor } from './RecipeEditor';
import { StudioViewport3D } from './StudioViewport3D';

interface ItemDesignerProps {
  project: ModProject;
  selectedId: string;
  onSelect: (id: string) => void;
  onUpdate: (item: CustomItem) => void;
  onAdd: () => void;
  onDuplicate: (item: CustomItem) => void;
  onDelete: (id: string) => void;
}

const RARITY_COLOR: Record<ItemRarity, string> = {
  common: 'text-slate-100',
  uncommon: 'text-amber-300',
  rare: 'text-cyan-300',
  epic: 'text-fuchsia-400',
};

export const ItemDesigner: React.FC<ItemDesignerProps> = ({
  project,
  selectedId,
  onSelect,
  onUpdate,
  onAdd,
  onDuplicate,
  onDelete,
}) => {
  const [inspectorTab, setInspectorTab] = useState<'stats' | 'recipe'>('stats');

  const item = project.items.find((i) => i.id === selectedId) || project.items[0];

  if (!item) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
        <p className="text-base font-medium text-slate-200 mb-2">No custom items yet</p>
        <p className="text-sm text-slate-400 mb-4 max-w-sm">
          Create a custom weapon, tool, food, or crafting material with 3D voxel extrusion.
        </p>
        <button
          type="button"
          onClick={onAdd}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Create First Item</span>
        </button>
      </div>
    );
  }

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
            <span className="font-semibold text-slate-200">Items</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{project.items.length}</span>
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
          {project.items.map((it) => {
            const active = it.id === item.id;
            return (
              <div
                key={it.id}
                onClick={() => onSelect(it.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && onSelect(it.id)}
                className={`group flex items-center gap-2.5 px-2.5 py-2 rounded-lg cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#1F2532] text-slate-100 border border-[#323B4E]'
                    : 'text-slate-300 hover:bg-[#191D27] border border-transparent'
                }`}
              >
                <PixelThumb
                  grid={it.texture}
                  size={30}
                  className="border border-white/10 bg-[#0F1116]"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium truncate">{it.name}</p>
                  <p className="text-[11px] font-mono text-slate-500 truncate capitalize">
                    {it.category} · x{it.maxStackSize}
                  </p>
                </div>
                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDuplicate(it);
                    }}
                    title="Duplicate item"
                    className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-[#2A3142]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {project.items.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(it.id);
                      }}
                      title="Delete item"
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

      {/* Center Stage: 3D Extruded Voxel Item + Pixel Editor */}
      <section className="flex flex-col min-h-0 overflow-y-auto p-4 gap-4 bg-[#101319]">
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_230px] gap-4 shrink-0">
          <div className="h-[300px] xl:h-[320px]">
            <StudioViewport3D mode="item" item={item} />
          </div>

          {/* Authentic In-Game Minecraft Tooltip Card */}
          <div className="rounded-xl border border-[#232834] bg-[#161922] p-4 flex flex-col justify-between">
            <div>
              <p className="text-[11px] font-medium text-slate-400 mb-3">In-Game Tooltip Preview</p>
              <div className="rounded bg-[#100414] border-2 border-[#381466] p-3 font-mono shadow-lg space-y-1">
                <p className={`text-xs font-semibold ${RARITY_COLOR[item.rarity]}`}>
                  {item.name}
                </p>
                {item.tooltip && (
                  <p className="text-[11px] text-slate-400 italic leading-snug">{item.tooltip}</p>
                )}
                {(item.category === 'sword' || item.category === 'tool') && (
                  <div className="pt-2 space-y-0.5 text-[11px]">
                    <p className="text-slate-400">When in Main Hand:</p>
                    <p className="text-emerald-400 tabular-nums">
                      {item.attackDamage} Attack Damage
                    </p>
                    <p className="text-emerald-400 tabular-nums">
                      {item.attackSpeed.toFixed(1)} Attack Speed
                    </p>
                  </div>
                )}
                {item.category === 'food' && (
                  <div className="pt-2 space-y-0.5 text-[11px] text-sky-300">
                    <p className="tabular-nums">+{item.nutrition} Nutrition</p>
                    {item.foodEffect !== 'none' && (
                      <p className="capitalize">Effect: {item.foodEffect.replace('_', ' ')}</p>
                    )}
                  </div>
                )}
                <p className="pt-2 text-[10px] text-slate-500">
                  {project.meta.modId}:{item.registryName}
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-[#232834] flex items-center justify-between text-[11px] text-slate-400">
              <span>16×16 Sprite</span>
              <PixelThumb
                grid={item.texture}
                size={36}
                className="bg-[#0F1218] border border-[#2C3344]"
              />
            </div>
          </div>
        </div>

        {/* Pixel Art Editor */}
        <div className="rounded-xl border border-[#232834] bg-[#161922] p-4">
          <PixelEditor
            grid={item.texture}
            onChange={(texture) => onUpdate({ ...item, texture })}
            title="16×16 Item Sprite (auto-extrudes to 3D)"
            allowTransparent={true}
            quickGenerators={[
              {
                label: 'Sword',
                onClick: () =>
                  onUpdate({
                    ...item,
                    texture: generateItemTexture('sword', '#2dd4bf', '#f59e0b'),
                  }),
              },
              {
                label: 'Pickaxe',
                onClick: () =>
                  onUpdate({
                    ...item,
                    texture: generateItemTexture('pickaxe', '#38bdf8', '#f59e0b'),
                  }),
              },
              {
                label: 'Crystal',
                onClick: () =>
                  onUpdate({
                    ...item,
                    texture: generateItemTexture('crystal', '#14b8a6', '#99f6e4'),
                  }),
              },
              {
                label: 'Berry',
                onClick: () =>
                  onUpdate({
                    ...item,
                    texture: generateItemTexture('berry', '#f43f5e', '#22c55e'),
                  }),
              },
              {
                label: 'Potion',
                onClick: () =>
                  onUpdate({
                    ...item,
                    texture: generateItemTexture('potion', '#a855f7', '#e9d5ff'),
                  }),
              },
              {
                label: 'Ingot',
                onClick: () =>
                  onUpdate({
                    ...item,
                    texture: generateItemTexture('ingot', '#fbbf24', '#fef08a'),
                  }),
              },
              {
                label: 'Wand',
                onClick: () =>
                  onUpdate({
                    ...item,
                    texture: generateItemTexture('wand', '#22c55e', '#fef08a'),
                  }),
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
            onClick={() => setInspectorTab('stats')}
            className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-colors ${
              inspectorTab === 'stats'
                ? 'bg-[#212634] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Item Stats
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
            Crafting Recipe
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {inspectorTab === 'stats' ? (
            <>
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    Item Name
                  </label>
                  <input
                    type="text"
                    value={item.name}
                    onChange={(e) =>
                      onUpdate({
                        ...item,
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
                      value={item.registryName}
                      onChange={(e) =>
                        onUpdate({ ...item, registryName: sanitizeRegistryName(e.target.value) })
                      }
                      className="w-full bg-transparent px-2.5 py-1.5 text-xs font-mono text-slate-200 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Category
                    </label>
                    <select
                      value={item.category}
                      onChange={(e) => {
                        const cat = e.target.value as ItemCategory;
                        onUpdate({
                          ...item,
                          category: cat,
                          maxStackSize: cat === 'sword' || cat === 'tool' || cat === 'armor' ? 1 : 64,
                          durability: cat === 'sword' || cat === 'tool' ? Math.max(250, item.durability) : 0,
                        });
                      }}
                      className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs text-slate-200 capitalize"
                    >
                      {(['material', 'sword', 'tool', 'food', 'armor', 'throwable'] as ItemCategory[]).map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Rarity
                    </label>
                    <select
                      value={item.rarity}
                      onChange={(e) => onUpdate({ ...item, rarity: e.target.value as ItemRarity })}
                      className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs text-slate-200 capitalize"
                    >
                      {(['common', 'uncommon', 'rare', 'epic'] as ItemRarity[]).map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    Lore Tooltip
                  </label>
                  <input
                    type="text"
                    value={item.tooltip}
                    onChange={(e) => onUpdate({ ...item, tooltip: e.target.value })}
                    placeholder="Optional lore description..."
                    className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[#222733] space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Max Stack</label>
                    <input
                      type="number"
                      min={1}
                      max={64}
                      value={item.maxStackSize}
                      onChange={(e) =>
                        onUpdate({
                          ...item,
                          maxStackSize: Math.max(1, Math.min(64, Number(e.target.value) || 1)),
                        })
                      }
                      className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-200 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Durability</label>
                    <input
                      type="number"
                      min={0}
                      max={10000}
                      value={item.durability}
                      onChange={(e) =>
                        onUpdate({ ...item, durability: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-200 tabular-nums"
                    />
                  </div>
                </div>

                {(item.category === 'sword' || item.category === 'tool') && (
                  <div className="space-y-3 pt-1">
                    <div>
                      <div className="flex justify-between text-[11px] mb-1">
                        <span className="text-slate-400">Attack Damage</span>
                        <span className="font-mono text-slate-200 tabular-nums">{item.attackDamage}</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={25}
                        step={0.5}
                        value={item.attackDamage}
                        onChange={(e) => onUpdate({ ...item, attackDamage: Number(e.target.value) })}
                        className="w-full accent-emerald-500"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] mb-1">
                        <span className="text-slate-400">Attack Speed</span>
                        <span className="font-mono text-slate-200 tabular-nums">{item.attackSpeed.toFixed(1)}</span>
                      </div>
                      <input
                        type="range"
                        min={0.6}
                        max={4.0}
                        step={0.1}
                        value={item.attackSpeed}
                        onChange={(e) => onUpdate({ ...item, attackSpeed: Number(e.target.value) })}
                        className="w-full accent-emerald-500"
                      />
                    </div>
                  </div>
                )}

                {item.category === 'food' && (
                  <div className="space-y-3 pt-1">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Nutrition</label>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={item.nutrition}
                          onChange={(e) => onUpdate({ ...item, nutrition: Number(e.target.value) || 1 })}
                          className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-200 tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Saturation</label>
                        <input
                          type="number"
                          min={0.1}
                          max={2.0}
                          step={0.1}
                          value={item.saturation}
                          onChange={(e) => onUpdate({ ...item, saturation: Number(e.target.value) || 0.3 })}
                          className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-200 tabular-nums"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Status Effect on Eat</label>
                      <select
                        value={item.foodEffect}
                        onChange={(e) => onUpdate({ ...item, foodEffect: e.target.value as FoodEffect })}
                        className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs text-slate-200 capitalize"
                      >
                        {(['none', 'speed', 'regeneration', 'night_vision', 'fire_resistance', 'strength'] as FoodEffect[]).map((ef) => (
                          <option key={ef} value={ef}>{ef.replace('_', ' ')}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer pt-1">
                  <span>Enchantment Glint Shimmer</span>
                  <input
                    type="checkbox"
                    checked={item.hasGlint}
                    onChange={(e) => onUpdate({ ...item, hasGlint: e.target.checked })}
                    className="accent-emerald-500 w-4 h-4 rounded"
                  />
                </label>
              </div>
            </>
          ) : (
            <RecipeEditor
              recipe={item.recipe}
              onChange={(recipe) => onUpdate({ ...item, recipe })}
              modId={project.meta.modId}
              customEntries={customEntries}
              resultLabel={item.name}
            />
          )}
        </div>
      </aside>
    </div>
  );
};
