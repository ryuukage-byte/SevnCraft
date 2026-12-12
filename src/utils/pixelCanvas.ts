import { MobPattern, PixelGrid } from '../types/mod';
import { shadeColor } from '../data/presets';

/** Draws a 16x16 PixelGrid onto an HTMLCanvasElement at the requested pixel scale */
export function renderPixelGridToCanvas(
  grid: PixelGrid,
  canvas: HTMLCanvasElement,
  scale = 1
): void {
  const size = 16 * scale;
  if (canvas.width !== size) canvas.width = size;
  if (canvas.height !== size) canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, size, size);
  ctx.imageSmoothingEnabled = false;

  for (let i = 0; i < 256; i++) {
    const color = grid[i];
    if (!color) continue;
    const x = (i % 16) * scale;
    const y = Math.floor(i / 16) * scale;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, scale, scale);
  }
}

/** Converts a 16x16 PixelGrid into a data URL (PNG) */
export function pixelGridToDataUrl(grid: PixelGrid, scale = 1): string {
  const canvas = document.createElement('canvas');
  renderPixelGridToCanvas(grid, canvas, scale);
  return canvas.toDataURL('image/png');
}

/** Converts a 16x16 PixelGrid into a raw PNG Uint8Array for JSZip packaging */
export async function pixelGridToPngBytes(grid: PixelGrid, scale = 1): Promise<Uint8Array> {
  const canvas = document.createElement('canvas');
  renderPixelGridToCanvas(grid, canvas, scale);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return new Uint8Array();
  const buf = await blob.arrayBuffer();
  return new Uint8Array(buf);
}

/** Creates a procedural 16x16 mob limb canvas texture matching color & pattern */
export function createMobPartCanvas(baseHex: string, pattern: MobPattern, seed = 17): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      let delta = 0;
      const border = x === 0 || x === 15 || y === 0 || y === 15;
      if (pattern === 'solid') {
        delta = border ? -14 : (rand() - 0.5) * 6;
      } else if (pattern === 'noise') {
        delta = (border ? -18 : 0) + (rand() - 0.5) * 28;
      } else if (pattern === 'cracked') {
        const crack = (x + y * 2) % 9 === 0 && (x > 2 && x < 13);
        delta = crack ? -42 : (border ? -22 : 0) + (rand() - 0.5) * 20;
      } else if (pattern === 'crystal') {
        const facet = ((x * 3 + y * 5) % 9) - 4;
        const sheen = x === y || x + y === 15 ? 36 : 0;
        delta = facet * 6 + sheen + (rand() - 0.5) * 12;
      } else if (pattern === 'scales') {
        const scaleEdge = (y % 4 === 0) || ((x + (Math.floor(y / 4) % 2) * 2) % 4 === 0);
        delta = scaleEdge ? -26 : 12 + (rand() - 0.5) * 14;
      }
      ctx.fillStyle = shadeColor(baseHex, delta);
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return canvas;
}
