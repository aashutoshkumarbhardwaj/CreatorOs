process.env.USE_MOCK_DB='true';
const {getSiteUrl,buildPageSeo,buildUrlSetXml,serializeJsonLd}=require('../../utils/seoCore');
const {approvedShowcase,publicUrl}=require('../../utils/customerShowcase');
const {buildRobotsTxt}=require('../../utils/sponsorshipSeo');
const {features}=require('../../utils/publicFeatures');
const original={SITE_URL:process.env.SITE_URL,APP_URL:process.env.APP_URL};
afterEach(()=>{for(const [k,v]of Object.entries(original))v===undefined?delete process.env[k]:process.env[k]=v;});

test('canonical origin uses trusted configuration, never a request host or unsafe scheme',()=>{
  process.env.SITE_URL='https://public.example/base?tracking=1';process.env.APP_URL='https://app.example';
  expect(getSiteUrl({get:()=> 'attacker.example'})).toBe('https://public.example');
  process.env.SITE_URL='javascript:alert(1)';expect(getSiteUrl()).toBe('https://app.example');
  process.env.SITE_URL='https://user:secret@wrong.example';expect(getSiteUrl()).toBe('https://app.example');
});

test('metadata shares one origin, strips tracking from canonicals and defaults to noindex',()=>{
  const meta=buildPageSeo({title:'Creator CRM',description:'Saved creator relationships',canonical:'https://old.example/features/creator-crm?utm_source=test'}, {origin:'https://public.example',path:'/features/creator-crm'});
  expect(meta.canonical).toBe('https://public.example/features/creator-crm');
  expect(meta.image).toMatch(/^https:\/\/public\.example\//);expect(meta.robots).toContain('noindex');
});

test('XML escapes destinations and emits real dates only',()=>{
  const xml=buildUrlSetXml([{loc:'https://public.example/?a=1&b=2'}, {loc:'https://public.example/page',lastmod:'2025-01-02T12:00:00Z'}, {loc:'https://public.example/bad-date',lastmod:'invalid'}, {loc:'https://public.example/page'}]);
  expect(xml).toContain('a=1&amp;b=2');expect(xml.match(/<lastmod>/g)).toHaveLength(1);
  expect(xml).toContain('2025-01-02T12:00:00.000Z');expect(xml.match(/<url>/g)).toHaveLength(3);
  expect(xml).not.toContain('<priority>');expect(xml).not.toContain('<changefreq>');
});

test('JSON-LD cannot end a script element or create executable markup',()=>{
  const text=serializeJsonLd({name:'</script><script>alert(1)</script>\u2028'});
  expect(text).not.toContain('</script>');expect(JSON.parse(text).name).toContain('</script>');
});

test('one robots group gives every crawler the same private-path restrictions',()=>{
  const robots=buildRobotsTxt('https://public.example');expect(robots.match(/User-agent:/g)).toHaveLength(1);
  for(const path of ['/api/','/services/','/dashboard','/bio','/integrations','/auth/','/mcp'])expect(robots).toContain('Disallow: '+path);
  expect(robots).toContain('Sitemap: https://public.example/sitemap.xml');
});

test('feature directory covers every primary creator surface with distinct concrete guidance',()=>{
  expect(new Set(features.map(f=>f.slug)).size).toBe(features.length);expect(features).toHaveLength(14);
  for(const f of features){expect(f.intro.length).toBeGreaterThan(90);expect(f.benefits).toHaveLength(3);expect(f.steps).toHaveLength(3);expect(f.faqs).toHaveLength(2);expect(f.limit.length).toBeGreaterThan(40);}
});

test('customer stories need permission and valid public material; consent references are never returned',()=>{
  const approved={name:'Test Creator',quote:'My approved test quote.',url:'/b/test-creator',permission:{granted:true,reference:'Isolated fixture consent'}};
  expect(approvedShowcase([{...approved,permission:{granted:false}}, {...approved,permission:{granted:true}}, approved])).toEqual([{name:'Test Creator',quote:approved.quote,url:'/b/test-creator',image:'',role:''}]);
  expect(approvedShowcase()).toEqual([]);expect(approvedShowcase(null)).toEqual([]);
});

test('customer links reject scripts, credentials, private local pages and sensitive query values',()=>{
  process.env.SITE_URL='https://public.example';
  for(const url of ['javascript:alert(1)','https://user:pass@host.example','/bio/editor','https://public.example/settings','https://creator.example/?access_token=secret'])expect(publicUrl(url)).toBe('');
  expect(publicUrl('https://creator.example/work')).toBe('https://creator.example/work');expect(publicUrl('/resources/guide')).toBe('/resources/guide');
});
