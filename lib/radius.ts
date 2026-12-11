// DRONEX — origin-radius analysis.
// The video alone gives identity + capture location + an origin RADIUS (a
// bound, not a pinpoint). A radius is never a location: it says the launch
// point lies somewhere inside the circle, nothing more.

import type { DroneModel } from './types';

/**
 * One-way range = the furthest the aircraft can fly from its launch point.
 * Return range = half the one-way range (out and back on the same energy
 * budget). When the published max range is unknown, fall back to
 * speed x endurance; when that is also unavailable, return nulls.
 * Never invent a range.
 */
export function originRadius(model: DroneModel): {
  oneWayKm: number | null;
  returnKm: number | null;
} {
  let oneWayKm: number | null = null;

  if (model.max_range_km !== null && model.max_range_km > 0) {
    oneWayKm = model.max_range_km;
  } else if (
    model.max_speed_kmh !== null &&
    model.max_speed_kmh > 0 &&
    model.max_flight_time_min !== null &&
    model.max_flight_time_min > 0
  ) {
    // Straight-line upper bound: endurance at max speed. Real range is
    // lower (wind, climb, loiter, reserve), so this is a bound, not a fact.
    oneWayKm = (model.max_speed_kmh * model.max_flight_time_min) / 60;
  }

  if (oneWayKm === null) {
    return { oneWayKm: null, returnKm: null };
  }
  return { oneWayKm, returnKm: oneWayKm / 2 };
}
