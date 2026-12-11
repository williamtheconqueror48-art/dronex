"use client";

import { useCallback, useRef, useState } from "react";
import { Panel, btnCls, Mono } from "./ui";

export interface VideoMeta {
  file: File;
  url: string;
  width: number;
  height: number;
  duration_s: number;
  /** 0..100. Resolution tier + duration/file-size signal. Heuristic, shown as such. */
  qualityScore: number;
  qualityNote: string;
}

function scoreQuality(
  width: number,
  height: number,
  duration_s: number,
  sizeBytes: number,
): { score: number; note: string } {
  const pixels = width * height;
  let res = 0;
  let resLabel = "unknown resolution";
  if (pixels >= 3840 * 2160) { res = 55; resLabel = "4K"; }
  else if (pixels >= 1920 * 1080) { res = 48; resLabel = "1080p"; }
  else if (pixels >= 1280 * 720) { res = 38; resLabel = "720p"; }
  else if (pixels >= 854 * 480) { res = 26; resLabel = "480p"; }
  else if (pixels > 0) { res = 14; resLabel = `${width}x${height} (low)`; }
  // Bitrate proxy: bytes per second of footage. Thin files starve the detector.
  const bps = duration_s > 0 ? (sizeBytes * 8) / duration_s : 0;
  let rate = 0;
  if (bps >= 8_000_000) rate = 30;
  else if (bps >= 4_000_000) rate = 24;
  else if (bps >= 1_500_000) rate = 16;
  else if (bps > 0) rate = 8;
  let dur = 0;
  if (duration_s >= 10) dur = 15;
  else if (duration_s >= 3) dur = 10;
  else if (duration_s > 0) dur = 5;
  const score = Math.max(0, Math.min(100, res + rate + dur));
  const note =
    score >= 80
      ? `${resLabel} footage at a healthy bitrate. Detection and identification confidence should hold.`
      : score >= 55
        ? `${resLabel} footage. Usable, but expect lower per-step confidence than 1080p+ source.`
        : `Low-resolution / low-bitrate footage (${resLabel}). Detection may miss small or distant drones and every downstream confidence drops — treat verdicts as provisional.`;
  return { score, note };
}

export default function UploadPanel({ onVideo }: { onVideo: (meta: VideoMeta | null) => void }) {
  const [drag, setDrag] = useState(false);
  const [meta, setMeta] = useState<VideoMeta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(
    (file: File) => {
      setError(null);
      if (!file.type.startsWith("video/")) {
        setError(`Not a video file: ${file.type || "unknown type"}. Upload a video file.`);
        return;
      }
      const url = URL.createObjectURL(file);
      const v = document.createElement("video");
      v.preload = "metadata";
      v.src = url;
      v.onloadedmetadata = () => {
        const width = v.videoWidth || 0;
        const height = v.videoHeight || 0;
        const duration_s = Number.isFinite(v.duration) ? v.duration : 0;
        const { score, note } = scoreQuality(width, height, duration_s, file.size);
        const m: VideoMeta = { file, url, width, height, duration_s, qualityScore: score, qualityNote: note };
        setMeta(m);
        onVideo(m);
      };
      v.onerror = () => {
        setError("Browser could not read this video file. Try another format (MP4/WebM/MOV).");
        URL.revokeObjectURL(url);
      };
    },
    [onVideo],
  );

  return (
    <Panel title="01 // VIDEO INPUT">
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => e.key === "Enter" && inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          const f = e.dataTransfer.files?.[0];
          if (f) handleFile(f);
        }}
        className={`cursor-pointer border border-dashed px-4 py-6 text-center font-mono text-xs ${
          drag ? "border-[#C1121F] bg-[#C1121F]/10 text-[#F4F1EA]" : "border-[#262626] text-[#8A8781]"
        }`}
      >
        <p className="text-[#F4F1EA]">DROP VIDEO HERE — OR CLICK TO SELECT</p>
        <p className="mt-1 text-[12px]">Any format the browser accepts, any resolution. The video stays on this device; only the keyframe you run detection on is sent to the DRONEX server, and nothing is stored unless you save a case.</p>
        <input
          ref={inputRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
          }}
        />
      </div>

      {error && <p className="mt-2 font-mono text-[12px] text-[#E8A33D]">! {error}</p>}

      {meta && (
        <div className="mt-3 space-y-2">
          <div className="flex flex-wrap gap-x-6 gap-y-1 font-mono text-xs">
            <span><span className="text-[#8A8781]">FILE </span>{meta.file.name}</span>
            <span><span className="text-[#8A8781]">SIZE </span>{(meta.file.size / 1_000_000).toFixed(2)} MB</span>
            <span><span className="text-[#8A8781]">RES </span>{meta.width}x{meta.height}</span>
            <span><span className="text-[#8A8781]">DUR </span>{meta.duration_s.toFixed(1)}s</span>
            <span><span className="text-[#8A8781]">TYPE </span>{meta.file.type || "unknown"}</span>
          </div>
          <div>
            <div className="flex items-baseline justify-between font-mono text-[12px]">
              <span className="tracking-wider text-[#8A8781]">INPUT QUALITY SCORE</span>
              <span className={meta.qualityScore >= 80 ? "text-[#3FA66A]" : meta.qualityScore >= 55 ? "text-[#E8A33D]" : "text-[#C1121F]"}>
                {meta.qualityScore}/100
              </span>
            </div>
            <div className="mt-1 h-2 w-full bg-[#111111] border border-[#262626]">
              <div
                className={`h-full ${meta.qualityScore >= 80 ? "bg-[#3FA66A]" : meta.qualityScore >= 55 ? "bg-[#E8A33D]" : "bg-[#C1121F]"}`}
                style={{ width: `${meta.qualityScore}%` }}
              />
            </div>
            <p className="mt-1 font-mono text-[12px] leading-relaxed text-[#8A8781]">{meta.qualityNote}</p>
            <p className="mt-1 font-mono text-[11px] text-[#8A8781]/70">
              Heuristic only: resolution tier + bitrate proxy + duration. It is not a measurement of the drone in frame.
            </p>
          </div>
          <video src={meta.url} controls className="w-full border border-[#262626] bg-black" />
          <button className={btnCls} onClick={() => { setMeta(null); onVideo(null); }}>
            CLEAR VIDEO
          </button>
          <Mono dim>— clearing drops the video and all downstream steps.</Mono>
        </div>
      )}
    </Panel>
  );
}
