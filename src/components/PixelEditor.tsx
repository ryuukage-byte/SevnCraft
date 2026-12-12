import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Eraser,
  FlipHorizontal2,
  FlipVertical2,
  PaintBucket,
  Pencil,
  Pipette,
  Redo2,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import { PixelGrid } from '../types/mod';
import { cloneGrid, createEmptyGrid, shadeColor } from '../data/presets';

type Tool = 'pencil' | 'eraser' | 'fill' | 'eyedropper' | 'noise';

const MC_PALETTE = [
  '#f8fafc', '#cbd5e1', '#64748b', '#334155', '#1e293b', '#0f172a',
  '#ef4444', '#f97316', '#f59e0b', '#fbbf24', '#84cc16', '#22c55e',
  '#10b981', '#14b8a6', '#2dd4bf', '#06b6d4', '#38bdf8', '#3b82f6',
  '#6366f1', '#8b5cf6', '#a855f7', '#ec4899', '#a87c4f', '#6b4c35',
];

interface PixelEditorProps {
  grid: PixelGrid;
  onChange: (next: PixelGrid) => void;
  title?: string;
  allowTransparent?: boolean;
  quickGenerators?: Array<{ label: string; onClick: () => void }>;
}

export const PixelEditor: React.FC<PixelEditorProps> = ({
  grid,
  onChange,
  title = '16×16 Texture Canvas',
  allowTransparent = true,
  quickGenerators,
}) => {
  const [tool, setTool] = useState<Tool>('pencil');
  const [color, setColor] = useState<string>('#2dd4bf');
  const [mirrorX, setMirrorX] = useState<boolean>(false);
  const [mirrorY, setMirrorY] = useState<boolean>(false);
  const [showGridLines, setShowGridLines] = useState<boolean>(true);
  const [history, setHistory] = useState<PixelGrid[]>([]);
  const [future, setFuture] = useState<PixelGrid[]>([]);

  const isDrawingRef = useRef(false);
  const strokeSnapshotRef = useRef<PixelGrid | null>(null);
  const gridRef = useRef<PixelGrid>(grid);
  gridRef.current = grid;

  const commitHistory = useCallback((previousGrid: PixelGrid) => {
    setHistory((prev) => [...prev.slice(-24), cloneGrid(previousGrid)]);
    setFuture([]);
  }, []);

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setFuture((f) => [cloneGrid(grid), ...f.slice(0, 24)]);
    onChange(prev);
  };

  const handleRedo = () => {
    if (future.length === 0) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setHistory((h) => [...h.slice(-24), cloneGrid(grid)]);
    onChange(next);
  };

  const floodFill = (startGrid: PixelGrid, startX: number, startY: number, fillColor: string): PixelGrid => {
    const next = cloneGrid(startGrid);
    const targetColor = next[startY * 16 + startX];
    if (targetColor === fillColor) return next;

    const stack: Array<[number, number]> = [[startX, startY]];
    const visited = new Set<number>();

    while (stack.length > 0) {
      const [cx, cy] = stack.pop()!;
      const idx = cy * 16 + cx;
      if (cx < 0 || cx >= 16 || cy < 0 || cy >= 16 || visited.has(idx)) continue;
      if (next[idx] !== targetColor) continue;
      visited.add(idx);
      next[idx] = fillColor;
      stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
    }
    return next;
  };

  const applyToolAt = (x: number, y: number) => {
    const current = gridRef.current;
    const idx = y * 16 + x;

    if (tool === 'eyedropper') {
      const picked = current[idx];
      if (picked) {
        setColor(picked);
        setTool('pencil');
      }
      return;
    }

    if (tool === 'fill') {
      commitHistory(current);
      const filled = floodFill(current, x, y, color);
      onChange(filled);
      return;
    }

    const next = cloneGrid(current);
    const paintValue =
      tool === 'eraser'
        ? allowTransparent
          ? ''
          : '#334155'
        : tool === 'noise'
        ? shadeColor(color, Math.round((Math.random() - 0.5) * 44))
        : color;

    const coords: Array<[number, number]> = [[x, y]];
    if (mirrorX) coords.push([15 - x, y]);
    if (mirrorY) coords.push([x, 15 - y]);
    if (mirrorX && mirrorY) coords.push([15 - x, 15 - y]);

    let changed = false;
    coords.forEach(([px, py]) => {
      const i = py * 16 + px;
      if (next[i] !== paintValue) {
        next[i] = paintValue;
        changed = true;
      }
    });

    if (changed) {
      onChange(next);
    }
  };

  const handlePointerDown = (x: number, y: number) => {
    if (tool === 'eyedropper' || tool === 'fill') {
      applyToolAt(x, y);
      return;
    }
    isDrawingRef.current = true;
    strokeSnapshotRef.current = cloneGrid(gridRef.current);
    applyToolAt(x, y);
  };

  const handlePointerEnter = (x: number, y: number) => {
    if (!isDrawingRef.current) return;
    applyToolAt(x, y);
  };

  useEffect(() => {
    const stopDrawing = () => {
      if (isDrawingRef.current && strokeSnapshotRef.current) {
        commitHistory(strokeSnapshotRef.current);
      }
      isDrawingRef.current = false;
      strokeSnapshotRef.current = null;
    };
    window.addEventListener('pointerup', stopDrawing);
    return () => window.removeEventListener('pointerup', stopDrawing);
  }, [commitHistory]);

  const handleClear = () => {
    commitHistory(grid);
    onChange(allowTransparent ? createEmptyGrid() : Array(256).fill(color));
  };

  const tools: Array<{ id: Tool; icon: React.ReactNode; label: string }> = [
    { id: 'pencil', icon: <Pencil className="w-3.5 h-3.5" />, label: 'Pencil' },
    { id: 'noise', icon: <Sparkles className="w-3.5 h-3.5" />, label: 'Grain Brush' },
    { id: 'fill', icon: <PaintBucket className="w-3.5 h-3.5" />, label: 'Fill' },
    { id: 'eyedropper', icon: <Pipette className="w-3.5 h-3.5" />, label: 'Pick' },
    { id: 'eraser', icon: <Eraser className="w-3.5 h-3.5" />, label: 'Erase' },
  ];

  return (
    <div className="flex flex-col gap-3">
      {/* Header row */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-300">{title}</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0}
            title="Undo"
            className="p-1.5 rounded bg-[#1D212B] text-slate-300 hover:bg-[#272D3B] disabled:opacity-35 transition-colors"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={future.length === 0}
            title="Redo"
            className="p-1.5 rounded bg-[#1D212B] text-slate-300 hover:bg-[#272D3B] disabled:opacity-35 transition-colors"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleClear}
            title="Clear Texture"
            className="p-1.5 rounded bg-[#1D212B] text-slate-400 hover:text-rose-400 hover:bg-[#272D3B] transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Tools bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-[#14171F] p-1 rounded-lg border border-[#252A36]">
          {tools.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTool(t.id)}
              title={t.label}
              className={`flex items-center gap-1 px-2 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tool === t.id
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-[#1E232E]'
              }`}
            >
              {t.icon}
              <span className="hidden xl:inline">{t.label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMirrorX((v) => !v)}
            title="Mirror Horizontal"
            className={`p-1.5 rounded border text-xs transition-colors ${
              mirrorX
                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                : 'border-[#252A36] bg-[#14171F] text-slate-400 hover:text-slate-200'
            }`}
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setMirrorY((v) => !v)}
            title="Mirror Vertical"
            className={`p-1.5 rounded border text-xs transition-colors ${
              mirrorY
                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                : 'border-[#252A36] bg-[#14171F] text-slate-400 hover:text-slate-200'
            }`}
          >
            <FlipVertical2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowGridLines((v) => !v)}
            className={`px-2 py-1 rounded border text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              showGridLines
                ? 'border-[#333A4A] bg-[#1D222D] text-slate-200'
                : 'border-[#252A36] bg-[#14171F] text-slate-500'
            }`}
          >
            Grid
          </button>
        </div>
      </div>

      {/* 16x16 Interactive Pixel Canvas */}
      <div className="flex flex-col sm:flex-row gap-3 items-start">
        <div
          className="relative select-none touch-none rounded-lg overflow-hidden border border-[#2C3240] shrink-0"
          style={{
            width: 240,
            height: 240,
            backgroundImage:
              'linear-gradient(45deg, #1a1e28 25%, transparent 25%), linear-gradient(-45deg, #1a1e28 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1a1e28 75%), linear-gradient(-45deg, transparent 75%, #1a1e28 75%)',
            backgroundSize: '16px 16px',
            backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
            backgroundColor: '#12151c',
          }}
        >
          <div className="grid grid-cols-16 grid-rows-16 w-full h-full">
            {grid.map((cellColor, idx) => {
              const x = idx % 16;
              const y = Math.floor(idx / 16);
              return (
                <div
                  key={idx}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    handlePointerDown(x, y);
                  }}
                  onPointerEnter={() => handlePointerEnter(x, y)}
                  className={`cursor-crosshair ${
                    showGridLines ? 'border-[0.5px] border-white/[0.06]' : ''
                  }`}
                  style={{ backgroundColor: cellColor || 'transparent' }}
                />
              );
            })}
          </div>
        </div>

        {/* Color picker & swatches */}
        <div className="flex-1 min-w-0 flex flex-col gap-2.5 w-full">
          <div className="flex items-center gap-2">
            <label className="relative flex items-center gap-2 bg-[#14171F] border border-[#252A36] rounded-lg px-2.5 py-1.5 cursor-pointer flex-1">
              <span
                className="w-5 h-5 rounded border border-white/20 shrink-0"
                style={{ backgroundColor: color }}
              />
              <span className="font-mono text-xs text-slate-200 uppercase tabular-nums">
                {color}
              </span>
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="sr-only"
              />
            </label>
          </div>

          <div className="grid grid-cols-6 gap-1">
            {MC_PALETTE.map((swatch) => (
              <button
                key={swatch}
                type="button"
                onClick={() => {
                  setColor(swatch);
                  if (tool === 'eraser') setTool('pencil');
                }}
                className={`h-6 rounded transition-transform ${
                  color.toLowerCase() === swatch.toLowerCase()
                    ? 'ring-2 ring-white scale-105 z-10'
                    : 'border border-white/10 hover:scale-105'
                }`}
                style={{ backgroundColor: swatch }}
                title={swatch}
              />
            ))}
          </div>

          {quickGenerators && quickGenerators.length > 0 && (
            <div className="pt-1 border-t border-[#232834]">
              <p className="text-[11px] font-medium text-slate-400 mb-1.5">
                Quick Texture Templates
              </p>
              <div className="flex flex-wrap gap-1.5">
                {quickGenerators.map((gen) => (
                  <button
                    key={gen.label}
                    type="button"
                    onClick={() => {
                      commitHistory(grid);
                      gen.onClick();
                    }}
                    className="px-2 py-1 text-[11px] font-medium rounded bg-[#1D222D] hover:bg-[#262D3B] text-slate-300 border border-[#2B3242] transition-colors whitespace-nowrap shrink-0"
                  >
                    {gen.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
