const esbuild = require('esbuild');
const fs = require('node:fs');
const path = require('node:path');

// Include the original license notices with the locally served, on-demand module.
const licenses = ['qrcode/license', 'dijkstrajs/LICENSE.md', 'jsqr/LICENSE']
  .map(file => fs.readFileSync(path.join('node_modules', file), 'utf8')).join('\n');

esbuild.buildSync({
  entryPoints: ['src/titli/photo-qr.js'],
  outfile: 'public/js/titli-photo-qr.js',
  bundle: true,
  format: 'esm',
  target: ['es2020'],
  minify: true,
  footer: { js: '/*!\n' + licenses + '\n*/' },
});
