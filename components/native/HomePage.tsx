import type { ReactNode } from "react";
import SiteChrome from "@/components/site/SiteChrome";
import { HeroTool, Section, Points, Cards, Closing, Faq, inline } from "@/components/Layout";
import { RenderSections, type SectionCopy } from "@/components/site/RenderSections";
import { uiStringsFor } from "@/lib/ui-strings";
import { ClipTool } from "./ClipTool";
import type { NativeRouteProps } from "./registry";

type FaqItem = { question: string; answer: string };
type Cta = { label: string; href: string };

/** One section of copy, rendered inside a duo column: heading, prose, steps, items or a table — in copy order. */
function DuoSection({ sec }: { sec: SectionCopy }) {
  const table = (sec as { table?: { caption?: string; columns?: string[]; rows?: Array<string[] | { cells?: string[] }>; lastCheckedAt?: string } }).table;
  const steps = (sec as { steps?: Array<{ title: string; body: string }> }).steps;
  const items = (sec as { items?: Array<{ title?: string; body: string }> }).items;
  return (
    <section id={sec.id} aria-labelledby={sec.id ? `${sec.id}-title` : undefined} className="clip-duo-sec">
      <h2 id={sec.id ? `${sec.id}-title` : undefined}>{sec.title}</h2>
      {sec.body ? <div className="clip-duo-body">{inline(sec.body)}</div> : null}
      {steps?.length ? (
        <Points ordered items={steps.map((s) => ({ title: s.title, text: s.body }))} />
      ) : null}
      {items?.length && !steps ? (
        <Points items={items.map((i) => ({ title: i.title, text: i.body }))} />
      ) : null}
      {table ? (
        <div className="ss-scroll">
          <table className="site-table">
            {table.caption ? <caption>{table.caption}</caption> : null}
            <thead>
              <tr>{(table.columns ?? []).map((c) => <th key={c} scope="col">{c}</th>)}</tr>
            </thead>
            <tbody>
              {(table.rows ?? []).map((row, r) => {
                const cells = Array.isArray(row) ? row : (row.cells ?? []);
                return (
                  <tr key={r}>{cells.map((cell, c) => (c === 0 ? <th key={c} scope="row">{cell}</th> : <td key={c}>{inline(cell)}</td>))}</tr>
                );
              })}
            </tbody>
          </table>
          {table.lastCheckedAt ? (
            <p className="clip-table-checked"><time dateTime={table.lastCheckedAt}>{table.lastCheckedAt}</time></p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

export default function HomePage({ content, config, route }: NativeRouteProps) {
  const ui = uiStringsFor(config.language);
  const sections = (content.sections ?? []) as SectionCopy[];
  // In copy order: two 7/5 rows, then limits, then the closing action.
  const rowA = [sections[0], sections[1]].filter(Boolean) as SectionCopy[];
  const rowB = [sections[2], sections[3]].filter(Boolean) as SectionCopy[];
  const limits = sections.find((s) => s.id === "limits");
  const start = sections.find((s) => s.id === "start");
  const faq = (content.faq ?? []) as FaqItem[];
  const ctas = (content.ctas ?? []) as Cta[];
  const action = ctas[0] ?? { label: start?.title ?? ui.backToTool, href: "#start" };
  const kinds = sections.find((s) => s.id === "kinds-of-video");
  const travels = sections.find((s) => s.id === "what-travels");
  return (
    <SiteChrome language={config.language} path={route.path}>
      <HeroTool id="start" title={content.h1} intro={content.heroText}>
        <ClipTool ui={ui} />
      </HeroTool>

      <div className="ss-container clip-duo">
        <div className="clip-duo-main">
          {rowA[0] ? <DuoSection sec={rowA[0]} /> : null}
        </div>
        <div className="clip-duo-side">
          {kinds ? (
            <figure className="clip-photo-frame">
              <picture>
                <source type="image/avif" srcSet="/images/derived/podcast-recording.w480.avif" />
                <source type="image/webp" srcSet="/images/derived/podcast-recording.w480.webp" />
                <img src="/images/podcast-recording.png" alt={kinds.title ?? ""} width={480} height={320} loading="lazy" className="clip-photo" />
              </picture>
            </figure>
          ) : null}
          {rowA.filter((s) => s !== sections[0]).map((sec) => <DuoSection key={sec.id} sec={sec} />)}
        </div>
      </div>

      <div className="ss-container clip-duo clip-duo-b">
        <div className="clip-duo-main">
          <DuoSection sec={sections[2]} />
        </div>
        <div className="clip-duo-side">
          {travels ? (
            <aside className="clip-aside" aria-labelledby={travels.id ? `${travels.id}-title` : undefined}>
              <h2 id={travels.id ? `${travels.id}-title` : undefined}>{travels.title}</h2>
              {travels.body ? <p>{inline(travels.body)}</p> : null}
              {((travels as { items?: Array<{ title?: string; body: string }> }).items ?? []).map((i, k) => (
                <p key={k} className="clip-aside-item">
                  {i.title ? <strong>{i.title}</strong> : null} {inline(i.body)}
                </p>
              ))}
            </aside>
          ) : null}
        </div>
      </div>

      {limits ? (
        <Section id={limits.id} title={limits.title} lead={limits.body}>
          <Cards>
            {((limits as { items?: Array<{ title?: string; body: string }> }).items ?? []).map((i, k) => (
              <article key={k} className="clip-fact">
                {i.title ? <h3>{i.title}</h3> : null}
                <p>{inline(i.body)}</p>
              </article>
            ))}
          </Cards>
        </Section>
      ) : null}

      {faq.length ? (
        <Section id="faq" title={ui.faqTitle}>
          <Faq items={faq.map((item) => ({ question: item.question, answer: item.answer }))} />
        </Section>
      ) : null}

      {start ? (
        <Closing
          id="start-clip"
          title={start.title}
          line={start.body}
          action={<a className="clip-primary" href="#start">{action.label}</a>}
        />
      ) : null}
    </SiteChrome>
  );
}
