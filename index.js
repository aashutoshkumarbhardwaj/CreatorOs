const dotenv = require("dotenv");
if (process.env.NODE_ENV !== 'test') dotenv.config();
if (process.env.NODE_ENV !== "production" && process.env.NODE_ENV !== 'test') {
  dotenv.config({ path: ".env.local", override: true });
}
if (process.env.NODE_ENV === 'production' && process.env.USE_MOCK_DB === 'true') {
  throw new Error('Production cannot run with USE_MOCK_DB=true. Configure persistent MongoDB.');
}
if (!process.env.JWT_SECRET) {
  if (process.env.NODE_ENV === "production") {
    console.error("JWT_SECRET must be set in production.");
    process.exit(1);
  }
  process.env.JWT_SECRET = require("crypto").randomBytes(32).toString("hex");
}
const cookieParser = require("cookie-parser");
const mongoSanitize = require("express-mongo-sanitize");
const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const passport = require("passport");
const path = require("path");
const crypto = require("crypto");
const { performance } = require("node:perf_hooks");
const rateLimit = require("express-rate-limit");
const { generalLimiter } = require("./middleware/rateLimiters");
const cacheHeadersMiddleware = require("./middleware/cacheHeaders");
const serverTimingMiddleware = require("./middleware/serverTiming");
const { requestContext } = require("./middleware/requestContext");
const { originCallback } = require("./utils/corsPolicy");
const {
  getProfileFromCache,
  setProfileInCache,
  invalidateProfileCache,
} = require("./utils/profileCache");

// Validate required environment variables
const requiredEnvVars = [
  { name: "MONGODB_URI", description: "MongoDB connection string" },
  { name: "JWT_SECRET", description: "Secret key for JWT token signing" },
  {
    name: "INSTAGRAM_WEBHOOK_VERIFY_TOKEN",
    description: "Instagram webhook verification token",
  },
  {
    name: "INSTAGRAM_APP_SECRET",
    description: "Instagram app secret for webhook signature verification",
  },
];

const missingVars = requiredEnvVars.filter((v) => !process.env[v.name]);

if (missingVars.length > 0) {
  console.warn("\n⚠️ Missing environment variables for full production mode:");
  missingVars.forEach((v) => {
    console.warn(`   - ${v.name} (${v.description})`);
  });
  console.warn("\n📋 Missing integrations may be unavailable. Database mode is determined by connect.js.");
  console.warn(
    "   To use a real database, copy .env.example to .env.local and fill in the values.\n",
  );
}

const app = express();
const { BRAND } = require("./utils/brand");
const connectDB = require("./connect");

// --- Route Imports ---
const urlRoutes = require("./routes/url");
const analyticsRoutes = require("./routes/analytics");
const collaborationRoutes = require("./routes/collaboration");
const aiRoute = require("./routes/ai");
const authRoutes = require("./routes/auth");
const instagramRoutes = require("./routes/instagram");
const dmStudioRoutes = require("./routes/dmStudio");
const billingRoute = require("./routes/billing");
const { handleWebhook: handleBillingWebhook } = require("./controller/billing");
const {
  verifyWebhook,
  verifyWebhookSignature,
  handleWebhook: handleInstagramWebhook,
} = require("./controller/instagramWebhookController");
const domainRoute = require("./routes/domain");
const sponsorRoute = require("./routes/sponsor");
const settingsRoutes = require("./routes/settings");
const contentRoutes = require("./routes/content");
const suggestionRoutes = require("./routes/suggestionRoutes");
const bioRoutes = require("./routes/bioRoutes");
const { publicPage: renderPublicBioProfile } = require("./controller/smartBioController");
const qrCodeRoutes = require("./routes/qrCode");
const smartNotificationRoutes = require("./routes/smartNotificationRoutes");
const contentOsRoutes = require("./routes/contentOsRoutes");
const creatorCrmRoutes = require("./routes/creatorCrmRoutes");
const taskRoutes = require("./routes/taskRoutes");
const aiAssistantRoutes = require("./routes/aiAssistantRoutes");
const meetingRoutes = require("./routes/meetingRoutes");
const healthRoutes = require("./routes/health");
const sponsorshipCalculatorRoutes = require("./routes/sponsorshipCalculator");
const sponsorshipPublicRoutes = require("./routes/sponsorshipPublic");
const instatoolsPublicRoutes = require("./routes/instatoolsPublic");
const smartBioPublicRoutes = require("./routes/smartBioPublic");
const telemetryRoutes = require("./routes/telemetry");
const fakeToolsRoutes = require("./routes/fakeTools");
const { getClientTelemetryConfig } = require("./services/telemetryService");
const { buildInstaToolsSitemapXml } = require("./utils/instatoolsSeo");
const {
  buildSmartBioSitemapXml,
  buildLlmsTxt,
  buildLlmsFullTxt,
} = require("./utils/smartBioSeo");
const {
  getSiteUrl,
  buildMainSitemapXml,
  buildSponsorshipSitemapXml,
  buildRobotsTxt,
} = require("./utils/sponsorshipSeo");
const { generateCsrf, verifyCsrf } = require("./middleware/csrf");

// Generate a per-request nonce before Helmet so early exits (CSRF/validation)
// still receive CSP headers that reference res.locals.nonce.
app.use((req, res, next) => {
  res.locals.nonce = crypto.randomBytes(16).toString("base64");
  next();
});

const telemetryCspHosts = [];
if (process.env.CLARITY_PROJECT_ID) telemetryCspHosts.push("https://www.clarity.ms", "https://*.clarity.ms");
if (process.env.POSTHOG_KEY) telemetryCspHosts.push("https://us-assets.i.posthog.com", "https://eu-assets.i.posthog.com", "https://us.i.posthog.com", "https://eu.i.posthog.com");

app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          (req, res) => `'nonce-${res.locals.nonce}'`,
          "https://cdn.jsdelivr.net",
          ...telemetryCspHosts,
        ],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        imgSrc: ["'self'", "data:", "https:"],
        connectSrc: ["'self'", "https:"],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
        frameSrc: ["'none'"],
      },
    },
    crossOriginEmbedderPolicy: false,
  }),
);
app.use(cors({ origin: originCallback }));

// Public assets need neither a database connection nor a session/CSRF cookie.
// Mount them before request-time database and CSRF middleware so Vercel can
// serve/cache CSS, JavaScript, fonts and images without invoking MongoDB.
// Only compress files served by express.static, never authenticated responses
// that happen to share a path prefix. Byte ranges retain their original offsets.
// Prefer Brotli (built-in zlib) with gzip fallback for public CSS/JS assets.
const { createPublicAssetCompression } = require("./middleware/publicAssetCompression");
const compression = require("compression");
app.use(createPublicAssetCompression(path.join(__dirname, "public")));
app.use(["/css", "/js"], compression({
  filter: (req, res) => res.locals.publicAsset === true && res.statusCode === 200 && compression.filter(req, res),
}));
app.use(express.static(path.join(__dirname, "public"), {
  etag: true,
  lastModified: true,
  maxAge: "1h",
  setHeaders: (res) => {
    res.locals.publicAsset = true;
    res.setHeader("Cache-Control", "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400");
  },
}));

// Dynamic response instrumentation stays off static assets so a per-request
// timing header is never cached alongside immutable public files.
app.use(requestContext);
app.use((req, res, next) => {
  res.locals.requestTraceId = req.traceContext?.traceId || '';
  res.locals.telemetryConfig = getClientTelemetryConfig();
  next();
});
app.use(serverTimingMiddleware);
app.use(cacheHeadersMiddleware);
app.use(cookieParser());

// Dynamic application routes still require persistent MongoDB. Static files
// above can be returned independently of this connection path.
const databaseFreeMarketingPages = new Set([
  "/",
  "/services",
  "/terms",
  "/privacy",
  "/about",
  "/changelog",
  "/robots.txt",
  "/llms.txt",
  "/llms-full.txt",
  "/sitemap.xml",
  "/sitemap-sponsorship.xml",
  "/sitemap-instatools.xml",
  "/sitemap-smart-bio.xml",
  "/sitemap-pages.xml",
  "/sponsorship-calculator",
  "/instatools",
  "/smart-bio",
]);
app.use(async (req, res, next) => {
  // These public pages render from bundled templates and never read user data.
  // If a visitor has a valid session cookie, redirectIfAuthenticated performs
  // the database lookup it needs on its own.
  if (
    (["GET", "HEAD"].includes(req.method) &&
      (databaseFreeMarketingPages.has(req.path) ||
        req.path.startsWith("/sponsorship-calculator/") ||
        req.path.startsWith("/instatools/") ||
        req.path.startsWith("/smart-bio/"))) ||
    req.path === "/api/telemetry/beacon" ||
    req.path === "/api/public/sponsorship/calculate" ||
    req.path === "/api/public/sponsorship/auto-estimate" ||
    req.path === "/api/public/instatools/optimize"
  ) {
    return next();
  }
  try {
    const dbConnectStartedAt = performance.now();
    await connectDB();
    res.locals.recordServerTiming?.("mongodb_connect", performance.now() - dbConnectStartedAt);
    next();
  } catch (err) {
    next(err);
  }
});
app.post(
  "/api/billing/webhook",
  express.raw({ type: "application/json" }),
  handleBillingWebhook,
);
app.use(express.urlencoded({ extended: true }));
app.use(
  express.json({
    limit: "256kb",
    verify: (req, res, buf) => {
      req.rawBody = buf;
    },
  }),
);
// Fix for Vercel Serverless: req.query is a getter, so direct assignment throws TypeError.
app.use((req, res, next) => {
  ["body", "params", "headers", "query"].forEach((key) => {
    if (req[key]) {
      const sanitized = mongoSanitize.sanitize(req[key], { replaceWith: "_" });
      try {
        req[key] = sanitized;
      } catch (e) {
        // If assignment fails (e.g., getter-only on Vercel), use Object.defineProperty
        Object.defineProperty(req, key, {
          value: sanitized,
          writable: true,
          enumerable: true,
          configurable: true,
        });
      }
    }
  });
  next();
});
// Observability endpoints (/health, /metrics) must be mounted before CSRF middleware
app.use("/", healthRoutes);

// Instagram webhook must be mounted before the global CSRF middleware so Meta
// callbacks (which carry no _csrf cookie) are verified by HMAC signature only.
app.get("/api/instagram/webhook", verifyWebhook);
app.post(
  "/api/instagram/webhook",
  verifyWebhookSignature,
  handleInstagramWebhook,
);
const mcpRoutes = require("./routes/mcp");
app.use(mcpRoutes.protocol);
app.use(generateCsrf);
app.use(verifyCsrf);
app.use(passport.initialize());

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "view"));
app.locals.BRAND = BRAND;
app.locals.featureNavigation = require("./navigation.config")();

const urlShortenerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 30,
  message: "Too many URLs generated, please try again later.",
});

app.use("/", authRoutes);
app.use("/", mcpRoutes.router);

const {
  protect,
  preventContributorWrites,
  redirectIfAuthenticated,
} = require("./middleware/auth");

const shortid = require("shortid");
const services = require("./services.config");
const User = require("./model/user");
const Creator = require("./model/creator");
const Invite = require("./model/invite");
const BioProfile = require("./model/bioProfile");
const Url = require("./model/url");
const UploadFile = require("./model/upload");
const port = process.env.PORT || 3000;
const asyncHandler = require("./utils/asyncHandler");

const {
  acceptInvite,
  acceptInviteFromDashboard,
} = require("./controller/collaborationController");
const { getDashboardData } = require("./utils/dashboardHelper");
const { renderCalendarPage } = require("./controller/contentOsController");

app.use("/suggestions", protect, suggestionRoutes);
app.use("/services/creator-crm", protect, collaborationRoutes);
app.use("/services/qr-code-generator", qrCodeRoutes);
app.use("/services/content-os", protect, contentOsRoutes);
app.use("/services/ai-assistant", aiAssistantRoutes);
app.get("/services/content-calendar", protect, renderCalendarPage);
app.use("/", smartNotificationRoutes);
app.use("/", taskRoutes);
app.use("/", meetingRoutes);
app.post(
  "/dashboard/accept-invite",
  protect,
  preventContributorWrites,
  acceptInviteFromDashboard,
);
app.get("/invites/accept/:token", acceptInvite);

// Billing & Domain Routes

// API Routes
app.use("/api", generalLimiter);
app.use("/api/billing", billingRoute);
app.use("/api/domain", domainRoute);
app.use("/api/sponsors", sponsorRoute);
app.use("/api/crm", creatorCrmRoutes);
app.use("/api/settings", protect, settingsRoutes);
app.use("/api/content", protect, contentRoutes);
app.use("/api/urls", protect, urlRoutes);
app.use("/api/ai", aiRoute);
app.use("/api/analytics", protect, analyticsRoutes);
app.get("/dm/go/:token", require("./services/dmConversation").redirect);
app.use("/api/instagram/studio", protect, dmStudioRoutes);
app.use("/api/instagram", instagramRoutes);
app.use("/api/sponsorship", protect, sponsorshipCalculatorRoutes);
app.use("/api/fake-tools", protect, fakeToolsRoutes);
app.use("/api/instatools", protect, fakeToolsRoutes);
app.use("/api/telemetry", telemetryRoutes);
app.use("/", sponsorshipPublicRoutes);
app.use("/", instatoolsPublicRoutes);
app.use("/", smartBioPublicRoutes);

// API documentation is rarely requested and swagger-jsdoc scans route/model
// source files. Build its router on first use so ordinary invocations skip the
// scan and Swagger UI dependency initialization.
let apiDocsRouter = null;
app.use("/api-docs", (req, res, next) => {
  if (!apiDocsRouter) {
    const swaggerUi = require("swagger-ui-express");
    const swaggerSpec = require("./utils/swaggerOptions");
    apiDocsRouter = express.Router();
    apiDocsRouter.use(swaggerUi.serve);
    apiDocsRouter.use(
      swaggerUi.setup(swaggerSpec, {
        customCssUrl:
          "https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.0.0/swagger-ui.min.css",
      }),
    );
  }
  return apiDocsRouter(req, res, next);
});

// ── HELPERS ──────────────────────────────────────────────────────────────────

function findServiceByKey(key) {
  return services.find((service) => service.key === key);
}

function buildShortenerViewModel(req, shortId = null, error = null) {
  return {
    service: findServiceByKey("url-shortener"),
    services,
    shortUrl: shortId
      ? `${req.protocol}://${req.get("host")}/u/${shortId}`
      : null,
    error,
    user: buildAccountViewModel(null, req.user),
  };
}

function buildAccountViewModel(userDoc, fallbackUser) {
  const name = userDoc?.name || fallbackUser?.name || "Creator";
  const initials =
    name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join("") || "CR";

  const passwordChangedAt =
    userDoc?.passwordChangedAt || userDoc?.updatedAt || null;
  let passwordAgeDays = null;
  if (passwordChangedAt) {
    passwordAgeDays = Math.max(
      0,
      Math.floor(
        (Date.now() - new Date(passwordChangedAt).getTime()) /
          (1000 * 60 * 60 * 24),
      ),
    );
  }

  const sub = userDoc?.subscription || {};
  const nextInvoice = sub.nextInvoiceDate
    ? new Date(sub.nextInvoiceDate)
    : null;

  return {
    id: fallbackUser.id,
    name,
    email: userDoc?.email || fallbackUser?.email || "",
    alias: userDoc?.alias || "",
    bio: userDoc?.bio || "",
    twoFactorEnabled: userDoc?.twoFactorEnabled || false,
    preferences: userDoc?.preferences || {
      appearanceMode: "light",
      interfaceDensity: "tactile",
      motionEffects: true,
      soundCues: false,
      autoSaveLinks: true,
    },
    passwordAgeDays,
    billing: {
      status: sub.status || "free",
      planName: sub.planName || "Free",
      priceMonthly: sub.priceMonthly ?? 0,
      nextInvoiceLabel: nextInvoice
        ? nextInvoice.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          })
        : "No upcoming invoice",
      estimatedTotal: sub.priceMonthly
        ? `$${sub.priceMonthly.toFixed(2)} USD`
        : "$0.00 USD",
      cardBrand: sub.cardBrand || null,
      cardLast4: sub.cardLast4 || null,
      invoices: sub.invoices || [],
    },
    initials,
    scheduledDeletionAt: userDoc?.scheduledDeletionAt || null,
    deletionConfirmed: userDoc?.deletionConfirmed || false,
  };
}

async function buildAnalyticsViewModel(userId, shortLinkId = null, range = "30", creatorId = null) {
  const { buildUnifiedAnalyticsData } = require("./utils/analyticsHelper");
  return await buildUnifiedAnalyticsData(userId, { shortLinkId, range, creatorId });
}

function isGuestContributor(user) {
  return user?.role === "guest_contributor";
}

function buildEmptyInviteSummary() {
  return { total: 0, pending: 0, accepted: 0, expired: 0 };
}

// ── ROUTES ───────────────────────────────────────────────────────────────────

// Home / services hub
app.get("/", redirectIfAuthenticated, (req, res) => {
  res.render("services-hub", { services });
});

app.get("/services", (req, res) => {
  res.redirect("/");
});

app.get("/terms", (req, res) => {
  res.render("terms");
});

app.get("/privacy", (req, res) => {
  res.render("privacy-policy");
});

app.get("/about", (req, res) => {
  res.render("about");
});

app.get("/confirm-deletion", (req, res) => {
  res.render("confirm-deletion");
});
app.get("/services/bio-builder", (req, res) => {
  res.redirect("/bio");
});

app.get("/changelog", (req, res) => {
  res.render("changelog");
});

// Dashboard
app.get(
  "/dashboard",
  protect,
  asyncHandler(async (req, res) => {
    const userDoc = isGuestContributor(req.user)
      ? null
      : req.verifiedAccount ?? await User.findById(req.user.id)
          .select(
            "name email alias bio twoFactorEnabled preferences passwordChangedAt updatedAt createdAt subscription",
          )
          .lean();

    res.set("Cache-Control", "private, no-store");
    const [dashboardData, inviteSummary] = await Promise.all([
      getDashboardData(userDoc, req.query.days),
      isGuestContributor(req.user)
        ? buildEmptyInviteSummary()
        : Invite.summaryFor(req.user.id),
    ]);

    res.render("dashboard", {
      user: buildAccountViewModel(userDoc, req.user),
      services,
      inviteSummary,
      dashboardData,
      inviteAcceptMessage: null,
      inviteAcceptError: null,
    });
  }),
);

// Profile
app.get(
  "/profile",
  protect,
  asyncHandler(async (req, res) => {
    const userDoc = isGuestContributor(req.user)
      ? null
      : req.verifiedAccount ?? await User.findById(req.user.id).select("name email").lean();

    res.render("profile", { user: buildAccountViewModel(userDoc, req.user) });
  }),
);

// Settings
app.get(
  "/billing",
  protect,
  asyncHandler(async (req, res) => {
    const userDoc = isGuestContributor(req.user)
      ? null
      : req.verifiedAccount ?? await User.findById(req.user.id)
          .select("name email alias preferences subscription")
          .lean();
    const { buildBillingViewData } = require("./controller/billingPageController");
    const billing = await buildBillingViewData(req.user.id);
    return res.render("billing", {
      services,
      user: buildAccountViewModel(userDoc, req.user),
      billing,
      csrfToken: res.locals.csrfToken,
    });
  }),
);

app.get(
  "/settings",
  protect,
  asyncHandler(async (req, res) => {
    const userDoc = isGuestContributor(req.user)
      ? null
      : req.verifiedAccount ?? await User.findById(req.user.id)
          .select(
            "name email alias bio twoFactorEnabled preferences passwordChangedAt updatedAt subscription scheduledDeletionAt deletionConfirmed",
          )
          .lean();

    res.render("settings", {
      services,
      user: buildAccountViewModel(userDoc, req.user),
      isGuestContributor: isGuestContributor(req.user),
    });
  }),
);

// My Links
app.get(
  "/my-links",
  protect,
  asyncHandler(async (req, res) => {
    const userDoc = isGuestContributor(req.user)
      ? null
      : req.verifiedAccount ?? await User.findById(req.user.id)
          .select(
            "name email alias bio twoFactorEnabled preferences passwordChangedAt updatedAt subscription",
          )
          .lean();

    res.render("my-links", {
      services,
      user: buildAccountViewModel(userDoc, req.user),
      isGuestContributor: isGuestContributor(req.user),
      activeNav: "my-links",
      domain: req.get("host"),
    });
  }),
);
app.get(
  "/inbox",
  protect,
  asyncHandler(require("./controller/inboxController").getInbox),
);
app.patch("/inbox/:id", protect, asyncHandler(require("./controller/inboxController").updateMessage));
// Analytics
app.get(
  "/analytics",
  protect,
  asyncHandler(async (req, res) => {
    return res.redirect("/services/analytics-dashboard");
  }),
);

// Vault redirect to new File Upload page
app.get("/vault", protect, (req, res) => {
  return res.redirect("/file-upload");
});
// File Upload page
app.get(
  "/file-upload",
  protect,
  asyncHandler(async (req, res) => {
    const userDoc = req.verifiedAccount ?? await User.findById(req.user.id)
      .select("name email")
      .lean();

    return res.render("file-upload", {
      services,
      user: buildAccountViewModel(userDoc, req.user),
      title: "Creator Pages & Files",
      csrfToken: res.locals.csrfToken,
    });
  }),
);

// Smart Bio routes are owned by one router to keep validation and publishing consistent.
app.use('/', bioRoutes);

// ── SERVICE PAGES ──

app.get("/services/fake-tools", (_req, res) => res.redirect(301, "/services/instatools"));

app.get(
  "/services/:serviceKey",
  protect,
  asyncHandler(async (req, res) => {
    const service = findServiceByKey(req.params.serviceKey);

    if (!service) {
      return res.status(404).render("coming-soon", {
        service: {
          name: "Unknown service",
          description:
            "This service does not exist in the current module registry.",
          status: "coming_soon",
        },
      });
    }

    if (service.status !== "available") {
      return res.render("coming-soon", { service });
    }

    if (service.key === "url-shortener") {
      return res.render("home", buildShortenerViewModel(req));
    }

    if (service.key === "suggestion-tool") {
      return res.redirect("/suggestions");
    }

    if (service.key === "creator-crm") {
      return res.redirect("/services/creator-crm");
    }

    if (service.key === "content-os") {
      return res.redirect("/services/content-os");
    }

    if (service.key === "analytics-dashboard") {
      const [userDoc, allCreators] = await Promise.all([
        req.verifiedAccount ?? User.findById(req.user.id).select("name email").lean(),
        Creator.find({ userId: req.user.id }).select("_id username platform profileUrl avatar").lean(),
      ]);
      const selectedCreatorId =
        req.query.creatorId ||
        (allCreators[0] && allCreators[0]._id.toString());
      const analytics = await buildAnalyticsViewModel(
        req.user.id,
        req.query.link,
        req.query.range || "30",
        selectedCreatorId,
      );
      return res.render("analytics-dashboard", {
        service,
        services,
        user: buildAccountViewModel(userDoc, req.user),
        analytics,
        creators: allCreators,
        selectedCreatorId: selectedCreatorId || null,
      });
    }

    if (service.key === "smart-bio") return res.redirect("/bio");

    if (service.key === "file-upload") {
      return res.render("file-upload");
    }

    if (service.key === "dm-automation") {
      const userDoc = req.verifiedAccount ?? await User.findById(req.user.id)
        .select("name email")
        .lean();
      const context = {
        service,
        services,
        user: buildAccountViewModel(userDoc, req.user),
        csrfToken: res.locals.csrfToken,
        query: { instagram: String(req.query.instagram || "") },
      };
      if (req.query.mode === "simulator") {
        const dmAccounts = await require("./model/dmConnectedAccount").find({
          ownerId: req.user.id, provider: "instagram", status: { $ne: "disconnected" },
        }).select("_id").limit(1).lean();
        return res.render("dm-automation", { ...context, dmAccounts });
      }
      return res.render("autodm", context);
    }

    if (service.key === "sponsorship-calculator") {
      return res.render("sponsorship-calculator", {
        service,
        services,
        user: buildAccountViewModel(null, req.user),
      });
    }

    if (service.key === "instatools" || service.key === "fake-tools") {
      const userDoc = req.verifiedAccount ?? await User.findById(req.user.id)
        .select("name email alias")
        .lean();
      return res.render("fake-tools", {
        service,
        services,
        user: buildAccountViewModel(userDoc, req.user),
        csrfToken: res.locals.csrfToken,
      });
    }

    return res.render("coming-soon", { service });
  }),
);

// ── URL SHORTENER POST ──

const { isValidUrl } = require("./utils/validators");
const { parseVisitCoordinates } = require("./utils/visitTelemetry");
const { parseVisitMeta } = require("./utils/deviceParser");

const { handleGenerateShortUrlRender } = require("./controller/url");
const { handleQrRedirect } = require("./controller/qrCodeController");
app.post(
  "/services/url-shortener/shorten",
  protect,
  preventContributorWrites,
  urlShortenerLimiter,
  handleGenerateShortUrlRender,
);

// ── FILE UPLOAD (VAULT) ROUTES ──
const fileUploadRoutes = require("./routes/fileUpload");
app.use(
  "/services/file-upload",
  protect,
  preventContributorWrites,
  fileUploadRoutes,
);
const creatorPageRoutes = require("./routes/creatorPages");
app.use("/services/creator-pages", creatorPageRoutes.router);
app.use("/resources", creatorPageRoutes.publicRouter);

// ── SHORT URL REDIRECT ──

const bcrypt = require("bcryptjs"); // swap to 'bcrypt' if that's what model/user.js uses

async function recordClickAndRedirect(req, res, entry) {
  const coordinates = parseVisitCoordinates(req.query);
  const visitData = { timestamp: new Date(), source: "direct" };
  if (coordinates) {
    visitData.x = coordinates.x;
    visitData.y = coordinates.y;
  }

  await Url.updateOne(
    { _id: entry._id, shortId: entry.shortId },
    {
      $inc: { totalClicks: 1 },
      $push: {
        visitHistory: {
          $each: [visitData],
          $sort: { timestamp: -1 },
          $slice: 1000,
        },
      },
    },
  );

  return require('./services/superLink').redirect(req, res, entry.redirectUrl, entry.superLink);
}

function allowCsrfProtectedPasswordForm(res) {
  const policy = res.getHeader("Content-Security-Policy");
  if (typeof policy !== "string") return;
  // The global CSRF synchronizer token protects this one public POST form.
  // Chromium treats form-action 'self' as a mismatch for the opaque Origin on
  // this public route, so remove only that directive from password-gate pages.
  res.setHeader(
    "Content-Security-Policy",
    policy.replace(/;\s*form-action\s+[^;]+/i, ""),
  );
}

app.get(
  "/u/:shortId",
  asyncHandler(async (req, res) => {
    const shortId = req.params.shortId;

    try {
      const entry = await Url.findOne({ shortId }, "shortId redirectUrl archived expiresAt password superLink", { lean: true });
      if (!entry)
        return res.status(404).render("404", { url: req.originalUrl });

      if (entry.archived) {
        return res.status(404).render("404", { url: req.originalUrl });
      }

      if (entry.expiresAt && new Date(entry.expiresAt) < new Date()) {
        return res.status(410).render("link-expired", { shortId });
      }

      if (entry.password) {
        allowCsrfProtectedPasswordForm(res);
        return res.render("link-password", { shortId, error: null });
      }
      return await recordClickAndRedirect(req, res, entry);
    } catch (err) {
      console.error("[redirect]", err);
      return res.status(500).send("Server error");
    }
  }),
);

// Password-protected link: verify submitted password, then redirect.
// A POST (not a query param) so the password never lands in the URL,
// browser history, server access logs, or the Referer header.
const linkPasswordAttemptLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: "Too many attempts, please try again later.",
});

app.post(
  "/u/:shortId",
  linkPasswordAttemptLimiter,
  asyncHandler(async (req, res) => {
    const shortId = req.params.shortId;
    const { password } = req.body;

    const entry = await Url.findOne({ shortId }, "shortId redirectUrl archived expiresAt password superLink", { lean: true });
    if (!entry) return res.status(404).render("404", { url: req.originalUrl });

    if (entry.archived) {
      return res.status(404).render("404", { url: req.originalUrl });
    }

    if (entry.expiresAt && new Date(entry.expiresAt) < new Date()) {
      return res.status(410).render("link-expired", { shortId });
    }

    if (!entry.password) {
      // No password set (e.g. removed between page load and submit) — just proceed.
      return await recordClickAndRedirect(req, res, entry);
    }

    const isMatch =
      password && (await bcrypt.compare(String(password), entry.password));
    if (!isMatch) {
      allowCsrfProtectedPasswordForm(res);
      return res.status(401).render("link-password", {
        shortId,
        error: "Incorrect password. Please try again.",
      });
    }

    return await recordClickAndRedirect(req, res, entry);
  }),
);

app.get("/q/:shortId", handleQrRedirect);

// ── ROBOTS & SITEMAPS ───────────────────────────────────
app.get("/robots.txt", (req, res) => {
  const siteUrl = getSiteUrl(req);
  res.set({
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "public, max-age=3600, s-maxage=86400",
  });
  return res.send(buildRobotsTxt(siteUrl));
});

app.get("/sitemap-sponsorship.xml", (req, res) => {
  const siteUrl = getSiteUrl(req);
  res.set({
    "Content-Type": "application/xml; charset=utf-8",
    "Cache-Control": "public, max-age=3600, s-maxage=86400",
  });
  return res.send(buildSponsorshipSitemapXml(siteUrl));
});

app.get("/sitemap-instatools.xml", (req, res) => {
  const siteUrl = getSiteUrl(req);
  res.set({
    "Content-Type": "application/xml; charset=utf-8",
    "Cache-Control": "public, max-age=3600, s-maxage=86400",
  });
  return res.send(buildInstaToolsSitemapXml(siteUrl));
});

app.get("/sitemap-smart-bio.xml", async (req, res) => {
  const siteUrl = getSiteUrl(req);
  const pageNum = Math.max(1, Number.parseInt(req.query?.page, 10) || 1);
  const perPage = 10000;
  let publishedProfiles = [];
  try {
    const mongoose = require("mongoose");
    if (mongoose.connection.readyState === 1 && process.env.USE_MOCK_DB !== "true") {
      publishedProfiles = await BioProfile.find({
        publishingStatus: "published",
        "publishedContent.seo.indexable": { $ne: false },
      })
        .select("handle updatedAt")
        .sort({ updatedAt: -1 })
        .skip((pageNum - 1) * perPage)
        .limit(perPage)
        .lean();
    }
  } catch {
    publishedProfiles = [];
  }
  res.set({
    "Content-Type": "application/xml; charset=utf-8",
    "Cache-Control": "public, max-age=600, s-maxage=3600, stale-while-revalidate=86400",
  });
  return res.send(buildSmartBioSitemapXml(siteUrl, publishedProfiles));
});

app.get("/sitemap-pages.xml", async (req, res) => {
  const siteUrl = getSiteUrl(req);
  const ResourcePage = require("./model/resourcePage");
  const { escapeXml } = require("./utils/sponsorshipSeo");
  const today = new Date().toISOString().slice(0, 10);
  let pages = [];
  try {
    const mongoose = require("mongoose");
    if (mongoose.connection.readyState === 1 && process.env.USE_MOCK_DB !== "true") {
      pages = await ResourcePage.find({
        status: "published",
        publishedContent: { $ne: null },
        "publishedContent.seo.indexable": { $ne: false },
      })
        .select("slug updatedAt")
        .sort({ updatedAt: -1 })
        .limit(10000)
        .lean();
    }
  } catch {
    pages = [];
  }
  const rows = pages
    .map(
      (p) => `  <url>
    <loc>${escapeXml(`${siteUrl}/resources/${encodeURIComponent(p.slug)}`)}</loc>
    <lastmod>${escapeXml(p.updatedAt ? new Date(p.updatedAt).toISOString().slice(0, 10) : today)}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>`
    )
    .join("\n");
  res.set({
    "Content-Type": "application/xml; charset=utf-8",
    "Cache-Control": "public, max-age=600, s-maxage=3600, stale-while-revalidate=86400",
  });
  return res.send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows}\n</urlset>`);
});

app.get("/llms.txt", (req, res) => {
  const siteUrl = getSiteUrl(req);
  res.set({
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "public, max-age=3600, s-maxage=86400",
  });
  return res.send(buildLlmsTxt(siteUrl));
});

app.get("/llms-full.txt", (req, res) => {
  const siteUrl = getSiteUrl(req);
  res.set({
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "public, max-age=3600, s-maxage=86400",
  });
  return res.send(buildLlmsFullTxt(siteUrl));
});

app.get("/sitemap.xml", (req, res) => {
  const siteUrl = getSiteUrl(req);
  res.set({
    "Content-Type": "application/xml; charset=utf-8",
    "Cache-Control": "public, max-age=3600, s-maxage=86400",
  });
  return res.send(buildMainSitemapXml(siteUrl));
});

// Dynamic fallback profile route (e.g. creatoros.com/alex)
app.get('/:handle', renderPublicBioProfile);

// ── 404 HANDLER ──
app.use((req, res) => {
  res.status(404).render("404", {
    url: req.originalUrl,
  });
});

// ── ERROR HANDLER — must be last ──

const errorHandler = require("./middleware/errorHandler");
app.use(errorHandler);

async function startServer() {
  try {
    // Validate persistence before accepting traffic. Production cannot serve a demo database.
    await connectDB();
    if (process.env.USE_MOCK_DB !== 'true') await BioProfile.init();
    const server = app.listen(port, () => {
      const url = process.env.APP_URL || `http://localhost:${port}`;
      console.log(`🚀 Server is running on ${url}`);
    });

    // Server timeouts prevent slowloris/hung sockets from exhausting workers.
    server.keepAliveTimeout = 65_000;
    server.headersTimeout = 66_000;
    server.requestTimeout = 30_000;

    let shuttingDown = false;
    const shutdown = (signal) => {
      if (shuttingDown) return;
      shuttingDown = true;
      console.log(`Received ${signal}; shutting down gracefully...`);
      const forceTimer = setTimeout(() => process.exit(1), 10_000);
      if (typeof forceTimer.unref === "function") forceTimer.unref();
      server.close(async () => {
        try {
          const mongoose = require("mongoose");
          if (mongoose.connection.readyState !== 0) {
            await mongoose.connection.close();
          }
        } catch (err) {
          console.error("Error closing MongoDB during shutdown:", err);
        }
        process.exit(0);
      });
    };
    process.once("SIGTERM", () => shutdown("SIGTERM"));
    process.once("SIGINT", () => shutdown("SIGINT"));

    console.log("✅ Database connected successfully.");

    // Initialize background workers after the database is ready
    require("./workers/analyticsRefreshWorker");
    require("./workers/contentPublishWorker").startContentPublishWorker();
    require("./workers/scheduledNotificationWorker").startScheduledNotificationWorker();
    require("./workers/taskReminderWorker").startTaskReminderWorker();
  } catch (error) {
    console.error("❌ Failed to start the application:", error);
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

module.exports = app;
