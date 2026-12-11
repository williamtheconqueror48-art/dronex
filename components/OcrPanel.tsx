"use client";

import { useState } from "react";
import type { Keyframe, OcrResult } from "@/lib/types";
import { ocrImage } from "@/lib/ocr";
import { Panel, btnCls, EmptyNote, Mono } from "./ui";
import ClaimBadge from "./ClaimBadge";

export default function OcrPanel({ keyframe }: { keyframe: Keyframe | null }) {
  const [result, setResult] = useState<OcrResult | null>(null);
  const [running, setRunning] = useState(false);
  const [engine, setEngine] = useState<string>("Tesseract.js (lib/ocr.ts) — loads on first run");

  const run = async () => {
    if (!keyframe) return;
    setRunning(true);
    // Real engine: lib/ocr.ts (Tesseract.js, in-browser). First run downloads
    // the language data; errors surface as empty text with the reason below.
    try {
      const r = await ocrImage(keyframe.blobUrl);
      setResult(r);
    } catch (err) {
      setResult({ text: "", confidence: 0 });
      setEngine(`OCR failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    setRunning(false);
  };

  return (
    <Panel title="09 // OCR — TEXT IN FRAME">
      {!keyframe && <EmptyNote>Select a keyframe in step 02 to run OCR on it.</EmptyNote>}
      {keyframe && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <button className={btnCls} onClick={run} disabled={running}>
              {running ? "RUNNING…" : "RUN OCR ON SELECTED KEYFRAME"}
            </button>
            <Mono dim>ENGINE {engine}</Mono>
          </div>
          {result && result.text === "" && (
            <EmptyNote>
              No text recognised in this frame (or OCR failed — see engine line above). Nothing is
              shown rather than a guessed reading. When text is found it appears here with its
              confidence, labelled INFERENCE at best.
            </EmptyNote>
          )}
          {result && result.text !== "" && (
            <div>
              <div className="flex items-center gap-2">
                <p className="font-mono text-[12px] tracking-wider text-[#8A8781]">
                  EXTRACTED TEXT · CONF {(result.confidence * 100).toFixed(0)}%
                </p>
                <ClaimBadge strength="INFERENCE" />
              </div>
              <pre className="mt-1 whitespace-pre-wrap border border-[#262626] bg-black p-2 font-mono text-xs text-[#F4F1EA]">
                {result.text}
              </pre>
              <p className="mt-1 font-mono text-[11px] text-[#8A8781]">
                OCR output is INFERENCE at best — a machine reading of pixels, not a verified
                transcript. Confirm any registration number or marking against the enlarged crop
                before relying on it.
              </p>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}
