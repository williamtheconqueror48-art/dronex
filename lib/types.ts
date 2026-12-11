// DRONEX shared types — exact interfaces agreed with the backend agent.
// Do not change these shapes without coordinating with lib/ and app/api/.

export type ClaimStrength = "CONFIRMED" | "REPORTED" | "INFERENCE" | "NOT ESTABLISHED";

export interface DroneModel {
  id: string;
  make: string;
  model: string;
  manufacturer: string;
  country_of_origin: string;
  max_range_km: number | null;
  max_flight_time_min: number | null;
  max_speed_kmh: number | null;
  control_link_km: number | null;
  payload_kg: number | null;
  source_url: string;
  source_dataset: string;
  license: string;
}

export interface Detection {
  id: string;
  keyframe_index: number;
  timestamp_s: number;
  bbox: { x: number; y: number; w: number; h: number }; // normalized 0..1
  confidence: number; // 0..1
  verdict: "drone" | "likely_bird" | "likely_aircraft" | "not_a_drone" | "unknown";
}

export interface Identification {
  detection_id: string;
  model_id: string;
  method: "local_db" | "reverse_search" | "manual" | "flight_log";
  confidence: number;
  claim_strength: ClaimStrength;
  source_url: string;
}

export interface Geolocation {
  method: "exif" | "shadow" | "landmark" | "ai_hypothesis" | "none";
  latitude: number | null;
  longitude: number | null;
  confidence: number;
  claim_strength: ClaimStrength;
  evidence: string;
}

export interface RadiusAnalysis {
  capture_lat: number;
  capture_lon: number;
  model_id: string;
  one_way_km: number;
  return_km: number;
  claim_strength: ClaimStrength;
}

// Backend canonical case (lib/store + app/api). The UI works with
// CaseRecord below; the API converts between the two. The canonical case
// carries provenance the UI record does not: the source file's SHA-256,
// an input-quality score, and a workflow status. Added by the backend
// agent; CaseRecord is untouched.
export interface Case {
  id: string;
  title: string;
  source_video_name: string;
  video_sha256: string;
  /** 0..100 — quality of the input video as assessed at ingest; 0 = not assessed. */
  input_quality_score: number;
  status: string;
  created_at: string;
  detections: Detection[];
  identifications: Identification[];
  geolocation?: Geolocation;
  radius?: RadiusAnalysis;
  flight_log?: object;
}

export interface Keyframe {
  index: number;
  timestamp_s: number;
  blobUrl: string;
  width: number;
  height: number;
}

export interface FlightLogResult {
  home: { lat: number; lon: number } | null;
  path: { lat: number; lon: number }[];
  model_hint: string | null;
  recordCount: number;
}

export interface OcrResult {
  text: string;
  confidence: number; // 0..1
}

export interface CaseRecord {
  id: string;
  title: string;
  created_at: string;
  video_name: string | null;
  detections: Detection[];
  identifications: Identification[];
  geolocation: Geolocation | null;
  radius: RadiusAnalysis | null;
  model: DroneModel | null;
  notes: string;
}
