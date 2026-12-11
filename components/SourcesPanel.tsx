"use client";

import { useEffect, useState } from "react";
import { Panel, EmptyNote } from "./ui";

const FALLBACK_SOURCES = `# DRONEX — DATASET & MODEL SOURCES (STUB — data/SOURCES.md not yet in repo)

This panel renders data/SOURCES.md when the backend agent lands it.
Until then, the provenance the console relies on is:

- Detector weights: YOLOv11x, doguilmak (MIT licence). Source:
  https://github.com/doguilmak/YOLOv11 — weights live under public/models/
  (backend agent's area). No weights are bundled with this frontend.
- Map tiles: OpenStreetMap, © OpenStreetMap contributors (ODbL).
- Drone spec data: local spec DB served by GET /api/models (backend agent).
  Every model row carries its own source_url + source_dataset + licence.
- OCR engine (when wired): Tesseract.js, Apache-2.0.
- Keyframe extraction (when wired): ffmpeg.wasm, MIT.
- Detection runtime: onnxruntime-node (MIT), server-side via POST /api/detect.
  Only the selected keyframe is sent; the video stays on the device.

No generative AI is used anywhere in the analysis pipeline.
`;

export default function SourcesPanel() {
  const [text, setText] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/SOURCES.md");
        if (!res.ok) throw new Error("missing");
        setText(await res.text());
      } catch {
        setText(null);
      }
    })();
  }, []);

  return (
    <Panel title="11 // SOURCES & PROVENANCE">
      {text ? (
        <pre className="whitespace-pre-wrap font-mono text-[12px] leading-relaxed text-[#8A8781]">
          {text}
        </pre>
      ) : (
        <pre className="whitespace-pre-wrap font-mono text-[12px] leading-relaxed text-[#8A8781]">
          {FALLBACK_SOURCES}
        </pre>
      )}
      <p className="mt-2 border-t border-[#262626] pt-2 font-mono text-[12px] leading-relaxed text-[#8A8781]">
        MODEL + WEIGHTS PROVENANCE: detector is YOLOv11x by doguilmak, MIT licence. Weights live
        in public/models/ and run on the server; the browser never downloads them. Every number
        in this console carries its source next to it; every claim carries a ClaimBadge.
      </p>
    </Panel>
  );
}
