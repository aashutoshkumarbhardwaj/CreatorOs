const esbuild = require("esbuild");

esbuild.buildSync({
  entryPoints: ["src/creator-pages/editor.js"],
  outfile: "public/js/creator-pages-editor.js",
  bundle: true,
  format: "iife",
  target: ["es2020"],
  minify: true,
  legalComments: "none",
});
console.log("Creator Pages editor bundle built.");
