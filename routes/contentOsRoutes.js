const express = require('express');
const router = express.Router();

const {
    renderPage,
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
} = require('../controller/contentOsController');

const {
    contentOsItemValidator,
    contentOsFolderValidator,
    contentOsAiValidator,
} = require('../middleware/validators');

const { sanitizeNoSqlQuery } = require('../middleware/validators/common');

const { aiGenerationLimiter } = require('../middleware/rateLimiters');
const profiles = require('../controller/contentBrandProfileController');
const {
    contentBrandProfileCreateValidator,
    contentBrandProfileUpdateValidator,
    contentBrandFeedbackValidator,
} = require('../middleware/validators');

/**
 * @swagger
 * /services/content-os:
 *   get:
 *     summary: Render Content OS main workspace
 */
router.get('/', renderPage);

// API Endpoints for Content OS Items
router.get('/api/items', sanitizeNoSqlQuery(), listItems);
router.post('/api/items', contentOsItemValidator, createItem);
router.get('/api/items/:id', getItemById);
router.put('/api/items/:id', updateItem);
router.delete('/api/items/:id', deleteItem);
router.post('/api/items/:id/convert', convertItem);
router.put('/api/items/:id/reschedule', rescheduleItem);
router.put('/api/items/:id/performance', updatePerformance);
router.post('/api/items/:id/comments', addComment);
router.delete('/api/items/:id/comments/:commentId', deleteComment);

// AI Suggestions & Content Brainstorming
router.post('/api/ai/generate', aiGenerationLimiter, contentOsAiValidator, generateAiSuggestions);

// Persistent, creator-owned brand voice profiles used by the Content Studio.
router.get('/api/brand-profiles', profiles.listProfiles);
router.post('/api/brand-profiles', contentBrandProfileCreateValidator, profiles.createProfile);
router.put('/api/brand-profiles/:id', contentBrandProfileUpdateValidator, profiles.updateProfile);
router.delete('/api/brand-profiles/:id', profiles.deleteProfile);
router.post('/api/brand-profiles/:id/feedback', contentBrandFeedbackValidator, profiles.recordFeedback);

// Folders Management
router.get('/api/folders', listFolders);
router.post('/api/folders', contentOsFolderValidator, createFolder);
router.delete('/api/folders/:id', deleteFolder);

// External Integrations Sync
router.post('/api/integrations/export', exportToIntegration);

module.exports = router;
