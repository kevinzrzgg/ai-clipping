// The clip chooser: a pure scoring of transcribed segments into complete-thought clips.
export type Segment = { start: number; end: number; text: string };
export type Clip = {
  start: number; end: number; text: string; hook: string; score: number;
  reasons: ("question" | "number" | "you" | "complete" | "dense")[]; segments: Segment[];
};
export type ClipLength = "short" | "standard" | "long";
export const LENGTHS: Record<ClipLength, { min: number; max: number }> = {
  short: { min: 15, max: 30 }, standard: { min: 15, max: 60 }, long: { min: 30, max: 90 },
};

const norm = (h: Record<string, unknown>): Segment => ({
  start: Number(h.start ?? h.startSeconds ?? h.begin ?? 0),
  end: Number(h.end ?? h.endSeconds ?? h.finish ?? 0),
  text: String(h.text ?? h.sentence ?? "").trim(),
});

/** Merge highlight chunks back onto one timeline (overlap seconds already dropped by the caller). */
export function toSegments(highlights: unknown[], offset: number): Segment[] {
  return (highlights as Record<string, unknown>[]).map(norm)
    .filter((s) => s.text && Number.isFinite(s.start) && s.end > s.start)
    .map((s) => ({ start: s.start + offset, end: s.end + offset, text: s.text }));
}

const words = (text: string) => text.split(/\s+/).filter(Boolean);
const round = (n: number) => Math.round(n * 10) / 10;

function scoreWindow(segs: Segment[]): Clip {
  const text = segs.map((s) => s.text).join(" ");
  const w = words(text);
  const duration = segs[segs.length - 1].end - segs[0].start;
  const reasons: Clip["reasons"] = [];
  const first = w.slice(0, 10).join(" ").toLowerCase();
  if (/\?/.test(w.slice(0, 14).join(" "))) reasons.push("question");
  if (/\b\d/.test(first)) reasons.push("number");
  if (/\byou(r|rs)?\b/.test(first)) reasons.push("you");
  const startsClean = /^[A-Z0-9"'(]/.test(segs[0].text);
  const endsClean = /[.!?]$/.test(segs[segs.length - 1].text);
  if (startsClean && endsClean) reasons.push("complete");
  const density = w.length / duration;
  if (density >= 2.2) reasons.push("dense");
  let gaps = 0;
  for (let k = 1; k < segs.length; k++) gaps += Math.max(0, segs[k].start - segs[k - 1].end - 1.2);
  let score = 40 + 6 * reasons.length + Math.min(20, density * 6) + Math.min(10, duration / 6) - Math.min(15, gaps * 1.5);
  if (reasons.includes("complete")) score += 10;
  if (reasons.includes("question")) score += 8;
  return {
    start: round(segs[0].start), end: round(segs[segs.length - 1].end), text,
    hook: w.slice(0, 12).join(" ") + (w.length > 12 ? "…" : ""),
    score: Math.min(99, Math.round(score)), reasons, segments: segs,
  };
}

/** Every window of consecutive segments between min and max seconds, best non-overlapping first. */
export function chooseClips(segments: Segment[], length: ClipLength, count: number): Clip[] {
  const { min, max } = LENGTHS[length] ?? LENGTHS.standard;
  const ordered = [...segments].sort((a, b) => a.start - b.start);
  const windows: Clip[] = [];
  const seen = new Set<string>();
  const collect = (floor: number) => {
    for (let i = 0; i < ordered.length; i++) {
      for (let j = i; j < ordered.length; j++) {
        const span = ordered[j].end - ordered[i].start;
        if (span > max) break;
        if (span >= floor && !seen.has(`${i}:${j}`)) { seen.add(`${i}:${j}`); windows.push(scoreWindow(ordered.slice(i, j + 1))); }
      }
    }
  };
  collect(min);
  collect(4); // sparse speech: leftover one-liners become short clips instead of being dropped
  windows.sort((a, b) => b.score - a.score || a.start - b.start);
  const picked: Clip[] = [];
  for (const clip of windows) {
    if (picked.length >= count) break;
    if (picked.some((p) => clip.start < p.end && clip.end > p.start)) continue;
    picked.push(clip);
  }
  return picked.sort((a, b) => a.start - b.start);
}

export const fmtTime = (s: number) => {
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, "0")}`;
};
