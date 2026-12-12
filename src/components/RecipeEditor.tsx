import React, { useState } from 'react';
import { CraftingRecipe } from '../types/mod';

const VANILLA_INGREDIENTS = [
  { id: '', label: 'Empty Slot', short: '' },
  { id: 'minecraft:iron_ingot', label: 'Iron Ingot', short: 'Fe' },
  { id: 'minecraft:gold_ingot', label: 'Gold Ingot', short: 'Au' },
  { id: 'minecraft:diamond', label: 'Diamond', short: 'Dia' },
  { id: 'minecraft:emerald', label: 'Emerald', short: 'Em' },
  { id: 'minecraft:redstone', label: 'Redstone Dust', short: 'Red' },
  { id: 'minecraft:stick', label: 'Stick', short: 'Stk' },
  { id: 'minecraft:blaze_rod', label: 'Blaze Rod', short: 'Blz' },
  { id: 'minecraft:oak_planks', label: 'Oak Planks', short: 'Plk' },
  { id: 'minecraft:cobblestone', label: 'Cobblestone', short: 'Cob' },
  { id: 'minecraft:deepslate_bricks', label: 'Deepslate Bricks', short: 'Dsl' },
  { id: 'minecraft:obsidian', label: 'Obsidian', short: 'Obs' },
  { id: 'minecraft:amethyst_shard', label: 'Amethyst Shard', short: 'Amy' },
  { id: 'minecraft:iron_nugget', label: 'Iron Nugget', short: 'Nug' },
  { id: 'minecraft:torch', label: 'Torch', short: 'Tch' },
  { id: 'minecraft:glass', label: 'Glass', short: 'Gls' },
];

interface RecipeEditorProps {
  recipe: CraftingRecipe;
  onChange: (next: CraftingRecipe) => void;
  modId: string;
  customEntries: Array<{ registryName: string; name: string }>;
  resultLabel: string;
}

export const RecipeEditor: React.FC<RecipeEditorProps> = ({
  recipe,
  onChange,
  modId,
  customEntries,
  resultLabel,
}) => {
  const [selectedBrush, setSelectedBrush] = useState<string>(
    customEntries[0] ? `${modId}:${customEntries[0].registryName}` : 'minecraft:iron_ingot'
  );

  const allOptions = [
    ...customEntries.map((c) => ({
      id: `${modId}:${c.registryName}`,
      label: `${c.name} (Mod)`,
      short: c.name.slice(0, 3),
    })),
    ...VANILLA_INGREDIENTS,
  ];

  const getShortLabel = (itemId: string) => {
    if (!itemId) return '';
    const found = allOptions.find((o) => o.id === itemId);
    if (found) return found.short;
    const part = itemId.split(':')[1] || itemId;
    return part.slice(0, 3);
  };

  const handleSlotClick = (slotIndex: number) => {
    const nextGrid = [...recipe.grid];
    nextGrid[slotIndex] = nextGrid[slotIndex] === selectedBrush ? '' : selectedBrush;
    onChange({ ...recipe, grid: nextGrid });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-medium text-slate-200">Shaped Crafting Recipe</p>
          <p className="text-[11px] text-slate-400">Generates a datapack recipe JSON on export</p>
        </div>
        <button
          type="button"
          onClick={() => onChange({ ...recipe, enabled: !recipe.enabled })}
          className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            recipe.enabled
              ? 'bg-emerald-600 text-white'
              : 'bg-[#1D222D] text-slate-400 hover:text-slate-200 border border-[#2B3242]'
          }`}
        >
          {recipe.enabled ? 'Enabled' : 'Disabled'}
        </button>
      </div>

      {recipe.enabled && (
        <div className="space-y-3 pt-2 border-t border-[#232834]">
          <div>
            <label className="block text-[11px] font-medium text-slate-400 mb-1">
              Ingredient Brush (click grid slots to paint)
            </label>
            <select
              value={selectedBrush}
              onChange={(e) => setSelectedBrush(e.target.value)}
              className="w-full bg-[#13161E] border border-[#2A303E] rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
            >
              {allOptions.map((opt) => (
                <option key={opt.id || 'empty'} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-4">
            <div className="grid grid-cols-3 gap-1 p-2 rounded-lg bg-[#14171F] border border-[#262C3A]">
              {recipe.grid.map((cell, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSlotClick(idx)}
                  title={cell || 'Empty — click to place ingredient'}
                  className={`w-11 h-11 rounded flex items-center justify-center font-mono text-[11px] transition-colors ${
                    cell
                      ? cell.startsWith(`${modId}:`)
                        ? 'bg-emerald-950/80 border border-emerald-500/60 text-emerald-200'
                        : 'bg-[#232836] border border-[#3B4357] text-slate-200'
                      : 'bg-[#181C25] border border-[#252A36] text-slate-600 hover:border-slate-500'
                  }`}
                >
                  {getShortLabel(cell) || '·'}
                </button>
              ))}
            </div>

            <div className="flex flex-col items-center gap-2">
              <span className="text-slate-500 text-sm">→</span>
              <div className="px-3 py-2 rounded-lg bg-[#181C25] border border-emerald-500/40 text-center">
                <p className="text-[11px] font-medium text-slate-200 truncate max-w-[84px]">
                  {resultLabel}
                </p>
                <div className="flex items-center justify-center gap-1 mt-1">
                  <span className="text-[10px] text-slate-400">Qty</span>
                  <input
                    type="number"
                    min={1}
                    max={64}
                    value={recipe.outputCount}
                    onChange={(e) =>
                      onChange({
                        ...recipe,
                        outputCount: Math.max(1, Math.min(64, Number(e.target.value) || 1)),
                      })
                    }
                    className="w-11 bg-[#11141B] border border-[#2A303E] rounded px-1 py-0.5 text-center font-mono text-xs text-slate-200 tabular-nums"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => onChange({ ...recipe, grid: Array(9).fill('') })}
                className="text-[11px] text-slate-400 hover:text-rose-400 transition-colors"
              >
                Clear Grid
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
