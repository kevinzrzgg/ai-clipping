import SiteChrome from "@/components/site/SiteChrome";
import { Cards, Closing, Faq, Section, inline } from "@/components/Layout";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";

type CopyItem = { title?: string; body: string };
type FaqItem = { question: string; answer: string };
type Cta = { label: string; href: string; primary?: boolean };
type CopySection = { id: string; title: string; body?: string; items?: CopyItem[] };

/** Equal-width cards for the step gallery, in the site's own card look. */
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

/** The owner's guide: its head, its sections in copy order (the step gallery as Cards), its questions, and the way back to the tool. */
export default function WhatIsAiClippingPage({ content, config, route }: NativeRouteProps) {
  const ui = uiStringsFor(config.language);
  const sections = (content.sections ?? []) as CopySection[];
  const faq = (content.faq ?? []) as FaqItem[];
  const ctas = (content.ctas ?? []) as Cta[];
  const primary = ctas.find((cta) => cta.primary) ?? { label: ui.backToTool, href: "/" };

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

      {sections.map((section) => (
        <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
          {section.items?.length ? <Gallery items={section.items} /> : null}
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
    </SiteChrome>
  );
}
