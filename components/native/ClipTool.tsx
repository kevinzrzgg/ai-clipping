"use client";

import { useRef, useState, type ChangeEvent, type DragEvent, type MouseEvent as ReactMouseEvent } from "react";
import { Dropzone, Field, Fields, PrimaryAction, ToolFrame } from "@/components/Layout";
import { LimitCard, OfferCard, PaywallMoments } from "@/components/Paywall";
import { chooseClips, fmtTime, type Clip } from "@/lib/clip-engine";
import { CLIP_MAX_BYTES, ClipTranscribeError, isVideoFile, renderClip, transcribeVideo, type ClipPhase } from "@/lib/clip-transcriber";
import { formatMessage, type UiStrings } from "@/lib/ui-strings";


export const TOOL_ID = "clip";

type Render = { blob: Blob; ext: "mp4" | "webm"; url: string; fraction: number; error?: boolean };
export type ClipPreset = { id: string; label: string; min: number; max: number };
type Props = { ui: UiStrings; presets?: ClipPreset[]; initialPreset?: string };

const GB_LIMIT = CLIP_MAX_BYTES / (1024 * 1024 * 1024);

/** The pricing contract's entry offer: Pro, $2 the first month, then $12 a month. */
const ENTRY_OFFER = { id: "creator-intro", tierId: "creator", href: "/api/pay/checkout?plan=creator" };

export function ClipTool({ ui, presets, initialPreset }: Props) {
  const initial = presets?.find((p) => p.id === initialPreset);
  const [file, setFile] = useState<File | null>(null);
  const [badType, setBadType] = useState<string | null>(null);
  const [overLimit, setOverLimit] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [picking, setPicking] = useState(false);
  const [phase, setPhase] = useState<ClipPhase | null>(null);
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [clips, setClips] = useState<Clip[]>([]);
  const [minS, setMinS] = useState(initial?.min ?? 15);
  const [maxS, setMaxS] = useState(initial?.max ?? 60);
  const [preset, setPreset] = useState<string | null>(initial?.id ?? null);
  const [renders, setRenders] = useState<Record<number, Render>>({});
  const [playing, setPlaying] = useState<Record<number, boolean>>({});
  const [clock, setClock] = useState<Record<number, number>>({});
  const input = useRef<HTMLInputElement>(null);
  const aborter = useRef<AbortController | null>(null);
  const vids = useRef<Record<number, HTMLVideoElement | null>>({});
  // One stop signal per render in flight, so a new run or a new file ends the old ones.
  const renderStops = useRef<Record<number, AbortController>>({});
  const stopRenders = () => {
    for (const stop of Object.values(renderStops.current)) stop.abort();
    renderStops.current = {};
  };

  const working = phase !== null;
  const state = working ? "working" : error || badType || overLimit ? "error" : note || clips.length ? "result" : "idle";

  const take = (picked: File | undefined | null) => {
    if (!picked) return;
    stopRenders();
    setError(null); setClips([]); setRenders({}); setNote(null); setBadType(null); setOverLimit(false);
    if (!isVideoFile(picked)) { setBadType(ui.clipWrongType); setFile(null); return; }
    if (picked.size > CLIP_MAX_BYTES) { setOverLimit(true); setFile(null); return; }
    setFile(picked);
  };
  const onChange = (event: ChangeEvent<HTMLInputElement>) => { setPicking(false); take(event.target.files?.[0]); event.target.value = ""; };
  const onDrop = (event: DragEvent) => { event.preventDefault(); setOver(false); setPicking(false); take(event.dataTransfer.files?.[0]); };
  // Clicking anywhere in the drop zone (not just the Choose-file label) opens the picker and highlights the zone
  // while the browser dialog is up; the highlight clears when the dialog closes or a file lands.
  const openPicker = (event: ReactMouseEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("button, a")) return;
    setPicking(true);
    input.current?.click();
    window.addEventListener("focus", () => setPicking(false), { once: true });
    window.setTimeout(() => setPicking(false), 60000);
  };
  const applyPreset = (p: ClipPreset) => { setMinS(p.min); setMaxS(p.max); setPreset(p.id); };

  // The kit waits 1.2s after a download click before it posts "export", and a
  // blob download can leave the page before that lands. Post it at the click,
  // with the same body the kit sends, so the row is stored before the file starts.
  const reportExport = (format: string) => {
    const body = JSON.stringify({ name: "export", path: window.location.pathname, props: { format }, sid: "" });
    if (navigator.sendBeacon?.("/api/_site/events", new Blob([body], { type: "application/json" }))) return;
    void fetch("/api/_site/events", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => {});
  };

  const onPhase = (next: ClipPhase, d?: number, t?: number) => { setPhase(next); if (t) { setTotal(t); setDone(d ?? 0); } };
  const failWith = (code: string) => { setError(code); setPhase(null); };

  const run = async () => {
    if (!file) { input.current?.focus(); input.current?.click(); return; }
    if (working) return;
    stopRenders();
    setError(null); setClips([]); setRenders({});
    const controller = new AbortController(); aborter.current = controller;
    setPhase("reading"); setDone(0); setTotal(1);
    try {
      const { segments } = await transcribeVideo(file, onPhase, controller.signal);
      onPhase("scoring");
      await new Promise((r) => setTimeout(r, 30));
      const found = chooseClips(segments, minS, maxS);
      if (!found.length) throw new ClipTranscribeError("no_clips", "no_clips");
      setClips(found);
      setPhase(null);
      // Auto-start the first clip so the visitor sees the finished video and
      // download without a second click.
      void render(0, found[0]);
    } catch (thrown) {
      const code = thrown instanceof ClipTranscribeError ? thrown.code : "generic";
      setPhase(null);
      if (code === "no_speech") setNote(ui.clipNoSpeech);
      else if (code === "no_clips") setNote(formatMessage(ui.clipNoClips, { min: minS, max: maxS }));
      else if (code === "cancelled") setNote(ui.clipCancelled);
      else failWith(code);
    } finally { aborter.current = null; }
  };
  const cancel = () => { aborter.current?.abort(); };

  const render = async (index: number, clipArg?: Clip) => {
    const clip = clipArg ?? clips[index];
    if (!clip || !file) return;
    // A press while this clip is already rendering must not restart it silently.
    if (renderStops.current[index]) return;
    const controller = new AbortController();
    renderStops.current[index] = controller;
    setRenders((r) => ({ ...r, [index]: { blob: new Blob(), ext: "mp4", url: "", fraction: 0 } }));
    try {
      const out = await renderClip(file, clip, controller.signal, (fraction) => setRenders((r) => ({ ...r, [index]: { ...r[index], fraction } })));
      setRenders((r) => ({ ...r, [index]: { ...out, url: URL.createObjectURL(out.blob), fraction: 1 } }));
    } catch (thrown) {
      if (thrown instanceof DOMException && thrown.name === "AbortError") {
        // Stopped on purpose (new run or new file): drop the placeholder, keep the last result.
        setRenders((r) => { const next = { ...r }; delete next[index]; return next; });
      } else {
        setRenders((r) => ({ ...r, [index]: { blob: new Blob(), ext: "mp4", url: "", fraction: 0, error: true } }));
      }
    } finally { delete renderStops.current[index]; }
  };

  const togglePlay = (index: number) => {
    const v = vids.current[index]; if (!v) return;
    if (v.paused) void v.play(); else v.pause();
  };

  const reasonText: Record<Clip["reasons"][number], string> = {
    question: ui.clipReasonHookQuestion, number: ui.clipReasonHookNumber, you: ui.clipReasonHookYou, complete: ui.clipReasonComplete, dense: ui.clipReasonDense,
  };
  const stageText = phase === "reading" ? ui.clipStageReading
    : phase === "loading" ? ui.clipStageLoading
    : phase === "transcribing" ? formatMessage(ui.clipStageTranscribing, { done, total })
    : phase === "scoring" ? ui.clipStageScoring : "";
  const progress = phase === "reading" ? 4 : phase === "loading" ? 10 : phase === "transcribing" ? 10 + Math.round((done / total) * 85) : phase === "scoring" ? 98 : 0;
  const errorMessages: Record<string, string> = {
    decode: ui.clipCouldNotLoad, could_not_load: ui.clipErrorLoadRetry, generic: ui.clipErrorLoadRetry,
    decode_error: ui.clipDecodingError, read_error: ui.clipReadError, runtime_unavailable: ui.clipErrorLoadRetry,
  };
  const errorText = error ? errorMessages[error] ?? ui.clipErrorLoadRetry : null;
  const errorCode = error === "could_not_load" || error === "generic" || error === "runtime_unavailable" ? "runtime_unavailable" : error ? "decode_error" : undefined;
  const offer = { ...ENTRY_OFFER, button: ui.paywallOfferButton, terms: ui.paywallOfferTerms };

  return (
    <PaywallMoments>
      <div data-capability="clip-tool" data-operation="clip" data-tool="clip-local-video" data-state={state} className={over ? "is-over" : undefined}>
        <ToolFrame id="clip-tool" label={ui.clipToolLabel} state={state} error={errorCode}
          input={
            <div className="clip-input">
              <div className={picking ? "clip-drop is-picking" : "clip-drop"} data-primary-upload="" onPointerDown={() => setPicking(true)} onClick={openPicker} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={onDrop}><Dropzone over={over || picking}
                file={<input ref={input} id="clip-file" data-tool-input="source" type="file" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v,.webm" onChange={onChange} />}
                choose={ui.clipChoose}>
                <p className="clip-drop-text">{ui.clipDropText}</p>
                <p className="clip-drop-hint">{ui.clipDropHint}</p>
                {file ? <p className="clip-file-ready" data-file-ready>{formatMessage(ui.clipFileReady, { name: file.name })}</p> : null}
                {badType ? <p className="clip-error" role="alert">{badType}</p> : null}
              </Dropzone></div>
              {overLimit ? (
                <LimitCard offer={offer} title={ui.paywallLimitTitle}
                  limit={{ free: GB_LIMIT, paid: 5, unit: "gigabyte" }}
                  freeLabel={ui.clipLimitFree}
                  paidLabel={ui.clipLimitPaid}
                  workaround={ui.paywallLimitWorkaround} />
              ) : null}
              {working ? (
                <div className="clip-progress" data-progress>
                  <p role="status" aria-live="polite">{stageText}</p>
                  <div className="clip-bar" role="progressbar" aria-label={ui.clipProgressLabel} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{ width: `${progress}%` }} /></div>
                  <button type="button" className="clip-link" onClick={cancel}>{ui.clipCancel}</button>
                </div>
              ) : (
                <PrimaryAction className="clip-start" data-jtbd-action="clip-run" onClick={run}>{file ? ui.clipStart : ui.clipStartHint}</PrimaryAction>
              )}
              {!working && error ? (
                <div className="clip-error-row">
                  <p className="clip-error" role="alert" data-error-message>{errorText}</p>
                  <button type="button" className="clip-link" onClick={() => setError(null)}>{ui.clipCancel}</button>
                </div>
              ) : null}
            </div>
          }
          result={clips.length ? (
            <div className="clip-results" data-tool-output={JSON.stringify(clips.map((c) => ({ start: c.start, end: c.end, score: c.score, title: c.hook })))}>
              <h2 className="clip-results-title">{formatMessage(ui.clipResultsTitle, { n: clips.length, name: file?.name ?? "" })}</h2>
              <ol className="clip-list">
                {clips.map((clip, index) => {
                  const r = renders[index];
                  const seconds = Math.round(clip.end - clip.start);
                  return (
                    <li key={index} className="clip-card" data-clip-score={clip.score}>
                      <div className="clip-card-head">
                        <span className="clip-score" role="img" aria-label={formatMessage(ui.clipScore, { score: clip.score })}>{clip.score}</span>
                        <div>
                          <h3 className="clip-title">{clip.hook}</h3>
                          <p className="clip-meta">{formatMessage(ui.clipDuration, { seconds })} · {fmtTime(clip.start)}–{fmtTime(clip.end)}</p>
                        </div>
                      </div>
                      <p className="clip-reason">{clip.reasons.map((k) => reasonText[k]).join(". ")}.</p>
                      <p className="clip-seam">{clip.segments.map((s) => s.text).join(" ")}</p>
                      {r?.url ? (
                        <div className="clip-player">
                          <video className="clip-video"
                            ref={(el) => { vids.current[index] = el; }}
                            src={r.url} preload="metadata" playsInline
                            aria-label={formatMessage(ui.clipPlayClip, { n: index + 1 })}
                            onPlay={() => setPlaying((p) => ({ ...p, [index]: true }))}
                            onPause={() => setPlaying((p) => ({ ...p, [index]: false }))}
                            onEnded={() => { setPlaying((p) => ({ ...p, [index]: false })); setClock((c) => ({ ...c, [index]: 0 })); }}
                            onTimeUpdate={() => setClock((c) => ({ ...c, [index]: vids.current[index]?.currentTime ?? 0 }))}
                          />
                          <div className="clip-player-row">
                            <button type="button"
                              className={"clip-play" + (playing[index] ? " is-playing" : "")}
                              aria-label={playing[index] ? formatMessage(ui.clipPauseLabel, { n: index + 1 }) : formatMessage(ui.clipPlayLabel, { n: index + 1 })}
                              onClick={() => togglePlay(index)}>
                              <svg className="clip-ico-play" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="currentColor" /></svg>
                              <svg className="clip-ico-pause" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5h3v11H4zM9 2.5h3v11H9z" fill="currentColor" /></svg>
                              <span>{playing[index] ? ui.clipPause : ui.clipPlay}</span>
                            </button>
                            <input className="clip-seek" type="range" min={0} max={100} step={0.1}
                              value={seconds ? ((clock[index] ?? 0) / seconds) * 100 : 0}
                              aria-label={ui.clipSeek}
                              onChange={(e) => {
                                const v = vids.current[index]; if (!v) return;
                                v.currentTime = (Number(e.target.value) / 100) * seconds;
                                setClock((c) => ({ ...c, [index]: v.currentTime }));
                              }} />
                            <span className="clip-clock">{fmtTime(clock[index] ?? 0)} / {fmtTime(seconds)}</span>
                          </div>
                        </div>
                      ) : null}
                      {r && !r.url && !r.error ? <p className="clip-rendering" role="status">{formatMessage(ui.clipRendering, { seconds: Math.round(seconds * (1 - r.fraction)) })}</p> : null}
                      {r?.error ? <p className="clip-error" role="alert">{ui.clipRenderError}</p> : null}
                      <div className="clip-card-actions">
                        {!r?.url ? <button type="button" className="clip-secondary" aria-busy={!!r && !r.error} onClick={() => void render(index)}>{r?.error ? ui.clipRetry : ui.clipRender}</button> : null}
                        {r?.url ? <a className="clip-secondary clip-dl" href={r.url} download={`${file?.name.replace(/\.\w+$/, "") || "clip"}-${index + 1}.${r.ext}`} data-download={r.ext} data-shipsite-export={r.ext} onClick={() => reportExport(r.ext)}>{r.ext === "mp4" ? ui.clipDownloadMp4 : ui.clipDownloadWebm}</a> : null}
                      </div>
                      <details className="clip-transcript">
                        <summary>{ui.clipTranscript}</summary>
                        <p>{clip.segments.map((s) => `${fmtTime(s.start)} ${s.text}`).join(" ")}</p>
                      </details>
                    </li>
                  );
                })}
              </ol>
              <OfferCard moment="result" offer={offer} title={ui.paywallResultTitle}
                bullets={[ui.paywallBulletMinutes, ui.paywallBulletUploads]} />
              {file ? <button type="button" className="clip-link clip-again" onClick={() => { stopRenders(); setClips([]); setRenders({}); setError(null); setNote(null); }}>{ui.clipNew}</button> : null}
            </div>
          ) : note ? (
            <div className="clip-note" data-tool-output={JSON.stringify({ status: "no-speech", message: note })}>{note}</div>
          ) : null}
          options={
            <div className="clip-options">
              {presets?.length ? (
                <div className="clip-presets" role="group" aria-label={ui.clipPresetLabel}>
                  {presets.map((p) => (
                    <button key={p.id} type="button"
                      className={"clip-secondary clip-preset" + (preset === p.id ? " is-active" : "")}
                      aria-pressed={preset === p.id}
                      onClick={() => applyPreset(p)}>{p.label}</button>
                  ))}
                </div>
              ) : null}
              <Fields columns={2}>
                <Field label={ui.clipMinLabel} htmlFor="clip-min">
                  <input id="clip-min" data-tool-input="minseconds" type="number" inputMode="numeric" min={10} max={180} step={1} value={minS}
                    onChange={(e) => { setMinS(Number(e.target.value) || 0); setPreset(null); }} />
                </Field>
                <Field label={ui.clipMaxLabel} htmlFor="clip-max">
                  <input id="clip-max" data-tool-input="maxseconds" type="number" inputMode="numeric" min={10} max={180} step={1} value={maxS}
                    onChange={(e) => { setMaxS(Number(e.target.value) || 0); setPreset(null); }} />
                </Field>
              </Fields>
              <p className="clip-options-note">{ui.clipMoreOptionsNote}</p>
            </div>
          }
          optionsLabel={ui.clipOptions}
        />
      </div>
    </PaywallMoments>
  );
}
