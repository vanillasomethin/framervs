import type { Metadata } from "next";
import { PageShell } from "@/components/sites/vanillasomethin/projects/PageShell";
import { PageTitle } from "@/components/sites/vanillasomethin/projects/PageTitle";

// Built as public/404.html (scripts/build-site.mjs). The host serves it with a 404
// status for any address that doesn't exist, so search engines never index a
// missing page as a copy of the homepage. (Next.js adds the noindex tag itself.)
export const metadata: Metadata = {
  title: { absolute: "Page not found | Vanilla & Somethin'" },
  description: "This page doesn't exist. Explore our architecture and interior design work, or get in touch.",
};

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/project-showcase/", label: "Our work" },
  { href: "/blog/", label: "Journal" },
  { href: "/contact/", label: "Contact" },
];

export default function NotFound() {
  return (
    <PageShell>
      <section className="vs-frame px-5 pt-[97px] pb-24 min-[810px]:pt-[76px] min-[1200px]:pt-[100px]">
        <PageTitle text="Page not found" />
        <p className="vs-body mx-auto mt-5 w-full text-center text-vs-fg min-[810px]:w-[600px]">
          The page you were looking for has moved or no longer exists. These will get you back on track.
        </p>
        <nav aria-label="Popular pages" className="mt-10 flex flex-wrap justify-center gap-3">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} className="vs-label rounded-full border border-vs-muted/40 px-5 py-2 text-vs-fg transition-colors hover:border-vs-fg">
              {l.label}
            </a>
          ))}
        </nav>
      </section>
    </PageShell>
  );
}
