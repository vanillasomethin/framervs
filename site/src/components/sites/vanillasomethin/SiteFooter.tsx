import { Fragment } from "react";
import { FOOTER } from "./data";
import { CAMERA_PATH } from "./icons";
import { RollLink } from "./primitives/RollLink";

/**
 * Footer. Curtain reveal: `position: sticky; bottom: 0; z-index: 1` as the last child of
 * <main>, while FAQ (z 3) and Contact (z 2) are relative with an opaque bg and slide off it.
 */
export function SiteFooter() {
  return (
    <div className="vs-frame sticky bottom-0 z-[1]">
      <footer className="bg-vs-bg pt-[100px] pb-5">
        <div className="flex flex-col gap-7 px-5 min-[810px]:gap-5">
          {FOOTER.rows.map((row) => (
            <div
              key={row.label}
              className="grid grid-cols-1 gap-2 border-b border-vs-fg/20 pb-5 min-[810px]:grid-cols-[minmax(210px,0.8fr)_2fr] min-[810px]:items-start min-[810px]:gap-8"
            >
              <h3 className="font-mono text-[11px] leading-[1.5] tracking-[0.12em] text-vs-muted">{row.label}</h3>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
                {row.links.map((link, i) => (
                  <Fragment key={link.label}>
                    {i > 0 && row.separator ? (
                      <span aria-hidden="true" className="font-inter text-sm text-vs-muted">{row.separator}</span>
                    ) : null}
                    <RollLink href={link.href} external={link.href.startsWith("http")} className="text-sm leading-relaxed min-[810px]:text-base">
                      {link.label}
                    </RollLink>
                  </Fragment>
                ))}
              </div>
            </div>
          ))}
          <section className="flex flex-col gap-3 py-8" aria-labelledby="preferred-source-heading">
            <h3 id="preferred-source-heading" className="vs-body uppercase text-vs-fg">Stay connected through Google</h3>
            <p className="max-w-2xl font-inter text-sm leading-relaxed text-vs-muted">
              Add Vanilla &amp; Somethin&apos; as a preferred source to make it easier to find our studio journal and design insights in Google Search.
            </p>
            <div google-add-preferred-source-btn />
            <a
              href="https://www.google.com/preferences/source?q=vanillasometh.in"
              target="_blank"
              rel="noopener noreferrer"
              className="w-fit font-mono text-[11px] uppercase tracking-[0.06em] text-vs-fg/70 underline decoration-vs-fg/30 underline-offset-4 transition-colors hover:text-vs-fg"
            >
              Open Google source preferences
            </a>
          </section>
          <div className="h-px w-full bg-vs-fg" />
        </div>

        <div className="pt-20">
          <svg
            viewBox="0 0 1389.6 144"
            className="block h-auto w-full overflow-visible text-vs-fg opacity-10"
            aria-label={FOOTER.wordmark}
            role="img"
          >
            <foreignObject width="100%" height="100%" className="overflow-visible">
              <p className="m-0 font-grotesk text-[180px] leading-[0.8] font-bold tracking-[-0.12em] whitespace-nowrap text-vs-fg uppercase">
                {FOOTER.wordmark}
              </p>
            </foreignObject>
          </svg>
          <div className="flex items-center justify-between gap-4 px-5 font-inter text-[14px] font-light text-vs-fg max-[809px]:flex-col max-[809px]:items-start">
            <div className="flex items-center gap-2.5 leading-[1.3]">
              <svg viewBox="0 0 256 256" fill="currentColor" className="h-3.5 w-3.5" aria-hidden="true">
                <path d={CAMERA_PATH} />
              </svg>
              <p>{FOOTER.madeWith}</p>
            </div>
            <p className="leading-[1.5]">{FOOTER.copyright}</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
