const jwt = require("jsonwebtoken");
const connectDB = require("../connect");
const { wantsHtml } = require("../utils/requestType");
const { isEmailTransportConfigured } = require("../utils/email");
const { performance } = require("node:perf_hooks");

// Short-lived in-memory user verification cache (15s TTL) to avoid redundant
// MongoDB Atlas round-trips across rapid workspace navigations and API bursts.
const AUTH_CACHE_TTL_MS = 15 * 1000;
const AUTH_CACHE_MAX = 500;
const authUserCache = new Map();

function getCachedAuthUser(cacheKey) {
    if (process.env.NODE_ENV === "test") return null;
    const entry = authUserCache.get(cacheKey);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
        authUserCache.delete(cacheKey);
        return null;
    }
    return entry.user;
}

function setCachedAuthUser(cacheKey, user) {
    if (process.env.NODE_ENV === "test" || !user) return;
    if (authUserCache.size >= AUTH_CACHE_MAX) {
        const oldestKey = authUserCache.keys().next().value;
        if (oldestKey) authUserCache.delete(oldestKey);
    }
    authUserCache.set(cacheKey, { user, expiresAt: Date.now() + AUTH_CACHE_TTL_MS });
}

function invalidateAuthUserCache(userId) {
    if (!userId) {
        authUserCache.clear();
        return;
    }
    const prefix = `${String(userId)}:`;
    for (const key of authUserCache.keys()) {
        if (key.startsWith(prefix)) authUserCache.delete(key);
    }
}

/**
 * @function protect
 * @description Middleware to ensure the request is authenticated via a valid JWT token.
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * @returns {Promise<void>|void}
 */
const protect = async (req, res, next) => {
    const startedAt = performance.now();
    // Private HTML/bootstrap data must never become a shared CDN response.
    res.setHeader?.("Cache-Control", "private, no-store");
    try {
        const authHeader = req.headers.authorization || "";
        const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
        const token = req.cookies.token || bearerToken;

        if (!token) {
            // Mock identities are for explicit local mock-database development
            // only. A missing signing secret must fail closed in every other
            // environment; it must never grant a shared synthetic identity.
            if (process.env.NODE_ENV !== "production" && process.env.USE_MOCK_DB === "true") {
                req.user = { id: "60d5ecb8b5c9c62b3c7b3999", name: "Mock Creator", email: "mock@creator.os" };
                return next();
            }
            if (wantsHtml(req)) return res.redirect("/login");
            return res.status(401).json({
                success: false,
                message: "Authentication required",
                error: "Authentication required",
            });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        await connectDB();

        if (decoded.role === "guest_contributor") {
            const ContributorSession = require("../model/contributorSession");
            const session = await ContributorSession.findOne({ contributorId: decoded.id });

            if (!session) {
                if (wantsHtml(req)) return res.redirect("/login");
                return res.status(401).json({
                    success: false,
                    message: "Invalid session",
                    error: "Invalid session",
                });
            }
        } else {
            const cacheKey = `${decoded.id || ""}:${decoded.email || ""}`;
            let user = getCachedAuthUser(cacheKey);
            if (!user) {
                const User = require("../model/user");
                user = await User.findOne({ email: decoded.email },
                    "name email alias bio avatar twoFactorEnabled preferences passwordChangedAt updatedAt createdAt subscription scheduledDeletionAt deletionConfirmed isVerified authProvider",
                    { lean: true });
                if (user) setCachedAuthUser(cacheKey, user);
            }

            if (!user) {
                if (wantsHtml(req)) return res.redirect("/login");
                return res.status(401).json({
                    success: false,
                    message: "User not found",
                    error: "User not found",
                });
            }

            // Check if password was changed after token was issued
            if (user.passwordChangedAt && decoded.iat) {
                const passwordChangedAt = Math.floor(
                    new Date(user.passwordChangedAt).getTime() / 1000
                );
                if (passwordChangedAt > decoded.iat) {
                    if (wantsHtml(req)) return res.redirect("/login");
                    return res.status(401).json({
                        success: false,
                        message: "Password recently changed. Please log in again.",
                        error: "Password recently changed. Please log in again.",
                    });
                }
            }

            const isProduction = process.env.NODE_ENV === "production";
            const isMock = process.env.USE_MOCK_DB === "true";
            if (isProduction && !isMock && !user.isVerified && user.authProvider !== 'google' && isEmailTransportConfigured()) {
                const query = new URLSearchParams({
                    email: decoded.email,
                    delivery: isEmailTransportConfigured() ? 'configured' : 'unavailable',
                });

                return res.status(403).redirect(`/resend-verification?${query.toString()}`);
            }
            // Reuse this request's verified account only when both identifiers
            // agree. Never substitute an account that recycled the same email.
            if (user._id && String(user._id) === decoded.id) req.verifiedAccount = user;
        }

        req.user = decoded;
        res.locals?.recordServerTiming?.("auth", performance.now() - startedAt);
        next();
    } catch (error) {
        if (wantsHtml(req)) return res.redirect("/login");
        return res.status(401).json({
            success: false,
            message: "Invalid or expired token",
            error: "Invalid or expired token",
        });
    }
};

/**
 * @function requireRole
 * @description Role-based access control middleware allowing only specified roles.
 * @param {...string} allowedRoles - Permitted role names (e.g., "admin", "creator")
 */
const requireRole = (...allowedRoles) => {
    const allowed = new Set(allowedRoles.flat().filter(Boolean));
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
                error: "Authentication required",
            });
        }
        const role = req.user.role || "creator";
        if (!allowed.has(role)) {
            return res.status(403).json({
                success: false,
                message: "Insufficient permissions",
                error: "Insufficient permissions",
            });
        }
        return next();
    };
};

/**
 * @function requireAdmin
 * @description Middleware to ensure the authenticated user has administrative privileges.
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * @returns {Promise<void>|void}
 */
const requireAdmin = (req, res, next) => {
    if (!req.user || req.user.role !== "admin") {
        return res.status(403).json({
            success: false,
            message: "Admin access required",
            error: "Admin access required",
        });
    }

    return next();
};

/**
 * @function preventContributorWrites
 * @description Middleware to restrict contributor accounts from performing write operations.
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * @returns {Promise<void>|void}
 */
const preventContributorWrites = (req, res, next) => {
    if (!req.user || req.user.role === "contributor" || req.user.role === "guest_contributor") {
        return res.status(403).json({
            success: false,
            message: "Contributor accounts do not have permission to modify data.",
            error: "Contributor accounts do not have permission to modify data.",
        });
    }

    return next();
};

/**
 * @function redirectIfAuthenticated
 * @description Middleware for landing page to redirect already-authenticated users to /dashboard.
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 */
const redirectIfAuthenticated = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization || "";
        const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
        const token = req.cookies.token || bearerToken;

        if (!token) {
            return next();
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        await connectDB();

        if (decoded.role === "guest_contributor") {
            const ContributorSession = require("../model/contributorSession");
            const session = await ContributorSession.findOne({ contributorId: decoded.id });

            if (!session) {
                return next();
            }
        } else {
            const User = require("../model/user");
            const user = await User.findOne({ email: decoded.email });

            if (!user) {
                return next();
            }

            if (user.passwordChangedAt && decoded.iat) {
                const passwordChangedAt = Math.floor(
                    new Date(user.passwordChangedAt).getTime() / 1000
                );
                if (passwordChangedAt > decoded.iat) {
                    return next();
                }
            }

            const isProduction = process.env.NODE_ENV === "production";
            if (isProduction && !user.isVerified && user.authProvider !== 'google' && isEmailTransportConfigured()) {
                return next();
            }
        }

        return res.redirect("/dashboard");
    } catch (error) {
        return next();
    }
};


module.exports = {
    protect,
    requireRole,
    requireAdmin,
    preventContributorWrites,
    redirectIfAuthenticated,
    invalidateAuthUserCache,
};
