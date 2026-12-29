const mongoose = require("mongoose");

/**
 * @schema contentOsSchema
 * @description Mongoose schema & mock handler for Content OS items (ideas, scripts, posts, templates, drafts).
 */
const contentOsSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },
        title: {
            type: String,
            required: true,
            trim: true,
        },
        description: {
            type: String,
            default: "",
            trim: true,
        },
        studioDraftKey: { type:String, select:false },
        studioDraftDigest: { type:String, select:false },
        type: {
            type: String,
            enum: ["idea", "script", "post", "template", "draft"],
            default: "idea",
            index: true,
        },
        status: {
            type: String,
            enum: ["idea", "scripting", "filming", "editing", "ready", "scheduled", "published"],
            default: "idea",
            index: true,
        },
        platform: {
            type: String,
            enum: ["instagram", "youtube", "youtube_shorts", "twitter", "x", "threads", "tiktok", "linkedin", "facebook", "reddit", "blog", "general"],
            default: "general",
            index: true,
        },
        platforms: [
            {
                type: String,
            },
        ],
        sponsored: { type: Boolean, default: false },
        productionChecklist: {
            idea: { type: Boolean, default: false }, script: { type: Boolean, default: false },
            filming: { type: Boolean, default: false }, editing: { type: Boolean, default: false },
        },
        priority: {
            type: String,
            enum: ["low", "medium", "high", "urgent"],
            default: "medium",
        },
        folderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "ContentFolder",
            default: null,
            index: true,
        },
        tags: [
            {
                type: String,
                trim: true,
            },
        ],
        scriptDetails: {
            hook: { type: String, default: "" },
            body: { type: String, default: "" },
            cta: { type: String, default: "" },
            teleprompterNotes: { type: String, default: "" },
            scenes: [{ seconds: { type: Number, default: 0, min: 0, max: 600 }, visual: { type: String, default: "", maxlength: 500 }, voiceover: { type: String, default: "", maxlength: 1000 }, onScreen: { type: String, default: "", maxlength: 300 } }],
            wordCount: { type: Number, default: 0 },
            estimatedReadTime: { type: Number, default: 0 }, // in seconds
        },
        mediaAssets: [
            {
                url: { type: String, required: true },
                type: { type: String, default: "image" },
                name: { type: String, default: "asset" },
            },
        ],
        scheduledAt: {
            type: Date,
            default: null,
        },
        deadlineAt: {
            type: Date,
            default: null,
        },
        publishedAt: {
            type: Date,
            default: null,
        },
        performance: {
            impressions: { type: Number, default: 0, min: [0, 'impressions cannot be negative'] },
            views: { type: Number, default: 0, min: [0, 'views cannot be negative'] },
            engagementRate: { type: Number, default: 0, min: [0, 'engagementRate cannot be negative'], max: [100, 'engagementRate cannot exceed 100'] },
            clicks: { type: Number, default: 0, min: [0, 'clicks cannot be negative'] },
            likes: { type: Number, default: 0, min: [0, 'likes cannot be negative'] },
            shares: { type: Number, default: 0, min: [0, 'shares cannot be negative'] },
        },
        comments: [
            {
                _id: {
                    type: mongoose.Schema.Types.ObjectId,
                    default: () => new mongoose.Types.ObjectId(),
                },
                userId: {
                    type: mongoose.Schema.Types.ObjectId,
                    ref: "User",
                },
                userName: {
                    type: String,
                    default: "Creator",
                },
                text: {
                    type: String,
                    required: true,
                },
                createdAt: {
                    type: Date,
                    default: Date.now,
                },
            },
        ],
        aiGenerated: {
            type: Boolean,
            default: false,
        },
        integrations: {
            notionId: { type: String, default: "" },
            gdocsUrl: { type: String, default: "" },
            canvaUrl: { type: String, default: "" },
            chatGptPrompt: { type: String, default: "" },
        },
    },
    { timestamps: true }
);

contentOsSchema.index({ userId: 1, status: 1 });
contentOsSchema.index({ userId: 1, platform: 1 });
contentOsSchema.index({userId:1,studioDraftKey:1},{unique:true,partialFilterExpression:{studioDraftKey:{$type:'string'}}});

const MongooseContentOsModel =
    mongoose.models.ContentOs || mongoose.model("ContentOs", contentOsSchema);

// In-Memory Mock Implementation for process.env.USE_MOCK_DB === "true"
const mockItems = [];

class MockContentOsModel {
    constructor(data) {
        this._id = data._id || new mongoose.Types.ObjectId().toString();
        this.userId = data.userId;
        this.title = data.title || "Untitled Content";
        this.description = data.description || "";
        this.type = data.type || "idea";
        this.status = data.status || "idea";
        this.platform = data.platform || "general";
        this.platforms = Array.isArray(data.platforms) && data.platforms.length > 0
            ? data.platforms
            : (data.platform ? [data.platform] : ["general"]);
        this.sponsored = data.sponsored === true;
        this.productionChecklist = { idea:false, script:false, filming:false, editing:false, ...data.productionChecklist };
        this.priority = data.priority || "medium";
        this.folderId = data.folderId || null;
        this.tags = data.tags || [];
        this.scriptDetails = {
            hook: data.scriptDetails?.hook || "",
            body: data.scriptDetails?.body || "",
            cta: data.scriptDetails?.cta || "",
            teleprompterNotes: data.scriptDetails?.teleprompterNotes || "",
            scenes: Array.isArray(data.scriptDetails?.scenes) ? data.scriptDetails.scenes : [],
            wordCount: data.scriptDetails?.wordCount || 0,
            estimatedReadTime: data.scriptDetails?.estimatedReadTime || 0,
        };
        this.mediaAssets = data.mediaAssets || [];
        this.scheduledAt = data.scheduledAt ? new Date(data.scheduledAt) : null;
        this.deadlineAt = data.deadlineAt ? new Date(data.deadlineAt) : null;
        this.publishedAt = data.publishedAt ? new Date(data.publishedAt) : null;
        this.performance = {
            impressions: Number(data.performance?.impressions || 0),
            views: Number(data.performance?.views || 0),
            engagementRate: Number(data.performance?.engagementRate || 0),
            clicks: Number(data.performance?.clicks || 0),
            likes: Number(data.performance?.likes || 0),
            shares: Number(data.performance?.shares || 0),
        };
        this.comments = (data.comments || []).map((c) => ({
            _id: c._id || new mongoose.Types.ObjectId().toString(),
            userId: c.userId || null,
            userName: c.userName || "Creator",
            text: c.text || "",
            createdAt: c.createdAt ? new Date(c.createdAt) : new Date(),
        }));
        this.aiGenerated = Boolean(data.aiGenerated);
        this.integrations = {
            notionId: data.integrations?.notionId || "",
            gdocsUrl: data.integrations?.gdocsUrl || "",
            canvaUrl: data.integrations?.canvaUrl || "",
            chatGptPrompt: data.integrations?.chatGptPrompt || "",
        };
        this.createdAt = data.createdAt || new Date();
        this.updatedAt = data.updatedAt || new Date();
    }

    static async create(data) {
        const item = new MockContentOsModel(data);
        mockItems.push(item);
        return item;
    }

    static find(query = {}) {
        let results = mockItems.filter((item) => {
            if (query.userId && item.userId?.toString() !== query.userId?.toString()) return false;
            if (query.status && item.status !== query.status) return false;
            if (query.type && item.type !== query.type) return false;
            if (query.platform && item.platform !== query.platform) return false;
            if (query.folderId && item.folderId?.toString() !== query.folderId?.toString()) return false;
            return true;
        });

        const wrapped = {
            sort: (sortObj = {}) => {
                if (sortObj.createdAt === -1 || sortObj.updatedAt === -1) {
                    results.sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));
                }
                return wrapped;
            },
            limit: (n) => {
                results = results.slice(0, n);
                return wrapped;
            },
            lean: async () => results.map((item) => new MockContentOsModel(item)),
            then: (resolve) => resolve(results.map((item) => new MockContentOsModel(item))),
        };
        return wrapped;
    }

    static findOne(query = {}) {
        const results = mockItems.filter((item) => {
            if (query.userId && item.userId?.toString() !== query.userId?.toString()) return false;
            if (query._id && item._id?.toString() !== query._id?.toString()) return false;
            return true;
        });
        const found = results[0] || null;
        const wrapped = {
            lean: async () => (found ? new MockContentOsModel(found) : null),
            then: (resolve) => resolve(found ? new MockContentOsModel(found) : null),
        };
        return wrapped;
    }

    static async findById(id) {
        const found = mockItems.find((item) => item._id?.toString() === id?.toString());
        return found ? new MockContentOsModel(found) : null;
    }

    static async findByIdAndUpdate(id, update, options = {}) {
        const idx = mockItems.findIndex((item) => item._id?.toString() === id?.toString());
        if (idx === -1) return null;
        const current = mockItems[idx];
        const updatedData = JSON.parse(JSON.stringify(current));

        if (update.$set) {
            for (const key of Object.keys(update.$set)) {
                if (key.includes(".")) {
                    const parts = key.split(".");
                    let obj = updatedData;
                    for (let i = 0; i < parts.length - 1; i++) {
                        if (!obj[parts[i]]) obj[parts[i]] = {};
                        obj = obj[parts[i]];
                    }
                    obj[parts[parts.length - 1]] = update.$set[key];
                } else {
                    updatedData[key] = update.$set[key];
                }
            }
        } else if (!update.$push && !update.$pull) {
            Object.assign(updatedData, update);
        }

        if (update.$push) {
            for (const key of Object.keys(update.$push)) {
                if (!updatedData[key]) updatedData[key] = [];
                updatedData[key].push(update.$push[key]);
            }
        }

        if (update.$pull) {
            for (const key of Object.keys(update.$pull)) {
                if (Array.isArray(updatedData[key])) {
                    const matchKey = Object.keys(update.$pull[key])[0];
                    const matchValue = update.$pull[key][matchKey];
                    updatedData[key] = updatedData[key].filter(item => item[matchKey] !== matchValue && item[matchKey]?.toString() !== matchValue?.toString());
                }
            }
        }

        updatedData.updatedAt = new Date();
        mockItems[idx] = new MockContentOsModel(updatedData);
        return mockItems[idx];
    }

    static async findByIdAndDelete(id) {
        const idx = mockItems.findIndex((item) => item._id?.toString() === id?.toString());
        if (idx === -1) return null;
        const removed = mockItems.splice(idx, 1)[0];
        return removed;
    }

    static async countDocuments(query = {}) {
        const results = mockItems.filter((item) => {
            if (query.userId && item.userId?.toString() !== query.userId?.toString()) return false;
            if (query.status && item.status !== query.status) return false;
            return true;
        });
        return results.length;
    }

    static async updateMany(query = {}, update = {}) {
        let modifiedCount = 0;
        for (let i = 0; i < mockItems.length; i++) {
            const item = mockItems[i];
            if (query.userId && item.userId?.toString() !== query.userId?.toString()) continue;
            if (query.folderId !== undefined) {
                if (query.folderId === null && item.folderId !== null) continue;
                if (query.folderId !== null && item.folderId?.toString() !== query.folderId?.toString()) continue;
            }
            if (query.status && item.status !== query.status) continue;
            if (query.type && item.type !== query.type) continue;

            const updatedData = JSON.parse(JSON.stringify(item));
            if (update.$set) {
                for (const key of Object.keys(update.$set)) {
                    if (key.includes(".")) {
                        const parts = key.split(".");
                        let obj = updatedData;
                        for (let p = 0; p < parts.length - 1; p++) {
                            if (!obj[parts[p]]) obj[parts[p]] = {};
                            obj = obj[parts[p]];
                        }
                        obj[parts[parts.length - 1]] = update.$set[key];
                    } else {
                        updatedData[key] = update.$set[key];
                    }
                }
            } else if (!update.$push && !update.$pull) {
                Object.assign(updatedData, update);
            }
            updatedData.updatedAt = new Date();
            mockItems[i] = new MockContentOsModel(updatedData);
            modifiedCount++;
        }
        return { acknowledged: true, modifiedCount };
    }

    static async deleteMany(query = {}) {
        let count = 0;
        for (let i = mockItems.length - 1; i >= 0; i--) {
            if (!query.userId || mockItems[i].userId?.toString() === query.userId?.toString()) {
                mockItems.splice(i, 1);
                count++;
            }
        }
        return { deletedCount: count };
    }

    static seedForUser(userId) {
        const exists = mockItems.some((item) => item.userId?.toString() === userId?.toString());
        if (!exists) {
            const sampleItems = [
                {
                    title: "10 AI Tools Every Creator Needs in 2026",
                    description: "High energy breakdown of essential AI automation tools.",
                    type: "idea",
                    status: "idea",
                    platform: "youtube",
                    priority: "high",
                    tags: ["AI", "Tools", "Productivity"],
                },
                {
                    title: "How I Built My Entire Link-in-Bio in 5 Mins",
                    description: "Behind the scenes screen share reel.",
                    type: "script",
                    status: "scripting",
                    platform: "instagram",
                    priority: "medium",
                    tags: ["Tutorial", "BioLink", "Reels"],
                    scriptDetails: {
                        hook: "Stop paying $20/mo for link bio tools! Here is how to build one for free in 5 minutes.",
                        body: "1. Open CreatorOS\n2. Select Smart Bio\n3. Customize your colors and custom slug\n4. Publish!",
                        cta: "Comment 'BIO' and I'll send you the direct link!",
                        teleprompterNotes: "Speak energetically, point to screen.",
                        wordCount: 45,
                        estimatedReadTime: 18,
                    },
                },
                {
                    title: "The Ultimate Content Calendar Workflow",
                    description: "Step by step breakdown of planning 30 days of content.",
                    type: "post",
                    status: "ready",
                    platform: "twitter",
                    priority: "urgent",
                    tags: ["Workflow", "Threads"],
                    scheduledAt: new Date(Date.now() + 86400000 * 2),
                },
            ];
            sampleItems.forEach((s) => {
                mockItems.push(
                    new MockContentOsModel({
                        ...s,
                        userId: userId,
                    })
                );
            });
        }
    }
}

function getActiveModel() {
    return process.env.USE_MOCK_DB === "true" ? MockContentOsModel : MongooseContentOsModel;
}

function ContentOsModel(data) {
    const ActiveModel = getActiveModel();
    return new ActiveModel(data);
}

ContentOsModel.find = (...args) => getActiveModel().find(...args);
ContentOsModel.findOne = (...args) => getActiveModel().findOne(...args);
ContentOsModel.findById = (...args) => getActiveModel().findById(...args);
ContentOsModel.create = (...args) => getActiveModel().create(...args);
ContentOsModel.findOneAndUpdate = (...args) => getActiveModel().findOneAndUpdate(...args);
ContentOsModel.updateOne = (...args) => getActiveModel().updateOne(...args);
ContentOsModel.exists = (...args) => getActiveModel().exists(...args);
ContentOsModel.findByIdAndUpdate = (...args) => getActiveModel().findByIdAndUpdate(...args);
ContentOsModel.findByIdAndDelete = (...args) => getActiveModel().findByIdAndDelete(...args);
ContentOsModel.countDocuments = (...args) => getActiveModel().countDocuments(...args);
ContentOsModel.updateMany = (...args) => getActiveModel().updateMany(...args);
ContentOsModel.deleteMany = (...args) => getActiveModel().deleteMany(...args);
ContentOsModel.seedForUser = (...args) =>
    getActiveModel().seedForUser && getActiveModel().seedForUser(...args);

module.exports = ContentOsModel;
