const { ipKeyGenerator, rateLimit: expressRateLimit } = require('express-rate-limit');
const { wantsHtml } = require('../utils/requestType');
const { buildShortenerViewModel } = require('../utils/viewModels');
const { getInstagramLookupCooldownSeconds } = require('../utils/instagramCooldown');

// On Vercel, Express uses trust proxy + X-Forwarded-For for req.ip, while the edge
// also forwards the standard RFC 7239 Forwarded header. Disable only the noisy
// forwardedHeader validation check without weakening IP-based rate limiting.
const rateLimit = (options) => expressRateLimit({
    ...options,
    validate: { forwardedHeader: false, ...(options.validate || {}) },
});

function createMongoStore(expireTimeMs) {
    if (!shouldUseMongoStore()) return undefined;
    const { SharedMongoRateLimitStore } = require('../utils/mongoRateLimitStore');
    return new SharedMongoRateLimitStore(expireTimeMs);
}

function shouldUseMongoStore() {
    const uri = process.env.MONGODB_URI;
    if (!uri) return false;
    if (uri.includes("<user_name>") || uri.includes("<password>") || uri.includes("7udof89w.mongodb.net")) return false;
    return process.env.USE_MOCK_DB !== 'true';
}

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => ipKeyGenerator(req.ip),
    store: createMongoStore(15 * 60 * 1000),
    handler: (req, res) => {
        const message = 'Too many login attempts. Please try again in 15 minutes.';
        if (wantsHtml(req)) {
            return res.status(429).render('login', {
                error: message,
                googleAuthConfigured: Boolean(process.env.GOOGLE_CLIENT_ID)
            });
        }
        return res.status(429).json({ success: false, message, error: message });
    }
});

const loginLimiter = authLimiter;

const uploadLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 10,
    keyGenerator: (req) => `upload:${keyByUserOrIp(req)}`,
    store: createMongoStore(60 * 60 * 1000),
    handler: (req, res) => {
        const message = 'Upload limit reached, please try again later.';
        return res.status(429).json({ success: false, message, error: message });
    }
});

const urlShortenerPageLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 30,
    keyGenerator: (req) => `shortener-page:${keyByUserOrIp(req)}`,
    store: createMongoStore(60 * 60 * 1000),
    handler: (req, res) => {
        const message = 'Too many URLs generated, please try again later.';
        return res.status(429).render('home', buildShortenerViewModel(req, null, message));
    }
});

const urlShortenerApiLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 30,
    keyGenerator: (req) => `shortener-api:${keyByUserOrIp(req)}`,
    store: createMongoStore(60 * 60 * 1000),
    handler: (req, res) => {
        const message = 'Too many URLs generated, please try again later.';
        return res.status(429).json({ success: false, message, error: message });
    }
});

const signupLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 5,
    standardHeaders: true,
    legacyHeaders: true,
    keyGenerator: (req) => ipKeyGenerator(req.ip),
    store: createMongoStore(60 * 60 * 1000),
    handler: (req, res) => {
        const message = 'Too many accounts created from this IP, please try again later.';
        if (wantsHtml(req)) {
            return res.status(429).render('signup', { error: message });
        }
        return res.status(429).json({ success: false, message, error: message });
    }
});

const emailVerificationLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5,
    keyGenerator: (req) => `verify:${ipKeyGenerator(req.ip)}`,
    store: createMongoStore(15 * 60 * 1000),
    handler: (req, res) => {
        const message = 'Too many requests. Please wait before trying again.';
        if (wantsHtml(req)) {
            return res.status(429).render('resend-verification', { error: message, success: null });
        }
        return res.status(429).json({ success: false, message, error: message });
    }
});

const forgotPasswordLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 3, // Allow max 3 forgot password attempts per 15 mins
    keyGenerator: (req) => `forgot:${ipKeyGenerator(req.ip)}`,
    store: createMongoStore(15 * 60 * 1000),
    handler: (req, res) => {
        const message = 'Too many password reset requests. Please try again later.';
        return res.status(429).json({ success: false, message, error: message });
    }
});

const resetPasswordLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    keyGenerator: (req) => `reset:${ipKeyGenerator(req.ip)}`,
    store: createMongoStore(15 * 60 * 1000),
    handler: (req, res) => {
        const message = 'Too many password reset attempts. Please try again later.';
        return res.status(429).json({ success: false, message, error: message });
    }
});



function keyByUserOrIp(req) {
    return req.user?.id ? `user:${req.user.id}` : ipKeyGenerator(req.ip);
}

const aiGenerationLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // 5 requests per 15 minutes
    keyGenerator: keyByUserOrIp,
    store: createMongoStore(15 * 60 * 1000),
    handler: (req, res) => {
        const message = 'Too many AI generation requests. Please wait 15 minutes before trying again.';
        if (wantsHtml(req)) {
            return res.status(429).send(message);
        }
        return res.status(429).json({ success: false, message, error: message });
    }
});
const instagramLookupCooldownSeconds = getInstagramLookupCooldownSeconds();

const instagramProfileLimiter = rateLimit({
    windowMs: instagramLookupCooldownSeconds * 1000,
    max: 1,
    keyGenerator: keyByUserOrIp,
    store: createMongoStore(instagramLookupCooldownSeconds * 1000),
    handler: (req, res) => {
        return res.status(429).json({
            success: false,
            error: {
                code: 'RATE_LIMITED',
                message: `Please wait ${instagramLookupCooldownSeconds} seconds before fetching another Instagram profile.`,
            }
        });
    }
});

const billingCheckoutLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // 5 checkout session creations per 15 minutes per user
    keyGenerator: keyByUserOrIp,
    store: createMongoStore(15 * 60 * 1000),
    handler: (req, res) => {
        const message = 'Too many checkout requests. Please try again later.';
        return res.status(429).json({ success: false, message, error: message });
    }
});

const generalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
    // The Mongo stores share a collection. API reads must not count as logins.
    keyGenerator: (req) => `api:${keyByUserOrIp(req)}`,
    store: createMongoStore(15 * 60 * 1000),
    handler: (req, res) => {
        const message = 'Too many requests, please try again later.';
        return res.status(429).json({ success: false, message, error: message });
    }
});

const instagramWorkspaceLimiter = rateLimit({
    windowMs: 60000, max: req => req.method === 'GET' ? 60 : 30,
    keyGenerator: req => `instagram-workspace:${req.method === 'GET' ? 'read' : 'write'}:${keyByUserOrIp(req)}`,
    store: createMongoStore(60000), standardHeaders: true, legacyHeaders: false,
});

const instagramLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: req => `instagram-provider:${keyByUserOrIp(req)}`,
    store: createMongoStore(60 * 1000),
    handler: (req, res) => {
        const message = 'Instagram API rate limit reached. Please wait.';
        return res.status(429).json({ success: false, message, error: message });
    }
});

module.exports = {
    loginLimiter,
    uploadLimiter,
    urlShortenerPageLimiter,
    urlShortenerApiLimiter,
    signupLimiter,
    emailVerificationLimiter,
    aiGenerationLimiter,
    instagramProfileLimiter,
    billingCheckoutLimiter,
    forgotPasswordLimiter,
    resetPasswordLimiter,
    generalLimiter,
    instagramLimiter,
    instagramWorkspaceLimiter,
    authLimiter
};
