process.env.USE_MOCK_DB='false';process.env.JWT_SECRET='isolated-public-seo-test-secret';
process.env.SITE_URL='https://public.example';process.env.BIO_PUBLIC_ORIGIN='https://public.example';
delete process.env.MONGODB_URI;
for(const key of ['REDIS_URI','REDIS_URL','OPENAI_API_KEY'])delete process.env[key];
const request=require('supertest');
const mongoose=require('mongoose');
const app=require('../../index');
const Bio=require('../../model/bioProfile');
const Page=require('../../model/resourcePage');
const {features}=require('../../utils/publicFeatures');
let server;
beforeAll(async()=>{server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));});
afterAll(async()=>{await new Promise(r=>server.close(r));});

test('public home, feature directory and every feature have unique correct metadata and real links',async()=>{
  const titles=new Set();
  for(const path of ['/','/features',...features.map(f=>'/features/'+f.slug),'/sitemap']) {
    const res=await request(server).get(path).set('Host','untrusted.example');expect(res.status).toBe(200);
    expect(res.headers['x-robots-tag']).not.toContain('noindex');
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(res.text).toContain(`rel="canonical" href="https://public.example${path}"`);
    expect(res.text).toContain('name="description"');expect(res.text).toContain('name="twitter:card"');
    expect(res.text.match(/<h1[ >]/g)).toHaveLength(1);
    const title=res.text.match(/<title>(.*?)<\/title>/)[1];expect(titles.has(title)).toBe(false);titles.add(title);
    for(const match of res.text.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g))expect(()=>JSON.parse(match[1])).not.toThrow();
    expect(res.text).not.toContain('three modules live');expect(res.text).not.toContain('Trusted by 10,000');
    expect(res.text).not.toContain('id="customer-stories"');
  }
});

test('private, auth and error responses keep noindex and workspace authorization',async()=>{
  for(const path of ['/dashboard','/bio','/integrations','/services/creator-crm','/settings','/file-upload']) {
    const res=await request(server).get(path);expect(res.status).toBe(302);expect(res.headers.location).toMatch(/^\/login/);expect(res.headers['x-robots-tag']).toContain('noindex');
  }
  for(const path of ['/login','/signup','/features/not-a-feature']) {
    const res=await request(server).get(path);expect(res.headers['x-robots-tag']).toContain('noindex');
    expect(res.text).toContain('noindex');
  }
});

test('root XML index discovers public static sections and published content maps, with no daily fake dates',async()=>{
  const root=await request(server).get('/sitemap.xml');expect(root.status).toBe(200);expect(root.text).toContain('<sitemapindex');
  const locations=[...root.text.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);expect(locations).toHaveLength(5);
  for(const loc of locations) {
    const res=await request(server).get(new URL(loc).pathname);expect(res.status).toBe(200);expect(res.text).toContain('<urlset');
    expect(res.text).not.toContain('<lastmod>');
    for(const privatePath of ['/dashboard</loc>','/settings</loc>','/services/'])expect(res.text).not.toContain(privatePath);
  }
  const statics=await request(server).get('/sitemap-static.xml');for(const f of features)expect(statics.text).toContain('/features/'+f.slug+'</loc>');
});

test('published sitemaps use snapshot opt-outs and publish dates, not private draft updates',async()=>{
  const userId=new mongoose.Types.ObjectId(),publishedAt=new Date('2025-02-03T04:05:06Z');
  await Bio.insertMany([
    {userId,handle:'public-seo-one',name:'Public reader',publishingStatus:'published',publishedContent:{seo:{indexable:true}},publishedAt},
    {userId,handle:'hidden-seo-one',name:'Hidden reader',publishingStatus:'published',publishedContent:{seo:{indexable:false}},publishedAt},
    {userId,handle:'draft-seo-one',name:'Private draft',publishingStatus:'draft',publishedContent:{seo:{indexable:true}},publishedAt},
    {userId,handle:'empty-seo-one',name:'No snapshot',publishingStatus:'published',publishedAt},
    {userId,handle:'unknown-seo-one',name:'Unknown indexing flag',publishingStatus:'published',publishedContent:{seo:{}},publishedAt}
  ]);
  await Page.insertMany([
    {userId,slug:'published-seo',title:'Private draft words',status:'published',seo:{indexable:false},publishedContent:{seo:{indexable:true}},publishedAt},
    {userId,slug:'hidden-seo',title:'Hidden',status:'published',publishedContent:{seo:{indexable:false}},publishedAt},
    {userId,slug:'private-seo',title:'Private',status:'draft',publishedContent:{seo:{indexable:true}},publishedAt}
  ]);
  const bios=await request(server).get('/sitemap-smart-bio.xml');expect(bios.text).toContain('/b/public-seo-one</loc>');expect(bios.text).not.toMatch(/hidden-seo|draft-seo|empty-seo|unknown-seo/);
  expect(bios.text).toContain('<lastmod>2025-02-03T04:05:06.000Z</lastmod>');
  const pages=await request(server).get('/sitemap-pages.xml');expect(pages.text).toContain('/resources/published-seo</loc>');expect(pages.text).not.toMatch(/hidden-seo|private-seo|Private draft words/);
  expect(pages.text).toContain('<lastmod>2025-02-03T04:05:06.000Z</lastmod>');
});

test('more than one thousand published entries are discoverable in stable bounded shards',async()=>{
  const userId=new mongoose.Types.ObjectId();
  await Page.insertMany(Array.from({length:1001},(_,i)=>({userId,slug:'shard-fixture-'+i,title:'Read fixture',status:'published',publishedContent:{seo:{indexable:true}}})));
  const index=await request(server).get('/sitemap.xml');expect(index.text).toContain('/sitemap-pages.xml?page=2</loc>');
  const first=await request(server).get('/sitemap-pages.xml'),second=await request(server).get('/sitemap-pages.xml?page=2');
  expect(first.text.match(/<url>/g)).toHaveLength(1000);expect(second.text.match(/<url>/g)).toHaveLength(2);
  const firstUrls=new Set([...first.text.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]));
  for(const [,url]of second.text.matchAll(/<loc>(.*?)<\/loc>/g))expect(firstUrls.has(url)).toBe(false);
  for(const query of ['0','-1','NaN','2e3','999999'])expect((await request(server).get('/sitemap-pages.xml?page='+query)).status).toBe(400);
  expect((await request(server).get('/sitemap-pages.xml?page=3')).status).toBe(404);
});

test('database errors return a retryable failure instead of a successful empty sitemap',async()=>{
  const spy=jest.spyOn(Bio,'countDocuments').mockRejectedValueOnce(new Error('Fixture failure'));
  try{const res=await request(server).get('/sitemap.xml');expect(res.status).toBe(503);expect(res.headers['retry-after']).toBe('60');expect(res.headers['cache-control']).toBe('no-store');expect(res.text).not.toContain('<urlset');}finally{spy.mockRestore();}
});


test('canonical aliases redirect permanently, while sign-in still issues its CSRF cookie',async()=>{
  for(const [path,location] of [['/Features/SMART-BIO/?from=test','/features/smart-bio?from=test'],['/services','/']]) {
    const res=await request(server).get(path);expect(res.status).toBe(301);expect(res.headers.location).toBe(location);
  }
  const login=await request(server).get('/login');expect(login.headers['set-cookie'].some(cookie=>cookie.startsWith('_csrf='))).toBe(true);
  const blocked=await request(server).post('/login').send({email:'fixture@example.test',password:'invalid'});expect(blocked.status).toBe(403);
  for(const path of ['/features','/sitemap.xml','/sitemap-static.xml','/robots.txt']) {
    const res=await request(server).get(path);expect(res.headers['set-cookie']).toBeUndefined();expect(res.headers['cache-control']).toContain('public');
  }
});

test('Bio URLs honor the same explicit SITE_URL as sitemap and preserve production configuration guard',()=>{
  const {publicOrigin}=require('../../services/smartBioService');
  const saved={};for(const key of ['SITE_URL','BIO_PUBLIC_ORIGIN','APP_URL','BASE_URL','NODE_ENV'])saved[key]=process.env[key];
  try {
    process.env.APP_URL='https://app.example';process.env.BIO_PUBLIC_ORIGIN='https://bio.example';
    expect(publicOrigin()).toBe('https://public.example');
    delete process.env.SITE_URL;expect(require('../../utils/seoCore').getSiteUrl()).toBe(publicOrigin());
    process.env.SITE_URL='https://public.example';
    delete process.env.APP_URL;delete process.env.BIO_PUBLIC_ORIGIN;delete process.env.BASE_URL;
    process.env.NODE_ENV='production';expect(publicOrigin()).toBe('https://public.example');
    delete process.env.SITE_URL;expect(publicOrigin()).toBeNull();
  } finally {for(const [key,value] of Object.entries(saved))if(value===undefined)delete process.env[key];else process.env[key]=value;}
});


test('home HTML and authenticated redirect are both private and never shared-cacheable',async()=>{
  const User=require('../../model/user'),jwt=require('jsonwebtoken');
  const user=await User.create({name:'SEO fixture',email:'seo-cache@test.invalid',password:'isolated-no-login-password',isVerified:true});
  try {
    const guest=await request(server).get('/');expect(guest.status).toBe(200);expect(guest.headers['cache-control']).toBe('private, no-store');
    const token=jwt.sign({id:String(user._id),email:user.email,role:user.role},process.env.JWT_SECRET);
    const member=await request(server).get('/').set('Cookie','token='+token);
    expect(member.status).toBe(302);expect(member.headers.location).toBe('/dashboard');expect(member.headers['cache-control']).toBe('private, no-store');
    expect(member.headers['set-cookie']).toBeUndefined();
  } finally {await User.deleteOne({_id:user._id});}
});
