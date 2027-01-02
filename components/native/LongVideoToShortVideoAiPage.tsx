import SiteChrome from "@/components/site/SiteChrome";
import { Cards, Closing, Faq, HeroTool, Section, inline } from "@/components/Layout";
import { uiStringsFor } from "@/lib/ui-strings";
import { ClipTool, type ClipPreset } from "./ClipTool";
import type { NativeRouteProps } from "./registry";

type CopyItem = { title?: string; body: string };
type FaqItem = { question: string; answer: string };
type Cta = { label: string; href: string; primary?: boolean };
type CopyTable = { caption?: string; columns?: string[]; rows?: { cells: string[] }[] };
type CopySection = { id: string; title: string; body?: string; items?: CopyItem[]; steps?: CopyItem[]; table?: CopyTable };

/** The presets the page copy documents: shorts in the 15–60 s feed range, with a tighter option. */
const PRESETS: ClipPreset[] = [
  { id: "shorts", label: "Shorts 15–60 s", min: 15, max: 60 },
  { id: "tight", label: "Tight 15–30 s", min: 15, max: 30 },
];

/** Equal-width cards for the step and fact galleries, in the site's own card look. */
function Gallery({ items }: { items?: CopyItem[] }) {
  if (!items?.length) return null;
  return (
    <Cards>
      {items.map((item, k) => (
        <article key={k} className="clip-fact">
          {item.title ? <h3>{item.title}</h3> : null}
          <p>{inline(item.body)}</p>
        </article>
      ))}
    </Cards>
  );
}

/** The documented run's clip table: the site's plain table styling, scrollable on narrow screens. */
function ExampleTable({ table }: { table?: CopyTable }) {
  if (!table?.columns?.length || !table.rows?.length) return null;
  return (
    <div style={{ overflowX: "auto" }}>
      <table>
        {table.caption ? <caption>{table.caption}</caption> : null}
        <thead>
          <tr>
            {table.columns.map((column, k) => (
              <th key={k} scope="col">{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, k) => (
            <tr key={k}>
              {row.cells.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The long-video-to-short-video guide: the same on-device tool first, then its answer, the step flow, the documented run, the limits, the free/paid split and the way back to the tool. */
export default function LongVideoToShortVideoAiPage({ content, config, route }: NativeRouteProps) {
  const ui = uiStringsFor(config.language);
  const sections = (content.sections ?? []) as CopySection[];
  const faq = (content.faq ?? []) as FaqItem[];
  const ctas = (content.ctas ?? []) as Cta[];
  const primary = ctas.find((cta) => cta.primary) ?? { label: ui.backToTool, href: "/" };
  const labelFor = (path: string, fallback: string) => {
    const match = config.routes.find((item) => item.path === path);
    return match?.navLabel ?? match?.title ?? fallback;
  };

  return (
    <SiteChrome language={config.language} path={route.path}>
      <HeroTool id="start" title={content.h1} intro={content.heroText}>
        <ClipTool ui={ui} presets={PRESETS} initialPreset="shorts" />
      </HeroTool>

      {sections.map((section) => (
        <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
          <Gallery items={section.steps} />
          <Gallery items={section.items} />
          <ExampleTable table={section.table} />
        </Section>
      ))}

      {faq.length ? (
        <Section id="faq" title={ui.faqTitle}>
          <Faq items={faq.map((item) => ({ question: item.question, answer: item.answer }))} />
        </Section>
      ) : null}

      <Closing
        id="back-to-tool"
        title={ui.backToToolTitle}
        line={ui.backToToolLine}
        action={<a className="clip-primary" href={`${primary.href === "/" ? "/" : primary.href}#start`}>{primary.label}</a>}
      />

      <div className="ss-container">
        <p className="clip-options-note">
          Related: <a href="/">{labelFor("/", config.brandName)}</a> · <a href="/what-is-ai-clipping/">{labelFor("/what-is-ai-clipping/", "What is AI clipping")}</a> · <a href="/ai-clip-maker/">{labelFor("/ai-clip-maker/", "AI clip maker")}</a> · <a href="/use-cases/podcast-clip-generator/">{labelFor("/use-cases/podcast-clip-generator/", "Podcast clip generator")}</a> · <a href="/best-free-ai-clipping-tool/">{labelFor("/best-free-ai-clipping-tool/", "Best free AI clipping tool")}</a>
        </p>
      </div>
    </SiteChrome>
  );
}
