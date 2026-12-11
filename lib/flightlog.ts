// DRONEX — flight-log parser (FRESH implementation).
// Written from the public DJI / Litchi CSV formats, NOT copied from
// open-dronelog (AGPL-3.0). Tolerant of column-name variants, units
// (feet vs metres) and datetime spellings. A flight path needs a flight-log
// file — the video alone never yields one.

export interface FlightLogPoint {
  lat: number;
  lon: number;
  /** Altitude above take-off in metres, null when the log has no altitude. */
  alt_m: number | null;
  /** Seconds since the first record, null when no usable timestamp. */
  timestamp_s: number | null;
}

export interface FlightLogResult {
  home: { lat: number; lon: number } | null;
  path: FlightLogPoint[];
  model_hint: string | null;
  recordCount: number;
}

/** Split one CSV row, honouring double-quoted fields. */
function splitRow(row: string, delim: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < row.length; i++) {
    const ch = row[i];
    if (ch === '"') {
      if (inQuotes && row[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delim && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out.map((c) => c.replace(/^"|"$/g, ''));
}

function normHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function findCol(headers: string[], tests: RegExp[]): number {
  for (const t of tests) {
    const i = headers.findIndex((h) => t.test(h));
    if (i !== -1) return i;
  }
  return -1;
}

function parseTime(value: string, firstEpochMs: number | null, unitMs: boolean): number | null {
  if (!value) return null;
  const num = Number(value);
  if (Number.isFinite(num)) {
    // Epoch milliseconds (>1e12) or epoch seconds (>1e9) are absolute.
    if (num > 1e12) {
      return firstEpochMs !== null ? (num - firstEpochMs) / 1000 : 0;
    }
    if (num > 1e9) return firstEpochMs !== null ? num - firstEpochMs / 1000 : num;
    // Otherwise elapsed time in the column's own unit (Litchi logs
    // milliseconds; DJI logs seconds).
    return unitMs ? num / 1000 : num;
  }
  const ms = Date.parse(value);
  if (Number.isFinite(ms)) {
    return firstEpochMs !== null ? (ms - firstEpochMs) / 1000 : 0;
  }
  return null;
}

export function parseFlightLog(csvText: string): FlightLogResult {
  const empty: FlightLogResult = { home: null, path: [], model_hint: null, recordCount: 0 };
  if (!csvText || !csvText.trim()) return empty;

  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return empty;

  // The header row is the first line (within the first 5) that mentions
  // latitude and longitude — DJI exports sometimes carry preamble rows.
  let headerIdx = -1;
  let delim = ',';
  for (let i = 0; i < Math.min(5, lines.length); i++) {
    const cand = lines[i].includes(';') && !lines[i].includes(',') ? ';' : ',';
    const heads = splitRow(lines[i], cand).map(normHeader);
    if (heads.some((h) => /latitude|lat/.test(h)) && heads.some((h) => /longitude|lon/.test(h))) {
      headerIdx = i;
      delim = cand;
      break;
    }
  }
  if (headerIdx === -1) return empty;

  const headers = splitRow(lines[headerIdx], delim).map(normHeader);
  const latIdx = findCol(headers, [/^latitude$/, /^lat$/, /gpslat/]);
  const lonIdx = findCol(headers, [/^longitude$/, /^lon(gitude)?$/, /^lng$/, /gpslon/]);
  if (latIdx === -1 || lonIdx === -1) return empty;

  const altIdx = findCol(headers, [/^altitude/, /^alt(m|ft)?$/, /height/]);
  const altIsFeet =
    altIdx !== -1 && /feet|foot|\bft\b/.test(splitRow(lines[headerIdx], delim)[altIdx].toLowerCase());
  const timeIdx = findCol(headers, [/datetime/, /timestamp/, /^time/, /^date/]);
  // Litchi logs elapsed time in milliseconds ("time(millisecond)");
  // DJI logs use seconds or a datetime string.
  const timeIsMs =
    timeIdx !== -1 &&
    /millisecond|\(\s*ms\s*\)|^timems$/.test(splitRow(lines[headerIdx], delim)[timeIdx].toLowerCase());
  const modelIdx = findCol(headers, [/aircraftmodel/, /model/, /aircraft/, /drone/, /product/]);

  // First pass: find the epoch base for relative timestamps.
  let firstEpochMs: number | null = null;
  if (timeIdx !== -1) {
    for (const line of lines.slice(headerIdx + 1)) {
      const cols = splitRow(line, delim);
      const raw = (cols[timeIdx] ?? '').trim();
      const ms = Date.parse(raw);
      if (Number.isFinite(ms)) {
        firstEpochMs = ms;
        break;
      }
      const num = Number(raw);
      if (Number.isFinite(num) && num > 1e12) {
        firstEpochMs = num;
        break;
      }
    }
  }

  const path: FlightLogPoint[] = [];
  let model_hint: string | null = null;
  let recordCount = 0;

  for (const line of lines.slice(headerIdx + 1)) {
    const cols = splitRow(line, delim);
    const lat = parseFloat(cols[latIdx] ?? '');
    const lon = parseFloat(cols[lonIdx] ?? '');
    const validFix =
      Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
    if (!validFix) continue;

    let alt_m: number | null = null;
    if (altIdx !== -1) {
      const a = parseFloat(cols[altIdx] ?? '');
      if (Number.isFinite(a)) alt_m = altIsFeet ? a * 0.3048 : a;
    }
    const timestamp_s =
      timeIdx !== -1 ? parseTime((cols[timeIdx] ?? '').trim(), firstEpochMs, timeIsMs) : null;

    path.push({ lat, lon, alt_m, timestamp_s });
    if (modelIdx !== -1 && !model_hint && cols[modelIdx]) model_hint = cols[modelIdx];
    recordCount++;
  }

  return { home: path[0] ? { lat: path[0].lat, lon: path[0].lon } : null, path, model_hint, recordCount };
}
