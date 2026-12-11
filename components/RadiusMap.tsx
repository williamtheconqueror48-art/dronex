"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type { DroneModel, FlightLogResult, RadiusAnalysis } from "@/lib/types";
import { originRadius } from "@/lib/radius";
import { Panel, EmptyNote } from "./ui";
import ClaimBadge from "./ClaimBadge";

// Leaflet must only load in the browser.
const MapView = dynamic(() => import("./RadiusMapInner"), { ssr: false });

export default function RadiusMap({
  model,
  captureLat,
  captureLon,
  geolocationEstablished,
  flightLog,
  radius,
}: {
  model: DroneModel | null;
  captureLat: number | null;
  captureLon: number | null;
  geolocationEstablished: boolean;
  flightLog: FlightLogResult | null;
  radius: RadiusAnalysis | null;
}) {
  const [mapReady, setMapReady] = useState(false);
  const computed = model ? originRadius(model) : { oneWayKm: null, returnKm: null };

  if (!geolocationEstablished || captureLat == null || captureLon == null) {
    return (
      <Panel title="07 // ORIGIN RADIUS MAP">
        <EmptyNote>
          Capture location NOT ESTABLISHED — the map is intentionally blank. Set a capture location in
          step 06 (or load a flight log in step 08) before any radius can be drawn. DRONEX never
          guesses a location.
        </EmptyNote>
        {flightLog && flightLog.path.length > 0 && (
          <p className="mt-2 font-mono text-[12px] text-[#E8A33D]">
            ! A flight log is loaded ({flightLog.recordCount} records) but no capture location is set —
            the log path is plotted once a capture point exists.
          </p>
        )}
      </Panel>
    );
  }

  return (
    <Panel
      title="07 // ORIGIN RADIUS MAP"
      right={
        radius ? <ClaimBadge strength={radius.claim_strength} /> : undefined
      }
    >
      {!model && (
        <EmptyNote>
          No model selected. Identify the drone (step 04) or use the known-model quick path — the
          radius comes from the model&apos;s published max range, and without a model there is no bound
          to draw.
        </EmptyNote>
      )}
      {model && computed.oneWayKm == null && (
        <EmptyNote>
          Model {model.make} {model.model} has no published max range in the record — origin radius
          NOT ESTABLISHED. Add a sourced range (step 04, manual entry) before drawing.
        </EmptyNote>
      )}
      {model && computed.oneWayKm != null && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-x-6 gap-y-1 font-mono text-xs">
            <span>
              <span className="text-[#8A8781]">MODEL </span>
              {model.make} {model.model}
            </span>
            <span>
              <span className="text-[#8A8781]">CAPTURE </span>
              {captureLat.toFixed(5)}, {captureLon.toFixed(5)}
            </span>
            <span>
              <span className="text-[#C1121F]">● ONE-WAY BOUND </span>
              {computed.oneWayKm.toFixed(1)} km (solid red)
            </span>
            <span>
              <span className="text-[#E8A33D]">● RETURN BOUND </span>
              {computed.returnKm!.toFixed(1)} km (dashed amber, R/2)
            </span>
          </div>
          <p className="font-mono text-[12px] leading-relaxed text-[#8A8781]">
            ORIGIN AREA (BOUND, NOT A PINPOINT): the launch point lies somewhere inside the red
            circle if the drone flew one way, inside the amber circle if it had to return. The circles
            bound the origin — they do not locate it. A flight path needs a flight-log file (step 08);
            the video alone gives identity + capture location + this radius.
          </p>
          <div className="h-[420px] w-full border border-[#262626]">
            <MapView
              captureLat={captureLat}
              captureLon={captureLon}
              oneWayKm={computed.oneWayKm}
              returnKm={computed.returnKm!}
              flightLog={flightLog}
              onReady={() => setMapReady(true)}
            />
          </div>
          <p className="font-mono text-[11px] text-[#8A8781]">
            MAP {mapReady ? "READY" : "LOADING…"} · TILES © OPENSTREETMAP CONTRIBUTORS ·{" "}
            {flightLog && flightLog.path.length > 0
              ? `FLIGHT LOG PLOTTED: ${flightLog.recordCount} RECORDS, HOME ${flightLog.home ? `${flightLog.home.lat.toFixed(5)}, ${flightLog.home.lon.toFixed(5)}` : "—"}`
              : "NO FLIGHT LOG LOADED — CIRCLES ONLY"}
          </p>
        </div>
      )}
    </Panel>
  );
}
