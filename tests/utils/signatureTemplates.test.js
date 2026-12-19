const { signature, templates } = require('../../public/js/bio-registry');
const renderer = require('../../public/js/bio-renderer');
const { snapshot } = require('../../utils/smartBioValidation');
const { checkPublish } = require('../../services/smartBioService');
const ResourcePage = require('../../model/resourcePage');

test('the same nine signature designs are available in both services', () => {
  expect(templates).toHaveLength(48);
  expect(signature).toHaveLength(9);
  expect(new Set(templates.map(t => t.id)).size).toBe(templates.length);
  expect(ResourcePage.schema.path('templateId').enumValues).toEqual(templates.map(t => t.id));
});

test.each(templates)('$name passes publishing checks and uses only real profile and tracked links', theme => {
  const content = snapshot.parse({
    templateId: theme.id,
    profile: { name: 'Test author', socials: [{ id: 'author-social', url: 'https://instagram.com/author' }] },
    blocks: [{ id: 'author-link', type: 'link', content: { title: 'My shop', url: 'https://example.org/shop' } }],
  });
  expect(() => checkPublish(content)).not.toThrow();
  const html = renderer.render(content, { pageId: 'page-id' });
  expect(html).toContain('data-look="' + theme.id + '"');
  expect(html).toContain('/r/page-id.author-social');
  expect(html).toContain('/r/page-id.author-link');
  expect(html).toContain('Test author');
  expect(html).not.toContain('demo-portrait');
  expect(html).not.toContain('sample-link');
});

test.each(['visual-portfolio', 'aurora', 'emerald-minimal', 'creator-spotlight'])('%s respects saved light backgrounds', templateId => {
  const content = snapshot.parse({ templateId, profile: { name: 'Sam' }, appearance: { background: '#ffffff' } });
  expect(renderer.tokens(content).background).toBe('#ffffff');
  expect(renderer.render(content)).toContain('data-custom-background');
  expect(() => checkPublish(content)).not.toThrow();
  content.appearance.foreground = '#ffffff';
  expect(() => checkPublish(content)).toThrow();
});
