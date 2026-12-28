// In-browser transcription of a long video's audio: decoded here, cut in windows, sent to the site's speech worker.
export type ClipPhase = "reading" | "loading" | "transcribing" | "scoring";
export type Segment = { start: number; end: number; text: string };

type Reply = { id: number; ok?: boolean; type?: string; error?: string; highlights?: { highlights?: unknown[] } };
// The contract's free tier takes files up to 2 GB in the browser (pricing.md, free.max_upload_mb 2048).
export const CLIP_MAX_BYTES = 2 * 1024 * 1024 * 1024;
import { MediaTranscriptionError } from "@/lib/media-transcription";
const WINDOW = 20; // seconds per model pass; 20 s windows time reliably on speech over music

export class ClipTranscribeError extends Error {
  constructor(public code: "could_not_load" | "no_speech" | "no_clips" | "decode" | "cancelled" | "generic", message: string) { super(message); }
}

export function isVideoFile(file: File) {
  return /\.(mp4|m4v|mov|webm)$/i.test(file.name) || /^video\/(mp4|quicktime|webm|x-matroska)/.test(file.type);
}

async function decodeAudio(file: File, signal: AbortSignal): Promise<AudioBuffer> {
  const url = URL.createObjectURL(file);
  const context = new AudioContext({ sampleRate: 16000 });
  try {
    const data = await file.arrayBuffer();
    signal.throwIfAborted();
    return await context.decodeAudioData(data);
  } catch (error) {
    if (signal.aborted) throw new ClipTranscribeError("cancelled", "cancelled");
    throw new ClipTranscribeError("decode", "decode");
  } finally {
    await context.close().catch(() => undefined);
    URL.revokeObjectURL(url);
  }
}

function pcmOf(buffer: AudioBuffer): Float32Array {
  const pcm = new Float32Array(buffer.length);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const samples = buffer.getChannelData(c);
    for (let i = 0; i < samples.length; i++) pcm[i] += samples[i] / buffer.numberOfChannels;
  }
  return pcm;
}

/** Whether the speech worker script is reachable (a cheap HEAD), used to name a failure honestly. */
export async function runtimeReachable(): Promise<boolean> {
  try { const response = await fetch("/__shipsite/media/worker.mjs", { method: "HEAD" }); return response.ok; }
  catch { return false; }
}

export async function transcribeVideo(file: File, onPhase: (phase: ClipPhase, done?: number, total?: number) => void, signal: AbortSignal): Promise<{ segments: Segment[]; duration: number }> {
  const decoded = await decodeAudio(file, signal);
  if (!decoded.length) throw new ClipTranscribeError("no_speech", "no_speech");
  const pcm = pcmOf(decoded);
  const rate = decoded.sampleRate;
  const pending = new Map<number, { resolve: (r: Reply) => void; reject: (e: Error) => void }>();
  let sequence = 0;
  let worker: Worker | null = null;
  const failAll = (error: Error) => { for (const job of pending.values()) job.reject(error); pending.clear(); };
  // A fresh worker per attempt: after a load failure the old one can be dead, so each try opens its own.
  const openWorker = () => {
    const next = new Worker("/__shipsite/media/worker.mjs", { type: "module" });
    next.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.type === "progress") return; // the worker's live stage notes; the job ends with one reply
      const job = pending.get(data.id); if (job) { pending.delete(data.id); job.resolve(data); }
    };
    next.onmessageerror = next.onerror = () => failAll(new Error("load"));
    return next;
  };
  const abort = () => failAll(new ClipTranscribeError("cancelled", "cancelled"));
  signal.addEventListener("abort", abort, { once: true });
  const call = (type: "load" | "transcribe", audio?: Float32Array) => new Promise<Reply>((resolve, reject) => {
    const id = ++sequence; pending.set(id, { resolve, reject });
    try { worker!.postMessage({ id, type, audio }, audio ? [audio.buffer] : []); } catch (error) { pending.delete(id); reject(error); }
  });
  const loadOnce = async () => {
    const loaded = await call("load");
    if (!loaded.ok) throw new ClipTranscribeError("could_not_load", "could_not_load");
  };
  try {
    signal.throwIfAborted();
    onPhase("loading");
    worker = openWorker();
    try {
      await loadOnce();
    } catch (first) {
      // The first load often dies on a flaky connection or a worker that never came up:
      // retry once, on a fresh worker after a short delay, before the visitor is asked to press Find clips again.
      if (signal.aborted) throw first;
      worker?.terminate(); worker = null;
      await new Promise((resolve) => setTimeout(resolve, 1500));
      signal.throwIfAborted();
      onPhase("loading");
      worker = openWorker();
      await loadOnce();
    }
    const total = Math.max(1, Math.ceil(decoded.duration / WINDOW));
    const segments: Segment[] = [];
    // Highlights past `limit` seconds belong to the next part; each part is placed at its own offset.
    const take = (list: unknown[], offset: number, limit: number) => {
      for (const h of list) {
        const r = h as Record<string, unknown>;
        const hs = Number(r.start ?? r.startSeconds ?? 0), he = Number(r.end ?? r.endSeconds ?? 0);
        if (hs >= limit) continue;
        const text = String(r.text ?? r.sentence ?? "").trim();
        if (text && he > hs) segments.push({ start: hs + offset, end: Math.min(he, limit) + offset, text });
      }
    };
    for (let index = 0; index < total; index++) {
      signal.throwIfAborted();
      const offset = index * WINDOW;
      const from = offset * rate, to = Math.min(pcm.length, (offset + WINDOW) * rate);
      const slice = pcm.slice(from, to);
      const samples = slice.length;
      if (samples < rate) break;
      // Everything read off `slice` happens BEFORE the call: postMessage's transfer detaches this buffer.
      const seconds = samples / rate;
      const half = Math.floor(samples / 2);
      onPhase("transcribing", index + 1, total);
      const reply = await call("transcribe", slice);
      if (!reply.ok && String(reply.error).startsWith("transcript_")) {
        // A window the model could not time (music, noise) must not lose the whole video: try its halves, cut fresh from pcm.
        for (const [start, end, partOffset] of [[from, from + half, 0], [from + half, to, half / rate]] as const) {
          const part = pcm.slice(start, end);
          if (part.length < rate) continue;
          signal.throwIfAborted();
          const partSeconds = part.length / rate;
          const again = await call("transcribe", part);
          if (again.ok) take(again.highlights?.highlights ?? [], offset + partOffset, partSeconds);
        }
        continue;
      }
      if (!reply.ok) {
        if (reply.error !== "No speech detected") throw new ClipTranscribeError("generic", "generic");
        continue;
      }
      take(reply.highlights?.highlights ?? [], offset, seconds);
    }
    segments.sort((x, y) => x.start - y.start);
    const merged: Segment[] = [];
    for (const s of segments) { const last = merged[merged.length - 1]; if (last && s.start < last.end - 0.05 && s.text === last.text) continue; merged.push(s); }
    if (!merged.length) throw new ClipTranscribeError("no_speech", "no_speech");
    return { segments: merged, duration: decoded.duration };
  } catch (error) {
    if (signal.aborted) throw new ClipTranscribeError("cancelled", "cancelled");
    throw error;
  } finally { signal.removeEventListener("abort", abort); worker?.terminate(); }
}

export type Rendered = { blob: Blob; ext: "mp4" | "webm" };

/** Render one clip as a captioned 9:16 720p file from the visitor's own video, in real time. */
export function renderClip(file: File, clip: { start: number; end: number; segments: Segment[] }, signal: AbortSignal, onTick: (fraction: number) => void): Promise<Rendered> {
  return new Promise((resolve, reject) => {
    const mime = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"]
      .find((type) => MediaRecorder.isTypeSupported(type));
    if (!mime) return reject(new Error("unsupported"));
    const W = 720, H = 1280;
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.muted = false; video.playsInline = true; video.preload = "auto"; video.src = url;
    const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d")!;
    let audioContext: AudioContext | null = null, source: MediaElementAudioSourceNode | null = null, recorder: MediaRecorder | null = null;
    let raf = 0, stopped = false;
    const cleanup = () => {
      cancelAnimationFrame(raf); stopped = true;
      if (recorder && recorder.state !== "inactive") recorder.stop();
      video.pause(); video.removeAttribute("src"); video.load(); URL.revokeObjectURL(url);
      source?.disconnect(); audioContext?.close().catch(() => undefined);
      signal.removeEventListener("abort", cancel);
    };
    const cancel = () => { cleanup(); reject(new DOMException("Cancelled", "AbortError")); };
    const fail = () => { cleanup(); reject(new Error("render")); };
    const wrap = (text: string) => {
      const lines: string[] = []; let line = "";
      for (const word of text.split(/\s+/)) {
        const next = line ? `${line} ${word}` : word;
        if (ctx.measureText(next).width > W - 96 && line) { lines.push(line); line = word; } else line = next;
      }
      if (line) lines.push(line);
      return lines.slice(0, 3);
    };
    const draw = () => {
      const t = video.currentTime - clip.start;
      const vw = video.videoWidth, vh = video.videoHeight;
      ctx.fillStyle = "#0e2b2a"; ctx.fillRect(0, 0, W, H);
      if (vw && vh) {
        const scale = Math.max(W / vw, H / vh), dw = vw * scale, dh = vh * scale;
        ctx.drawImage(video, (W - dw) / 2, (H - dh) / 2, dw, dh);
      }
      const current = clip.segments.find((s) => t >= s.start - clip.start - 0.05 && t < s.end - clip.start + 0.05);
      if (current) {
        ctx.font = "600 44px 'Albert Sans', Arial, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        const lines = wrap(current.text);
        const h = lines.length * 56 + 36, y0 = H - 250 - h / 2;
        ctx.fillStyle = "rgba(14,43,42,0.78)"; ctx.fillRect(40, y0, W - 80, h);
        ctx.fillStyle = "#ffc857"; ctx.fillRect(40, y0, 8, h);
        ctx.fillStyle = "#eef7f5";
        lines.forEach((line, i) => ctx.fillText(line, W / 2 + 4, y0 + 18 + 28 + i * 56));
      }
      onTick(Math.min(1, Math.max(0, t / (clip.end - clip.start))));
    };
    signal.addEventListener("abort", cancel, { once: true });
    video.onloadeddata = async () => {
      try {
        audioContext = new AudioContext();
        source = audioContext.createMediaElementSource(video);
        const destination = audioContext.createMediaStreamDestination();
        source.connect(audioContext.destination); source.connect(destination);
        const stream = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...destination.stream.getAudioTracks()]);
        const rec: MediaRecorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
        recorder = rec;
        const chunks: BlobPart[] = [];
        rec.ondataavailable = (event) => event.data.size && chunks.push(event.data);
        rec.onstop = () => {
          cancelAnimationFrame(raf);
          if (signal.aborted || stopped) return;
          stopped = true; video.pause(); video.removeAttribute("src"); video.load(); URL.revokeObjectURL(url);
          source?.disconnect(); audioContext?.close().catch(() => undefined);
          signal.removeEventListener("abort", cancel);
          resolve({ blob: new Blob(chunks, { type: mime.split(";")[0] }), ext: mime.startsWith("video/mp4") ? "mp4" : "webm" });
        };
        await audioContext.resume();
        video.currentTime = clip.start;
        await video.play();
        rec.start(250);
        const tick = () => { if (stopped) return; draw(); if (video.currentTime >= clip.end - 0.04) { rec.requestData(); rec.stop(); return; } raf = requestAnimationFrame(tick); };
        tick();
      } catch { fail(); }
    };
    video.onerror = fail;
    video.load();
  });
}
