"use client";

import { useState } from "react";
import type { Detection, DroneModel, Identification } from "@/lib/types";
import { lookupModel } from "@/lib/specs";
import { Panel, btnCls, btnRedCls, EmptyNote, Field, inputCls, Mono } from "./ui";
import ClaimBadge from "./ClaimBadge";

function ModelRow({ model, onPick }: { model: DroneModel; onPick: (m: DroneModel) => void }) {
  return (
    <div className="border border-[#262626] p-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-xs font-bold">
          {model.make} {model.model}
        </p>
        <button className={btnCls} onClick={() => onPick(model)}>SELECT</button>
      </div>
      <p className="mt-1 font-mono text-[11px] text-[#8A8781]">
        {model.manufacturer} · {model.country_of_origin}
      </p>
      <p className="mt-1 font-mono text-[11px]">
        RANGE {model.max_range_km != null ? `${model.max_range_km} km` : "—"} · FLIGHT{" "}
        {model.max_flight_time_min != null ? `${model.max_flight_time_min} min` : "—"} · SPEED{" "}
        {model.max_speed_kmh != null ? `${model.max_speed_kmh} km/h` : "—"} · LINK{" "}
        {model.control_link_km != null ? `${model.control_link_km} km` : "—"} · PAYLOAD{" "}
        {model.payload_kg != null ? `${model.payload_kg} kg` : "—"}
      </p>
      <p className="mt-1 font-mono text-[10px] text-[#8A8781]">
        SOURCE {model.source_dataset} ·{" "}
        <a className="underline" href={model.source_url} target="_blank" rel="noreferrer">
          {model.source_url}
        </a>{" "}
        · {model.license}
      </p>
    </div>
  );
}

export default function IdentificationPanel({
  detection,
  identification,
  onIdentify,
  onKnownModel,
  selectedModel,
}: {
  detection: Detection | null;
  identification: Identification | null;
  onIdentify: (ident: Identification, model: DroneModel) => void;
  onKnownModel: (model: DroneModel) => void;
  selectedModel: DroneModel | null;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<DroneModel[]>([]);
  const [searched, setSearched] = useState(false);
  const [apiStatus, setApiStatus] = useState<string>("not queried");
  const [manualMake, setManualMake] = useState("");
  const [manualModel, setManualModel] = useState("");
  const [manualRange, setManualRange] = useState("");
  const [manualSource, setManualSource] = useState("");

  const search = async () => {
    setSearched(true);
    // Primary route: LOCAL spec DB via GET /api/models (backend agent).
    try {
      const res = await fetch(`/api/models?q=${encodeURIComponent(query)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const rows: DroneModel[] = Array.isArray(data) ? data : (data.models ?? []);
      setResults(rows);
      setApiStatus(`GET /api/models — ${rows.length} result(s)`);
      return;
    } catch {
      setApiStatus("GET /api/models unreachable — local DB fallback (lib/specs.ts, data/drone_models.json, 3-model stub v1)");
    }
    // Local fallback: lib/specs.ts over data/drone_models.json (sync).
    const rows = lookupModel(query);
    setResults(rows);
  };

  const pick = (model: DroneModel, method: Identification["method"]) => {
    if (!detection) return;
    const ident: Identification = {
      detection_id: detection.id,
      model_id: model.id,
      method,
      confidence: method === "local_db" ? 0.8 : method === "flight_log" ? 0.9 : 0.5,
      claim_strength: method === "local_db" ? "REPORTED" : method === "flight_log" ? "REPORTED" : "INFERENCE",
      source_url: model.source_url,
    };
    onIdentify(ident, model);
  };

  const manualEntry = () => {
    if (!manualMake.trim() || !manualModel.trim()) return;
    const range = parseFloat(manualRange);
    const model: DroneModel = {
      id: `manual-${Date.now()}`,
      make: manualMake.trim(),
      model: manualModel.trim(),
      manufacturer: manualMake.trim(),
      country_of_origin: "unknown",
      max_range_km: Number.isFinite(range) ? range : null,
      max_flight_time_min: null,
      max_speed_kmh: null,
      control_link_km: null,
      payload_kg: null,
      source_url: manualSource.trim() || "",
      source_dataset: "manual entry",
      license: "n/a",
    };
    pick(model, "manual");
  };

  const reverseUrl = (engine: "lens" | "yandex" | "tineye") => {
    // Fallback only: browser reverse-image search needs the crop uploaded by
    // the user. These open the engine's upload page; the crop file is
    // downloaded from step 03 first. No crop is auto-uploaded anywhere.
    if (engine === "lens") return "https://lens.google.com/upload";
    if (engine === "yandex") return "https://yandex.com/images/search?rpt=imageview";
    return "https://tineye.com/search";
  };

  return (
    <Panel
      title="04 // IDENTIFICATION"
      right={
        identification && selectedModel ? (
          <span className="flex items-center gap-2">
            <Mono>{selectedModel.make} {selectedModel.model}</Mono>
            <ClaimBadge strength={identification.claim_strength} />
          </span>
        ) : undefined
      }
    >
      {!detection && (
        <EmptyNote>
          Select a detection in step 03 first. Only detections with verdict DRONE (or UNKNOWN, pending
          review) go through identification — birds and aircraft stop here.
        </EmptyNote>
      )}
      {detection && detection.verdict !== "drone" && detection.verdict !== "unknown" && (
        <EmptyNote>
          Detection verdict is {detection.verdict.toUpperCase()} — identification is not run on
          non-drone verdicts. Change the verdict in step 03 to proceed.
        </EmptyNote>
      )}
      {detection && (detection.verdict === "drone" || detection.verdict === "unknown") && (
        <div className="space-y-3">
          <p className="font-mono text-xs">
            DETECTION <Mono>{detection.id.slice(0, 18)}</Mono> · CONF{" "}
            {detection.confidence > 0 ? `${(detection.confidence * 100).toFixed(0)}%` : "— (manual)"}
          </p>

          {/* Known-model quick path */}
          <div className="border border-[#C1121F] bg-[#C1121F]/5 p-2">
            <p className="font-mono text-[11px] font-bold tracking-wider text-[#F4F1EA]">
              I ALREADY KNOW THE MODEL — SKIP IDENTIFICATION
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-[#8A8781]">
              Search the local DB below and select, or enter it manually — the console jumps straight
              to the radius map (step 07).
            </p>
          </div>

          {/* Local DB search — primary route */}
          <div>
            <p className="font-mono text-[11px] tracking-wider text-[#8A8781]">
              SEARCH LOCAL SPEC DB (PRIMARY)
            </p>
            <div className="mt-1 flex gap-2">
              <input
                className={inputCls}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && search()}
                placeholder="make / model, e.g. DJI Mavic 3"
              />
              <button className={btnRedCls} onClick={search}>SEARCH</button>
            </div>
            <p className="mt-1 font-mono text-[10px] text-[#8A8781]">STATUS {apiStatus}</p>
            {searched && results.length === 0 && (
              <EmptyNote>
                No match in the local spec DB (data/drone_models.json, 3-model stub v1). Either the
                model is not in the dataset yet, or the API is not up. Try the manual entry below,
                or the reverse-search fallback.
              </EmptyNote>
            )}
            <div className="mt-2 space-y-2">
              {results.map((m) => (
                <ModelRow key={m.id} model={m} onPick={(mm) => { pick(mm, "local_db"); onKnownModel(mm); }} />
              ))}
            </div>
          </div>

          {/* Manual entry */}
          <div className="border-t border-[#262626] pt-3">
            <p className="font-mono text-[11px] tracking-wider text-[#8A8781]">MANUAL MODEL ENTRY</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <Field label="MAKE">
                <input className={inputCls} value={manualMake} onChange={(e) => setManualMake(e.target.value)} placeholder="e.g. DJI" />
              </Field>
              <Field label="MODEL">
                <input className={inputCls} value={manualModel} onChange={(e) => setManualModel(e.target.value)} placeholder="e.g. Mavic 3" />
              </Field>
              <Field label="MAX RANGE (KM) — LEAVE BLANK IF UNKNOWN">
                <input className={inputCls} value={manualRange} onChange={(e) => setManualRange(e.target.value)} placeholder="e.g. 30" inputMode="decimal" />
              </Field>
              <Field label="SOURCE URL (REQUIRED FOR ANY CLAIM ABOVE INFERENCE)">
                <input className={inputCls} value={manualSource} onChange={(e) => setManualSource(e.target.value)} placeholder="https://…" />
              </Field>
            </div>
            <button className={`${btnCls} mt-2`} onClick={() => { manualEntry(); }} disabled={!manualMake.trim() || !manualModel.trim()}>
              USE MANUAL MODEL
            </button>
            <p className="mt-1 font-mono text-[10px] text-[#8A8781]">
              Manual entries are INFERENCE at best and carry no spec source until one is attached.
            </p>
          </div>

          {/* Reverse-image search — fallback, not primary */}
          <div className="border-t border-[#262626] pt-3">
            <p className="font-mono text-[11px] tracking-wider text-[#8A8781]">
              REVERSE-IMAGE SEARCH (FALLBACK ONLY)
            </p>
            <p className="mt-1 font-mono text-[11px] leading-relaxed text-[#8A8781]">
              The local DB is the primary route. If it has no match, download the crop in step 03 and
              upload it to one of these engines in a new tab. Any match found this way is INFERENCE
              until a spec source confirms it — record the engine and the result URL when you pick a model.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {(["lens", "yandex", "tineye"] as const).map((e) => (
                <a key={e} href={reverseUrl(e)} target="_blank" rel="noreferrer" className={btnCls}>
                  {e === "lens" ? "GOOGLE LENS ↗" : e === "yandex" ? "YANDEX IMAGES ↗" : "TINEYE ↗"}
                </a>
              ))}
            </div>
          </div>

          {identification && selectedModel && (
            <div className="border border-[#3FA66A]/50 bg-[#3FA66A]/5 p-2">
              <p className="flex flex-wrap items-center gap-2 font-mono text-xs">
                IDENTIFIED: {selectedModel.make} {selectedModel.model}
                <ClaimBadge strength={identification.claim_strength} />
                <span className="text-[#8A8781]">METHOD {identification.method.toUpperCase()} · CONF {(identification.confidence * 100).toFixed(0)}%</span>
              </p>
              <p className="mt-1 font-mono text-[11px] text-[#8A8781]">
                RANGE {selectedModel.max_range_km != null ? `${selectedModel.max_range_km} km` : "NOT ESTABLISHED — radius map cannot be drawn"} · SOURCE{" "}
                {identification.source_url ? (
                  <a className="underline" href={identification.source_url} target="_blank" rel="noreferrer">{identification.source_url}</a>
                ) : "none recorded"}
              </p>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}
