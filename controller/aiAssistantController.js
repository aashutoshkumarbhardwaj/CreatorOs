const { v4: uuidv4 } = require("crypto");
const asyncHandler = require("../utils/asyncHandler");
const mongoose = require("mongoose");
const services = require("../services.config");
const AssistantChat = require("../model/assistantChat");
const ContentOs = require("../model/contentOs");
const { executeTool, discoverTools, resolveToolApproval } = require("../services/assistantToolRegistry");
const { getStatus: getAiStatus } = require("../services/aiGateway");
const { runAgent } = require("../services/agentHarness");
const { AssistantExecution } = require("../model/assistantExecution");
const AssistantTask = require("../model/assistantTask");
const AssistantUsageCounter = require("../model/assistantUsageCounter");
const assistantTaskQueue = require("../services/assistantTaskQueue");
const assistantMemory = require("../services/assistantMemoryService");
const {
  generateConversationalResponse,
  analyzeContentSeo,
  predictContentPerformance,
  generateHashtagMatrix,
  generateCreatorInsights,
} = require("../services/aiAssistantService");

/**
 * GET /services/ai-assistant
 * Renders the AI Creator Assistant dashboard view.
 */
const renderAssistantView = asyncHandler(async (req, res) => {
  const userId = req.user?.id || req.user?._id;
  let chats = [];

  if (userId) {
    chats = await AssistantChat.find({ userId })
      .select("title platform tone length updatedAt")
      .sort({ updatedAt: -1 })
      .limit(20)
      .lean();
  }

  const initialInsights = generateCreatorInsights({
    niche: req.user?.bio || "Digital Creator",
  });

  res.render("ai-assistant", {
    title: "🤖 AI Creator Assistant - CreatorOS",
    activeNav: "ai-assistant",
    user: req.user || { name: "Creator" },
    services,
    chats,
    initialInsights,
    csrfToken: req.csrfToken ? req.csrfToken() : "",
  });
});

/**
 * POST /api/ai-assistant/chat
 * Handles multi-turn chat messages with AI & updates AssistantChat session.
 */
const sendMessage = asyncHandler(async (req, res) => {
  const userId = req.user?.id || req.user?._id;
  const { prompt, platform, tone, length, chatId } = req.validatedBody || req.body;

  let chatDoc = null;
  if (chatId) {
    chatDoc = await AssistantChat.findOne({ _id: chatId, userId });
  }

  if (!chatDoc) {
    const titleSnippet = prompt.slice(0, 40) + (prompt.length > 40 ? "..." : "");
    chatDoc = new AssistantChat({
      userId,
      title: titleSnippet,
      platform: platform || "general",
      tone: tone || "energetic",
      length: length || "medium",
      messages: [],
    });
  }

  // User message
  const userMessageId = `msg_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
  chatDoc.messages.push({
    messageId: userMessageId,
    role: "user",
    content: prompt,
    createdAt: new Date(),
  });

  // Generate AI Response
  const aiResult = await generateConversationalResponse({
    prompt,
    platform: chatDoc.platform,
    tone: chatDoc.tone,
    length: length || chatDoc.length || "medium",
    history: chatDoc.messages,
    actorId: String(userId),
  });

  // Assistant message
  const assistantMessageId = `msg_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
  const assistantMsg = {
    messageId: assistantMessageId,
    role: "assistant",
    content: aiResult.content,
    structuredData: {
      suggestions: aiResult.suggestions,
      seoScore: aiResult.seoScore,
      viralityScore: aiResult.viralityScore,
      keywords: aiResult.keywords,
      hashtags: aiResult.hashtags,
      ctas: aiResult.ctas,
    },
    createdAt: new Date(),
  };

  chatDoc.messages.push(assistantMsg);
  await chatDoc.save();

  return res.json({
    success: true,
    data: {
      chatId: chatDoc._id,
      title: chatDoc.title,
      message: assistantMsg,
    },
  });
});

/**
 * GET /api/ai-assistant/chats
 * Retrieves all chat threads for the current user.
 */
const getChats = asyncHandler(async (req, res) => {
  const userId = req.user?.id || req.user?._id;
  const chats = await AssistantChat.find({ userId })
    .select("title platform tone length updatedAt")
    .sort({ updatedAt: -1 })
    .lean();

  return res.json({ success: true, data: chats });
});

/**
 * GET /api/ai-assistant/chats/:id
 * Retrieves a specific chat thread.
 */
const getChatById = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id))
    return res.status(400).json({ success: false, message: "Invalid chat ID" });
  const userId = req.user?.id || req.user?._id;
  const chat = await AssistantChat.findOne({ _id: req.params.id, userId }).lean();

  if (!chat) {
    return res.status(404).json({ success: false, message: "Chat thread not found" });
  }

  return res.json({ success: true, data: chat });
});

/**
 * DELETE /api/ai-assistant/chats/:id
 * Deletes a chat thread.
 */
const deleteChat = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id))
    return res.status(400).json({ success: false, message: "Invalid chat ID" });
  const userId = req.user?.id || req.user?._id;
  const result = await AssistantChat.deleteOne({ _id: req.params.id, userId });

  if (result.deletedCount === 0) {
    return res.status(404).json({ success: false, message: "Chat thread not found" });
  }

  return res.json({ success: true, message: "Chat thread deleted successfully" });
});

/**
 * POST /api/ai-assistant/tools/seo
 */
const runSeoTool = asyncHandler(async (req, res) => {
  const { text, platform } = req.validatedBody || req.body;
  const analysis = analyzeContentSeo(text, platform);
  return res.json({ success: true, data: analysis });
});

/**
 * POST /api/ai-assistant/tools/predict
 */
const runPredictorTool = asyncHandler(async (req, res) => {
  const { text, platform } = req.validatedBody || req.body;
  const prediction = predictContentPerformance(text, platform);
  return res.json({ success: true, data: prediction });
});

/**
 * POST /api/ai-assistant/tools/hashtags
 */
const runHashtagTool = asyncHandler(async (req, res) => {
  const { text, platform } = req.validatedBody || req.body;
  const matrix = generateHashtagMatrix(text, platform);
  return res.json({ success: true, data: matrix });
});

/**
 * GET /api/ai-assistant/tools/insights
 */
const runInsightsTool = asyncHandler(async (req, res) => {
  const insights = generateCreatorInsights({ niche: req.user?.bio || "Digital Creator" });
  return res.json({ success: true, data: insights });
});

/**
 * POST /api/ai-assistant/export-content-os
 * Exports an AI assistant recommendation directly into Content OS.
 */
const exportToContentOs = asyncHandler(async (req, res) => {
  const userId = req.user?.id || req.user?._id;
  const { title, description, platform, type } = req.body;

  if (!title) {
    return res.status(400).json({ success: false, message: "Title is required to save to Content OS" });
  }

  const newContentItem = new ContentOs({
    userId,
    title: title.slice(0, 100),
    description: description || "",
    type: type || "idea",
    status: "idea",
    platform: platform || "general",
    priority: "medium",
  });

  await newContentItem.save();

  return res.json({
    success: true,
    message: "Successfully exported to Content OS!",
    data: newContentItem,
  });
});

/** POST /api/ai-assistant/tools/execute — invoke one validated CreatorOS action. */
const executeAssistantTool = asyncHandler(async (req, res) => {
  const { tool, input } = req.body || {};
  const result = await executeTool(tool, input, {
    id: req.user?.id || req.user?._id,
    role: req.user?.role,
    workspaceId: req.user?.workspaceId,
  });
  return res.json({ success: true, data: result });
});

const getAgentStatus = asyncHandler(async (_req, res) => res.json({ success: true, data: getAiStatus() }));
const getAgentTools = asyncHandler(async (_req, res) => res.json({ success: true, data: discoverTools() }));

const runAssistantAgent = asyncHandler(async (req, res) => {
  const { prompt, chatId, context } = req.body || {};
  const result = await runAgent({ actor: { id: String(req.user?.id || req.user?._id), role: req.user?.role, workspaceId: req.user?.workspaceId }, prompt, chatId, context });
  return res.json({ success: true, data: result });
});

const resolveAssistantApproval = asyncHandler(async (req, res) => {
  const result = await resolveToolApproval(req.params.id, { id: String(req.user?.id || req.user?._id), role: req.user?.role, workspaceId: req.user?.workspaceId }, req.body?.decision);
  return res.json({ success: true, data: result });
});

const getAssistantExecutions = asyncHandler(async (req, res) => {
  const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
  const rows = await AssistantExecution.find({ actorId: req.user?.id || req.user?._id }).select('tool risk status durationMs errorCode createdAt').sort({ createdAt: -1 }).limit(limit).lean();
  return res.json({ success: true, data: rows });
});

const getAssistantUsage = asyncHandler(async (req, res) => {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const actorId = new mongoose.Types.ObjectId(String(req.user?.id || req.user?._id));
  const sinceDay = since.toISOString().slice(0, 10);
  const [usage, dailyRows] = await Promise.all([AssistantExecution.aggregate([
    { $match: { actorId, tool: 'model_completion', createdAt: { $gte: since } } },
    { $group: { _id: { provider: '$provider', model: '$model' }, calls: { $sum: 1 }, inputTokens: { $sum: '$inputTokens' }, outputTokens: { $sum: '$outputTokens' }, failures: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } } } },
  ]), AssistantUsageCounter.aggregate([
    { $match: { actorId, day: { $gte: sinceDay } } },
    { $group: { _id: null, calls: { $sum: '$calls' }, inputTokens: { $sum: '$inputTokens' }, outputTokens: { $sum: '$outputTokens' } } },
  ])]);
  return res.json({ success: true, data: { period: '30d', currencyCost: null, costNote: 'Provider cost cannot be calculated until rate cards are configured.', usage, totals: dailyRows[0] || { calls: 0, inputTokens: 0, outputTokens: 0 } } });
});

const createAgentTask = asyncHandler(async (req, res) => {
  const { prompt, chatId, context = {} } = req.body || {};
  const actorId = String(req.user?.id || req.user?._id);
  if (req.user?.workspaceId && String(req.user.workspaceId) !== actorId) return res.status(403).json({ success: false, message: 'This workspace is not available to the current account.' });
  if (typeof prompt !== 'string' || prompt.trim().length < 2 || prompt.length > 4000) return res.status(400).json({ success: false, message: 'Enter a request between 2 and 4,000 characters.' });
  if (chatId && !mongoose.Types.ObjectId.isValid(chatId)) return res.status(400).json({ success: false, message: 'Invalid conversation ID.' });
  const aiStatus = getAiStatus();
  if (!aiStatus.providerConfigured) return res.status(503).json({ success: false, message: 'Configure an AI provider before queueing agent work.', code: 'AI_PROVIDER_UNAVAILABLE' });
  if (!aiStatus.modelConfigured) return res.status(503).json({ success: false, message: 'Set CREATOROS_AI_MODEL before queueing agent work.', code: 'AI_MODEL_REQUIRED' });
  const task = await AssistantTask.create({ actorId, actorRole: req.user?.role || 'creator', prompt: prompt.trim(), chatId: chatId || null, context: { service: String(context.service || '').slice(0, 80), route: String(context.route || '').slice(0, 250), accountId: String(context.accountId || '').slice(0, 100), recordId: String(context.recordId || '').slice(0, 100) } });
  try { await assistantTaskQueue.enqueue(task); }
  catch (error) { await AssistantTask.deleteOne({ _id: task._id, actorId: task.actorId }); throw error; }
  return res.status(202).json({ success: true, data: { taskId: String(task._id), status: 'queued', progress: 0 } });
});

const getAgentTask = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid task ID.' });
  const task = await AssistantTask.findOne({ _id: req.params.id, actorId: req.user?.id || req.user?._id }).select('+prompt').lean();
  if (!task) return res.status(404).json({ success: false, message: 'Assistant task not found.' });
  const job = await assistantTaskQueue.getJobState(task._id).catch(() => null);
  return res.json({ success: true, data: { id: String(task._id), prompt: task.prompt, status: task.status, progress: job?.progress || task.progress, result: task.result, errorCode: task.errorCode, createdAt: task.createdAt, updatedAt: task.updatedAt } });
});

const listAgentTasks = asyncHandler(async (req, res) => {
  const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
  const rows = await AssistantTask.find({ actorId: req.user?.id || req.user?._id }).select('+prompt status progress result errorCode createdAt updatedAt completedAt').sort({ createdAt: -1 }).limit(limit).lean();
  return res.json({ success: true, data: rows.map(task => ({ id: String(task._id), prompt: task.prompt, status: task.status, progress: task.progress, result: task.result, errorCode: task.errorCode, createdAt: task.createdAt, completedAt: task.completedAt })) });
});

const cancelAgentTask = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid task ID.' });
  const task = await AssistantTask.findOne({ _id: req.params.id, actorId: req.user?.id || req.user?._id });
  if (!task) return res.status(404).json({ success: false, message: 'Assistant task not found.' });
  if (['completed', 'failed', 'cancelled'].includes(task.status)) return res.status(409).json({ success: false, message: `Task is already ${task.status}.` });
  const removed = await assistantTaskQueue.cancel(task._id).catch(() => false);
  task.status = removed ? 'cancelled' : 'cancel_requested'; task.cancelRequestedAt = new Date();
  if (removed) task.completedAt = new Date();
  await task.save();
  return res.json({ success: true, data: { id: String(task._id), status: task.status } });
});

const listAssistantMemory = asyncHandler(async (req, res) => res.json({ success: true, data: await assistantMemory.list(req.user?.id || req.user?._id) }));
const saveAssistantMemory = asyncHandler(async (req, res) => res.status(200).json({ success: true, data: await assistantMemory.save(req.user?.id || req.user?._id, req.body || {}) }));
const deleteAssistantMemory = asyncHandler(async (req, res) => res.json({ success: true, data: await assistantMemory.remove(req.user?.id || req.user?._id, req.params.id) }));

module.exports = {
  renderAssistantView,
  sendMessage,
  getChats,
  getChatById,
  deleteChat,
  runSeoTool,
  runPredictorTool,
  runHashtagTool,
  runInsightsTool,
  exportToContentOs,
  executeAssistantTool,
  getAgentStatus,
  getAgentTools,
  runAssistantAgent,
  resolveAssistantApproval,
  getAssistantExecutions,
  getAssistantUsage,
  createAgentTask,
  getAgentTask,
  listAgentTasks,
  cancelAgentTask,
  listAssistantMemory,
  saveAssistantMemory,
  deleteAssistantMemory,
};
