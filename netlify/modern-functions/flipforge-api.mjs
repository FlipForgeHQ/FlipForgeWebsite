import crypto from "node:crypto";
import { getIdentityConfig, getUser } from "@netlify/identity";
import legacyGateway from "../functions/flipforge-api.js";
import requestSigning from "../functions/request-signing.js";

const legacyHandler = legacyGateway && legacyGateway.handler;
const TENANT_ROLE_PREFIX = "flipforge-tenant--";
const ACTIVE_ROLE = "flipforge-active";
const SAFE_TENANT_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/;
const FULL_GIT_SHA = /^[0-9a-f]{40}$/;
const MARKET_VIEW_PATH = "/api/v1/market-view";
const MARKET_VIEW_UPSTREAM_PATH = "/api/v1/opportunities/__market-view-v1";
const RUNTIME_IDENTITY_PATH = "/api/v1/runtime-identity";
const RUNTIME_IDENTITY_TIMEOUT_MS = 5000;
const IDENTITY_LOOKUP_TIMEOUT_MS = 5000;
const SESSION_RENEWAL_STEP_TIMEOUT_MS = 2000;
const SESSION_RENEWAL_MARGIN_SECONDS = 60;
const NF_JWT_COOKIE = "nf_jwt";
const NF_REFRESH_COOKIE = "nf_refresh";
const UPSTREAM_ENV_HEADER = "X-FlipForge-Upstream-Env";

// Non-secret marker of which backend environment this deploy's gateway is configured for, so a deploy preview can
// be checked from outside without credentials. It is derived only from configuration and never contains the
// backend URL or token:
//   none       - the bridge is disabled or the backend URL/token is not configured (no upstream is reachable)
//   staging    - FLIPFORGE_API_UPSTREAM_ENVIRONMENT=staging
//   production - FLIPFORGE_API_UPSTREAM_ENVIRONMENT=production
//   unlabeled  - an upstream is configured but not labelled
// A label that contradicts the deploy context (a non-production deploy labelled production, or production labelled
// staging) fails closed: no upstream call is made.
export function upstreamEnvironment(env = process.env, { requireBridge = true } = {}) {
  const bridge = String(env.FLIPFORGE_API_BRIDGE_ENABLED || "").toLowerCase() === "true";
  const configured = Boolean(String(env.FLIPFORGE_API_BASE_URL || "").trim() && String(env.FLIPFORGE_API_SERVICE_TOKEN || "").trim());
  if (!configured || (requireBridge && !bridge)) return "none";
  const label = String(env.FLIPFORGE_API_UPSTREAM_ENVIRONMENT || "").trim().toLowerCase();
  return label === "staging" || label === "production" ? label : "unlabeled";
}

function deployContext(context) {
  const value = context?.deploy?.context ?? globalThis.Netlify?.context?.deploy?.context;
  return value === undefined || value === null || value === "" ? null : String(value).toLowerCase();
}

function upstreamEnvironmentMismatch(upstream, context) {
  const deploy = deployContext(context);
  if (deploy === null) return false;
  if (deploy !== "production" && upstream === "production") return true;
  return deploy === "production" && upstream === "staging";
}

function withUpstreamEnvironment(response, upstream) {
  response.headers.set(UPSTREAM_ENV_HEADER, upstream);
  return response;
}

function upstreamMismatchResponse(request, upstream) {
  const response = identityFailureResponse(request, "UPSTREAM_ENVIRONMENT_MISMATCH",
    "The FlipForge service is not available on this deploy.");
  return withUpstreamEnvironment(response, upstream);
}

if (typeof legacyHandler !== "function") {
  throw new Error("FlipForge authoritative gateway core is unavailable.");
}

function headerObject(request) {
  const headers = {};
  for (const [name, value] of request.headers.entries()) headers[name] = value;
  return headers;
}

function queryObject(url) {
  const parameters = {};
  for (const [name, value] of url.searchParams.entries()) parameters[name] = value;
  return parameters;
}

async function legacyEvent(request) {
  const url = new URL(request.url);
  const method = String(request.method || "GET").toUpperCase();
  const body = method === "GET" || method === "HEAD" ? "" : await request.text();
  return {
    httpMethod: method,
    path: url.pathname,
    headers: headerObject(request),
    multiValueHeaders: {},
    queryStringParameters: queryObject(url),
    rawQuery: url.search.startsWith("?") ? url.search.slice(1) : url.search,
    body
  };
}

function gatewayRequest(request) {
  const url = new URL(request.url);
  const method = String(request.method || "GET").toUpperCase();
  if (method !== "GET" || url.pathname !== MARKET_VIEW_PATH) return request;

  // Netlify can resolve the wildcard /api/v1/* function before the dedicated
  // Market View function. Rewrite the canonical customer path here as well so
  // the retained fail-closed gateway sees only the already-approved protected
  // opportunity-detail resource. Browser tenant identity remains unavailable.
  url.pathname = MARKET_VIEW_UPSTREAM_PATH;
  url.search = "";
  return new Request(url, request);
}

function signedRoles(user, sourceMetadata) {
  const direct = Array.isArray(user?.roles) ? user.roles : [];
  const metadataRoles = Array.isArray(sourceMetadata?.roles) ? sourceMetadata.roles : [];
  return [...new Set([...direct, ...metadataRoles].map(value => String(value || "").trim()).filter(Boolean))];
}

function membershipFromRoles(roles) {
  if (!roles.includes(ACTIVE_ROLE)) return null;
  const tenantRoles = roles.filter(role => role.startsWith(TENANT_ROLE_PREFIX));
  if (tenantRoles.length !== 1) return null;
  const tenantId = tenantRoles[0].slice(TENANT_ROLE_PREFIX.length);
  if (!SAFE_TENANT_ID.test(tenantId)) return null;
  return { tenantId, access: "active" };
}

function legacyUser(user) {
  if (!user) return null;
  const sourceMetadata = user.appMetadata || user.app_metadata || {};
  const roles = signedRoles(user, sourceMetadata);
  const existingMembership = sourceMetadata && typeof sourceMetadata === "object"
    ? sourceMetadata.flipforge
    : null;
  const roleMembership = membershipFromRoles(roles);
  const appMetadata = {
    ...(sourceMetadata && typeof sourceMetadata === "object" ? sourceMetadata : {}),
    ...(roles.length ? { roles } : {}),
    ...(!existingMembership && roleMembership ? { flipforge: roleMembership } : {})
  };
  return {
    id: user.id,
    sub: user.id,
    email: user.email || null,
    app_metadata: appMetadata
  };
}

function legacyContext(user) {
  return user
    ? { clientContext: { user: legacyUser(user) } }
    : { clientContext: {} };
}

function normalizeHealth(result, event, upstream) {
  if (event.httpMethod !== "GET" || event.path !== "/api/v1/health" || result?.statusCode !== 200) return result;
  try {
    const payload = JSON.parse(result.body || "{}");
    if (payload?.data) {
      payload.data.upstreamEnvironment = upstream;
      payload.data.membershipSource = "netlify-identity-signed-roles";
      payload.data.authenticationTransport = "secure-same-origin-cookie";
      payload.data.membershipRolePattern = "flipforge-active + flipforge-tenant--<tenantId>";
      result.body = JSON.stringify(payload);
    }
  } catch (_) {
    // The retained gateway core already owns the health contract. If parsing
    // ever fails, return its original response rather than inventing state.
  }
  return result;
}

function modernResponse(result) {
  const status = Number.isInteger(result?.statusCode) ? result.statusCode : 500;
  const headers = new Headers();
  for (const [name, value] of Object.entries(result?.headers || {})) {
    if (value !== undefined && value !== null) headers.set(name, String(value));
  }
  return new Response(result?.body || "", { status, headers });
}

function runtimeIdentityHeaders(correlationId) {
  return {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, max-age=0",
    Pragma: "no-cache",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex, nofollow, noarchive",
    "X-Correlation-Id": correlationId
  };
}

function identityFailureResponse(request, code, message) {
  const candidate = String(request.headers.get("x-correlation-id") || "").trim();
  const correlationId = /^[A-Za-z0-9._:-]{1,128}$/.test(candidate) ? candidate : crypto.randomUUID();
  return new Response(JSON.stringify({
    error: {
      code,
      message,
      correlationId
    }
  }), {
    status: 503,
    headers: runtimeIdentityHeaders(correlationId)
  });
}

function jwtExpirySeconds(token) {
  try {
    const part = String(token || "").split(".")[1];
    if (!part) return null;
    const payload = JSON.parse(Buffer.from(part.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
    return Number.isFinite(payload?.exp) ? payload.exp : null;
  } catch (_) {
    return null;
  }
}

async function identityFetch(url, init) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SESSION_RENEWAL_STEP_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function identityEndpoint(request) {
  const configured = getIdentityConfig()?.url;
  return String(configured || new URL("/.netlify/identity", request.url).href).replace(/\/+$/, "");
}

// Access tokens expire after about an hour. When (and only when) the nf_jwt
// cookie is missing or within the renewal margin, exchange the nf_refresh
// cookie once, verify the new access token with Netlify Identity, and return
// that verified user. Valid tokens cost no network call. A revoked, invalid or
// already-rotated refresh token returns null: the request stays fail-closed
// (401) and existing cookies are left alone, so a concurrent request that lost
// a refresh race cannot erase the session another request just renewed.
// Renewal never grants access by itself; tenant membership still comes only
// from the Netlify-signed roles on the verified user.
async function renewedSessionUser(request, context) {
  const cookies = context?.cookies || globalThis.Netlify?.context?.cookies;
  if (!cookies || typeof cookies.get !== "function") return null;
  const refreshToken = cookies.get(NF_REFRESH_COOKIE);
  if (!refreshToken) return null;
  const accessToken = cookies.get(NF_JWT_COOKIE);
  const expiresAt = accessToken ? jwtExpirySeconds(accessToken) : null;
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (expiresAt !== null && expiresAt - nowSeconds > SESSION_RENEWAL_MARGIN_SECONDS) return null;

  const identityUrl = identityEndpoint(request);
  const tokenResponse = await identityFetch(`${identityUrl}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken }).toString()
  });
  if (!tokenResponse.ok) return null;
  const tokens = await tokenResponse.json().catch(() => null);
  const freshAccess = typeof tokens?.access_token === "string" ? tokens.access_token : "";
  if (!freshAccess) return null;

  const userResponse = await identityFetch(`${identityUrl}/user`, {
    headers: { Authorization: `Bearer ${freshAccess}` }
  });
  if (!userResponse.ok) return null;
  const verified = await userResponse.json().catch(() => null);
  if (!verified || typeof verified.id !== "string" || !verified.id) return null;

  if (typeof cookies.set === "function") {
    cookies.set({ name: NF_JWT_COOKIE, value: freshAccess, httpOnly: false, secure: true, path: "/", sameSite: "Lax" });
    if (typeof tokens.refresh_token === "string" && tokens.refresh_token) {
      cookies.set({ name: NF_REFRESH_COOKIE, value: tokens.refresh_token, httpOnly: false, secure: true, path: "/", sameSite: "Lax" });
    }
  }
  return verified;
}

async function identityUser(request, context) {
  let timeoutId;
  const lookup = (async () => {
    let renewed = null;
    try {
      renewed = await renewedSessionUser(request, context);
    } catch (_) {
      // Network or configuration failure: fall through to normal verification.
    }
    if (renewed) return renewed;
    return await getUser();
  })();
  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      const error = new Error("Netlify Identity lookup timed out.");
      error.code = "IDENTITY_LOOKUP_TIMEOUT";
      reject(error);
    }, IDENTITY_LOOKUP_TIMEOUT_MS);
  });

  try {
    return await Promise.race([lookup, timeout]);
  } finally {
    clearTimeout(timeoutId);
  }
}

function runtimeIdentityResponse(status, correlationId, data) {
  return new Response(JSON.stringify({
    meta: {
      contractVersion: "1.0",
      generatedAt: new Date().toISOString(),
      correlationId
    },
    data
  }), {
    status,
    headers: runtimeIdentityHeaders(correlationId)
  });
}

function validRuntimeIdentityEnvelope(payload, correlationId) {
  const meta = payload?.meta;
  const data = payload?.data;
  const commit = String(meta?.runtimeBuildCommit || "").trim();
  return Boolean(
    meta &&
    data &&
    meta.contractVersion === "1.0" &&
    meta.authority === "Smart Opportunity" &&
    meta.gradingAuthority === "Existing PSA intelligence" &&
    meta.correlationId === correlationId &&
    meta.runtimeBuildCommitVerified === true &&
    FULL_GIT_SHA.test(commit) &&
    data.runtimeMode === "PRIVATE_HOSTED" &&
    data.status === "ready" &&
    data.transactionAuthority === false
  );
}

async function runtimeIdentity(request) {
  const correlationId = crypto.randomUUID();
  const method = String(request.method || "GET").toUpperCase();
  if (method !== "GET") {
    return runtimeIdentityResponse(405, correlationId, {
      service: "flipforge-runtime-identity-gateway",
      status: "method-not-allowed",
      runtimeBuildCommit: null,
      runtimeBuildCommitVerified: false,
      transactionAuthority: false
    });
  }

  const baseUrl = String(process.env.FLIPFORGE_API_BASE_URL || "").trim().replace(/\/+$/, "");
  const serviceToken = String(process.env.FLIPFORGE_API_SERVICE_TOKEN || "").trim();
  if (!baseUrl || !serviceToken) {
    return runtimeIdentityResponse(503, correlationId, {
      service: "flipforge-runtime-identity-gateway",
      status: "upstream-not-configured",
      runtimeBuildCommit: null,
      runtimeBuildCommitVerified: false,
      authorityVerified: false,
      backendUrlExposed: false,
      serviceTokenExposed: false,
      transactionAuthority: false
    });
  }

  try {
    const signing = requestSigning.signingConfig();
    if (!signing.ok) throw new Error("REQUEST_SIGNING_MISCONFIGURED");
    const healthUrl = `${baseUrl}/api/v1/health`;
    const response = await fetch(healthUrl, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${serviceToken}`,
        "X-Correlation-Id": correlationId,
        ...(signing.enabled
          ? requestSigning.signingHeaders({ secret: signing.secret, method: "GET", url: healthUrl, tenantId: "", idempotencyKey: "", body: "" })
          : {})
      },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(RUNTIME_IDENTITY_TIMEOUT_MS)
    });
    if (!response.ok) throw new Error("UPSTREAM_HEALTH_REJECTED");

    const text = await response.text();
    if (Buffer.byteLength(text, "utf8") > 200_000) throw new Error("UPSTREAM_HEALTH_TOO_LARGE");
    const payload = JSON.parse(text);
    if (!validRuntimeIdentityEnvelope(payload, correlationId)) throw new Error("UPSTREAM_IDENTITY_INVALID");

    return runtimeIdentityResponse(200, correlationId, {
      service: "flipforge-runtime-identity-gateway",
      status: "verified",
      runtimeBuildCommit: payload.meta.runtimeBuildCommit,
      runtimeBuildCommitVerified: true,
      authority: "Smart Opportunity",
      gradingAuthority: "Existing PSA intelligence",
      authorityVerified: true,
      runtimeMode: "PRIVATE_HOSTED",
      backendUrlExposed: false,
      serviceTokenExposed: false,
      transactionAuthority: false
    });
  } catch (_) {
    return runtimeIdentityResponse(503, correlationId, {
      service: "flipforge-runtime-identity-gateway",
      status: "unavailable",
      runtimeBuildCommit: null,
      runtimeBuildCommitVerified: false,
      authorityVerified: false,
      backendUrlExposed: false,
      serviceTokenExposed: false,
      transactionAuthority: false
    });
  }
}

export default async function flipForgeApi(request, context) {
  const requestUrl = new URL(request.url);
  if (requestUrl.pathname === RUNTIME_IDENTITY_PATH) {
    const probeUpstream = upstreamEnvironment(process.env, { requireBridge: false });
    if (upstreamEnvironmentMismatch(probeUpstream, context)) return upstreamMismatchResponse(request, probeUpstream);
    return withUpstreamEnvironment(await runtimeIdentity(request), probeUpstream);
  }

  const upstream = upstreamEnvironment();
  const effectiveRequest = gatewayRequest(request);
  const event = await legacyEvent(effectiveRequest);
  const publicHealth = event.httpMethod === "GET" && event.path === "/api/v1/health";
  if (!publicHealth && upstreamEnvironmentMismatch(upstream, context)) return upstreamMismatchResponse(request, upstream);

  // Current Netlify Identity stores the signed session in secure nf_jwt /
  // nf_refresh cookies. getUser() verifies that session inside the modern
  // Netlify runtime. Tenant membership is derived only from owner-managed,
  // Netlify-signed roles; the browser cannot choose a tenant or mark itself active.
  let user = null;
  if (!publicHealth) {
    try {
      user = await identityUser(request, context);
    } catch (error) {
      const timedOut = error?.code === "IDENTITY_LOOKUP_TIMEOUT";
      return withUpstreamEnvironment(identityFailureResponse(
        request,
        timedOut ? "IDENTITY_SERVICE_TIMEOUT" : "IDENTITY_SERVICE_UNAVAILABLE",
        timedOut
          ? "FlipForge sign-in verification did not respond in time. Please retry the request."
          : "FlipForge sign-in verification is temporarily unavailable."
      ), upstream);
    }
  }

  const result = await legacyHandler(event, legacyContext(user));
  return withUpstreamEnvironment(modernResponse(normalizeHealth(result, event, upstream)), upstream);
}

export const config = {
  path: "/api/v1/*"
};
