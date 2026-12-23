"use client";

import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { Dropzone, Field, Fields, PrimaryAction, ToolFrame } from "@/components/Layout";
import { chooseClips, fmtTime, type Clip, type ClipLength } from "@/lib/clip-engine";
import { CLIP_MAX_BYTES, ClipTranscribeError, isVideoFile, renderClip, transcribeVideo, type ClipPhase } from "@/lib/clip-transcriber";
import { formatMessage, type UiStrings } from "@/lib/ui-strings";

export const TOOL_ID = "clip";

type Render = { blob: Blob; ext: "mp4" | "webm"; url: string; fraction: number; error?: boolean };
type Props = { ui: UiStrings };

const COUNTS = [3, 5, 8];
const MB_LIMIT = Math.round(CLIP_MAX_BYTES / (1024 * 1024));

export function ClipTool({ ui }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [badFile, setBadFile] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [phase, setPhase] = useState<ClipPhase | null>(null);
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [clips, setClips] = useState<Clip[]>([]);
  const [length, setLength] = useState<ClipLength>("standard");
  const [count, setCount] = useState(5);
  const [renders, setRenders] = useState<Record<number, Render>>({});
  const input = useRef<HTMLInputElement>(null);
  const aborter = useRef<AbortController | null>(null);

  const working = phase !== null;
  const state = working ? "working" : error || badFile ? "error" : note || clips.length ? "result" : "idle";

  const take = (picked: File | undefined | null) => {
    if (!picked) return;
    setError(null); setClips([]); setRenders({}); setNote(null);
    if (!isVideoFile(picked)) { setBadFile(ui.clipWrongType); setFile(null); return; }
    if (picked.size > CLIP_MAX_BYTES) { setBadFile(formatMessage(ui.clipTooLarge, { limit: `${MB_LIMIT} MB` })); setFile(null); return; }
    setBadFile(null); setFile(picked);
  };
  const onChange = (event: ChangeEvent<HTMLInputElement>) => { take(event.target.files?.[0]); event.target.value = ""; };
  const onDrop = (event: DragEvent) => { event.preventDefault(); setOver(false); take(event.dataTransfer.files?.[0]); };

  const onPhase = (next: ClipPhase, d?: number, t?: number) => { setPhase(next); if (t) { setTotal(t); setDone(d ?? 0); } };
  const failWith = (code: string) => { setError(code); setPhase(null); };

  const run = async () => {
    if (!file) { input.current?.focus(); input.current?.click(); return; }
    if (working) return;
    setError(null); setClips([]); setRenders({});
    const controller = new AbortController(); aborter.current = controller;
    setPhase("reading"); setDone(0); setTotal(1);
    try {
      const { segments } = await transcribeVideo(file, onPhase, controller.signal);
      onPhase("scoring");
      await new Promise((r) => setTimeout(r, 30));
      const found = chooseClips(segments, length, count);
      if (!found.length) throw new ClipTranscribeError("no_clips", "no_clips");
      setClips(found);
      setPhase(null);
    } catch (thrown) {
      const code = thrown instanceof ClipTranscribeError ? thrown.code : "generic";
      setPhase(null);
      if (code === "no_speech") setNote(ui.clipNoSpeech);
      else if (code === "no_clips") setNote(formatMessage(ui.clipNoClips, { min: length === "long" ? 30 : 15 }));
      else if (code === "cancelled") setNote(ui.clipCancelled);
      else failWith(code);
    } finally { aborter.current = null; }
  };
  const cancel = () => { aborter.current?.abort(); };

  const render = async (index: number) => {
    const clip = clips[index]; if (!clip || !file) return;
    const controller = new AbortController();
    setRenders((r) => ({ ...r, [index]: { blob: new Blob(), ext: "mp4", url: "", fraction: 0 } }));
    try {
      const out = await renderClip(file, clip, controller.signal, (fraction) => setRenders((r) => ({ ...r, [index]: { ...r[index], fraction } })));
      setRenders((r) => ({ ...r, [index]: { ...out, url: URL.createObjectURL(out.blob), fraction: 1 } }));
    } catch {
      setRenders((r) => ({ ...r, [index]: { blob: new Blob(), ext: "mp4", url: "", fraction: 0, error: true } }));
    }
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
    decode: ui.clipCouldNotLoad, could_not_load: ui.clipCouldNotLoad, generic: ui.clipGenericError,
  };
  const errorText = error ? errorMessages[error] ?? ui.clipGenericError : null;
  const errorCode = error === "could_not_load" ? "runtime_unavailable" : error ? "decode_error" : undefined;

  return (
    <div data-capability="clip-local-video" data-operation="clip" data-tool="clip-local-video" data-state={state} className={over ? "is-over" : undefined}>
      <ToolFrame id="clip-tool" label={ui.clipToolLabel} state={state} error={errorCode}
        input={
          <div className="clip-input">
            <div className="clip-drop" onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={onDrop}><Dropzone over={over}
              file={<input ref={input} id="clip-file" data-tool-input="file" type="file" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v,.webm" onChange={onChange} />}
              choose={ui.clipChoose}>
              <p className="clip-drop-text">{ui.clipDropText}</p>
              <p className="clip-drop-hint">{ui.clipDropHint}</p>
              {file ? <p className="clip-file-ready" data-file-ready>{formatMessage(ui.clipFileReady, { name: file.name })}</p> : null}
              {badFile ? <p className="clip-error" role="alert">{badFile}</p> : null}
            </Dropzone></div>
            {working ? (
              <div className="clip-progress" data-progress>
                <p role="status" aria-live="polite">{stageText}</p>
                <div className="clip-bar" role="progressbar" aria-label={ui.clipProgressLabel} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{ width: `${progress}%` }} /></div>
                <button type="button" className="clip-link" onClick={cancel}>{ui.clipCancel}</button>
              </div>
            ) : (
              <PrimaryAction className="clip-start" data-jtbd-action="clip-run" onClick={run} aria-disabled={!file && !badFile || undefined}>{file || badFile ? ui.clipStart : ui.clipStartHint}</PrimaryAction>
            )}
            {!working && error ? <p className="clip-error" role="alert" data-error-message>{errorText}</p> : null}
          </div>
        }
        result={clips.length ? (
          <div className="clip-results" data-tool-output={JSON.stringify(clips.map((c) => ({ start: c.start, end: c.end, score: c.score, title: c.hook })))}>
            <h2 className="clip-results-title">{formatMessage(ui.clipResultsTitle, { n: clips.length })}</h2>
            <ol className="clip-list">
              {clips.map((clip, index) => {
                const r = renders[index];
                return (
                  <li key={index} className="clip-card" data-clip-score={clip.score}>
                    <div className="clip-card-head">
                      <span className="clip-score" role="img" aria-label={formatMessage(ui.clipScore, { score: clip.score })}>{clip.score}</span>
                      <div>
                        <h3 className="clip-title">{clip.hook}</h3>
                        <p className="clip-meta">{formatMessage(ui.clipDuration, { seconds: Math.round(clip.end - clip.start) })} · {formatMessage(ui.clipFrom, { start: fmtTime(clip.start) })}</p>
                      </div>
                    </div>
                    <p className="clip-reason">{clip.reasons.map((k) => reasonText[k]).join(". ")}.</p>
                    {r?.url ? (
                      <video className={r.fraction >= 1 ? undefined : "is-rendering"} src={r.url} controls preload="metadata" aria-label={formatMessage(ui.clipPlayClip, { n: index + 1 })} />
                    ) : null}
                    {r && !r.url && !r.error ? <p className="clip-rendering" role="status">{formatMessage(ui.clipRendering, { seconds: Math.round((clip.end - clip.start) * (1 - r.fraction)) })}</p> : null}
                    {r?.error ? <p className="clip-error" role="alert">{ui.clipRenderError}</p> : null}
                    <div className="clip-card-actions">
                      {!r?.url ? <button type="button" className="clip-secondary" onClick={() => render(index)}>{ui.clipRender}</button> : null}
                      {r?.url ? <a className="clip-primary" href={r.url} download={`${file?.name.replace(/\.\w+$/, "") || "clip"}-${index + 1}.${r.ext}`} data-download={r.ext}>{r.ext === "mp4" ? ui.clipDownloadMp4 : ui.clipDownloadWebm}</a> : null}
                    </div>
                    <details className="clip-transcript">
                      <summary>{ui.clipTranscript}</summary>
                      <p>{clip.segments.map((s) => `${fmtTime(s.start)} ${s.text}`).join(" ")}</p>
                    </details>
                  </li>
                );
              })}
            </ol>
            {file ? <button type="button" className="clip-link clip-again" onClick={() => { setClips([]); setRenders({}); setError(null); setNote(null); }}>{ui.clipNew}</button> : null}
          </div>
        ) : note ? (
          <div className="clip-note" data-tool-output={JSON.stringify({ status: "no-speech", message: note })}>{note}</div>
        ) : null}
        options={
          <Fields columns={2}>
            <Field label={ui.clipClipLength} htmlFor="clip-length">
              <select id="clip-length" value={length} onChange={(e) => setLength(e.target.value as ClipLength)}>
                <option value="short">{ui.clipLengthShort}</option>
                <option value="standard">{ui.clipLengthStandard}</option>
                <option value="long">{ui.clipLengthLong}</option>
              </select>
            </Field>
            <Field label={ui.clipCount} htmlFor="clip-count">
              <select id="clip-count" value={count} onChange={(e) => setCount(Number(e.target.value))}>
                {COUNTS.map((n) => <option key={n} value={n}>{formatMessage(ui.clipCountOne, { n })}</option>)}
              </select>
            </Field>
          </Fields>
        }
        optionsLabel={ui.clipOptions}
      />
    </div>
  );
}
