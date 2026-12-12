import { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import {
  CustomBlock,
  CustomEffect,
  CustomItem,
  CustomMob,
  CustomUiScreen,
  MinecraftSkin,
  ModMetadata,
  ModProject,
  WorkspaceTab,
} from './types/mod';
import {
  createStarterEffects,
  createStarterProject,
  generateBlockTexture,
  generateItemTexture,
  generateMobFaceTexture,
} from './data/presets';
import { createStarterSkins, generateSkinPreset } from './utils/skinEngine';
import { BlockDesigner } from './components/BlockDesigner';
import { ItemDesigner } from './components/ItemDesigner';
import { MobDesigner } from './components/MobDesigner';
import { VfxDesigner } from './components/VfxDesigner';
import { SkinDesigner } from './components/SkinDesigner';
import { UiDesigner } from './components/UiDesigner';
import { ExportStudio } from './components/ExportStudio';

const STORAGE_KEY = 'blockforge_studio_project_v2';

function normalizeProject(raw: ModProject): ModProject {
  return {
    ...raw,
    skins: Array.isArray(raw.skins) && raw.skins.length > 0 ? raw.skins : createStarterSkins(),
    effects:
      Array.isArray(raw.effects) && raw.effects.length > 0 ? raw.effects : createStarterEffects(),
  };
}

function loadInitialProject(): ModProject {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ModProject;
      if (parsed && parsed.meta && Array.isArray(parsed.blocks)) {
        return normalizeProject(parsed);
      }
    }
  } catch {
    // Fallback to starter showcase mod
  }
  return createStarterProject();
}

export default function App() {
  const [project, setProject] = useState<ModProject>(loadInitialProject);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('blocks');

  const [selectedBlockId, setSelectedBlockId] = useState<string>(
    () => project.blocks[0]?.id || ''
  );
  const [selectedItemId, setSelectedItemId] = useState<string>(
    () => project.items[0]?.id || ''
  );
  const [selectedMobId, setSelectedMobId] = useState<string>(
    () => project.mobs[0]?.id || ''
  );
  const [selectedEffectId, setSelectedEffectId] = useState<string>(
    () => project.effects[0]?.id || ''
  );
  const [selectedSkinId, setSelectedSkinId] = useState<string>(
    () => project.skins[0]?.id || ''
  );
  const [selectedScreenId, setSelectedScreenId] = useState<string>(
    () => project.screens[0]?.id || ''
  );

  const serverUpdatedAtRef = useRef<number>(0);
  const dirtyRef = useRef<boolean>(false);
  const initializedFromServerRef = useRef<boolean>(false);

  // Sync from local Express server on mount + live poll for Antigravity / Claude MCP edits
  useEffect(() => {
    let active = true;

    const fetchFromServer = async (isInitial: boolean) => {
      if (!isInitial && dirtyRef.current) return;
      try {
        const res = await fetch('/api/project');
        if (!res.ok) return;
        const data = (await res.json()) as { project: ModProject; updatedAt: number };
        if (!active || !data?.project) return;

        if (isInitial || data.updatedAt > serverUpdatedAtRef.current + 10) {
          serverUpdatedAtRef.current = data.updatedAt;
          initializedFromServerRef.current = true;
          const normalized = normalizeProject(data.project);
          setProject(normalized);
          if (isInitial) {
            setSelectedBlockId(normalized.blocks[0]?.id || '');
            setSelectedItemId(normalized.items[0]?.id || '');
            setSelectedMobId(normalized.mobs[0]?.id || '');
            setSelectedEffectId(normalized.effects[0]?.id || '');
            setSelectedSkinId(normalized.skins[0]?.id || '');
            setSelectedScreenId(normalized.screens[0]?.id || '');
          }
        }
      } catch {
        // Offline / static browser fallback
      }
    };

    fetchFromServer(true);
    const timer = window.setInterval(() => fetchFromServer(false), 2500);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  // Persist locally + debounced push to local Express server
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    } catch {
      // Ignore storage quota
    }

    if (!initializedFromServerRef.current) return;
    dirtyRef.current = true;
    const handle = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/project', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ project }),
        });
        if (res.ok) {
          const data = (await res.json()) as { updatedAt: number };
          if (data?.updatedAt) serverUpdatedAtRef.current = data.updatedAt;
        }
      } catch {
        // Ignore when running statically
      } finally {
        dirtyRef.current = false;
      }
    }, 350);

    return () => window.clearTimeout(handle);
  }, [project]);

  const updateMeta = (meta: ModMetadata) => {
    setProject((prev) => ({ ...prev, meta }));
  };

  // Block handlers
  const handleAddBlock = () => {
    const num = project.blocks.length + 1;
    const id = `blk_${Date.now().toString(36)}`;
    const newBlock: CustomBlock = {
      id,
      name: `Custom Block ${num}`,
      registryName: `custom_block_${num}`,
      shape: 'cube',
      multiFaceTextures: false,
      textures: {
        all: generateBlockTexture('bricks', '#525866', '#22c55e', num * 19),
        top: generateBlockTexture('rune_top', '#525866', '#22c55e', num * 23),
        side: generateBlockTexture('bricks', '#525866', '#22c55e', num * 29),
        bottom: generateBlockTexture('bricks', '#3e434f', '#22c55e', num * 31),
      },
      hardness: 3.0,
      blastResistance: 6.0,
      lightLevel: 0,
      sound: 'stone',
      toolType: 'pickaxe',
      harvestTier: 'stone',
      requiresTool: true,
      transparent: false,
      flammable: false,
      dropItem: 'self',
      dropCount: 1,
      recipe: { enabled: false, grid: Array(9).fill(''), outputCount: 1 },
    };
    setProject((prev) => ({ ...prev, blocks: [...prev.blocks, newBlock] }));
    setSelectedBlockId(id);
  };

  const handleUpdateBlock = (updated: CustomBlock) => {
    setProject((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) => (b.id === updated.id ? updated : b)),
    }));
  };

  const handleDuplicateBlock = (src: CustomBlock) => {
    const id = `blk_${Date.now().toString(36)}`;
    const copy: CustomBlock = {
      ...src,
      id,
      name: `${src.name} Copy`,
      registryName: `${src.registryName}_copy`,
      textures: {
        all: [...src.textures.all],
        top: [...src.textures.top],
        side: [...src.textures.side],
        bottom: [...src.textures.bottom],
      },
      recipe: { ...src.recipe, grid: [...src.recipe.grid] },
    };
    setProject((prev) => ({ ...prev, blocks: [...prev.blocks, copy] }));
    setSelectedBlockId(id);
  };

  const handleDeleteBlock = (id: string) => {
    setProject((prev) => {
      const next = prev.blocks.filter((b) => b.id !== id);
      if (selectedBlockId === id) setSelectedBlockId(next[0]?.id || '');
      return { ...prev, blocks: next };
    });
  };

  // Item handlers
  const handleAddItem = () => {
    const num = project.items.length + 1;
    const id = `itm_${Date.now().toString(36)}`;
    const newItem: CustomItem = {
      id,
      name: `Custom Item ${num}`,
      registryName: `custom_item_${num}`,
      category: 'material',
      texture: generateItemTexture('ingot', '#38bdf8', '#bae6fd'),
      maxStackSize: 64,
      rarity: 'common',
      durability: 0,
      attackDamage: 2,
      attackSpeed: 4.0,
      miningSpeed: 1.0,
      nutrition: 4,
      saturation: 0.6,
      foodEffect: 'none',
      hasGlint: false,
      tooltip: '',
      recipe: { enabled: false, grid: Array(9).fill(''), outputCount: 1 },
    };
    setProject((prev) => ({ ...prev, items: [...prev.items, newItem] }));
    setSelectedItemId(id);
  };

  const handleUpdateItem = (updated: CustomItem) => {
    setProject((prev) => ({
      ...prev,
      items: prev.items.map((i) => (i.id === updated.id ? updated : i)),
    }));
  };

  const handleDuplicateItem = (src: CustomItem) => {
    const id = `itm_${Date.now().toString(36)}`;
    const copy: CustomItem = {
      ...src,
      id,
      name: `${src.name} Copy`,
      registryName: `${src.registryName}_copy`,
      texture: [...src.texture],
      recipe: { ...src.recipe, grid: [...src.recipe.grid] },
    };
    setProject((prev) => ({ ...prev, items: [...prev.items, copy] }));
    setSelectedItemId(id);
  };

  const handleDeleteItem = (id: string) => {
    setProject((prev) => {
      const next = prev.items.filter((i) => i.id !== id);
      if (selectedItemId === id) setSelectedItemId(next[0]?.id || '');
      return { ...prev, items: next };
    });
  };

  // Mob handlers
  const handleAddMob = () => {
    const num = project.mobs.length + 1;
    const id = `mob_${Date.now().toString(36)}`;
    const newMob: CustomMob = {
      id,
      name: `Custom Mob ${num}`,
      registryName: `custom_mob_${num}`,
      archetype: 'biped',
      behavior: 'neutral',
      maxHealth: 30,
      movementSpeed: 0.28,
      attackDamage: 6,
      armor: 2,
      followRange: 20,
      fireImmune: false,
      canFly: false,
      scale: 1.0,
      eyeColor: '#22c55e',
      eyeGlow: true,
      headFaceTexture: generateMobFaceTexture('#475569', '#22c55e', 'biped'),
      parts: {
        head: { width: 8, height: 8, depth: 8, color: '#475569', pattern: 'noise' },
        body: { width: 8, height: 12, depth: 5, color: '#334155', pattern: 'noise' },
        arms: { width: 4, height: 12, depth: 4, color: '#475569', pattern: 'solid' },
        legs: { width: 4, height: 12, depth: 4, color: '#1e293b', pattern: 'solid' },
        accent: { width: 5, height: 5, depth: 2, color: '#22c55e', pattern: 'crystal' },
      },
      spawnEggPrimary: '#334155',
      spawnEggSecondary: '#22c55e',
      spawnBiomes: ['plains', 'forest'],
      spawnWeight: 20,
      drops: [{ item: 'minecraft:iron_ingot', minCount: 1, maxCount: 2, chance: 75 }],
    };
    setProject((prev) => ({ ...prev, mobs: [...prev.mobs, newMob] }));
    setSelectedMobId(id);
  };

  const handleUpdateMob = (updated: CustomMob) => {
    setProject((prev) => ({
      ...prev,
      mobs: prev.mobs.map((m) => (m.id === updated.id ? updated : m)),
    }));
  };

  const handleDuplicateMob = (src: CustomMob) => {
    const id = `mob_${Date.now().toString(36)}`;
    const copy: CustomMob = {
      ...src,
      id,
      name: `${src.name} Copy`,
      registryName: `${src.registryName}_copy`,
      headFaceTexture: [...src.headFaceTexture],
      parts: {
        head: { ...src.parts.head },
        body: { ...src.parts.body },
        arms: { ...src.parts.arms },
        legs: { ...src.parts.legs },
        accent: { ...src.parts.accent },
      },
      spawnBiomes: [...src.spawnBiomes],
      drops: src.drops.map((d) => ({ ...d })),
    };
    setProject((prev) => ({ ...prev, mobs: [...prev.mobs, copy] }));
    setSelectedMobId(id);
  };

  const handleDeleteMob = (id: string) => {
    setProject((prev) => {
      const next = prev.mobs.filter((m) => m.id !== id);
      if (selectedMobId === id) setSelectedMobId(next[0]?.id || '');
      return { ...prev, mobs: next };
    });
  };

  // Combat VFX / Slash Effect handlers
  const handleAddEffect = (preset?: Partial<CustomEffect>) => {
    const num = project.effects.length + 1;
    const id = `fx_${Date.now().toString(36)}`;
    const defaultWeapon = project.items.find((i) => i.category === 'sword') || project.items[0];
    const base = createStarterEffects()[0];
    const newEffect: CustomEffect = {
      ...base,
      ...preset,
      id,
      name: preset?.name || `Custom Slash ${num}`,
      registryName: preset?.registryName || `custom_slash_${num}`,
      linkedItemId: preset?.linkedItemId ?? defaultWeapon?.id ?? '',
    };
    setProject((prev) => ({ ...prev, effects: [...prev.effects, newEffect] }));
    setSelectedEffectId(id);
  };

  const handleUpdateEffect = (updated: CustomEffect) => {
    setProject((prev) => ({
      ...prev,
      effects: prev.effects.map((fx) => (fx.id === updated.id ? updated : fx)),
    }));
  };

  const handleDuplicateEffect = (src: CustomEffect) => {
    const id = `fx_${Date.now().toString(36)}`;
    const copy: CustomEffect = {
      ...src,
      id,
      name: `${src.name} Copy`,
      registryName: `${src.registryName}_copy`,
    };
    setProject((prev) => ({ ...prev, effects: [...prev.effects, copy] }));
    setSelectedEffectId(id);
  };

  const handleDeleteEffect = (id: string) => {
    setProject((prev) => {
      const next = prev.effects.filter((fx) => fx.id !== id);
      if (selectedEffectId === id) setSelectedEffectId(next[0]?.id || '');
      return { ...prev, effects: next };
    });
  };

  // Skin handlers
  const handleAddSkin = () => {
    const num = project.skins.length + 1;
    const id = `skin_${Date.now().toString(36)}`;
    const newSkin: MinecraftSkin = {
      id,
      name: `Custom Skin ${num}`,
      slimModel: false,
      pixels: generateSkinPreset('forest_ranger', false),
    };
    setProject((prev) => ({ ...prev, skins: [...prev.skins, newSkin] }));
    setSelectedSkinId(id);
  };

  const handleUpdateSkin = (updated: MinecraftSkin) => {
    setProject((prev) => ({
      ...prev,
      skins: prev.skins.map((s) => (s.id === updated.id ? updated : s)),
    }));
  };

  const handleDuplicateSkin = (src: MinecraftSkin) => {
    const id = `skin_${Date.now().toString(36)}`;
    const copy: MinecraftSkin = {
      ...src,
      id,
      name: `${src.name} Copy`,
      pixels: [...src.pixels],
    };
    setProject((prev) => ({ ...prev, skins: [...prev.skins, copy] }));
    setSelectedSkinId(id);
  };

  const handleDeleteSkin = (id: string) => {
    setProject((prev) => {
      const next = prev.skins.filter((s) => s.id !== id);
      if (selectedSkinId === id) setSelectedSkinId(next[0]?.id || '');
      return { ...prev, skins: next };
    });
  };

  // UI Screen handlers
  const handleAddScreen = () => {
    const num = project.screens.length + 1;
    const id = `ui_${Date.now().toString(36)}`;
    const newScreen: CustomUiScreen = {
      id,
      name: `Custom Bench ${num}`,
      registryName: `custom_bench_${num}`,
      width: 176,
      height: 166,
      theme: 'stone',
      linkedBlockId: project.blocks[0]?.id || '',
      showTitle: true,
      widgets: [
        { id: `w_lbl_${id}`, type: 'label', label: `Custom Bench ${num}`, x: 8, y: 6, width: 92, height: 12 },
        { id: `w_in_${id}`, type: 'slot', label: 'Input Slot', x: 46, y: 34, width: 18, height: 18, slotRole: 'input' },
        { id: `w_prog_${id}`, type: 'progress', label: 'Progress', x: 76, y: 35, width: 24, height: 17, accentColor: '#22c55e' },
        { id: `w_out_${id}`, type: 'slot', label: 'Output Slot', x: 112, y: 34, width: 18, height: 18, slotRole: 'output' },
        { id: `w_inv_${id}`, type: 'player_inventory', label: 'Player Inventory', x: 7, y: 83, width: 162, height: 76 },
      ],
    };
    setProject((prev) => ({ ...prev, screens: [...prev.screens, newScreen] }));
    setSelectedScreenId(id);
  };

  const handleUpdateScreen = (updated: CustomUiScreen) => {
    setProject((prev) => ({
      ...prev,
      screens: prev.screens.map((s) => (s.id === updated.id ? updated : s)),
    }));
  };

  const handleDuplicateScreen = (src: CustomUiScreen) => {
    const id = `ui_${Date.now().toString(36)}`;
    const copy: CustomUiScreen = {
      ...src,
      id,
      name: `${src.name} Copy`,
      registryName: `${src.registryName}_copy`,
      widgets: src.widgets.map((w, idx) => ({ ...w, id: `${w.id}_c${idx}` })),
    };
    setProject((prev) => ({ ...prev, screens: [...prev.screens, copy] }));
    setSelectedScreenId(id);
  };

  const handleDeleteScreen = (id: string) => {
    setProject((prev) => {
      const next = prev.screens.filter((s) => s.id !== id);
      if (selectedScreenId === id) setSelectedScreenId(next[0]?.id || '');
      return { ...prev, screens: next };
    });
  };

  const handleImportProject = (imported: ModProject) => {
    const normalized = normalizeProject(imported);
    setProject(normalized);
    setSelectedBlockId(normalized.blocks[0]?.id || '');
    setSelectedItemId(normalized.items[0]?.id || '');
    setSelectedMobId(normalized.mobs[0]?.id || '');
    setSelectedEffectId(normalized.effects[0]?.id || '');
    setSelectedSkinId(normalized.skins[0]?.id || '');
    setSelectedScreenId(normalized.screens[0]?.id || '');
  };

  const navItems: Array<{ id: WorkspaceTab; label: string }> = [
    { id: 'blocks', label: 'Blocks' },
    { id: 'items', label: 'Items' },
    { id: 'mobs', label: 'Mobs' },
    { id: 'fx', label: 'FX / Slash' },
    { id: 'skins', label: 'Skins' },
    { id: 'ui', label: 'UI Screens' },
    { id: 'export', label: 'Export & MCP' },
  ];

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#0F1116] text-slate-100">
      {/* Three-Zone Top Bar Contract */}
      <header className="h-14 shrink-0 flex items-center justify-between gap-8 px-6 border-b border-[#222733] bg-[#14171F]">
        <button
          type="button"
          onClick={() => setActiveTab('blocks')}
          className="flex items-center gap-2.5 text-base font-display font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 focus:outline-none"
        >
          <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
            <polygon points="12,2 21,7 12,12 3,7" fill="#34d399" />
            <polygon points="3,7 12,12 12,22 3,17" fill="#059669" />
            <polygon points="21,7 12,12 12,22 21,17" fill="#047857" />
          </svg>
          <span>Blockforge Studio</span>
        </button>

        <nav className="flex items-center gap-6 overflow-x-auto">
          {navItems.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative h-14 flex items-center text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>{tab.label}</span>
                {active && (
                  <span className="absolute bottom-0 inset-x-0 h-[2px] bg-emerald-500" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('export')}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Mod</span>
          </button>
        </div>
      </header>

      {/* Quiet Workspace Context Sub-Bar */}
      <div className="h-10 shrink-0 flex items-center justify-between gap-4 px-6 border-b border-[#1D222D] bg-[#11141B] text-xs">
        <div className="flex items-center gap-2.5 min-w-0 text-slate-400">
          <span className="font-medium text-slate-200 truncate">{project.meta.modName}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-[11px] text-slate-400 truncate">{project.meta.modId}</span>
          <span aria-hidden="true" className="hidden sm:inline">·</span>
          <span className="hidden sm:inline font-mono text-[11px] text-slate-500 tabular-nums">
            MC {project.meta.minecraftVersion}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] text-slate-500 hidden sm:inline">Target Loader:</span>
          <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-[#181C26] border border-[#252B39]">
            <button
              type="button"
              onClick={() => updateMeta({ ...project.meta, loader: 'neoforge' })}
              className={`px-2.5 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                project.meta.loader === 'neoforge'
                  ? 'bg-[#262E40] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              NeoForge
            </button>
            <button
              type="button"
              onClick={() => updateMeta({ ...project.meta, loader: 'fabric' })}
              className={`px-2.5 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                project.meta.loader === 'fabric'
                  ? 'bg-[#262E40] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Fabric
            </button>
          </div>
        </div>
      </div>

      {/* Main Active Studio Workspace */}
      <main className="flex-1 min-h-0 flex flex-col">
        {activeTab === 'blocks' && (
          <BlockDesigner
            project={project}
            selectedId={selectedBlockId}
            onSelect={setSelectedBlockId}
            onUpdate={handleUpdateBlock}
            onAdd={handleAddBlock}
            onDuplicate={handleDuplicateBlock}
            onDelete={handleDeleteBlock}
          />
        )}

        {activeTab === 'items' && (
          <ItemDesigner
            project={project}
            selectedId={selectedItemId}
            onSelect={setSelectedItemId}
            onUpdate={handleUpdateItem}
            onAdd={handleAddItem}
            onDuplicate={handleDuplicateItem}
            onDelete={handleDeleteItem}
          />
        )}

        {activeTab === 'mobs' && (
          <MobDesigner
            project={project}
            selectedId={selectedMobId}
            onSelect={setSelectedMobId}
            onUpdate={handleUpdateMob}
            onAdd={handleAddMob}
            onDuplicate={handleDuplicateMob}
            onDelete={handleDeleteMob}
          />
        )}

        {activeTab === 'fx' && (
          <VfxDesigner
            project={project}
            selectedId={selectedEffectId}
            onSelect={setSelectedEffectId}
            onUpdate={handleUpdateEffect}
            onAdd={handleAddEffect}
            onDuplicate={handleDuplicateEffect}
            onDelete={handleDeleteEffect}
          />
        )}

        {activeTab === 'skins' && (
          <SkinDesigner
            project={project}
            selectedId={selectedSkinId}
            onSelect={setSelectedSkinId}
            onUpdate={handleUpdateSkin}
            onAdd={handleAddSkin}
            onDuplicate={handleDuplicateSkin}
            onDelete={handleDeleteSkin}
          />
        )}

        {activeTab === 'ui' && (
          <UiDesigner
            project={project}
            selectedId={selectedScreenId}
            onSelect={setSelectedScreenId}
            onUpdate={handleUpdateScreen}
            onAdd={handleAddScreen}
            onDuplicate={handleDuplicateScreen}
            onDelete={handleDeleteScreen}
          />
        )}

        {activeTab === 'export' && (
          <ExportStudio
            project={project}
            onUpdateMeta={updateMeta}
            onImportProject={handleImportProject}
          />
        )}
      </main>
    </div>
  );
}
