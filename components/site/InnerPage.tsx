import type { ReactNode } from "react";
import SiteChrome from "@/components/site/SiteChrome";
import { Closing, Faq, Section, inline } from "@/components/Layout";
import { RenderSections, type SectionCopy } from "@/components/site/RenderSections";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "@/components/native/registry";

type Props = NativeRouteProps & {
  /** Shown first, between the page head and its sections. */
  children?: ReactNode;
  /** Section ids the page renders itself (as `children`), left out of the generic pass. */
  own?: string[];
  /** "On this page" links before the sections: for long policies. */
  toc?: boolean;
  closingTitle?: string;
  closingLine?: string;
};

type FaqItem = { question: string; answer: string };
type Cta = { label: string; href: string };

/** A page without a tool: its head (title, lead, calls to action), its sections in copy order, its questions, and a way back to the tool. */
export function InnerPage({ content, config, route, children, own = [], toc = false, closingTitle, closingLine }: Props) {
  const ui = uiStringsFor(config.language);
  const sections = (content.sections ?? []) as SectionCopy[];
  const generic = sections.filter((section) => !own.includes(section.id));
  const faq = (content.faq ?? []) as FaqItem[];
  const ctas = (content.ctas ?? []) as Cta[];
  const back = ctas.find((cta) => cta.href === "/") ?? { label: ui.backToTool, href: "/" };
  return (
    <SiteChrome language={config.language} path={route.path}>
      <section className="inner-head">
        <div className="ss-container">
          <h1>{content.h1}</h1>
          <p className="inner-lead">{inline(content.heroText)}</p>
          {ctas.length ? (
            <div className="inner-ctas">
              {ctas.map((cta) => (
                <a key={cta.href} className="clip-primary" href={cta.href}>{cta.label}</a>
              ))}
            </div>
          ) : null}
        </div>
      </section>
      {children}
      {toc ? (
        <nav className="inner-toc ss-container" aria-label={ui.onThisPage}>
          <p>{ui.onThisPage}</p>
          <ol>
            {generic.map((target) => (
              <li key={target.id}><a href={`#${target.id}`}>{target.title}</a></li>
            ))}
          </ol>
        </nav>
      ) : null}
      <RenderSections sections={generic} />
      {faq.length ? (
        <Section id="faq" title={ui.faqTitle}>
          <Faq items={faq.map((item) => ({ question: item.question, answer: item.answer }))} />
        </Section>
      ) : null}
      <Closing
        id="back-to-tool"
        title={closingTitle ?? ui.backToToolTitle}
        line={closingLine ?? ui.backToToolLine}
        action={<a className="clip-primary" href={`/${back.href === "/" ? "" : back.href.replace(/^\//, "")}#start`}>{back.label}</a>}
      />
    </SiteChrome>
  );
}
