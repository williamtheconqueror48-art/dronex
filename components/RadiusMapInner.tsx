"use client";

import { useEffect, useRef } from "react";
import type { FlightLogResult } from "@/lib/types";
import "leaflet/dist/leaflet.css";

/**
 * Leaflet map — client-only (loaded via next/dynamic ssr:false).
 * Tiles: OpenStreetMap only. No other tile CDN.
 */
export default function RadiusMapInner({
  captureLat,
  captureLon,
  oneWayKm,
  returnKm,
  flightLog,
  onReady,
}: {
  captureLat: number;
  captureLon: number;
  oneWayKm: number;
  returnKm: number;
  flightLog: FlightLogResult | null;
  onReady: () => void;
}) {
  const divRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = await import("leaflet");
      if (cancelled || !divRef.current || mapRef.current) return;
      const map = L.map(divRef.current, { zoomControl: true }).setView(
        [captureLat, captureLon],
        10,
      );
      mapRef.current = map;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);
      onReady();
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    (async () => {
      const L = await import("leaflet");
      const map = mapRef.current;
      if (!map) return;
      // Clear previous overlays (keep the tile layer).
      map.eachLayer((layer) => {
        if (layer instanceof L.TileLayer) return;
        map.removeLayer(layer);
      });
      const layers: import("leaflet").Layer[] = [];

      // Capture point.
      const marker = L.marker([captureLat, captureLon], {
        title: "Capture location",
      }).bindPopup(
        `<b>CAPTURE LOCATION</b><br>${captureLat.toFixed(5)}, ${captureLon.toFixed(5)}`,
      );
      layers.push(marker);

      // One-way bound — solid red. Return bound — dashed amber (R/2).
      const oneWay = L.circle([captureLat, captureLon], {
        radius: oneWayKm * 1000,
        color: "#C1121F",
        weight: 2,
        fillColor: "#C1121F",
        fillOpacity: 0.06,
      }).bindTooltip(`One-way bound — ${oneWayKm.toFixed(1)} km`);
      const ret = L.circle([captureLat, captureLon], {
        radius: returnKm * 1000,
        color: "#E8A33D",
        weight: 2,
        dashArray: "8 6",
        fillColor: "#E8A33D",
        fillOpacity: 0.05,
      }).bindTooltip(`Return bound (R/2) — ${returnKm.toFixed(1)} km`);
      layers.push(oneWay, ret);

      // Flight log: actual path + home point, plotted as recorded.
      if (flightLog && flightLog.path.length > 0) {
        const latlngs = flightLog.path.map((p) => [p.lat, p.lon] as [number, number]);
        const path = L.polyline(latlngs, { color: "#F4F1EA", weight: 2 }).bindTooltip(
          `Flight log — ${flightLog.recordCount} records`,
        );
        layers.push(path);
        if (flightLog.home) {
          const home = L.circleMarker([flightLog.home.lat, flightLog.home.lon], {
            radius: 6,
            color: "#3FA66A",
            weight: 2,
            fillColor: "#3FA66A",
            fillOpacity: 0.8,
          }).bindPopup(
            `<b>HOME POINT (FLIGHT LOG)</b><br>${flightLog.home.lat.toFixed(5)}, ${flightLog.home.lon.toFixed(5)}`,
          );
          layers.push(home);
        }
      }

      layers.forEach((l) => l.addTo(map));
      const bounds = L.latLngBounds([[captureLat, captureLon]]);
      oneWay.getBounds().extend(bounds);
      if (flightLog && flightLog.path.length > 0) {
        flightLog.path.forEach((p) => bounds.extend([p.lat, p.lon]));
      }
      map.fitBounds(bounds.pad(0.08));
    })();
  }, [captureLat, captureLon, oneWayKm, returnKm, flightLog]);

  return <div ref={divRef} className="h-full w-full" />;
}
