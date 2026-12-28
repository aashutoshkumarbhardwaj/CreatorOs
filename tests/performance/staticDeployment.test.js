const fs = require('node:fs');
const path = require('node:path');
const config = require('../../vercel.json');

test('public assets are build outputs routed before the app function', () => {
  expect(config.builds).toContainEqual({ src: 'public/**', use: '@vercel/static' });
  const appIndex = config.routes.findIndex(r => r.dest === 'index.js');
  for (const url of ['/css/dashboard-layout.css', '/css/style.css', '/js/bio-editor.js', '/assets/branding/wordmark-light.svg', '/favicon.ico', '/site.webmanifest']) {
    const i = config.routes.findIndex(r => r.src && new RegExp('^' + r.src + '$').test(url));
    expect(i).toBeLessThan(appIndex);
    const route = config.routes[i];
    const destination = url.replace(new RegExp('^' + route.src + '$'), route.dest);
    expect(fs.statSync(path.resolve(__dirname, '../..', '.' + destination)).isFile()).toBe(true);
    expect(route.methods).toEqual(['GET', 'HEAD']);
    expect(route.continue).toBeUndefined();
    expect(route.headers['Cache-Control']).toContain('max-age=');
  }
});

test.each(['/dashboard', '/bio', '/file-upload', '/services/url-shortener', '/services/dm-automation', '/services/creator-crm', '/services/content-os', '/api/urls', '/resources/private'])('private/dynamic path %s is never classified as a static asset', url => {
  const route = config.routes.find(r => r.src && new RegExp('^' + r.src + '$').test(url));
  expect(route.dest).toBe('index.js');
  expect(route.headers?.['Cache-Control']).toBeUndefined();
});
