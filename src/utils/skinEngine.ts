import { MinecraftSkin } from '../types/mod';
import { encodeRgbaToPng } from './purePng';

function shadeColor(hex: string, amount: number): string {
  if (!hex || !hex.startsWith('#') || hex.length < 7) return hex;
  const n = parseInt(hex.slice(1, 7), 16);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(((n >> 16) & 255) + amount);
  const g = clamp(((n >> 8) & 255) + amount);
  const b = clamp((n & 255) + amount);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export type SkinPartId = 'head' | 'body' | 'rightArm' | 'leftArm' | 'rightLeg' | 'leftLeg';
export type SkinFaceId = 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';
export type SkinLayerId = 'base' | 'overlay';

export interface SkinFaceRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Authentic Minecraft 64x64 skin UV atlas coordinates for every limb, layer, and face.
 * Supports both Classic (4px arm width) and Slim / Alex (3px arm width).
 */
export function getSkinFaceRect(
  part: SkinPartId,
  layer: SkinLayerId,
  face: SkinFaceId,
  slimModel: boolean
): SkinFaceRect {
  const armW = slimModel ? 3 : 4;

  // Box UV origin (u, v) and box dimensions (w, h, d) in Minecraft 64x64 layout
  const boxMap: Record<SkinPartId, Record<SkinLayerId, { u: number; v: number; w: number; h: number; d: number }>> = {
    head: {
      base: { u: 0, v: 0, w: 8, h: 8, d: 8 },
      overlay: { u: 32, v: 0, w: 8, h: 8, d: 8 },
    },
    body: {
      base: { u: 16, v: 16, w: 8, h: 12, d: 4 },
      overlay: { u: 16, v: 32, w: 8, h: 12, d: 4 },
    },
    rightArm: {
      base: { u: 40, v: 16, w: armW, h: 12, d: 4 },
      overlay: { u: 40, v: 32, w: armW, h: 12, d: 4 },
    },
    leftArm: {
      base: { u: 32, v: 48, w: armW, h: 12, d: 4 },
      overlay: { u: 48, v: 48, w: armW, h: 12, d: 4 },
    },
    rightLeg: {
      base: { u: 0, v: 16, w: 4, h: 12, d: 4 },
      overlay: { u: 0, v: 32, w: 4, h: 12, d: 4 },
    },
    leftLeg: {
      base: { u: 16, v: 48, w: 4, h: 12, d: 4 },
      overlay: { u: 0, v: 48, w: 4, h: 12, d: 4 },
    },
  };

  const { u, v, w, h, d } = boxMap[part][layer];

  switch (face) {
    case 'top':
      return { x: u + d, y: v, w, h: d };
    case 'bottom':
      return { x: u + d + w, y: v, w, h: d };
    case 'right':
      return { x: u, y: v + d, w: d, h };
    case 'front':
      return { x: u + d, y: v + d, w, h };
    case 'left':
      return { x: u + d + w, y: v + d, w: d, h };
    case 'back':
      return { x: u + d + w + d, y: v + d, w, h };
  }
}

export function createEmptySkinPixels(): string[] {
  return Array(64 * 64).fill('');
}

export function paintRectOnSkin(
  pixels: string[],
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  grain = 0
): void {
  for (let py = y; py < y + h; py++) {
    for (let px = x; px < x + w; px++) {
      if (px < 0 || px >= 64 || py < 0 || py >= 64) continue;
      if (grain > 0) {
        const delta = (((px * 13 + py * 29) % 11) - 5) * grain;
        pixels[py * 64 + px] = shadeColor(color, delta);
      } else {
        pixels[py * 64 + px] = color;
      }
    }
  }
}

export type SkinPresetId = 'emerald_knight' | 'cyber_explorer' | 'forest_ranger' | 'classic_blank';

export function generateSkinPreset(preset: SkinPresetId, slimModel = false): string[] {
  const px = createEmptySkinPixels();
  const armW = slimModel ? 3 : 4;

  const palettes: Record<
    SkinPresetId,
    { skin: string; hair: string; eyes: string; tunic: string; trim: string; pants: string; boots: string }
  > = {
    emerald_knight: {
      skin: '#e0b899',
      hair: '#2b2430',
      eyes: '#10b981',
      tunic: '#2d3748',
      trim: '#2dd4bf',
      pants: '#1e293b',
      boots: '#0f172a',
    },
    cyber_explorer: {
      skin: '#d9a985',
      hair: '#1e293b',
      eyes: '#38bdf8',
      tunic: '#1e2433',
      trim: '#f59e0b',
      pants: '#283044',
      boots: '#111827',
    },
    forest_ranger: {
      skin: '#e6bfa0',
      hair: '#5c3c24',
      eyes: '#22c55e',
      tunic: '#1f5132',
      trim: '#a87c4f',
      pants: '#3f2e21',
      boots: '#291d14',
    },
    classic_blank: {
      skin: '#d6a482',
      hair: '#4a3222',
      eyes: '#3b82f6',
      tunic: '#0284c7',
      trim: '#38bdf8',
      pants: '#334155',
      boots: '#475569',
    },
  };

  const p = palettes[preset];

  const fillPart = (part: SkinPartId, color: string, grain = 2) => {
    const faces: SkinFaceId[] = ['front', 'back', 'left', 'right', 'top', 'bottom'];
    faces.forEach((f) => {
      const r = getSkinFaceRect(part, 'base', f, slimModel);
      paintRectOnSkin(px, r.x, r.y, r.w, r.h, color, grain);
    });
  };

  // Base body parts
  fillPart('head', p.skin, 1.5);
  fillPart('body', p.tunic, 2.5);
  fillPart('rightArm', p.tunic, 2);
  fillPart('leftArm', p.tunic, 2);
  fillPart('rightLeg', p.pants, 2);
  fillPart('leftLeg', p.pants, 2);

  // Head details: hair & eyes
  const headFront = getSkinFaceRect('head', 'base', 'front', slimModel);
  const headTop = getSkinFaceRect('head', 'base', 'top', slimModel);
  const headBack = getSkinFaceRect('head', 'base', 'back', slimModel);
  const headLeft = getSkinFaceRect('head', 'base', 'left', slimModel);
  const headRight = getSkinFaceRect('head', 'base', 'right', slimModel);

  paintRectOnSkin(px, headTop.x, headTop.y, headTop.w, headTop.h, p.hair, 2);
  paintRectOnSkin(px, headBack.x, headBack.y, headBack.w, headBack.h, p.hair, 2);
  paintRectOnSkin(px, headLeft.x, headLeft.y, headLeft.w, 4, p.hair, 2);
  paintRectOnSkin(px, headRight.x, headRight.y, headRight.w, 4, p.hair, 2);
  paintRectOnSkin(px, headFront.x, headFront.y, headFront.w, 2, p.hair, 2);

  // Eyes (2px wide with white sclera)
  const setPx = (x: number, y: number, c: string) => {
    if (x >= 0 && x < 64 && y >= 0 && y < 64) px[y * 64 + x] = c;
  };
  setPx(headFront.x + 1, headFront.y + 4, '#ffffff');
  setPx(headFront.x + 2, headFront.y + 4, p.eyes);
  setPx(headFront.x + 5, headFront.y + 4, p.eyes);
  setPx(headFront.x + 6, headFront.y + 4, '#ffffff');
  // Subtle mouth
  setPx(headFront.x + 3, headFront.y + 6, shadeColor(p.skin, -28));
  setPx(headFront.x + 4, headFront.y + 6, shadeColor(p.skin, -28));

  // Hands (bottom of arms)
  (['rightArm', 'leftArm'] as SkinPartId[]).forEach((arm) => {
    (['front', 'back', 'left', 'right'] as SkinFaceId[]).forEach((f) => {
      const r = getSkinFaceRect(arm, 'base', f, slimModel);
      paintRectOnSkin(px, r.x, r.y + 8, r.w, 4, p.skin, 1);
      paintRectOnSkin(px, r.x, r.y + 7, r.w, 1, p.trim, 0);
    });
    const b = getSkinFaceRect(arm, 'base', 'bottom', slimModel);
    paintRectOnSkin(px, b.x, b.y, b.w, b.h, p.skin, 1);
  });

  // Chest crest & belt
  const bodyFront = getSkinFaceRect('body', 'base', 'front', slimModel);
  paintRectOnSkin(px, bodyFront.x + 2, bodyFront.y + 2, 4, 4, p.trim, 1);
  paintRectOnSkin(px, bodyFront.x, bodyFront.y + 10, 8, 2, p.boots, 0);
  paintRectOnSkin(px, bodyFront.x + 3, bodyFront.y + 10, 2, 2, p.trim, 0);

  // Boots at bottom of legs
  (['rightLeg', 'leftLeg'] as SkinPartId[]).forEach((leg) => {
    (['front', 'back', 'left', 'right'] as SkinFaceId[]).forEach((f) => {
      const r = getSkinFaceRect(leg, 'base', f, slimModel);
      paintRectOnSkin(px, r.x, r.y + 8, r.w, 4, p.boots, 1.5);
    });
  });

  // Outer overlay layer (visor/headband + jacket lapels + shoulder armor)
  const hatFront = getSkinFaceRect('head', 'overlay', 'front', slimModel);
  paintRectOnSkin(px, hatFront.x, hatFront.y + 1, 8, 1, p.trim, 0);
  if (preset === 'cyber_explorer') {
    paintRectOnSkin(px, hatFront.x + 1, hatFront.y + 3, 6, 2, '#38bdf8', 0);
  }
  const jacketFront = getSkinFaceRect('body', 'overlay', 'front', slimModel);
  paintRectOnSkin(px, jacketFront.x, jacketFront.y, 2, 10, shadeColor(p.tunic, 18), 1);
  paintRectOnSkin(px, jacketFront.x + 6, jacketFront.y, 2, 10, shadeColor(p.tunic, 18), 1);

  const rSleeve = getSkinFaceRect('rightArm', 'overlay', 'front', slimModel);
  const lSleeve = getSkinFaceRect('leftArm', 'overlay', 'front', slimModel);
  paintRectOnSkin(px, rSleeve.x, rSleeve.y, armW, 3, p.trim, 1);
  paintRectOnSkin(px, lSleeve.x, lSleeve.y, armW, 3, p.trim, 1);

  return px;
}

export function createStarterSkins(): MinecraftSkin[] {
  return [
    {
      id: 'skin_emerald_knight',
      name: 'Emerald Knight',
      slimModel: false,
      pixels: generateSkinPreset('emerald_knight', false),
    },
    {
      id: 'skin_cyber_explorer',
      name: 'Cyber Explorer',
      slimModel: true,
      pixels: generateSkinPreset('cyber_explorer', true),
    },
  ];
}

export function renderSkinToCanvas(pixels: string[], canvas: HTMLCanvasElement): void {
  if (canvas.width !== 64) canvas.width = 64;
  if (canvas.height !== 64) canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, 64, 64);
  for (let i = 0; i < 4096; i++) {
    const color = pixels[i];
    if (!color) continue;
    ctx.fillStyle = color;
    ctx.fillRect(i % 64, Math.floor(i / 64), 1, 1);
  }
}

export function encodeSkinToPngBytes(pixels: string[]): Uint8Array {
  const rgba = new Uint8Array(64 * 64 * 4);
  for (let i = 0; i < 4096; i++) {
    const hex = pixels[i];
    if (!hex || hex.length < 7 || !hex.startsWith('#')) continue;
    const n = parseInt(hex.slice(1, 7), 16);
    if (Number.isNaN(n)) continue;
    const idx = i * 4;
    rgba[idx] = (n >> 16) & 255;
    rgba[idx + 1] = (n >> 8) & 255;
    rgba[idx + 2] = n & 255;
    rgba[idx + 3] = 255;
  }
  return encodeRgbaToPng(64, 64, rgba);
}

/** Imports any uploaded 64x64 or legacy 64x32 Minecraft skin PNG into a 4096 pixel array */
export async function decodeSkinPngFile(file: File): Promise<string[]> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode PNG skin image'));
      el.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, 64, 64);

    // Handle both modern 64x64 and legacy 64x32 skins
    if (img.width === 64 && img.height === 32) {
      ctx.drawImage(img, 0, 0, 64, 32);
      // Mirror legacy right leg/arm to left leg/arm
      ctx.drawImage(img, 0, 16, 16, 16, 16, 48, 16, 16);
      ctx.drawImage(img, 40, 16, 16, 16, 32, 48, 16, 16);
    } else {
      ctx.drawImage(img, 0, 0, 64, 64);
    }

    const data = ctx.getImageData(0, 0, 64, 64).data;
    const pixels = createEmptySkinPixels();
    for (let i = 0; i < 4096; i++) {
      const a = data[i * 4 + 3];
      if (a < 20) continue;
      const r = data[i * 4].toString(16).padStart(2, '0');
      const g = data[i * 4 + 1].toString(16).padStart(2, '0');
      const b = data[i * 4 + 2].toString(16).padStart(2, '0');
      pixels[i] = `#${r}${g}${b}`;
    }
    return pixels;
  } finally {
    URL.revokeObjectURL(url);
  }
}
