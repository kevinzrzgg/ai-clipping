"use client";

import { useState, type FormEvent } from "react";
import type { UiStrings } from "@/lib/ui-strings";

/** Posts to the site's own Worker, which keeps the message for the operator to read. */
export function ContactForm({ ui }: { ui: UiStrings }) {
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "invalid" | "error">("idle");
  const [sentTo, setSentTo] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") || "").trim();
    const message = String(data.get("message") || "").trim();
    if (!email || !message || message.length < 10) {
      setStatus("invalid");
      return;
    }
    setStatus("sending");
    try {
      const response = await fetch("/api/_site/contact", { method: "POST", body: data });
      if (!response.ok) throw new Error(String(response.status));
      setSentTo(email);
      setStatus("sent");
      form.reset();
    } catch {
      setStatus("error");
    }
  }

  const line =
    status === "sent" ? ui.contactSent
    : status === "sending" ? ui.contactSending
    : status === "invalid" ? ui.contactInvalid
    : status === "error" ? ui.contactError
    : "";

  return (
    <form className="contact-form" data-shipsite-contact onSubmit={submit} aria-label={ui.contactFormLabel} noValidate>
      <div className="contact-field">
        <label htmlFor="contact-name">{ui.contactNameLabel}</label>
        <input id="contact-name" name="name" type="text" autoComplete="name" />
      </div>
      <div className="contact-field">
        <label htmlFor="contact-email">{ui.contactEmailLabel}</label>
        <input id="contact-email" name="email" type="email" autoComplete="email" required aria-describedby="contact-status" />
      </div>
      <div className="contact-field">
        <label htmlFor="contact-message">{ui.contactMessageLabel}</label>
        <textarea id="contact-message" name="message" required aria-describedby="contact-status" />
      </div>
      <button className="ss-primary" type="submit" aria-busy={status === "sending"} disabled={status === "sending"}>
        {status === "sending" ? ui.contactSending : ui.contactSend}
      </button>
      <p className="contact-status" data-shipsite-status role="status" aria-live="polite">
        {status === "sent" ? `${line} ${sentTo}` : line}
      </p>
    </form>
  );
}
