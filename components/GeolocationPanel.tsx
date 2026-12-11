"use client";

import { useState } from "react";
import type { Geolocation } from "@/lib/types";
import {
  extractExifLocation,
  landmarkGeolocation,
  shadowToGeolocation,
  type ShadowInput,
} from "@/lib/geolocate";
import { Panel, btnCls, EmptyNote, Field, inputCls, Mono } from "./ui";
import ClaimBadge from "./ClaimBadge";

type RouteKey = "EXIF" | "SHADOW" | "LANDMARK";

interface RouteState {
  status: "not_run" | "running" | "found" | "failed";
  detail: string;
}

const INITIAL: Record<RouteKey, RouteState> = {
  EXIF: { status: "not_run", detail: "Reads GPS tags from the source file. Strongest route — a recorded fact, not an inference." },
  SHADOW: { status: "not_run", detail: "Sun-angle geometry from a shadow + date/time. Yields a latitude BAND, never a pinpoint; longitude stays null." },
  LANDMARK: { status: "not_run", detail: "Analyst-matched landmark against a map. Valid only with a source URL." },
};

export default function GeolocationPanel({
  geolocation,
  videoFile,
  onGeolocation,
}: {
  geolocation: Geolocation;
  videoFile: File | null;
  onGeolocation: (g: Geolocation) => void;
}) {
  const [routes, setRoutes] = useState<Record<RouteKey, RouteState>>(INITIAL);
  const [lat, setLat] = useState("");
  const [lon, setLon] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [evidence, setEvidence] = useState("");
  const [shadowLength, setShadowLength] = useState("");
  const [objectHeight, setObjectHeight] = useState("");
  const [shadowDate, setShadowDate] = useState("");
  const [shadowTime, setShadowTime] = useState("");

  const setRoute = (key: RouteKey, patch: Partial<RouteState>) =>
    setRoutes((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }));

  const runExif = async () => {
    if (!videoFile) return;
    setRoute("EXIF", { status: "running", detail: "Reading EXIF GPS tags…" });
    const g = await extractExifLocation(videoFile);
    if (g.latitude != null) {
      setRoute("EXIF", { status: "found", detail: g.evidence });
      onGeolocation(g);
    } else {
      setRoute("EXIF", { status: "failed", detail: g.evidence });
    }
  };

  const runShadow = () => {
    const input: ShadowInput = {
      shadowLengthM: parseFloat(shadowLength),
      objectHeightM: parseFloat(objectHeight),
      date: shadowDate,
      timeUtc: shadowTime,
    };
    if (
      !Number.isFinite(input.shadowLengthM) || input.shadowLengthM <= 0 ||
      !Number.isFinite(input.objectHeightM) || input.objectHeightM <= 0 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(input.date) ||
      !/^\d{2}:\d{2}$/.test(input.timeUtc)
    ) {
      setRoute("SHADOW", { status: "failed", detail: "Fill in all four fields: shadow length (m), object height (m), date YYYY-MM-DD, time UTC HH:MM." });
      return;
    }
    const g = shadowToGeolocation(input);
    if (g.latitude != null) {
      setRoute("SHADOW", { status: "found", detail: g.evidence });
    } else {
      setRoute("SHADOW", { status: "failed", detail: g.evidence });
    }
    onGeolocation(g);
  };

  const runLandmark = () => {
    const la = parseFloat(lat);
    const lo = parseFloat(lon);
    if (!Number.isFinite(la) || !Number.isFinite(lo)) {
      setRoute("LANDMARK", { status: "failed", detail: "Enter numeric latitude and longitude first." });
      return;
    }
    const g = landmarkGeolocation(la, lo, sourceUrl, evidence.trim() || "Landmark matched by the analyst.");
    if (g.latitude != null) {
      setRoute("LANDMARK", { status: "found", detail: g.evidence });
      onGeolocation(g);
    } else {
      setRoute("LANDMARK", { status: "failed", detail: g.evidence });
    }
  };

  const row = (key: RouteKey, body: React.ReactNode) => (
    <div key={key} className="border border-[#262626] p-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-xs font-bold">{key}</p>
        <span
          className={`font-mono text-[10px] tracking-wider ${
            routes[key].status === "found"
              ? "text-[#3FA66A]"
              : routes[key].status === "failed"
                ? "text-[#C1121F]"
                : routes[key].status === "running"
                  ? "text-[#E8A33D]"
                  : "text-[#8A8781]"
          }`}
        >
          {routes[key].status.toUpperCase().replace("_", " ")}
        </span>
      </div>
      <p className="mt-0.5 font-mono text-[11px] leading-relaxed text-[#8A8781]">{routes[key].detail}</p>
      <div className="mt-2">{body}</div>
    </div>
  );

  return (
    <Panel
      title="06 // GEOLOCATION — CAPTURE LOCATION"
      right={
        geolocation.latitude != null ? (
          <span className="flex items-center gap-2">
            <Mono>
              {geolocation.latitude.toFixed(5)}
              {geolocation.longitude != null ? `, ${geolocation.longitude.toFixed(5)}` : ", LON —"}
            </Mono>
            <ClaimBadge strength={geolocation.claim_strength} />
          </span>
        ) : (
          <ClaimBadge strength="NOT ESTABLISHED" />
        )
      }
    >
      <p className="font-mono text-[11px] leading-relaxed text-[#8A8781]">
        Three routes only: EXIF, shadow, landmark. AI geolocation is not offered — no button, no
        toggle, nowhere in this console (lib/geolocate.ts: AI_GEOLOCATION_ENABLED = false).
      </p>

      <div className="mt-3 space-y-2">
        {row(
          "EXIF",
          <button className={btnCls} onClick={runExif} disabled={!videoFile || routes.EXIF.status === "running"}>
            {videoFile ? "RUN EXIF ON SOURCE VIDEO" : "LOAD A VIDEO FIRST (STEP 01)"}
          </button>,
        )}

        {row(
          "SHADOW",
          <div>
            <div className="grid gap-2 sm:grid-cols-4">
              <Field label="SHADOW LENGTH (M)">
                <input className={inputCls} value={shadowLength} onChange={(e) => setShadowLength(e.target.value)} placeholder="e.g. 12.5" inputMode="decimal" />
              </Field>
              <Field label="OBJECT HEIGHT (M)">
                <input className={inputCls} value={objectHeight} onChange={(e) => setObjectHeight(e.target.value)} placeholder="e.g. 8" inputMode="decimal" />
              </Field>
              <Field label="DATE (YYYY-MM-DD)">
                <input className={inputCls} value={shadowDate} onChange={(e) => setShadowDate(e.target.value)} placeholder="2022-12-25" />
              </Field>
              <Field label="TIME UTC (HH:MM)">
                <input className={inputCls} value={shadowTime} onChange={(e) => setShadowTime(e.target.value)} placeholder="09:30" />
              </Field>
            </div>
            <button className={`${btnCls} mt-2`} onClick={runShadow}>
              COMPUTE LATITUDE BAND
            </button>
          </div>,
        )}

        {row(
          "LANDMARK",
          <div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label="LATITUDE (-90..90)">
                <input className={inputCls} value={lat} onChange={(e) => setLat(e.target.value)} placeholder="e.g. 34.0837" inputMode="decimal" />
              </Field>
              <Field label="LONGITUDE (-180..180)">
                <input className={inputCls} value={lon} onChange={(e) => setLon(e.target.value)} placeholder="e.g. 74.7973" inputMode="decimal" />
              </Field>
              <Field label="SOURCE URL — REQUIRED">
                <input className={inputCls} value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://www.openstreetmap.org/…" />
              </Field>
              <Field label="EVIDENCE (WHAT FIXES THIS POINT?)">
                <input className={inputCls} value={evidence} onChange={(e) => setEvidence(e.target.value)} placeholder="e.g. minaret visible at left, matches OSM" />
              </Field>
            </div>
            <button className={`${btnCls} mt-2`} onClick={runLandmark}>
              SET CAPTURE LOCATION
            </button>
          </div>,
        )}
      </div>

      <div className="mt-3">
        {geolocation.latitude != null ? (
          <div className="border border-[#3FA66A]/50 bg-[#3FA66A]/5 p-2">
            <p className="font-mono text-xs">
              CAPTURE LOCATION {geolocation.latitude.toFixed(5)}
              {geolocation.longitude != null ? `, ${geolocation.longitude.toFixed(5)}` : " — LONGITUDE NOT ESTABLISHED"}{" "}
              <ClaimBadge strength={geolocation.claim_strength} />
            </p>
            <p className="mt-1 font-mono text-[11px] leading-relaxed text-[#8A8781]">
              METHOD {geolocation.method.toUpperCase()} · CONF {(geolocation.confidence * 100).toFixed(0)}% ·{" "}
              {geolocation.evidence}
            </p>
            {geolocation.longitude == null && (
              <p className="mt-1 font-mono text-[11px] text-[#E8A33D]">
                ! Shadow gives latitude only. The radius map needs a longitude too — confirm one via
                EXIF or a sourced landmark before drawing.
              </p>
            )}
          </div>
        ) : (
          <EmptyNote>
            Capture location NOT ESTABLISHED. The radius map (step 07) will show an honest empty state
            — no guessed location, no default pin.
          </EmptyNote>
        )}
      </div>
    </Panel>
  );
}
