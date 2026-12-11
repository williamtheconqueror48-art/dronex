#!/usr/bin/env python3
"""DRONEX dataset merge — builds drone_models.json, seed.sql, SOURCES.md.

Every number below was taken from a stated public source (manufacturer spec
sheet, USAF fact sheet, or Wikipedia article citing the manufacturer). Null
means "not published / not verified" — never invented. See SOURCES.md for
per-model provenance and all known cross-source conflicts.
"""
import json

M = []  # (id, make, model, manufacturer, country, range_km, flight_min, speed_kmh, link_km, payload_kg, source_url, source_dataset, license)
def add(*row):
    assert len(row) == 13, row
    M.append(row)

DJI_LIC = "Public manufacturer spec sheet (facts)"
WIKI_LIC = "CC-BY-SA-4.0 (Wikipedia; facts only)"

# ---- DJI (manufacturer: SZ DJI Technology Co., Ltd., China) ----
add("dji-matrice-300-rtk", "DJI", "Matrice 300 RTK", "DJI (SZ DJI Technology Co., Ltd.)", "China",
    None, 55, 82.8, 15, 2.7,
    "https://www.dji.com/matrice-300/specs", "dji.com/specs (via Wayback Machine snapshot 2020-05-29; live page bot-gated)", DJI_LIC)
add("dji-matrice-350-rtk", "DJI", "Matrice 350 RTK", "DJI (SZ DJI Technology Co., Ltd.)", "China",
    None, 55, 82.8, 20, 2.7,
    "https://www.dji.com/matrice-350-rtk/specs", "dji.com/specs", DJI_LIC)
add("dji-matrice-30t", "DJI", "Matrice 30T", "DJI (SZ DJI Technology Co., Ltd.)", "China",
    None, 41, 82.8, 15, None,
    "https://www.dji.com/matrice-30/specs", "dji.com/specs", DJI_LIC)
add("dji-matrice-4t", "DJI", "Matrice 4T", "DJI (SZ DJI Technology Co., Ltd.)", "China",
    35, 49, 75.6, 25, None,
    "https://www.dji.com/matrice-4t/specs", "dji.com/specs (DJI URL 404s at fetch time; figures corroborated across Adorama/Atlanta Hobby/Norsat/DroneHacks republications of the DJI spec sheet)", DJI_LIC)
add("dji-mavic-3", "DJI", "Mavic 3", "DJI (SZ DJI Technology Co., Ltd.)", "China",
    30, 46, 75.6, 15, None,
    "https://www.dji.com/mavic-3/specs", "dji.com/specs (via Wayback Machine snapshot 2021-11-07; live page bot-gated)", DJI_LIC)
add("dji-mavic-3-classic", "DJI", "Mavic 3 Classic", "DJI (SZ DJI Technology Co., Ltd.)", "China",
    30, 46, 75.6, 15, None,
    "https://www.dji.com/mavic-3-classic/specs", "dji.com/specs", DJI_LIC)
add("dji-mavic-3-pro", "DJI", "Mavic 3 Pro", "DJI (SZ DJI Technology Co., Ltd.)", "China",
    28, 43, 75.6, 15, None,
    "https://www.dji.com/mavic-3-pro/specs", "dji.com/specs", DJI_LIC)
add("dji-mavic-3-enterprise", "DJI", "Mavic 3 Enterprise", "DJI (SZ DJI Technology Co., Ltd.)", "China",
    32, 45, 75.6, 15, None,
    "https://www.dji.com/mavic-3-enterprise/specs", "dji.com/specs", DJI_LIC)
add("dji-mavic-3-thermal", "DJI", "Mavic 3 Thermal", "DJI (SZ DJI Technology Co., Ltd.)", "China",
    32, 45, 75.6, 15, None,
    "https://www.dji.com/mavic-3-enterprise/specs", "dji.com/specs (Mavic 3 Enterprise series sheet covers M3E/M3T/M3M)", DJI_LIC)
add("dji-mini-4-pro", "DJI", "Mini 4 Pro", "DJI (SZ DJI Technology Co., Ltd.)", "China",
    18, 34, 57.6, 20, None,
    "https://www.dji.com/mini-4-pro/specs", "dji.com/specs", DJI_LIC)
add("dji-mini-3-pro", "DJI", "Mini 3 Pro", "DJI (SZ DJI Technology Co., Ltd.)", "China",
    18, 34, 57.6, 12, None,
    "https://www.dji.com/mini-3-pro/specs", "dji.com/specs (via DJI support page + DJI Mini 3 Pro User Manual v1.0)", DJI_LIC)
add("dji-mini-3", "DJI", "Mini 3", "DJI (SZ DJI Technology Co., Ltd.)", "China",
    18, 38, 57.6, 10, None,
    "https://www.dji.com/mini-3/specs", "dji.com/specs", DJI_LIC)
add("dji-mini-2", "DJI", "Mini 2", "DJI (SZ DJI Technology Co., Ltd.)", "China",
    None, 31, 57.6, 10, None,
    "https://www.dji.com/mini-2/specs", "dji.com/specs (via Wayback Machine snapshot 2020-11-28; live page bot-gated)", DJI_LIC)
add("dji-air-3", "DJI", "Air 3", "DJI (SZ DJI Technology Co., Ltd.)", "China",
    32, 46, 75.6, 20, None,
    "https://www.dji.com/air-3/specs", "dji.com/specs", DJI_LIC)
add("dji-air-3s", "DJI", "Air 3S", "DJI (SZ DJI Technology Co., Ltd.)", "China",
    32, 45, 75.6, 20, None,
    "https://www.dji.com/air-3s/specs", "dji.com/specs", DJI_LIC)
add("dji-air-2s", "DJI", "Air 2S", "DJI (SZ DJI Technology Co., Ltd.)", "China",
    18.5, 31, 68.4, 12, None,
    "https://www.dji.com/air-2s/specs", "dji.com/specs (via Wayback Machine snapshot 2021-04-17; live page bot-gated)", DJI_LIC)
add("dji-mavic-air-2", "DJI", "Mavic Air 2", "DJI (SZ DJI Technology Co., Ltd.)", "China",
    18.5, 34, 68.4, 10, None,
    "https://www.dji.com/mavic-air-2/specs", "dji.com/specs (via Wayback Machine snapshot 2020-05-23; live page bot-gated)", DJI_LIC)
add("dji-mavic-2-pro", "DJI", "Mavic 2 Pro", "DJI (SZ DJI Technology Co., Ltd.)", "China",
    18, 31, 72, 10, None,
    "https://www.dji.com/mavic-2/specs", "dji.com/specs", DJI_LIC)
add("dji-phantom-4-pro-v2", "DJI", "Phantom 4 Pro V2", "DJI (SZ DJI Technology Co., Ltd.)", "China",
    None, 30, 72, 10, None,
    "https://www.dji.com/phantom-4-pro-v2/specs", "dji.com/specs (via Wayback Machine snapshot 2021-02-25; live page bot-gated)", DJI_LIC)
add("dji-inspire-2", "DJI", "Inspire 2", "DJI (SZ DJI Technology Co., Ltd.)", "China",
    None, 27, 94, 7, None,
    "https://www.dji.com/inspire-2/specs", "dji.com/specs (via Wayback Machine snapshot 2019-01-05; live page bot-gated)", DJI_LIC)
add("dji-inspire-3", "DJI", "Inspire 3", "DJI (SZ DJI Technology Co., Ltd.)", "China",
    None, 28, 94, 15, None,
    "https://www.dji.com/inspire-3/specs", "dji.com/specs", DJI_LIC)
add("dji-avata-2", "DJI", "Avata 2", "DJI (SZ DJI Technology Co., Ltd.)", "China",
    13, 23, 97.2, 13, None,
    "https://www.dji.com/avata-2/specs", "dji.com/specs", DJI_LIC)

# ---- Autel Robotics (China) ----
add("autel-evo-ii-pro", "Autel", "EVO II Pro", "Autel Robotics Co., Ltd.", "China",
    25, 40, 72, 9, None,
    "https://shop.autelrobotics.com/pages/evo-ii-pro-specification", "shop.autelrobotics.com (Autel official spec sheet)", DJI_LIC)
add("autel-evo-max-4t", "Autel", "EVO Max 4T", "Autel Robotics Co., Ltd.", "China",
    None, 42, 79.2, 20, None,
    "https://www.autelrobotics.com/productdetail/evo-max-4t/", "autelrobotics.com (via autelpilot.com mirror of Autel specs + space.com review; autelrobotics.com unreachable by curl at fetch time)", DJI_LIC)

# ---- Parrot ----
add("parrot-anafi", "Parrot", "ANAFI", "Parrot SA", "France",
    None, 25, 54, 4, None,
    "https://www.parrot.com/en/drones/anafi", "parrot.com technical specifications", DJI_LIC)
add("parrot-anafi-usa", "Parrot", "ANAFI USA", "Parrot SA", "USA",
    None, 32, 52.9, 4, None,
    "https://www.parrot.com/assets/s3fs-public/2020-07/bd_anafi_usa_product-sheet_en_a4_2020-07-10.pdf", "parrot.com ANAFI USA product sheet", DJI_LIC)

# ---- Military MALE/HALE + one-way attack (Wikipedia, CC-BY-SA; facts only) ----
add("casc-ch-4", "CASC", "CH-4 Rainbow", "China Aerospace Science and Technology Corporation (CASC)", "China",
    3500, 1800, 235, None, 345,
    "https://en.wikipedia.org/wiki/CASC_Rainbow", "wikipedia:CASC Rainbow", WIKI_LIC)
add("casc-ch-5", "CASC", "CH-5 Rainbow", "China Aerospace Science and Technology Corporation (CASC)", "China",
    6000, 3600, 220, None, 1000,
    "https://en.wikipedia.org/wiki/CASC_Rainbow", "wikipedia:CASC Rainbow", WIKI_LIC)
add("caig-wing-loong-i", "CAIG", "Wing Loong I", "Chengdu Aircraft Industry Group (CAIG, AVIC)", "China",
    4000, 1200, 280, None, 200,
    "https://en.wikipedia.org/wiki/CAIG_Wing_Loong", "wikipedia:CAIG Wing Loong", WIKI_LIC)
add("caig-wing-loong-ii", "CAIG", "Wing Loong II", "Chengdu Aircraft Industry Group (CAIG, AVIC)", "China",
    4000, 1920, 370, 150, 480,
    "https://en.wikipedia.org/wiki/CAIG_Wing_Loong_II", "wikipedia:CAIG Wing Loong II", WIKI_LIC)
add("baykar-bayraktar-tb2", "Baykar", "Bayraktar TB2", "Baykar", "Turkey",
    None, 1080, 204, 300, 150,
    "https://baykartech.com/en/what-we-do/bayraktar-tb2", "baykartech.com (Baykar official product page)", DJI_LIC)
add("baykar-bayraktar-akinci", "Baykar", "Bayraktar Akıncı", "Baykar", "Turkey",
    7500, 1440, 361, None, 1500,
    "https://en.wikipedia.org/wiki/Baykar_Bayraktar_Ak%C4%B1nc%C4%B1", "wikipedia:Baykar Bayraktar Akıncı", WIKI_LIC)
add("tai-anka", "TAI", "Anka", "Turkish Aerospace Industries (TUSAŞ)", "Turkey",
    2500, 1800, 217, None, 350,
    "https://en.wikipedia.org/wiki/TAI_Anka", "wikipedia:TAI Anka", WIKI_LIC)
add("hesa-shahed-136", "HESA", "Shahed 136", "Shahed Aviation Industries (HESA)", "Iran",
    2500, None, 185, None, 50,
    "https://en.wikipedia.org/wiki/HESA_Shahed_136", "wikipedia:HESA Shahed 136", WIKI_LIC)
add("ga-mq-9-reaper", "General Atomics", "MQ-9 Reaper", "General Atomics Aeronautical Systems (GA-ASI)", "USA",
    1850, 1620, 482, None, 1700,
    "https://en.wikipedia.org/wiki/General_Atomics_MQ-9_Reaper", "wikipedia:General Atomics MQ-9 Reaper (USAF fact-sheet figures)", WIKI_LIC)
add("ga-mq-1-predator", "General Atomics", "MQ-1 Predator", "General Atomics Aeronautical Systems (GA-ASI)", "USA",
    740, 1440, 217, None, None,
    "https://en.wikipedia.org/wiki/General_Atomics_MQ-1_Predator", "wikipedia:General Atomics MQ-1 Predator + designation-systems.net (reference)", WIKI_LIC)
add("northrop-rq-4-global-hawk", "Northrop Grumman", "RQ-4 Global Hawk", "Northrop Grumman", "USA",
    22780, 2040, 629, None, 1360,
    "https://www.af.mil/About-Us/Fact-Sheets/Display/Article/104516/rq-4-global-hawk/", "af.mil (USAF RQ-4 fact sheet, current as of Oct 2014)", "Public US government fact sheet (facts)")
add("elbit-hermes-450", "Elbit", "Hermes 450", "Elbit Systems", "Israel",
    300, 1200, 176, 200, 180,
    "https://en.wikipedia.org/wiki/Elbit_Hermes_450", "wikipedia:Elbit Hermes 450 (Elbit Systems data)", WIKI_LIC)

FIELDS = ["id", "make", "model", "manufacturer", "country_of_origin",
          "max_range_km", "max_flight_time_min", "max_speed_kmh",
          "control_link_km", "payload_kg", "source_url", "source_dataset", "license"]

rows = [dict(zip(FIELDS, r)) for r in M]
with open("drone_models.json", "w") as f:
    json.dump(rows, f, indent=2, ensure_ascii=False)
    f.write("\n")

def sql_str(v):
    if v is None:
        return "NULL"
    if isinstance(v, (int, float)):
        return repr(v)
    return "'" + str(v).replace("'", "''") + "'"

with open("seed.sql", "w") as f:
    f.write("-- DRONEX drone_models seed — generated by build_merge.py, 2026-12-11\n")
    f.write("-- Source of truth: drone_models.json in the same directory.\n\n")
    f.write("CREATE TABLE IF NOT EXISTS drone_models (\n"
            "  id TEXT PRIMARY KEY,\n"
            "  make TEXT,\n"
            "  model TEXT,\n"
            "  manufacturer TEXT,\n"
            "  country_of_origin TEXT,\n"
            "  max_range_km REAL,\n"
            "  max_flight_time_min REAL,\n"
            "  max_speed_kmh REAL,\n"
            "  control_link_km REAL,\n"
            "  payload_kg REAL,\n"
            "  source_url TEXT,\n"
            "  source_dataset TEXT,\n"
            "  license TEXT\n"
            ");\n\n")
    for r in rows:
        vals = ", ".join(sql_str(r[c]) for c in FIELDS)
        f.write(f"INSERT INTO drone_models ({', '.join(FIELDS)}) VALUES ({vals})\n"
                f"  ON CONFLICT (id) DO UPDATE SET {', '.join(c + ' = EXCLUDED.' + c for c in FIELDS[1:])};\n")

# ---- stats ----
total = len(rows)
complete = sum(1 for r in rows if all(r[c] is not None for c in
               ["max_range_km", "max_flight_time_min", "max_speed_kmh", "control_link_km", "payload_kg"]))
srcs = sorted({r["source_dataset"] for r in rows})
print(f"total models: {total}")
print(f"distinct source_dataset values: {len(srcs)}")
print(f"complete spec sets (all 5 numeric fields): {complete}")
for c in ["max_range_km", "max_flight_time_min", "max_speed_kmh", "control_link_km", "payload_kg"]:
    n = sum(1 for r in rows if r[c] is not None)
    print(f"  {c}: {n}/{total}")
print("models missing range:", [r["id"] for r in rows if r["max_range_km"] is None])
print("models missing payload:", [r["id"] for r in rows if r["payload_kg"] is None])
print("models missing control link:", [r["id"] for r in rows if r["control_link_km"] is None])
