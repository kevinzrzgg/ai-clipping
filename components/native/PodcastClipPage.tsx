import SiteChrome from "@/components/site/SiteChrome";
import { Cards, Closing, Faq, HeroTool, Section, inline } from "@/components/Layout";
import { uiStringsFor } from "@/lib/ui-strings";
import { ClipTool, type ClipPreset } from "./ClipTool";
import type { NativeRouteProps } from "./registry";

type CopyItem = { title?: string; body: string };
type FaqItem = { question: string; answer: string };
type CopySection = { id?: string; title?: string; body?: string; items?: CopyItem[] };

/** The podcast preset the page copy promises: whole episodes, 30–60 s, sentence-boundary cuts. */
const PRESETS: ClipPreset[] = [
  { id: "podcast", label: "Podcast 30–60 s", min: 30, max: 60 },
  { id: "general", label: "General 15–60 s", min: 15, max: 60 },
];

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

/** The podcast use case: the same on-device tool, opened on the podcast preset, with its own answer sections. */
export default function PodcastClipPage({ content, config, route }: NativeRouteProps) {
  const ui = uiStringsFor(config.language);
  const sections = (content.sections ?? []) as CopySection[];
  const byId = (id: string) => sections.find((s) => s.id === id);
  const steps = byId("steps");
  const good = byId("good-clips");
  const example = byId("example");
  const next = byId("next-episode");
  const faq = (content.faq ?? []) as FaqItem[];
  const toolRoute = config.routes.find((r) => r.path === "/");
  const toolLabel = toolRoute?.navLabel ?? toolRoute?.title ?? config.brandName;
  const guideRoute = config.routes.find((r) => r.path === "/what-is-ai-clipping/");
  const guideLabel = guideRoute?.navLabel ?? guideRoute?.title ?? "What is AI clipping";

  return (
    <SiteChrome language={config.language} path={route.path}>
      <HeroTool id="start" title={content.h1} intro={content.heroText}>
        <ClipTool ui={ui} presets={PRESETS} initialPreset="podcast" />
      </HeroTool>

      {steps ? (
        <Section id={steps.id} title={steps.title} lead={steps.body}>
          <Gallery items={steps.items} />
        </Section>
      ) : null}

      {good ? (
        <Section id={good.id} title={good.title} lead={good.body}>
          <Gallery items={good.items} />
        </Section>
      ) : null}

      {example ? <Section id={example.id} title={example.title} lead={example.body} /> : null}

      {faq.length ? (
        <Section id="faq" title={ui.faqTitle}>
          <Faq items={faq.map((item) => ({ question: item.question, answer: item.answer }))} />
        </Section>
      ) : null}

      {next ? (
        <Closing
          id={next.id}
          title={next.title}
          line={next.body}
          action={<a className="clip-primary" href="#start">{ui.backToTool}</a>}
        />
      ) : null}

      <div className="ss-container">
        <p className="clip-options-note">
          Related: <a href="/">{toolLabel}</a> · <a href="/what-is-ai-clipping/">{guideLabel}</a> · <a href="/pricing/">Plans and pricing</a>
        </p>
      </div>
    </SiteChrome>
  );
}
