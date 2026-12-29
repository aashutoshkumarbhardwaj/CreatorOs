const mongoose = require("mongoose");
const DAY_MS = 86400000;

/**
 * @schema urlSchema
 * @description Mongoose schema definition for url.
 */
const urlSchema = new mongoose.Schema({
  shortId: {
    type: String,
    required: true,
    unique: true,
  },
  redirectUrl: {
    type: String,
    required: true,
  },
  campaignName: {
    type: String,
    default: "Untitled Campaign",
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    index: true,
    immutable: true,
  },
  totalClicks: {
    type: Number,
    default: 0,
    min: [0, 'Click count cannot be negative'],
  },
  qrFgColor: {
    type: String,
    default: "#37D6C8",
  },
  qrBgColor: {
    type: String,
    default: "#FFFFFF",
  },
  qrGenerated: {
    type: Boolean,
    default: false,
  },
  // Previously used by the controller (serializeLink, fetchWebsiteTitle) but
  // never declared here — Mongoose strict mode was silently dropping these
  // on every real (non-mock) save. Declaring them now so title/tag/linkedAt
  // actually persist to MongoDB.
  title: {
    type: String,
    default: null,
  },
  tag: {
    type: String,
    enum: ["active", "social", "campaign", "general"],
    default: "active",
  },
  tags: {
    type: [String],
    default: [],
  },
  linkedAt: {
    type: Date,
    default: Date.now,
  },
  expiresAt: {
    type: Date,
    default: null,
  },
  password: {
    type: String, // bcrypt hash, never the raw password
    default: null,
  },
  // Existing records default to 0 so creators can review security options
  // without guessing values discarded by older application versions.
  securitySettingsVersion: {
    type: Number,
    default: 0,
  },
  superLink: { type: Boolean, default: false },
  archived: {
    type: Boolean,
    default: false,
  },
  favorite: {
    type: Boolean,
    default: false,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  visitHistory: [
    {
      timestamp: {
        type: Date,
        default: Date.now,
      },
      source: {
        type: String,
        enum: ["qr", "direct", "unknown"],
        default: "unknown",
      },
      x: { type: Number },
      y: { type: Number },
    },
  ],
});

urlSchema.statics.listForUser = async function (userId, options = {}) {
  const limit = typeof options === "number" ? options : options.limit || 100;
  const cursor = typeof options === "object" ? options.cursor : null;
  const includeArchived =
    typeof options === "object" && options.includeArchived;
  const archivedOnly =
    typeof options === "object" && options.archivedOnly;
  const favoriteOnly =
    typeof options === "object" && options.favoriteOnly;
  const search = typeof options === "object" ? String(options.search || "").trim() : "";
  const tag = typeof options === "object" ? String(options.tag || "").trim().toLowerCase() : "";
  const query = { userId };
  if (archivedOnly) query.archived = true;
  else if (!includeArchived) query.archived = { $ne: true };
  if (favoriteOnly) query.favorite = true;
  if (tag) query.$and = [...(query.$and || []), { $or: [{ tag }, { tags: tag }] }];
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = new RegExp(escaped, "i");
    const fields = [{ title: match }, { shortId: match }];
    if (!options.publicFieldsOnly) fields.push({ redirectUrl: match }, { tags: match });
    query.$and = [...(query.$and || []), { $or: fields }];
  }

  if (cursor) {
    const cursorLink = await this.findOne({ _id: cursor, userId })
      .select("createdAt")
      .lean();

    if (!cursorLink) return [];

    const cursorFilter = { $or: [
      { createdAt: { $lt: cursorLink.createdAt } },
      { createdAt: cursorLink.createdAt, _id: { $lt: cursor } },
    ] };
    query.$and = [...(query.$and || []), cursorFilter];
  }

  const links = this.find(query).sort({ createdAt: -1, _id: -1 }).limit(limit);
  if (options.publicFieldsOnly) links.select("_id shortId title expiresAt archived superLink");
  else if (options.omitVisits) links.select("-visitHistory");
  else if (options.dashboardSummary) links.select("redirectUrl shortId totalClicks createdAt linkedAt");
  return links.lean();
};

urlSchema.statics.findDuplicate = async function (userId, redirectUrl) {
  if (!userId || !redirectUrl) return null;
  return this.findOne({ userId, redirectUrl, archived: { $ne: true } }).lean();
};

urlSchema.statics.getStatsForUser = async function (userId) {
  const activeQuery = { userId, archived: { $ne: true } };
  if (this !== MongooseUrlModel) {
    const active = mockUrls.filter((u) => u.userId?.toString() === userId?.toString() && !u.archived);
    return {
      totalLinks: active.length,
      totalClicks: active.reduce((sum, item) => sum + (item.totalClicks || 0), 0),
      topLink: active.reduce((best, item) => (item.totalClicks || 0) > (best?.totalClicks || 0) ? item : best, null),
    };
  }
  // Unlike find(), Mongo aggregations do not cast string owner ids.
  activeQuery.userId = new mongoose.Types.ObjectId(userId);
  const [[stats], topLink] = await Promise.all([
    this.aggregate([
      { $match: activeQuery },
      { $group: { _id: null, links: { $sum: 1 }, total: { $sum: "$totalClicks" } } },
    ]),
    this.findOne(activeQuery).sort({ totalClicks: -1 }).select("totalClicks title redirectUrl").lean(),
  ]);
  return {
    totalLinks: stats?.links || 0,
    totalClicks: stats?.total || 0,
    topLink,
  };
};

urlSchema.statics.getVisitActivityForUser = async function (userId, fromDate) {
  if (this !== MongooseUrlModel) {
    const byDayAndSource = new Map();
    mockUrls
      .filter((url) => url.userId?.toString() === userId?.toString() && !url.archived)
      .flatMap((url) => url.visitHistory || [])
      .forEach((visit) => {
        const timestamp = new Date(visit.timestamp);
        if (Number.isNaN(timestamp.getTime()) || timestamp < fromDate) return;
        const day = timestamp.toISOString().slice(0, 10);
        const source = visit.source || 'unknown';
        const key = `${day}:${source}`;
        byDayAndSource.set(key, (byDayAndSource.get(key) || 0) + 1);
      });
    return [...byDayAndSource].map(([key, count]) => {
      const [day, source] = key.split(':');
      return { day, source, count };
    });
  }

  return this.aggregate([
    { $match: { userId: new mongoose.Types.ObjectId(userId), archived: { $ne: true },
      'visitHistory.timestamp': { $gte: fromDate } } },
    // When old visits have been evicted inside the comparison window,
    // the previous period is an undercount. Keep totals but omit growth.
    { $project: {
      // Filter once per link before expanding its retained events. Compute
      // partial against the original history, including the excluded visits.
      visitHistory: { $filter: {
        input: "$visitHistory",
        as: "visit",
        cond: { $gte: ["$$visit.timestamp", fromDate] },
      } },
      partial: { $cond: [
        { $gt: ['$totalClicks', { $size: { $ifNull: ['$visitHistory', []] } }] },
        { $gte: [{ $min: '$visitHistory.timestamp' }, fromDate] },
        false,
      ] },
    } },
    { $unwind: '$visitHistory' },
    {
      $group: {
        _id: {
          // Format a UTC date once per group, not once per visit.
          day: { $floor: { $divide: [{ $toLong: '$visitHistory.timestamp' }, DAY_MS] } },
          source: { $ifNull: ['$visitHistory.source', 'unknown'] },
        },
        count: { $sum: 1 },
        partial: { $max: '$partial' },
      },
    },
    { $project: {
      _id: 0,
      day: { $dateToString: { date: { $toDate: { $multiply: ['$_id.day', DAY_MS] } }, format: '%Y-%m-%d' } },
      source: '$_id.source',
      count: 1,
      partial: 1,
    } },
  ]);
};

urlSchema.index({ userId: 1, archived: 1, createdAt: -1, _id: -1 });

const MongooseUrlModel =
  mongoose.models.Url || mongoose.model("Url", urlSchema);
const mockUrls = [];

class MockUrlModel {
  constructor(data) {
    Object.assign(this, data);
    this._id = data._id || new mongoose.Types.ObjectId();
    this.shortId = data.shortId;
    this.redirectUrl = data.redirectUrl;
    this.campaignName = data.campaignName || "Untitled Campaign";
    this.userId = data.userId;
    this.totalClicks = data.totalClicks || 0;
    this.qrFgColor = data.qrFgColor || "#37D6C8";
    this.qrBgColor = data.qrBgColor || "#ffffff";
    this.qrGenerated = data.qrGenerated || false;
    this.title = data.title ?? null;
    this.tag = data.tag || "active";
    this.tags = data.tags || [];
    this.linkedAt = data.linkedAt || data.createdAt || new Date();
    this.expiresAt = data.expiresAt || null;
    this.password = data.password || null;
    this.securitySettingsVersion = data.securitySettingsVersion || 0;
    this.superLink = data.superLink === true;
    this.archived = data.archived || false;
    this.favorite = data.favorite || false;
    this.createdAt = data.createdAt || new Date();
    this.visitHistory = data.visitHistory || [];
  }

  async save() {
    const existing = mockUrls.find((u) => u.shortId === this.shortId);
    if (existing) {
      Object.assign(existing, this);
    } else {
      mockUrls.push(this);
    }
    return this;
  }

  static async create(data) {
    const url = new MockUrlModel(data);
    await url.save();
    return url;
  }

  static async findOne(query) {
    const found = mockUrls.find(
      (u) =>
        u.shortId === query.shortId ||
        u._id?.toString() === query._id?.toString(),
    );
    return found ? new MockUrlModel(found) : null;
  }

  static async findOneAndUpdate(query, update, opts = {}) {
    const found = mockUrls.find((u) => u.shortId === query.shortId);
    if (!found) {
      return opts.upsert
        ? MockUrlModel.create({ ...query, ...update.$set })
        : null;
    }

    if (update.$set) Object.assign(found, update.$set);
    if (update.$push) {
      for (const [key, val] of Object.entries(update.$push)) {
        if (!found[key]) found[key] = [];
        if (val && val.$each && Array.isArray(val.$each)) {
          found[key].push(...val.$each);
          if (key === "visitHistory" && val.$sort?.timestamp === -1) {
            found[key].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
            if (val.$slice > 0) found[key] = found[key].slice(0, val.$slice);
          }
        } else {
          found[key].push(val);
        }
      }
    }
    if (update.$inc) {
      for (const [key, val] of Object.entries(update.$inc)) {
        found[key] = (found[key] || 0) + val;
      }
    }
    return new MockUrlModel(found);
  }

  static find(query = {}) {
    const keys = Object.keys(query);
    let results = mockUrls.filter((u) =>
      keys.every((k) => u[k]?.toString() === query[k]?.toString()),
    );
    const wrapped = {
      sort: () => wrapped,
      select: () => wrapped,
      limit: (n) => {
        results = results.slice(0, n);
        return wrapped;
      },
      lean: async () => results.map((u) => new MockUrlModel(u)),
      then: (resolve, reject) =>
        resolve(results.map((u) => new MockUrlModel(u))),
    };
    return wrapped;
  }

  static async findByIdAndDelete(id) {
    const idx = mockUrls.findIndex((u) => u._id === id || u.shortId === id);
    if (idx === -1) return null;
    return mockUrls.splice(idx, 1)[0];
  }

  static async findOneAndDelete(query = {}) {
    const idx = mockUrls.findIndex((u) => {
      if (query.shortId && u.shortId !== query.shortId) return false;
      if (query._id && u._id !== query._id) return false;
      return true;
    });
    if (idx === -1) return null;
    return mockUrls.splice(idx, 1)[0];
  }

  static async deleteOne(query = {}) {
    const deleted = await MockUrlModel.findOneAndDelete(query);
    return { deletedCount: deleted ? 1 : 0 };
  }

  static async deleteMany(query = {}) {
    const keys = Object.keys(query);
    let count = 0;
    for (let i = mockUrls.length - 1; i >= 0; i--) {
      const item = mockUrls[i];
      if (keys.every((k) => item[k]?.toString() === query[k]?.toString())) {
        mockUrls.splice(i, 1);
        count++;
      }
    }
    return { deletedCount: count };
  }

  static async listForUser(userId, options = {}) {
    const limit = typeof options === "number" ? options : options.limit || 100;
    const cursor = typeof options === "object" ? options.cursor : null;
    const includeArchived =
      typeof options === "object" && options.includeArchived;
    const archivedOnly = !!options.archivedOnly;
    const favoriteOnly = !!options.favoriteOnly;
    const search = String(options.search || "").trim().toLowerCase();
    const tag = String(options.tag || "").trim().toLowerCase();
    let results = mockUrls.filter(
      (u) =>
        (u.userId?.toString() || null) === (userId?.toString() || null) &&
        (archivedOnly ? !!u.archived : includeArchived || !u.archived) &&
        (!favoriteOnly || !!u.favorite) &&
        (!tag || u.tag === tag || (u.tags || []).includes(tag)) &&
        (!search || [u.title, u.redirectUrl, u.shortId, ...(u.tags || [])].some((value) => String(value || "").toLowerCase().includes(search))),
    );
    if (cursor) {
      const cursorIndex = results.findIndex(
        (u) => u._id?.toString() === cursor?.toString() || u.shortId === cursor,
      );
      if (cursorIndex === -1) return [];
      const cursorItem = results[cursorIndex];
      results = results.filter((u) => {
        const createdDiff =
          new Date(u.createdAt) - new Date(cursorItem.createdAt);
        if (createdDiff < 0) return true;
        if (createdDiff > 0) return false;
        return (
          (u._id?.toString() || u.shortId) <
          (cursorItem._id?.toString() || cursorItem.shortId)
        );
      });
    }
    return results
      .sort(
        (a, b) =>
          new Date(b.createdAt) - new Date(a.createdAt) ||
          String(b._id || b.shortId).localeCompare(String(a._id || a.shortId)),
      )
      .slice(0, limit)
      .map((u) => {
        if (options.publicFieldsOnly) {
          const { _id, shortId, title, expiresAt, archived } = u;
          return { _id, shortId, title, expiresAt, archived };
        }
        return new MockUrlModel(u);
      });
  }

  static async countDocuments(query = {}) {
    if (query.userId !== undefined) {
      return mockUrls.filter((u) => u.userId === query.userId).length;
    }
    const keys = Object.keys(query);
    return mockUrls.filter((u) =>
      keys.every((k) => u[k]?.toString() === query[k]?.toString()),
    ).length;
  }

  static async aggregate(pipeline) {
    const matchStage = pipeline.find((s) => s.$match);
    const groupStage = pipeline.find((s) => s.$group);
    let items = [...mockUrls];
    if (matchStage) {
      const keys = Object.keys(matchStage.$match);
      items = items.filter((u) =>
        keys.every(
          (k) =>
            (u[k]?.toString() || null) ===
            (matchStage.$match[k]?.toString() || null),
        ),
      );
    }
    if (groupStage) {
      const totalClicks = items.reduce(
        (sum, u) => sum + (u.totalClicks || 0),
        0,
      );
      const topClicks = items.reduce(
        (max, u) => Math.max(max, u.totalClicks || 0),
        0,
      );
      return [{ _id: groupStage.$group._id, totalClicks, total: totalClicks, topClicks }];
    }
    return items;
  }

  static async findDuplicate(userId, redirectUrl) {
    const found = mockUrls.find(
      (u) =>
        (u.userId?.toString() || null) === (userId?.toString() || null) &&
        u.redirectUrl === redirectUrl &&
        !u.archived,
    );
    return found ? new MockUrlModel(found) : null;
  }

  static async getStatsForUser(userId) {
    const userLinks = mockUrls.filter(
      (u) =>
        (u.userId?.toString() === userId?.toString() || (!u.userId && !userId)) && !u.archived,
    );
    const totalLinks = userLinks.length;
    const totalClicks = userLinks.reduce(
      (sum, u) => sum + (u.totalClicks || 0),
      0,
    );
    const topLink = userLinks.reduce(
      (best, u) => ((u.totalClicks || 0) > (best?.totalClicks || 0) ? u : best),
      null,
    );
    return {
      totalLinks,
      totalClicks,
      topLink,
    };
  }

  static async getVisitActivityForUser(userId, fromDate) {
    const byDayAndSource = new Map();
    mockUrls
      .filter((url) => url.userId?.toString() === userId?.toString() && !url.archived)
      .flatMap((url) => url.visitHistory || [])
      .forEach((visit) => {
        const timestamp = new Date(visit.timestamp);
        if (Number.isNaN(timestamp.getTime()) || timestamp < fromDate) return;
        const day = timestamp.toISOString().slice(0, 10);
        const source = visit.source || 'unknown';
        const key = `${day}:${source}`;
        byDayAndSource.set(key, (byDayAndSource.get(key) || 0) + 1);
      });
    return [...byDayAndSource].map(([key, count]) => {
      const [day, source] = key.split(':');
      return { day, source, count };
    });
  }
}

function getActiveUrlModel() {
  return process.env.USE_MOCK_DB === "true" ? MockUrlModel : MongooseUrlModel;
}

function UrlModel(data) {
  const ActiveUrlModel = getActiveUrlModel();
  return new ActiveUrlModel(data);
}

UrlModel.findOne = (...args) => getActiveUrlModel().findOne(...args);
UrlModel.create = (...args) => getActiveUrlModel().create(...args);
UrlModel.findById = (...args) => getActiveUrlModel().findById(...args);
UrlModel.updateOne = (...args) =>
  getActiveUrlModel() === MockUrlModel
    ? MockUrlModel.findOneAndUpdate(...args)
    : MongooseUrlModel.updateOne(...args);
UrlModel.findOneAndUpdate = (...args) =>
  getActiveUrlModel().findOneAndUpdate(...args);
UrlModel.find = (...args) => getActiveUrlModel().find(...args);
UrlModel.findByIdAndDelete = (...args) =>
  getActiveUrlModel().findByIdAndDelete(...args);
UrlModel.findOneAndDelete = (...args) =>
  getActiveUrlModel().findOneAndDelete &&
  getActiveUrlModel().findOneAndDelete(...args);
UrlModel.deleteOne = (...args) =>
  getActiveUrlModel().deleteOne && getActiveUrlModel().deleteOne(...args);
UrlModel.deleteMany = (...args) => getActiveUrlModel().deleteMany(...args);
UrlModel.listForUser = (...args) => getActiveUrlModel().listForUser(...args);
UrlModel.countDocuments = (...args) =>
  getActiveUrlModel().countDocuments(...args);
UrlModel.aggregate = (...args) => getActiveUrlModel().aggregate(...args);
UrlModel.getStatsForUser = (...args) =>
  getActiveUrlModel().getStatsForUser(...args);
UrlModel.getVisitActivityForUser = (...args) =>
  getActiveUrlModel().getVisitActivityForUser(...args);
UrlModel.findDuplicate = (...args) =>
  getActiveUrlModel().findDuplicate(...args);

module.exports = UrlModel;
