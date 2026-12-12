import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Copy,
  Flame,
  Grid3X3,
  LayoutGrid,
  Play,
  Plus,
  Square,
  SquareMousePointer,
  Trash2,
  Type,
  Wrench,
} from 'lucide-react';
import {
  CustomUiScreen,
  ModProject,
  SlotRole,
  UiTheme,
  UiWidget,
  UiWidgetType,
} from '../types/mod';
import { sanitizeRegistryName } from '../data/presets';
import { PixelThumb } from './PixelThumb';

const CANVAS_SCALE = 3; // 1 Minecraft GUI px = 3 screen px (176x166 -> 528x498)

interface UiDesignerProps {
  project: ModProject;
  selectedId: string;
  onSelect: (id: string) => void;
  onUpdate: (screen: CustomUiScreen) => void;
  onAdd: () => void;
  onDuplicate: (screen: CustomUiScreen) => void;
  onDelete: (id: string) => void;
}

export const UiDesigner: React.FC<UiDesignerProps> = ({
  project,
  selectedId,
  onSelect,
  onUpdate,
  onAdd,
  onDuplicate,
  onDelete,
}) => {
  const screen = project.screens.find((s) => s.id === selectedId) || project.screens[0];
  const [selectedWidgetId, setSelectedWidgetId] = useState<string | null>(
    screen?.widgets[0]?.id ?? null
  );
  const [snapToGrid, setSnapToGrid] = useState<boolean>(true);
  const [playtestMode, setPlaytestMode] = useState<boolean>(false);
  const [simProgress, setSimProgress] = useState<number>(62);
  const [simEnergy, setSimEnergy] = useState<number>(78);
  const [lastActionNotice, setLastActionNotice] = useState<string>('');
  const [hoveredWidgetId, setHoveredWidgetId] = useState<string | null>(null);

  const dragRef = useRef<{
    widgetId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    if (!playtestMode) return;
    const timer = window.setInterval(() => {
      setSimProgress((p) => (p >= 100 ? 0 : p + 4));
    }, 140);
    return () => window.clearInterval(timer);
  }, [playtestMode]);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (!dragRef.current || !screen) return;
      const { widgetId, startClientX, startClientY, origX, origY } = dragRef.current;
      const widget = screen.widgets.find((w) => w.id === widgetId);
      if (!widget) return;

      const dx = Math.round((e.clientX - startClientX) / CANVAS_SCALE);
      const dy = Math.round((e.clientY - startClientY) / CANVAS_SCALE);
      let nextX = origX + dx;
      let nextY = origY + dy;

      if (snapToGrid) {
        nextX = Math.round(nextX / 2) * 2;
        nextY = Math.round(nextY / 2) * 2;
      }

      nextX = Math.max(4, Math.min(screen.width - widget.width - 4, nextX));
      nextY = Math.max(4, Math.min(screen.height - widget.height - 4, nextY));

      onUpdate({
        ...screen,
        widgets: screen.widgets.map((w) => (w.id === widgetId ? { ...w, x: nextX, y: nextY } : w)),
      });
    };

    const handlePointerUp = () => {
      dragRef.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [screen, snapToGrid, onUpdate]);

  if (!screen) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
        <p className="text-base font-medium text-slate-200 mb-2">No UI screens yet</p>
        <p className="text-sm text-slate-400 mb-4 max-w-sm">
          Visually lay out Minecraft container GUIs with item slots, progress bars, energy meters, and buttons.
        </p>
        <button
          type="button"
          onClick={onAdd}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Create First UI Screen</span>
        </button>
      </div>
    );
  }

  const selectedWidget = screen.widgets.find((w) => w.id === selectedWidgetId) || null;

  const addWidget = (type: UiWidgetType) => {
    const id = `w_${type}_${Date.now().toString(36)}`;
    let next: UiWidget;
    if (type === 'slot') {
      next = { id, type, label: 'Item Slot', x: 79, y: 34, width: 18, height: 18, slotRole: 'input' };
    } else if (type === 'progress') {
      next = { id, type, label: 'Progress Arrow', x: 76, y: 36, width: 24, height: 17, accentColor: '#22c55e' };
    } else if (type === 'energy') {
      next = { id, type, label: 'Energy Bar', x: 16, y: 20, width: 14, height: 48, accentColor: '#14b8a6' };
    } else if (type === 'button') {
      next = { id, type, label: 'Craft', x: 118, y: 34, width: 42, height: 20, action: 'craft' };
    } else if (type === 'label') {
      next = { id, type, label: 'Status Text', x: 10, y: 8, width: 84, height: 12 };
    } else {
      next = { id, type: 'player_inventory', label: 'Player Inventory', x: 7, y: Math.max(8, screen.height - 83), width: 162, height: 76 };
    }

    onUpdate({ ...screen, widgets: [...screen.widgets, next] });
    setSelectedWidgetId(id);
  };

  const updateWidget = (patch: Partial<UiWidget>) => {
    if (!selectedWidget) return;
    onUpdate({
      ...screen,
      widgets: screen.widgets.map((w) => (w.id === selectedWidget.id ? { ...w, ...patch } : w)),
    });
  };

  const deleteWidget = (id: string) => {
    onUpdate({
      ...screen,
      widgets: screen.widgets.filter((w) => w.id !== id),
    });
    if (selectedWidgetId === id) setSelectedWidgetId(null);
  };

  const panelThemeClass =
    screen.theme === 'stone'
      ? 'mc-gui-stone text-[#3f3f3f]'
      : screen.theme === 'dark'
      ? 'mc-gui-dark text-slate-200'
      : 'mc-gui-runic text-violet-100';

  const slotThemeClass =
    screen.theme === 'stone'
      ? 'mc-slot-stone'
      : screen.theme === 'dark'
      ? 'mc-slot-dark'
      : 'mc-slot-runic';

  const buttonThemeClass =
    screen.theme === 'stone' ? 'mc-button-stone text-[#2a2a2a]' : 'mc-button-dark text-slate-100';

  const sampleItem = project.items[0];
  const sampleOutput = project.items[1] || project.items[0];

  const paletteItems: Array<{ type: UiWidgetType; label: string; icon: React.ReactNode }> = [
    { type: 'slot', label: 'Item Slot', icon: <Square className="w-3.5 h-3.5" /> },
    { type: 'progress', label: 'Progress Arrow', icon: <ArrowRight className="w-3.5 h-3.5" /> },
    { type: 'energy', label: 'Energy Gauge', icon: <Flame className="w-3.5 h-3.5" /> },
    { type: 'button', label: 'Action Button', icon: <SquareMousePointer className="w-3.5 h-3.5" /> },
    { type: 'label', label: 'Text Label', icon: <Type className="w-3.5 h-3.5" /> },
    { type: 'player_inventory', label: 'Player Inv Grid', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[248px_minmax(0,1fr)_328px] divide-y lg:divide-y-0 lg:divide-x divide-[#222733]">
      {/* Left Rail: Screens + Widget Palette */}
      <aside className="flex flex-col min-h-0 bg-[#14171F]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#222733]">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="font-semibold text-slate-200">UI Screens</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{project.screens.length}</span>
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

        <div className="p-2 space-y-1 max-h-[190px] overflow-y-auto border-b border-[#222733]">
          {project.screens.map((sc) => {
            const active = sc.id === screen.id;
            return (
              <div
                key={sc.id}
                onClick={() => {
                  onSelect(sc.id);
                  setSelectedWidgetId(sc.widgets[0]?.id ?? null);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && onSelect(sc.id)}
                className={`group flex items-center justify-between px-2.5 py-2 rounded-lg cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#1F2532] text-slate-100 border border-[#323B4E]'
                    : 'text-slate-300 hover:bg-[#191D27] border border-transparent'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium truncate">{sc.name}</p>
                  <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                    {sc.width}×{sc.height} · {sc.widgets.length} widgets
                  </p>
                </div>
                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDuplicate(sc);
                    }}
                    title="Duplicate screen"
                    className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-[#2A3142]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {project.screens.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(sc.id);
                      }}
                      title="Delete screen"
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

        {/* Widget Palette */}
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          <p className="text-[11px] font-medium text-slate-400">Add UI Component</p>
          <div className="grid grid-cols-1 gap-1.5">
            {paletteItems.map((item) => (
              <button
                key={item.type}
                type="button"
                onClick={() => addWidget(item.type)}
                className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-[#1A1E28] hover:bg-[#222836] border border-[#262C3B] text-xs font-medium text-slate-200 transition-colors text-left"
              >
                <span className="text-emerald-400">{item.icon}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          <div className="pt-3 border-t border-[#222733] space-y-1">
            <p className="text-[11px] font-medium text-slate-400 mb-1.5">Screen Layers</p>
            {screen.widgets.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => setSelectedWidgetId(w.id)}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs transition-colors ${
                  selectedWidgetId === w.id
                    ? 'bg-emerald-600/20 text-emerald-200 border border-emerald-500/40'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-[#191E28] border border-transparent'
                }`}
              >
                <span className="truncate">{w.label}</span>
                <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                  {w.x},{w.y}
                </span>
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Center Stage: Interactive Drag-and-Drop Minecraft GUI Canvas */}
      <section className="flex flex-col min-h-0 bg-[#0E1117]">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[#222733] bg-[#14171F]">
          <div className="flex items-center gap-1 bg-[#0F1218] p-1 rounded-lg border border-[#252A36]">
            <button
              type="button"
              onClick={() => setPlaytestMode(false)}
              className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                !playtestMode ? 'bg-[#252C3C] text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Design Layout</span>
            </button>
            <button
              type="button"
              onClick={() => setPlaytestMode(true)}
              className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                playtestMode ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Play className="w-3.5 h-3.5" />
              <span>Test Interactive UI</span>
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs">
            {playtestMode ? (
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 text-slate-400">
                  <span>Energy</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={simEnergy}
                    onChange={(e) => setSimEnergy(Number(e.target.value))}
                    className="w-20 accent-emerald-500"
                  />
                </label>
                {lastActionNotice && (
                  <span className="font-mono text-[11px] text-emerald-300">{lastActionNotice}</span>
                )}
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setSnapToGrid((v) => !v)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs transition-colors ${
                    snapToGrid
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-[#272D3B] bg-[#161A23] text-slate-400'
                  }`}
                >
                  <Grid3X3 className="w-3.5 h-3.5" />
                  <span>2px Snap</span>
                </button>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {screen.width} × {screen.height} GUI px (3× zoom)
                </span>
              </>
            )}
          </div>
        </div>

        {/* Canvas Workspace */}
        <div
          className="flex-1 overflow-auto flex items-center justify-center p-8"
          style={{
            backgroundImage: 'radial-gradient(#242936 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
          onClick={() => !playtestMode && setSelectedWidgetId(null)}
        >
          <div
            className={`relative select-none rounded-[4px] transition-shadow ${panelThemeClass}`}
            style={{
              width: screen.width * CANVAS_SCALE,
              height: screen.height * CANVAS_SCALE,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Optional snap grid overlay in design mode */}
            {!playtestMode && snapToGrid && (
              <div
                className="pointer-events-none absolute inset-0 opacity-15"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, #000 1px, transparent 1px), linear-gradient(to bottom, #000 1px, transparent 1px)',
                  backgroundSize: `${9 * CANVAS_SCALE}px ${9 * CANVAS_SCALE}px`,
                }}
              />
            )}

            {screen.widgets.map((widget) => {
              const isSelected = !playtestMode && selectedWidgetId === widget.id;
              const isHovered = playtestMode && hoveredWidgetId === widget.id;

              const handleDown = (e: React.PointerEvent) => {
                e.stopPropagation();
                if (playtestMode) {
                  if (widget.type === 'button') {
                    setSimProgress(100);
                    setSimEnergy((en) => Math.max(0, en - 10));
                    setLastActionNotice(`Triggered "${widget.label}" (${widget.action || 'craft'})`);
                  }
                  return;
                }
                setSelectedWidgetId(widget.id);
                dragRef.current = {
                  widgetId: widget.id,
                  startClientX: e.clientX,
                  startClientY: e.clientY,
                  origX: widget.x,
                  origY: widget.y,
                };
              };

              return (
                <div
                  key={widget.id}
                  onPointerDown={handleDown}
                  onPointerEnter={() => playtestMode && setHoveredWidgetId(widget.id)}
                  onPointerLeave={() => playtestMode && setHoveredWidgetId(null)}
                  style={{
                    left: widget.x * CANVAS_SCALE,
                    top: widget.y * CANVAS_SCALE,
                    width: widget.width * CANVAS_SCALE,
                    height: widget.height * CANVAS_SCALE,
                  }}
                  className={`absolute ${
                    playtestMode ? 'cursor-pointer' : 'cursor-move'
                  } ${
                    isSelected
                      ? 'ring-2 ring-emerald-400 ring-offset-1 ring-offset-black/40 z-20'
                      : 'z-10'
                  }`}
                >
                  {widget.type === 'slot' && (
                    <div
                      className={`w-full h-full flex items-center justify-center relative ${slotThemeClass}`}
                    >
                      {playtestMode && widget.slotRole === 'input' && sampleItem && (
                        <PixelThumb grid={sampleItem.texture} size={36} />
                      )}
                      {playtestMode && widget.slotRole === 'output' && sampleOutput && (
                        <PixelThumb grid={sampleOutput.texture} size={36} />
                      )}
                      {!playtestMode && (
                        <span className="font-mono text-[9px] uppercase tracking-tight opacity-60">
                          {widget.slotRole?.slice(0, 3) || 'slt'}
                        </span>
                      )}
                      {isHovered && (
                        <div className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap bg-[#100414] border-2 border-[#381466] px-2 py-0.5 text-[11px] font-mono text-slate-100 z-30 shadow-lg">
                          {widget.label}
                        </div>
                      )}
                    </div>
                  )}

                  {widget.type === 'progress' && (
                    <div className="w-full h-full flex items-center justify-center relative">
                      <svg viewBox="0 0 24 17" className="w-full h-full pixelated">
                        <path
                          d="M0 5h14V1l10 7.5L14 16v-4H0V5z"
                          fill={screen.theme === 'stone' ? '#8b8b8b' : '#1b1e26'}
                        />
                        <clipPath id={`clip_${widget.id}`}>
                          <rect
                            x="0"
                            y="0"
                            width={((playtestMode ? simProgress : 65) / 100) * 24}
                            height="17"
                          />
                        </clipPath>
                        <path
                          d="M0 5h14V1l10 7.5L14 16v-4H0V5z"
                          fill={widget.accentColor || '#22c55e'}
                          clipPath={`url(#clip_${widget.id})`}
                        />
                      </svg>
                    </div>
                  )}

                  {widget.type === 'energy' && (
                    <div
                      className={`w-full h-full relative overflow-hidden p-[3px] flex flex-col justify-end ${slotThemeClass}`}
                    >
                      <div
                        className="w-full transition-all duration-150"
                        style={{
                          height: `${playtestMode ? simEnergy : 72}%`,
                          backgroundColor: widget.accentColor || '#14b8a6',
                        }}
                      />
                      {isHovered && (
                        <div className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap bg-[#100414] border-2 border-[#381466] px-2 py-0.5 text-[11px] font-mono text-cyan-200 z-30">
                          {widget.label}: {simEnergy * 100} / 10,000 FE
                        </div>
                      )}
                    </div>
                  )}

                  {widget.type === 'button' && (
                    <div
                      className={`w-full h-full flex items-center justify-center font-mono text-xs font-semibold transition-colors ${buttonThemeClass}`}
                    >
                      <span className="truncate px-1">{widget.label}</span>
                    </div>
                  )}

                  {widget.type === 'label' && (
                    <div className="w-full h-full flex items-center font-mono text-[13px] font-semibold leading-none whitespace-nowrap">
                      {widget.label}
                    </div>
                  )}

                  {widget.type === 'player_inventory' && (
                    <div className="w-full h-full flex flex-col justify-between">
                      <div className="grid grid-cols-9 gap-0">
                        {Array.from({ length: 27 }).map((_, i) => (
                          <div
                            key={i}
                            className={slotThemeClass}
                            style={{ width: 18 * CANVAS_SCALE, height: 18 * CANVAS_SCALE }}
                          />
                        ))}
                      </div>
                      <div className="grid grid-cols-9 gap-0">
                        {Array.from({ length: 9 }).map((_, i) => (
                          <div
                            key={i}
                            className={slotThemeClass}
                            style={{ width: 18 * CANVAS_SCALE, height: 18 * CANVAS_SCALE }}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Right Inspector: Screen Settings & Selected Widget */}
      <aside className="flex flex-col min-h-0 bg-[#14171F] overflow-y-auto p-4 space-y-5">
        <div className="space-y-3">
          <p className="text-xs font-semibold text-slate-200">Screen Container Settings</p>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Screen Title</label>
            <input
              type="text"
              value={screen.name}
              onChange={(e) =>
                onUpdate({
                  ...screen,
                  name: e.target.value,
                  registryName: sanitizeRegistryName(e.target.value),
                })
              }
              className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-3 py-1.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Bound Mod Block</label>
            <select
              value={screen.linkedBlockId}
              onChange={(e) => onUpdate({ ...screen, linkedBlockId: e.target.value })}
              className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
            >
              <option value="">None (Standalone Screen)</option>
              {project.blocks.map((b) => (
                <option key={b.id} value={b.id}>
                  Right-click {b.name} ({project.meta.modId}:{b.registryName})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">GUI Texture Theme</label>
            <div className="grid grid-cols-3 gap-1 bg-[#0F1218] p-1 rounded-lg border border-[#282E3C]">
              {(['stone', 'dark', 'runic'] as UiTheme[]).map((theme) => (
                <button
                  key={theme}
                  type="button"
                  onClick={() => onUpdate({ ...screen, theme })}
                  className={`py-1 rounded text-xs font-medium capitalize transition-colors ${
                    screen.theme === theme
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {theme}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Width (px)</label>
              <input
                type="number"
                min={140}
                max={256}
                value={screen.width}
                onChange={(e) =>
                  onUpdate({
                    ...screen,
                    width: Math.max(140, Math.min(256, Number(e.target.value) || 176)),
                  })
                }
                className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-200 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Height (px)</label>
              <input
                type="number"
                min={100}
                max={220}
                value={screen.height}
                onChange={(e) =>
                  onUpdate({
                    ...screen,
                    height: Math.max(100, Math.min(220, Number(e.target.value) || 166)),
                  })
                }
                className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-200 tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* Selected Widget Properties */}
        <div className="pt-4 border-t border-[#222733] space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-200">Selected Widget</p>
            {selectedWidget && (
              <button
                type="button"
                onClick={() => deleteWidget(selectedWidget.id)}
                className="flex items-center gap-1 text-[11px] text-rose-400 hover:text-rose-300"
              >
                <Trash2 className="w-3 h-3" />
                <span>Remove</span>
              </button>
            )}
          </div>

          {selectedWidget ? (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Label / Tooltip</label>
                <input
                  type="text"
                  value={selectedWidget.label}
                  onChange={(e) => updateWidget({ label: e.target.value })}
                  className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {(['x', 'y', 'width', 'height'] as const).map((prop) => (
                  <div key={prop}>
                    <label className="block text-[11px] text-slate-400 mb-1 uppercase">
                      {prop} (px)
                    </label>
                    <input
                      type="number"
                      value={selectedWidget[prop]}
                      onChange={(e) => updateWidget({ [prop]: Number(e.target.value) || 0 })}
                      className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1 text-xs font-mono text-slate-200 tabular-nums"
                    />
                  </div>
                ))}
              </div>

              {selectedWidget.type === 'slot' && (
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Container Slot Role</label>
                  <select
                    value={selectedWidget.slotRole || 'input'}
                    onChange={(e) => updateWidget({ slotRole: e.target.value as SlotRole })}
                    className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs text-slate-200 capitalize"
                  >
                    {(['input', 'output', 'fuel', 'catalyst'] as SlotRole[]).map((role) => (
                      <option key={role} value={role}>{role}</option>
                    ))}
                  </select>
                </div>
              )}

              {selectedWidget.type === 'button' && (
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Server Packet Action</label>
                  <select
                    value={selectedWidget.action || 'craft'}
                    onChange={(e) =>
                      updateWidget({
                        action: e.target.value as UiWidget['action'],
                      })
                    }
                    className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                  >
                    <option value="craft">Trigger Craft / Infuse</option>
                    <option value="smelt">Start Smelting Cycle</option>
                    <option value="clear">Clear Input Slots</option>
                    <option value="toggle_mode">Toggle Redstone Mode</option>
                  </select>
                </div>
              )}

              {(selectedWidget.type === 'energy' || selectedWidget.type === 'progress') && (
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Fill Accent Color</label>
                  <label className="flex items-center gap-2 bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 cursor-pointer">
                    <span
                      className="w-4 h-4 rounded border border-white/20"
                      style={{ backgroundColor: selectedWidget.accentColor || '#22c55e' }}
                    />
                    <span className="font-mono text-xs text-slate-200 uppercase">
                      {selectedWidget.accentColor || '#22c55e'}
                    </span>
                    <input
                      type="color"
                      value={selectedWidget.accentColor || '#22c55e'}
                      onChange={(e) => updateWidget({ accentColor: e.target.value })}
                      className="sr-only"
                    />
                  </label>
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              Click any widget on the GUI canvas to inspect coordinates and bindings, or drag it to reposition.
            </p>
          )}
        </div>
      </aside>
    </div>
  );
};
