const fs = require("fs");
const path = require("path");

jest.mock("../../model/url", () => ({
  find: jest.fn(),
}));
jest.mock("../../model/bioProfile", () => ({
  find: jest.fn(),
  findOne: jest.fn(),
}));
jest.mock("../../model/vaultFile", () => ({
  find: jest.fn(),
}));
jest.mock("../../model/upload", () => ({
  find: jest.fn(),
}));
jest.mock("../../model/resourcePage", () => ({
  find: jest.fn(),
}));
jest.mock("../../model/crmDeal", () => ({
  find: jest.fn(),
}));
jest.mock("../../model/dmTrigger", () => ({
  find: jest.fn(),
  countDocuments: jest.fn(),
}));
jest.mock("../../model/contentOs", () => ({
  find: jest.fn(),
}));
jest.mock("../../model/post", () => ({
  find: jest.fn(),
}));
jest.mock("../../model/creator", () => ({
  findOne: jest.fn(),
}));
jest.mock("../../model/analyticsSnapshot", () => ({
  findOne: jest.fn(),
}));
jest.mock("../../model/bioAnalyticsEvent", () => ({
  aggregate: jest.fn(),
}));

const Url = require("../../model/url");
const BioProfile = require("../../model/bioProfile");
const VaultFile = require("../../model/vaultFile");
const Upload = require("../../model/upload");
const ResourcePage = require("../../model/resourcePage");
const CrmDeal = require("../../model/crmDeal");
const DmTrigger = require("../../model/dmTrigger");
const ContentOs = require("../../model/contentOs");
const Post = require("../../model/post");
const Creator = require("../../model/creator");
const { buildUnifiedAnalyticsData, getLiveCounts } = require("../../utils/analyticsHelper");

const leanResult = (value) => ({ lean: jest.fn().mockResolvedValue(value) });

describe("Unified Analytics Helper & Workspace Navigation UX", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    const today = new Date().toISOString().slice(0, 10);

    Url.find.mockReturnValue(
      leanResult([
        {
          shortId: "launch",
          title: "Launch Link",
          redirectUrl: "https://example.com/launch",
          totalClicks: 42,
          createdAt: new Date(),
          visitHistory: [
            { timestamp: new Date(), device: "Mobile", browser: "Chrome", referrer: "Instagram", country: "IN" },
          ],
        },
      ]),
    );
    BioProfile.find.mockReturnValue(
      leanResult([
        { _id: "bio1", handle: "ashu", schemaVersion: 1, stats: { views: 120, clicks: 30 }, links: [{}, {}] },
        { _id: "bio2", handle: "studio", schemaVersion: 1, stats: { views: 80, clicks: 15 }, links: [{}] },
      ]),
    );
    VaultFile.find.mockReturnValue(
      leanResult([
        { originalName: "kit.pdf", size: 2 * 1024 * 1024, downloads: 19, createdAt: new Date() },
        { originalName: "guide.zip", size: 1024 * 1024, downloads: 6, createdAt: new Date() },
      ]),
    );
    Upload.find.mockReturnValue(leanResult([]));
    ResourcePage.find.mockReturnValue(
      leanResult([
        {
          title: "Creator Media Kit",
          slug: "creator-media-kit",
          status: "published",
          viewCount: 95,
          dailyViews: { [today]: 12 },
          publishedAt: new Date(),
          updatedAt: new Date(),
        },
        {
          title: "Draft Notes",
          slug: "draft-notes",
          status: "draft",
          viewCount: 0,
          updatedAt: new Date(),
        },
      ]),
    );
    CrmDeal.find.mockReturnValue(leanResult([{ stage: "closed_won", createdAt: new Date() }]));
    DmTrigger.find.mockReturnValue(leanResult([{ isActive: true, createdAt: new Date() }]));
    DmTrigger.countDocuments.mockResolvedValue(1);
    ContentOs.find.mockReturnValue(leanResult([{ status: "published", createdAt: new Date() }]));
    Post.find.mockReturnValue(leanResult([{ views: 1000, likes: 80, comments: 20, createdAt: new Date() }]));
    Creator.findOne.mockReturnValue(leanResult(null));
  });

  test("aggregates real Vault downloads, Pages & Files views, multi-page Smart Bio, and telemetry", async () => {
    const data = await buildUnifiedAnalyticsData("user-1", { range: "30" });

    expect(data.summaryCards.downloads.value).toBe(25);
    expect(data.moduleMetrics.fileUpload.downloads).toBe(25);
    expect(data.moduleMetrics.fileUpload.totalFiles).toBe(2);

    expect(data.summaryCards.pages.value).toBe(95);
    expect(data.summaryCards.pages.published).toBe(1);
    expect(data.moduleMetrics.resourcePages.totalPages).toBe(2);
    expect(data.moduleMetrics.resourcePages.draftPages).toBe(1);

    expect(data.moduleMetrics.smartBio.pages).toBe(2);
    expect(data.moduleMetrics.smartBio.views).toBe(200);
    expect(data.moduleMetrics.smartBio.clicks).toBe(45);

    expect(data.summaryCards.clicks.value).toBe(87); // 42 short clicks + 45 bio clicks
    expect(data.summaryCards.views.value).toBe(1295); // 200 bio + 95 pages + 1000 posts

    expect(data.topContent.some((item) => item.sourceType === "page" && item.title === "Creator Media Kit")).toBe(true);
    expect(data.topContent.some((item) => item.sourceType === "link" && item.title === "Launch Link")).toBe(true);

    expect(data.telemetry).toBeTruthy();
    expect(data.telemetry.providers.builtinRum).toBe(true);
  });

  test("getLiveCounts includes real vault downloads and page views", async () => {
    const live = await getLiveCounts("user-1");
    expect(live.totalClicks).toBe(87);
    expect(live.totalViews).toBe(1295);
    expect(live.totalDownloads).toBe(25);
    expect(live.activeTriggers).toBe(1);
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
