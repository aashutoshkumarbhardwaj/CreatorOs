process.env.USE_MOCK_DB='false';
process.env.JWT_SECRET='universal-social-library-test-only';
delete process.env.MONGODB_URI;
for(const key of ['REDIS_URI','REDIS_URL','OPENAI_API_KEY'])delete process.env[key];
const request=require('supertest'),jwt=require('jsonwebtoken');
const User=require('../../model/user'),Bio=require('../../model/bioProfile');
const app=require('../../index');
describe('universal social library',()=>{
  let user,other,cookies;
  const call=(method,url)=>request(app)[method](url).set('Cookie',cookies).set({'x-csrf-token':'library-test',Accept:'application/json'});
  beforeAll(async()=>{
    user=await User.create({name:'Library creator',email:'library-owner@test.invalid',password:'fixture-only',isVerified:true,socialProfilesConfigured:true});
    other=await User.create({name:'Other',email:'library-other@test.invalid',password:'fixture-only',isVerified:true});
    cookies=['token='+jwt.sign({id:String(user._id),email:user.email},process.env.JWT_SECRET),'_csrf=library-test'];
  });
  test('explicit discovery recovers block and legacy links without changing removed defaults or crossing owners',async()=>{
    await Bio.create({userId:user._id,handle:'library-legacy',name:'Library',links:[{label:'Older profile',url:'https://github.com/legacy-library'}],draftContent:{profile:{socials:[]},blocks:[{type:'social',content:{items:[{url:'https://instagram.com/library.owner'}]}},{type:'link',content:{url:'https://portfolio.example.org/work?ref=bio#projects'}}]}});
    await Bio.create({userId:other._id,handle:'library-foreign',name:'Foreign',socials:[{platform:'X',url:'https://x.com/not-this-owner'}]});
    const result=await call('get','/api/settings/social-profiles/discover?source=bio');
    expect(result.status).toBe(200);
    const urls=result.body.candidates.map(row=>row.url);
    expect(urls).toEqual(expect.arrayContaining(['https://instagram.com/library.owner','https://github.com/legacy-library','https://portfolio.example.org/work?ref=bio#projects']));
    expect(urls).not.toContain('https://x.com/not-this-owner');
    expect((await call('get','/api/settings/social-profiles')).body.profiles).toEqual([]);
    expect((await User.findById(user._id)).socialProfilesConfigured).toBe(true);
  });
  test('new Bio block destinations are remembered; unrelated saves cannot restore a Settings removal',async()=>{
    const created=await call('post','/bio/api/page').send({username:'library-blocks',content:{profile:{name:'Library'},blocks:[{id:'library-link',type:'link',content:{title:'My work',url:'https://work.example.org/?a=1#about'}},{id:'library-social',type:'social',content:{items:[{id:'library-ig',title:'Instagram',url:'https://instagram.com/library.new'}]}}]}});
    expect(created.status).toBe(201);
    let state=(await call('get','/api/settings/social-profiles')).body;
    expect(state.profiles).toEqual(expect.arrayContaining(['https://work.example.org/?a=1#about','https://instagram.com/library.new']));
    expect((await call('put','/api/settings/social-profiles').send({revision:state.revision,profiles:[]})).status).toBe(200);
    const bio=created.body.data;bio.draft.profile.bio='Only a text edit';
    expect((await call('put','/bio/api/draft').send({pageId:bio.id,revision:bio.revision,content:bio.draft})).status).toBe(200);
    expect((await call('get','/api/settings/social-profiles')).body.profiles).toEqual([]);
  });
  test('discovery validates source and cursor, and requires authentication',async()=>{
    expect((await call('get','/api/settings/social-profiles/discover?source=other-users')).status).toBe(400);
    expect((await call('get','/api/settings/social-profiles/discover?before=not-an-id')).status).toBe(400);
    expect((await request(app).get('/api/settings/social-profiles/discover').set('Accept','application/json')).status).toBe(401);
  });
  test('discovery paginates each owner source and retains exact URLs',async()=>{
    const Resource=require('../../model/resourcePage'),Url=require('../../model/url');
    await Promise.all(Array.from({length:7},(_,i)=>Resource.create({userId:user._id,title:'Library source '+i,slug:'library-source-'+i,creator:{socials:['https://example.org/profile/'+i]}})));
    await Url.create({userId:user._id,shortId:'library-source',title:'Existing short link',redirectUrl:'https://destination.example.org/shop?a=1#offer'});
    const first=await call('get','/api/settings/social-profiles/discover?source=pages');
    expect(first.body.candidates).toHaveLength(5);expect(first.body.next).toMatch(/^[a-f0-9]{24}$/);
    const second=await call('get','/api/settings/social-profiles/discover?source=pages&before='+first.body.next);
    expect(second.body.candidates).toHaveLength(2);expect(second.body.next).toBeNull();
    expect(new Set([...first.body.candidates,...second.body.candidates].map(row=>row.url)).size).toBe(7);
    const links=await call('get','/api/settings/social-profiles/discover?source=links');
    expect(links.body.candidates[0].url).toBe('https://destination.example.org/shop?a=1#offer');
    expect(links.headers['cache-control']).toBe('private, no-store');
  });
  test('public icon links need no private library lookup and simultaneous opens retain the published snapshot',async()=>{
    const Resource=require('../../model/resourcePage'),profiles=require('../../services/savedProfiles');
    const page=await Resource.create({userId:user._id,title:'Public library',slug:'library-public-load',status:'published',publishedContent:{title:'Public library',templateId:'aurora',creator:{name:'Library creator',username:'library',socials:['https://instagram.com/public.library?ref=profile#posts']},content:{type:'doc',content:[]}}});
    const lookup=jest.spyOn(profiles,'profileState');
    try{
      const responses=await Promise.all(Array.from({length:40},()=>request(app).get('/resources/'+page.slug)));
      expect(responses.every(res=>res.status===200)).toBe(true);
      expect(responses[0].text).toContain('href="https://instagram.com/public.library?ref=profile#posts"');
      expect(responses[0].text).not.toContain('shared-profile-library.js');
      expect(lookup).not.toHaveBeenCalled();
      expect((await Resource.findById(page._id)).viewCount).toBe(40);
      expect((await request(app).head('/resources/'+page.slug)).status).toBe(200);
      expect((await Resource.findById(page._id)).viewCount).toBe(40);
    }finally{lookup.mockRestore();}
  });
  test('Creator Page text links are reusable without resurrecting an unchanged removed URL',async()=>{
    const created=await call('post','/services/creator-pages/pages').send({title:'Text destinations'});expect(created.status).toBe(201);const page=created.body.page;
    const url='https://portfolio.example.org/page-work?source=reader#projects';
    const content={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'My work',marks:[{type:'link',attrs:{href:url}}]}]}]};
    const saved=await call('patch','/services/creator-pages/pages/'+page._id).send({draftVersion:0,content});expect(saved.status).toBe(200);
    let state=(await call('get','/api/settings/social-profiles')).body;expect(state.profiles).toContain(url);
    expect((await call('put','/api/settings/social-profiles').send({revision:state.revision,profiles:[]})).status).toBe(200);
    expect((await call('patch','/services/creator-pages/pages/'+page._id).send({draftVersion:1,title:'Text only',content})).status).toBe(200);
    expect((await call('get','/api/settings/social-profiles')).body.profiles).toEqual([]);
    const discovered=await call('get','/api/settings/social-profiles/discover?source=pages');expect(discovered.body.candidates.map(row=>row.url)).toContain(url);
  });
  test('remembering a link-only Bio never injects unreviewed icons or blocks publication',async()=>{
    const origin=process.env.BIO_PUBLIC_ORIGIN;process.env.BIO_PUBLIC_ORIGIN='https://creator.example';
    try{
      const current=(await call('get','/api/settings/social-profiles')).body;await call('put','/api/settings/social-profiles').send({revision:current.revision,profiles:[]});
      const created=await call('post','/bio/api/page').send({username:'library-link-only'});expect(created.status).toBe(201);const page=created.body.data;
      page.draft.blocks.push({id:'link-only-block',type:'link',enabled:true,content:{title:'My portfolio',url:'https://portfolio.example.org/link-only'}});
      const saved=await call('put','/bio/api/draft').send({pageId:page.id,revision:page.revision,content:page.draft});expect(saved.status).toBe(200);
      expect(saved.body.data.draft.profile.socials).toEqual([]);expect(saved.body.data.draft.profile.socialsConfigured).toBe(true);
      expect((await call('post','/bio/api/publish').send({pageId:page.id,revision:saved.body.data.revision,enableAiSeo:false})).status).toBe(200);
      expect((await call('get','/api/settings/social-profiles')).body.profiles).toContain('https://portfolio.example.org/link-only');
    }finally{if(origin===undefined)delete process.env.BIO_PUBLIC_ORIGIN;else process.env.BIO_PUBLIC_ORIGIN=origin;}
  });
  test('create remembers validated bare-domain destinations before inheriting defaults',async()=>{
    const origin=process.env.BIO_PUBLIC_ORIGIN;process.env.BIO_PUBLIC_ORIGIN='https://creator.example';
    try{
      const state=(await call('get','/api/settings/social-profiles')).body;await call('put','/api/settings/social-profiles').send({revision:state.revision,profiles:[]});
      const created=await call('post','/bio/api/page').send({username:'library-normalized-create',content:{profile:{name:'Normalized creator'},blocks:[{id:'normalized-create-link',type:'link',content:{title:'My work',url:'portfolio.example.org/normalized-work'}}]}});
      expect(created.status).toBe(201);const page=created.body.data;expect(page.draft.blocks[0].content.url).toBe('https://portfolio.example.org/normalized-work');expect(page.draft.profile.socials).toEqual([]);expect(page.draft.profile.socialsConfigured).toBe(true);
      expect((await call('get','/api/settings/social-profiles')).body.profiles).toContain('https://portfolio.example.org/normalized-work');
      expect((await call('post','/bio/api/publish').send({pageId:page.id,revision:page.revision,enableAiSeo:false})).status).toBe(200);
    }finally{if(origin===undefined)delete process.env.BIO_PUBLIC_ORIGIN;else process.env.BIO_PUBLIC_ORIGIN=origin;}
  });
});
