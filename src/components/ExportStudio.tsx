import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileArchive,
  FileCode2,
  FolderOpen,
  HardDriveDownload,
  Package,
  Save,
  Terminal,
  Upload,
} from 'lucide-react';
import { ModLoader, ModMetadata, ModProject } from '../types/mod';
import { sanitizeRegistryName } from '../data/presets';
import { exportModAsZip, generateModSourceFiles } from '../utils/modExporter';
import { importExistingModArchive } from '../utils/modImporter';

interface ExportStudioProps {
  project: ModProject;
  onUpdateMeta: (meta: ModMetadata) => void;
  onImportProject: (proj: ModProject) => void;
}

export const ExportStudio: React.FC<ExportStudioProps> = ({
  project,
  onUpdateMeta,
  onImportProject,
}) => {
  const files = useMemo(() => generateModSourceFiles(project), [project]);
  const [rightTab, setRightTab] = useState<'files' | 'agents'>('files');
  const [selectedPath, setSelectedPath] = useState<string>(files[0]?.path || '');
  const [exporting, setExporting] = useState<boolean>(false);
  const [exportedOnce, setExportedOnce] = useState<boolean>(false);
  const [diskNotice, setDiskNotice] = useState<string>('');
  const [importNotice, setImportNotice] = useState<string>('');
  const [importError, setImportError] = useState<string>('');
  const [localProjectRoot, setLocalProjectRoot] = useState<string>('/path/to/blockforge-studio');
  const [copiedId, setCopiedId] = useState<string>('');

  const jsonInputRef = useRef<HTMLInputElement>(null);
  const modJarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.projectRoot) setLocalProjectRoot(String(data.projectRoot));
      })
      .catch(() => {
        // Static mode without local backend
      });
  }, []);

  const activeFile = files.find((f) => f.path === selectedPath) || files[0];

  const handleDownloadZip = async () => {
    setExporting(true);
    try {
      const blob = await exportModAsZip(project);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${project.meta.modId}-${project.meta.loader}-${project.meta.minecraftVersion}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setExportedOnce(true);
      window.setTimeout(() => setExportedOnce(false), 3000);
    } finally {
      setExporting(false);
    }
  };

  const handleExportToLocalDisk = async () => {
    setDiskNotice('');
    try {
      const res = await fetch('/api/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ loader: project.meta.loader }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Disk export failed');
      setDiskNotice(
        `Exported ${data.fileCount} files + ${data.textureCount} PNGs to ${data.outputDir}`
      );
    } catch {
      setDiskNotice('Local disk export requires running via `npm run dev` on your machine.');
    }
  };

  const handleSaveProjectJson = () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.meta.modId}.blockforge.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError('');
    setImportNotice('');
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as ModProject;
        if (!parsed.meta || !Array.isArray(parsed.blocks)) {
          throw new Error('Invalid Blockforge project file.');
        }
        onImportProject(parsed);
        setImportNotice(`Loaded Blockforge project "${parsed.meta.modName}".`);
      } catch {
        setImportError('Could not load file. Please select a valid .blockforge.json project.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleImportExistingMod = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError('');
    setImportNotice('Parsing mod archive & decoding PNG textures...');
    try {
      const summary = await importExistingModArchive(file);
      onImportProject(summary.project);
      setImportNotice(
        `Imported "${summary.project.meta.modName}" (${summary.detectedLoader}): ${summary.importedBlocks} blocks, ${summary.importedItems} items, ${summary.importedRecipes} recipes, ${summary.importedScreens} GUIs.`
      );
    } catch {
      setImportNotice('');
      setImportError('Could not parse archive. Upload a valid Minecraft .jar or .zip mod.');
    }
    e.target.value = '';
  };

  const copySnippet = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(''), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const mcpJsonConfig = JSON.stringify(
    {
      mcpServers: {
        'blockforge-studio': {
          command: 'npx',
          args: ['tsx', `${localProjectRoot}/mcp-server.ts`],
          cwd: localProjectRoot,
        },
      },
    },
    null,
    2
  );

  const claudeCodeCmd = `claude mcp add blockforge-studio -- npx tsx "${localProjectRoot}/mcp-server.ts"`;

  const textureCount =
    project.blocks.reduce((acc, b) => acc + (b.multiFaceTextures ? 3 : 1), 0) +
    project.items.length +
    project.mobs.length +
    project.screens.length +
    project.skins.length +
    (project.effects?.length || 0) * 2;

  return (
    <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[368px_minmax(0,1fr)] divide-y lg:divide-y-0 lg:divide-x divide-[#222733]">
      {/* Left Export & Import Configuration Panel */}
      <aside className="flex flex-col min-h-0 overflow-y-auto bg-[#14171F] p-5 space-y-5">
        <div>
          <h2 className="text-lg font-display font-semibold text-slate-100">
            Mod Package & Import
          </h2>
          <p className="text-xs text-slate-400 mt-1 leading-relaxed">
            Export as a NeoForge or Fabric mod, import an existing .jar/.zip mod to edit visually, or connect Antigravity and Claude locally.
          </p>
        </div>

        {/* Import Existing Minecraft Mod (.jar / .zip) */}
        <div className="p-3.5 rounded-xl bg-[#10131A] border border-[#262C3A] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200">
              Edit Existing Minecraft Mod
            </span>
            <span className="font-mono text-[10px] text-slate-500">.jar / .zip</span>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Loads metadata, block & item PNG textures, crafting recipes, and GUIs from an existing NeoForge, Fabric, or Forge mod into the studio.
          </p>
          <button
            type="button"
            onClick={() => modJarInputRef.current?.click()}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-[#1B2230] hover:bg-[#242D40] border border-[#313B52] text-xs font-medium text-slate-100 transition-colors"
          >
            <FileArchive className="w-3.5 h-3.5 text-emerald-400" />
            <span>Open Existing Mod (.jar / .zip)</span>
          </button>
          <input
            ref={modJarInputRef}
            type="file"
            accept=".jar,.zip"
            onChange={handleImportExistingMod}
            className="hidden"
          />
          {importNotice && <p className="text-[11px] text-emerald-300 leading-snug">{importNotice}</p>}
          {importError && <p className="text-[11px] text-rose-400 leading-snug">{importError}</p>}
        </div>

        {/* Target Loader Switcher */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-300">Target Mod Loader</p>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                {
                  id: 'neoforge' as ModLoader,
                  title: 'NeoForge',
                  detail: 'ModDevGradle · DeferredRegister',
                },
                {
                  id: 'fabric' as ModLoader,
                  title: 'Fabric',
                  detail: 'Fabric Loom · Fabric API',
                },
              ] as const
            ).map((opt) => {
              const active = project.meta.loader === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateMeta({ ...project.meta, loader: opt.id })}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    active
                      ? 'bg-emerald-950/50 border-emerald-500/70 text-white'
                      : 'bg-[#0F1218] border-[#262C3A] text-slate-300 hover:border-[#3A4357]'
                  }`}
                >
                  <p className="text-sm font-semibold">{opt.title}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">{opt.detail}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Mod Metadata Form */}
        <div className="space-y-3 pt-2 border-t border-[#222733]">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Mod Name</label>
              <input
                type="text"
                value={project.meta.modName}
                onChange={(e) => {
                  const modName = e.target.value;
                  const modId = sanitizeRegistryName(modName);
                  onUpdateMeta({
                    ...project.meta,
                    modName,
                    modId,
                    packageName: `com.${sanitizeRegistryName(project.meta.author)}.${modId}`,
                  });
                }}
                className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Mod ID</label>
              <input
                type="text"
                value={project.meta.modId}
                onChange={(e) =>
                  onUpdateMeta({ ...project.meta, modId: sanitizeRegistryName(e.target.value) })
                }
                className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-200 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Minecraft Version</label>
              <select
                value={project.meta.minecraftVersion}
                onChange={(e) =>
                  onUpdateMeta({
                    ...project.meta,
                    minecraftVersion: e.target.value as '1.21.1' | '1.21.4',
                  })
                }
                className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-200"
              >
                <option value="1.21.1">1.21.1 (LTS)</option>
                <option value="1.21.4">1.21.4 (Latest)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Mod Version</label>
              <input
                type="text"
                value={project.meta.version}
                onChange={(e) => onUpdateMeta({ ...project.meta, version: e.target.value })}
                className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-200 tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Author</label>
              <input
                type="text"
                value={project.meta.author}
                onChange={(e) => onUpdateMeta({ ...project.meta, author: e.target.value })}
                className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">License</label>
              <input
                type="text"
                value={project.meta.license}
                onChange={(e) => onUpdateMeta({ ...project.meta, license: e.target.value })}
                className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-200"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Java Package</label>
            <input
              type="text"
              value={project.meta.packageName}
              onChange={(e) => onUpdateMeta({ ...project.meta, packageName: e.target.value })}
              className="w-full bg-[#0F1218] border border-[#282E3C] rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-200"
            />
          </div>
        </div>

        {/* Clean Asset Count Summary */}
        <div className="pt-3 border-t border-[#222733] text-xs text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
          <span>{project.blocks.length} blocks</span>
          <span aria-hidden="true">·</span>
          <span>{project.items.length} items</span>
          <span aria-hidden="true">·</span>
          <span>{project.mobs.length} mobs</span>
          <span aria-hidden="true">·</span>
          <span>{project.effects?.length || 0} VFX</span>
          <span aria-hidden="true">·</span>
          <span>{project.skins.length} skins</span>
          <span aria-hidden="true">·</span>
          <span>{project.screens.length} UI screens</span>
          <span aria-hidden="true">·</span>
          <span>{textureCount} PNGs</span>
        </div>

        {/* Primary Export Actions */}
        <div className="space-y-2 pt-1">
          <button
            type="button"
            onClick={handleDownloadZip}
            disabled={exporting}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
          >
            {exportedOnce ? (
              <>
                <Check className="w-4 h-4" />
                <span>Downloaded {project.meta.loader === 'neoforge' ? 'NeoForge' : 'Fabric'} Mod</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>
                  {exporting
                    ? 'Packaging Mod Archive...'
                    : `Download ${project.meta.loader === 'neoforge' ? 'NeoForge' : 'Fabric'} Mod (.zip)`}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleExportToLocalDisk}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-[#1A202D] hover:bg-[#232B3C] border border-[#2C3548] text-xs font-medium text-slate-200 transition-colors"
          >
            <HardDriveDownload className="w-3.5 h-3.5 text-emerald-400" />
            <span>Write Mod Directly to Local Workspace</span>
          </button>
          {diskNotice && <p className="text-[11px] font-mono text-emerald-300 break-all">{diskNotice}</p>}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={handleSaveProjectJson}
              className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#161A24] hover:bg-[#1F2533] border border-[#272D3D] text-xs font-medium text-slate-300 transition-colors whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save JSON</span>
            </button>

            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#161A24] hover:bg-[#1F2533] border border-[#272D3D] text-xs font-medium text-slate-300 transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Load JSON</span>
            </button>
            <input
              ref={jsonInputRef}
              type="file"
              accept=".json"
              onChange={handleImportJson}
              className="hidden"
            />
          </div>
        </div>
      </aside>

      {/* Right Pane: Code Preview OR Local & Agent (Antigravity / Claude) Setup */}
      <section className="flex flex-col min-h-0 bg-[#0F1218]">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[#222733] bg-[#14171F]">
          <div className="flex items-center gap-1 bg-[#0F1218] p-1 rounded-lg border border-[#252A36]">
            <button
              type="button"
              onClick={() => setRightTab('files')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                rightTab === 'files' ? 'bg-[#252C3C] text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>Generated Mod Files</span>
            </button>
            <button
              type="button"
              onClick={() => setRightTab('agents')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                rightTab === 'agents' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>Local & Agent Setup (Antigravity / Claude)</span>
            </button>
          </div>

          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
            {files.length} source files · {textureCount} PNGs
          </span>
        </div>

        {rightTab === 'files' ? (
          <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[270px_minmax(0,1fr)] divide-y md:divide-y-0 md:divide-x divide-[#222733]">
            <div className="overflow-y-auto p-2 space-y-0.5 bg-[#12151C]">
              {files.map((file) => {
                const active = activeFile?.path === file.path;
                const shortName = file.path.split('/').pop();
                const dir = file.path.split('/').slice(0, -1).join('/');
                return (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setSelectedPath(file.path)}
                    className={`w-full flex items-start gap-2 px-2.5 py-2 rounded-lg text-left transition-colors ${
                      active
                        ? 'bg-[#1F2533] text-white border border-[#323B4E]'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-[#171B24] border border-transparent'
                    }`}
                  >
                    <FileCode2 className="w-3.5 h-3.5 mt-0.5 shrink-0 text-emerald-400/80" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-mono truncate">{shortName}</p>
                      {dir && <p className="text-[10px] font-mono text-slate-500 truncate">{dir}</p>}
                    </div>
                  </button>
                );
              })}

              <div className="mt-3 pt-3 border-t border-[#222733] px-2.5 pb-2">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400 mb-1">
                  <FolderOpen className="w-3.5 h-3.5 text-slate-500" />
                  <span>Bundled PNG Textures</span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  All {textureCount} block, item, mob, combat VFX particle, GUI, and player skin textures are encoded as real PNG binaries.
                </p>
              </div>
            </div>

            <div className="flex flex-col min-h-0 bg-[#0D1016]">
              {activeFile && (
                <>
                  <div className="px-4 py-2 border-b border-[#1E2330] flex items-center justify-between text-xs font-mono text-slate-400 bg-[#11151D]">
                    <span className="truncate">{activeFile.path}</span>
                    <span className="uppercase text-[10px] text-slate-500 shrink-0 ml-2">
                      {activeFile.language}
                    </span>
                  </div>
                  <pre className="flex-1 overflow-auto p-4 font-mono text-xs leading-6 text-slate-200 select-text">
                    <code>{activeFile.content}</code>
                  </pre>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-6 space-y-6 max-w-3xl">
            <div>
              <h3 className="text-base font-display font-semibold text-slate-100">
                Run Locally & Connect Antigravity or Claude (MCP)
              </h3>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Blockforge Studio includes a local Express server (<code className="font-mono text-slate-300">server.ts</code>) and a built-in Model Context Protocol server (<code className="font-mono text-slate-300">mcp-server.ts</code>). Both share <code className="font-mono text-slate-300">workspace/mod-project.json</code> so edits made by Antigravity or Claude appear live in the 3D studio.
              </p>
            </div>

            {/* Step 1: Local run */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-200">01. Start Blockforge Studio Locally</p>
                <button
                  type="button"
                  onClick={() => copySnippet('local', 'npm install && npm run dev')}
                  className="flex items-center gap-1 text-[11px] text-emerald-400 hover:text-emerald-300"
                >
                  {copiedId === 'local' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedId === 'local' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <pre className="p-3.5 rounded-lg bg-[#131720] border border-[#252C3B] font-mono text-xs text-slate-200 overflow-x-auto">
{`npm install
npm run dev
# Studio UI & REST API: http://localhost:3000`}
              </pre>
            </div>

            {/* Step 2: Antigravity / Claude Desktop MCP config */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-200">
                  02. Antigravity (mcp_config.json) & Claude Desktop (claude_desktop_config.json)
                </p>
                <button
                  type="button"
                  onClick={() => copySnippet('mcp', mcpJsonConfig)}
                  className="flex items-center gap-1 text-[11px] text-emerald-400 hover:text-emerald-300"
                >
                  {copiedId === 'mcp' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedId === 'mcp' ? 'Copied' : 'Copy JSON'}</span>
                </button>
              </div>
              <pre className="p-3.5 rounded-lg bg-[#131720] border border-[#252C3B] font-mono text-xs text-slate-200 overflow-x-auto">
                {mcpJsonConfig}
              </pre>
            </div>

            {/* Step 3: Claude Code CLI */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-200">03. Claude Code CLI One-Line Registration</p>
                <button
                  type="button"
                  onClick={() => copySnippet('cli', claudeCodeCmd)}
                  className="flex items-center gap-1 text-[11px] text-emerald-400 hover:text-emerald-300"
                >
                  {copiedId === 'cli' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedId === 'cli' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <pre className="p-3.5 rounded-lg bg-[#131720] border border-[#252C3B] font-mono text-xs text-slate-200 overflow-x-auto">
                {claudeCodeCmd}
              </pre>
            </div>

            {/* Exposed MCP Tools Summary */}
            <div className="space-y-2 pt-2 border-t border-[#222733]">
              <p className="text-xs font-semibold text-slate-200">Exposed MCP Tools & Local REST Endpoints</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {[
                  ['get_mod_project', 'Inspect active mod blocks, items, mobs, VFX, skins & UIs'],
                  ['upsert_block', 'Create or update custom blocks & procedural textures'],
                  ['upsert_item', 'Design swords, tools, foods & crafting materials'],
                  ['upsert_mob', 'Create 3D articulated mobs with stats & AI goals'],
                  ['upsert_effect', 'Design sword slashes, swing animation, impact & particles'],
                  ['upsert_skin', 'Create or style 64×64 Minecraft player skins'],
                  ['upsert_ui_screen', 'Lay out Minecraft container GUI widgets'],
                  ['export_mod_to_disk', 'Write full NeoForge or Fabric mod to workspace/exports/'],
                  ['export_skin_to_disk', 'Export 64×64 player skin PNG to workspace/exports/skins/'],
                ].map(([toolName, desc]) => (
                  <div
                    key={toolName}
                    className="p-2.5 rounded-lg bg-[#131720] border border-[#222836]"
                  >
                    <p className="font-mono text-emerald-300 text-[11px]">{toolName}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">{desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
