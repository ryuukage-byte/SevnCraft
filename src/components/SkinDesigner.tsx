import React, { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FlipHorizontal2,
  PaintBucket,
  Pencil,
  Pipette,
  Plus,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import { MinecraftSkin, ModProject } from '../types/mod';
import {
  SkinFaceId,
  SkinLayerId,
  SkinPartId,
  SkinPresetId,
  decodeSkinPngFile,
  encodeSkinToPngBytes,
  generateSkinPreset,
  getSkinFaceRect,
  renderSkinToCanvas,
} from '../utils/skinEngine';
import { SkinViewport3D } from './SkinViewport3D';

type SkinTool = 'pencil' | 'eraser' | 'fill' | 'eyedropper';

const PART_OPTIONS: Array<{ id: SkinPartId; label: string }> = [
  { id: 'head', label: 'Head' },
  { id: 'body', label: 'Torso' },
  { id: 'rightArm', label: 'Right Arm' },
  { id: 'leftArm', label: 'Left Arm' },
  { id: 'rightLeg', label: 'Right Leg' },
  { id: 'leftLeg', label: 'Left Leg' },
];

const FACE_OPTIONS: SkinFaceId[] = ['front', 'back', 'left', 'right', 'top', 'bottom'];

const SKIN_SWATCHES = [
  '#f8fafc', '#e0b899', '#d6a482', '#a87c4f', '#5c3c24', '#2b2430',
  '#0f172a', '#1e293b', '#334155', '#64748b', '#ef4444', '#f97316',
  '#f59e0b', '#fbbf24', '#22c55e', '#10b981', '#14b8a6', '#2dd4bf',
  '#38bdf8', '#3b82f6', '#6366f1', '#8b5cf6', '#ec4899', '#1f5132',
];

interface SkinDesignerProps {
  project: ModProject;
  selectedId: string;
  onSelect: (id: string) => void;
  onUpdate: (skin: MinecraftSkin) => void;
  onAdd: () => void;
  onDuplicate: (skin: MinecraftSkin) => void;
  onDelete: (id: string) => void;
}

const SkinAtlasPreview: React.FC<{ pixels: string[] }> = ({ pixels }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) renderSkinToCanvas(pixels, ref.current);
  }, [pixels]);
  return (
    <canvas
      ref={ref}
      width={64}
      height={64}
      className="w-full aspect-square pixelated rounded border border-[#2A3142] bg-[#10131A]"
    />
  );
};

export const SkinDesigner: React.FC<SkinDesignerProps> = ({
  project,
  selectedId,
  onSelect,
  onUpdate,
  onAdd,
  onDuplicate,
  onDelete,
}) => {
  const skin = project.skins.find((s) => s.id === selectedId) || project.skins[0];
  const [selectedPart, setSelectedPart] = useState<SkinPartId>('head');
  const [selectedFace, setSelectedFace] = useState<SkinFaceId>('front');
  const [layer, setLayer] = useState<SkinLayerId>('base');
  const [showOverlay, setShowOverlay] = useState(true);
  const [tool, setTool] = useState<SkinTool>('pencil');
  const [color, setColor] = useState('#2dd4bf');
  const [mirrorX, setMirrorX] = useState(false);
  const [history, setHistory] = useState<string[][]>([]);
  const [importNotice, setImportNotice] = useState('');
  const [visibleParts, setVisibleParts] = useState<Record<SkinPartId, boolean>>({
    head: true,
    body: true,
    rightArm: true,
    leftArm: true,
    rightLeg: true,
    leftLeg: true,
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const drawingRef = useRef(false);
  const snapshotRef = useRef<string[] | null>(null);
  const pixelsRef = useRef<string[]>(skin?.pixels || []);
  pixelsRef.current = skin?.pixels || [];

  useEffect(() => {
    const up = () => {
      if (drawingRef.current && snapshotRef.current) {
        const snap = snapshotRef.current;
        setHistory((h) => [...h.slice(-18), snap]);
      }
      drawingRef.current = false;
      snapshotRef.current = null;
    };
    window.addEventListener('pointerup', up);
    return () => window.removeEventListener('pointerup', up);
  }, []);

  if (!skin) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
        <p className="text-base font-medium text-slate-200 mb-2">No Minecraft skins yet</p>
        <p className="text-sm text-slate-400 mb-4 max-w-sm">
          Design a custom 64×64 Java/Bedrock Minecraft player skin or import an existing skin PNG to edit.
        </p>
        <button
          type="button"
          onClick={onAdd}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium"
        >
          <Plus className="w-4 h-4" />
          <span>Create First Skin</span>
        </button>
      </div>
    );
  }

  const faceRect = getSkinFaceRect(selectedPart, layer, selectedFace, skin.slimModel);

  const paintLocalPixel = (lx: number, ly: number) => {
    const gx = faceRect.x + lx;
    const gy = faceRect.y + ly;
    const current = pixelsRef.current;
    const idx = gy * 64 + gx;

    if (tool === 'eyedropper') {
      const picked = current[idx];
      if (picked) {
        setColor(picked);
        setTool('pencil');
      }
      return;
    }

    if (tool === 'fill') {
      setHistory((h) => [...h.slice(-18), [...current]]);
      const next = [...current];
      const target = next[idx];
      if (target === color) return;
      const stack: Array<[number, number]> = [[lx, ly]];
      const visited = new Set<number>();
      while (stack.length > 0) {
        const [cx, cy] = stack.pop()!;
        const key = cy * faceRect.w + cx;
        if (cx < 0 || cx >= faceRect.w || cy < 0 || cy >= faceRect.h || visited.has(key)) continue;
        const gIdx = (faceRect.y + cy) * 64 + (faceRect.x + cx);
        if (next[gIdx] !== target) continue;
        visited.add(key);
        next[gIdx] = color;
        stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
      }
      onUpdate({ ...skin, pixels: next });
      return;
    }

    const next = [...current];
    const paintVal = tool === 'eraser' ? (layer === 'overlay' ? '' : '#d6a482') : color;
    const coords: Array<[number, number]> = [[lx, ly]];
    if (mirrorX) coords.push([faceRect.w - 1 - lx, ly]);

    let changed = false;
    coords.forEach(([px, py]) => {
      const gIdx = (faceRect.y + py) * 64 + (faceRect.x + px);
      if (next[gIdx] !== paintVal) {
        next[gIdx] = paintVal;
        changed = true;
      }
    });
    if (changed) onUpdate({ ...skin, pixels: next });
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    onUpdate({ ...skin, pixels: prev });
  };

  const handleDownloadSkinPng = () => {
    const bytes = encodeSkinToPngBytes(skin.pixels);
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy], { type: 'image/png' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${skin.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_skin_64x64.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportSkinPng = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const decoded = await decodeSkinPngFile(file);
      setHistory((h) => [...h.slice(-18), [...skin.pixels]]);
      onUpdate({
        ...skin,
        name: file.name.replace(/\.png$/i, ''),
        pixels: decoded,
      });
      setImportNotice(`Loaded ${file.name} (64×64 ready)`);
      window.setTimeout(() => setImportNotice(''), 3500);
    } catch {
      setImportNotice('Could not read PNG file. Use a 64×64 or 64×32 Minecraft skin PNG.');
    }
    e.target.value = '';
  };

  const applyPreset = (preset: SkinPresetId) => {
    setHistory((h) => [...h.slice(-18), [...skin.pixels]]);
    onUpdate({
      ...skin,
      pixels: generateSkinPreset(preset, skin.slimModel),
    });
  };

  const cellPx = Math.min(28, Math.floor(224 / Math.max(faceRect.w, faceRect.h)));

  return (
    <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[248px_minmax(0,1fr)_328px] divide-y lg:divide-y-0 lg:divide-x divide-[#222733]">
      {/* Left Skin Library */}
      <aside className="flex flex-col min-h-0 bg-[#14171F]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#222733]">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="font-semibold text-slate-200">Skins</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{project.skins.length}</span>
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
          {project.skins.map((sk) => {
            const active = sk.id === skin.id;
            return (
              <div
                key={sk.id}
                onClick={() => onSelect(sk.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && onSelect(sk.id)}
                className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#1F2532] text-slate-100 border border-[#323B4E]'
                    : 'text-slate-300 hover:bg-[#191D27] border border-transparent'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium truncate">{sk.name}</p>
                  <p className="text-[11px] font-mono text-slate-500">
                    {sk.slimModel ? 'Slim 3px' : 'Classic 4px'} · 64×64
                  </p>
                </div>
                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDuplicate(sk);
                    }}
                    title="Duplicate skin"
                    className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-[#2A3142]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {project.skins.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(sk.id);
                      }}
                      title="Delete skin"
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

        {/* Quick Import & Export PNG Actions */}
        <div className="p-3 border-t border-[#222733] space-y-2">
          <button
            type="button"
            onClick={handleDownloadSkinPng}
            className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export 64×64 Skin (.png)</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#1A1F2B] hover:bg-[#232A3A] border border-[#2B3242] text-xs font-medium text-slate-200 transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import Existing Skin (.png)</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png"
            onChange={handleImportSkinPng}
            className="hidden"
          />
          {importNotice && <p className="text-[11px] text-emerald-300">{importNotice}</p>}
        </div>
      </aside>

      {/* Center Stage: 3D Player Skin Viewport + Focused Limb Face Painter */}
      <section className="flex flex-col min-h-0 overflow-y-auto p-4 gap-4 bg-[#101319]">
        <div className="h-[340px] xl:h-[380px] shrink-0">
          <SkinViewport3D
            skin={skin}
            showOverlay={showOverlay}
            onToggleOverlay={() => setShowOverlay((v) => !v)}
            visibleParts={visibleParts}
          />
        </div>

        {/* Limb & Face Pixel Painter */}
        <div className="rounded-xl border border-[#232834] bg-[#161922] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#232834]">
            <div className="flex flex-wrap items-center gap-1 bg-[#11141B] p-1 rounded-lg border border-[#232834]">
              {PART_OPTIONS.map((part) => (
                <button
                  key={part.id}
                  type="button"
                  onClick={() => setSelectedPart(part.id)}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selectedPart === part.id
                      ? 'bg-[#252B3A] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {part.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 bg-[#11141B] p-1 rounded-lg border border-[#232834]">
              <button
                type="button"
                onClick={() => setLayer('base')}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                  layer === 'base' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Base Skin
              </button>
              <button
                type="button"
                onClick={() => {
                  setLayer('overlay');
                  setShowOverlay(true);
                }}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                  layer === 'overlay' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Outer Overlay
              </button>
            </div>
          </div>

          {/* Face selector & Tools */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 bg-[#11141B] p-1 rounded-lg border border-[#232834]">
              {FACE_OPTIONS.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setSelectedFace(f)}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium capitalize transition-colors ${
                    selectedFace === f
                      ? 'bg-[#283044] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'pencil' as SkinTool, icon: <Pencil className="w-3.5 h-3.5" />, label: 'Draw' },
                  { id: 'fill' as SkinTool, icon: <PaintBucket className="w-3.5 h-3.5" />, label: 'Fill' },
                  { id: 'eyedropper' as SkinTool, icon: <Pipette className="w-3.5 h-3.5" />, label: 'Pick' },
                  { id: 'eraser' as SkinTool, icon: <Eraser className="w-3.5 h-3.5" />, label: 'Erase' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTool(t.id)}
                  title={t.label}
                  className={`p-1.5 rounded border transition-colors ${
                    tool === t.id
                      ? 'bg-emerald-600 border-emerald-500 text-white'
                      : 'bg-[#12151D] border-[#252B39] text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {t.icon}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setMirrorX((v) => !v)}
                title="Mirror Horizontal"
                className={`p-1.5 rounded border transition-colors ${
                  mirrorX
                    ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                    : 'bg-[#12151D] border-[#252B39] text-slate-400 hover:text-slate-100'
                }`}
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleUndo}
                disabled={history.length === 0}
                title="Undo"
                className="p-1.5 rounded border bg-[#12151D] border-[#252B39] text-slate-300 disabled:opacity-35"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Paint Grid + Color Swatches */}
          <div className="flex flex-col sm:flex-row items-start gap-4">
            <div className="flex flex-col items-center gap-1.5 shrink-0">
              <div
                className="select-none touch-none rounded-lg overflow-hidden border border-[#2C3344]"
                style={{
                  width: faceRect.w * cellPx,
                  height: faceRect.h * cellPx,
                  backgroundImage:
                    'linear-gradient(45deg, #1a1e28 25%, transparent 25%), linear-gradient(-45deg, #1a1e28 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1a1e28 75%), linear-gradient(-45deg, transparent 75%, #1a1e28 75%)',
                  backgroundSize: '14px 14px',
                  backgroundColor: '#11141b',
                }}
              >
                <div
                  className="grid w-full h-full"
                  style={{
                    gridTemplateColumns: `repeat(${faceRect.w}, minmax(0, 1fr))`,
                    gridTemplateRows: `repeat(${faceRect.h}, minmax(0, 1fr))`,
                  }}
                >
                  {Array.from({ length: faceRect.w * faceRect.h }).map((_, idx) => {
                    const lx = idx % faceRect.w;
                    const ly = Math.floor(idx / faceRect.w);
                    const pxColor = skin.pixels[(faceRect.y + ly) * 64 + (faceRect.x + lx)];
                    return (
                      <div
                        key={idx}
                        onPointerDown={(e) => {
                          e.preventDefault();
                          if (tool === 'pencil' || tool === 'eraser') {
                            drawingRef.current = true;
                            snapshotRef.current = [...skin.pixels];
                          }
                          paintLocalPixel(lx, ly);
                        }}
                        onPointerEnter={() => {
                          if (drawingRef.current) paintLocalPixel(lx, ly);
                        }}
                        className="cursor-crosshair border-[0.5px] border-white/[0.07]"
                        style={{ backgroundColor: pxColor || 'transparent' }}
                      />
                    );
                  })}
                </div>
              </div>
              <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                UV ({faceRect.x}, {faceRect.y}) · {faceRect.w}×{faceRect.h}px
              </span>
            </div>

            <div className="flex-1 min-w-0 space-y-3 w-full">
              <label className="flex items-center gap-2 bg-[#11141B] border border-[#262C3A] rounded-lg px-2.5 py-1.5 cursor-pointer">
                <span
                  className="w-5 h-5 rounded border border-white/20 shrink-0"
                  style={{ backgroundColor: color }}
                />
                <span className="font-mono text-xs text-slate-200 uppercase">{color}</span>
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="sr-only"
                />
              </label>

              <div className="grid grid-cols-8 gap-1">
                {SKIN_SWATCHES.map((sw) => (
                  <button
                    key={sw}
                    type="button"
                    onClick={() => {
                      setColor(sw);
                      if (tool === 'eraser') setTool('pencil');
                    }}
                    className={`h-6 rounded ${
                      color.toLowerCase() === sw.toLowerCase()
                        ? 'ring-2 ring-white scale-105'
                        : 'border border-white/10 hover:scale-105'
                    }`}
                    style={{ backgroundColor: sw }}
                  />
                ))}
              </div>

              <div className="pt-2 border-t border-[#232834]">
                <p className="text-[11px] font-medium text-slate-400 mb-1.5">Starter Skin Presets</p>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'emerald_knight' as SkinPresetId, label: 'Emerald Knight' },
                      { id: 'cyber_explorer' as SkinPresetId, label: 'Cyber Explorer' },
                      { id: 'forest_ranger' as SkinPresetId, label: 'Forest Ranger' },
                      { id: 'classic_blank' as SkinPresetId, label: 'Classic Base' },
                    ] as const
                  ).map((pr) => (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => applyPreset(pr.id)}
                      className="px-2.5 py-1 rounded bg-[#1D222D] hover:bg-[#272E3D] border border-[#2C3445] text-[11px] font-medium text-slate-200 transition-colors"
                    >
                      {pr.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Right Skin Settings & Full 64x64 UV Sheet */}
      <aside className="flex flex-col min-h-0 bg-[#14171F] overflow-y-auto p-4 space-y-4">
        <div className="space-y-3">
          <p className="text-xs font-semibold text-slate-200">Skin Configuration</p>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Skin Name</label>
            <input
              type="text"
              value={skin.name}
              onChange={(e) => onUpdate({ ...skin, name: e.target.value })}
              className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-3 py-1.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Arm Model Format</label>
            <div className="grid grid-cols-2 gap-1 bg-[#0F1218] p-1 rounded-lg border border-[#282E3C]">
              <button
                type="button"
                onClick={() => onUpdate({ ...skin, slimModel: false })}
                className={`py-1.5 rounded text-xs font-medium transition-colors ${
                  !skin.slimModel ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Classic (4px)
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ ...skin, slimModel: true })}
                className={`py-1.5 rounded text-xs font-medium transition-colors ${
                  skin.slimModel ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Slim Alex (3px)
              </button>
            </div>
          </div>
        </div>

        {/* Limb Visibility Toggles (for painting inner sides easily) */}
        <div className="pt-3 border-t border-[#222733] space-y-2">
          <p className="text-xs font-semibold text-slate-200">3D Limb Visibility</p>
          <div className="grid grid-cols-2 gap-1.5">
            {PART_OPTIONS.map((p) => {
              const vis = visibleParts[p.id];
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setVisibleParts((prev) => ({ ...prev, [p.id]: !prev[p.id] }))}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-xs transition-colors ${
                    vis
                      ? 'bg-[#1B202C] border-[#2E3648] text-slate-200'
                      : 'bg-[#101319] border-[#222733] text-slate-500'
                  }`}
                >
                  <span>{p.label}</span>
                  {vis ? <Eye className="w-3.5 h-3.5 text-emerald-400" /> : <EyeOff className="w-3.5 h-3.5" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Full 64x64 UV Texture Atlas Preview */}
        <div className="pt-3 border-t border-[#222733] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-200">64×64 Skin Texture Map</span>
            <span className="font-mono text-[10px] text-slate-500">Java & Bedrock</span>
          </div>
          <SkinAtlasPreview pixels={skin.pixels} />
          <p className="text-[11px] text-slate-500 leading-relaxed">
            Ready to upload directly to Minecraft Launcher, Minecraft.net, or bundle inside your custom mod resources.
          </p>
        </div>
      </aside>
    </div>
  );
};
