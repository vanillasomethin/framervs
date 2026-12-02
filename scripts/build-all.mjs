// Builds the whole website into public/, the same way on every machine and host
// (Cloudflare Workers Builds, Netlify, Windows, macOS, Linux):
//
//   npm run build        (or: node scripts/build-all.mjs)
//
//  1. site/          home, works, project, team, contact and 404 pages (Next.js)
//  2. content.json   journal, portfolio, updates and shop pages
//  3. cost guides    generated cost-guide pages and sitemap entries
//  4. vs-calculator/ the /estimator app, copied to public/estimator
//
// Plain Node instead of a shell one-liner, so it doesn't depend on && or rm/cp.

import { execSync } from "node:child_process";
import { cpSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const run = (command, cwd = root) => {
  console.log(`\n> ${command}${cwd === root ? "" : `   (in ${cwd.slice(root.length + 1)})`}`);
  execSync(command, { cwd, stdio: "inherit" });
};

run("node scripts/build-site.mjs");
run("node scripts/build-cms.mjs");
run("node scripts/seo/build-cost-guides.mjs");

const calculator = join(root, "vs-calculator");
run("npm ci --no-audit --no-fund", calculator);
run("npm run build", calculator);
const estimator = join(root, "public", "estimator");
rmSync(estimator, { recursive: true, force: true });
cpSync(join(calculator, "dist"), estimator, { recursive: true });

console.log("\nBuilt the website into public/.");
