// Regenerate browser, install, social and legacy images from the Studio Key vectors.
const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');

const root = path.join(__dirname, '..', 'public');
const assets = path.join(root, 'assets');
const branding = path.join(assets, 'branding');
const cream = '#F5F1EA';

function vector(name, width) {
  return sharp(path.join(branding, name + '-light.svg'), { density: 300 }).resize(width);
}

async function tile(width, height, name, size) {
  const input = await vector(name, size).png().toBuffer();
  return sharp({ create: { width, height, channels: 3, background: cream } }).composite([{ input }]);
}

// ICO directory entries point to the same PNGs used by the HTML fallbacks.
function ico(images) {
  const header = Buffer.alloc(6 + images.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, png }, index) => {
    const entry = 6 + index * 16;
    header[entry] = header[entry + 1] = size;
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(png.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...images.map(image => image.png)]);
}

async function main() {
  const images = [];
  for (const size of [16, 32, 48, 64]) {
    const png = await (await tile(size, size, 'icon', Math.round(size * 0.9))).ensureAlpha().png().toBuffer();
    await fs.writeFile(path.join(root, `favicon-${size}x${size}.png`), png);
    images.push({ size, png });
  }
  await fs.writeFile(path.join(root, 'favicon.ico'), ico(images));
  for (const size of [180, 192, 512]) {
    const file = size === 180 ? 'apple-touch-icon.png' : `android-chrome-${size}x${size}.png`;
    const image = await tile(size, size, 'icon', Math.round(size * 0.74));
    await image.png().toFile(path.join(root, file));
  }

  await fs.copyFile(path.join(branding, 'icon-light.svg'), path.join(branding, 'bio-icon.svg'));

  // Keep previously shared URLs useful, including the 1.91:1 Open Graph image.
  await vector('icon', 512).png().toFile(path.join(branding, 'creatoros-icon.png'));
  await vector('wordmark', 1492).png().toFile(path.join(branding, 'creatoros-logo.png'));
  const icon = await tile(512, 512, 'icon', 380);
  const card = await tile(1200, 630, 'wordmark', 952);
  await icon.jpeg({ quality: 95 }).toFile(path.join(assets, 'creatoros-icon.jpeg'));
  await card.jpeg({ quality: 95 }).toFile(path.join(assets, 'creatoros-logo.jpeg'));
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
