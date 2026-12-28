import Image from "next/image";
import type { GalleryImage, Project } from "../data-projects";
import { Reveal } from "../primitives/Reveal";
import { LazyVideo } from "./LazyVideo";
import { Marquee } from "./Marquee";
import { ModelViewer } from "./ModelViewer";
import { OtherProjectCard } from "./OtherProjectCard";
import { PageTitle } from "./PageTitle";
import { ParallaxImage } from "./ParallaxImage";
import { RichText } from "./RichText";

/** An admin gallery label that says nothing ("3", "IMG_0021.jpg") is no alt text: describe the project instead. */
const usableAlt = (alt?: string) => (alt && alt.trim().length > 3 && !/^[\d\s._-]+$/.test(alt.trim()) && !/\.(jpe?g|png|webp|avif|gif)$/i.test(alt.trim()) ? alt.trim() : "");
const where = (project: Project) => [project.name, project.location.split(",")[0].trim()].filter(Boolean).join(", ");

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="vs-body text-vs-fg">{label}</p>
      <p className="vs-h5 text-vs-fg">{value}</p>
    </div>
  );
}

/** Gallery tile with the source's scroll reveal (fades in while unfolding from a tilted, small card).
 *  A tile can hold a photo, a looping video, or a 3D model visitors can turn. */
function GalleryTile({ image, alt, className }: { image: GalleryImage; alt: string; className: string }) {
  if (image.kind === "model") {
    return (
      <Reveal from={{ opacity: 0, y: 40 }} duration={0.8} bounce={0} delay={0} amount={0.1} className={`relative overflow-hidden ${className}`}>
        <ModelViewer src={image.src} alt={usableAlt(image.alt) || alt} className="h-full w-full" />
      </Reveal>
    );
  }
  return (
    <Reveal
      from={{ opacity: 0, scale: 0.2, rotateX: 80 }}
      perspective={1200}
      duration={1}
      bounce={0.1}
      delay={0}
      amount={0.1}
      className={`relative overflow-hidden ${className}`}
    >
      {image.kind === "video" ? (
        <LazyVideo src={image.src} className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <Image
          src={image.src}
          alt={usableAlt(image.alt) || alt}
          fill
          loading="lazy"
          sizes="(max-width: 809px) 100vw, 1400px"
          className={image.fit === "contain" ? "object-contain" : "object-cover"}
          style={image.position ? { objectPosition: image.position } : undefined}
        />
      )}
    </Reveal>
  );
}

/**
 * /project-showcase/<slug>/ - the CMS template:
 * Hero (title + description) -> parallax cover -> [OVERVIEW] year/category/client/location ->
 * wide image + [BEHIND THE DESIGN] rich text -> gallery (full, half, half, full, full) ->
 * OTHER PROJECT ticker with two project cards.
 */
export function ProjectDetail({ project, others, commercial = [] }: { project: Project; others: Project[]; commercial?: Project[] }) {
  const [g1, g2, g3, ...rest] = project.gallery;

  return (
    <>
      {/* Hero + overview */}
      <section className="vs-frame px-5 pt-[97px] min-[810px]:pt-[76px] min-[1200px]:pt-[100px]">
        <PageTitle text={project.name} />
        <Reveal trigger="mount" delay={0.2} className="mx-auto mt-5 w-full text-center min-[810px]:w-[600px]">
          <p className="vs-body text-vs-fg">{project.description}</p>
        </Reveal>

        <div className="mt-10 min-[810px]:mt-20">
          {project.heroVideo ? (
            // Main video: plays muted and looping; the cover is its first frame and the picture search engines see.
            <div className="relative h-[400px] w-full overflow-hidden min-[810px]:h-[600px]">
              <video src={project.heroVideo} poster={project.cover} autoPlay muted loop playsInline preload="metadata" aria-label={project.name} className="absolute inset-0 h-full w-full object-cover" />
            </div>
          ) : (
            <ParallaxImage src={project.cover} alt={where(project)} position={project.coverFocus} fit={project.coverFit} />
          )}
        </div>

        <div className="mt-10 flex flex-col gap-5 min-[810px]:flex-row min-[810px]:gap-0">
          <Reveal className="min-[810px]:flex-1">
            <h2 className="vs-h5 text-vs-muted">[OVERVIEW]</h2>
          </Reveal>
          <Reveal className="flex flex-col gap-10 min-[810px]:flex-1">
            {/* The CMS overview paragraph; empty for most projects but still spaced, as in the source. */}
            <p className="vs-body text-vs-fg">{project.overview ?? ""}</p>
            <div className="grid grid-cols-2 gap-x-10 gap-y-10">
              <Field label="Year" value={project.year} />
              <Field label="Category" value={project.category} />
              <Field label="Client" value={project.client} />
              <Field label="Location" value={project.location} />
            </div>
          </Reveal>
        </div>
      </section>

      {/* Behind the design */}
      <section className="vs-frame px-5 pt-20 min-[810px]:pt-[100px]">
        <div className="relative h-[400px] w-full overflow-hidden min-[810px]:h-[600px]">
          <Image
            src={project.behindImage}
            alt={`${where(project)}, design detail`}
            fill
            loading="lazy"
            sizes="(max-width: 1440px) 100vw, 1400px"
            className={project.behindFit === "contain" ? "object-contain" : "object-cover"}
            style={project.behindPosition ? { objectPosition: project.behindPosition } : undefined}
          />
        </div>
        <div className="mt-10 flex flex-col gap-5 min-[810px]:gap-10 min-[1200px]:flex-row min-[1200px]:gap-5">
          <Reveal className="min-[1200px]:flex-1">
            <h2 className="vs-h5 text-vs-muted">[BEHIND THE DESIGN]</h2>
          </Reveal>
          <Reveal className="w-full min-[1200px]:w-[680px] min-[1200px]:shrink-0">
            <RichText nodes={project.behind} />
          </Reveal>
        </div>
      </section>

      {/* Gallery */}
      <section className="vs-frame px-5 pt-20 min-[810px]:pt-[100px]">
        <div className="grid grid-cols-1 gap-5 min-[810px]:grid-cols-2">
          {g1 ? <GalleryTile image={g1} alt={`${where(project)}, image 1`} className="h-[440px] min-[810px]:col-span-2 min-[810px]:h-[607px]" /> : null}
          {g2 ? <GalleryTile image={g2} alt={`${where(project)}, image 2`} className="h-[1042px]" /> : null}
          {g3 ? <GalleryTile image={g3} alt={`${where(project)}, image 3`} className="h-[1042px]" /> : null}
          {rest.map((img, i) => (
            <GalleryTile
              key={`${i}-${img.src}`}
              image={img}
              alt={`${where(project)}, image ${i + 4}`}
              className="h-[400px] min-[810px]:col-span-2 min-[810px]:h-[607px]"
            />
          ))}
        </div>
      </section>

      {project.category.startsWith("Commercial") ? (
        <section className="vs-frame px-5 pt-20" aria-labelledby="commercial-project-cta">
          <div className="border-t border-vs-fg/30 pt-8">
            <h2 id="commercial-project-cta" className="vs-h3 text-vs-fg">
              Planning a commercial space?
            </h2>
            <p className="vs-body mt-4 max-w-2xl text-vs-fg/75">
              Explore our approach to commercial architecture and interiors for retail, hospitality and workplace projects.
            </p>
            <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3">
              <a href="/commercial-design/" className="font-mono text-xs uppercase tracking-[0.06em] text-vs-fg underline decoration-vs-fg/30 underline-offset-4">
                Explore commercial design
              </a>
              <a href="/contact/" className="font-mono text-xs uppercase tracking-[0.06em] text-vs-fg/75 underline decoration-vs-fg/30 underline-offset-4">
                Discuss a project
              </a>
            </div>
            {commercial.length ? (
              <p className="vs-body mt-6 max-w-2xl text-vs-fg/75">
                More commercial work:{" "}
                {commercial.map((p, i) => (
                  <span key={p.slug}>
                    {i ? ", " : ""}
                    <a href={`/project-showcase/${p.slug}/`} className="text-vs-fg underline decoration-vs-fg/30 underline-offset-4">
                      {p.name}
                    </a>
                  </span>
                ))}
                .
              </p>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* Other projects */}
      <section className="vs-frame pt-[112px] pb-[60px] min-[810px]:pt-[236px] min-[810px]:pb-[100px]">
        <h2 className="sr-only">Other projects</h2>
        <Marquee text="Other project" />
        <div className="mt-[72px] grid grid-cols-1 gap-5 px-10 min-[810px]:mt-20 min-[810px]:grid-cols-2 min-[1200px]:px-5">
          {others.map((p) => (
            <OtherProjectCard key={p.slug} project={p} />
          ))}
        </div>
      </section>
    </>
  );
}
