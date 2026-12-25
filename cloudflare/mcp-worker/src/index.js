/**
 * Cloudflare Worker edge gateway for CreatorOS MCP and OAuth discovery routes.
 * Preserves CreatorOS's own OAuth PKCE, grant rotation, scopes, and browser
 * approval gates by forwarding /mcp and /.well-known/oauth-* transparently to
 * CREATOROS_ORIGIN while adding request correlation, W3C traceparent headers,
 * and optional Cloudflare Access assertion enforcement.
 */

const MCP_PATH_RE =
  /^\/(mcp(\/.*)?|\.well-known\/oauth-(protected-resource|authorization-server)(\/.*)?|register|authorize|token|revoke)$/;

function makeTraceparent() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `00-${hex.slice(0, 32)}-${hex.slice(32, 48)}-01`;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/__edge-health") {
      return Response.json({
        ok: true,
        service: "creatoros-mcp-gateway",
        colo: request.cf?.colo || null,
        hasR2: Boolean(env.CREATOROS_MEDIA),
        hasKv: Boolean(env.CREATOROS_CACHE),
        hasAi: Boolean(env.AI),
      });
    }

    if (!MCP_PATH_RE.test(url.pathname)) {
      return Response.json(
        { success: false, error: "NOT_FOUND", message: "Route not handled by MCP gateway" },
        { status: 404 },
      );
    }

    if (env.REQUIRE_ACCESS_HEADER === "true" && !request.headers.get("cf-access-jwt-assertion")) {
      return Response.json(
        { success: false, error: "CLOUDFLARE_ACCESS_REQUIRED", message: "Missing Cloudflare Access assertion" },
        { status: 401 },
      );
    }

    const origin = String(env.CREATOROS_ORIGIN || "").replace(/\/+$/, "");
    if (!origin || !origin.startsWith("https://")) {
      return Response.json(
        { success: false, error: "MISCONFIGURED_ORIGIN", message: "Set HTTPS CREATOROS_ORIGIN" },
        { status: 503 },
      );
    }

    const targetUrl = `${origin}${url.pathname}${url.search}`;
    const headers = new Headers(request.headers);
    const requestId = headers.get("x-request-id") || crypto.randomUUID();
    const traceparent = headers.get("traceparent") || makeTraceparent();
    headers.set("x-request-id", requestId);
    headers.set("traceparent", traceparent);
    headers.set("x-forwarded-proto", "https");
    headers.set("x-forwarded-host", url.host);

    const upstream = await fetch(targetUrl, {
      method: request.method,
      headers,
      body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body,
      redirect: "manual",
    });

    const responseHeaders = new Headers(upstream.headers);
    responseHeaders.set("x-request-id", requestId);
    responseHeaders.set("traceparent", traceparent);
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  },
};
