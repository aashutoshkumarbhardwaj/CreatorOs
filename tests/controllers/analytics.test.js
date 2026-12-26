jest.mock("../../model/creator", () => ({
  findById: jest.fn(),
  findByIdAndUpdate: jest.fn(),
}));
jest.mock("../../model/analyticsSnapshot", () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
}));
jest.mock("../../model/engagementHistory", () => ({
  find: jest.fn(),
}));
jest.mock("../../utils/instagramApi", () => ({
  fetchInstagramAnalytics: jest.fn(),
}));

const Creator = require("../../model/creator");
const {
  getSnapshots,
  getEngagementHistory,
  triggerRefresh,
} = require("../../controller/analytics");

function createResponse() {
  return {
    status: jest.fn().mockReturnThis(),
    json: jest.fn(),
  };
}

describe("Analytics controller creatorId validation", () => {
  let req;
  let res;
  let next;

  beforeEach(() => {
    req = {
      params: { creatorId: "not-an-object-id" },
      user: { id: "64b7f1f1f1f1f1f1f1f1f1f1" },
    };
    res = createResponse();
    next = jest.fn();
    jest.clearAllMocks();
  });

  it("does not query Creator ownership for malformed snapshot ids", async () => {
    await getSnapshots(req, res, next);

    expect(Creator.findById).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "Unauthorized access to creator analytics",
    });
  });

  it("returns 400 before refreshing a malformed creator id", async () => {
    await triggerRefresh(req, res, next);

    expect(Creator.findById).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "Invalid creatorId",
    });
  });
});

describe("Read-only analytics lists", () => {
  const Snapshot = require("../../model/analyticsSnapshot");
  const History = require("../../model/engagementHistory");
  const creatorId = "64b7f1f1f1f1f1f1f1f1f1f2";
  const userId = "64b7f1f1f1f1f1f1f1f1f1f1";

  it.each([[getSnapshots, Snapshot], [getEngagementHistory, History]])("uses lean reads with owner-scoped query", async (handler, model) => {
    const req = {params: {creatorId}, user: {id: userId}};
    const res = createResponse();
    const next = jest.fn();
    const rows = [{creatorId, createdAt: new Date("2026-01-01T00:00:00Z")}];
    const lean = jest.fn().mockResolvedValue(rows);
    const sort = jest.fn().mockReturnValue({lean});
    const select = jest.fn().mockReturnValue({sort});
    Creator.findById.mockResolvedValue({userId});
    model.find.mockReturnValue({select});
    await handler(req, res, next);
    expect(model.find).toHaveBeenCalledWith({creatorId});
    expect(sort).toHaveBeenCalledWith({createdAt: -1});
    expect(lean).toHaveBeenCalledTimes(1);
    expect(res.json).toHaveBeenCalledWith({success: true, data: rows});
    expect(next).not.toHaveBeenCalled();
  });
});
