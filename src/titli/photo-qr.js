import { create } from 'qrcode/lib/core/qrcode';
import jsQR from 'jsqr';

// Composite only the data area. The encoder marks alignment, timing, finder,
// format and version cells as reserved. All of those remain solid.
function draw(canvas, photo, modules, core, tint) {
  const unit = 16;
  const margin = 4 * unit;
  const side = modules.size * unit;
  canvas.width = canvas.height = side + 2 * margin;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(photo, margin, margin, side, side);
  for (let row = 0; row < modules.size; row++) {
    for (let col = 0; col < modules.size; col++) {
      const x = margin + col * unit;
      const y = margin + row * unit;
      ctx.fillStyle = modules.get(row, col) ? '#000' : '#fff';
      if (modules.isReserved(row, col)) {
        ctx.fillRect(x, y, unit, unit);
        continue;
      }
      // Retain the image at the edges and give scanners a high-contrast center.
      ctx.globalAlpha = tint;
      ctx.fillRect(x, y, unit, unit);
      ctx.globalAlpha = 1;
      const inset = (unit - core) / 2;
      ctx.fillRect(x + inset, y + inset, core, core);
    }
  }
}

function readsAs(canvas, expected, size) {
  const sample = document.createElement('canvas');
  sample.width = sample.height = size;
  const ctx = sample.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, 0, 0, size, size);
  const pixels = ctx.getImageData(0, 0, size, size);
  return jsQR(pixels.data, size, size, { inversionAttempts: 'dontInvert' })?.data === expected;
}

export function photoQr(photo, url, stronger) {
  const options = { errorCorrectionLevel: 'H' };
  const qr = create(url, options);
  // A dense grid keeps recognizable detail even when the URL is very short.
  const { modules } = qr.version < 9 ? create(url, { ...options, version: 9 }) : qr;
  const canvas = document.createElement('canvas');
  const styles = [[8, .12], [10, .22], [12, .35]];
  for (const [core, tint] of styles.slice(stronger ? 1 : 0)) {
    draw(canvas, photo, modules, core, tint);
    if (readsAs(canvas, url, 320) && readsAs(canvas, url, canvas.width)) return canvas.toDataURL('image/png');
  }
  return null;
}
