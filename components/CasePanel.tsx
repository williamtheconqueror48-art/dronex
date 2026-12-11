"use client";

import { useEffect, useState } from "react";
import type { CaseRecord } from "@/lib/types";
import { Panel, btnCls, btnRedCls, EmptyNote, Field, inputCls, Mono } from "./ui";
import ClaimBadge from "./ClaimBadge";

export interface ConfidenceSummary {
  detection: { label: string; strength: "CONFIRMED" | "REPORTED" | "INFERENCE" | "NOT ESTABLISHED" };
  identification: { label: string; strength: "CONFIRMED" | "REPORTED" | "INFERENCE" | "NOT ESTABLISHED" };
  geolocation: { label: string; strength: "CONFIRMED" | "REPORTED" | "INFERENCE" | "NOT ESTABLISHED" };
  radius: { label: string; strength: "CONFIRMED" | "REPORTED" | "INFERENCE" | "NOT ESTABLISHED" };
}

function ConfidenceRow({ name, s }: { name: string; s: ConfidenceSummary[keyof ConfidenceSummary] }) {
  return (
    <div className="flex items-center justify-between gap-2 border border-[#262626] px-2 py-1.5">
      <span className="font-mono text-[12px] tracking-wider text-[#8A8781]">{name}</span>
      <span className="flex items-center gap-2">
        <span className="font-mono text-[12px]">{s.label}</span>
        <ClaimBadge strength={s.strength} />
      </span>
    </div>
  );
}

export default function CasePanel({
  summary,
  buildCase,
  onOpenCase,
}: {
  summary: ConfidenceSummary;
  buildCase: (title: string, notes: string) => CaseRecord;
  onOpenCase: (c: CaseRecord) => void;
}) {
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [apiStatus, setApiStatus] = useState("not queried");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/cases");
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        setCases(Array.isArray(data) ? data : (data.cases ?? []));
        setApiStatus(`GET /api/cases — ${cases.length} case(s)`);
      } catch {
        setApiStatus("GET /api/cases unreachable — STUB: cases kept in this browser session only");
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    const c = buildCase(title.trim() || `Case ${new Date().toISOString().slice(0, 10)}`, notes);
    try {
      const res = await fetch("/api/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(c),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const savedCase: CaseRecord = await res.json();
      setCases((prev) => [savedCase, ...prev]);
      setSaved(`Saved to server as ${savedCase.id}.`);
    } catch {
      // STUB fallback: keep the case in session state; it is not on the server.
      setCases((prev) => [c, ...prev]);
      setSaved(`Saved locally only (STUB — POST /api/cases unreachable). Re-save after the backend lands.`);
    }
  };

  const exportFtm = async (c: CaseRecord) => {
    // Preferred: server-generated FollowTheMoney JSON.
    try {
      const res = await fetch(`/api/cases/${encodeURIComponent(c.id)}/ftm`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      downloadBlob(blob, `dronex-case-${c.id}.ftm.json`);
      return;
    } catch {
      // STUB fallback: build the FtM document client-side from the case as
      // recorded — no fields invented, nulls kept as nulls.
      const doc = buildFtmLocal(c);
      downloadBlob(
        new Blob([JSON.stringify(doc, null, 2)], { type: "application/json" }),
        `dronex-case-${c.id}.ftm.json`,
      );
    }
  };

  return (
    <Panel title="10 // CASE — SAVE / LIST / EXPORT">
      <div className="space-y-2">
        <p className="font-mono text-[12px] tracking-wider text-[#8A8781]">
          PER-STEP CONFIDENCE — WHAT IS SOLID, WHAT IS NOT
        </p>
        <ConfidenceRow name="DETECTION" s={summary.detection} />
        <ConfidenceRow name="IDENTIFICATION" s={summary.identification} />
        <ConfidenceRow name="GEOLOCATION" s={summary.geolocation} />
        <ConfidenceRow name="ORIGIN RADIUS" s={summary.radius} />
      </div>

      <div className="mt-4 border-t border-[#262626] pt-3">
        <p className="font-mono text-[12px] tracking-wider text-[#8A8781]">SAVE CURRENT WORK AS A CASE</p>
        <div className="mt-2 grid gap-2">
          <Field label="CASE TITLE">
            <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Rajatal quadcopter — 25 Dec 2022" />
          </Field>
          <Field label="NOTES (DISAGREEMENTS, OPEN QUESTIONS, WHAT TO CHECK NEXT)">
            <textarea className={`${inputCls} min-h-[64px]`} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. flight-log home disagrees with video capture point by 3 km — unresolved." />
          </Field>
        </div>
        <button className={`${btnRedCls} mt-2`} onClick={save}>SAVE CASE</button>
        {saved && <p className="mt-1 font-mono text-[12px] text-[#3FA66A]">{saved}</p>}
      </div>

      <div className="mt-4 border-t border-[#262626] pt-3">
        <p className="font-mono text-[12px] tracking-wider text-[#8A8781]">
          SAVED CASES — {cases.length}
        </p>
        <p className="mt-0.5 font-mono text-[11px] text-[#8A8781]">STATUS {apiStatus}</p>
        {cases.length === 0 && (
          <p className="mt-2"><EmptyNote>No cases saved yet.</EmptyNote></p>
        )}
        <div className="mt-2 space-y-2">
          {cases.map((c) => (
            <div key={c.id} className="border border-[#262626] p-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-xs font-bold">{c.title}</p>
                <Mono dim>{c.created_at.slice(0, 10)}</Mono>
              </div>
              <p className="mt-0.5 font-mono text-[12px] text-[#8A8781]">
                {c.detections.length} detection(s) · {c.identifications.length} identification(s) ·{" "}
                {c.geolocation?.latitude != null ? "geo set" : "geo NOT ESTABLISHED"} ·{" "}
                {c.radius ? `radius ${c.radius.one_way_km} km` : "no radius"}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button className={btnCls} onClick={() => onOpenCase(c)}>OPEN</button>
                <button className={btnCls} onClick={() => void exportFtm(c)}>
                  EXPORT FOLLOWTHEMONEY JSON ↓
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Panel>
  );
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * STUB — client-side FollowTheMoney export until GET /api/cases/[id]/ftm lands.
 * Emits only what the case actually records. Unknowns stay null.
 */
function buildFtmLocal(c: CaseRecord) {
  return {
    $schema: "https://followthemoney.tech/explorer/#schema",
    generated_by: "DRONEX 0.1.0 (frontend STUB export — server /ftm endpoint not yet available)",
    generated_at: new Date().toISOString(),
    case: { id: c.id, title: c.title, created_at: c.created_at, notes: c.notes || null },
    entities: [
      ...(c.model
        ? [{
            id: `model-${c.model.id}`,
            schema: "Vehicle",
            properties: {
              name: [`${c.model.make} ${c.model.model}`],
              manufacturer: [c.model.manufacturer],
              country: [c.model.country_of_origin],
              source_url: c.model.source_url ? [c.model.source_url] : [],
            },
          }]
        : []),
      ...c.detections.map((d) => ({
        id: `detection-${d.id}`,
        schema: "Document",
        properties: {
          name: [`Detection ${d.id} @ ${d.timestamp_s}s`],
          verdict: [d.verdict],
          confidence: [d.confidence],
        },
      })),
      ...(c.geolocation?.latitude != null
        ? [{
            id: `capture-${c.id}`,
            schema: "Address",
            properties: {
              latitude: [String(c.geolocation.latitude)],
              longitude: [String(c.geolocation.longitude)],
              evidence: [c.geolocation.evidence],
            },
          }]
        : []),
      ...(c.radius
        ? [{
            id: `radius-${c.id}`,
            schema: "Document",
            properties: {
              name: [`Origin radius — one-way ${c.radius.one_way_km} km, return ${c.radius.return_km} km`],
              claim_strength: [c.radius.claim_strength],
            },
          }]
        : []),
    ],
  };
}
