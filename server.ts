import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  BlockPatternPreset,
  ItemShapePreset,
  generateBlockTexture,
  generateItemTexture,
  generateMobFaceTexture,
  sanitizeRegistryName,
} from './src/data/presets';
import {
  WORKSPACE_ROOT,
  exportProjectToDisk,
  exportSkinToDisk,
  loadProjectFromDisk,
  saveProjectToDisk,
  validateBlock,
  validateEffect,
  validateItem,
  validateMob,
  validateScreen,
} from './src/server/projectStore';
import { SkinPresetId, generateSkinPreset } from './src/utils/skinEngine';
import type { ModLoader, ModProject } from './src/types/mod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '4mb' }));

  // Local studio status & workspace info
  app.get('/api/health', (_req, res) => {
    const { project, updatedAt } = loadProjectFromDisk();
    res.json({
      ok: true,
      app: 'Blockforge Studio',
      workspaceDir: WORKSPACE_ROOT,
      projectRoot: process.cwd(),
      modId: project.meta.modId,
      loader: project.meta.loader,
      updatedAt,
    });
  });

  // Read live mod project from disk
  app.get('/api/project', (_req, res) => {
    const data = loadProjectFromDisk();
    res.json(data);
  });

  // Save full mod project to disk
  app.put('/api/project', (req, res) => {
    const incoming = req.body?.project as ModProject | undefined;
    if (!incoming || !incoming.meta || !Array.isArray(incoming.blocks)) {
      res.status(400).json({ error: 'Invalid mod project payload' });
      return;
    }
    const updatedAt = saveProjectToDisk(incoming);
    res.json({ ok: true, updatedAt });
  });

  // Upsert a custom block (usable directly by Antigravity / Claude / scripts)
  app.post('/api/blocks', (req, res) => {
    const { project } = loadProjectFromDisk();
    const body = req.body || {};
    const regName = sanitizeRegistryName(body.registryName || body.name || 'custom_block');
    const existing = project.blocks.find((b) => b.registryName === regName || b.id === body.id);

    const preset = (body.texturePreset || 'ore') as BlockPatternPreset;
    const primaryColor = typeof body.primaryColor === 'string' ? body.primaryColor : '#464a57';
    const accentColor = typeof body.accentColor === 'string' ? body.accentColor : '#2dd4bf';

    const generatedTextures = !existing && !body.textures
      ? {
          all: generateBlockTexture(preset, primaryColor, accentColor, regName.length * 17),
          top: generateBlockTexture('rune_top', primaryColor, accentColor, regName.length * 23),
          side: generateBlockTexture(preset, primaryColor, accentColor, regName.length * 29),
          bottom: generateBlockTexture('bricks', primaryColor, accentColor, regName.length * 31),
        }
      : undefined;

    const block = validateBlock(
      { ...body, ...(generatedTextures ? { textures: generatedTextures } : {}) },
      existing
    );

    const blocks = existing
      ? project.blocks.map((b) => (b.id === existing.id ? block : b))
      : [...project.blocks, block];

    const updatedAt = saveProjectToDisk({ ...project, blocks });
    res.json({ ok: true, block, updatedAt });
  });

  // Upsert a custom item
  app.post('/api/items', (req, res) => {
    const { project } = loadProjectFromDisk();
    const body = req.body || {};
    const regName = sanitizeRegistryName(body.registryName || body.name || 'custom_item');
    const existing = project.items.find((i) => i.registryName === regName || i.id === body.id);

    const preset = (body.texturePreset || 'crystal') as ItemShapePreset;
    const primaryColor = typeof body.primaryColor === 'string' ? body.primaryColor : '#2dd4bf';
    const accentColor = typeof body.accentColor === 'string' ? body.accentColor : '#f59e0b';

    const generatedTexture = !existing && !body.texture
      ? generateItemTexture(preset, primaryColor, accentColor)
      : undefined;

    const item = validateItem(
      { ...body, ...(generatedTexture ? { texture: generatedTexture } : {}) },
      existing
    );

    const items = existing
      ? project.items.map((i) => (i.id === existing.id ? item : i))
      : [...project.items, item];

    const updatedAt = saveProjectToDisk({ ...project, items });
    res.json({ ok: true, item, updatedAt });
  });

  // Upsert a custom mob
  app.post('/api/mobs', (req, res) => {
    const { project } = loadProjectFromDisk();
    const body = req.body || {};
    const regName = sanitizeRegistryName(body.registryName || body.name || 'custom_mob');
    const existing = project.mobs.find((m) => m.registryName === regName || m.id === body.id);

    const baseColor = typeof body.bodyColor === 'string' ? body.bodyColor : '#475569';
    const eyeColor = typeof body.eyeColor === 'string' ? body.eyeColor : '#2dd4bf';

    const generatedFace = !existing && !body.headFaceTexture
      ? generateMobFaceTexture(baseColor, eyeColor, body.archetype === 'flying' ? 'sentinel' : 'golem')
      : undefined;

    const mob = validateMob(
      { ...body, ...(generatedFace ? { headFaceTexture: generatedFace } : {}) },
      existing
    );

    const mobs = existing
      ? project.mobs.map((m) => (m.id === existing.id ? mob : m))
      : [...project.mobs, mob];

    const updatedAt = saveProjectToDisk({ ...project, mobs });
    res.json({ ok: true, mob, updatedAt });
  });

  // Upsert a custom UI screen
  app.post('/api/screens', (req, res) => {
    const { project } = loadProjectFromDisk();
    const body = req.body || {};
    const regName = sanitizeRegistryName(body.registryName || body.name || 'custom_screen');
    const existing = project.screens.find((s) => s.registryName === regName || s.id === body.id);

    const screen = validateScreen(body, existing);
    const screens = existing
      ? project.screens.map((s) => (s.id === existing.id ? screen : s))
      : [...project.screens, screen];

    const updatedAt = saveProjectToDisk({ ...project, screens });
    res.json({ ok: true, screen, updatedAt });
  });

  // Upsert a custom combat VFX / slash effect
  app.post('/api/effects', (req, res) => {
    const { project } = loadProjectFromDisk();
    const body = req.body || {};
    const regName = sanitizeRegistryName(body.registryName || body.name || 'custom_slash');
    const existing = (project.effects || []).find(
      (fx) => fx.registryName === regName || fx.id === body.id
    );

    const linkedItem =
      typeof body.linkedItemRegistryName === 'string'
        ? project.items.find(
            (i) => i.registryName === sanitizeRegistryName(body.linkedItemRegistryName)
          )
        : undefined;

    const effect = validateEffect(
      {
        ...body,
        ...(linkedItem ? { linkedItemId: linkedItem.id } : {}),
      },
      existing
    );

    const effects = existing
      ? (project.effects || []).map((fx) => (fx.id === existing.id ? effect : fx))
      : [...(project.effects || []), effect];

    const updatedAt = saveProjectToDisk({ ...project, effects });
    res.json({ ok: true, effect, updatedAt });
  });

  // Upsert a Minecraft player skin
  app.post('/api/skins', (req, res) => {
    const { project } = loadProjectFromDisk();
    const body = req.body || {};
    const name = String(body.name || 'Custom Skin').slice(0, 64);
    const slimModel = Boolean(body.slimModel);
    const preset = (body.preset || 'emerald_knight') as SkinPresetId;
    const existing = project.skins.find(
      (s) => s.id === body.id || sanitizeRegistryName(s.name) === sanitizeRegistryName(name)
    );
    const pixels =
      Array.isArray(body.pixels) && body.pixels.length === 4096
        ? body.pixels.map((p: unknown) => (typeof p === 'string' ? p : ''))
        : generateSkinPreset(preset, slimModel);

    const skin = {
      id: existing?.id || `skin_${Date.now().toString(36)}`,
      name,
      slimModel,
      pixels,
    };
    const skins = existing
      ? project.skins.map((s) => (s.id === existing.id ? skin : s))
      : [...project.skins, skin];
    const updatedAt = saveProjectToDisk({ ...project, skins });
    res.json({ ok: true, skin: { id: skin.id, name: skin.name, slimModel: skin.slimModel }, updatedAt });
  });

  // Export 64x64 player skin PNG directly to local workspace/exports/skins/
  app.post('/api/export-skin', (req, res) => {
    const { project } = loadProjectFromDisk();
    try {
      const result = exportSkinToDisk(project, typeof req.body?.skinName === 'string' ? req.body.skinName : undefined);
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to export skin' });
    }
  });

  // Delete asset by type and registryName / id
  app.delete('/api/assets/:kind/:target', (req, res) => {
    const { kind, target } = req.params;
    const { project } = loadProjectFromDisk();

    if (kind === 'blocks') {
      project.blocks = project.blocks.filter((b) => b.registryName !== target && b.id !== target);
    } else if (kind === 'items') {
      project.items = project.items.filter((i) => i.registryName !== target && i.id !== target);
    } else if (kind === 'mobs') {
      project.mobs = project.mobs.filter((m) => m.registryName !== target && m.id !== target);
    } else if (kind === 'screens') {
      project.screens = project.screens.filter((s) => s.registryName !== target && s.id !== target);
    } else if (kind === 'effects') {
      project.effects = (project.effects || []).filter(
        (fx) => fx.registryName !== target && fx.id !== target
      );
    } else {
      res.status(400).json({ error: 'Unknown asset kind' });
      return;
    }

    const updatedAt = saveProjectToDisk(project);
    res.json({ ok: true, updatedAt });
  });

  // Export NeoForge or Fabric mod folder directly to local disk (workspace/exports/...)
  app.post('/api/export', (req, res) => {
    const { project } = loadProjectFromDisk();
    const loader = req.body?.loader as ModLoader | undefined;
    try {
      const result = exportProjectToDisk(project, loader);
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to export mod to disk',
      });
    }
  });

  // Vite middleware for dev, static dist for production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Blockforge Studio running at http://localhost:${PORT}`);
  });
}

startServer();
