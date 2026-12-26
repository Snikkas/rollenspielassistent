import { getStore } from "@netlify/blobs";

export function corsHeaders(methods) {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": methods,
    "Access-Control-Allow-Headers": "Content-Type, Accept, X-Actor-User, X-Actor-User-Enc, X-Admin-Hash"
  };
}

export function json(data, status = 200, methods = "GET, POST, PATCH, DELETE, OPTIONS") {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders(methods),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      Pragma: "no-cache"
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
