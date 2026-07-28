/**
 * generate-icons.js
 * Creates valid PNG icon files for the AMA Bot Teams manifest.
 * Uses only built-in Node.js modules (no external dependencies).
 *
 * Outputs:
 *   color.png   - 192x192 solid #2e7d32 green with a white "A" hexagon motif
 *   outline.png - 32x32 transparent background with white outline hexagon + "A"
 */

const fs = require("fs");
const zlib = require("zlib");
const path = require("path");

// ── PNG helpers ──────────────────────────────────────────────────────────────

function crc32(buf) {
  // Standard CRC-32 used by PNG
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typebuf = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const combined = Buffer.concat([typebuf, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, combined, crc]);
}

function buildPNG(width, height, rgba) {
  // rgba: Uint8Array of width*height*4 bytes (RGBA)
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // color type: RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  const ihdrChunk = pngChunk("IHDR", ihdr);

  // IDAT – raw image data with filter byte 0 (None) per row
  const rawRows = [];
  for (let y = 0; y < height; y++) {
    rawRows.push(Buffer.from([0])); // filter: None
    rawRows.push(Buffer.from(rgba.buffer, rgba.byteOffset + y * width * 4, width * 4));
  }
  const raw = Buffer.concat(rawRows);
  const compressed = zlib.deflateSync(raw, { level: 9 });
  const idatChunk = pngChunk("IDAT", compressed);

  // IEND
  const iendChunk = pngChunk("IEND", Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

// ── Drawing helpers ──────────────────────────────────────────────────────────

function setPixel(rgba, w, x, y, r, g, b, a) {
  if (x < 0 || x >= w || y < 0) return;
  const idx = (y * w + x) * 4;
  if (idx + 3 >= rgba.length) return;
  // Alpha blend
  const srcA = a / 255;
  const dstA = rgba[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA === 0) return;
  rgba[idx]     = Math.round((r * srcA + rgba[idx]     * dstA * (1 - srcA)) / outA);
  rgba[idx + 1] = Math.round((g * srcA + rgba[idx + 1] * dstA * (1 - srcA)) / outA);
  rgba[idx + 2] = Math.round((b * srcA + rgba[idx + 2] * dstA * (1 - srcA)) / outA);
  rgba[idx + 3] = Math.round(outA * 255);
}

function fillRect(rgba, w, x0, y0, rw, rh, r, g, b, a) {
  for (let dy = 0; dy < rh; dy++) {
    for (let dx = 0; dx < rw; dx++) {
      setPixel(rgba, w, x0 + dx, y0 + dy, r, g, b, a);
    }
  }
}

function fillCircle(rgba, w, cx, cy, radius, r, g, b, a) {
  const r2 = radius * radius;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy <= r2) {
        setPixel(rgba, w, Math.round(cx + dx), Math.round(cy + dy), r, g, b, a);
      }
    }
  }
}

function drawHexagon(rgba, w, cx, cy, radius, r, g, b, a, fill) {
  // Compute hexagon vertices (flat-top)
  const vertices = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 6;
    vertices.push({
      x: cx + radius * Math.cos(angle),
      y: cy + radius * Math.sin(angle),
    });
  }

  if (fill) {
    // Scanline fill
    const minY = Math.floor(Math.min(...vertices.map((v) => v.y)));
    const maxY = Math.ceil(Math.max(...vertices.map((v) => v.y)));
    for (let y = minY; y <= maxY; y++) {
      const intersections = [];
      for (let i = 0; i < 6; i++) {
        const v1 = vertices[i];
        const v2 = vertices[(i + 1) % 6];
        if ((v1.y <= y && v2.y > y) || (v2.y <= y && v1.y > y)) {
          const t = (y - v1.y) / (v2.y - v1.y);
          intersections.push(v1.x + t * (v2.x - v1.x));
        }
      }
      intersections.sort((a, b) => a - b);
      for (let i = 0; i < intersections.length - 1; i += 2) {
        const x0 = Math.ceil(intersections[i]);
        const x1 = Math.floor(intersections[i + 1]);
        for (let x = x0; x <= x1; x++) {
          setPixel(rgba, w, x, y, r, g, b, a);
        }
      }
    }
  } else {
    // Outline only – draw thick lines between vertices
    for (let i = 0; i < 6; i++) {
      const v1 = vertices[i];
      const v2 = vertices[(i + 1) % 6];
      drawLineThick(rgba, w, v1.x, v1.y, v2.x, v2.y, r, g, b, a, 2);
    }
  }
}

function drawLineThick(rgba, w, x0, y0, x1, y1, r, g, b, a, thickness) {
  const dist = Math.sqrt((x1 - x0) ** 2 + (y1 - y0) ** 2);
  const steps = Math.ceil(dist * 2);
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const cx = x0 + (x1 - x0) * t;
    const cy = y0 + (y1 - y0) * t;
    fillCircle(rgba, w, Math.round(cx), Math.round(cy), thickness, r, g, b, a);
  }
}

function drawLetterN(rgba, w, cx, cy, size, r, g, b, a, thickness) {
  // Draw "N" as three strokes: left vertical, diagonal, right vertical
  const halfH = size / 2;
  const halfW = size / 3;
  const t = thickness;

  // Left vertical
  fillRect(rgba, w, Math.round(cx - halfW - t / 2), Math.round(cy - halfH), t, Math.round(halfH * 2), r, g, b, a);
  // Right vertical
  fillRect(rgba, w, Math.round(cx + halfW - t / 2), Math.round(cy - halfH), t, Math.round(halfH * 2), r, g, b, a);
  // Diagonal from top-left to bottom-right
  drawLineThick(
    rgba, w,
    cx - halfW, cy - halfH,
    cx + halfW, cy + halfH,
    r, g, b, a,
    Math.max(1, Math.floor(t / 2))
  );
}

// ── Generate color.png (192x192) ────────────────────────────────────────────

function generateColorIcon() {
  const W = 192, H = 192;
  const rgba = new Uint8Array(W * H * 4);

  // Fill background with #2e7d32 (AMA green)
  const bgR = 0x2e, bgG = 0x7d, bgB = 0x32;
  for (let i = 0; i < W * H; i++) {
    rgba[i * 4]     = bgR;
    rgba[i * 4 + 1] = bgG;
    rgba[i * 4 + 2] = bgB;
    rgba[i * 4 + 3] = 255;
  }

  // Rounded-corner effect: cut corners to approximate a rounded square
  const cornerR = 24;
  for (let y = 0; y < cornerR; y++) {
    for (let x = 0; x < cornerR; x++) {
      const dx = cornerR - x - 1;
      const dy = cornerR - y - 1;
      if (dx * dx + dy * dy > cornerR * cornerR) {
        // Top-left
        setPixel(rgba, W, x, y, 0, 0, 0, 0);
        rgba[(y * W + x) * 4 + 3] = 0;
        // Top-right
        const xr = W - 1 - x;
        rgba[(y * W + xr) * 4 + 3] = 0;
        // Bottom-left
        const yb = H - 1 - y;
        rgba[(yb * W + x) * 4 + 3] = 0;
        // Bottom-right
        rgba[(yb * W + xr) * 4 + 3] = 0;
      }
    }
  }

  // Draw white hexagon (filled)
  drawHexagon(rgba, W, 96, 96, 62, 255, 255, 255, 255, true);

  // Draw "N" in dark blue on top of hexagon
  drawLetterN(rgba, W, 96, 96, 56, bgR, bgG, bgB, 255, 12);

  return buildPNG(W, H, rgba);
}

// ── Generate outline.png (32x32) ────────────────────────────────────────────

function generateOutlineIcon() {
  const W = 32, H = 32;
  const rgba = new Uint8Array(W * H * 4);
  // Fully transparent by default (all zeros)

  // Draw white hexagon outline
  drawHexagon(rgba, W, 16, 16, 11, 255, 255, 255, 255, false);

  // Draw white "N"
  drawLetterN(rgba, W, 16, 16, 10, 255, 255, 255, 255, 2);

  return buildPNG(W, H, rgba);
}

// ── Main ─────────────────────────────────────────────────────────────────────

const outDir = __dirname;

const colorPng = generateColorIcon();
fs.writeFileSync(path.join(outDir, "color.png"), colorPng);
console.log(`Created color.png   (${colorPng.length} bytes, 192x192)`);

const outlinePng = generateOutlineIcon();
fs.writeFileSync(path.join(outDir, "outline.png"), outlinePng);
console.log(`Created outline.png (${outlinePng.length} bytes, 32x32)`);

console.log("Done. Both icons are valid PNGs.");
