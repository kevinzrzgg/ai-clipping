import type { ReactNode } from "react";
import { Points, Section } from "@/components/Layout";

type Item = { title?: string; text?: string; body?: string };
export type SectionCopy = {
  id: string;
  title: string;
  body?: string;
  items?: Item[];
  steps?: Item[];
  table?: { caption?: string; columns?: string[]; rows?: ({ cells: (string | ReactNode)[] } | (string | ReactNode)[])[] };
};

/** Renders a page's approved sections in their array order, from the kit's Section and Points. */
export function RenderSections({ sections, hideTitle = false }: { sections: SectionCopy[]; hideTitle?: boolean }) {
  return (
    <>
      {sections.map((section) => {
        const list = section.steps ?? section.items;
        const isSequence = Boolean(section.steps);
        return (
          <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
            {list?.length ? (
              <Points
                items={list.map((item) => ({ title: item.title, text: item.body ?? item.text ?? "" }))}
                ordered={isSequence}
              />
            ) : null}
            {section.table ? (
              <div className="ss-scroll">
                <table className="site-table">
                  {section.table.caption ? <caption>{section.table.caption}</caption> : null}
                  {section.table.columns?.length ? (
                    <thead>
                      <tr>{section.table.columns.map((column, index) => <th key={index} scope="col">{column}</th>)}</tr>
                    </thead>
                  ) : null}
                  <tbody>
                    {(section.table.rows ?? []).map((row, rowIndex) => (
                      <tr key={rowIndex}>
                        {(Array.isArray(row) ? row : row.cells).map((cell, cellIndex) => (cellIndex === 0 ? <th scope="row" key={cellIndex}>{cell}</th> : <td key={cellIndex}>{cell}</td>))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </Section>
        );
      })}
    </>
  );
}
