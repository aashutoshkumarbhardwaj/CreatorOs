const express = require("express");
const dns = require("dns").promises;
const User = require("../model/user");
const { protect } = require("../middleware/auth");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

/**
 * @swagger
 * /api/domain/verify:
 *   post:
 *     summary: Verify custom domain
 *     description: Checks DNS records (CNAME) to verify ownership of a custom domain.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               domain:
 *                 type: string
 *     responses:
 *       200:
 *         description: Domain verified
 *       400:
 *         description: Domain verification failed
 */
router.post("/verify", protect, asyncHandler(async (req, res) => {
    const { domain } = req.body;
    
    if (!domain) {
        return res.status(400).json({ success: false, message: "Domain is required" });
    }

    try {
        // Look up CNAME records for the domain
        const records = await dns.resolveCname(domain);
        
        // Mock verification: check if it points to our generic app domain
        // Or if in mock mode, just accept it
        const mockVerification = process.env.NODE_ENV !== "production" && process.env.MOCK_DOMAIN_VERIFICATION === "true";
        const isVerified =
            records.some(
                (record) =>
                    String(record).trim().toLowerCase().replace(/\.+$/, "") ===
                    "cname.creatoros.com"
            ) || mockVerification;

        if (isVerified) {
            const userId = req.user.id || req.user._id;
            await User.findByIdAndUpdate(userId, { customDomain: domain, domainVerified: true });
            return res.json({ success: true, message: "Domain verified successfully" });
        } else {
            return res.status(400).json({ success: false, message: "Domain DNS records are not pointing correctly" });
        }
    } catch (error) {
        // Tests may opt into mock verification explicitly; deployments must resolve DNS.
        if (process.env.NODE_ENV !== "production" && process.env.MOCK_DOMAIN_VERIFICATION === "true") {
            const userId = req.user.id || req.user._id;
            await User.findByIdAndUpdate(userId, { customDomain: domain, domainVerified: true });
            return res.json({ success: true, message: "Domain verified successfully (mock)" });
        }
        return res.status(400).json({ success: false, message: "Failed to resolve domain" });
    }
}));

module.exports = router;
