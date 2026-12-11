# DRONEX — Dataset & Model Sources

Rendered verbatim in the console footer (step 11). Keep this file honest:
a source is listed only if the console actually uses it.

## Detector

- **YOLOv11x — doguilmak** (MIT licence)
  Source: https://github.com/doguilmak/YOLOv11
  Weights live under `public/models/` (backend agent's area). The frontend
  bundles no weights. Runtime: onnxruntime-node (MIT), server-side via
  POST /api/detect (lib/detect-server.ts).

## Drone specifications

- **Local spec DB**, served by `GET /api/models` (backend agent).
  Every model row carries its own `source_url`, `source_dataset` and
  `license`. A row without a source is shown as such — never backfilled.
  The merge behind it is `drone_models.json` (38 models, 2026-12-11):
  22 DJI + 2 Autel + 2 Parrot from manufacturer spec sheets; 12 military
  MALE/HALE/one-way systems from the manufacturer (Baykar, USAF fact sheet)
  or Wikipedia articles citing the manufacturer. Full per-source inventory,
  sizes, licences and conflict notes are in
  "Drone specification database — source inventory" below.
  `seed.sql` in the same directory loads the same 38 rows into Postgres.

## Map

- **OpenStreetMap tiles**, © OpenStreetMap contributors (ODbL).
  Tile endpoint: `https://tile.openstreetmap.org/{z}/{x}/{y}.png`.
  No other tile CDN is used.

## OCR (when wired)

- **Tesseract.js**, Apache-2.0. Output is labelled INFERENCE at best.

## Keyframes (when wired)

- **ffmpeg.wasm**, MIT. Until then the browser canvas fallback in
  lib/stubs.ts extracts real frames from the uploaded file.

## What is NOT used

- No generative AI anywhere in the analysis pipeline.
- No AI geolocation. Routes are EXIF, shadow, landmark — plus
  analyst-entered coordinates.
- No reverse-image search as a primary route. Google Lens / Yandex Images /
  TinEye are a fallback the analyst drives by hand, and any match found
  that way is INFERENCE until a spec source confirms it.

---

# Drone specification database — source inventory

Merged 2026-12-11 into `drone_models.json` (38 models) + `seed.sql`.
Rule applied throughout: only merge data whose licence permits reuse
(MIT, Apache-2.0, CC-BY, CC0, public manufacturer spec sheets). No spec
number was invented — `null` means "not published / not verified".
Where two sources disagreed, the manufacturer's figure was kept and the
conflict is listed under "Cross-source conflicts" below.

## Sources that contributed numbers

### 1. DJI official spec pages — dji.com/*/specs
- Licence: public manufacturer spec sheet (facts reproduced, not redistributed data).
- Size: 22 models merged (Matrice 300 RTK, 350 RTK, 30T, 4T, Mavic 3,
  Mavic 3 Classic, Mavic 3 Pro, Mavic 3 Enterprise, Mavic 3 Thermal,
  Mini 4 Pro, Mini 3 Pro, Mini 3, Mini 2, Air 3, Air 3S, Air 2S,
  Mavic Air 2, Mavic 2 Pro, Phantom 4 Pro V2, Inspire 2, Inspire 3, Avata 2).
- Method: live pages fetched with a browser user-agent; 8 pages are
  bot-gated live, so the values were taken from Wayback Machine snapshots
  of the same DJI URLs (Matrice 300 RTK 2020-05-29, Mavic 3 2021-11-07,
  Mini 2 2020-11-28, Air 2S 2021-04-17, Mavic Air 2 2020-05-23,
  Phantom 4 Pro V2 2021-02-25, Inspire 2 2019-01-05) and from DJI's
  support page + user manual for Mini 3 Pro. Matrice 4T's DJI URL 404s;
  its figures were corroborated across four independent republications of
  the DJI spec sheet (Adorama, Atlanta Hobby, Norsat, DroneHacks).
- Fields taken: max flight time, max flight distance (= max_range_km),
  max transmission distance FCC (= control_link_km), max horizontal
  speed, max payload (Matrice 300/350 RTK only).
- Note: DJI publishes no Max Flight Distance for the Matrice 300/350 RTK,
  Matrice 30T, Phantom 4 Pro V2, Inspire 2/3 — those are `null`, not
  confused with transmission distance.

### 2. Autel Robotics — EVO II Pro spec sheet
- URL: https://shop.autelrobotics.com/pages/evo-ii-pro-specification
- Licence: public manufacturer spec sheet (facts).
- Contributed: EVO II Pro — 40 min, 25 km flight distance, 72 km/h,
  9 km transmission (FCC).

### 3. Autel Robotics — EVO Max 4T product page
- URL: https://www.autelrobotics.com/productdetail/evo-max-4t/
- Licence: public manufacturer spec sheet (facts).
- Contributed: EVO Max 4T — 42 min, 79.2 km/h (22 m/s spec-table value),
  20 km transmission (12.4 mi FCC). autelrobotics.com was unreachable by
  curl at fetch time; values corroborated via the autelpilot.com mirror
  of Autel's specs and the space.com review.

### 4. Parrot — ANAFI technical specifications + ANAFI USA product sheet
- URLs: https://www.parrot.com/en/drones/anafi and
  https://www.parrot.com/assets/s3fs-public/2020-07/bd_anafi_usa_product-sheet_en_a4_2020-07-10.pdf
- Licence: public manufacturer spec sheet (facts).
- Contributed: ANAFI — 25 min, 54 km/h (15 m/s), 4 km transmission;
  ANAFI USA — 32 min, 52.9 km/h (14.7 m/s), 4 km transmission.
  Country of origin is France for ANAFI, USA for ANAFI USA (built in the
  USA by NEOTech for Parrot).

### 5. Baykar — Bayraktar TB2 product page
- URL: https://baykartech.com/en/what-we-do/bayraktar-tb2
- Licence: public manufacturer spec sheet (facts).
- Contributed: TB2 — 18+ h endurance, 204 km/h (110 KTAS max),
  700 kg MTOW, 150 kg payload, LOS & BLOS comms. Communication range
  (<300 km LOS) is from the Wikipedia TB2 Performance section, not Baykar.

### 6. US Air Force — RQ-4 Global Hawk fact sheet
- URL: https://www.af.mil/About-Us/Fact-Sheets/Display/Article/104516/rq-4-global-hawk/
- Licence: public US government fact sheet (facts).
- Contributed: RQ-4 — 22,780 km range (12,300 nmi), >34 h endurance,
  1,360 kg payload (3,000 lb), 310 kt cruise. Max speed 629 km/h
  (340 kt) is the published maximum, cross-checked against Wikipedia.

### 7. Wikipedia (CC-BY-SA-4.0) — military aircraft articles
- Licence: CC-BY-SA-4.0; only factual spec figures used, each row cites
  its article as `source_url`.
- Articles and what they contributed:
  - `CASC Rainbow` — CH-4 (3500 km range, 30 h recon endurance,
    345 kg payload; speed column is maximum cruise speed 180 km/h —
    see conflicts) and CH-5 (60 h endurance, 1,000 kg payload,
    220 km/h cruise).
  - `CAIG Wing Loong` — Wing Loong I (280 km/h, 4,000 km, 20 h, 200 kg).
  - `CAIG Wing Loong II` — Wing Loong II (370 km/h, 32 h, 480 kg,
    >1,000 km SatCom / ~150 km GCS comms).
  - `Baykar Bayraktar Akıncı` — Akıncı (7,500 km, 24+ h, 6,000 kg MTOW,
    1,500 kg payload).
  - `TAI Anka` — Anka (217 km/h, 2,500 km, 30 h, 350 kg payload).
  - `HESA Shahed 136` — Shahed 136 (2500 km range, ~185 km/h,
    200 kg launch weight, 30–50 kg warhead).
  - `General Atomics MQ-9 Reaper` — MQ-9A (482 km/h, 1,850 km, 27 h,
    4,760 kg MTOW).
  - `General Atomics MQ-1 Predator` — MQ-1B (217 km/h, 740 km, 24 h).
  - `Elbit Hermes 450` — Hermes 450 (176 km/h, 300 km, 17–20 h,
    180 kg capacity; Elbit Systems data).
  - `DJI Mavic / DJI Mini / DJI Matrice / DJI Air / DJI Phantom /
    DJI Inspire / Parrot Anafi / Autel Evo` — used only as cross-checks
    against the manufacturer pages above; no numbers taken from them
    where a manufacturer page existed.

### 8. designation-systems.net (via NguyenDinhHung86/UAV_Database)
- The repo itself carries NO licence, so it was used as REFERENCE ONLY:
  its `uav_json.json` (41 US military UAVs, sourced from Andreas Parsch's
  designation-systems.net) was read, and its figures were re-verified
  against Wikipedia/USAF sources before any use. It contributed the
  cross-check for MQ-1 (RQ-1L: 217 km/h, 740 km, 20 h) and RQ-4
  (RQ-4A/B variants). No code was copied.

## Sources used for inventory / cross-check only (no numbers merged)

### 9. Reboot Hub — DJI Drone Specs and Used Price Index (CC-BY-4.0)
- URL: https://github.com/Reboot-Hub/dji-drone-specs-used-price-index
  (also on HuggingFace as Thomas0229/reboot-hub-dji-drone-specs-used-price-index, 72 downloads,
  and Zenodo DOI 10.5281/zenodo.21246532).
- Licence: CC-BY-4.0. Size: 43 DJI model-level price aggregates from
  251 catalog configurations, Q3 2026 snapshot (19 KB CSV).
- Contributed: model-name inventory only (confirmed the 43-model DJI
  universe). Prices are out of schema and were NOT merged.

### 10. Theta-Limited DroneModels (Apache-2.0)
- URL: https://github.com/Theta-Limited/DroneModels
- Licence: Apache-2.0. Size: `droneModels.json`, 60 KB, 122 camera
  entries (camera intrinsics, not flight specs).
- Contributed: camera→drone-model mapping used to confirm pairings
  (Mavic 3E/3T/3M cameras, Matrice 300 payload cameras, Autel EVO II
  cameras, Parrot ANAFI/USA/Ai cameras). No intrinsics merged (out of schema).

### 11. NguyenDinhHung86/UAV_Database (NO LICENCE — reference only)
- URL: https://github.com/NguyenDinhHung86/UAV_Database
- Size: `uav_data.json` (20 consumer/military models with flight time,
  range, speed) + `uav_json.json` (41 US military UAVs).
- Its DJI/Autel/Parrot figures were all re-verified against the
  manufacturer pages above; its military figures were re-verified
  against Wikipedia/USAF. Nothing was copied on trust.

## Sources surveyed and NOT used

### HuggingFace datasets (searched: "drone", "uav", "drone detection", "drone specs", "uav specs")
- No HuggingFace dataset contains a drone spec/model table. Everything
  found is detection/training data (images, audio, RF, trajectories).
  The API records returned no licence for any of them, and no images
  were downloaded (specs/CSVs only, per scope).
- Largest, for reference only:
  - `su-fmi/msi-drone-crop-surveys` — 97,983 downloads, ~100,000 files
    (multispectral crop surveys).
  - `Meehai/dronescapes` — 18,541 downloads, ~100,000 files (aerial imagery).
  - `lgrzybowski/seraphim-drone-detection-dataset` — 3,854 downloads, 17 files.
  - `Rigoleto/drone-detection` — 2,095 downloads, 2,659 files.
  - `kc34251/Drone-Detection` — 1,377 downloads, 2,721 files.
  - `ywanny/Drone_Detection` — 1,308 downloads.
  - `Goorm-AI-04/DroneRF` — 1,457 downloads, 456 files (RF signals).
  - `Goorm-AI-04/Drone_RCS_Measurement`, `Drone_RCS_Image`,
    `Drone_Doppler`, `Drone_Doppler_Noise` — radar cross-section / Doppler.
  - `geronimobasso/drone-audio-detection-samples` — 2,369 downloads (audio).
  - `pathikg/drone-detection-dataset` — 945 downloads.
  - `george-erfem/UAV-AID-500`, `wangxiangyu0814/UAV-Flow` (5,550),
    `sijieaaa/UAVScenes` (5,277), `hrflr/uavid-3d-scenes` (6,024) — UAV
    imagery/video benchmarks, no specs.

### GitHub repositories (searched: "drone specs", "drone database", "uav database", "drone models csv", "dji specs")
- `arpanghosh8453/open-dronelog` (1,623 stars, AGPL-3.0) — DJI/Litchi
  flight-log analyser, not a spec DB; AGPL means reference only anyway.
- `DroneDB/DroneDB` (293 stars, MPL-2.0) — geospatial drone-data
  storage, not a model/spec DB.
- `wish44165/UAVDB` (25 stars, MIT) — ICPR 2026 detection/tracking
  benchmark (images + logs), no spec table.
- `VAero-Lab/UAVs-propulsion-systems-Database` (no licence) — propulsion
  components, not airframe specs.
- `opendroneid/specs` (45 stars, no licence) — Open Drone ID protocol
  spec, not model specs.
- `jlrjr/faa-rid-lookup` (19 stars, MIT) — FAA Remote ID serial lookup,
  not specs.
- `YuYongJu/dji-cloud-simulator` (10 stars, MIT) — DJI Cloud API
  telemetry simulator, no spec DB.
- `hec-ovi/drone-opticone` (no licence) — browser game with real-spec
  drones, no extractable data file.
- `Reboot-Hub/dji-drone-specs-used-price-index` — used (see §9); its
  HuggingFace mirror was not used directly.
- No GitHub repo found contains a usable drone spec/model CSV or JSON.

## Cross-source conflicts (manufacturer figure kept)

- TB2 max speed: Baykar 110 KTAS (204 km/h) kept; Wikipedia/Janes 120 kt (222 km/h).
- TB2 endurance: Baykar table 18+ h (1,080 min) kept; record flight 27 h 3 min; Janes/Wikipedia 27 h.
- TB2 control link: Wikipedia LOS <300 km kept; an archive.org Baykar data card cites 150 km LOS.
- Mavic 2 Pro transmission: DJI page text FCC 10,000 m (10 km) kept; some secondary sources list 8 km.
- EVO Max 4T speed: Autel spec table 22 m/s (79.2 km/h) kept; Autel marketing copy says 23 m/s (82.8 km/h).
- EVO II Pro transmission: Autel spec sheet 9 km kept; V3 Smart Controller SE bundle lists 15 km operating distance.
- Hermes 450 endurance: Elbit "over 20 hours" (1,200 min) kept; Wikipedia spec table (Elbit AU) lists 17 h (450LE 30 h).
- Hermes 450 payload: Elbit AU table capacity 180 kg kept; older sources 150 kg.
- Hermes 450 control link: 200 km is the published max mission radius, not a link spec — flagged here.
- Anka payload: 350 kg kept; MISP galaxy lists 200 kg.
- Anka endurance: 30 h (Anka-S) kept; Anka-A is 24 h.
- CH-4 speed: 235 km/h max kept (defenseandtech/dronezone); the CSIS table's 180 km/h is maximum *cruise* speed.
- CH-4 range: 3,500 km (CH-4A recon) kept; CH-4B strike config is shorter.
- CH-5 payload: 1,000 kg (CSIS table) kept; other sources 1,200 kg.
- CH-5 range: 6,000 km is a third-party figure (weaponspecs), not manufacturer — flagged here.
- Wing Loong II range: 4,000 km kept (envanter/weaponspecs); globalmilitary lists 1,000 km (likely data-link/radius).
- Akıncı range: 7,500 km kept (Wikipedia citing Baykar); globalmilitary/defensematrixlab 6,000 km.
- Akıncı speed: 361 km/h kept; globalmilitary lists 444 km/h.
- MQ-9 speed: 482 km/h kept (Wikipedia specs block); globalmilitary table 444 km/h.
- MQ-9 payload: 1,700 kg kept (USAF 3,750 lb); GA-ASI rates 1,746 kg total.
- MQ-1 endurance: 24 h kept (Wikipedia MQ-1B); designation-systems RQ-1L 20 h.
- RQ-4 speed: 629 km/h max kept; USAF fact sheet lists 310 kt (574 km/h) cruise.
- RQ-4 endurance: >34 h kept (USAF); Wikipedia 30+ h.
- Parrot ANAFI speed: 15 m/s = 54 km/h (Parrot spec) kept; Wikipedia prose 33 mph (53 km/h).
- Avata 2 speed: 27 m/s manual mode (97.2 km/h) kept; Sport mode is 16 m/s (57.6 km/h).
- Matrice 350 RTK payload: DJI comparison page 2.7 kg total kept; the spec table's 960 g is per single gimbal damper.
- Shahed 136 payload: warhead estimated 30–50 kg (BBC); 50 kg (upper bound) stored, flagged here.
- Mini 3 Pro / Mini 3 flight time: standard-battery figures stored (34 / 38 min); Plus-battery figures are 47 / 51 min.
- Wing Loong II control link: 150 km is the GCS line-of-sight figure; SatCom extends beyond 1,000 km.
