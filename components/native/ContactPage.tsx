import { Section } from "@/components/Layout";
import { InnerPage } from "@/components/site/InnerPage";
import { ContactForm } from "@/components/site/ContactForm";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "@/components/native/registry";

/** The visitor came to reach a person: the address and the form come first, the common questions after. */
export default function ContactPage(props: NativeRouteProps) {
  const ui = uiStringsFor(props.config.language);
  return (
    <InnerPage {...props}>
      <Section id="write" title={ui.contactWriteTitle}>
        <div className="contact-address">
          <p>{ui.contactWriteLead}</p>
          <p><a className="contact-mail" href={`mailto:${ui.contactEmail}`}>{ui.contactEmail}</a></p>
          <p className="contact-small">{ui.contactReadEvery}</p>
        </div>
        <ContactForm ui={ui} />
      </Section>
    </InnerPage>
  );
}
