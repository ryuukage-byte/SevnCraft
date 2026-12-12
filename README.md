# Blockforge Studio — Local & Agent Integration Guide

Blockforge Studio runs 100% locally on your machine and ships with both a **Model Context Protocol (MCP) server** and a **Local REST API**, allowing **Antigravity**, **Claude Desktop**, and **Claude Code** to read, create, texture, design UIs for, and export NeoForge or Fabric Minecraft mods while syncing live with the 3D web editor.

## 1. Run Locally

```bash
npm install
npm run dev
```

Open **http://localhost:3000** in your browser. Your active mod project is automatically persisted to `./workspace/mod-project.json` and exported mods are written to `./workspace/exports/`.

## 2. Connect Antigravity or Claude Desktop (MCP)

Add the following entry to your **Antigravity** (`mcp_config.json`) or **Claude Desktop** (`claude_desktop_config.json`), replacing `/ABSOLUTE/PATH/TO/blockforge-studio` with your local folder path:

```json
{
  "mcpServers": {
    "blockforge-studio": {
      "command": "npx",
      "args": ["tsx", "/ABSOLUTE/PATH/TO/blockforge-studio/mcp-server.ts"],
      "cwd": "/ABSOLUTE/PATH/TO/blockforge-studio"
    }
  }
}
```

## 3. Connect Claude Code (CLI)

```bash
claude mcp add blockforge-studio -- npx tsx /ABSOLUTE/PATH/TO/blockforge-studio/mcp-server.ts
```

## 4. Available Agent Tools

- `get_mod_project` — Inspect current mod metadata, blocks, items, mobs, and UI screens.
- `update_mod_metadata` — Switch between `neoforge` and `fabric`, change mod name/ID/version.
- `upsert_block` — Create or update a block with procedural pixel textures, shape, and light level.
- `upsert_item` — Create or update a weapon, tool, food, or material with auto-extruded 3D sprite.
- `upsert_mob` — Create or update a 3D animated mob (`golem`, `biped`, `quadruped`, `flying`, `slime`).
- `upsert_ui_screen` — Create or update a Minecraft container GUI with slots, bars, and buttons.
- `delete_asset` — Remove an asset by registry name.
- `export_mod_to_disk` — Generate and write the complete NeoForge or Fabric Gradle mod project (Java sources, JSON assets, and PNG textures) to `./workspace/exports/`.

## 5. Local REST API (`http://localhost:3000/api`)

- `GET /api/project` — Fetch active project
- `PUT /api/project` — Save full project
- `POST /api/blocks` | `/api/items` | `/api/mobs` | `/api/screens` — Upsert individual mod assets
- `DELETE /api/assets/:kind/:registryName` — Delete an asset
- `POST /api/export` — Write the compiled NeoForge or Fabric mod folder directly to `./workspace/exports/`
