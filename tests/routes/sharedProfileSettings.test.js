process.env.USE_MOCK_DB = 'false';
process.env.JWT_SECRET = 'shared-profile-settings-test-only';
delete process.env.MONGODB_URI;
for (const key of ['REDIS_URI', 'REDIS_URL', 'OPENAI_API_KEY']) delete process.env[key];
const request = require('supertest');
const jwt = require('jsonwebtoken');
const User = require('../../model/user');
const BioProfile = require('../../model/bioProfile');
const ResourcePage = require('../../model/resourcePage');
const { normalizeDocument } = require('../../services/creatorPageService');
const app = require('../../index');
const document = count => ({ type:'doc', content:[{type:'paragraph',content:[{type:'text',text:'word '.repeat(count).trim()}]}] });
const initial = response => JSON.parse(response.text.match(/id="initial-page">([\s\S]*?)<\/script>/)[1]);

describe('Settings-owned social profiles', () => {
  let cookie, user, other;
  const headers = { 'x-csrf-token':'profiles-fixture', Accept:'application/json' };
  const call = (method, url, cookies = cookie) => request(app)[method](url).set('Cookie', cookies).set(headers);
  beforeAll(async () => {
    user = await User.create({ name:'Shared Creator', email:'shared-settings@test.example', password:'test-only', isVerified:true });
    other = await User.create({ name:'Other Creator', email:'other-settings@test.example', password:'test-only', isVerified:true });
    cookie = [`token=${jwt.sign({id:String(user._id),email:user.email,name:user.name},process.env.JWT_SECRET)}`, '_csrf=profiles-fixture'];
  });
  afterAll(async () => {
    await Promise.all([BioProfile.deleteMany({userId:user._id}), ResourcePage.deleteMany({userId:user._id}), User.deleteMany({_id:{$in:[user._id,other._id]}})]);
  });
  test('a late Smart Bio addition is stored in Settings and selected on an older empty page', async () => {
    const page = await ResourcePage.create({userId:user._id,title:'Old empty page',slug:'old-empty-shared',socialsConfigured:true,creator:{name:'Creator',socials:[]}});
    const bio = await call('post','/bio/api/page').send({username:'shared-settings',content:{profile:{name:'Shared Creator',socialsConfigured:true,socials:[{id:'shared-instagram',url:'https://instagram.com/shared.creator'}]}}});
    expect(bio.status).toBe(201);
    const settings = await call('get','/api/settings/social-profiles');
    expect(settings.status).toBe(200);
    expect(settings.body.profiles).toContain('https://instagram.com/shared.creator');
    expect((await User.findById(user._id)).socialProfiles).toContain('https://instagram.com/shared.creator');
    const editor = await call('get','/services/creator-pages/pages/'+page._id+'/edit');
    expect(initial(editor).selectedSocials).toContain('https://instagram.com/shared.creator');
    expect(initial(editor).useSavedProfiles).toBe(true);
  });
  test('Settings rejects unsafe and stale writes and preserves an explicit empty list', async () => {
    let state = (await call('get','/api/settings/social-profiles')).body;
    expect((await call('put','/api/settings/social-profiles').send({revision:state.revision,profiles:['javascript:alert(1)']})).status).toBe(400);
    const cleared = await call('put','/api/settings/social-profiles').send({revision:state.revision,profiles:[]});
    expect(cleared.status).toBe(200);
    expect(cleared.body.profiles).toEqual([]);
    expect((await call('put','/api/settings/social-profiles').send({revision:state.revision,profiles:['https://example.org/stale']})).status).toBe(409);
    expect((await call('get','/api/settings/social-profiles')).body.profiles).toEqual([]);
    const otherCookies = [`token=${jwt.sign({id:String(other._id),email:other.email,name:other.name},process.env.JWT_SECRET)}`, '_csrf=profiles-fixture'];
    expect((await call('get','/api/settings/social-profiles',otherCookies)).body.profiles).toEqual([]);
    expect((await request(app).put('/api/settings/social-profiles').set('Cookie',cookie).send({revision:cleared.body.revision,profiles:[]})).status).toBe(403);
  });
  test('normalization accepts500 words and free legacy drafts must shrink to100 before publishing', async () => {
    expect(() => normalizeDocument(document(500))).not.toThrow();
    expect(() => normalizeDocument(document(501))).toThrow('500');
    const page = await ResourcePage.create({userId:user._id,title:'Legacy long draft',slug:'legacy-long-shared',content:document(700)});
    const path = '/services/creator-pages/pages/'+page._id;
    expect((await call('patch',path).send({draftVersion:0,title:'Renamed legacy',content:document(700)})).status).toBe(200);
    expect((await call('patch',path).send({draftVersion:1,content:document(701)})).status).toBe(400);
    const reduced = await call('patch',path).send({draftVersion:1,content:document(600)});
    expect(reduced.status).toBe(200);
    expect((await call('post',path+'/publish').send({draftVersion:reduced.body.page.draftVersion})).status).toBe(400);
    const valid = await call('patch',path).send({draftVersion:reduced.body.page.draftVersion,content:document(100)});
    expect(valid.status).toBe(200);
    expect((await call('post',path+'/publish').send({draftVersion:valid.body.page.draftVersion})).status).toBe(200);
  });
  test('unrelated Bio edits do not resurrect Settings removals and new additions are remembered', async () => {
    const current=(await call('get','/bio/api/page')).body.data;
    current.draft.profile.bio='A new description';
    const edited=await call('put','/bio/api/draft').send({revision:current.revision,content:current.draft});
    expect(edited.status).toBe(200);
    expect((await call('get','/api/settings/social-profiles')).body.profiles).toEqual([]);
    const draft=edited.body.data.draft;
    draft.profile.socials.push({id:'new-shared-github',url:'https://github.com/sharedcreator'});
    expect((await call('put','/bio/api/draft').send({revision:edited.body.data.revision,content:draft})).status).toBe(200);
    expect((await call('get','/api/settings/social-profiles')).body.profiles).toEqual(['https://github.com/sharedcreator']);
    const created=await call('post','/services/creator-pages/pages').send({title:'Uses defaults'});
    expect(created.body.page.useSavedProfiles).toBe(true);
    expect(created.body.page.creator.socials).toEqual(['https://github.com/sharedcreator']);
    const path='/services/creator-pages/pages/'+created.body.page._id;
    expect((await call('patch',path).send({creator:{socials:[]},useSavedProfiles:false,draftVersion:0})).status).toBe(200);
    const editor=await call('get',path+'/edit');
    expect(initial(editor).selectedSocials).toEqual([]);
    expect(initial(editor).useSavedProfiles).toBe(false);
  });
  test('new hidden options are remembered, existing hidden options stay removed and unsafe page profiles are rejected', async () => {
    const page=(await call('post','/services/creator-pages/pages').send({title:'Hidden profile'})).body.page;
    const path='/services/creator-pages/pages/'+page._id;
    for (const url of ['https://name:secret@example.org/','https://127.0.0.1/']) {
      expect((await call('patch',path).send({creator:{socials:[url]},useSavedProfiles:false,draftVersion:0})).status).toBe(400);
      expect((await call('patch',path).send({creator:{website:url},draftVersion:0})).status).toBe(400);
    }
    const option='https://linkedin.com/in/hiddencreator';
    const data={creator:{socials:[]},socialOptions:[option],useSavedProfiles:false};
    expect((await call('patch',path).send({...data,draftVersion:0})).status).toBe(200);
    let state=(await call('get','/api/settings/social-profiles')).body;
    expect(state.profiles).toContain(option);
    expect((await call('put','/api/settings/social-profiles').send({revision:state.revision,profiles:[]})).status).toBe(200);
    expect((await call('patch',path).send({...data,title:'Unrelated edit',draftVersion:1})).status).toBe(200);
    expect((await call('get','/api/settings/social-profiles')).body.profiles).toEqual([]);
  });
  test('publication requires review of changed inherited defaults and preserves published profiles', async () => {
    const page=(await call('post','/services/creator-pages/pages').send({title:'Reviewed defaults'})).body.page;
    const path='/services/creator-pages/pages/'+page._id;
    let state=(await call('get','/api/settings/social-profiles')).body;
    const url='https://open.spotify.com/artist/sharedcreator';
    expect((await call('put','/api/settings/social-profiles').send({revision:state.revision,profiles:[url]})).status).toBe(200);
    expect((await call('post',path+'/publish').send({draftVersion:0})).status).toBe(409);
    expect(initial(await call('get',path+'/edit')).selectedSocials).toEqual([url]);
    const saved=await call('patch',path).send({creator:{name:'Reviewed Creator',socials:[url]},useSavedProfiles:true,draftVersion:0});
    expect(saved.status).toBe(200);
    expect((await call('post',path+'/publish').send({draftVersion:saved.body.page.draftVersion})).status).toBe(200);
    state=(await call('get','/api/settings/social-profiles')).body;
    await call('put','/api/settings/social-profiles').send({revision:state.revision,profiles:[]});
    expect((await ResourcePage.findById(page._id)).publishedContent.creator.socials).toEqual([url]);
  });
  test('a shared-profile write failure reports a warning while retaining the saved draft and revision', async () => {
    const page=(await call('post','/services/creator-pages/pages').send({title:'Resilient draft'})).body.page;
    const model=require('mongoose').model('User');
    const failing=jest.spyOn(model,'findOneAndUpdate').mockImplementationOnce(()=>({select:()=>({lean:async()=>{throw Object.assign(new Error('simulated storage failure'),{status:503});}})}));
    try {
      const result=await call('patch','/services/creator-pages/pages/'+page._id).send({title:'Saved despite sync failure',creator:{socials:['https://github.com/newsyncprofile']},useSavedProfiles:false,draftVersion:0});
      expect(result.status).toBe(200);
      expect(result.body.page.profileSyncWarning).toContain('Draft saved.');
      expect(result.body.page.draftVersion).toBe(1);
      expect((await ResourcePage.findById(page._id)).title).toBe('Saved despite sync failure');
    } finally {failing.mockRestore();}
  });
  test('normalization of a legacy profile does not resurrect a Settings removal', async () => {
    const state=(await call('get','/api/settings/social-profiles')).body;
    await call('put','/api/settings/social-profiles').send({revision:state.revision,profiles:[]});
    const page=await ResourcePage.create({userId:user._id,title:'Legacy URLs',slug:'legacy-shared-url',useSavedProfiles:false,creator:{website:'https://creator.example',socials:['https://instagram.com/legacyprofile']}});
    const result=await call('patch','/services/creator-pages/pages/'+page._id).send({draftVersion:0,title:'Unrelated title edit',useSavedProfiles:false,creator:{website:'https://creator.example/',socials:['https://instagram.com/legacyprofile']}});
    expect(result.status).toBe(200);
    expect((await call('get','/api/settings/social-profiles')).body.profiles).toEqual([]);
  });
  test('Settings safely renders account metadata and initializes shared navigation once', async () => {
    await User.updateOne({_id:user._id},{$set:{name:"O'Neill & Co"}});
    const response=await call('get','/settings');
    expect(response.status).toBe(200);
    expect(response.text).toContain('O&#39;Neill &amp; Co');
    expect(response.text.match(/Responsive sidebar navigation/g)).toHaveLength(1);
    expect(response.text).toContain('name="csrf-token" content="profiles-fixture"');
  });
  test('saved profiles report unavailable in mock mode instead of pretending to persist', async () => {
    process.env.USE_MOCK_DB='true';
    try {
      await expect(require('../../services/savedProfiles').profileState(user._id)).rejects.toMatchObject({status:503});
      await expect(require('../../services/savedProfiles').writeProfiles(user._id,0,[])).rejects.toMatchObject({status:503});
    } finally {process.env.USE_MOCK_DB='false';}
  });
  test('website additions are reusable and inherited readers respect a website removed in Settings', async () => {
    const page=(await call('post','/services/creator-pages/pages').send({title:'Website defaults'})).body.page;
    const path='/services/creator-pages/pages/'+page._id;
    const url='https://website.example.org/';
    expect((await call('patch',path).send({draftVersion:0,useSavedProfiles:true,creator:{website:url,socials:[]}})).status).toBe(200);
    let state=(await call('get','/api/settings/social-profiles')).body;
    expect(state.profiles).toContain(url);
    await call('put','/api/settings/social-profiles').send({revision:state.revision,profiles:[]});
    const editor=await call('get',path+'/edit');
    expect(initial(editor).selectedSocials).toEqual([]);
    expect(initial(editor).socialOptions).toContain(url);
    expect(editor.text).toMatch(/id="creator-website"[^>]*value=""/);
  });
});
