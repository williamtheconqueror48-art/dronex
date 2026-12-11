// GET /api/models?q=&make= — search the drone model database.
// Reads data/drone_models.json from disk on every request so the dataset
// agent can swap the file without a rebuild.

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import type { DroneModel } from '@/lib/types';

async function loadModels(): Promise<DroneModel[]> {
  try {
    const raw = await fs.readFile(path.join(process.cwd(), 'data', 'drone_models.json'), 'utf8');
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DroneModel[]) : [];
  } catch {
    return [];
  }
}

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') ?? '').trim().toLowerCase();
  const make = (req.nextUrl.searchParams.get('make') ?? '').trim().toLowerCase();
  const models = await loadModels();
  const rows = models.filter((m) => {
    if (make && m.make.toLowerCase() !== make) return false;
    if (q && !`${m.make} ${m.model} ${m.manufacturer}`.toLowerCase().includes(q)) return false;
    return true;
  });
  return NextResponse.json(rows);
}
