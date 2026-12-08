import { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import { TranslateService } from '@ngx-translate/core';
import { Place } from '../../services/places.service';

/**
 * Commute destinations (activity "work") on the places maps.
 *
 * The BA commuter data are known per 1-km cell or per traffic cell (VZ), not per workplace.
 * A destination is therefore drawn as its area (light fill + outline) with a dot at the point
 * it was routed to; the dot size follows the number of commuters.
 */

const AREA_COLOR = '#482683';

export function placesAreaFillLayerId(activityName: string): string {
  return `places-areas-fill-${activityName}`;
}

export function placesAreaLineLayerId(activityName: string): string {
  return `places-areas-line-${activityName}`;
}

function placesAreaSourceId(activityName: string): string {
  return `places-areas-${activityName}`;
}

export function isCommutePlace(place: Place): boolean {
  return place.commuters != null;
}

/** Escapes text for use inside HTML (popup content is set via setHTML). */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Flat feature properties for a commute destination (MapLibre stringifies nested objects).
 * `size` (0..1, square root of commuters relative to the largest destination) scales the dot.
 */
export function commutePointProperties(place: Place, maxCommuters: number): Record<string, unknown> {
  if (!isCommutePlace(place)) {
    return {};
  }
  const commuters = Number(place.commuters) || 0;
  const times = Object.values(place.travel_times ?? {}).filter(
    (t) => t && t.seconds != null && Number.isFinite(Number(t.seconds)),
  );
  const fastest = times.length
    ? times.reduce((best, t) => (Number(t.seconds) < Number(best.seconds) ? t : best))
    : null;
  return {
    kind: place.kind ?? '',
    commuters,
    share: Number(place.share) || 0,
    size: maxCommuters > 0 ? Math.sqrt(commuters / maxCommuters) : 0,
    seconds: fastest ? Number(fastest.seconds) : null,
    reachable_share: fastest ? Number(fastest.reachable_share) : null,
    profiles: Object.keys(place.travel_times ?? {}).length,
  };
}

export function maxCommuters(places: ReadonlyArray<Place>): number {
  return places.reduce((max, p) => Math.max(max, Number(p.commuters) || 0), 0);
}

/** Popup HTML for a place dot; every value from the API is escaped. */
export function placePopupHtml(
  properties: Record<string, unknown>,
  translate: TranslateService,
): string {
  const name = escapeHtml(properties['name'] || translate.instant('map.popup.unnamed'));
  const activity = escapeHtml(
    properties['category_name'] || translate.instant('map.popup.notAvailable'),
  );
  const lines = [
    `<div style="font-weight:600;margin-bottom:4px;color:#222;">${name}</div>`,
    `<div style="font-size:12px;color:#666;">${activity}</div>`,
  ];
  if (properties['commuters'] != null) {
    lines.push(...commutePopupLines(properties, translate));
  }
  return `<div style="max-width:260px;">${lines.join('')}</div>`;
}

function commutePopupLines(properties: Record<string, unknown>, translate: TranslateService): string[] {
  const lang = translate.currentLang || translate.getDefaultLang() || 'de';
  const fmt = (value: number, digits: number) =>
    value.toLocaleString(lang, { maximumFractionDigits: digits, minimumFractionDigits: 0 });
  const commuters = Number(properties['commuters']) || 0;
  const share = (Number(properties['share']) || 0) * 100;
  const out: string[] = [];
  const row = (text: string) =>
    out.push(`<div style="font-size:12px;margin-top:4px;">${escapeHtml(text)}</div>`);

  row(
    translate.instant('analyze.placesDialog.commute.commuters', {
      commuters: fmt(commuters, commuters < 10 ? 1 : 0),
      share: fmt(share, share < 1 ? 1 : 0),
    }),
  );
  const seconds = properties['seconds'];
  if (seconds != null && seconds !== '' && Number.isFinite(Number(seconds))) {
    const key =
      Number(properties['profiles']) > 1
        ? 'analyze.placesDialog.commute.fastestTime'
        : 'analyze.placesDialog.commute.time';
    row(translate.instant(key, { minutes: fmt(Number(seconds) / 60, 0) }));
    const reachable = Number(properties['reachable_share']);
    if (Number.isFinite(reachable) && reachable < 0.995) {
      row(
        translate.instant('analyze.placesDialog.commute.partlyReachable', {
          share: fmt(reachable * 100, 0),
        }),
      );
    }
  }
  const kindKey =
    properties['kind'] === 'vz'
      ? 'analyze.placesDialog.commute.precisionVz'
      : 'analyze.placesDialog.commute.precisionCell';
  out.push(
    `<div style="font-size:11px;color:#666;margin-top:6px;">${escapeHtml(translate.instant(kindKey))}</div>`,
  );
  return out;
}

/**
 * Draws the areas of the commute destinations of one activity below the place dots.
 * Does nothing (and removes stale layers) when the activity has no areas.
 */
export function ensurePlacesAreaLayers(
  map: MapLibreMap,
  activityName: string,
  places: ReadonlyArray<Place>,
  beforeId: string | undefined,
): void {
  const features = places
    .filter((p) => p.area && typeof p.area === 'object')
    .map((p) => ({
      type: 'Feature' as const,
      geometry: p.area as GeoJSON.Geometry,
      properties: { name: p.name, commuters: Number(p.commuters) || 0 },
    }));
  const sourceId = placesAreaSourceId(activityName);
  const fillId = placesAreaFillLayerId(activityName);
  const lineId = placesAreaLineLayerId(activityName);
  if (features.length === 0) {
    for (const id of [lineId, fillId]) {
      if (map.getLayer(id)) {
        map.removeLayer(id);
      }
    }
    if (map.getSource(sourceId)) {
      map.removeSource(sourceId);
    }
    return;
  }
  const data: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features };
  const source = map.getSource(sourceId) as GeoJSONSource | undefined;
  if (source) {
    source.setData(data);
  } else {
    map.addSource(sourceId, { type: 'geojson', data });
  }
  if (!map.getLayer(fillId)) {
    map.addLayer(
      {
        id: fillId,
        type: 'fill',
        source: sourceId,
        paint: { 'fill-color': AREA_COLOR, 'fill-opacity': 0.08 },
      },
      beforeId,
    );
  }
  if (!map.getLayer(lineId)) {
    map.addLayer(
      {
        id: lineId,
        type: 'line',
        source: sourceId,
        paint: {
          'line-color': AREA_COLOR,
          'line-width': 1.2,
          'line-opacity': 0.6,
          'line-dasharray': [2, 1.5],
        },
      },
      beforeId,
    );
  }
}

/** Areas are only shown while their activity is in focus (or nothing is). */
export function applyPlacesAreaFocus(
  map: MapLibreMap,
  activities: ReadonlyArray<{ name: string }>,
  focused: string | null,
): void {
  for (const activity of activities) {
    const visible = focused === null || focused === activity.name ? 'visible' : 'none';
    for (const id of [placesAreaFillLayerId(activity.name), placesAreaLineLayerId(activity.name)]) {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', visible);
      }
    }
  }
}

/** Only http(s) links are opened from a place click (no javascript: or data: URLs). */
export function safeExternalUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value) {
    return null;
  }
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

/** Formatted values for the commute summary text (analyze.placesDialog.commute.shown). */
export function commuteSummaryParams(
  commute: { commuters: number; long_distance_commuters: number; destinations: number; shown_share: number },
  translate: TranslateService,
): Record<string, string> {
  const lang = translate.currentLang || translate.getDefaultLang() || 'de';
  const fmt = (value: number) => Math.round(value).toLocaleString(lang);
  return {
    commuters: fmt(commute.commuters),
    destinations: fmt(commute.destinations),
    shown: fmt(commute.shown_share * 100),
    longDistance: fmt(commute.long_distance_commuters),
  };
}
