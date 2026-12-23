// Compatibility exports for integrations that imported the original controller.
// HTTP routes and validation now live in the Smart Bio 2.0 implementation.
const controller = require('./smartBioController');
const { validateHandle, RESERVED_HANDLES } = require('../utils/smartBioValidation');

module.exports = {
  renderBioEditor: controller.editor,
  saveBioProfile: controller.legacySave,
  checkHandleAvailability: controller.availability,
  renderPublicBioProfile: controller.publicPage,
  trackLinkClick: (req, res) =>
    res.status(410).json({ success: false, message: 'Use published tracked redirect links.' }),
  validateHandle,
  RESERVED_HANDLES,
};