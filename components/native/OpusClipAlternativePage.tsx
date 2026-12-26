import SiteChrome from "@/components/site/SiteChrome";
import { Closing, Faq, Section, inline } from "@/components/Layout";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
// Keep the paragraph and Markdown row boundaries before prose normalization.
import copy from "@/content/opus-clip-alternative.json";

function Scorecard({ markdown }: { markdown: string }) {
  const [columns, , ...rows] = markdown.split("\n").map(line =>
    line.split("|").slice(1, -1).map(cell => cell.trim())
  );
  return (
    <div className="ss-scroll">
      <table className="site-table" aria-labelledby="scorecard-title">
        <thead><tr>{columns.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>
          {rows.map(([check, ...cells]) => {
            const [, label, detail] = check.split("**");
            return (
              <tr key={check}>
                <th scope="row"><strong>{label}</strong>{detail}</th>
                {cells.map((cell, i) => <td key={columns[i + 1]}>{cell}</td>)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function OpusClipAlternativePage({ config, route }: NativeRouteProps) {
  const ui = uiStringsFor(config.language);
  const [primary] = copy.ctas;
  return (
    <SiteChrome language={config.language} path={route.path}>
      <section className="inner-head">
        <div className="ss-container">
          <h1>{copy.h1}</h1>
          <p className="inner-lead">{copy.heroText}</p>
          <div className="inner-ctas">
            <a className="clip-primary" href={primary.href}>{primary.label}</a>
          </div>
        </div>
      </section>
      {copy.sections.map(section => (
        <Section key={section.id} id={section.id} title={section.title}>
          {section.body.split("\n\n").map((block, index) => block.startsWith("|")
            ? <Scorecard key={index} markdown={block} />
            : <p key={index}>{inline(block)}</p>
          )}
        </Section>
      ))}
      <Section id="faq" title={ui.faqTitle}>
        <Faq items={copy.faq} />
      </Section>
      <Closing id="back-to-tool" title={ui.backToToolTitle} line={ui.backToToolLine}
        action={<a className="clip-primary" href={`${primary.href}#start`}>{primary.label}</a>}
      />
    </SiteChrome>
  );
}
