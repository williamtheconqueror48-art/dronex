// GET /api/health — liveness + backend state: which store is active,
// whether the detection model file is present, and how many models/cases
// are loaded. The UI prints this JSON verbatim.

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { getStore } from '@/lib/store';

export async function GET() {
  const store = await getStore();
  const modelParts = [0, 1, 2, 3].map((i) =>
    path.join(
      process.cwd(),
      'public',
      'models',
      `dronex-yolov11x-int8.onnx.part${String(i).padStart(2, '0')}`,
    ),
  );
  let model: { present: boolean; size_bytes: number | null; parts: number } = {
    present: false,
    size_bytes: null,
    parts: 0,
  };
  try {
    const stats = await Promise.all(modelParts.map((part) => fs.stat(part)));
    model = {
      present: true,
      size_bytes: stats.reduce((n, st) => n + st.size, 0),
      parts: stats.length,
    };
  } catch {
    model = { present: false, size_bytes: null, parts: 0 };
  }
  let modelCount = 0;
  try {
    const raw = await fs.readFile(path.join(process.cwd(), 'data', 'drone_models.json'), 'utf8');
    const parsed: unknown = JSON.parse(raw);
    modelCount = Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    modelCount = 0;
  }
  const cases = await store.listCases();
  return NextResponse.json({
    status: 'ok',
    store: store.kind,
    database_url_set: Boolean(process.env.DATABASE_URL),
    model,
    models_loaded: modelCount,
    cases: cases.length,
    time: new Date().toISOString(),
  });
}
