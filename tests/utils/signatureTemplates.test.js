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

test('Smart Bio descriptions allow up to 100 words and reject longer content at the API schema', () => {
  const { draftInput } = require('../../utils/smartBioValidation');
  const words = Array.from({ length: 100 }, (_, index) => `word${index}`);
  const accepted = draftInput.safeParse({ revision: 0, content: { profile: { name: 'A creator', bio: words.join(' ') } } });
  const rejected = draftInput.safeParse({ revision: 0, content: { profile: { name: 'A creator', bio: [...words, 'extra'].join(' ') } } });

  expect(accepted.success).toBe(true);
  expect(rejected.success).toBe(false);
  expect(rejected.error.issues).toEqual(expect.arrayContaining([
    expect.objectContaining({ path: ['content', 'profile', 'bio'], message: 'Bio must be 100 words or fewer' }),
  ]));
});

test.each(['visual-portfolio', 'aurora', 'emerald-minimal', 'creator-spotlight'])('%s respects saved light backgrounds', templateId => {
  const content = snapshot.parse({ templateId, profile: { name: 'Sam' }, appearance: { background: '#ffffff' } });
  expect(renderer.tokens(content).background).toBe('#ffffff');
  expect(renderer.render(content)).toContain('data-custom-background');
  expect(() => checkPublish(content)).not.toThrow();
  content.appearance.foreground = '#ffffff';
  expect(() => checkPublish(content)).toThrow();
});

test('profiles with accounts alone show accessible tracked icons', () => {
  const { socialGlyph, recognizeSocial } = require('../../public/js/bio-registry');
  const socials = ['medium.com', 'twitch.tv', 'substack.com', 'pinterest.com', 'snapchat.com', 'reddit.com', 'threads.net', 'unknown.example']
    .map((host, i) => ({ id: 'profile-link-' + i, url: 'https://' + host + '/author' }));
  const html = renderer.render(snapshot.parse({ profile: { name: 'Pat', socials } }), { pageId: 'studio' });
  expect(html).toContain('aria-label="Social accounts"');
  expect(html).not.toContain('bio-empty');
  for (const { url, id } of socials) {
    const icon = socialGlyph(recognizeSocial(url));
    expect(icon).not.toContain('<text');
    expect(html).toContain(icon);
    expect(html).toContain('/r/studio.' + id);
  }
  expect(html).toContain('unknown.example');
});

test('bio and link title restrictions preserve Unicode and reject URLs and excessive words', () => {
  const rules = require('../../public/js/bio-text');
  expect(rules.clean('नमस्ते **creator** https://example.org !')).toBe('नमस्ते creator');
  expect(rules.issue({ profile: { bio: 'Hello *world*' } })).toMatchObject({ path:'profile.bio' });
  expect(rules.issue({ blocks:[{type:'link',content:{title:'https://example.org'}}] })).toMatchObject({path:'blocks.0.content.title'});
  expect(rules.issue({ blocks:[{type:'link',content:{title:Array(20).fill('hello').join(' ')}}] })).toBeTruthy();
  expect(rules.issue({ blocks:[{type:'link',content:{title:Array(19).fill('hello').join(' ')}}] })).toBeNull();
});
