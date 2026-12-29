const { selectTemplate } = require('../../services/bioTemplates');
const registry = require('../../public/js/bio-registry');

test('new profiles have a designed readable default while every existing ID remains selectable', () => {
  expect(selectTemplate().id).toBe('sky-ticket');
  for (const template of registry.templates) expect(selectTemplate({ templateId: template.id })).toBe(template);
});
test.each([
  ['rainy glass with blue lights', 'rain-window'],
  ['retro printed paper and a typewriter', 'ink-press'],
  ['evergreen christmas background', 'winter-radio'],
  ['candy pink polka dots', 'pink-pop'],
  ['rainbow pride background', 'pride-arc'],
])('catalog description %s selects %s', (backgroundDescription, id) => {
  expect(selectTemplate({ backgroundDescription }).id).toBe(id);
});
test('exact IDs take priority; unknown prose uses the documented default and IDs fail closed', () => {
  expect(selectTemplate({ templateId: 'minimal', backgroundDescription: 'rainy glass' }).id).toBe('minimal');
  expect(selectTemplate({ backgroundDescription: '<script>doEvil()</script>' }).id).toBe('sky-ticket');
  expect(() => selectTemplate({ templateId: 'not-a-template' })).toThrow('template ID');
});
