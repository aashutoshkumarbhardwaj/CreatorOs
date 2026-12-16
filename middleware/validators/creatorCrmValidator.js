const { body } = require('express-validator');
const { validateRequest, sanitizeNoSqlQuery } = require('./common');

const validateBrand = validateRequest([
  body('companyName')
    .trim()
    .notEmpty()
    .withMessage('Company name is required')
    .isLength({ max: 150 })
    .withMessage('Company name cannot exceed 150 characters')
    .escape(),
  body('contactEmail')
    .optional({ checkFalsy: true })
    .trim()
    .isEmail()
    .withMessage('A valid email address is required')
    .normalizeEmail(),
  body('contactPhone')
    .optional({ checkFalsy: true })
    .trim()
    .escape(),
  body('website')
    .optional({ checkFalsy: true })
    .trim()
    .isURL({ protocols: ['http', 'https'], require_protocol: true })
    .withMessage('Website must be a valid http or https URL'),
  body('status')
    .optional()
    .trim()
    .isIn(['lead', 'contacted', 'negotiating', 'partner', 'declined', 'all'])
    .withMessage('Invalid status value'),
  body('notes')
    .optional()
    .trim()
    .isLength({ max: 2000 })
    .withMessage('Notes cannot exceed 2000 characters')
    .escape(),
]);

const validateDeal = validateRequest([
  body('dealName')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Deal name is required')
    .isLength({ max: 200 })
    .withMessage('Deal name cannot exceed 200 characters')
    .escape(),
  body('companyName')
    .optional()
    .trim()
    .escape(),
  body('stage')
    .optional()
    .trim()
    .isIn(['lead', 'qualified', 'contacted', 'meeting_scheduled', 'proposal_sent', 'negotiation', 'closed_won', 'closed_lost', 'outreach', 'contract'])
    .withMessage('Invalid deal stage'),
  body('amount')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Amount must be a non-negative number'),
  body('currency')
    .optional()
    .isIn(['INR', 'USD', 'EUR', 'GBP', 'AUD', 'CAD'])
    .withMessage('Unsupported deal currency'),
  body('pipelineType')
    .optional()
    .isIn(['agency', 'sponsorship', 'freelance', 'collaboration', 'general'])
    .withMessage('Invalid deal pipeline'),
  body('contactId').optional({ nullable: true, checkFalsy: true }).isMongoId().withMessage('Invalid contact'),
  body('expectedCloseDate').optional({ nullable: true, checkFalsy: true }).isISO8601().withMessage('Invalid expected close date'),
  body('priority').optional().isIn(['low', 'medium', 'high', 'urgent']).withMessage('Invalid deal priority'),
  body('lostReason').optional().trim().isLength({ max: 500 }),
  body('category')
    .optional()
    .trim()
    .escape(),
  body('contactEmail')
    .optional({ checkFalsy: true })
    .trim()
    .isEmail()
    .withMessage('Valid contact email is required'),
]);

const validateInvoice = validateRequest([
  body('invoiceName')
    .optional()
    .trim()
    .isLength({ max: 200 })
    .escape(),
  body('invoiceNumber')
    .optional()
    .trim()
    .isLength({ max: 50 })
    .escape(),
  body('amount')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Amount must be a non-negative number'),
  body('currency')
    .optional()
    .isIn(['INR', 'USD', 'EUR', 'GBP', 'AUD', 'CAD'])
    .withMessage('Unsupported invoice currency'),
  body('status')
    .optional()
    .trim()
    .isIn(['draft', 'sent', 'pending', 'overdue', 'cancelled'])
    .withMessage('Invalid invoice status'),
  body('dueDate')
    .optional({ checkFalsy: true })
    .isISO8601()
    .withMessage('Invalid due date format'),
]);

const validateMediaKit = validateRequest([
  body('displayName')
    .optional()
    .trim()
    .isLength({ max: 100 })
    .escape(),
  body('bio')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .escape(),
]);

const validateContact = validateRequest([
  body('name').optional().trim().notEmpty().withMessage('Contact name cannot be empty').isLength({ max: 150 }).withMessage('Contact name cannot exceed 150 characters'),
  body('email').optional({ checkFalsy: true }).trim().isEmail().withMessage('A valid email address is required').normalizeEmail(),
  body('companyId').optional({ nullable: true, checkFalsy: true }).isMongoId().withMessage('Invalid company'),
  body('profileImageUrl').optional({ checkFalsy: true }).trim().isURL({ protocols: ['http', 'https'], require_protocol: true }).withMessage('Profile image must be an http or https URL'),
  body('website').optional({ checkFalsy: true }).trim().isURL({ protocols: ['http', 'https'], require_protocol: true }).withMessage('Website must be an http or https URL'),
  body('phone').optional().trim().isLength({ max: 40 }),
  body('jobTitle').optional().trim().isLength({ max: 120 }),
  body('industry').optional().trim().isLength({ max: 100 }),
  body('niche').optional().trim().isLength({ max: 100 }),
  body('leadSource').optional().trim().isLength({ max: 120 }),
  body('notes').optional().trim().isLength({ max: 5000 }),
  body('tags').optional().isArray({ max: 20 }).withMessage('Use up to 20 tags'),
  body('tags.*').optional().trim().isLength({ min: 1, max: 40 }).withMessage('Each tag must be 1 to 40 characters'),
  body('socialProfiles').optional().isObject(),
  body('socialProfiles.*').optional({ checkFalsy: true }).trim().isURL({ protocols: ['http', 'https'], require_protocol: true }).withMessage('Social profiles must be http or https URLs'),
  body('customFields').optional().isArray({ max: 20 }).withMessage('Use up to 20 custom fields'),
  body('customFields.*.key').optional().trim().notEmpty().isLength({ max: 60 }),
  body('customFields.*.value').optional().trim().isLength({ max: 500 }),
  body('consent').optional().isObject(),
  body('consent.status').optional().isIn(['unknown', 'pending', 'consented', 'withdrawn']).withMessage('Invalid consent state'),
  body('consent.source').optional().trim().isLength({ max: 120 }),
]);

const validateContactActivity = validateRequest([
  body('type').optional().isIn(['email', 'call', 'meeting', 'note', 'message']),
  body('summary').trim().notEmpty().withMessage('Activity summary is required').isLength({ max: 2000 }),
]);

const validateInvoicePayment = validateRequest([
  body('amount').isFloat({ min: 0.01, max: 100000000000 }).withMessage('Payment must be greater than zero and within the supported limit'),
  body('recordedAt').optional().isISO8601().withMessage('Payment date must be a valid date'),
  body('method').optional().isIn(['manual', 'upi', 'bank_transfer', 'cash', 'cheque', 'other']).withMessage('Unsupported payment method'),
  body('note').optional().trim().isLength({ max: 500 }).withMessage('Payment note cannot exceed 500 characters'),
]);

const validateCrmQuery = sanitizeNoSqlQuery(['q', 'stage', 'category', 'status']);

module.exports = {
  validateBrand,
  validateDeal,
  validateInvoice,
  validateMediaKit,
  validateContact,
  validateContactActivity,
  validateInvoicePayment,
  validateCrmQuery,
};
