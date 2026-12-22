// Page copy lives in content/*.json. Everything else a visitor reads comes from here.
// A page (a server component) passes uiStringsFor(language) to its "use client" tool as a prop.
const primary = {
  // chrome
  siteNav: "Site",
  siteMenu: "Menu",
  contact: "Contact",
  skipToContent: "Skip to content",
  footerShipSite: "Made with ShipSite",
  faqTitle: "Questions about clipping",
  backToTool: "Clip your first video",
  backToToolTitle: "Clip your first video free",
  backToToolLine: "Drop a long video on the home page and download the shorts it finds, on your own device.",
  contactEmail: "hello@aiclipping.app",
  // contact form
  contactFormLabel: "Contact form",
  contactNameLabel: "Name (optional)",
  contactEmailLabel: "Email for the reply",
  contactMessageLabel: "Message",
  contactSend: "Send message",
  contactSending: "Sending",
  contactSent: "Your message was stored. You will get a reply by email.",
  contactInvalid: "Add your email and a message of a few words.",
  contactError: "The message was not sent. Check your connection and press Send again.",
  // plans
  plansPerMonth: "/month",
  plansBilledYearly: "billed yearly",
  plansOnce: "once",
  plansFreeAction: "Make shorts free",
  plansSalesPaused: "Sales are not open yet.",
  onThisPage: "On this page",
  contactWriteTitle: "Send a message",
  contactWriteLead: "Write to the person who runs AI Clipping. Questions about clips, plans, an invoice or a video that did not come out right all get an answer.",
  contactReadEvery: "Every message is read. Replies go to the email you give here, usually within one working day.",
  pricingClosingTitle: "Make your first short free",
  pricingClosingLine: "No plan is needed to clip a video on your own device.",
  // clip tool
  clipToolLabel: "AI clipping tool",
  clipChoose: "Choose a video",
  clipDropText: "Drop a long video here",
  clipDropHint: "MP4, MOV or WebM. The file stays on your device.",
  clipFileReady: "Ready: {name}",
  clipWrongType: "That is not a video. Choose an MP4, MOV or WebM file.",
  clipTooLarge: "This video is over {limit}. Trim it or pick a smaller one.",
  clipReadError: "This file could not be read as a video. It may be damaged. Try another MP4, MOV or WebM file.",
  clipStart: "Find clips",
  clipStartHint: "Choose a video first",
  clipCancel: "Cancel",
  clipNew: "Clip another video",
  clipClipLength: "Clip length",
  clipLengthShort: "Short, 15 to 30 seconds",
  clipLengthStandard: "Standard, 15 to 60 seconds",
  clipLengthLong: "Long, 30 to 90 seconds",
  clipCount: "Clips to show",
  clipCountOne: "{n} clips",
  clipOptions: "More options",
  clipMoreOptionsNote: "Most videos work well with the defaults.",
  // progress
  clipStageReading: "Reading the audio track",
  clipStageLoading: "Loading the speech model, about 40 MB the first time only",
  clipStageTranscribing: "Transcribing, part {done} of {total}",
  clipStageScoring: "Scoring sentences and choosing clips",
  clipProgressLabel: "Finding clips",
  clipCouldNotLoad: "The speech model could not load. Check your connection and try again.",
  clipNoSpeech: "No speech was detected in this video. Nothing was transcribed.",
  clipNoClips: "No clip of {min} seconds or more came out of this video's speech. Try the Long clip length.",
  clipGenericError: "Clipping did not finish. Try again or choose another video.",
  clipCancelled: "Cancelled. Your video is still here; press Find clips to run again.",
  clipDecodingError: "This video's audio could not be decoded in this browser. Try an MP4 with AAC sound.",
  // results
  clipResultsTitle: "Clips found: {n}",
  clipScore: "Clip score {score} out of 100",
  clipDuration: "{seconds} seconds",
  clipFrom: "From {start}",
  clipRender: "Render this clip",
  clipRendering: "Rendering, about {seconds} seconds",
  clipRenderError: "This clip could not be rendered. Try another one.",
  clipRendered: "Your clip is ready.",
  clipDownloadMp4: "Download MP4",
  clipDownloadWebm: "Download WebM",
  clipPlayClip: "Play clip {n}",
  clipTranscript: "Read the transcript",
  clipReasonHookQuestion: "Opens with a question",
  clipReasonHookNumber: "Opens with a number",
  clipReasonHookYou: "Speaks straight to the viewer",
  clipReasonComplete: "A complete thought, start to end",
  clipReasonDense: "Packed with words, few pauses",
  clipModelNote: "Transcription and rendering run in your browser. Your file is not uploaded.",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

const translations: Record<string, Partial<UiStrings>> = {};

export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
