const {
    hashPassword,
    verifyPassword,
    needsRehash,
    getDummyHash,
} = require("../utils/passwordHash");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const connectDB = require("../connect");
const asyncHandler = require("../utils/asyncHandler");
const { wantsHtml } = require("../utils/requestType");
const {
    checkIfLoginLocked,
    recordFailedLoginAttempt,
    clearLoginAttempts,
    getRemainingLoginLockoutTime,
    checkIfResetLocked,
    recordFailedResetAttempt,
    clearResetAttempts,
    getRemainingResetLockoutTime,
} = require("../utils/loginAttemptManager");
const { isEmailTransportConfigured } = require("../utils/email");
const { verifyTotp } = require("../utils/totp");

const CONTRIBUTOR_NAME = "Contributor";
const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const VERIFICATION_TOKEN_EXPIRY_MS = 24 * 60 * 60 * 1000; // 24 hours
const PENDING_2FA_TTL_MS = 5 * 60 * 1000;
const MIN_PASSWORD_LENGTH = 8;
const GUEST_CONTRIBUTOR_ROLE = "guest_contributor";
const PENDING_2FA_PURPOSE = "2fa_pending";
const GENERIC_LOGIN_ERROR = "Invalid email or password";
const INVALID_2FA_ERROR = "Invalid authenticator code";
const GOOGLE_AUTH_CANCELLED_ERROR = "Google sign-in was cancelled or could not be completed.";
const VERIFICATION_UNAVAILABLE_ERROR = "Email verification is temporarily unavailable because email delivery is not configured. Please try again later or contact support.";

async function releaseClaimedResetToken(PasswordResetToken, resetTokenDoc) {
    if (!resetTokenDoc?._id) return;

    await PasswordResetToken.updateOne(
        { _id: resetTokenDoc._id, used: true },
        { $set: { used: false }, $unset: { usedAt: "" } }
    );
}

/**
 * @function getUserModel
 * @description Retrieves the User model instance.
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * @returns {Promise<void>|void}
 */
async function getUserModel() {
    await connectDB();
    return require("../model/user");
}

/**
 * @function generateVerificationToken
 * @description Generates a cryptographically secure token for email verification.
 * @returns {any}
 */
function generateVerificationToken() {
    return crypto.randomBytes(32).toString("hex");
}

/**
 * @function getVerificationTokenExpiry
 * @description Calculates the expiration timestamp for an email verification token.
 * @returns {any}
 */
function getVerificationTokenExpiry() {
    return new Date(Date.now() + VERIFICATION_TOKEN_EXPIRY_MS);
}

/**
 * @function isVerificationTokenExpired
 * @description Checks whether a given email verification token has expired.
 * @returns {any}
 */
function isVerificationTokenExpired(expiryDate) {
    if (!expiryDate) return true;
    const expiryTime = new Date(expiryDate).getTime();
    return Number.isNaN(expiryTime) || expiryTime < Date.now();
}
/**
 * @function isGoogleAuthConfigured
 * @description Determines if the Google OAuth credentials have been properly configured.
 * @returns {any}
 */
function isGoogleAuthConfigured() {
    return Boolean(
        process.env.GOOGLE_CLIENT_ID &&
        process.env.GOOGLE_CLIENT_SECRET &&
        process.env.GOOGLE_CALLBACK_URL
    );
}

/**
 * @function serializeUser
 * @description Serializes a user object into a simplified format for session or token storage.
 * @returns {any}
 */
function serializeUser(user) {
    return {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role || "creator",
        passwordChangedAt: user.passwordChangedAt
            ? Math.floor(user.passwordChangedAt.getTime() / 1000)
            : undefined,
    };
}

/**
 * @function createToken
 * @description Creates a JWT token for standard user authentication.
 * @returns {any}
 */
function createToken(user, { remember = false } = {}) {
    const tokenUser = serializeUser(user);

    return jwt.sign(
        tokenUser,
        process.env.JWT_SECRET,
        {
            expiresIn: remember ? "30d" : "7d",
        }
    );
}

/**
 * @function createContributorToken
 * @description Creates a JWT token specifically for contributor access.
 * @returns {any}
 */
function createContributorToken(session) {
    return jwt.sign(
        {
            id: session.contributorId,
            sessionId: session._id.toString(),
            name: CONTRIBUTOR_NAME,
            role: GUEST_CONTRIBUTOR_ROLE,
        },
        process.env.JWT_SECRET,
        {
            expiresIn: "7d",
        }
    );
}

/**
 * @function setAuthCookie
 * @description Sets the authentication JWT token as an HTTP-only cookie with security hardening.
 * Ensures the session cookie is protected against:
 * - XSS attacks (httpOnly prevents JS access via document.cookie)
 * - Man-in-the-middle attacks (secure flag prevents transmission over HTTP)
 * - CSRF attacks (sameSite strict prevents cross-origin cookie inclusion)
 * @returns {any}
 */
function getCookieSecureFlag() {
    const isProduction = process.env.NODE_ENV === "production";
    return isProduction || process.env.COOKIE_SECURE_DEV === "true";
}

function setAuthCookie(res, token, { remember = false } = {}) {
    // Determine if we should enforce HTTPS-only cookies
    // In production, this is mandatory. In development, allow HTTP for localhost testing.
    res.cookie("token", token, {
        httpOnly: true, // Prevents JavaScript from accessing this cookie (XSS protection)
        secure: getCookieSecureFlag(), // Only transmit over HTTPS in production/secure environments
        sameSite: "lax", // Lax allows top-level OAuth callback navigation to attach session cookie
        maxAge: remember ? THIRTY_DAYS_MS : ONE_WEEK_MS,
        path: "/", // Explicitly set path for clarity
    });
}

function createPending2FAToken(user, { remember = false } = {}) {
    return jwt.sign(
        {
            id: user.id || user._id.toString(),
            purpose: PENDING_2FA_PURPOSE,
            remember: !!remember,
        },
        process.env.JWT_SECRET,
        { expiresIn: "5m" }
    );
}

function setPending2FACookie(res, token) {
    res.cookie("pending2fa", token, {
        httpOnly: true,
        secure: getCookieSecureFlag(),
        sameSite: "lax",
        maxAge: PENDING_2FA_TTL_MS,
        path: "/",
    });
}

function clearPending2FACookie(res) {
    res.clearCookie("pending2fa", { path: "/" });
}

async function issueAuthenticatedSession(res, user, { remember = false, redirectTo = "/dashboard" } = {}) {
    user.lastLoginAt = new Date();
    await user.save();

    const token = createToken(user, { remember });
    setAuthCookie(res, token, { remember });
    clearPending2FACookie(res);

    return { token, redirectTo };
}

function respondRequires2FA(req, res, pendingToken) {
    setPending2FACookie(res, pendingToken);

    if (wantsHtml(req)) {
        return res.status(200).render("login", {
            error: null,
            requires2FA: true,
            googleAuthConfigured: isGoogleAuthConfigured(),
        });
    }

    return res.status(200).json({
        success: false,
        requires2FA: true,
        message: "Two-factor authentication required",
    });
}

/**
 * @function redirectWithLoginError
 * @description Redirects the client to the login page with a specific error message.
 * @returns {any}
 */
function redirectWithLoginError(res, error) {
    const message = error === GOOGLE_AUTH_CANCELLED_ERROR 
        ? error 
        : GENERIC_LOGIN_ERROR;
    return res.redirect(`/login?error=${encodeURIComponent(message)}`);
}

/**
 * @function renderLoginError
 * @description Renders the login view with an error message.
 * @returns {any}
 */
function renderLoginError(req, res) {
    if (wantsHtml(req)) {
        return res.status(401).render("login", {
            error: GENERIC_LOGIN_ERROR,
            googleAuthConfigured: isGoogleAuthConfigured(),
        });
    }

    return res.status(401).json({ success: false, message: GENERIC_LOGIN_ERROR });
}

const signup = asyncHandler(async (req, res, next) => {
    const User = await getUserModel();
    const { sendVerificationEmail } = require("../utils/email");

    const { name, email, password } = req.body || {};

    if (!name || !email || !password) {
        if (wantsHtml(req)) {
            return res.status(400).render("signup", { error: "Name, email, and password are required" });
        }
        return res.status(400).json({ success: false, message: "Name, email, and password are required" });
    }

    const normalizedName = name.trim();
    const normalizedEmail = email.toLowerCase().trim();

    const existingUser = await User.findOne({ email: normalizedEmail });

    if (existingUser) {
        if (wantsHtml(req)) {
            return res.status(409).render("signup", { error: "User already exists" });
        }
        return res.status(409).json({ success: false, message: "User already exists" });
    }

    const hashedPassword = await hashPassword(password);
    const verificationToken = generateVerificationToken();
    const verificationTokenExpiry = getVerificationTokenExpiry();

    const user = await User.create({
        name: normalizedName,
        email: normalizedEmail,
        password: hashedPassword,
        authProvider: "local",
        isVerified: process.env.USE_MOCK_DB === "true",
        verificationToken,
        verificationTokenExpiry,
    });

    let verificationDeliveryUnavailable = false;

    // Send verification email when delivery is configured.
    try {
        if (isEmailTransportConfigured()) {
            const baseUrl = process.env.APP_URL || (process.env.NODE_ENV === "production" ? require("../utils/seoCore").getSiteUrl() : `${req.protocol}://${req.get("host")}`);
            const verificationLink = `${baseUrl}/verify-email?token=${verificationToken}`;

            await sendVerificationEmail({
                to: normalizedEmail,
                verificationLink,
                userName: normalizedName,
            });
        } else {
            verificationDeliveryUnavailable = true;
        }
    } catch (emailError) {
        console.error("Failed to send verification email:", emailError);
        verificationDeliveryUnavailable = true;
        // Don't fail the signup, but let user know verification email could not be delivered.
    }

    const signupSuccessMessage = verificationDeliveryUnavailable
        ? VERIFICATION_UNAVAILABLE_ERROR
        : "Sign up successful! Please check your email to verify your account.";

    if (wantsHtml(req)) {
        return res.render("signup", { 
            error: null, 
            success: signupSuccessMessage,
            verificationDeliveryUnavailable,
            verificationEmail: normalizedEmail,
        });
    }
    return res.status(201).json({ 
        success: true, 
        message: signupSuccessMessage,
        verificationDeliveryUnavailable,
        data: { id: user._id, email: user.email } 
    });
});

const login = asyncHandler(async (req, res, next) => {
    const User = await getUserModel();

    const { email, password, remember: rememberVal, otp } = req.body || {};
    const remember = rememberVal === "on" || rememberVal === "true" || rememberVal === "1" || rememberVal === true || rememberVal === 1;
    const allowUnverifiedLogin = req.body?.allowUnverifiedLogin === "1" || req.body?.allowUnverifiedLogin === "true";
    const normalizedEmail = (email && typeof email === 'string') ? email.toLowerCase().trim() : "";

    if (!normalizedEmail || !password) {
        if (wantsHtml(req)) return res.redirect("/login?error=" + encodeURIComponent(GENERIC_LOGIN_ERROR));
        return res.status(401).json({ success: false, message: GENERIC_LOGIN_ERROR });
    }

    const isLocked = await checkIfLoginLocked(normalizedEmail);
    if (isLocked) {
        const remainingTime = await getRemainingLoginLockoutTime(normalizedEmail);
        const lockoutMessage = `Account locked due to too many failed login attempts. Try again in ${Math.ceil(remainingTime / 60)} minutes.`;
        if (wantsHtml(req)) return res.status(429).render("login", { error: lockoutMessage });
        return res.status(429).json({ success: false, message: lockoutMessage });
    }

    const DUMMY_HASH = getDummyHash();

    const user = await User.findOne({ email: normalizedEmail }).select("+twoFactorSecret");
    if (!user) {
        await verifyPassword(password, DUMMY_HASH);
        await recordFailedLoginAttempt(normalizedEmail);
        if (wantsHtml(req)) return res.redirect("/login?error=" + encodeURIComponent(GENERIC_LOGIN_ERROR));
        return res.status(401).json({ success: false, message: GENERIC_LOGIN_ERROR });
    }

    // Google-only (or otherwise passwordless) accounts have no local password hash.
    // Comparing against undefined throws inside hash verify and becomes a 500 — treat like a failed login.
    const hasLocalPassword = typeof user.password === "string" && user.password.length > 0;
    if (!hasLocalPassword) {
        await verifyPassword(password, DUMMY_HASH);
        await recordFailedLoginAttempt(normalizedEmail);
        if (wantsHtml(req)) return res.redirect("/login?error=" + encodeURIComponent(GENERIC_LOGIN_ERROR));
        return res.status(401).json({ success: false, message: GENERIC_LOGIN_ERROR });
    }

    const isMatch = await verifyPassword(password, user.password);
    if (!isMatch) {
        await recordFailedLoginAttempt(normalizedEmail);
        if (wantsHtml(req)) return res.redirect("/login?error=" + encodeURIComponent(GENERIC_LOGIN_ERROR));
        return res.status(401).json({ success: false, message: GENERIC_LOGIN_ERROR });
    }

    // Transparently upgrade legacy bcrypt hashes to Argon2id on successful login.
    if (needsRehash(user.password)) {
        try {
            user.password = await hashPassword(password);
        } catch {
            // Do not block login if opportunistic rehash fails.
        }
    }

    const isProduction = process.env.NODE_ENV === "production";
    const isTest = process.env.NODE_ENV === "test" || process.env.JEST_WORKER_ID !== undefined || process.env.USE_MOCK_DB === "true";
    const verificationDeliveryUnavailable = !isEmailTransportConfigured();
    const unverifiedLocal = (isProduction || isTest) && user.authProvider !== "google" && !user.isVerified;
    const allowUnverifiedBypass = unverifiedLocal && verificationDeliveryUnavailable && allowUnverifiedLogin;

    if (unverifiedLocal && !allowUnverifiedBypass) {
        if (wantsHtml(req)) {
            return res.redirect(`/resend-verification?email=${encodeURIComponent(normalizedEmail)}${verificationDeliveryUnavailable ? "&delivery=unavailable" : ""}`);
        }

        return res.status(403).json({
            success: false,
            message: verificationDeliveryUnavailable
                ? VERIFICATION_UNAVAILABLE_ERROR
                : "Your account is not verified yet. Please check your email or request a new verification link.",
            unverifiedEmail: normalizedEmail,
            verificationDeliveryUnavailable,
        });
    }

    await clearLoginAttempts(normalizedEmail);

    if (user.twoFactorEnabled) {
        if (!otp) {
            const pendingToken = createPending2FAToken(user, { remember });
            return respondRequires2FA(req, res, pendingToken);
        }

        if (!user.twoFactorSecret || !verifyTotp(user.twoFactorSecret, otp)) {
            await recordFailedLoginAttempt(normalizedEmail);
            if (wantsHtml(req)) {
                return res.status(401).render("login", {
                    error: INVALID_2FA_ERROR,
                    requires2FA: true,
                });
            }
            return res.status(401).json({ success: false, requires2FA: true, message: INVALID_2FA_ERROR });
        }
    }

    const { token } = await issueAuthenticatedSession(res, user, { remember });

    if (wantsHtml(req)) {
        return res.redirect(req.cookies?.mcpFlow ? "/integrations/consent" : allowUnverifiedBypass ? "/dashboard?login=unverified" : "/dashboard");
    }
    return res.status(200).json({ success: true, token, user: serializeUser(user) });
});

/**
 * Complete login after TOTP verification using the pending 2FA cookie.
 */
const verifyLogin2FA = asyncHandler(async (req, res) => {
    const User = await getUserModel();
    const { otp } = req.body || {};
    const pendingToken = req.cookies?.pending2fa || req.body?.pendingToken;

    if (!pendingToken) {
        if (wantsHtml(req)) return res.redirect("/login?error=" + encodeURIComponent(GENERIC_LOGIN_ERROR));
        return res.status(401).json({ success: false, message: "Two-factor challenge expired. Please sign in again." });
    }

    let payload;
    try {
        payload = jwt.verify(pendingToken, process.env.JWT_SECRET);
    } catch {
        clearPending2FACookie(res);
        if (wantsHtml(req)) return res.redirect("/login?error=" + encodeURIComponent(GENERIC_LOGIN_ERROR));
        return res.status(401).json({ success: false, message: "Two-factor challenge expired. Please sign in again." });
    }

    if (payload.purpose !== PENDING_2FA_PURPOSE || !payload.id) {
        clearPending2FACookie(res);
        if (wantsHtml(req)) return res.redirect("/login?error=" + encodeURIComponent(GENERIC_LOGIN_ERROR));
        return res.status(401).json({ success: false, message: GENERIC_LOGIN_ERROR });
    }

    const user = await User.findById(payload.id).select("+twoFactorSecret");
    if (!user || !user.twoFactorEnabled || !user.twoFactorSecret) {
        clearPending2FACookie(res);
        if (wantsHtml(req)) return res.redirect("/login?error=" + encodeURIComponent(GENERIC_LOGIN_ERROR));
        return res.status(401).json({ success: false, message: GENERIC_LOGIN_ERROR });
    }

    const normalizedEmail = user.email;
    const isLocked = await checkIfLoginLocked(normalizedEmail);
    if (isLocked) {
        const remainingTime = await getRemainingLoginLockoutTime(normalizedEmail);
        const lockoutMessage = `Account locked due to too many failed login attempts. Try again in ${Math.ceil(remainingTime / 60)} minutes.`;
        if (wantsHtml(req)) return res.status(429).render("login", { error: lockoutMessage, requires2FA: true });
        return res.status(429).json({ success: false, message: lockoutMessage });
    }

    if (!otp || !verifyTotp(user.twoFactorSecret, otp)) {
        await recordFailedLoginAttempt(normalizedEmail);
        if (wantsHtml(req)) {
            return res.status(401).render("login", { error: INVALID_2FA_ERROR, requires2FA: true });
        }
        return res.status(401).json({ success: false, requires2FA: true, message: INVALID_2FA_ERROR });
    }

    await clearLoginAttempts(normalizedEmail);
    const remember = !!payload.remember;
    const { token } = await issueAuthenticatedSession(res, user, { remember });

    if (wantsHtml(req)) return res.redirect(req.cookies?.mcpFlow ? "/integrations/consent" : "/dashboard");
    return res.status(200).json({ success: true, token, user: serializeUser(user) });
});

/**
 * @function handleGoogleCallback
 * @description Handles the OAuth callback from Google to authenticate or register a user.
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * @returns {Promise<void>|void}
 */
const handleGoogleCallback = asyncHandler(async (req, res, next) => {
    try {
        if (!req.user) {
            return redirectWithLoginError(res, GOOGLE_AUTH_CANCELLED_ERROR);
        }

        const User = await getUserModel();
        const user = await User.findById(req.user.id || req.user._id).select("+twoFactorSecret");
        if (!user) {
            return redirectWithLoginError(res, "Google sign-in failed. Please try again.");
        }

        if (user.twoFactorEnabled) {
            const pendingToken = createPending2FAToken(user, { remember: false });
            setPending2FACookie(res, pendingToken);
            return res.redirect("/login?step=2fa");
        }

        await issueAuthenticatedSession(res, user, {
            remember: false,
            redirectTo: "/dashboard?login=google",
        });
        return res.redirect(req.cookies?.mcpFlow ? "/integrations/consent" : "/dashboard?login=google");
    } catch (error) {
        console.error("Google login error:", error);
        return redirectWithLoginError(res, "Google sign-in failed. Please try again.");
    }
});

const loginAsContributor = asyncHandler(async (req, res, next) => {
    await connectDB();
    const ContributorSession = require("../model/contributorSession");
    const contributorId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + ONE_WEEK_MS);
    const session = await ContributorSession.create({
        contributorId,
        role: GUEST_CONTRIBUTOR_ROLE,
        expiresAt,
    });
    const user = {
        id: contributorId,
        name: CONTRIBUTOR_NAME,
        role: GUEST_CONTRIBUTOR_ROLE,
    };
    const token = createContributorToken(session);
    setAuthCookie(res, token);

    if (wantsHtml(req)) return res.redirect("/dashboard");
    return res.status(200).json({
        success: true,
        token,
        user,
    });
});

const verifyEmail = asyncHandler(async (req, res, next) => {
    const User = await getUserModel();
    const { token } = req.query;

    if (!token) {
        if (wantsHtml(req)) {
            return res.status(400).render("verify-email", { 
                error: "Invalid verification link. Please request a new one.",
                success: null,
                expiredToken: false,
                userEmail: null
            });
        }
        return res.status(400).json({ 
            success: false, 
            message: "Invalid verification link." 
        });
    }

    const user = await User.findOne({ verificationToken: token });

    if (!user) {
        if (wantsHtml(req)) {
            return res.status(400).render("verify-email", { 
                error: "Invalid verification link. Please request a new one.",
                success: null,
                expiredToken: false,
                userEmail: null
            });
        }
        return res.status(400).json({ 
            success: false, 
            message: "Invalid verification link." 
        });
    }

    if (user.isVerified) {
        if (wantsHtml(req)) {
            return res.render("verify-email", { 
                success: "Your email is already verified. You can log in now.",
                error: null,
                expiredToken: false,
                userEmail: null
            });
        }
        return res.status(200).json({ 
            success: true, 
            message: "Your email is already verified." 
        });
    }

    if (isVerificationTokenExpired(user.verificationTokenExpiry)) {
        if (wantsHtml(req)) {
            return res.status(410).render("verify-email", { 
                error: "Verification link has expired. Please request a new one.",
                success: null,
                expiredToken: true,
                userEmail: user.email,
                verificationDeliveryUnavailable: !isEmailTransportConfigured(),
            });
        }
        return res.status(410).json({ 
            success: false, 
            message: "Verification link has expired.",
            userEmail: user.email,
        });
    }

    user.isVerified = true;
    user.verificationToken = null;
    user.verificationTokenExpiry = null;
    await user.save();

    if (wantsHtml(req)) {
        return res.render("verify-email", { 
            success: "Your email has been verified successfully! You can now log in.",
            error: null,
            expiredToken: false,
            userEmail: null
        });
    }
    return res.status(200).json({ 
        success: true, 
        message: "Email verified successfully!" 
    });
});

const resendVerificationEmail = asyncHandler(async (req, res, next) => {
    const User = await getUserModel();
    const { sendVerificationEmail } = require("../utils/email");
    const { email } = req.body || {};

    if (!email) {
        if (wantsHtml(req)) {
            return res.status(400).render("resend-verification", { 
                error: "Email address is required.",
                success: null
            });
        }
        return res.status(400).json({ 
            success: false, 
            message: "Email address is required." 
        });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail });

    if (!user) {
        // Don't reveal whether email exists
        if (wantsHtml(req)) {
            return res.render("resend-verification", { 
                success: "If that email address is in our system, you'll receive a verification email shortly.",
                error: null
            });
        }
        return res.status(200).json({ 
            success: true, 
            message: "If that email address is in our system, you'll receive a verification email shortly." 
        });
    }

    if (user.isVerified) {
        if (wantsHtml(req)) {
            return res.render("resend-verification", { 
                success: "Your email is already verified. You can log in now.",
                error: null,
                prefilledEmail: normalizedEmail,
                verificationDeliveryUnavailable: false,
            });
        }
        return res.status(200).json({ 
            success: true, 
            message: "Your email is already verified." 
        });
    }

    if (!isEmailTransportConfigured()) {
        if (wantsHtml(req)) {
            return res.status(503).render("resend-verification", {
                error: VERIFICATION_UNAVAILABLE_ERROR,
                success: null,
                prefilledEmail: normalizedEmail,
                verificationDeliveryUnavailable: true,
            });
        }

        return res.status(503).json({
            success: false,
            message: VERIFICATION_UNAVAILABLE_ERROR,
            verificationDeliveryUnavailable: true,
        });
    }

    // Generate new verification token
    const verificationToken = generateVerificationToken();
    const verificationTokenExpiry = getVerificationTokenExpiry();
    const previousVerificationToken = user.verificationToken;
    const previousVerificationTokenExpiry = user.verificationTokenExpiry;

    user.verificationToken = verificationToken;
    user.verificationTokenExpiry = verificationTokenExpiry;
    await user.save();

    // Send verification email
    try {
        const baseUrl = process.env.APP_URL || (process.env.NODE_ENV === "production" ? require("../utils/seoCore").getSiteUrl() : `${req.protocol}://${req.get("host")}`);
        const verificationLink = `${baseUrl}/verify-email?token=${verificationToken}`;

        await sendVerificationEmail({
            to: normalizedEmail,
            verificationLink,
            userName: user.name,
        });
    } catch (emailError) {
        console.error("Failed to send verification email:", emailError);
        user.verificationToken = previousVerificationToken;
        user.verificationTokenExpiry = previousVerificationTokenExpiry;
        await user.save();
        if (wantsHtml(req)) {
            return res.status(500).render("resend-verification", { 
                error: VERIFICATION_UNAVAILABLE_ERROR,
                success: null,
                prefilledEmail: normalizedEmail,
                verificationDeliveryUnavailable: true,
            });
        }
        return res.status(500).json({ 
            success: false, 
            message: VERIFICATION_UNAVAILABLE_ERROR,
            verificationDeliveryUnavailable: true,
        });
    }

    if (wantsHtml(req)) {
        return res.render("resend-verification", { 
            success: "Verification email sent! Please check your inbox.",
            error: null,
            prefilledEmail: normalizedEmail,
            verificationDeliveryUnavailable: false,
        });
    }
    return res.status(200).json({ 
        success: true, 
        message: "Verification email sent successfully!",
        verificationDeliveryUnavailable: false,
    });
});

/**
 * @function requestPasswordReset
 * @description Generates a secure password reset token and sends it via email.
 * Token expires after 15 minutes and can only be used once.
 */
const requestPasswordReset = asyncHandler(async (req, res) => {
    const User = await getUserModel();
    const PasswordResetToken = require('../model/passwordResetToken');
    const { email } = req.body || {};

    if (!email) {
        if (wantsHtml(req)) {
            return res.status(400).render('forgot-password', {
                error: 'Email address is required',
                success: null,
            });
        }
        return res.status(400).json({ success: false, message: 'Email is required' });
    }

    const normalizedEmail = email.toLowerCase().trim();

    const isLocked = await checkIfResetLocked(normalizedEmail);
    if (isLocked) {
        const remainingTime = await getRemainingResetLockoutTime(normalizedEmail);
        const lockoutMessage = `Too many password reset attempts. Try again in ${Math.ceil(remainingTime / 60)} minutes.`;
        if (wantsHtml(req)) {
            return res.status(429).render('forgot-password', {
                error: lockoutMessage,
                success: null,
                prefilledEmail: normalizedEmail,
            });
        }
        return res.status(429).json({ success: false, message: lockoutMessage });
    }

    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
        await recordFailedResetAttempt(normalizedEmail);
        const genericMessage = 'If that email address is in our system, you will receive a password reset link shortly.';
        if (wantsHtml(req)) {
            return res.render('forgot-password', {
                success: genericMessage,
                error: null,
                prefilledEmail: normalizedEmail,
            });
        }
        return res.json({ success: true, message: genericMessage });
    }

    await PasswordResetToken.updateMany(
        { userId: user._id, used: false },
        { $set: { used: true, usedAt: new Date() } }
    );

    // Create password reset token (15 minute validity)
    const resetToken = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

    await PasswordResetToken.create({
        userId: user._id,
        token: resetToken,
        expiresAt,
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
    });

    // Send reset link via email
    const successMsg = 'Password reset link sent! Please check your email inbox (and spam folder).';
    try {
        const { sendPasswordResetEmail } = require('../utils/email');
        const baseUrl = process.env.APP_URL || (process.env.NODE_ENV === 'production' ? require('../utils/seoCore').getSiteUrl() : `${req.protocol}://${req.get('host')}`);
        const resetLink = `${baseUrl}/reset-password?token=${resetToken}`;

        await sendPasswordResetEmail({
            to: user.email,
            resetLink,
            userName: user.name,
        });
    } catch (emailError) {
        console.error('Failed to send password reset email:', emailError);
        const fallbackMsg = 'If email exists, reset link has been generated. If you do not receive an email, please contact support or try again later.';
        if (wantsHtml(req)) {
            return res.render('forgot-password', {
                success: fallbackMsg,
                error: null,
                prefilledEmail: normalizedEmail,
            });
        }
        return res.json({ success: true, message: fallbackMsg });
    }

    if (wantsHtml(req)) {
        return res.render('forgot-password', {
            success: successMsg,
            error: null,
            prefilledEmail: normalizedEmail,
        });
    }
    return res.json({ success: true, message: successMsg });
});

/**
 * @function resetPassword
 * @description Validates password reset token and updates user password.
 * Marks token as used to prevent replay attacks.
 */
const resetPassword = asyncHandler(async (req, res) => {
    const User = await getUserModel();
    const PasswordResetToken = require('../model/passwordResetToken');
    const { token, newPassword } = req.body || {};

    if (!token || !newPassword) {
        return res.status(400).json({ success: false, message: 'Token and password are required' });
    }

    if (typeof newPassword !== 'string' || newPassword.length < MIN_PASSWORD_LENGTH) {
        return res.status(400).json({
            success: false,
            message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters`,
        });
    }

    // Atomically claim the token: find a valid unused token and mark it used in one operation
    const resetTokenDoc = await PasswordResetToken.findOneAndUpdate(
        { token, used: false, expiresAt: { $gt: new Date() } },
        { $set: { used: true, usedAt: new Date() } },
        { new: true }
    );
    if (!resetTokenDoc) {
        // Check if token exists at all to give a more specific error
        const existingToken = await PasswordResetToken.findOne({ token });
        if (!existingToken) {
            return res.status(400).json({ success: false, message: 'Invalid or expired reset token' });
        }
        if (existingToken.used) {
            return res.status(400).json({ success: false, message: 'This reset token has already been used' });
        }
        return res.status(400).json({ success: false, message: 'Reset token has expired' });
    }

    // Update user password
    const user = await User.findById(resetTokenDoc.userId);
    if (!user) {
        await releaseClaimedResetToken(PasswordResetToken, resetTokenDoc);
        return res.status(400).json({ success: false, message: 'User not found' });
    }

    try {
        const hashedPassword = await hashPassword(newPassword);
        user.password = hashedPassword;
        user.passwordChangedAt = new Date();
        await user.save();
    } catch (error) {
        await releaseClaimedResetToken(PasswordResetToken, resetTokenDoc);
        throw error;
    }

    await clearResetAttempts(user.email);

    return res.json({ success: true, message: 'Password reset successfully. Please log in with your new password.' });
});

module.exports = {
    signup,
    login,
    verifyLogin2FA,
    handleGoogleCallback,
    loginAsContributor,
    verifyEmail,
    resendVerificationEmail,
    requestPasswordReset,
    resetPassword,
    isVerificationTokenExpired,
};
