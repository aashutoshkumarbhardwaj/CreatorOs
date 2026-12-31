process.env.USE_MOCK_DB='false';delete process.env.MONGODB_URI;
const fs=require('fs'),path=require('path'),mongoose=require('mongoose');
const {buildUnifiedAnalyticsData,getLiveCounts}=require('../../utils/analyticsHelper');
const {reset}=require('../../services/analyticsCache');
const Url=require('../../model/url'),Bio=require('../../model/bioProfile'),Vault=require('../../model/vaultFile'),Page=require('../../model/resourcePage');
let owner;
describe('Analytics storage contracts and existing navigation UX',()=>{
  beforeEach(()=>{owner=new mongoose.Types.ObjectId();reset();});
  async function fixture(){
    const today=new Date().toISOString().slice(0,10);
    await Url.create({userId:owner,shortId:'launch-'+owner,title:'Launch Link',redirectUrl:'https://example.test',totalClicks:42,visitHistory:[{timestamp:new Date(),source:'qr'}]});
    await Bio.create([{userId:owner,handle:'first-'+owner,name:'First',stats:{views:120,clicks:30}},{userId:owner,handle:'second-'+owner,name:'Second',stats:{views:80,clicks:15}}]);
    await Vault.create([{userId:owner,originalName:'kit.pdf',storedFilename:'kit-'+owner,size:2097152,mimetype:'application/pdf',downloads:19},{userId:owner,originalName:'guide.zip',storedFilename:'guide-'+owner,size:1048576,mimetype:'application/zip',downloads:6}]);
    await Page.create([{userId:owner,title:'Creator Media Kit',slug:'kit-'+owner,status:'published',publishedContent:{title:'Public kit'},viewCount:95,dailyViews:{[today]:12},viewTrackingSince:new Date()},{userId:owner,title:'Draft Notes',slug:'notes-'+owner,status:'draft'}]);
  }
  test('reports real Vault downloads, published resources and multiple Bio profiles without global telemetry',async()=>{
    await fixture();const data=await buildUnifiedAnalyticsData(owner);
    expect(data.summaryCards.downloads.value).toBe(25);expect(data.moduleMetrics.fileUpload.totalFiles).toBe(2);
    expect(data.summaryCards.pages).toMatchObject({value:95,published:1,total:2});expect(data.moduleMetrics.resourcePages.draftPages).toBe(1);
    expect(data.moduleMetrics.smartBio).toMatchObject({pages:2,views:200,clicks:45});expect(data.summaryCards.clicks.value).toBe(87);expect(data.summaryCards.views.value).toBe(295);
    expect(data.topContent.some(item=>item.title==='Creator Media Kit')).toBe(true);expect(data.topContent.some(item=>item.title==='Launch Link')).toBe(true);expect(data.telemetry).toBeNull();
  });
  test('compatibility live-count endpoint matches stored totals without full histories',async()=>{
    await fixture();const data=await getLiveCounts(owner);expect(data).toMatchObject({totalClicks:87,totalViews:295,totalDownloads:25,activeTriggers:0,totalRevenue:null});
  });

  test("workspace-navigation.js prevents same-page reload, caches revisited pages, prefetches on hover, and swaps right pane only", () => {
    const navScript = fs.readFileSync(
      path.join(__dirname, "../../public/js/workspace-navigation.js"),
      "utf8",
    );
    expect(navScript).toContain("samePath && sameSearch");
    expect(navScript).toContain("event.preventDefault()");
    expect(navScript).toContain("is-element-skeleton");
    expect(navScript).toContain("pageCache");
    expect(navScript).toContain("applyRightPaneHtml");
    expect(navScript).toContain("schedulePrefetch");
    expect(navScript).toContain("billing");
  });

  test("autodm.css does not override the shared left sidebar or topbar", () => {
    const autodmCss = fs.readFileSync(
      path.join(__dirname, "../../public/css/autodm.css"),
      "utf8",
    );
    expect(autodmCss).not.toContain(".autodm-workspace .sidebar");
    expect(autodmCss).not.toContain(".autodm-workspace .topbar");
  });
});
