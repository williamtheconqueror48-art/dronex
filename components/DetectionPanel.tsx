"use client";

import { useEffect, useRef, useState } from "react";
import type { Detection, Keyframe } from "@/lib/types";
import { Panel, btnCls, btnRedCls, EmptyNote, Mono } from "./ui";
import ClaimBadge from "./ClaimBadge";

export const VERDICTS = [
  "drone",
  "likely_bird",
  "likely_aircraft",
  "not_a_drone",
  "unknown",
] as const;

export type Verdict = (typeof VERDICTS)[number];

const VERDICT_LABEL: Record<Verdict, string> = {
  drone: "DRONE",
  likely_bird: "LIKELY BIRD",
  likely_aircraft: "LIKELY AIRCRAFT",
  not_a_drone: "NOT A DRONE",
  unknown: "UNKNOWN",
};

export function KeyframeStrip({
  keyframes,
  selected,
  onSelect,
  onExtract,
  extracting,
  hasVideo,
}: {
  keyframes: Keyframe[];
  selected: number | null;
  onSelect: (index: number) => void;
  onExtract: () => void;
  extracting: boolean;
  hasVideo: boolean;
}) {
  return (
    <Panel
      title="02 // KEYFRAMES"
      right={
        <button className={btnCls} onClick={onExtract} disabled={!hasVideo || extracting}>
          {extracting ? "EXTRACTING…" : "EXTRACT KEYFRAMES"}
        </button>
      }
    >
      {!hasVideo && <EmptyNote>No video loaded. Load a video in step 01 first.</EmptyNote>}
      {hasVideo && keyframes.length === 0 && (
        <EmptyNote>
          No keyframes yet. Extraction runs in the browser via lib/keyframes.ts (ffmpeg.wasm,
          scene-change frames first, evenly-spaced fallback, max 16). If ffmpeg fails to load, a
          canvas frame-grab fallback runs instead.
        </EmptyNote>
      )}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {keyframes.map((k) => (
          <button
            key={k.index}
            onClick={() => onSelect(k.index)}
            className={`shrink-0 border bg-black text-left ${
              selected === k.index ? "border-[#C1121F]" : "border-[#262626] hover:border-[#8A8781]"
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={k.blobUrl} alt={`Keyframe ${k.index} at ${k.timestamp_s}s`} className="h-20 w-36 object-cover" />
            <span className="block px-1.5 py-1 font-mono text-[11px] text-[#8A8781]">
              #{k.index} · {k.timestamp_s.toFixed(2)}s · {k.width}x{k.height}
            </span>
          </button>
        ))}
      </div>
    </Panel>
  );
}

export default function DetectionPanel({
  keyframe,
  detections,
  onDetectionsChange,
  selectedId,
  onSelect,
  onRunDetection,
  detecting,
  detectionError,
}: {
  keyframe: Keyframe | null;
  detections: Detection[];
  onDetectionsChange: (d: Detection[]) => void;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onRunDetection: () => void;
  detecting: boolean;
  detectionError: string | null;
}) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [drawing, setDrawing] = useState<{ x0: number; y0: number } | null>(null);
  const [draft, setDraft] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const selected = detections.find((d) => d.id === selectedId) ?? null;

  const norm = (e: React.MouseEvent) => {
    const rect = imgRef.current!.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const commitBox = (end: { x: number; y: number }) => {
    if (!drawing || !keyframe) return;
    const x = Math.min(drawing.x0, end.x);
    const y = Math.min(drawing.y0, end.y);
    const w = Math.abs(end.x - drawing.x0);
    const h = Math.abs(end.y - drawing.y0);
    setDrawing(null);
    setDraft(null);
    if (w < 0.01 || h < 0.01) return;
    const d: Detection = {
      id: `manual-${Date.now()}`,
      keyframe_index: keyframe.index,
      timestamp_s: keyframe.timestamp_s,
      bbox: { x, y, w, h },
      confidence: 0,
      verdict: "unknown",
    };
    onDetectionsChange([...detections, d]);
    onSelect(d.id);
  };

  const setVerdict = (id: string, verdict: Verdict) => {
    onDetectionsChange(detections.map((d) => (d.id === id ? { ...d, verdict } : d)));
  };

  const removeDetection = (id: string) => {
    onDetectionsChange(detections.filter((d) => d.id !== id));
    if (selectedId === id) onSelect(null);
  };

  return (
    <Panel
      title="03 // DETECTION"
      right={
        <button className={btnCls} onClick={onRunDetection} disabled={!keyframe || detecting}>
          {detecting ? "RUNNING…" : "RUN DETECTOR"}
        </button>
      }
    >
      {!keyframe && <EmptyNote>Select a keyframe in step 02 to inspect it.</EmptyNote>}
      {keyframe && (
        <div className="grid gap-3 lg:grid-cols-[1fr_280px]">
          <div>
            <div className="relative inline-block w-full select-none border border-[#262626] bg-black">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                ref={imgRef}
                src={keyframe.blobUrl}
                alt={`Keyframe ${keyframe.index}`}
                className="w-full cursor-crosshair"
                draggable={false}
                onMouseDown={(e) => { const p = norm(e); setDrawing({ x0: p.x, y0: p.y }); setDraft({ x: p.x, y: p.y, w: 0, h: 0 }); }}
                onMouseMove={(e) => {
                  if (!drawing) return;
                  const p = norm(e);
                  setDraft({ x: Math.min(drawing.x0, p.x), y: Math.min(drawing.y0, p.y), w: Math.abs(p.x - drawing.x0), h: Math.abs(p.y - drawing.y0) });
                }}
                onMouseUp={(e) => commitBox(norm(e))}
              />
              {detections.map((d) => (
                <button
                  key={d.id}
                  onClick={() => onSelect(d.id)}
                  className={`absolute border-2 ${
                    selectedId === d.id ? "border-[#C1121F]" : "border-[#E8A33D]"
                  }`}
                  style={{
                    left: `${d.bbox.x * 100}%`,
                    top: `${d.bbox.y * 100}%`,
                    width: `${d.bbox.w * 100}%`,
                    height: `${d.bbox.h * 100}%`,
                  }}
                  title={`${d.verdict} — conf ${d.confidence.toFixed(2)}`}
                >
                  <span className="absolute -top-5 left-0 whitespace-nowrap bg-black px-1 font-mono text-[11px] text-[#F4F1EA]">
                    {d.verdict.toUpperCase()} {d.confidence > 0 ? `· ${(d.confidence * 100).toFixed(0)}%` : "· MANUAL"}
                  </span>
                </button>
              ))}
              {draft && (
                <div
                  className="pointer-events-none absolute border-2 border-dashed border-[#F4F1EA]"
                  style={{ left: `${draft.x * 100}%`, top: `${draft.y * 100}%`, width: `${draft.w * 100}%`, height: `${draft.h * 100}%` }}
                />
              )}
            </div>
            <p className="mt-1 font-mono text-[12px] text-[#8A8781]">
              KEYFRAME #{keyframe.index} · {keyframe.timestamp_s.toFixed(2)}s · {keyframe.width}x{keyframe.height}
              {" — "}drag on the image to draw a box manually. Click a box to select it.
            </p>
            <p className="mt-1 font-mono text-[12px] text-[#8A8781]">
              DETECTOR POST /api/detect — YOLOv11x, single class &ldquo;drone&rdquo;, threshold 0.30,
              runs on the DRONEX server. Only the selected keyframe is sent for detection; the
              video stays on this device and nothing is stored unless you save a case. Server detection takes roughly 15–20 seconds per keyframe.
            </p>
            {detectionError && (
              <p className="mt-1 font-mono text-[12px] text-[#E8A33D]">! {detectionError}</p>
            )}
          </div>

          <div className="space-y-2">
            <p className="font-mono text-[12px] tracking-wider text-[#8A8781]">
              DETECTIONS ON THIS FRAME — {detections.length}
            </p>
            {detections.length === 0 && (
              <EmptyNote>No detections on this frame. Run the detector or draw a box.</EmptyNote>
            )}
            {detections.map((d) => (
              <div
                key={d.id}
                className={`border p-2 ${selectedId === d.id ? "border-[#C1121F]" : "border-[#262626]"}`}
              >
                <div className="flex items-center justify-between">
                  <Mono>{d.id.slice(0, 18)}</Mono>
                  <button className="font-mono text-[11px] text-[#8A8781] hover:text-[#C1121F]" onClick={() => removeDetection(d.id)}>
                    REMOVE
                  </button>
                </div>
                <p className="mt-1 font-mono text-[12px] text-[#8A8781]">
                  CONF {d.confidence > 0 ? `${(d.confidence * 100).toFixed(0)}%` : "— (manual box, no model score)"}
                  {" · "}BOX x={d.bbox.x.toFixed(2)} y={d.bbox.y.toFixed(2)} w={d.bbox.w.toFixed(2)} h={d.bbox.h.toFixed(2)}
                </p>
                <p className="mt-1 font-mono text-[11px] tracking-wider text-[#8A8781]">VERDICT — FALSE-POSITIVE PATH</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {VERDICTS.map((v) => (
                    <button
                      key={v}
                      onClick={() => setVerdict(d.id, v)}
                      className={`border px-2 py-1 font-mono text-[11px] ${
                        d.verdict === v
                          ? "border-[#C1121F] bg-[#C1121F] text-white"
                          : "border-[#262626] text-[#8A8781] hover:border-[#8A8781]"
                      }`}
                    >
                      {VERDICT_LABEL[v]}
                    </button>
                  ))}
                </div>
                <button className={`${btnCls} mt-2 w-full`} onClick={() => onSelect(d.id)}>
                  {selectedId === d.id ? "SELECTED — SEE CROP / ZOOM BELOW" : "OPEN CROP / ZOOM"}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {keyframe && selected && (
        <CropZoom keyframe={keyframe} detection={selected} />
      )}
    </Panel>
  );
}

function CropZoom({ keyframe, detection }: { keyframe: Keyframe; detection: Detection }) {
  const [zoom, setZoom] = useState(2);
  const cropUrl = useRef<string | null>(null);
  const [cropSrc, setCropSrc] = useState<string | null>(null);

  // Build an enlarged crop from the keyframe image + normalized bbox.
  useEffect(() => {
    setCropSrc(null);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      const sx = detection.bbox.x * img.width;
      const sy = detection.bbox.y * img.height;
      const sw = Math.max(1, detection.bbox.w * img.width);
      const sh = Math.max(1, detection.bbox.h * img.height);
      // Pad the crop 25% so context around the object stays visible.
      const padX = sw * 0.25;
      const padY = sh * 0.25;
      const cx = Math.max(0, sx - padX);
      const cy = Math.max(0, sy - padY);
      const cw = Math.min(img.width - cx, sw + padX * 2);
      const ch = Math.min(img.height - cy, sh + padY * 2);
      c.width = Math.round(cw);
      c.height = Math.round(ch);
      const ctx = c.getContext("2d");
      if (!ctx) return;
      ctx.imageSmoothingEnabled = false; // nearest-neighbour: no invented detail
      ctx.drawImage(img, cx, cy, cw, ch, 0, 0, c.width, c.height);
      // Red frame marks the exact detection box inside the padded crop.
      ctx.strokeStyle = "#C1121F";
      ctx.lineWidth = 2;
      ctx.strokeRect(sx - cx, sy - cy, sw, sh);
      cropUrl.current = c.toDataURL("image/png");
      setCropSrc(cropUrl.current);
    };
    img.src = keyframe.blobUrl;
  }, [keyframe.blobUrl, detection]);

  const downloadCrop = () => {
    if (!cropSrc) return;
    const a = document.createElement("a");
    a.href = cropSrc;
    a.download = `dronex-crop-${detection.id}.png`;
    a.click();
  };

  return (
    <div className="mt-3 border border-[#262626] bg-black p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[12px] tracking-wider text-[#8A8781]">
          CROP / ZOOM — {detection.id.slice(0, 18)} · VERDICT {detection.verdict.toUpperCase()}
        </p>
        <div className="flex items-center gap-2">
          <label className="font-mono text-[12px] text-[#8A8781]">
            ZOOM{" "}
            <select
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="border border-[#262626] bg-black px-1 py-0.5 font-mono text-[12px] text-[#F4F1EA]"
            >
              {[1, 2, 3, 4].map((z) => (
                <option key={z} value={z}>{z}x</option>
              ))}
            </select>
          </label>
          <button className={btnRedCls} onClick={downloadCrop} disabled={!cropSrc}>
            DOWNLOAD CROP
          </button>
        </div>
      </div>
      <div className="mt-2 overflow-auto border border-[#262626] bg-[#050505] p-2">
        {cropSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={cropSrc}
            alt={`Enlarged crop of detection ${detection.id}`}
            style={{ width: `${zoom * 100}%`, maxWidth: "none", imageRendering: "pixelated" }}
          />
        ) : (
          <Mono dim>Rendering crop…</Mono>
        )}
      </div>
      <p className="mt-1 font-mono text-[11px] text-[#8A8781]">
        Nearest-neighbour enlargement only — zoom adds no detail that was not in the frame. Use the
        downloaded crop for reverse-image search (step 04 fallback).
      </p>
    </div>
  );
}
