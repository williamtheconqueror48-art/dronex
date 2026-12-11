"use client";

import { useRef, useState } from "react";
import type { FlightLogResult } from "@/lib/types";
import { parseFlightLog } from "@/lib/flightlog";
import { Panel, btnCls, EmptyNote, Mono } from "./ui";

export default function FlightLogPanel({
  flightLog,
  onLoad,
}: {
  flightLog: FlightLogResult | null;
  onLoad: (r: FlightLogResult | null) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    setError(null);
    const text = await file.text();
    // Real parser: lib/flightlog.ts (DJI / Litchi CSV, tolerant of column
    // variants, units and datetime spellings). Parses only what is in the file.
    const result = parseFlightLog(text);
    if (result.recordCount === 0 || result.path.length === 0) {
      setError(
        "No usable GPS fixes found in this CSV. Expected DJI / Litchi columns (latitude, longitude). Nothing was plotted.",
      );
      onLoad(null);
      return;
    }
    onLoad(result);
  };

  return (
    <Panel title="08 // FLIGHT LOG (DJI / LITCHI CSV)">
      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFile(f);
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        <button className={btnCls} onClick={() => inputRef.current?.click()}>
          UPLOAD FLIGHT-LOG CSV
        </button>
        {flightLog && (
          <button
            className={btnCls}
            onClick={() => { onLoad(null); setError(null); }}
          >
            CLEAR LOG
          </button>
        )}
      </div>
      {error && <p className="mt-2 font-mono text-[11px] text-[#E8A33D]">! {error}</p>}
      {!flightLog && !error && (
        <p className="mt-2">
          <EmptyNote>
            Optional. Only a flight-log file gives an actual flight path and home point — the video
            alone never does. Parser: lib/flightlog.ts (DJI / Litchi CSV).
          </EmptyNote>
        </p>
      )}
      {flightLog && (
        <div className="mt-2 space-y-1 font-mono text-xs">
          <p><span className="text-[#8A8781]">RECORDS </span>{flightLog.recordCount}</p>
          <p><span className="text-[#8A8781]">VALID GPS FIXES PLOTTED </span>{flightLog.path.length}</p>
          <p>
            <span className="text-[#8A8781]">HOME POINT </span>
            {flightLog.home ? `${flightLog.home.lat.toFixed(5)}, ${flightLog.home.lon.toFixed(5)}` : "NOT ESTABLISHED"}
          </p>
          <p>
            <span className="text-[#8A8781]">MODEL HINT </span>
            {flightLog.model_hint ?? "none in file"}
          </p>
          <p className="text-[#8A8781]">
            Path + home are plotted on the radius map (step 07) in addition to the circles. If the
            log disagrees with the video-derived capture location, that disagreement is itself a
            finding — record it in the case notes.
          </p>
        </div>
      )}
    </Panel>
  );
}
