// DRONEX — drone model lookup over data/drone_models.json.
// The dataset agent owns data/drone_models.json; this module only reads it.
// Until the real file lands, it reads the 3-model stub (source_dataset
// "dronex-stub-v1" — placeholder values, clearly labelled, to be swapped).

import droneModels from '../data/drone_models.json';
import type { DroneModel } from './types';

const MODELS = droneModels as unknown as DroneModel[];

export function allModels(): DroneModel[] {
  return MODELS;
}

/** Case-insensitive substring match over make + model + manufacturer. */
export function lookupModel(query: string): DroneModel[] {
  const q = query.trim().toLowerCase();
  if (!q) return MODELS;
  return MODELS.filter((m) =>
    `${m.make} ${m.model} ${m.manufacturer}`.toLowerCase().includes(q),
  );
}

export function getModel(id: string): DroneModel | undefined {
  return MODELS.find((m) => m.id === id);
}
