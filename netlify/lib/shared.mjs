import { getStore } from "@netlify/blobs";

const STATIC_ALLOWED_ORIGINS = new Set([
  "https://rollenspielassistent.de",
  "https://www.rollenspielassistent.de",
  "https://rollenspielassistent.netlify.app"
]);

const DEPLOY_PREVIEW_RE = /^https:\/\/deploy-preview-\d+--rollenspielassistent\.netlify\.app$/;
const BRANCH_DEPLOY_RE = /^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?--rollenspielassistent\.netlify\.app$/;
const LOCAL_DEV_RE = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/;
const ALLOWED_HEADERS = "Content-Type, Accept, X-Actor-User, X-Actor-User-Enc, X-Admin-Hash";

export function isAllowedOrigin(origin) {
  const val = String(origin || "").trim();
  if (!val) return false;
  if (STATIC_ALLOWED_ORIGINS.has(val)) return true;
  if (DEPLOY_PREVIEW_RE.test(val)) return true;
  if (BRANCH_DEPLOY_RE.test(val)) return true;
  if (LOCAL_DEV_RE.test(val)) return true;
  return false;
}

export function extractOrigin(req) {
  if (!req) return "";
  if (typeof req === "string") return req.trim();
  if (typeof req.headers?.get === "function") {
    return String(req.headers.get("origin") || "").trim();
  }
  return "";
}

export function corsHeaders(methods, req = null) {
  const origin = extractOrigin(req);
  if (origin) {
    if (!isAllowedOrigin(origin)) {
      return { Vary: "Origin" };
    }
    return {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Methods": methods,
      "Access-Control-Allow-Headers": ALLOWED_HEADERS,
      Vary: "Origin"
    };
  }
  return {
    "Access-Control-Allow-Methods": methods,
    "Access-Control-Allow-Headers": ALLOWED_HEADERS,
    Vary: "Origin"
  };
}

export function preflightResponse(methods, req = null) {
  const origin = extractOrigin(req);
  if (origin && !isAllowedOrigin(origin)) {
    return new Response(null, {
      status: 403,
      headers: {
        Vary: "Origin",
        "X-Content-Type-Options": "nosniff"
      }
    });
  }
  return new Response(null, {
    status: 204,
    headers: {
      ...corsHeaders(methods, req),
      "X-Content-Type-Options": "nosniff"
    }
  });
}

export function applyCors(res, methods, req = null) {
  const headers = new Headers(res.headers);
  for (const key of [...headers.keys()]) {
    if (key.toLowerCase().startsWith("access-control-allow-")) {
      headers.delete(key);
    }
  }
  const cors = corsHeaders(methods, req);
  for (const [key, value] of Object.entries(cors)) {
    headers.set(key, value);
  }
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers
  });
}

export function json(data, status = 200, methods = "GET, POST, PATCH, DELETE, OPTIONS", req = null) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders(methods, req),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      Pragma: "no-cache",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

export function openStore(name) {
  try {
    return getStore({ name, consistency: "strong" });
  } catch (err) {
    console.warn("Blob-Store ohne strong consistency:", name, err);
    return getStore(name);
  }
}

export const int = (v, fallback = 0) => {
  const n = parseInt(v, 10);
  return Number.isNaN(n) ? fallback : n;
};

export async function loadRegistry(store, registryId) {
  try {
    const blob = await store.get(registryId, { type: "json" });
    if (blob && typeof blob === "object" && blob.registry) return blob.registry;
  } catch (err) {
    console.warn("Registry lesen fehlgeschlagen:", registryId, err);
  }
  return {};
}
