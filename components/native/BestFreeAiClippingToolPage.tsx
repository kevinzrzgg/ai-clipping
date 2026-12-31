import SiteChrome from "@/components/site/SiteChrome";
import { Cards, Closing, Faq, Section, inline } from "@/components/Layout";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
// Keep the paragraph and structured-table boundaries before prose normalization.
import copy from "@/content/best-free-ai-clipping-tool.json";

type CopyItem = { title?: string; body: string };
type FaqItem = { question: string; answer: string };
type CopyTable = {
  caption?: string;
  columns: string[];
  rows: { cells: string[] }[];
};
type CopySection = {
  id: string;
  title: string;
  body?: string;
  items?: CopyItem[];
  table?: CopyTable;
};

/** Structured comparison table, in the site's own table look. */
function CompareTable({ table, titleId }: { table: CopyTable; titleId: string }) {
  return (
    <div className="ss-scroll">
      <table className="site-table" aria-labelledby={titleId}>
        {table.caption ? <caption>{table.caption}</caption> : null}
        <thead>
          <tr>{table.columns.map((label, i) => <th key={i} scope="col">{label}</th>)}</tr>
        </thead>
        <tbody>
          {table.rows.map((row, i) => (
            <tr key={i}>
              <th scope="row">{row.cells[0]}</th>
              {row.cells.slice(1).map((cell, j) => <td key={j}>{inline(cell)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Equal-width cards for step and fact lists, in the site's own card look. */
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

/** The owner's free-path comparison page: direct answer, table, steps, guides. */
export default function BestFreeAiClippingToolPage({ config, route }: NativeRouteProps) {
  const ui = uiStringsFor(config.language);
  const [primary] = copy.ctas;
  return (
    <SiteChrome language={config.language} path={route.path}>
      <section className="inner-head">
        <div className="ss-container">
          <h1>{copy.h1}</h1>
          <p className="inner-lead">{copy.heroText}</p>
          <div className="inner-ctas">
            {copy.ctas.map((cta) => (
              <a key={cta.href} className={cta.primary ? "clip-primary" : "clip-secondary"} href={cta.href}>
                {cta.label}
              </a>
            ))}
          </div>
        </div>
      </section>
      {copy.sections.map((section) => (
        <Section key={section.id} id={section.id} title={section.title} lead={section.body?.split("\n\n")[0]}>
          {section.body?.split("\n\n").slice(1).map((block, index) => (
            <p key={index}>{inline(block)}</p>
          ))}
          {section.table
            ? <CompareTable table={section.table} titleId={`title-${section.id}`} />
            : null}
          {section.items?.length ? <Gallery items={section.items} /> : null}
        </Section>
      ))}
      {copy.faq.length ? (
        <Section id="faq" title={ui.faqTitle}>
          <Faq items={copy.faq.map((item) => ({ question: item.question, answer: item.answer }))} />
        </Section>
      ) : null}
      <Closing
        id="back-to-tool"
        title={ui.backToToolTitle}
        line={ui.backToToolLine}
        action={<a className="clip-primary" href={`${primary.href}#start`}>{primary.label}</a>}
      />
    </SiteChrome>
  );
}
