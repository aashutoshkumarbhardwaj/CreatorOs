const ContentOsModel = require("../model/contentOs");
const ContentFolderModel = require("../model/contentFolder");
const ScheduledContentModel = require("../model/scheduledContent");
const User = require("../model/user");
const services = require("../services.config");
const contentWorkspace = require("../services/contentWorkspaceService");
const { z } = require("zod");
const productionFields = z.object({sponsored:z.boolean().optional(),productionChecklist:contentWorkspace.checklist.optional(),integrations:contentWorkspace.fields.integrations.optional()});
function productionInput(body) { return productionFields.parse(body); }
async function checkFolderOwnership(folderId,userId) {
    if (!folderId) return;
    if (!require("mongoose").isValidObjectId(folderId)) throw Object.assign(new Error("Invalid folder ID."),{status:400});
    const folder = await ContentFolderModel.findById(folderId);
    if (!folder || String(folder.userId) !== String(userId)) throw Object.assign(new Error("Folder not found."),{status:404});
}
const { syncScheduledContent } = require("../services/contentOsScheduler");
const ContentBrandProfile = require("../model/contentBrandProfile");
const { generateContent, ContentAiError } = require("../services/contentIntelligenceAi");

function buildAccountViewModel(userDoc, fallbackUser) {
    const name = userDoc?.name || fallbackUser?.name || "Creator";
    const initials = name
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0].toUpperCase())
        .join("") || "CR";

    return {
        id: fallbackUser?.id || userDoc?._id,
        name,
        email: userDoc?.email || fallbackUser?.email || "",
        initials,
    };
}

/**
 * Calculate word count and estimated read/speech time (150 WPM average speech speed).
 */
function computeScriptMetrics(scriptDetails = {}) {
    const combinedText = [
        scriptDetails.hook || "",
        scriptDetails.body || "",
        scriptDetails.cta || "",
    ].join(" ").trim();

    if (!combinedText) {
        return { wordCount: 0, estimatedReadTime: 0 };
    }

    const words = combinedText.split(/\s+/).filter(Boolean);
    const wordCount = words.length;
    // Estimated read/speech time in seconds (150 WPM => 2.5 words/sec)
    const estimatedReadTime = Math.ceil((wordCount / 150) * 60);
    return { wordCount, estimatedReadTime };
}

/**
 * Render Content OS main view page.
 */
async function renderPage(req, res) {
    try {
        const startedAt = performance.now();
        const userId = req.user.id;

        // Seed mock items for demonstration if using mock DB
        if (process.env.USE_MOCK_DB === "true") {
            ContentOsModel.seedForUser(userId);
        }

        const [userDoc, items, folders] = await Promise.all([
            req.verifiedAccount ?? User.findById(userId).select("name email alias").lean(),
            ContentOsModel.find({ userId }).sort({ updatedAt: -1 }).lean(),
            ContentFolderModel.find({ userId }).lean(),
        ]);
        res.locals?.recordServerTiming?.("workspace_data", performance.now() - startedAt);

        const stats = {
            totalIdeas: items.filter((i) => i.status === "idea").length,
            activeScripts: items.filter((i) => i.status === "scripting").length,
            readyToPublish: items.filter((i) => i.status === "ready").length,
            scheduledPosts: items.filter((i) => i.status === "scheduled").length,
            publishedPosts: items.filter((i) => i.status === "published").length,
        };

        const currentService = services.find((s) => s.key === "content-os") || {
            key: "content-os",
            name: "🧠 Content OS",
            description: "Organize ideas, scripts, and content planning workflows.",
            status: "available",
        };

        return res.render("content-os", {
            service: currentService,
            services,
            user: buildAccountViewModel(userDoc, req.user),
            items,
            folders,
            stats,
            activeNav: "content-os",
            error: null,
            success: req.query.success || null,
        });
    } catch (err) {
        console.error("Error rendering Content OS page:", err);
        return res.status(500).render("error", {
            message: "Failed to load Content OS.",
            error: err,
        });
    }
}

/**
 * List content items via JSON API.
 */
async function listItems(req, res) {
    try {
        const userId = req.user.id;
        const { status, platform, folderId, type, search } = req.query;

        const query = { userId };
        if (status) query.status = status;
        if (platform) query.platform = platform;
        if (folderId) query.folderId = folderId;
        if (type) query.type = type;

        let items = await ContentOsModel.find(query).sort({ updatedAt: -1 }).lean();

        if (search) {
            const term = search.toLowerCase();
            items = items.filter(
                (item) =>
                    item.title.toLowerCase().includes(term) ||
                    item.description.toLowerCase().includes(term) ||
                    (item.tags && item.tags.some((t) => t.toLowerCase().includes(term)))
            );
        }

        return res.json({ success: true, count: items.length, items });
    } catch (err) {
        console.error("Error listing Content OS items:", err);
        return res.status(500).json({ success: false, message: "Server error listing items." });
    }
}

/**
 * Get single content item by ID.
 */
async function getItemById(req, res) {
    try {
        const { id } = req.params;
        const item = await ContentOsModel.findById(id);

        if (!item || item.userId?.toString() !== req.user.id.toString()) {
            return res.status(404).json({ success: false, message: "Content item not found." });
        }

        return res.json({ success: true, item });
    } catch (err) {
        console.error("Error fetching Content OS item:", err);
        return res.status(500).json({ success: false, message: "Server error fetching item." });
    }
}

/**
 * Create a new Content OS item.
 */
async function createItem(req, res) {
    try {
        const userId = req.user.id;
        const body = req.body;
        const production = productionInput(body);
        await checkFolderOwnership(body.folderId,userId);

        let tags = [];
        if (Array.isArray(body.tags)) {
            tags = body.tags;
        } else if (typeof body.tags === "string" && body.tags.trim()) {
            tags = body.tags.split(",").map((t) => t.trim()).filter(Boolean);
        }

        const scriptDetails = body.scriptDetails || {};
        const { wordCount, estimatedReadTime } = computeScriptMetrics(scriptDetails);
        scriptDetails.wordCount = wordCount;
        scriptDetails.estimatedReadTime = estimatedReadTime;

        let platforms = [];
        if (Array.isArray(body.platforms)) {
            platforms = body.platforms;
        } else if (typeof body.platforms === "string" && body.platforms.trim()) {
            platforms = body.platforms.split(",").map((p) => p.trim()).filter(Boolean);
        } else if (body.platform) {
            platforms = [body.platform];
        }

        const newItemData = {
            ...production,
            userId,
            title: body.title,
            description: body.description || "",
            type: body.type || (body.status === "scripting" ? "script" : "idea"),
            status: body.status || "idea",
            platform: body.platform || (platforms[0] || "general"),
            platforms: platforms.length > 0 ? platforms : ["general"],
            priority: body.priority || "medium",
            folderId: body.folderId || null,
            tags,
            scriptDetails,
            mediaAssets: body.mediaAssets || [],
            scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : null,
            deadlineAt: body.deadlineAt ? new Date(body.deadlineAt) : null,
            performance: body.performance || {},
            comments: body.comments || [],
            aiGenerated: Boolean(body.aiGenerated),
        };

        const item = await ContentOsModel.create(newItemData);

        if (item.scheduledAt && item.status === "scheduled") {
            try {
                await syncScheduledContent({ userId, item });
            } catch (scheduleErr) {
                console.warn("Notice: ScheduledContent sync skipped:", scheduleErr.message);
            }
        }

        return res.status(201).json({ success: true, item, message: "Content item created successfully." });
    } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({success:false,message:"Invalid production fields.",errors:err.errors});
        if (err.status) return res.status(err.status).json({success:false,message:err.message});
        console.error("Error creating Content OS item:", err);
        return res.status(500).json({ success: false, message: "Server error creating item." });
    }
}

/**
 * Update an existing Content OS item.
 */
async function updateItem(req, res) {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const body = req.body;
        const production = productionInput(body);
        await checkFolderOwnership(body.folderId,userId);

        const existing = await ContentOsModel.findById(id);
        if (!existing || existing.userId?.toString() !== userId.toString()) {
            return res.status(404).json({ success: false, message: "Item not found." });
        }

        let tags = existing.tags;
        if (body.tags !== undefined) {
            if (Array.isArray(body.tags)) {
                tags = body.tags;
            } else if (typeof body.tags === "string") {
                tags = body.tags.split(",").map((t) => t.trim()).filter(Boolean);
            }
        }

        let platforms = existing.platforms || [existing.platform || "general"];
        if (body.platforms !== undefined) {
            if (Array.isArray(body.platforms)) {
                platforms = body.platforms;
            } else if (typeof body.platforms === "string") {
                platforms = body.platforms.split(",").map((p) => p.trim()).filter(Boolean);
            }
        } else if (body.platform) {
            platforms = [body.platform];
        }

        const updateSet = { ...production };
        if (production.integrations) {
            delete updateSet.integrations;
            for (const [key,value] of Object.entries(production.integrations)) updateSet[`integrations.${key}`] = value;
        }
        if (body.title !== undefined) updateSet.title = body.title;
        if (body.description !== undefined) updateSet.description = body.description;
        if (body.type !== undefined) updateSet.type = body.type;
        if (body.status !== undefined) updateSet.status = body.status;
        if (body.platform !== undefined) updateSet.platform = body.platform;
        if (body.platforms !== undefined || body.platform !== undefined) {
            updateSet.platforms = platforms.length > 0 ? platforms : ["general"];
        }
        if (body.priority !== undefined) updateSet.priority = body.priority;
        if (body.folderId !== undefined) updateSet.folderId = body.folderId;
        if (body.tags !== undefined) updateSet.tags = tags;
        if (body.mediaAssets !== undefined) updateSet.mediaAssets = body.mediaAssets;
        
        if (body.scheduledAt !== undefined) {
            updateSet.scheduledAt = body.scheduledAt ? new Date(body.scheduledAt) : null;
        }
        if (body.deadlineAt !== undefined) {
            updateSet.deadlineAt = body.deadlineAt ? new Date(body.deadlineAt) : null;
        }
        if (body.status === "published" && !existing.publishedAt) {
            updateSet.publishedAt = new Date();
        }

        if (body.scriptDetails !== undefined) {
            const scriptDetails = {
                ...existing.scriptDetails,
                ...body.scriptDetails,
            };
            const { wordCount, estimatedReadTime } = computeScriptMetrics(scriptDetails);
            
            for (const [k, v] of Object.entries(body.scriptDetails || {})) {
                updateSet[`scriptDetails.${k}`] = v;
            }
            updateSet["scriptDetails.wordCount"] = wordCount;
            updateSet["scriptDetails.estimatedReadTime"] = estimatedReadTime;
        }

        if (body.performance !== undefined) {
            for (const [k, v] of Object.entries(body.performance || {})) {
                updateSet[`performance.${k}`] = v;
            }
        }

        let updatedItem;
        if (body.updatedAt !== undefined) {
            if (!contentWorkspace.time.safeParse(body.updatedAt).success) return res.status(400).json({success:false,message:"A valid updatedAt version is required."});
            const version = new Date(body.updatedAt);
            updateSet.updatedAt = new Date(Math.max(Date.now(), version.getTime()+1));
            if (process.env.USE_MOCK_DB === "true") {
                if (new Date(existing.updatedAt).getTime() !== version.getTime()) return res.status(409).json({success:false,message:"Content changed. Reload before saving."});
                updatedItem = await ContentOsModel.findByIdAndUpdate(id,{$set:updateSet},{new:true});
            } else {
                updatedItem = await ContentOsModel.findOneAndUpdate({_id:id,userId,updatedAt:version},{$set:updateSet},{new:true,runValidators:true,timestamps:false});
            }
            if (!updatedItem) return res.status(409).json({success:false,message:"Content changed. Reload before saving."});
        } else {
            updatedItem = await ContentOsModel.findByIdAndUpdate(id, { $set: updateSet }, { new: true,runValidators:true });
        }

        try {
            await syncScheduledContent({ userId, item: updatedItem, previousItem: existing });
        } catch (scheduleErr) {
            console.warn("Notice: ScheduledContent sync skipped:", scheduleErr.message);
        }

        return res.json({ success: true, item: updatedItem, message: "Item updated successfully." });
    } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({success:false,message:"Invalid production fields.",errors:err.errors});
        if (err.status) return res.status(err.status).json({success:false,message:err.message});
        console.error("Error updating Content OS item:", err);
        return res.status(500).json({ success: false, message: "Server error updating item." });
    }
}

/**
 * Delete a Content OS item.
 */
async function deleteItem(req, res) {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const existing = await ContentOsModel.findById(id);
        if (!existing || existing.userId?.toString() !== userId.toString()) {
            return res.status(404).json({ success: false, message: "Item not found." });
        }

        await ContentOsModel.findByIdAndDelete(id);
        try {
            await syncScheduledContent({ userId, item: { _id: existing._id, status: "deleted", scheduledAt: null } });
        } catch (scheduleErr) {
            console.warn("Notice: ScheduledContent cancellation skipped:", scheduleErr.message);
        }
        return res.json({ success: true, message: "Item deleted successfully." });
    } catch (err) {
        console.error("Error deleting Content OS item:", err);
        return res.status(500).json({ success: false, message: "Server error deleting item." });
    }
}

/**
 * Convert Content OS item stage (e.g., Idea -> Script -> Ready -> Scheduled).
 */
async function convertItem(req, res) {
    try {
        const { id } = req.params;
        const { targetStatus, targetType } = req.body;
        const validStatuses = new Set(["idea", "scripting", "filming", "editing", "ready", "scheduled", "published"]);
        const validTypes = new Set(["idea", "script", "post", "template", "draft"]);

        if (targetStatus && !validStatuses.has(targetStatus)) {
            return res.status(400).json({ success: false, message: "Invalid target status." });
        }
        if (targetType && !validTypes.has(targetType)) {
            return res.status(400).json({ success: false, message: "Invalid target type." });
        }

        const item = await ContentOsModel.findById(id);
        if (!item || item.userId?.toString() !== req.user.id.toString()) {
            return res.status(404).json({ success: false, message: "Item not found." });
        }

        const newStatus = targetStatus || (item.status === "idea" ? "scripting" : item.status === "scripting" ? "ready" : "scheduled");
        const newType = targetType || (newStatus === "scripting" ? "script" : newStatus === "ready" || newStatus === "scheduled" ? "post" : item.type);

        const updated = await ContentOsModel.findByIdAndUpdate(
            id,
            { status: newStatus, type: newType },
            { new: true, runValidators: true }
        );

        return res.json({ success: true, item: updated, message: `Converted item to ${newStatus}.` });
    } catch (err) {
        console.error("Error converting Content OS item:", err);
        return res.status(500).json({ success: false, message: "Server error converting item." });
    }
}

/**
 * Generate AI suggestions (Ideas, Hooks, Script Outlines, Captions).
 */
async function generateAiSuggestions(req, res) {
    try {
        const { prompt, mode = "idea", platform = "general", profileId } = req.body;
        let profile = null;
        if (profileId) {
            profile = await ContentBrandProfile.findOne({ _id: profileId, userId: req.user.id })
                .select('niche targetAudience categories businessObjective preferredLanguages voice brandedHashtags')
                .lean();
            if (!profile) return res.status(404).json({ success: false, code: 'PROFILE_NOT_FOUND', message: 'Brand profile not found.' });
        }
        const generated = await generateContent(mode, { ...req.body, prompt, platform, profile });
        return res.json({ success: true, ...generated, message: "AI-generated draft is ready for review." });
    } catch (err) {
        if (err instanceof ContentAiError) return res.status(err.status).json({ success: false, code: err.code, message: err.message, retryable: err.status >= 500 });
        console.error("Error generating content intelligence draft:", err);
        return res.status(502).json({ success: false, code: 'AI_PROVIDER_ERROR', message: "Content generation is temporarily unavailable.", retryable: true });
    }
}

/**
 * List project folders.
 */
async function listFolders(req, res) {
    try {
        const userId = req.user.id;
        const folders = await ContentFolderModel.find({ userId }).lean();
        return res.json({ success: true, count: folders.length, folders });
    } catch (err) {
        console.error("Error listing folders:", err);
        return res.status(500).json({ success: false, message: "Server error listing folders." });
    }
}

/**
 * Create project folder.
 */
async function createFolder(req, res) {
    try {
        const userId = req.user.id;
        const { name, color, description } = req.body;

        const folder = await ContentFolderModel.create({
            userId,
            name,
            color: color || "#4338CA",
            description: description || "",
        });

        return res.status(201).json({ success: true, folder, message: "Folder created successfully." });
    } catch (err) {
        console.error("Error creating folder:", err);
        return res.status(500).json({ success: false, message: "Server error creating folder." });
    }
}

/**
 * Delete project folder.
 */
async function deleteFolder(req, res) {
    try {
        const { id } = req.params;
        const folder = await ContentFolderModel.findById(id);
        if (!folder || folder.userId?.toString() !== req.user.id.toString()) {
            return res.status(404).json({ success: false, message: "Folder not found." });
        }

        await ContentFolderModel.findByIdAndDelete(id);
        await ContentOsModel.updateMany(
            { userId: req.user.id, folderId: id },
            { $set: { folderId: null } }
        );
        return res.json({ success: true, message: "Folder deleted successfully." });
    } catch (err) {
        console.error("Error deleting folder:", err);
        return res.status(500).json({ success: false, message: "Server error deleting folder." });
    }
}

/**
 * Export payload for external integrations (Notion, Google Docs, Canva, ChatGPT).
 */
async function exportToIntegration(req, res) {
    try {
        const { itemId, integration } = req.body;
        const item = await ContentOsModel.findById(itemId);

        if (!item || item.userId?.toString() !== req.user.id.toString()) {
            return res.status(404).json({ success: false, message: "Item not found." });
        }

        let exportPayload = {};
        if (integration === "notion") {
            exportPayload = {
                title: item.title,
                properties: {
                    Status: item.status,
                    Platform: item.platform,
                    Tags: item.tags,
                },
                contentBlocks: [
                    { type: "heading_2", text: "Hook" },
                    { type: "paragraph", text: item.scriptDetails?.hook || "" },
                    { type: "heading_2", text: "Script Body" },
                    { type: "paragraph", text: item.scriptDetails?.body || "" },
                    { type: "heading_2", text: "Call to Action" },
                    { type: "paragraph", text: item.scriptDetails?.cta || "" },
                ],
            };
        } else if (integration === "gdocs") {
            exportPayload = {
                documentTitle: `[Content OS] ${item.title}`,
                bodyText: `${item.title}\n\nHOOK:\n${item.scriptDetails?.hook || ""}\n\nBODY:\n${item.scriptDetails?.body || ""}\n\nCTA:\n${item.scriptDetails?.cta || ""}`,
            };
        } else if (integration === "canva") {
            exportPayload = {
                designName: item.title,
                dimensions: item.platform === "youtube" ? "1920x1080" : "1080x1920",
                textOverlays: [item.scriptDetails?.hook || item.title],
            };
        } else {
            exportPayload = {
                prompt: `Generate 5 viral video variations based on this hook:\n"${item.scriptDetails?.hook || item.title}"\nTarget Platform: ${item.platform}`,
            };
        }

        return res.json({
            success: true,
            integration,
            exportPayload,
            message: `Integration payload generated for ${integration}.`,
        });
    } catch (err) {
        console.error("Error exporting to integration:", err);
        return res.status(500).json({ success: false, message: "Server error exporting integration." });
    }
}

/**
 * Reschedule a Content OS item date & time.
 */
async function rescheduleItem(req, res) {
    try {
        const { id } = req.params;
        const { scheduledAt, status } = req.body;
        const userId = req.user.id;

        if (!scheduledAt) {
            return res.status(400).json({ success: false, message: "scheduledAt date is required for rescheduling." });
        }

        const existing = await ContentOsModel.findById(id);
        if (!existing || existing.userId?.toString() !== userId.toString()) {
            return res.status(404).json({ success: false, message: "Item not found." });
        }

        const updatedDate = new Date(scheduledAt);
        if (Number.isNaN(updatedDate.getTime())) {
            return res.status(400).json({ success: false, message: "Invalid scheduledAt date format." });
        }

        const newStatus = status || (existing.status === "idea" ? "scheduled" : existing.status);

        const updatedItem = await ContentOsModel.findByIdAndUpdate(
            id,
            { scheduledAt: updatedDate, status: newStatus },
            { new: true }
        );

        if (newStatus === "scheduled") {
            try {
                await syncScheduledContent({ userId, item: updatedItem, previousItem: existing });
            } catch (scheduleErr) {
                console.warn("Notice: ScheduledContent sync skipped:", scheduleErr.message);
            }
        } else {
            try {
                await syncScheduledContent({ userId, item: updatedItem, previousItem: existing });
            } catch (scheduleErr) {
                console.warn("Notice: ScheduledContent cancellation skipped:", scheduleErr.message);
            }
        }

        return res.json({ success: true, item: updatedItem, message: "Content item rescheduled successfully." });
    } catch (err) {
        console.error("Error rescheduling item:", err);
        return res.status(500).json({ success: false, message: "Server error rescheduling item." });
    }
}

/**
 * Update performance metrics for a Content OS item.
 */
async function updatePerformance(req, res) {
    try {
        const { id } = req.params;
        const { impressions, views, engagementRate, clicks, likes, shares } = req.body;
        const userId = req.user.id;

        const existing = await ContentOsModel.findById(id);
        if (!existing || existing.userId?.toString() !== userId.toString()) {
            return res.status(404).json({ success: false, message: "Item not found." });
        }

        const updateSet = {};
        if (impressions !== undefined) updateSet["performance.impressions"] = Number(impressions);
        if (views !== undefined) updateSet["performance.views"] = Number(views);
        if (engagementRate !== undefined) updateSet["performance.engagementRate"] = Number(engagementRate);
        if (clicks !== undefined) updateSet["performance.clicks"] = Number(clicks);
        if (likes !== undefined) updateSet["performance.likes"] = Number(likes);
        if (shares !== undefined) updateSet["performance.shares"] = Number(shares);

        const updatedItem = await ContentOsModel.findByIdAndUpdate(
            id,
            { $set: updateSet },
            { new: true }
        );

        return res.json({ success: true, item: updatedItem, message: "Performance metrics updated." });
    } catch (err) {
        console.error("Error updating performance metrics:", err);
        return res.status(500).json({ success: false, message: "Server error updating performance metrics." });
    }
}

/**
 * Add a collaboration comment to a Content OS item.
 */
async function addComment(req, res) {
    try {
        const { id } = req.params;
        const { text } = req.body;
        const userId = req.user.id;

        if (!text || typeof text !== "string" || !text.trim()) {
            return res.status(400).json({ success: false, message: "Comment text is required." });
        }

        const existing = await ContentOsModel.findById(id);
        if (!existing || existing.userId?.toString() !== userId.toString()) {
            return res.status(404).json({ success: false, message: "Item not found." });
        }

        const userDoc = await User.findById(userId).select("name email").lean();
        const userName = userDoc?.name || req.user?.email || "Creator";

        const newComment = {
            _id: new (require("mongoose").Types.ObjectId)(),
            userId,
            userName,
            text: text.trim(),
            createdAt: new Date(),
        };

        const updatedItem = await ContentOsModel.findByIdAndUpdate(
            id,
            { $push: { comments: newComment } },
            { new: true }
        );

        return res.status(201).json({ success: true, comment: newComment, item: updatedItem, message: "Comment added successfully." });
    } catch (err) {
        console.error("Error adding comment:", err);
        return res.status(500).json({ success: false, message: "Server error adding comment." });
    }
}

/**
 * Delete a collaboration comment from a Content OS item.
 */
async function deleteComment(req, res) {
    try {
        const { id, commentId } = req.params;
        const userId = req.user.id;

        const existing = await ContentOsModel.findById(id);
        if (!existing || existing.userId?.toString() !== userId.toString()) {
            return res.status(404).json({ success: false, message: "Item not found." });
        }

        const updatedItem = await ContentOsModel.findByIdAndUpdate(
            id,
            { $pull: { comments: { _id: commentId } } },
            { new: true }
        );

        return res.json({ success: true, item: updatedItem, message: "Comment deleted successfully." });
    } catch (err) {
        console.error("Error deleting comment:", err);
        return res.status(500).json({ success: false, message: "Server error deleting comment." });
    }
}

/**
 * Render Content Calendar standalone page (renders Content OS with defaultTab: 'calendar').
 */
async function renderCalendarPage(req, res) {
    req.query.tab = "calendar";
    return renderPage(req, res);
}

module.exports = {
    renderPage,
    renderCalendarPage,
    listItems,
    getItemById,
    createItem,
    updateItem,
    deleteItem,
    convertItem,
    rescheduleItem,
    updatePerformance,
    addComment,
    deleteComment,
    generateAiSuggestions,
    listFolders,
    createFolder,
    deleteFolder,
    exportToIntegration,
};
