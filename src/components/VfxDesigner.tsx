import React, { useState } from 'react';
import { Copy, Plus, Sparkles, Trash2 } from 'lucide-react';
import {
  CustomEffect,
  EffectArchetype,
  EffectSound,
  ImpactType,
  ModProject,
  ParticleShape,
  SlashPixelStyle,
  SwingEasing,
  SwingStyle,
} from '../types/mod';
import { sanitizeRegistryName } from '../data/presets';
import { VfxViewport3D } from './VfxViewport3D';

type InspectorTab = 'slash' | 'impact' | 'particles';

interface VfxDesignerProps {
  project: ModProject;
  selectedId: string;
  onSelect: (id: string) => void;
  onUpdate: (effect: CustomEffect) => void;
  onAdd: (preset?: Partial<CustomEffect>) => void;
  onDuplicate: (effect: CustomEffect) => void;
  onDelete: (id: string) => void;
}

const QUICK_ARCHETYPES: Array<{ label: string; patch: Partial<CustomEffect> }> = [
  {
    label: 'Katana Crescent',
    patch: {
      archetype: 'sword_slash',
      swingStyle: 'diagonal_right',
      easing: 'snap_out',
      slashPixelStyle: 'voxel_crescent',
      arcAngle: 170,
      arcRadius: 2.3,
      durationMs: 320,
      trailColorStart: '#5eead4',
      trailColorEnd: '#0d9488',
      impactType: 'cross_flash',
      impactColor: '#99f6e4',
      hitStopMs: 65,
      particleShape: 'pixel_spark',
      particleColor: '#2dd4bf',
      soundEffect: 'sweep_blade',
    },
  },
  {
    label: 'Double X-Slash',
    patch: {
      archetype: 'sword_slash',
      swingStyle: 'double_cross',
      easing: 'whip',
      slashPixelStyle: 'smooth_arc',
      arcAngle: 155,
      arcRadius: 2.2,
      durationMs: 380,
      trailColorStart: '#f43f5e',
      trailColorEnd: '#881337',
      impactType: 'cross_flash',
      impactColor: '#fda4af',
      hitStopMs: 85,
      particleShape: 'star_glint',
      particleColor: '#fb7185',
      soundEffect: 'sweep_blade',
    },
  },
  {
    label: 'Heavy Slam',
    patch: {
      archetype: 'ground_slam',
      swingStyle: 'overhead_chop',
      easing: 'heavy_windup',
      slashPixelStyle: 'runic_ribbon',
      arcAngle: 145,
      arcRadius: 2.7,
      durationMs: 540,
      trailColorStart: '#fde047',
      trailColorEnd: '#ea580c',
      impactType: 'ground_crater',
      impactColor: '#fb923c',
      impactScale: 2.2,
      hitStopMs: 120,
      cameraShake: 0.8,
      particleShape: 'flame_ember',
      particleColor: '#f59e0b',
      soundEffect: 'heavy_anvil',
    },
  },
  {
    label: '360° Whirlwind',
    patch: {
      archetype: 'spin_whirlwind',
      swingStyle: 'horizontal_sweep',
      easing: 'whip',
      slashPixelStyle: 'jagged_lightning',
      arcAngle: 340,
      arcRadius: 3.0,
      durationMs: 440,
      trailColorStart: '#c084fc',
      trailColorEnd: '#4338ca',
      impactType: 'void_implosion',
      impactColor: '#a855f7',
      hitStopMs: 75,
      particleShape: 'rune_cube',
      particleColor: '#c084fc',
      soundEffect: 'warden_sonic',
    },
  },
  {
    label: 'Lightning Thrust',
    patch: {
      archetype: 'pierce_thrust',
      swingStyle: 'thrust_lunge',
      easing: 'snap_out',
      slashPixelStyle: 'jagged_lightning',
      arcAngle: 85,
      arcRadius: 2.8,
      durationMs: 280,
      trailColorStart: '#38bdf8',
      trailColorEnd: '#1d4ed8',
      impactType: 'shockwave_ring',
      impactColor: '#7dd3fc',
      hitStopMs: 90,
      particleShape: 'star_glint',
      particleColor: '#38bdf8',
      soundEffect: 'thunder_crack',
    },
  },
];

export const VfxDesigner: React.FC<VfxDesignerProps> = ({
  project,
  selectedId,
  onSelect,
  onUpdate,
  onAdd,
  onDuplicate,
  onDelete,
}) => {
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('slash');
  const [liveProgress, setLiveProgress] = useState(0);

  const effect = project.effects.find((e) => e.id === selectedId) || project.effects[0];

  if (!effect) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
        <p className="text-base font-medium text-slate-200 mb-2">No combat VFX yet</p>
        <p className="text-sm text-slate-400 mb-4 max-w-sm">
          Design custom sword slash trails, swing animations, hit-stop freezes, impact bursts, and particles for your Minecraft weapons.
        </p>
        <button
          type="button"
          onClick={() => onAdd()}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium"
        >
          <Plus className="w-4 h-4" />
          <span>Create First Slash Effect</span>
        </button>
      </div>
    );
  }

  const linkedItem = project.items.find((i) => i.id === effect.linkedItemId) || project.items[0];
  const windupMs = Math.round(effect.durationMs * 0.22);
  const slashMs = Math.round(effect.durationMs * 0.52);
  const recoveryMs = Math.max(80, effect.durationMs - windupMs - slashMs + 180);

  return (
    <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[248px_minmax(0,1fr)_332px] divide-y lg:divide-y-0 lg:divide-x divide-[#222733]">
      {/* Left Effects Explorer */}
      <aside className="flex flex-col min-h-0 bg-[#14171F]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#222733]">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="font-semibold text-slate-200">Combat FX</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{project.effects.length}</span>
          </div>
          <button
            type="button"
            onClick={() => onAdd()}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {project.effects.map((fx) => {
            const active = fx.id === effect.id;
            return (
              <div
                key={fx.id}
                onClick={() => onSelect(fx.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && onSelect(fx.id)}
                className={`group flex items-center gap-2.5 px-2.5 py-2 rounded-lg cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#1F2532] text-slate-100 border border-[#323B4E]'
                    : 'text-slate-300 hover:bg-[#191D27] border border-transparent'
                }`}
              >
                <div
                  className="w-7 h-7 rounded-md shrink-0 flex items-center justify-center border border-white/15"
                  style={{
                    background: `linear-gradient(135deg, ${fx.trailColorStart}, ${fx.trailColorEnd})`,
                  }}
                >
                  <Sparkles className="w-3.5 h-3.5 text-white" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium truncate">{fx.name}</p>
                  <p className="text-[11px] font-mono text-slate-500 truncate tabular-nums">
                    {fx.arcAngle}° · {fx.durationMs}ms
                  </p>
                </div>
                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDuplicate(fx);
                    }}
                    title="Duplicate effect"
                    className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-[#2A3142]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {project.effects.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(fx.id);
                      }}
                      title="Delete effect"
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

        {/* Quick Combat Style Presets */}
        <div className="p-3 border-t border-[#222733] space-y-2">
          <p className="text-[11px] font-medium text-slate-400">Apply Combat Preset</p>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_ARCHETYPES.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => onUpdate({ ...effect, ...preset.patch })}
                className="px-2 py-1 rounded bg-[#1B202C] hover:bg-[#252D3E] border border-[#2B3345] text-[11px] text-slate-200 transition-colors"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Center Stage: 3D Combat Arena + Animation Keyframe Timeline */}
      <section className="flex flex-col min-h-0 overflow-y-auto p-4 gap-4 bg-[#101319]">
        <div className="flex-1 min-h-[360px]">
          <VfxViewport3D
            effect={effect}
            linkedItem={linkedItem}
            onProgressChange={setLiveProgress}
          />
        </div>

        {/* Visual Animation Keyframe Track */}
        <div className="rounded-xl border border-[#232834] bg-[#161922] p-4 space-y-3 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-200">
              Animation Keyframe Track
            </span>
            <div className="flex items-center gap-3 text-[11px] font-mono text-slate-400 tabular-nums">
              <span>Wind-up {windupMs}ms</span>
              <span aria-hidden="true">·</span>
              <span>Slash {slashMs}ms</span>
              <span aria-hidden="true">·</span>
              <span>Hit-Stop {effect.hitStopMs}ms</span>
              <span aria-hidden="true">·</span>
              <span>Recovery {recoveryMs}ms</span>
            </div>
          </div>

          {/* Segmented Phase Bar with Live Playhead */}
          <div className="relative h-8 rounded-lg bg-[#0F1218] border border-[#252B39] overflow-hidden flex text-[10px] font-mono">
            <div
              className="h-full flex items-center justify-center bg-slate-800/70 text-slate-300 border-r border-[#252B39]"
              style={{ width: '20%' }}
            >
              Wind-Up
            </div>
            <div
              className="h-full flex items-center justify-center text-white font-semibold border-r border-[#252B39]"
              style={{
                width: '22%',
                background: `linear-gradient(90deg, ${effect.trailColorEnd}99, ${effect.trailColorStart}cc)`,
              }}
            >
              Slash Arc
            </div>
            <div
              className="h-full flex items-center justify-center text-slate-950 font-semibold border-r border-[#252B39]"
              style={{
                width: '12%',
                backgroundColor: effect.impactColor,
              }}
            >
              Impact
            </div>
            <div
              className="h-full flex items-center justify-center bg-emerald-950/50 text-emerald-200 border-r border-[#252B39]"
              style={{ width: '22%' }}
            >
              Particles ({effect.particleCount})
            </div>
            <div className="h-full flex-1 flex items-center justify-center bg-[#141821] text-slate-400">
              Recovery
            </div>

            {/* Live Playhead */}
            <div
              className="pointer-events-none absolute top-0 bottom-0 w-[2px] bg-white shadow-[0_0_8px_#fff]"
              style={{ left: `${Math.min(99, Math.max(0, liveProgress * 100))}%` }}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Bound Weapon</label>
              <select
                value={effect.linkedItemId}
                onChange={(e) => onUpdate({ ...effect, linkedItemId: e.target.value })}
                className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2 py-1 text-xs text-slate-200"
              >
                {project.items.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Swing Motion</label>
              <select
                value={effect.swingStyle}
                onChange={(e) => onUpdate({ ...effect, swingStyle: e.target.value as SwingStyle })}
                className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2 py-1 text-xs text-slate-200"
              >
                <option value="diagonal_right">Diagonal Right Slash</option>
                <option value="diagonal_left">Diagonal Left Slash</option>
                <option value="horizontal_sweep">Horizontal Sweep / Spin</option>
                <option value="overhead_chop">Overhead Heavy Chop</option>
                <option value="double_cross">Double X-Cross Slash</option>
                <option value="thrust_lunge">Forward Pierce Thrust</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Animation Curve</label>
              <select
                value={effect.easing}
                onChange={(e) => onUpdate({ ...effect, easing: e.target.value as SwingEasing })}
                className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2 py-1 text-xs text-slate-200"
              >
                <option value="snap_out">Snap Fast-Out (Katana)</option>
                <option value="heavy_windup">Heavy Wind-Up Slam</option>
                <option value="whip">Whip Accelerate</option>
                <option value="linear">Linear Sweep</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Combat SFX</label>
              <select
                value={effect.soundEffect}
                onChange={(e) => onUpdate({ ...effect, soundEffect: e.target.value as EffectSound })}
                className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2 py-1 text-xs text-slate-200"
              >
                <option value="sweep_blade">Sweep Blade</option>
                <option value="heavy_anvil">Heavy Anvil Slam</option>
                <option value="amethyst_chime">Crystal Chime</option>
                <option value="thunder_crack">Thunder Crack</option>
                <option value="blaze_whoosh">Flame Whoosh</option>
                <option value="warden_sonic">Void Sonic Boom</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* Right VFX Inspector */}
      <aside className="flex flex-col min-h-0 bg-[#14171F]">
        <div className="flex items-center gap-1 p-2 border-b border-[#222733]">
          {(
            [
              { id: 'slash' as InspectorTab, label: 'Slash Trail' },
              { id: 'impact' as InspectorTab, label: 'Impact' },
              { id: 'particles' as InspectorTab, label: 'Particles' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setInspectorTab(t.id)}
              className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                inspectorTab === t.id
                  ? 'bg-[#212634] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {inspectorTab === 'slash' && (
            <>
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Effect Name</label>
                  <input
                    type="text"
                    value={effect.name}
                    onChange={(e) =>
                      onUpdate({
                        ...effect,
                        name: e.target.value,
                        registryName: sanitizeRegistryName(e.target.value),
                      })
                    }
                    className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-3 py-1.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Effect Type</label>
                  <select
                    value={effect.archetype}
                    onChange={(e) =>
                      onUpdate({ ...effect, archetype: e.target.value as EffectArchetype })
                    }
                    className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                  >
                    <option value="sword_slash">Sword Slash</option>
                    <option value="heavy_cleave">Heavy Cleave</option>
                    <option value="pierce_thrust">Pierce Thrust</option>
                    <option value="spin_whirlwind">Spin Whirlwind</option>
                    <option value="ground_slam">Ground Slam</option>
                    <option value="magic_burst">Magic Burst</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Slash Texture Style</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        ['voxel_crescent', 'Voxel Crescent'],
                        ['smooth_arc', 'Smooth Blade'],
                        ['jagged_lightning', 'Lightning Arc'],
                        ['runic_ribbon', 'Runic Ribbon'],
                      ] as Array<[SlashPixelStyle, string]>
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onUpdate({ ...effect, slashPixelStyle: id })}
                        className={`px-2 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                          effect.slashPixelStyle === id
                            ? 'bg-emerald-950/60 border-emerald-500/60 text-emerald-200'
                            : 'bg-[#0F1218] border-[#262C3A] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-[#222733] space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Edge Glow Color</label>
                    <label className="flex items-center gap-2 bg-[#0F1218] border border-[#282E3C] rounded-lg px-2 py-1.5 cursor-pointer">
                      <span
                        className="w-4 h-4 rounded border border-white/20"
                        style={{ backgroundColor: effect.trailColorStart }}
                      />
                      <span className="font-mono text-[11px] uppercase">{effect.trailColorStart}</span>
                      <input
                        type="color"
                        value={effect.trailColorStart}
                        onChange={(e) => onUpdate({ ...effect, trailColorStart: e.target.value })}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Trail Fade Color</label>
                    <label className="flex items-center gap-2 bg-[#0F1218] border border-[#282E3C] rounded-lg px-2 py-1.5 cursor-pointer">
                      <span
                        className="w-4 h-4 rounded border border-white/20"
                        style={{ backgroundColor: effect.trailColorEnd }}
                      />
                      <span className="font-mono text-[11px] uppercase">{effect.trailColorEnd}</span>
                      <input
                        type="color"
                        value={effect.trailColorEnd}
                        onChange={(e) => onUpdate({ ...effect, trailColorEnd: e.target.value })}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>

                {[
                  { key: 'arcAngle' as const, label: 'Arc Sweep Angle', min: 45, max: 355, step: 5, suffix: '°' },
                  { key: 'arcRadius' as const, label: 'Slash Reach Radius', min: 1.2, max: 4.2, step: 0.1, suffix: ' blk' },
                  { key: 'arcThickness' as const, label: 'Ribbon Width', min: 0.2, max: 1.2, step: 0.05, suffix: '' },
                  { key: 'durationMs' as const, label: 'Swing Duration', min: 160, max: 760, step: 20, suffix: 'ms' },
                  { key: 'glowIntensity' as const, label: 'Glow Brightness', min: 0.4, max: 2.2, step: 0.1, suffix: 'x' },
                ].map((s) => (
                  <div key={s.key}>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-slate-400">{s.label}</span>
                      <span className="font-mono text-slate-200 tabular-nums">
                        {effect[s.key]}
                        {s.suffix}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={s.min}
                      max={s.max}
                      step={s.step}
                      value={effect[s.key]}
                      onChange={(e) => onUpdate({ ...effect, [s.key]: Number(e.target.value) })}
                      className="w-full accent-emerald-500"
                    />
                  </div>
                ))}
              </div>
            </>
          )}

          {inspectorTab === 'impact' && (
            <div className="space-y-4">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1.5">Impact Visual Burst</label>
                <div className="grid grid-cols-1 gap-1.5">
                  {(
                    [
                      ['cross_flash', 'Cross-Flash X-Star'],
                      ['shockwave_ring', 'Expanding Shockwave Ring'],
                      ['ground_crater', 'Ground Slam Crater Rings'],
                      ['void_implosion', 'Void Core Implosion'],
                      ['spark_burst', 'Radial Spark Flash'],
                    ] as Array<[ImpactType, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onUpdate({ ...effect, impactType: id })}
                      className={`px-3 py-2 rounded-lg border text-left text-xs font-medium transition-colors ${
                        effect.impactType === id
                          ? 'bg-emerald-950/60 border-emerald-500/60 text-emerald-200'
                          : 'bg-[#0F1218] border-[#262C3A] text-slate-300 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Impact Flash Color</label>
                <label className="flex items-center gap-2 bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 cursor-pointer">
                  <span
                    className="w-5 h-5 rounded border border-white/20"
                    style={{ backgroundColor: effect.impactColor }}
                  />
                  <span className="font-mono text-xs uppercase">{effect.impactColor}</span>
                  <input
                    type="color"
                    value={effect.impactColor}
                    onChange={(e) => onUpdate({ ...effect, impactColor: e.target.value })}
                    className="sr-only"
                  />
                </label>
              </div>

              <div className="pt-2 border-t border-[#222733] space-y-3">
                {[
                  { key: 'hitStopMs' as const, label: 'Hit-Stop Freeze Frame', min: 0, max: 180, step: 5, suffix: 'ms' },
                  { key: 'impactScale' as const, label: 'Impact Burst Scale', min: 0.5, max: 3.0, step: 0.1, suffix: 'x' },
                  { key: 'cameraShake' as const, label: 'Camera Shake Kick', min: 0, max: 1.0, step: 0.05, suffix: '' },
                  { key: 'knockback' as const, label: 'Target Knockback', min: 0, max: 3.0, step: 0.1, suffix: '' },
                  { key: 'aoeRadius' as const, label: 'AoE Damage Radius', min: 0.5, max: 5.0, step: 0.2, suffix: ' blk' },
                ].map((s) => (
                  <div key={s.key}>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-slate-400">{s.label}</span>
                      <span className="font-mono text-slate-200 tabular-nums">
                        {effect[s.key]}
                        {s.suffix}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={s.min}
                      max={s.max}
                      step={s.step}
                      value={effect[s.key]}
                      onChange={(e) => onUpdate({ ...effect, [s.key]: Number(e.target.value) })}
                      className="w-full accent-emerald-500"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {inspectorTab === 'particles' && (
            <div className="space-y-4">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1.5">Particle Sprite Shape</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['pixel_spark', 'Pixel Spark'],
                      ['star_glint', 'Star Glint'],
                      ['flame_ember', 'Flame Ember'],
                      ['rune_cube', 'Rune Cube'],
                      ['smoke_puff', 'Smoke Puff'],
                    ] as Array<[ParticleShape, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onUpdate({ ...effect, particleShape: id })}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                        effect.particleShape === id
                          ? 'bg-emerald-950/60 border-emerald-500/60 text-emerald-200'
                          : 'bg-[#0F1218] border-[#262C3A] text-slate-300 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Particle Color</label>
                <label className="flex items-center gap-2 bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 cursor-pointer">
                  <span
                    className="w-5 h-5 rounded border border-white/20"
                    style={{ backgroundColor: effect.particleColor }}
                  />
                  <span className="font-mono text-xs uppercase">{effect.particleColor}</span>
                  <input
                    type="color"
                    value={effect.particleColor}
                    onChange={(e) => onUpdate({ ...effect, particleColor: e.target.value })}
                    className="sr-only"
                  />
                </label>
              </div>

              <div className="pt-2 border-t border-[#222733] space-y-3">
                {[
                  { key: 'particleCount' as const, label: 'Burst Count', min: 8, max: 80, step: 2, suffix: '' },
                  { key: 'particleSpeed' as const, label: 'Launch Velocity', min: 0.6, max: 5.0, step: 0.2, suffix: '' },
                  { key: 'particleGravity' as const, label: 'Gravity (- float / + fall)', min: -1.0, max: 2.0, step: 0.1, suffix: '' },
                  { key: 'particleSize' as const, label: 'Particle Scale', min: 0.05, max: 0.26, step: 0.01, suffix: '' },
                ].map((s) => (
                  <div key={s.key}>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-slate-400">{s.label}</span>
                      <span className="font-mono text-slate-200 tabular-nums">
                        {effect[s.key]}
                        {s.suffix}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={s.min}
                      max={s.max}
                      step={s.step}
                      value={effect[s.key]}
                      onChange={(e) => onUpdate({ ...effect, [s.key]: Number(e.target.value) })}
                      className="w-full accent-emerald-500"
                    />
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
