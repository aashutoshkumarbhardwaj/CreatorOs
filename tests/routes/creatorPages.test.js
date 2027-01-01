process.env.USE_MOCK_DB = "false";
process.env.JWT_SECRET = "creator-pages-isolated-secret";
delete process.env.MONGODB_URI;
for (const key of ["REDIS_URI", "REDIS_URL", "OPENAI_API_KEY"]) delete process.env[key];

const request = require("supertest");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const fs = require("fs/promises");
const os = require("os");
const path = require("path");
const User = require("../../model/user");
const ResourcePage = require("../../model/resourcePage");
const VaultFile = require("../../model/vaultFile");
const { normalizeDocument } = require("../../services/creatorPageService");
const expressApp = require("../../index");
let app;

describe("Creator Pages and Files", () => {
  let user; let cookie; let root; let csrf;
  const auth = () => request(app).get("/services/creator-pages/pages").set("Cookie", cookie);
  const call = (method, route) => request(app)[method](route).set("Cookie", cookie).set("x-csrf-token", csrf).set("Accept", "application/json");

  beforeAll(async () => {
    expect(mongoose.connection.readyState).toBe(1);
    await new Promise((resolve,reject)=>{ app=expressApp.listen(0,'127.0.0.1',resolve); app.once('error',reject); });
    root = await fs.mkdtemp(path.join(os.tmpdir(), "creator-pages-test-"));
    process.env.VAULT_STORAGE_PATH = root;
    user = await User.create({ name: "Page Creator", email: "creator-pages@test.invalid", password: "not-a-login-password", isVerified: true });
    csrf = "creator-pages-csrf";
    cookie = [`token=${jwt.sign({ id: String(user._id), email: user.email, name: user.name, role: user.role }, process.env.JWT_SECRET)}`, `_csrf=${csrf}`];
  });

  beforeEach(async () => { await ResourcePage.deleteMany({}); await VaultFile.deleteMany({}); });

  it('limits page-specific visible icons to six including websites without limiting the shared library',async()=>{
    const user=await User.create({name:'Page limit fixture',email:'page-six-icons@test.invalid',password:'test-only',isVerified:true});
    const ownCookie=[`token=${jwt.sign({id:String(user._id),email:user.email,name:user.name,role:user.role},process.env.JWT_SECRET)}`,`_csrf=${csrf}`];
    const call=(method,route)=>request(app)[method](route).set('Cookie',ownCookie).set('x-csrf-token',csrf).set('Accept','application/json');
    const profiles=Array.from({length:10},(_,i)=>'https://github.com/page-profile-'+i);
    await User.updateOne({_id:user._id},{$set:{socialProfiles:profiles,socialProfilesConfigured:true}});
    try{
      const page=(await call('post','/services/creator-pages/pages').send({title:'Six page icons'}).expect(201)).body.page;
      expect(page.creator.socials).toHaveLength(6);
      const endpoint='/services/creator-pages/pages/'+page._id;
      await call('patch',endpoint).send({draftVersion:0,useSavedProfiles:false,creator:{socials:profiles.slice(0,7)}}).expect(400);
      await call('patch',endpoint).send({draftVersion:0,useSavedProfiles:false,creator:{socials:profiles.slice(0,6),website:'https://portfolio.example/'}}).expect(400);
      const saved=await call('patch',endpoint).send({draftVersion:0,useSavedProfiles:false,creator:{socials:profiles.slice(0,5),website:'https://portfolio.example/'}}).expect(200);
      await call('post',endpoint+'/publish').send({draftVersion:saved.body.page.draftVersion}).expect(200);
      expect((await call('get','/api/settings/social-profiles')).body.profiles.length).toBeGreaterThan(6);
      await ResourcePage.updateOne({_id:page._id},{$set:{'creator.socials':profiles,'creator.website':''}});
      await call('patch',endpoint).send({draftVersion:1,creator:{socials:profiles.slice(0,9)}}).expect(200);
      await call('post',endpoint+'/publish').send({draftVersion:2}).expect(400);
      expect((await ResourcePage.findById(page._id)).creator.socials).toHaveLength(9);
      await call('patch',endpoint).send({draftVersion:2,creator:{socials:profiles}}).expect(400);
    }finally{await ResourcePage.deleteMany({userId:user._id});await User.deleteOne({_id:user._id});}
  });

  it('returns latest drafts only to the owner and separates conflicts from missing pages',async()=>{
    const page=(await call('post','/services/creator-pages/pages').send({title:'Latest owner draft'})).body.page;
    const endpoint='/services/creator-pages/pages/'+page._id;
    await call('patch',endpoint).send({title:'Newer title',draftVersion:0}).expect(200);
    const conflict=await call('patch',endpoint).send({title:'Stale title',draftVersion:0}).expect(409);
    expect(conflict.body.page.title).toBe('Newer title');expect(conflict.body.page.draftVersion).toBe(1);expect(conflict.body.page.publishedContent).toBeUndefined();
    const latest=await call('get',endpoint+'/draft').expect(200);expect(latest.headers['cache-control']).toBe('no-store');
    expect(latest.body.page.title).toBe('Newer title');
    const other=await User.create({name:'Other page owner',email:'other-page-draft@test.invalid',password:'test-only'});
    const otherCookie=[`token=${jwt.sign({id:String(other._id),email:other.email,name:other.name},process.env.JWT_SECRET)}`,`_csrf=${csrf}`];
    try{
      await request(app).get(endpoint+'/draft').set('Cookie',otherCookie).set('Accept','application/json').expect(404);
      await request(app).patch(endpoint).set('Cookie',otherCookie).set('x-csrf-token',csrf).set('Accept','application/json').send({title:'Other',draftVersion:0}).expect(404);
      await call('delete',endpoint).expect(200);await call('patch',endpoint).send({draftVersion:1,title:'Deleted draft'}).expect(404);
    }finally{await User.deleteOne({_id:other._id});}
  });

  it('enforces account word allowances for browser and agent saves without trusting request plan flags', async () => {
    const doc = n => ({type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'note '.repeat(n).trim()}]}]});
    const created = (await call('post','/services/creator-pages/pages').send({title:'Word allowances'})).body.page;
    const endpoint = '/services/creator-pages/pages/' + created._id;
    await call('patch',endpoint).send({content:doc(100),draftVersion:0}).expect(200);
    const tooLong = await call('patch',endpoint).send({content:doc(101),draftVersion:1,wordLimit:500,premium:true,subscription:{status:'active',planId:'creator_pro'}}).expect(400);
    expect(tooLong.body.error.message).toContain('100 words');
    expect((await ResourcePage.findById(created._id)).draftVersion).toBe(1);
    await call('post',endpoint+'/publish').send({draftVersion:1}).expect(200);
    const editor = await call('get',endpoint+'/edit').expect(200);
    expect(JSON.parse(editor.text.match(/id="initial-page">(.*?)<\/script>/s)[1]).wordLimit).toBe(100);
    try {
      await User.updateOne({_id:user._id},{$set:{'subscription.planId':'creator_pro','subscription.status':'active'}});
      await call('patch',endpoint).send({content:doc(500),draftVersion:1}).expect(200);
      await call('patch',endpoint).send({content:doc(501),draftVersion:2}).expect(400);
      await call('post',endpoint+'/publish').send({draftVersion:2}).expect(200);
      const html = await request(app).get('/resources/'+created.slug).expect(200);
      expect((html.text.match(/class="reader-leaf"/g)||[])).toHaveLength(5);
      await User.updateOne({_id:user._id},{$set:{'subscription.status':'past_due'}});
      await call('post',endpoint+'/publish').send({draftVersion:2}).expect(400);
      await call('patch',endpoint).send({content:doc(499),draftVersion:2}).expect(200);
      await call('patch',endpoint).send({content:doc(500),draftVersion:3}).expect(400);
      // Downgrading does not erase an already published premium snapshot.
      const publicAfterDowngrade=await request(app).get('/resources/'+created.slug).expect(200);
      expect((publicAfterDowngrade.text.match(/class="reader-leaf"/g)||[])).toHaveLength(5);
    } finally {
      await User.updateOne({_id:user._id},{$set:{'subscription.planId':'starter','subscription.status':'free'}});
    }
  });

  it('asks AI for the owner allowance and rejects oversized output before creating a page', async () => {
    const user = await User.create({name:'AI allowance fixture',email:'page-ai-allowance@test.invalid',password:'not-a-login-password',isVerified:true});
    const aiCookie = [`token=${jwt.sign({id:String(user._id),email:user.email,name:user.name,role:user.role},process.env.JWT_SECRET)}`, `_csrf=${csrf}`];
    const call = (method,route) => request(app)[method](route).set('Cookie',aiCookie).set('x-csrf-token',csrf).set('Accept','application/json');
    const gateway = jest.spyOn(require('../../services/aiGateway'), 'completeJson');
    const doc = n => ({type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'note '.repeat(n).trim()}]}]});
    try {
      gateway.mockResolvedValue({content:JSON.stringify({title:'Generated guide',description:'Short summary',content:doc(101)})});
      await call('post','/services/creator-pages/ai/draft').send({prompt:'A useful guide'}).expect(502);
      expect(gateway.mock.calls[0][0].messages[0].content).toContain('within 100 words');
      expect(await ResourcePage.countDocuments({userId:user._id})).toBe(0);
      await User.updateOne({_id:user._id},{$set:{'subscription.planId':'creator_pro','subscription.status':'active'}});
      gateway.mockResolvedValue({content:JSON.stringify({title:'Generated guide',description:'Short summary',content:doc(300)})});
      await call('post','/services/creator-pages/ai/draft').send({prompt:'A useful guide'}).expect(201);
      expect(gateway.mock.calls[1][0].messages[0].content).toContain('within 500 words');
    } finally {
      gateway.mockRestore();
      await ResourcePage.deleteMany({userId:user._id});
      await User.deleteOne({_id:user._id});
    }
  });

  it("offers only the owner's profiles and keeps unticked URLs out of published content", async () => {
    const BioProfile = require("../../model/bioProfile");
    const other = new mongoose.Types.ObjectId();
    const bios = [user._id, other].map((userId, index) => ({
      userId, handle: "pageauthor" + index, name: "Page author",
      draftContent: { profile: { socials: [{ url: "https://instagram.com/pageauthor" + index }] } },
    }));
    await BioProfile.create(bios);
    try {
      const page = (await call("post", "/services/creator-pages/pages").send({ title: "Account choices" })).body.page;
      const endpoint = "/services/creator-pages/pages/" + page._id;
      const editor = await request(app).get(endpoint + "/edit").set("Cookie", cookie).expect(200);
      expect(editor.text).toContain("instagram.com/pageauthor0");
      expect(editor.text).not.toContain("instagram.com/pageauthor1");
      await call("patch", endpoint).send({ typography: "unknown" }).expect(400);
      await call("patch", endpoint).send({ socialOptions:["javascript:void(0)"] }).expect(400);
      await call("patch", endpoint).send({
        typography: "mono", socialOptions: ["https://github.com/omitted"],
        creator: { socials: ["https://instagram.com/pageauthor0"] },
      }).expect(200);
      const saved = await ResourcePage.findById(page._id);
      expect(saved.socialOptions).toEqual(["https://github.com/omitted"]);
      const published = await call("post", endpoint + "/publish").expect(200);
      const reader = await request(app).get(published.body.url).expect(200);
      expect(reader.text).toContain('data-font="mono"');
      expect(reader.text).toContain("instagram.com/pageauthor0");
      expect(reader.text).not.toContain("github.com/omitted");
    } finally {
      await BioProfile.deleteMany({ userId: { $in: [user._id, other] } });
    }
  });

  it("delivers escaped, usable content in the initial HTML and tracks only published GETs", async () => {
    const page = (await call("post", "/services/creator-pages/pages").send({ title: "Journal" })).body.page;
    const endpoint = "/services/creator-pages/pages/" + page._id;
    const url = "/resources/" + page.slug;
    await request(app).get(url).expect(404);
    await call("patch", endpoint).send({
      content: { type: "doc", content: [
        { type: "paragraph", content: [{ type: "text", text: '</p><script>alert("draft")</script>' }] },
        { type: "paragraph", content: [{ type: "text", text: "View guide", marks: [
          { type: "link", attrs: { href: 'https://example.org/" onclick="alert(1)' } },
        ] }] },
        { type: "paragraph", content: [{ type: "text", text: "Plain text", marks: [
          { type: "link", attrs: { href: "javascript:alert(1)" } },
        ] }] },
      ] },
    }).expect(200);
    await call("post", endpoint + "/publish").expect(200);
    const first = await request(app).get(url).expect(200);
    expect(first.text).toContain("&lt;script&gt;alert(");
    expect(first.text).toContain("View guide</a>");
    expect(first.text).not.toMatch(/<script[^>]*>alert| onclick="|javascript:|bio-registry.js|id="resource-content"/);
    await request(app).head(url).expect(200);
    await Promise.all(Array.from({ length: 5 }, () => request(app).get(url).expect(200)));
    const visited = await ResourcePage.findById(page._id);
    expect(visited.viewCount).toBe(6);
    await call("patch", endpoint).send({ title: "Latest journal" }).expect(200);
    await call("post", endpoint + "/publish").expect(200);
    expect((await request(app).get(url)).text).toContain("Latest journal");
    await call("delete", endpoint).expect(200);
    await request(app).get(url).expect(404);
  });

  it("keeps published editor JSON inside the supported block and URL allowlists", () => {
    const content = normalizeDocument({ type: "doc", content: [
      { type: "paragraph", content: [{ type: "text", text: "safe", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] }] },
      { type: "youtube", attrs: { src: "https://www.youtube-nocookie.com/embed/abcdefghijk" } },
      { type: "script", attrs: { src: "https://evil.example/attack.js" } },
    ] });
    expect(content.content[0].content[0].marks[0]).toEqual({ type: "link" });
    expect(content.content[1].attrs.src).toBe("https://www.youtube-nocookie.com/embed/abcdefghijk");
    expect(content.content).toHaveLength(2);
  });

  afterAll(async () => {
    if (app) await new Promise(resolve=>app.close(resolve));
    await ResourcePage.deleteMany({}); await VaultFile.deleteMany({});
    await User.deleteOne({ _id: user?._id }); await fs.rm(root, { recursive: true, force: true });
  });

  it("reuses saved profiles in both studios while keeping per-page choices private", async () => {
    const BioProfile = require('../../model/bioProfile');
    const owner = user._id;
    const bio = await require('../../services/smartBioService').create(owner, 'shared-profile-source', {
      profile: { name: 'Profile owner', socials: [{ id: 'shared-profile-1', url: 'https://instagram.com/sharedowner' }] }, blocks: [],
    });
    try {
      const created = await call('post', '/services/creator-pages/pages').send({ title: 'Imported profiles' }).expect(201);
      expect(created.body.page.creator.socials).toContain('https://instagram.com/sharedowner');
      const many = Array.from({length:6}, (_, i) => 'https://example.org/profile' + i);
      const updated = await call('patch', '/services/creator-pages/pages/' + created.body.page._id).send({creator:{socials:many}}).expect(200);
      expect(updated.body.page.creator.socials).toHaveLength(6);
      const endpoint = '/services/creator-pages/pages/' + created.body.page._id;
      await call('patch', endpoint).send({ creator: { socials: ['https://github.com/frompages'], website: 'https://portfolio.example/' } }).expect(200);
      const response = await request(app).get('/bio?new=1').set('Cookie', cookie).expect(200);
      const bootstrap = JSON.parse(response.text.match(/<script id="bio-bootstrap"[^>]*>(.*?)<\/script>/s)[1]);
      expect(bootstrap.draft.profile.socials.map(s => s.url)).toEqual(expect.arrayContaining(['https://github.com/frompages', 'https://portfolio.example/']));
      await call('patch', endpoint).send({ creator: { socials: [], website: '' } }).expect(200);
      const editor = await request(app).get(endpoint + '/edit').set('Cookie', cookie).expect(200);
      const data = JSON.parse(editor.text.match(/<script type="application\/json" id="initial-page">(.*?)<\/script>/s)[1]);
      expect(data.selectedSocials).toEqual([]);
      expect(data.suggestedSocials).toContain('https://instagram.com/sharedowner');
    } finally {
      await BioProfile.deleteOne({ _id: bio._id });
    }
  });

  it("validates description words and preserves the last valid description", async () => {
    const created = await call("post", "/services/creator-pages/pages").send({ title: "Descriptions" }).expect(201);
    const endpoint = "/services/creator-pages/pages/" + created.body.page._id;
    const allowed = "word ".repeat(500).trim();
    await call("patch", endpoint).send({ description: allowed }).expect(200);
    await call("patch", endpoint).send({ description: allowed + " extra" }).expect(400);
    expect((await ResourcePage.findById(created.body.page._id)).description).toBe(allowed);
    const { validDescription } = require("../../src/creator-pages/limits");
    expect(validDescription(allowed)).toBe(true);
    expect(validDescription(allowed + " extra")).toBe(false);
    expect(validDescription("a".repeat(20001))).toBe(false);
  });

  it("counts marked text as one word and rejects over-limit documents", () => {
    const { documentWords } = require("../../src/creator-pages/limits");
    const paragraph = text => ({ type: "paragraph", content: [{ type: "text", text }] });
    const doc = { type: "doc", content: [paragraph("Hello"), paragraph("page")] };
    doc.content[0].content.push({ type: "text", text: "World", marks: [{ type: "italic" }] });
    expect(documentWords(doc)).toBe(2);
    const part = paragraph("hello ".repeat(100));
    expect(() => normalizeDocument({ type: "doc", content: Array(5).fill(part) })).not.toThrow();
    expect(() => normalizeDocument({ type: "doc", content: Array(6).fill(part) })).toThrow("500");
  });

  it("requires the reviewed draft and rejects oversized edits without replacing saved text", async () => {
    const created = await call("post", "/services/creator-pages/pages").send({ title: "Versions" });
    const endpoint = "/services/creator-pages/pages/" + created.body.page._id;
    const saved = await call("patch", endpoint).send({ title: "Newer draft", draftVersion: 0 }).expect(200);
    await call("patch", endpoint).send({ title: "Earlier tab", draftVersion: 0 }).expect(409);
    await call("post", endpoint + "/publish").send({ draftVersion: 0 }).expect(409);
    const invalid = await call("patch", endpoint).send({
      content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "x ".repeat(5001).trim() }] }] }
    }).expect(400);
    expect(invalid.body.error.message).toContain("10,000");
    const published = await call("post", endpoint + "/publish").send({ draftVersion: saved.body.page.draftVersion }).expect(200);
    expect(published.body.page.publishedContent.title).toBe("Newer draft");
  });

  it("keeps edits private until publish and serves the published snapshot without login", async () => {
    const created = await call("post", "/services/creator-pages/pages").send({ title: "Coding roadmap" });
    expect(created.status).toBe(201);
    const page = created.body.page;
    const content = { type: "doc", content: [{ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Start here" }] }, { type: "paragraph", content: [{ type: "text", text: "An honest learning path." }] }] };
    expect((await call("patch", `/services/creator-pages/pages/${page._id}`).send({ title: "Coding roadmap", content })).status).toBe(200);
    const published = await call("post", `/services/creator-pages/pages/${page._id}/publish`);
    expect(published.status).toBe(200);
    expect(published.body.url).toBe(`/resources/${page.slug}`);
    expect((await request(app).get(published.body.url)).status).toBe(200);
    expect((await request(app).get(published.body.url)).text).toContain("Coding roadmap");
    await call("patch", `/services/creator-pages/pages/${page._id}`).send({ title: "Private next draft" });
    const publicPage = await request(app).get(published.body.url);
    expect(publicPage.text).toContain("Coding roadmap");
    expect(publicPage.text).not.toContain("Private next draft");
    await request(app).head(published.body.url).expect(200);
    const counted = await ResourcePage.findById(page._id).select("+dailyViews").lean();
    expect(counted.viewCount).toBe(3);
    expect(Object.values(counted.dailyViews).reduce((total, n) => total + n, 0)).toBe(3);
  });

  it("persists a validated PDF outside Mongo, keeps it private, then serves and tracks its public download", async () => {
    const pdf = Buffer.from("%PDF-1.4\ncreator resource\n%%EOF");
    const uploaded = await call("post", "/services/creator-pages/files/upload").attach("file", pdf, { filename: "guide.pdf", contentType: "application/pdf" });
    expect(uploaded.status).toBe(201);
    const file = uploaded.body.file;
    const text = "guide ".repeat(500).trim();
    const endpoint = `/services/creator-pages/files/${file._id}`;
    await call("patch", endpoint).send({ description: text }).expect(200);
    await call("patch", endpoint).send({ description: text + " extra" }).expect(400);
    expect((await VaultFile.findById(file._id)).description).toBe(text);
    const storedPath = path.join(root, file.storedFilename);
    expect((await fs.readFile(storedPath)).equals(pdf)).toBe(true);
    expect((await request(app).get(`/resources/files/${file.shareToken}`)).status).toBe(404);
    expect((await request(app).get(`/services/creator-pages/files/${file._id}/download`).set("Cookie", cookie)).status).toBe(200);
    expect((await request(app).get("/services/creator-pages/pages").set("Cookie", cookie)).body.files).toHaveLength(1);
    const shared = await call("patch", `/services/creator-pages/files/${file._id}`).send({ visibility: "public" });
    expect(shared.status).toBe(200);
    const download = await request(app).get(`/resources/files/${file.shareToken}`);
    expect(download.status).toBe(200);
    expect(download.headers["content-type"]).toContain("application/pdf");
    expect(download.body.equals(pdf)).toBe(true);
    expect((await VaultFile.findById(file._id)).downloads).toBe(2);
  });

  it("saves only known designs and freezes highlights and design at publication", async () => {
    const page = (await call("post", "/services/creator-pages/pages").send({ title: "Field notes" })).body.page;
    const endpoint = "/services/creator-pages/pages/" + page._id;
    expect((await call("patch", endpoint).send({ templateId: "unknown" })).status).toBe(400);
    const content = { type: "doc", content: [
      { type: "paragraph", content: [{ type: "text", text: "Hi", marks: [{ type: "highlight", attrs: { style: "unsafe" } }] }] },
      { type: "codeBlock", content: [{ type: "text", text: "print(1)" }] },
    ] };
    const saved = await call("patch", endpoint).send({ templateId: "developer", content });
    expect(saved.body.page.content.content[0].content[0].marks).toEqual([{ type: "highlight" }]);
    expect(saved.body.page.content.content[1].type).toBe("codeBlock");
    const published = await call("post", endpoint + "/publish");
    expect(published.body.page.publishedContent.templateId).toBe("developer");
    await call("patch", endpoint).send({ templateId: "sunset" });
    const live = await request(app).get(published.body.url);
    expect(live.text).toContain('data-theme-id="developer"');
    expect(live.text).not.toContain('data-theme-id="sunset"');
  });

  it("previews an owner-scoped AI edit without changing the draft or trusting unexpected actions", async () => {
    const page = (await call("post", "/services/creator-pages/pages").send({ title: "Field notes" })).body.page;
    const tool = "suggest_resource_edit";
    const input = { pageId: page._id, target: "selection", text: "Go out early", instruction: "Make this friendlier." };
    const { executeTool } = require("../../services/assistantToolRegistry");
    const suggest = overrides => executeTool(tool, { ...input, ...overrides }, { id: String(user._id), role: "creator" });
    const gateway = jest.spyOn(require("../../services/aiGateway"), "completeJson");
    try {
      gateway.mockResolvedValue({ content: JSON.stringify({ text: "Try an early start.", publish: true }) });
      await expect(suggest({ pageId: String(new mongoose.Types.ObjectId()) })).rejects.toMatchObject({ status: 404 });
      await expect(suggest({ text: "a".repeat(9001) })).rejects.toMatchObject({ status: 400 });
      expect(gateway).not.toHaveBeenCalled();
      const response = await call("post", "/services/ai-assistant/api/tools/execute").send({ tool, input });
      expect(response.body.data.result).toEqual({ text: "Try an early start." });
      gateway.mockResolvedValue({ content: '{"publish":true}' });
      await expect(suggest({})).rejects.toMatchObject({ status: 502 });
      const original = await ResourcePage.findById(page._id);
      expect(original.content).toEqual(page.content);
      expect(original.publishedContent).toBeNull();
    } finally { gateway.mockRestore(); }
  });

  it("checks audio and video signatures and keeps new DM assets private", async()=>{
    for(const [filename,contentType,header] of [["clip.mp4","video/mp4","0000ftypisom"],["voice.wav","audio/wav","RIFF0000WAVE"]]){
      const file={filename,contentType};
      await call("post","/services/creator-pages/files/upload").attach("file",Buffer.from("invalid"),file).expect(415);
      const saved=await call("post","/services/creator-pages/files/upload").attach("file",Buffer.from(header),file).expect(201);
      expect(saved.body.file.visibility).toBe("private");
      await request(app).get("/resources/files/"+saved.body.file.shareToken).expect(404);
    }
  });

  it("rejects missing CSRF, cross-account edits and mismatched file signatures", async () => {
    const page = (await call("post", "/services/creator-pages/pages").send({ title: "Owner only" })).body.page;
    expect((await request(app).patch(`/services/creator-pages/pages/${page._id}`).set("Cookie", cookie).send({ title: "No CSRF" })).status).toBe(403);
    const other = await User.create({ name: "Other Creator", email: "creator-pages-other@test.invalid", password: "not-a-login-password", isVerified: true });
    const otherCookie = [`token=${jwt.sign({ id: String(other._id), email: other.email, role: other.role }, process.env.JWT_SECRET)}`, `_csrf=${csrf}`];
    const denied = await request(app).patch(`/services/creator-pages/pages/${page._id}`).set("Cookie", otherCookie).set("x-csrf-token", csrf).send({ title: "stolen" });
    expect(denied.status).toBe(404);
    await User.deleteOne({ _id: other._id });
    const invalid = await call("post", "/services/creator-pages/files/upload").attach("file", Buffer.from("not a pdf"), { filename: "fake.pdf", contentType: "application/pdf" });
    expect(invalid.status).toBe(415);
  });

  it("exposes owner-scoped draft tools through the shared assistant registry and reports missing AI credentials", async () => {
    const created = await call("post", "/services/ai-assistant/api/tools/execute").send({ tool: "create_resource_page", input: { title: "Assistant draft" } });
    expect(created.status).toBe(200);
    expect(created.body.data.result.status).toBe("draft");
    const pageId = created.body.data.result.id;
    const updated = await call("post", "/services/ai-assistant/api/tools/execute").send({ tool: "edit_resource_page", input: { pageId, title: "Assistant edited draft" } });
    expect(updated.status).toBe(200);
    expect((await ResourcePage.findById(pageId)).title).toBe("Assistant edited draft");
    const unavailable = await call("post", "/services/creator-pages/ai/draft").send({ prompt: "A study guide" });
    expect(unavailable.status).toBe(503);
    expect(unavailable.body.error).toMatch(/No AI provider is configured/);
  });

  it("collapses creator bio by default, validates linksLayout, and renders standalone links below prose", async () => {
    const page = (await call("post", "/services/creator-pages/pages").send({ title: "Gear Guide" })).body.page;
    const endpoint = "/services/creator-pages/pages/" + page._id;
    await call("patch", endpoint).send({ linksLayout: "diagonal" }).expect(400);
    await call("patch", endpoint).send({
      linksLayout: "horizontal",
      creator: { name: "Aashu", username: "ashu.creates", description: "Filmmaker and creator tools builder.", socials: [] },
      content: {
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "My daily desk setup notes." }] },
          { type: "paragraph", content: [{ type: "text", text: "Key Light Affiliate", marks: [{ type: "link", attrs: { href: "https://amazon.in/dp/example" } }] }] },
          { type: "paragraph", content: [{ type: "text", text: "Camera Lens Link", marks: [{ type: "link", attrs: { href: "https://example.org/lens" } }] }] },
        ],
      },
    }).expect(200);
    const published = await call("post", endpoint + "/publish").expect(200);
    const html = (await request(app).get(published.body.url).expect(200)).text;
    expect(html).toContain('data-links-layout="horizontal"');
    expect(html).toMatch(/class="author-bio-toggle[^"]*" aria-expanded="false"/);
    expect(html).toContain('id="author-bio-panel" hidden');
    expect(html).toContain('<section class="reader-links"');
    expect(html.indexOf("My daily desk setup notes.")).toBeLessThan(html.indexOf('<section class="reader-links"'));
    expect(html).toContain('data-host="amazon.in"');
  });
});
