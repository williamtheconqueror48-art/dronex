"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  CaseRecord,
  Detection,
  DroneModel,
  FlightLogResult,
  Geolocation,
  Identification,
  Keyframe,
  RadiusAnalysis,
} from "@/lib/types";
import { detectDronesRemote } from "@/lib/detect-client";
import { emptyGeolocation } from "@/lib/geolocate";
import { extractKeyframes } from "@/lib/keyframes";
import { originRadius } from "@/lib/radius";
import { extractKeyframesFallback } from "@/lib/stubs";
import UploadPanel, { type VideoMeta } from "@/components/UploadPanel";
import { KeyframeStrip } from "@/components/DetectionPanel";
import DetectionPanel from "@/components/DetectionPanel";
import IdentificationPanel from "@/components/IdentificationPanel";
import GeolocationPanel from "@/components/GeolocationPanel";
import RadiusMap from "@/components/RadiusMap";
import FlightLogPanel from "@/components/FlightLogPanel";
import OcrPanel from "@/components/OcrPanel";
import CasePanel, { type ConfidenceSummary } from "@/components/CasePanel";
import SourcesPanel from "@/components/SourcesPanel";
import ClaimBadge from "@/components/ClaimBadge";

export default function ConsolePage() {
  const [health, setHealth] = useState<string>("checking…");
  const [video, setVideo] = useState<VideoMeta | null>(null);
  const [keyframes, setKeyframes] = useState<Keyframe[]>([]);
  const [selectedKf, setSelectedKf] = useState<number | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [detections, setDetections] = useState<Detection[]>([]);
  const [selectedDet, setSelectedDet] = useState<string | null>(null);
  const [detecting, setDetecting] = useState(false);
  const [detectionError, setDetectionError] = useState<string | null>(null);
  const [identifications, setIdentifications] = useState<Record<string, Identification>>({});
  const [model, setModel] = useState<DroneModel | null>(null);
  const [geolocation, setGeolocation] = useState<Geolocation>(emptyGeolocation());
  const [flightLog, setFlightLog] = useState<FlightLogResult | null>(null);

  useEffect(() => {
    // Warm the detector function in the background so the first
    // RUN DETECTOR click does not pay the model cold-start cost.
    fetch("/api/detect").catch(() => {});
    (async () => {
      try {
        const res = await fetch("/api/health");
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        setHealth(`API OK — ${JSON.stringify(data)}`);
      } catch {
        setHealth("API UNREACHABLE — STUB MODE (backend not running; UI works off local stubs)");
      }
    })();
  }, []);

  const handleVideo = useCallback((meta: VideoMeta | null) => {
    setVideo(meta);
    setKeyframes([]);
    setSelectedKf(null);
    setDetections([]);
    setSelectedDet(null);
    setIdentifications({});
  }, []);

  const extract = useCallback(async () => {
    if (!video) return;
    setExtracting(true);
    try {
      // Primary: lib/keyframes.ts (ffmpeg.wasm, scene-change first).
      const frames = await extractKeyframes(video.file, 12);
      setKeyframes(frames);
      setSelectedKf(frames[0]?.index ?? null);
    } catch (err) {
      // Fallback: canvas frame grabs (lib/stubs.ts) — real frames, no ffmpeg.
      try {
        const frames = await extractKeyframesFallback(video.file, 12);
        setKeyframes(frames);
        setSelectedKf(frames[0]?.index ?? null);
      } catch {
        // Both paths failed; leave keyframes empty and say so in the UI.
        console.error("Keyframe extraction failed (ffmpeg + canvas fallback):", err);
      }
    } finally {
      setExtracting(false);
    }
  }, [video]);

  const runDetection = useCallback(async () => {
    const kf = keyframes.find((k) => k.index === selectedKf);
    if (!kf) return;
    setDetecting(true);
    setDetectionError(null);
    try {
      // Detector runs on the server (POST /api/detect, YOLOv11x via
      // onnxruntime-node). Only this keyframe is sent; the video stays
      // on the device and nothing is stored unless a case is saved.
      const found = await detectDronesRemote(kf.blobUrl, {
        keyframeIndex: kf.index,
        timestampS: kf.timestamp_s,
      });
      setDetections((prev) => [
        ...prev.filter((d) => d.keyframe_index !== kf.index),
        ...found,
      ]);
      if (found.length === 0) {
        setDetectionError(
          "Detector ran — no box above the 0.30 confidence threshold on this frame. That is not proof no drone is present.",
        );
      }
    } catch (err) {
      setDetectionError(err instanceof Error ? err.message : String(err));
    } finally {
      setDetecting(false);
    }
  }, [keyframes, selectedKf]);

  const selectedKeyframe = keyframes.find((k) => k.index === selectedKf) ?? null;
  const frameDetections = useMemo(
    () => detections.filter((d) => d.keyframe_index === selectedKf),
    [detections, selectedKf],
  );
  const selectedDetection = detections.find((d) => d.id === selectedDet) ?? null;
  const selectedIdentification = selectedDetection ? (identifications[selectedDetection.id] ?? null) : null;

  const handleIdentify = useCallback((ident: Identification, m: DroneModel) => {
    setIdentifications((prev) => ({ ...prev, [ident.detection_id]: ident }));
    setModel(m);
  }, []);

  const jumpToRadius = useCallback(() => {
    document.getElementById("step-07")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const setManualCoords = useCallback((g: Geolocation) => {
    setGeolocation(g);
  }, []);

  const radius: RadiusAnalysis | null = useMemo(() => {
    if (!model || geolocation.latitude == null || geolocation.longitude == null) return null;
    const { oneWayKm, returnKm } = originRadius(model);
    if (oneWayKm == null || returnKm == null) return null;
    return {
      capture_lat: geolocation.latitude,
      capture_lon: geolocation.longitude,
      model_id: model.id,
      one_way_km: Math.round(oneWayKm * 10) / 10,
      return_km: Math.round(returnKm * 10) / 10,
      claim_strength: model.source_dataset === "manual entry" ? "INFERENCE" : "REPORTED",
    };
  }, [model, geolocation]);

  const summary: ConfidenceSummary = useMemo(() => {
    const droneCount = detections.filter((d) => d.verdict === "drone").length;
    const detection =
      droneCount > 0
        ? { label: `${droneCount} DRONE VERDICT(S)`, strength: "REPORTED" as const }
        : detections.length > 0
          ? { label: `${detections.length} BOX(ES), NO DRONE VERDICT`, strength: "INFERENCE" as const }
          : { label: "NO DETECTIONS", strength: "NOT ESTABLISHED" as const };
    const identification = selectedIdentification
      ? {
          label: `${model ? `${model.make} ${model.model}` : selectedIdentification.model_id} (${selectedIdentification.method})`,
          strength: selectedIdentification.claim_strength,
        }
      : { label: "NOT IDENTIFIED", strength: "NOT ESTABLISHED" as const };
    const geolocationS =
      geolocation.latitude != null
        ? { label: `${geolocation.latitude.toFixed(4)}, ${geolocation.longitude!.toFixed(4)} (${geolocation.method})`, strength: geolocation.claim_strength }
        : { label: "NOT ESTABLISHED", strength: "NOT ESTABLISHED" as const };
    const radiusS = radius
      ? { label: `ONE-WAY ${radius.one_way_km} KM / RETURN ${radius.return_km} KM`, strength: radius.claim_strength }
      : { label: "NOT ESTABLISHED", strength: "NOT ESTABLISHED" as const };
    return { detection, identification, geolocation: geolocationS, radius: radiusS };
  }, [detections, selectedIdentification, model, geolocation, radius]);

  const buildCase = useCallback(
    (title: string, notes: string): CaseRecord => ({
      id: `case-${Date.now()}`,
      title,
      created_at: new Date().toISOString(),
      video_name: video?.file.name ?? null,
      detections,
      identifications: Object.values(identifications),
      geolocation,
      radius,
      model,
      notes,
    }),
    [video, detections, identifications, geolocation, radius, model],
  );

  const openCase = useCallback((c: CaseRecord) => {
    setDetections(c.detections);
    setIdentifications(Object.fromEntries(c.identifications.map((i) => [i.detection_id, i])));
    setModel(c.model);
    setGeolocation(c.geolocation ?? emptyGeolocation());
    const first = c.detections[0];
    setSelectedDet(first?.id ?? null);
    // Keyframes/video are not stored in a case — re-upload the video to
    // re-extract frames. Detections, identifications and geo restore as recorded.
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border border-[#262626] bg-[#0A0A0A] px-3 py-2">
        <p className="font-mono text-[12px] text-[#8A8781]">
          BACKEND <span className="text-[#F4F1EA]">{health}</span>
        </p>
        <p className="font-mono text-[12px] text-[#8A8781]">
          VIDEO {video ? <span className="text-[#F4F1EA]">{video.file.name}</span> : "—"} · KEYFRAMES{" "}
          {keyframes.length} · DETECTIONS {detections.length} · MODEL{" "}
          {model ? <span className="text-[#F4F1EA]">{model.make} {model.model}</span> : "—"}
        </p>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <UploadPanel onVideo={handleVideo} />

          <KeyframeStrip
            keyframes={keyframes}
            selected={selectedKf}
            onSelect={setSelectedKf}
            onExtract={extract}
            extracting={extracting}
            hasVideo={video != null}
          />

          <DetectionPanel
            keyframe={selectedKeyframe}
            detections={frameDetections}
            onDetectionsChange={(next) => {
              // Merge frame-scoped edits back into the full list.
              setDetections((prev) => [
                ...prev.filter((d) => d.keyframe_index !== selectedKf),
                ...next,
              ]);
            }}
            selectedId={selectedDet}
            onSelect={setSelectedDet}
            onRunDetection={runDetection}
            detecting={detecting}
            detectionError={detectionError}
          />

          <IdentificationPanel
            detection={selectedDetection}
            identification={selectedIdentification}
            onIdentify={handleIdentify}
            onKnownModel={(m) => { setModel(m); jumpToRadius(); }}
            selectedModel={model}
          />

          <GeolocationPanel
            geolocation={geolocation}
            videoFile={video?.file ?? null}
            onGeolocation={setManualCoords}
          />

          <div id="step-07">
            <RadiusMap
              model={model}
              captureLat={geolocation.latitude}
              captureLon={geolocation.longitude}
              geolocationEstablished={geolocation.latitude != null}
              flightLog={flightLog}
              radius={radius}
            />
          </div>

          <FlightLogPanel flightLog={flightLog} onLoad={setFlightLog} />

          <OcrPanel keyframe={selectedKeyframe} />
        </div>

        <div className="space-y-4">
          <CasePanel summary={summary} buildCase={buildCase} onOpenCase={openCase} />
          <SourcesPanel />
          <div className="border border-[#262626] bg-[#0A0A0A] p-3">
            <p className="font-mono text-[12px] tracking-wider text-[#8A8781]">WORKFLOW REMINDERS</p>
            <ul className="mt-2 list-none space-y-1 font-mono text-[12px] leading-relaxed text-[#8A8781]">
              <li>— Low-res footage lowers every downstream confidence. Say so in the case notes.</li>
              <li>— A bird or aircraft verdict ends the pipeline for that box. That is the point.</li>
              <li>— Origin radius is a bound, never a pinpoint. Do not write it up as a location.</li>
              <li>— No flight log, no flight path. The video alone cannot give you one.</li>
              <li>— OCR is INFERENCE at best. Verify markings against the crop.</li>
            </ul>
            <p className="mt-2 flex items-center gap-2 font-mono text-[12px]">
              <ClaimBadge strength="NOT ESTABLISHED" />
              <span className="text-[#8A8781]">is a valid result. Record it, don&apos;t fill it in.</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
