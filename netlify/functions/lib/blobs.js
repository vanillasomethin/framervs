// Key-value storage for the functions, on whichever host runs them.
//
//  - Cloudflare Pages: an R2 bucket bound as STUDIO_BUCKET (functions/_middleware.js
//    passes the bindings in). Each store is a key prefix: "studio/c/leads".
//  - Netlify: Netlify Blobs (the original host).
//  - Local development and tests: plain JSON files under STUDIO_LOCAL_DIR.
//
// One interface for all three, matching the part of @netlify/blobs the functions use:
//   get(key, { type: "json" })            -> value | null
//   getWithMetadata(key, { type: "json" }) -> { data, etag } | null
//   setJSON(key, value, { onlyIfMatch, onlyIfNew }) -> { modified, etag }
//   delete(key)
//   list() -> { blobs: [{ key }] }
// onlyIfMatch / onlyIfNew make writes conditional, so two people saving at the same
// moment can't silently overwrite each other (see mutate() in store.js).

const crypto = require("crypto");

const cloudflareEnv = () => globalThis.__VS_CF_ENV || null;
const onCloudflare = () => Boolean(cloudflareEnv());

const fileStore = (dir, name) => {
  // Required lazily: only local development and tests use the file system.
  const fs = require("fs");
  const path = require("path");
  const root = name === "studio" ? dir : path.join(dir, `_${name}`); // "studio" keeps its old layout
  fs.mkdirSync(root, { recursive: true });
  const file = (key) => path.join(root, `${encodeURIComponent(key)}.json`);
  const etag = (text) => crypto.createHash("md5").update(text).digest("hex");
  const read = (key) => {
    try {
      return fs.readFileSync(file(key), "utf8");
    } catch {
      return null;
    }
  };
  return {
    async get(key) {
      const text = read(key);
      return text === null ? null : JSON.parse(text);
    },
    async getWithMetadata(key) {
      const text = read(key);
      return text === null ? null : { data: JSON.parse(text), etag: etag(text) };
    },
    async setJSON(key, value, options = {}) {
      const current = read(key);
      if (options.onlyIfNew && current !== null) return { modified: false };
      if (options.onlyIfMatch && (current === null || etag(current) !== options.onlyIfMatch)) return { modified: false };
      const text = JSON.stringify(value);
      fs.writeFileSync(file(key), text);
      return { modified: true, etag: etag(text) };
    },
    async delete(key) {
      try {
        fs.unlinkSync(file(key));
      } catch {
        /* already gone */
      }
    },
    async list() {
      return { blobs: fs.readdirSync(root).filter((f) => f.endsWith(".json")).map((f) => ({ key: decodeURIComponent(f.slice(0, -5)) })) };
    },
  };
};

const r2Store = (bucket, name) => {
  const k = (key) => `${name}/${key}`;
  return {
    async get(key) {
      const object = await bucket.get(k(key));
      return object ? object.json() : null;
    },
    async getWithMetadata(key) {
      const object = await bucket.get(k(key));
      return object ? { data: await object.json(), etag: object.etag } : null;
    },
    async setJSON(key, value, options = {}) {
      const put = { httpMetadata: { contentType: "application/json" } };
      // R2 conditional writes: put() returns null when the condition fails.
      if (options.onlyIfMatch) put.onlyIf = { etagMatches: options.onlyIfMatch };
      else if (options.onlyIfNew) put.onlyIf = new Headers({ "If-None-Match": "*" });
      const result = await bucket.put(k(key), JSON.stringify(value), put);
      return result ? { modified: true, etag: result.etag } : { modified: false };
    },
    async delete(key) {
      await bucket.delete(k(key));
    },
    async list() {
      const blobs = [];
      let cursor;
      do {
        const page = await bucket.list({ prefix: `${name}/`, cursor });
        blobs.push(...page.objects.map((o) => ({ key: o.key.slice(name.length + 1) })));
        cursor = page.truncated ? page.cursor : undefined;
      } while (cursor);
      return { blobs };
    },
  };
};

const netlifyStore = (name, event) => {
  // Not a literal require: Cloudflare's bundler must not try to include it.
  // netlify.toml lists it under external_node_modules so Netlify still ships it.
  const moduleName = "@netlify/blobs";
  const { getStore, connectLambda } = require(moduleName);
  if (event) connectLambda(event);
  // Strong consistency needs an uncached edge URL that this Lambda-compatible runtime
  // doesn't have; conditional ETag writes still protect updates.
  return getStore({ name });
};

/** The named store ("studio", "pagespeed") on whichever host is running. */
const getStore = (name, event) => {
  if (process.env.STUDIO_LOCAL_DIR) return fileStore(process.env.STUDIO_LOCAL_DIR, name);
  const env = cloudflareEnv();
  if (env) {
    if (!env.STUDIO_BUCKET) throw new Error("Storage is not set up: bind an R2 bucket as STUDIO_BUCKET in the Cloudflare Pages project.");
    return r2Store(env.STUDIO_BUCKET, name);
  }
  return netlifyStore(name, event);
};

module.exports = { getStore, onCloudflare };
