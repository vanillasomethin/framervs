// Private studio data (clients, projects, tasks, site logs, photos).
//
// Lives in the host's private storage (Cloudflare R2 or Netlify Blobs), NOT in the repository: content.json is public, this
// must never be. Every collection is one JSON document { rev, items } that is
// updated with optimistic concurrency (ETag), so two people saving at the same
// moment can't silently overwrite each other.
//
// For local development and tests, set STUDIO_LOCAL_DIR to keep the same data
// in plain files instead.

const { getStore } = require("./blobs");

// The "studio" store on whichever host runs the functions (Cloudflare R2, Netlify
// Blobs, or files under STUDIO_LOCAL_DIR for local development and tests).
const getStudioStore = (event) => getStore("studio", event);

const readDoc = async (store, key) => {
  const current = await store.getWithMetadata(key, { type: "json" });
  return current ? current.data : null;
};

// Read-modify-write with retry. fn receives the current document (or null) and
// returns the new one, or undefined to leave it untouched.
const mutate = async (store, key, fn, tries = 6) => {
  for (let attempt = 0; attempt < tries; attempt += 1) {
    const current = await store.getWithMetadata(key, { type: "json" });
    const next = await fn(current ? current.data : null);
    if (next === undefined) return current ? current.data : null;
    const result = await store.setJSON(key, next, current ? { onlyIfMatch: current.etag } : { onlyIfNew: true });
    if (result.modified) return next;
    await new Promise((resolve) => setTimeout(resolve, 40 * (attempt + 1) + Math.random() * 60));
  }
  throw new Error("The studio data was busy. Please try again.");
};

module.exports = { getStudioStore, readDoc, mutate };
