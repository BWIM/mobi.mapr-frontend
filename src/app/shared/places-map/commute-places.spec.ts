import { TranslateService } from '@ngx-translate/core';
import {
  commutePointProperties,
  escapeHtml,
  maxCommuters,
  placePopupHtml,
  safeExternalUrl,
} from './commute-places';
import { Place } from '../../services/places.service';

/** Returns the key plus its params, so the tests see what would be shown. */
const translate = {
  currentLang: 'de',
  getDefaultLang: () => 'de',
  instant: (key: string, params?: Record<string, unknown>) =>
    params ? `${key} ${JSON.stringify(params)}` : key,
} as unknown as TranslateService;

const commutePlace = (overrides: Partial<Place> = {}): Place => ({
  id: 0,
  name: '1-km-Zelle in Kraichtal',
  lat: 49.1,
  lon: 8.7,
  category_id: 0,
  category_name: 'Arbeiten',
  kind: 'cell',
  commuters: 2.5,
  share: 0.04,
  travel_times: {
    '1': { seconds: 900, reachable_share: 1 },
    '2': { seconds: 600, reachable_share: 0.5 },
  },
  area: { type: 'Polygon', coordinates: [[[8.7, 49.1], [8.71, 49.1], [8.71, 49.11], [8.7, 49.1]]] },
  ...overrides,
});

describe('commute-places', () => {
  it('escapes HTML', () => {
    expect(escapeHtml(`<img src=x onerror="a('b')">&`)).toBe(
      '&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;',
    );
    expect(escapeHtml(null)).toBe('');
  });

  it('opens only http(s) URLs', () => {
    expect(safeExternalUrl('https://example.org/a')).toBe('https://example.org/a');
    expect(safeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(safeExternalUrl('data:text/html,x')).toBeNull();
    expect(safeExternalUrl('')).toBeNull();
    expect(safeExternalUrl(undefined)).toBeNull();
  });

  it('escapes names in the popup', () => {
    const html = placePopupHtml({ name: '<b>x</b>', category_name: 'A & B' }, translate);
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(html).toContain('A &amp; B');
    expect(html).not.toContain('<b>x</b>');
  });

  it('builds flat point properties with the fastest profile', () => {
    const place = commutePlace();
    const props = commutePointProperties(place, maxCommuters([place, commutePlace({ commuters: 10 })]));
    expect(props['seconds']).toBe(600);
    expect(props['reachable_share']).toBe(0.5);
    expect(props['profiles']).toBe(2);
    expect(props['size']).toBeCloseTo(Math.sqrt(0.25));
    expect(commutePointProperties(commutePlace({ commuters: undefined }), 1)).toEqual({});
  });

  it('shows commuters, fastest time, reachability and precision in the popup', () => {
    const props = { name: 'x', category_name: 'Arbeiten', ...commutePointProperties(commutePlace(), 2.5) };
    const html = placePopupHtml(props, translate);
    expect(html).toContain('analyze.placesDialog.commute.commuters');
    expect(html).toContain('analyze.placesDialog.commute.fastestTime');
    expect(html).toContain('analyze.placesDialog.commute.partlyReachable');
    expect(html).toContain('analyze.placesDialog.commute.precisionCell');
  });
});
