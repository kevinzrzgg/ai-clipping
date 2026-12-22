import { Closing, Faq, HeroTool, Section } from "@/components/Layout";
import SiteChrome from "@/components/site/SiteChrome";
import { RenderSections, type SectionCopy } from "@/components/site/RenderSections";
import { ClipTool } from "@/components/native/ClipTool";
import type { NativeRouteProps } from "@/components/native/registry";
import { uiStringsFor } from "@/lib/ui-strings";

export default function HomePage({ content, config, route }: NativeRouteProps) {
  const ui = uiStringsFor(config.language);
  const sections = (content.sections ?? []) as SectionCopy[];
  const main = sections.filter((section) => section.id !== "start" && section.id !== "questions");
  const questions = sections.find((section) => section.id === "questions");
  const last = main[main.length - 1];
  return (
    <SiteChrome language={config.language} path={route.path}>
      <HeroTool id="start" title={content.h1} intro={content.heroText}>
        <ClipTool ui={ui} />
      </HeroTool>
      <RenderSections sections={main.slice(0, -1)} />
      <Section id="faq" title={questions?.title ?? ui.faqTitle}>
        <Faq items={(content.faq ?? []).map((f: { question: string; answer: string }) => ({ question: f.question, answer: f.answer }))} />
      </Section>
      <Closing
        id={last?.id ?? "back-to-tool"}
        title={last?.title ?? content.h1}
        line={last?.body}
        action={<a className="clip-primary" href="#start">{ui.backToTool}</a>}
      />
    </SiteChrome>
  );
}
