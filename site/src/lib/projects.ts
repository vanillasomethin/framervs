import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PROJECTS, type GalleryImage, type Project, type RichNode } from "@/components/sites/vanillasomethin/data-projects";

// The showcase lists the ten designed case studies (data-projects.ts) plus every
// project added in the admin (Website > Portfolio) that has a main photo, rendered
// with the same template. Those come from public/content.json, which the
// admin publishes; Netlify rebuilds the site on every publish. Server-only (reads files).
//
// The ten case studies are edited in the admin too: a published Showcase record with
// the same slug overrides the designed page's text, facts, story and photos. What the
// admin doesn't manage (Pipe Nova's video, photo cropping, heading style) is kept from
// data-projects.ts, which also stays the fallback for any field left empty.

// focus: "x% y%" picked in the admin (what must stay in view when the frame crops). fit "contain": never crop.
type CmsImage = { src?: string; alt?: string; type?: string; kind?: string; category?: string; mediaType?: string; focus?: string; fit?: string };

const FOCUS = /^\d{1,3}(\.\d+)?% \d{1,3}(\.\d+)?%$/;
const focusOf = (img?: CmsImage) => (img?.focus && FOCUS.test(img.focus) ? img.focus : undefined);
const fitOf = (img?: CmsImage): "contain" | undefined => (img?.fit === "contain" ? "contain" : undefined);
type CmsProject = {
  slug?: string;
  title?: string;
  status?: string;
  layout?: string;
  category?: string;
  location?: string;
  year?: string;
  client?: string;
  summary?: string;
  seoDescription?: string;
  /** "Hide from search engines" in the admin. */
  noindex?: boolean;
  cover?: CmsImage;
  /** "Main video" in the admin: plays at the top of the page instead of the cover. */
  video?: { src?: string } | null;
  body?: string;
  gallery?: CmsImage[];
};

export type ShowcaseProject = Project & { fromCms?: { seoDescription: string; noindex?: boolean } };

const IMAGE = /\.(jpe?g|png|webp|avif|gif)(\?.*)?$/i;

const cmsProjects = (): CmsProject[] => {
  const file = join(process.cwd(), "..", "public", "content.json");
  if (!existsSync(file)) return [];
  try {
    return JSON.parse(readFileSync(file, "utf8"))?.cms?.projects ?? [];
  } catch {
    return [];
  }
};

const clean = (s: string) => s.replace(/\*\*|__|`/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/^[-*]\s+/gm, "").trim();

/** One paragraph; a leading "**Lead**" becomes the bold lead-in the template shows. */
const paragraph = (text: string): RichNode => {
  const lead = text.match(/^\*\*([^*]+)\*\*\s*([\s\S]*)$/);
  return lead && lead[2].trim() ? { type: "p", lead: lead[1].trim(), text: clean(lead[2]) } : { type: "p", text: clean(text) };
};

/** "## Heading" lines become headings, everything else paragraphs (markdown emphasis dropped). */
const storyNodes = (body: string, boldHeadings = false): RichNode[] =>
  body
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .flatMap((block): RichNode[] => {
      const lines = block.split("\n");
      const heading = lines[0].match(/^#{1,6}\s+(.*)$/);
      const nodes: RichNode[] = [];
      if (heading) nodes.push(boldHeadings ? { type: "h5", text: clean(heading[1]), bold: true } : { type: "h5", text: clean(heading[1]) });
      const rest = (heading ? lines.slice(1) : lines).join("\n").trim();
      if (rest) nodes.push(paragraph(rest));
      return nodes;
    });

const VIDEO = /\.(mp4|webm)(\?.*)?$/i;
const MODEL = /\.glb(\?.*)?$/i;

/** Photos, videos and 3D models from the admin gallery, in order (PDFs and documents are left out). */
const mediaOf = (p: CmsProject): GalleryImage[] =>
  (p.gallery || []).flatMap((g): GalleryImage[] => {
    const src = g.src || "";
    if (!src || g.type === "pdf" || g.kind === "document") return [];
    if (g.kind === "model" || g.mediaType === "model/gltf-binary" || MODEL.test(src)) return [{ src, kind: "model", alt: g.alt || "" }];
    if (g.kind === "video" || /^video\//.test(g.mediaType || "") || VIDEO.test(src)) return [{ src, kind: "video", alt: g.alt || "" }];
    if (!IMAGE.test(src)) return [];
    const position = focusOf(g);
    const fit = fitOf(g);
    return [{ src, alt: g.alt || "", ...(position ? { position } : {}), ...(fit ? { fit } : {}) }];
  });

/** The first photo goes above the story; everything else (photos, videos, models) into the gallery. */
const splitMedia = (p: CmsProject) => {
  const media = mediaOf(p);
  const at = media.findIndex((m) => !m.kind);
  return at === -1 ? { behind: undefined, gallery: media } : { behind: media[at], gallery: media.filter((_, i) => i !== at) };
};

/** A designed case study with its admin record's edits applied. */
const withEdits = (d: Project, p: CmsProject): ShowcaseProject => {
  const body = (p.body || "").trim();
  let overview = d.overview;
  let behind = d.behind;
  if (body) {
    // Text before the first heading is the Overview paragraph on pages that have one.
    const blocks = body.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
    const first = blocks.findIndex((b) => /^#{1,6}\s/.test(b));
    const intro = d.overview !== undefined ? blocks.slice(0, first === -1 ? blocks.length : first) : [];
    if (d.overview !== undefined) overview = intro.map(clean).join("\n\n") || undefined;
    const story = storyNodes(blocks.slice(intro.length).join("\n\n"), d.behind.some((n) => n.type === "h5" && n.bold));
    behind = [...story, ...d.behind.filter((n) => n.type === "video")];
  }
  const { behind: first, gallery: rest } = splitMedia(p);
  const crop = new Map(d.gallery.map((g) => [g.src, g.position]));
  return {
    ...d,
    name: p.title || d.name,
    client: p.client || d.client,
    category: p.category || d.category,
    location: p.location || d.location,
    year: p.year || d.year,
    description: p.summary || d.description,
    overview,
    behind,
    cover: p.cover?.src || d.cover,
    coverPosition: focusOf(p.cover) || (p.cover?.src && p.cover.src !== d.cover ? "50% 50%" : d.coverPosition),
    coverFocus: focusOf(p.cover),
    coverFit: fitOf(p.cover),
    heroVideo: p.video?.src || d.heroVideo,
    behindImage: first ? first.src : d.behindImage,
    behindPosition: first?.position,
    behindFit: first?.fit,
    gallery: first || rest.length ? rest.map((g) => (g.kind ? g : { ...g, position: g.position || crop.get(g.src) })) : d.gallery,
    // The admin's noindex applies to an edited designed project too (its title and description still come
    // from its own SEO file, so this carries only the flag).
    fromCms: { seoDescription: p.seoDescription || p.summary || "", noindex: p.noindex === true },
  };
};

const fromCms = (p: CmsProject): ShowcaseProject | null => {
  const slug = (p.slug || "").trim();
  const cover = p.cover?.src || "";
  if (!slug || !p.title || !cover) return null;
  const { behind, gallery } = splitMedia(p);
  return {
    slug,
    name: p.title,
    client: p.client || "",
    category: p.category || "",
    location: p.location || "",
    year: p.year || "",
    description: p.summary || "",
    cover,
    heroVideo: p.video?.src || undefined,
    coverPosition: focusOf(p.cover) || "50% 50%",
    coverFocus: focusOf(p.cover),
    coverFit: fitOf(p.cover),
    behindImage: behind?.src || cover,
    behindPosition: behind ? behind.position : focusOf(p.cover),
    behindFit: behind ? behind.fit : fitOf(p.cover),
    behind: storyNodes(p.body || ""),
    gallery,
    others: ["", ""],
    fromCms: { seoDescription: p.seoDescription || p.summary || "", noindex: p.noindex === true },
  };
};

let cache: ShowcaseProject[] | null = null;

/** Admin-added showcase projects first (newest work), then the ten case studies. */
export function allProjects(): ShowcaseProject[] {
  if (cache) return cache;
  const designed = new Set(PROJECTS.map((p) => p.slug));
  // Every published project with a main photo (its old "Page design" setting no longer matters).
  const showcase = cmsProjects().filter((p) => p.status === "published" && Boolean(p.cover?.src));
  const edits = new Map(showcase.filter((p) => designed.has((p.slug || "").trim())).map((p) => [(p.slug || "").trim(), p]));
  const added = showcase
    .map(fromCms)
    .filter((p): p is ShowcaseProject => Boolean(p) && !designed.has((p as ShowcaseProject).slug));
  const list: ShowcaseProject[] = [...added, ...PROJECTS.map((d) => (edits.has(d.slug) ? withEdits(d, edits.get(d.slug) as CmsProject) : d))];
  // "Other project" cards: the designed pages keep their own; added ones show the next two.
  // Keyed on "added in the CMS", not on fromCms: a CMS edit of a designed project also carries
  // fromCms (for its noindex flag) but must keep the designed page's own "other project" cards.
  const addedSlugs = new Set(added.map((p) => p.slug));
  cache = list.map((p, i) => {
    if (!addedSlugs.has(p.slug)) return p;
    // Related projects: the same kind of work first (Commercial next to Commercial, Residential next to
    // Residential), never a page held out of search, then whatever follows in the list.
    const kind = (c: string) => c.split(/\s+-\s+/)[0].trim().toLowerCase();
    const candidates = list.filter((q) => q.slug !== p.slug && !q.fromCms?.noindex);
    const same = candidates.filter((q) => kind(q.category) === kind(p.category));
    const rest = [...list.slice(i + 1), ...list.slice(0, i)].filter((q) => candidates.includes(q) && !same.includes(q));
    const [a, b] = [...same, ...rest];
    return { ...p, others: [a.slug, b.slug] as [string, string] };
  });
  return cache;
}

export const findProject = (slug: string) => allProjects().find((p) => p.slug === slug);
