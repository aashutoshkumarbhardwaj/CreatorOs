# Production Instagram readiness warning

## Confirmed cause

The authenticated Vercel `creatoros` project showed the App ID, App Secret,
callback and webhook verify-token variables in Production, but no
`INSTAGRAM_LOGIN_CONFIG_ID` or `DM_TOKEN_ENCRYPTION_KEY`. The Shared tab had no
linked variables. Exact-name search confirmed the key was absent. The local
`.env.local` also has no token-encryption key or MongoDB URI. Secret values were
not revealed, copied into artifacts or rotated.

The public Configuration ID1163564473135588 was added as a Production Config
variable. Vercel confirmed that a new deployment is required. The encryption key
remains missing: the owner is unsure whether one was previously used, so creating
a replacement is blocked until an existing key can be restored or stored-token
usage can be checked by an authorized database operator.

The deployed source was mainc59631c, so the new integration was present.
Vercel still redirected the apex to www. The apex was changed to serve Production
directly. Saving the additional www→apex rule was rejected by automatic approval;
the unsaved rule was canceled. The owner explicitly chose to keep both domains
serving Production. Read-only HTTPS HEAD verification now returns200 for both
roots and the old Vercel root; the apex OAuth callback/webhook return400 for missing
parameters directly, with no Location header. No verify token or message was sent.

## Application correction

`routes/instagram.js` formerly collapsed three configuration/encryption error codes
into `?instagram=not-configured`; `view/autodm.ejs` displayed a static warning for
that query forever. It was not a live readiness response or a Meta rejection.

The page, protected no-store `/api/instagram/configuration`, connect gate and
provider now share one validator. Results contain setting names, missing/invalid
status, required format and public deployment metadata only. Legacy aliases are
diagnosed without silently substituting them. Both provider modes validate common
ID/secret/canonical callback settings; legacy alone omits the Configuration ID.
Encryption still requires exact canonical base64 for32 bytes and uses the existing
AES-GCM storage format. No key normalization, fallback key or simulator bypass.
An old query now reflects current checks and says to retry only when actually ready.

## Verification

-90 checks/eight Jest suites passed: readiness, both providers, account service,
  OAuth callback, studio, inbox/lifecycle and domain migration.
-Three local Chromium journeys passed in separate isolated groups: the exact
  missing-two-fields case at390/1440, stale warning after valid configuration,
  real Redis/separate worker OAuth/inbox flow, and public routes.
-Independent source and actual blocked-state screenshot review accepted after
  correcting the legacy false-ready case. One older error-message assertion was
  preserved; no validation weakened. Build/syntax269, route inventory371 and
  whitespace checks pass.

Logs remain under `/private/tmp/instagram-readiness-*.log`; browser captures under
`artifacts/harness/instagram-readiness/`. All local provider responses are simulated.
Production diagnostic deployment and actual Meta authorization remain pending;
there is no live-login success claim.

## Secure operator steps

1. Restore the original `DM_TOKEN_ENCRYPTION_KEY` if any encrypted connected-account,
   pending authorization or inbox data exists. Do not replace it with a new key.
2. Only after verifying no existing encrypted data depends on an older key, create
   a cryptographically random32-byte key, encode it as standard base64 (44 characters,
   including padding), and enter it as a Vercel **Production Secret**. No quotes or
   trailing newline. Never put it in chat, Git, screenshots or a client variable.
3. Use the same key on the actual DM worker, and preserve it in the operator's
   secret manager. Test access tokens and webhook verify tokens cannot replace it.
4. Deploy the corrected source using current Production variables. Open the
   authenticated configuration endpoint to confirm ready statuses, exact source
   commit and Production environment, then retry Connect Instagram.
5. Confirm Facebook dialog client_id1173813631932510,
   config_id1163564473135588 and the exact apex redirect URI. Only then continue
   the authorized app-role login and real account verification.

![Missing settings at390px](readiness-390.png)

![Missing settings at1440px](readiness-1440.png)
