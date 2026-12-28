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
  homeClosingTitle: "Turn a long video into shorts",
  homeClosingLine: "The tool at the top of this page runs on your own device — free, no account, nothing uploaded.",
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
  plansToggleLabel: "Billing period",
  plansMonthly: "Monthly",
  plansYearly: "Yearly",
  plansSave: "save {n}%",
  plansFirstMonth: "first month",
  plansTrialBadge: "Trial offer",
  plansThen: "then {price}/month, for new customers, once",
  plansSavesFirst: "First month saves {n}",
  plansSavesYear: "Saves {n} a year vs the regular monthly prices",
  plansComparedMonthly: "per month",
  plansBilledYearlyNote: "billed {price} yearly",
  plansRenews: "Renews {price}/{period}. Cancel anytime.",
  billingPortal: "Manage or cancel your subscription",
  plansLastUpdated: "Prices last updated",
  plansSubLabel: "Pick your plan",
  plansMinutes: "{minutes} min/mo",
  plansPerMinute: "{price}/min",
  plansResetNote: "Minutes reset each month; unused ones do not carry over.",
  plansStartPlan: "Start {plan}",
  plansBuyPack: "Buy the pack",
  plansPackOnce: "once",
  plansPackNote: "300 cloud minutes for one long project, kept until you use them.",
  plansFreeNote: "The full tool on your own device: no sign-in, no minutes counted, the same captioned clips.",
  plansYearWord: "a year",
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
  clipErrorLoadRetry: "Finding clips failed twice: the speech model would not load. That is usually an unstable connection, or a browser this site's local AI runtime does not support. Press Find clips again; check your network, and if it keeps failing, try desktop Chrome, Edge or Firefox (Opera is not supported for this step).",
  clipNoSpeech: "No speech was detected in this video. Nothing was transcribed.",
  clipNoClips: "No clip came out between {min} and {max} seconds. Try a different clip length in More options.",
  clipGenericError: "Clipping did not finish. Try again or choose another video.",
  clipCancelled: "Cancelled. Your video is still here; press Find clips to run again.",
  clipDecodingError: "This video's audio could not be decoded in this browser. Try an MP4 with AAC sound.",
  // results
  clipLimitFree: "Free, on your device",
  clipLimitPaid: "Pro, on our server",
  clipResultsTitle: "{n} clips from {name}",
  clipScore: "Clip score {score} out of 100",
  clipDuration: "{seconds} seconds",
  clipFrom: "From {start}",
  clipRender: "Render this clip",
  clipRendering: "Rendering, about {seconds} seconds",
  clipRenderError: "Rendering failed — try again or switch to desktop Chrome, Edge or Firefox.",
  clipRetry: "Retry",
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
  // clip length fields (More options)
  clipMinLabel: "Shortest clip (seconds)",
  clipMaxLabel: "Longest clip (seconds)",
  clipPresetLabel: "Clip length preset",
  // the card player: one play control that flips, a seek range, a visible clock
  clipPlay: "Play",
  clipPause: "Pause",
  clipPlayLabel: "Play clip {n}",
  clipPauseLabel: "Pause clip {n}",
  clipSeek: "Seek in this clip",
  // the one paid offer, the pricing contract's entry offer (Pro: $2 first month, then $12)
  paywallResultTitle: "Clips ready. Next time, the cloud finds them faster.",
  paywallBulletMinutes: "600 cloud minutes a month — the cloud does the work",
  paywallBulletUploads: "10 GB uploads, up from the free 2 GB",
  paywallOfferButton: "Get Pro — $2 the first month",
  paywallOfferTerms: "Then $12 a month. Cancel anytime.",
  paywallLimitTitle: "Over the free 2 GB upload limit",
  paywallLimitWorkaround: "Trim it under 2 GB and run it free here.",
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
