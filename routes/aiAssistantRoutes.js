const express = require("express");
const router = express.Router();
const { protect, preventContributorWrites } = require("../middleware/auth");
const { aiGenerationLimiter } = require("../middleware/rateLimiters");
const {
  validateChatRequest,
  validateToolRequest,
} = require("../middleware/aiAssistantValidator");
const {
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
} = require("../controller/aiAssistantController");

// Render Assistant Page
router.get("/", protect, renderAssistantView);

// Chat endpoints
router.post("/api/chat", protect, aiGenerationLimiter, validateChatRequest, sendMessage);
router.get("/api/chats", protect, getChats);
router.get("/api/chats/:id", protect, getChatById);
router.delete("/api/chats/:id", protect, deleteChat);

// AI Power Tool endpoints
router.post("/api/tools/seo", protect, validateToolRequest, runSeoTool);
router.post("/api/tools/predict", protect, validateToolRequest, runPredictorTool);
router.post("/api/tools/hashtags", protect, validateToolRequest, runHashtagTool);
router.get("/api/tools/insights", protect, runInsightsTool);

// Content OS Integration
router.post("/api/export-content-os", protect, exportToContentOs);
router.post("/api/tools/execute", protect, aiGenerationLimiter, executeAssistantTool);
router.get("/api/agent/status", protect, getAgentStatus);
router.get("/api/agent/tools", protect, getAgentTools);
router.get("/api/agent/executions", protect, getAssistantExecutions);
router.get("/api/agent/usage", protect, getAssistantUsage);
router.post("/api/agent/run", protect, preventContributorWrites, aiGenerationLimiter, runAssistantAgent);
router.post("/api/agent/approvals/:id", protect, preventContributorWrites, aiGenerationLimiter, resolveAssistantApproval);
router.post("/api/agent/tasks", protect, preventContributorWrites, aiGenerationLimiter, createAgentTask);
router.get("/api/agent/tasks", protect, listAgentTasks);
router.get("/api/agent/tasks/:id", protect, getAgentTask);
router.post("/api/agent/tasks/:id/cancel", protect, cancelAgentTask);
router.get("/api/agent/memory", protect, listAssistantMemory);
router.put("/api/agent/memory", protect, preventContributorWrites, aiGenerationLimiter, saveAssistantMemory);
router.delete("/api/agent/memory/:id", protect, preventContributorWrites, deleteAssistantMemory);

module.exports = router;
