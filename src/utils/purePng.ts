import { CustomUiScreen, PixelGrid } from '../types/mod';

// CRC32 lookup table for valid PNG chunk checksums
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function writeU32BE(buf: Uint8Array, offset: number, val: number): void {
  buf[offset] = (val >>> 24) & 0xff;
  buf[offset + 1] = (val >>> 16) & 0xff;
  buf[offset + 2] = (val >>> 8) & 0xff;
  buf[offset + 3] = val & 0xff;
}

function makeChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  writeU32BE(chunk, 0, data.length);
  chunk[4] = type.charCodeAt(0);
  chunk[5] = type.charCodeAt(1);
  chunk[6] = type.charCodeAt(2);
  chunk[7] = type.charCodeAt(3);
  chunk.set(data, 8);
  const crc = crc32(chunk.subarray(4, 8 + data.length));
  writeU32BE(chunk, 8 + data.length, crc);
  return chunk;
}

/** Encodes raw RGBA bytes into a valid PNG binary using uncompressed zlib store blocks (zero dependencies). */
export function encodeRgbaToPng(width: number, height: number, rgba: Uint8Array): Uint8Array {
  const stride = width * 4;
  const raw = new Uint8Array(height * (1 + stride));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + stride)] = 0; // Filter type 0 (None)
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), y * (1 + stride) + 1);
  }

  // Build valid zlib stream with 65535-byte uncompressed DEFLATE blocks
  const maxBlock = 65535;
  const numBlocks = Math.max(1, Math.ceil(raw.length / maxBlock));
  const zlibOut = new Uint8Array(2 + raw.length + numBlocks * 5 + 4);
  zlibOut[0] = 0x78; // CMF
  zlibOut[1] = 0x01; // FLG
  let pos = 2;
  for (let i = 0; i < numBlocks; i++) {
    const start = i * maxBlock;
    const end = Math.min(raw.length, start + maxBlock);
    const len = end - start;
    const isFinal = i === numBlocks - 1 ? 1 : 0;
    zlibOut[pos++] = isFinal;
    zlibOut[pos++] = len & 0xff;
    zlibOut[pos++] = (len >>> 8) & 0xff;
    const nlen = ~len & 0xffff;
    zlibOut[pos++] = nlen & 0xff;
    zlibOut[pos++] = (nlen >>> 8) & 0xff;
    zlibOut.set(raw.subarray(start, end), pos);
    pos += len;
  }
  writeU32BE(zlibOut, pos, adler32(raw));

  const ihdr = new Uint8Array(13);
  writeU32BE(ihdr, 0, width);
  writeU32BE(ihdr, 4, height);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdrChunk = makeChunk('IHDR', ihdr);
  const idatChunk = makeChunk('IDAT', zlibOut);
  const iendChunk = makeChunk('IEND', new Uint8Array(0));

  const out = new Uint8Array(sig.length + ihdrChunk.length + idatChunk.length + iendChunk.length);
  let off = 0;
  out.set(sig, off);
  off += sig.length;
  out.set(ihdrChunk, off);
  off += ihdrChunk.length;
  out.set(idatChunk, off);
  off += idatChunk.length;
  out.set(iendChunk, off);
  return out;
}

function parseHexRgba(hex: string): [number, number, number, number] {
  if (!hex || hex.length < 7 || !hex.startsWith('#')) return [0, 0, 0, 0];
  const n = parseInt(hex.slice(1, 7), 16);
  if (Number.isNaN(n)) return [0, 0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

export function encodePixelGridToPng(grid: PixelGrid, scale = 1): Uint8Array {
  const size = 16 * scale;
  const rgba = new Uint8Array(size * size * 4);
  for (let i = 0; i < 256; i++) {
    const [r, g, b, a] = parseHexRgba(grid[i] || '');
    if (a === 0) continue;
    const gx = i % 16;
    const gy = Math.floor(i / 16);
    for (let sy = 0; sy < scale; sy++) {
      for (let sx = 0; sx < scale; sx++) {
        const px = gx * scale + sx;
        const py = gy * scale + sy;
        const idx = (py * size + px) * 4;
        rgba[idx] = r;
        rgba[idx + 1] = g;
        rgba[idx + 2] = b;
        rgba[idx + 3] = a;
      }
    }
  }
  return encodeRgbaToPng(size, size, rgba);
}

export function encodeGuiBackgroundToPng(screen: CustomUiScreen): Uint8Array {
  const w = 256;
  const h = 256;
  const rgba = new Uint8Array(w * h * 4);

  const fillRect = (rx: number, ry: number, rw: number, rh: number, hex: string) => {
    const [r, g, b, a] = parseHexRgba(hex);
    const x0 = Math.max(0, Math.floor(rx));
    const y0 = Math.max(0, Math.floor(ry));
    const x1 = Math.min(w, Math.floor(rx + rw));
    const y1 = Math.min(h, Math.floor(ry + rh));
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const idx = (y * w + x) * 4;
        rgba[idx] = r;
        rgba[idx + 1] = g;
        rgba[idx + 2] = b;
        rgba[idx + 3] = a;
      }
    }
  };

  const bg = screen.theme === 'stone' ? '#c6c6c6' : screen.theme === 'dark' ? '#2b2f3a' : '#24222c';
  const hi = screen.theme === 'stone' ? '#ffffff' : screen.theme === 'dark' ? '#4a5163' : '#5b5272';
  const lo = screen.theme === 'stone' ? '#555555' : screen.theme === 'dark' ? '#171920' : '#14121a';
  const slotBg = screen.theme === 'stone' ? '#8b8b8b' : screen.theme === 'dark' ? '#1b1e26' : '#181520';
  const slotDark = screen.theme === 'stone' ? '#373737' : screen.theme === 'dark' ? '#0d0e13' : '#0c0a12';

  fillRect(0, 0, screen.width, screen.height, '#000000');
  fillRect(1, 1, screen.width - 2, screen.height - 2, hi);
  fillRect(3, 3, screen.width - 4, screen.height - 4, lo);
  fillRect(3, 3, screen.width - 6, screen.height - 6, bg);

  const drawSlot = (x: number, y: number) => {
    fillRect(x, y, 18, 18, slotDark);
    fillRect(x + 1, y + 1, 17, 17, hi);
    fillRect(x + 1, y + 1, 16, 16, slotBg);
  };

  for (const widget of screen.widgets) {
    if (widget.type === 'slot') {
      drawSlot(widget.x, widget.y);
    } else if (widget.type === 'energy') {
      fillRect(widget.x, widget.y, widget.width, widget.height, slotDark);
      fillRect(widget.x + 1, widget.y + 1, widget.width - 2, widget.height - 2, slotBg);
    } else if (widget.type === 'player_inventory') {
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 9; c++) {
          drawSlot(widget.x + c * 18, widget.y + r * 18);
        }
      }
      for (let c = 0; c < 9; c++) {
        drawSlot(widget.x + c * 18, widget.y + 58);
      }
    }
  }

  return encodeRgbaToPng(w, h, rgba);
}

export function encodeEffectParticleToPng(
  primaryHex: string,
  accentHex: string,
  shape: string
): Uint8Array {
  const size = 16;
  const rgba = new Uint8Array(size * size * 4);
  const [pr, pg, pb] = parseHexRgba(primaryHex || '#2dd4bf');
  const [ar, ag, ab] = parseHexRgba(accentHex || '#ffffff');

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - 8) / 7.5;
      const dy = (y + 0.5 - 8) / 7.5;
      const dist = Math.sqrt(dx * dx + dy * dy);
      let alpha = 0;
      let coreMix = 0;

      if (shape === 'star_glint') {
        const cross = Math.max(
          Math.max(0, 1 - Math.abs(dx) * 3.8) * Math.max(0, 1 - Math.abs(dy) * 1.05),
          Math.max(0, 1 - Math.abs(dy) * 3.8) * Math.max(0, 1 - Math.abs(dx) * 1.05)
        );
        const glow = Math.max(0, 1 - dist * 1.45);
        alpha = Math.min(1, cross * 1.15 + glow * 0.5);
        coreMix = Math.max(0, 1 - dist * 2.1);
      } else if (shape === 'rune_cube') {
        const box = Math.max(Math.abs(dx), Math.abs(dy));
        if (box < 0.78) {
          alpha = box > 0.52 ? 0.95 : 0.72;
          coreMix = box < 0.36 ? 0.85 : 0.25;
        }
      } else if (shape === 'smoke_puff') {
        alpha = Math.max(0, 1 - dist * 1.1) * 0.78;
        coreMix = Math.max(0, 1 - dist * 1.8) * 0.4;
      } else {
        // pixel_spark / flame_ember
        alpha = Math.max(0, 1 - dist * 1.18);
        coreMix = Math.max(0, 1 - dist * 2.2);
      }

      if (alpha <= 0.04) continue;
      const idx = (y * size + x) * 4;
      rgba[idx] = Math.min(255, Math.round(pr * (1 - coreMix) + ar * coreMix));
      rgba[idx + 1] = Math.min(255, Math.round(pg * (1 - coreMix) + ag * coreMix));
      rgba[idx + 2] = Math.min(255, Math.round(pb * (1 - coreMix) + ab * coreMix));
      rgba[idx + 3] = Math.min(255, Math.round(alpha * 255));
    }
  }
  return encodeRgbaToPng(size, size, rgba);
}

export function encodeEffectSlashToPng(
  startHex: string,
  endHex: string
): Uint8Array {
  const w = 32;
  const h = 16;
  const rgba = new Uint8Array(w * h * 4);
  const [sr, sg, sb] = parseHexRgba(startHex || '#5eead4');
  const [er, eg, eb] = parseHexRgba(endHex || '#0d9488');

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1); // 0..1 along arc
      const v = (y + 0.5) / h; // 0..1 across height
      const archCenter = 0.28 + Math.sin(u * Math.PI) * 0.45;
      const halfThick = Math.sin(u * Math.PI) * 0.26;
      const dist = Math.abs(v - archCenter);
      if (halfThick <= 0.02 || dist > halfThick) continue;

      const edgeFalloff = 1 - dist / halfThick;
      const core = Math.pow(edgeFalloff, 1.6);
      const t = u;
      const idx = (y * w + x) * 4;
      rgba[idx] = Math.min(255, Math.round((sr * (1 - t) + er * t) * (1 - core * 0.5) + 255 * core * 0.5));
      rgba[idx + 1] = Math.min(255, Math.round((sg * (1 - t) + eg * t) * (1 - core * 0.5) + 255 * core * 0.5));
      rgba[idx + 2] = Math.min(255, Math.round((sb * (1 - t) + eb * t) * (1 - core * 0.5) + 255 * core * 0.5));
      rgba[idx + 3] = Math.min(255, Math.round(edgeFalloff * 245));
    }
  }
  return encodeRgbaToPng(w, h, rgba);
}

