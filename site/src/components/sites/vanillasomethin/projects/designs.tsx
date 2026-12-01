import Image from "next/image";
import type { GalleryImage, Project, RichNode } from "../data-projects";
import { Reveal } from "../primitives/Reveal";
import { Marquee } from "./Marquee";
import { OtherProjectCard } from "./OtherProjectCard";
import { RichText } from "./RichText";

// Two alternative designs for showcase projects, chosen per project in the admin
// ("Showcase design"). Same fonts, colours, reveals and "Other project" ending as the
// case-study template, so every project still reads as the same studio:
//
//  - Editorial: full-bleed cover with the title over it, a facts strip, a large intro,
//    then the story in numbered chapters, each followed by a photo, and a photo grid.
//  - Photo story: a compact header, then the photos in one tall column beside a sticky
//    story column (story first on phones), for projects told mainly through images.

export type ProjectDesign = "case-study" | "editorial" | "photo-story";

type Chapter = { heading?: string; nodes: RichNode[] };

/** Split the story at its headings: one chapter per "## Heading" (text before the first is its own). */
const chaptersOf = (nodes: RichNode[]): Chapter[] => {
  const chapters: Chapter[] = [];
  for (const n of nodes) {
    if (n.type === "h5") chapters.push({ heading: n.text, nodes: [] });
    else if (chapters.length) chapters[chapters.length - 1].nodes.push(n);
    else chapters.push({ nodes: [n] });
  }
  return chapters.filter((c) => c.heading || c.nodes.length);
};

const facts = (p: Project) =>
  [
    ["Year", p.year],
    ["Category", p.category],
    ["Client", p.client],
    ["Location", p.location],
  ].filter(([, v]) => v) as [string, string][];

function Photo({ image, alt, className, sizes = "(max-width: 809px) 100vw, 1400px" }: { image: GalleryImage; alt: string; className: string; sizes?: string }) {
  return (
    <Reveal from={{ opacity: 0, y: 40 }} duration={0.8} bounce={0} delay={0} amount={0.1} className={`relative overflow-hidden ${className}`}>
      <Image src={image.src} alt={alt} fill loading="lazy" sizes={sizes} className="object-cover" style={image.position ? { objectPosition: image.position } : undefined} />
    </Reveal>
  );
}

function OtherProjects({ others }: { others: Project[] }) {
  if (!others.length) return null;
  return (
    <section className="vs-frame pt-[112px] pb-[60px] min-[810px]:pt-[236px] min-[810px]:pb-[100px]">
      <Marquee text="Other project" />
      <div className="mt-[72px] grid grid-cols-1 gap-5 px-10 min-[810px]:mt-20 min-[810px]:grid-cols-2 min-[1200px]:px-5">
        {others.map((p) => (
          <OtherProjectCard key={p.slug} project={p} />
        ))}
      </div>
    </section>
  );
}

/** Editorial: cover-led, chaptered story with a photo after each chapter. */
export function ProjectEditorial({ project, others }: { project: Project; others: Project[] }) {
  const chapters = chaptersOf(project.behind);
  const photos: GalleryImage[] = [{ src: project.behindImage }, ...project.gallery].filter((g, i, all) => g.src && g.src !== project.cover && all.findIndex((x) => x.src === g.src) === i);
  const between = photos.slice(0, chapters.length);
  const grid = photos.slice(chapters.length);
  const label = [project.category, project.location].filter(Boolean).join(" · ");

  return (
    <>
      <section className="relative h-[78vh] min-h-[520px] w-full overflow-hidden min-[810px]:h-[92vh]">
        <Image src={project.cover} alt={project.name} fill priority sizes="100vw" className="object-cover" style={{ objectPosition: project.coverPosition }} />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
        <div className="vs-frame absolute inset-x-0 bottom-0 px-5 pb-10 min-[810px]:pb-16">
          <Reveal trigger="mount" delay={0.1}>
            {label ? <p className="vs-label text-vs-card-text/80">{label}</p> : null}
            <h1 className="mt-3 max-w-[14ch] font-grotesk text-[44px] leading-[1.05] font-bold tracking-[0.01em] text-vs-card-text uppercase min-[810px]:text-[80px] min-[1200px]:text-[112px]">
              {project.name}
            </h1>
          </Reveal>
        </div>
      </section>

      <section className="vs-frame px-5 pt-10 min-[810px]:pt-16">
        <dl className="grid grid-cols-2 gap-px overflow-hidden border-y border-vs-muted/30 min-[810px]:grid-cols-4">
          {facts(project).map(([k, v]) => (
            <div key={k} className="flex flex-col gap-2 py-5 min-[810px]:py-6">
              <dt className="vs-body text-vs-muted">{k}</dt>
              <dd className="vs-h5 text-vs-fg">{v}</dd>
            </div>
          ))}
        </dl>
        <Reveal className="mx-auto mt-16 max-w-[900px] min-[810px]:mt-24">
          <p className="font-grotesk text-[26px] leading-[1.35] font-medium text-vs-fg min-[810px]:text-[36px]">{project.description}</p>
          {project.overview ? <p className="mt-8 font-inter text-[20px] leading-[1.5] font-light text-vs-muted">{project.overview}</p> : null}
        </Reveal>
      </section>

      {chapters.map((c, i) => (
        <section key={i} className="vs-frame px-5 pt-20 min-[810px]:pt-28">
          <div className="flex flex-col gap-6 min-[1200px]:flex-row min-[1200px]:gap-5">
            <Reveal className="min-[1200px]:sticky min-[1200px]:top-28 min-[1200px]:flex-1 min-[1200px]:self-start">
              <p className="font-grotesk text-[56px] leading-none font-bold text-vs-muted/40 min-[810px]:text-[80px]">{String(i + 1).padStart(2, "0")}</p>
              {c.heading ? <h2 className="vs-h5 mt-4 max-w-[420px] text-vs-fg">{c.heading}</h2> : null}
            </Reveal>
            <Reveal className="w-full min-[1200px]:w-[680px] min-[1200px]:shrink-0">
              <RichText nodes={c.nodes} />
            </Reveal>
          </div>
          {between[i] ? (
            <Photo
              image={between[i]}
              alt={`${project.name}: ${c.heading || "photo"}`}
              className={`mt-14 min-[810px]:mt-20 ${i % 2 ? "ml-auto h-[420px] w-full min-[810px]:h-[640px] min-[1200px]:w-[78%]" : "h-[420px] w-full min-[810px]:h-[720px]"}`}
            />
          ) : null}
        </section>
      ))}

      {grid.length ? (
        <section className="vs-frame px-5 pt-20 min-[810px]:pt-28">
          {/* Pairs; with an odd count the first photo runs full width, so no row is left half empty. */}
          <div className="grid grid-cols-1 gap-5 min-[810px]:grid-cols-2">
            {grid.map((g, i) => (
              <Photo
                key={g.src + i}
                image={g}
                alt={`${project.name} ${i + 1}`}
                sizes={i === 0 && grid.length % 2 ? "(max-width: 809px) 100vw, 1400px" : "(max-width: 809px) 100vw, 50vw"}
                className={i === 0 && grid.length % 2 ? "h-[420px] min-[810px]:col-span-2 min-[810px]:h-[640px]" : "h-[420px] min-[810px]:h-[720px]"}
              />
            ))}
          </div>
        </section>
      ) : null}

      <OtherProjects others={others} />
    </>
  );
}

/** Photo story: compact header, then photos in a tall column beside a sticky story. */
export function ProjectPhotoStory({ project, others }: { project: Project; others: Project[] }) {
  const photos: GalleryImage[] = [{ src: project.cover, position: project.coverPosition }, { src: project.behindImage }, ...project.gallery].filter((g, i, all) => g.src && all.findIndex((x) => x.src === g.src) === i);

  return (
    <>
      <section className="vs-frame px-5 pt-[97px] min-[810px]:pt-[76px] min-[1200px]:pt-[100px]">
        <div className="flex flex-col gap-8 border-b border-vs-muted/30 pb-10 min-[1200px]:flex-row min-[1200px]:items-end min-[1200px]:gap-5">
          <Reveal trigger="mount" className="min-[1200px]:flex-1">
            <h1 className="font-grotesk text-[40px] leading-[1.1] font-bold tracking-[0.01em] text-vs-inverse uppercase min-[810px]:text-[64px] min-[1200px]:text-[80px]">{project.name}</h1>
          </Reveal>
          <Reveal trigger="mount" delay={0.15} className="w-full min-[1200px]:w-[520px] min-[1200px]:shrink-0">
            <p className="vs-body text-vs-fg">{project.description}</p>
            <dl className="mt-6 grid grid-cols-2 gap-x-8 gap-y-4">
              {facts(project).map(([k, v]) => (
                <div key={k}>
                  <dt className="font-inter text-[13px] leading-[1.4] font-light text-vs-muted">{k}</dt>
                  <dd className="vs-body text-vs-fg">{v}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </div>
      </section>

      <section className="vs-frame px-5 pt-10 min-[810px]:pt-16">
        <div className="flex flex-col gap-12 min-[1200px]:flex-row min-[1200px]:gap-10">
          <div className="min-[1200px]:w-[400px] min-[1200px]:shrink-0">
            <div className="min-[1200px]:sticky min-[1200px]:top-28">
              <h2 className="vs-h5 text-vs-muted">[THE STORY]</h2>
              {project.overview ? <p className="mt-6 font-inter text-[18px] leading-[1.55] font-light text-vs-fg">{project.overview}</p> : null}
              <div className="mt-6 [&_p]:text-[17px] [&_h5]:text-[20px]">
                <RichText nodes={project.behind} />
              </div>
            </div>
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-5">
            {photos.map((g, i) => (
              <Photo
                key={g.src + i}
                image={g}
                alt={`${project.name} ${i + 1}`}
                sizes="(max-width: 1199px) 100vw, 900px"
                className={i === 0 ? "h-[460px] min-[810px]:h-[760px]" : i % 3 === 2 ? "h-[360px] min-[810px]:h-[520px]" : "h-[420px] min-[810px]:h-[680px]"}
              />
            ))}
          </div>
        </div>
      </section>

      <OtherProjects others={others} />
    </>
  );
}
