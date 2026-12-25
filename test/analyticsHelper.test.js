jest.mock("../model/url", () => ({
  find: jest.fn(() => ({ lean: jest.fn().mockResolvedValue([]) })),
}));
jest.mock("../model/bioProfile", () => ({
  findOne: jest.fn(() => ({ lean: jest.fn().mockResolvedValue(null) })),
}));
jest.mock("../model/bioAnalyticsEvent", () => ({
  aggregate: jest.fn(() => ({ option: jest.fn().mockResolvedValue([{ daily: [], firstEvent: [] }]) })),
}));
jest.mock("../model/vaultFile", () => ({
  find: jest.fn(() => ({ lean: jest.fn().mockResolvedValue([]) })),
}));
jest.mock("../model/upload", () => ({
  find: jest.fn(() => ({ lean: jest.fn().mockResolvedValue([]) })),
}));
jest.mock("../model/crmDeal", () => ({
  find: jest.fn(() => ({ lean: jest.fn().mockResolvedValue([]) })),
}));
jest.mock("../model/crmInvoice", () => ({
  find: jest.fn(() => ({ lean: jest.fn().mockResolvedValue([]) })),
}));
jest.mock("../model/dmTrigger", () => ({
  find: jest.fn(() => ({ lean: jest.fn().mockResolvedValue([]) })),
}));
jest.mock("../model/contentOs", () => ({
  find: jest.fn(() => ({ lean: jest.fn().mockResolvedValue([]) })),
}));
jest.mock("../model/post", () => ({
  find: jest.fn(() => ({ lean: jest.fn().mockResolvedValue([]) })),
}));
jest.mock("../model/creator", () => ({
  findOne: jest.fn(() => ({ lean: jest.fn().mockResolvedValue(null) })),
  findById: jest.fn(() => ({ lean: jest.fn().mockResolvedValue(null) })),
}));
jest.mock("../model/analyticsSnapshot", () => ({
  findOne: jest.fn(() => ({ lean: jest.fn().mockResolvedValue(null) })),
}));

const { buildUnifiedAnalyticsData } = require("../utils/analyticsHelper");
const Url = require("../model/url");
const BioProfile = require("../model/bioProfile");
const BioAnalyticsEvent = require("../model/bioAnalyticsEvent");
const VaultFile = require("../model/vaultFile");
const Upload = require("../model/upload");
const CrmDeal = require("../model/crmDeal");
const CrmInvoice = require("../model/crmInvoice");
const DmTrigger = require("../model/dmTrigger");
const ContentOs = require("../model/contentOs");
const Post = require("../model/post");
const Creator = require("../model/creator");
const AnalyticsSnapshot = require("../model/analyticsSnapshot");

const queryResult = (value) => ({
  lean: jest.fn().mockResolvedValue(value),
});

const resetMocksToEmpty = () => {
  Url.find.mockImplementation(() => queryResult([]));
  BioProfile.findOne.mockImplementation(() => queryResult(null));
  BioAnalyticsEvent.aggregate.mockImplementation(() => ({ option: jest.fn().mockResolvedValue([{ daily: [], firstEvent: [] }]) }));
  VaultFile.find.mockImplementation(() => queryResult([]));
  Upload.find.mockImplementation(() => queryResult([]));
  CrmDeal.find.mockImplementation(() => queryResult([]));
  CrmInvoice.find.mockImplementation(() => queryResult([]));
  DmTrigger.find.mockImplementation(() => queryResult([]));
  ContentOs.find.mockImplementation(() => queryResult([]));
  Post.find.mockImplementation(() => queryResult([]));
  Creator.findOne.mockImplementation(() => queryResult(null));
  Creator.findById.mockImplementation(() => queryResult(null));
  AnalyticsSnapshot.findOne.mockImplementation(() => queryResult(null));
};

describe("buildUnifiedAnalyticsData", () => {
  beforeEach(() => {
    resetMocksToEmpty();
  });

  test("does not fabricate metrics when analytics data is unavailable", async () => {
    const analytics = await buildUnifiedAnalyticsData("user-1");

    expect(analytics.summaryCards).toMatchObject({
      traffic: { value: 0, growth: null },
      clicks: { value: 0, growth: null },
      views: { value: null, growth: null },
      downloads: { value: null, growth: null },
      followers: { value: null, growth: null },
      conversions: { value: 0, growth: null },
      revenue: { value: null, growth: null },
      engagementRate: { value: null, growth: null },
    });

    expect(analytics.moduleSplit).toBeUndefined();
    expect(analytics.charts).not.toHaveProperty("followers");
    expect(analytics.charts).not.toHaveProperty("downloads");
    expect(analytics.charts).not.toHaveProperty("revenue");
    expect(analytics.charts).not.toHaveProperty("engagement");
    expect(analytics.heatmap.matrix.flat().every((value) => value === 0)).toBe(true);
  });

  test("preserves metrics that are actually present in storage", async () => {
    const visitDate = new Date();

    Url.find.mockImplementation(() => queryResult([
      {
        totalClicks: 5,
        visitHistory: [
          {
            timestamp: visitDate,
            device: "desktop",
            browser: "Chrome",
            country: "India",
          },
          { source: "unknown" },
        ],
      },
    ]));
    BioProfile.findOne.mockImplementation(() => queryResult({
      stats: { views: 12, clicks: 3 },
      links: [{ url: "https://example.com" }],
      handle: "creator",
    }));
    Post.find.mockImplementation(() => queryResult([
      { views: 100, likes: 10, comments: 5, createdAt: visitDate },
    ]));
    Creator.findOne.mockImplementation(() => queryResult({
      _id: "creator-1",
      followersCount: 500,
    }));
    AnalyticsSnapshot.findOne.mockImplementation(() => queryResult({
      followers: 600,
      createdAt: visitDate,
    }));
    VaultFile.find.mockImplementation(() => queryResult([
      { size: 1024, createdAt: visitDate },
    ]));

    const analytics = await buildUnifiedAnalyticsData("user-1");

    expect(analytics.summaryCards.traffic.value).toBe(1);
    expect(analytics.summaryCards.clicks.value).toBe(8);
    expect(analytics.summaryCards.views.value).toBe(112);
    expect(analytics.summaryCards.followers.value).toBe(600);
    expect(analytics.summaryCards.engagementRate.value).toBe(15);
    expect(analytics.summaryCards.uploads.value).toBe(1);
    expect(analytics.charts.clicks.reduce((sum, value) => sum + value, 0)).toBe(1);
    // A short-link redirect is a click, not a page view.
    expect(analytics.charts).not.toHaveProperty("views");
    expect(analytics.heatmap.matrix.flat().reduce((sum, value) => sum + value, 0)).toBeGreaterThan(0);
  });

  test("adds dated Smart Bio events to the trend and leaves dates before the first event unavailable", async () => {
    const today = new Date();
    const todayKey = today.toISOString().slice(0, 10);
    const pageId = "64b7f1f1f1f1f1f1f1f1f1a1";
    BioProfile.findOne.mockImplementation(() => queryResult({ _id: pageId, schemaVersion: 2, stats: { views: 9, clicks: 2 }, handle: "creator" }));
    BioAnalyticsEvent.aggregate.mockImplementation(() => ({
      option: jest.fn().mockResolvedValue([{
        daily: [
          { _id: { date: todayKey, type: "view" }, count: 4 },
          { _id: { date: todayKey, type: "click" }, count: 2 },
        ],
        firstEvent: [{ first: new Date(`${todayKey}T00:15:00.000Z`) }],
      }]),
    }));

    const analytics = await buildUnifiedAnalyticsData("user-1", { range: "7" });

    expect(analytics.sources.smartBioEvents).toMatchObject({ status: "observed", retentionDays: 180 });
    expect(analytics.charts.bioViews).toHaveLength(7);
    expect(analytics.charts.bioClicks).toHaveLength(7);
    expect(analytics.charts.bioViews.at(-1)).toBe(4);
    expect(analytics.charts.bioClicks.at(-1)).toBe(2);
    expect(analytics.charts.bioViews.slice(0, -1)).toEqual(Array(6).fill(null));
    expect(BioAnalyticsEvent.aggregate).toHaveBeenCalledWith(expect.arrayContaining([
      expect.objectContaining({ $match: expect.objectContaining({ pageId }) }),
    ]));
  });

  test("does not convert a missing Smart Bio event baseline into zero activity", async () => {
    BioProfile.findOne.mockImplementation(() => queryResult({ _id: "64b7f1f1f1f1f1f1f1f1f1a2", schemaVersion: 2, handle: "creator" }));
    BioAnalyticsEvent.aggregate.mockImplementation(() => ({
      option: jest.fn().mockResolvedValue([{ daily: [], firstEvent: [] }]),
    }));

    const analytics = await buildUnifiedAnalyticsData("user-1", { range: "7" });

    expect(analytics.sources.smartBioEvents.status).toBe("no_observed_events");
    expect(analytics.charts.bioViews).toEqual(Array(7).fill(null));
    expect(analytics.charts.bioClicks).toEqual(Array(7).fill(null));
  });

  test("scopes a requested creator account to the authenticated owner", async () => {
    const creatorId = "creator-from-another-user";
    Creator.findOne.mockClear();
    Creator.findById.mockClear();

    await buildUnifiedAnalyticsData("user-1", { creatorId });

    expect(Creator.findOne).toHaveBeenCalledWith({ _id: creatorId, userId: "user-1" });
    expect(Creator.findById).not.toHaveBeenCalled();
  });
});

test('analytics starts independent reads together and isolates a failed section', async () => {
  resetMocksToEmpty();
  let release;
  Url.find.mockReturnValueOnce({ lean: () => new Promise(resolve => { release = resolve; }) });
  VaultFile.find.mockClear();
  Upload.find.mockImplementationOnce(() => { throw new Error('unavailable'); });
  const pending = buildUnifiedAnalyticsData('user-1');
  await Promise.resolve();
  const started = VaultFile.find.mock.calls.length;
  release([{ totalClicks: 5, visitHistory: [{ timestamp: new Date() }] }]);
  const data = await pending;
  expect(started).toBe(1);
  expect(data.charts.clicks.at(-1)).toBe(1);
  expect(data.totalClicks).toBe(5);
});
