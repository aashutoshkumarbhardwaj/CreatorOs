const express = require("express");
const { createCheckoutSession } = require("../controller/billing");
const {
  getBillingSummary,
  updateTaxInfo,
  selectPlanOrRecordPayment,
  downloadInvoicePdf,
} = require("../controller/billingPageController");
const { protect, preventContributorWrites } = require("../middleware/auth");
const { billingCheckoutLimiter } = require("../middleware/rateLimiters");
const { idempotencyMiddleware } = require("../middleware/idempotency");

const router = express.Router();

router.get("/summary", protect, getBillingSummary);
router.patch("/tax-info", protect, preventContributorWrites, updateTaxInfo);
router.post("/plan", protect, preventContributorWrites, billingCheckoutLimiter, selectPlanOrRecordPayment);
router.get("/invoices/:invoiceId/pdf", protect, downloadInvoicePdf);

/**
 * @swagger
 * /api/billing/checkout:
 *   post:
 *     summary: Create a Stripe checkout session
 *     description: Initializes a Stripe checkout session for the Pro tier.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Checkout session created successfully
 *       401:
 *         description: Unauthorized
 *       429:
 *         description: Too many requests
 */
router.post(
  "/checkout",
  protect,
  billingCheckoutLimiter,
  idempotencyMiddleware({ scopePrefix: "billing" }),
  createCheckoutSession,
);

module.exports = router;
