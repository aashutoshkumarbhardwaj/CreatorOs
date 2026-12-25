const { body } = require('express-validator');
const { validateRequest } = require('./common');

const validateDmTrigger = validateRequest([
  body('keyword')
    .trim()
    .notEmpty()
    .withMessage('Keyword is required')
    .isLength({ max: 100 })
    .withMessage('Keyword cannot exceed 100 characters'),
  body('responseType')
    .optional()
    .trim()
    .isIn(['text', 'link', 'media'])
    .withMessage('Invalid response type'),
  body('matchType')
    .optional()
    .isIn(['exact', 'contains'])
    .withMessage('Match type must be exact or contains'),
  body('accountId')
    .optional()
    .isMongoId()
    .withMessage('Choose a valid connected account'),
  body('keywords')
    .optional()
    .isArray({ min: 1, max: 10 })
    .withMessage('Provide between 1 and 10 keywords'),
  body('keywords.*')
    .optional()
    .trim()
    .notEmpty()
    .isLength({ max: 100 }),
  body('responseText')
    .trim()
    .notEmpty()
    .withMessage('Response text is required')
    .isLength({ max: 1000 })
    .withMessage('Response text cannot exceed 1000 characters'),
  body('isActive')
    .optional()
    .isBoolean()
    .withMessage('isActive must be a boolean value'),
]);

module.exports = {
  validateDmTrigger,
};
