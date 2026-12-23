import type { ReactNode } from "react";
import SiteChrome from "@/components/site/SiteChrome";
import { HeroTool, Section, Points, Cards, Closing, Faq, inline } from "@/components/Layout";
import type { SectionCopy } from "@/components/site/RenderSections";
import { uiStringsFor } from "@/lib/ui-strings";
import { ClipTool } from "./ClipTool";
import type { NativeRouteProps } from "./registry";

type FaqItem = { question: string; answer: string };
type Cta = { label: string; href: string };
type CopyTable = { caption?: string; columns?: string[]; rows?: Array<string[] | { cells?: string[] }>; lastCheckedAt?: string };
type CopyItem = { title?: string; body: string };

/** One section of copy, rendered as a kit section: heading, prose, facts, steps, items or a table — in copy order. */
function CopySection({ sec, aside }: { sec: SectionCopy; aside?: ReactNode }) {
  const table = (sec as { table?: CopyTable }).table;
  const steps = (sec as { steps?: CopyItem[] }).steps;
  const items = (sec as { items?: CopyItem[] }).items;
  const facts = (sec as { facts?: CopyItem[] }).facts;
  return (
    <Section id={sec.id} title={sec.title} lead={sec.body} aside={aside}>
      {facts?.length ? <Points items={facts.map((f) => ({ title: f.title, text: f.body }))} /> : null}
      {steps?.length ? <Points ordered items={steps.map((s) => ({ title: s.title, text: s.body }))} /> : null}
      {items?.length && !steps ? <Points items={items.map((i) => ({ title: i.title, text: i.body }))} /> : null}
      {table ? (
        <table className="site-table">
          {table.caption ? <caption>{table.caption}</caption> : null}
          <thead>
            <tr>{(table.columns ?? []).map((c, ci) => <th key={ci} scope="col">{c}</th>)}</tr>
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
      ) : null}
      {table?.lastCheckedAt ? (
        <p className="clip-table-checked"><time dateTime={table.lastCheckedAt}>{table.lastCheckedAt}</time></p>
      ) : null}
    </Section>
  );
}

export default function HomePage({ content, config, route }: NativeRouteProps) {
  const ui = uiStringsFor(config.language);
  const sections = (content.sections ?? []) as SectionCopy[];
  // Page order: the tool, one worked example, the free path beside sign-up-first
  // free tiers, which videos clip well, back to the tool — then the detail.
  const byId = (id: string) => sections.find((s) => s.id === id);
  const worked = byId("worked-example");
  const freePath = byId("free-vs-signup");
  const kinds = byId("kinds-of-video");
  const how = byId("how-it-works");
  const device = byId("device-or-cloud");
  const travels = byId("what-travels");
  const limits = byId("limits");
  const start = byId("start");
  const faq = (content.faq ?? []) as FaqItem[];
  const ctas = (content.ctas ?? []) as Cta[];
  const action = ctas[0] ?? { label: start?.title ?? ui.backToTool, href: "#start" };

  const travelsAside = travels ? (
    <aside aria-labelledby={travels.id ? `${travels.id}-title` : undefined}>
      <h3 id={travels.id ? `${travels.id}-title` : undefined}>{travels.title}</h3>
      {travels.body ? <p>{inline(travels.body)}</p> : null}
      {((travels as { items?: CopyItem[] }).items ?? []).map((i, k) => (
        <p key={k} className="clip-aside-item">
          {i.title ? <strong>{i.title}</strong> : null} {inline(i.body)}
        </p>
      ))}
    </aside>
  ) : null;

  const kindsAside = kinds ? (
    <figure className="clip-photo-frame">
      <picture>
        <source type="image/avif" srcSet="/images/derived/podcast-recording.w480.avif" />
        <source type="image/webp" srcSet="/images/derived/podcast-recording.w480.webp" />
        <img src="/images/podcast-recording.png" alt={kinds.title ?? ""} width={480} height={320} loading="lazy" className="clip-photo" />
      </picture>
    </figure>
  ) : null;

  return (
    <SiteChrome language={config.language} path={route.path}>
      <HeroTool id="start" title={content.h1} intro={content.heroText}>
        <ClipTool ui={ui} />
      </HeroTool>

      {/* 1 — one worked example, every number from a single run */}
      {worked ? <CopySection sec={worked} /> : null}

      {/* 2 — the free path beside the free tiers that ask for sign-up */}
      {freePath ? <CopySection sec={freePath} /> : null}

      {/* 3 — which long videos clip well */}
      {kinds ? <CopySection sec={kinds} aside={kindsAside} /> : null}

      {/* 4 — back to the tool */}
      {start ? (
        <Closing
          id="start-clip"
          title={start.title}
          line={start.body}
          action={<a className="clip-primary" href="#start">{action.label}</a>}
        />
      ) : null}

      {/* The detail: the four stages, the honest questions, the limits. */}
      {how ? <CopySection sec={how} /> : null}
      {device ? <CopySection sec={device} aside={travelsAside} /> : null}

      {limits ? (
        <Section id={limits.id} title={limits.title} lead={limits.body}>
          <Cards>
            {((limits as { items?: CopyItem[] }).items ?? []).map((i, k) => (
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
    </SiteChrome>
  );
}
