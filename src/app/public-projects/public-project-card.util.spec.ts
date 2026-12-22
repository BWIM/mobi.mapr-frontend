import {
  coversState,
  fillValuePlaceholder,
  formatStoryValue,
  publicProjectQueryParams,
  publicProjectRegion,
} from './public-project-card.util';

describe('public project card formatting', () => {
  it('formats percentages the way each language writes them', () => {
    expect(formatStoryValue(78, '%', 'en')).toBe('78%');
    expect(formatStoryValue(78, '%', 'de')).toBe('78\u00a0%');
    expect(formatStoryValue(12.5, '%', 'de')).toBe('12,5\u00a0%');
  });

  it('formats other units with a space and without a unit as a plain number', () => {
    expect(formatStoryValue(7.25, 'min', 'de')).toBe('7,3 min');
    expect(formatStoryValue(1500, '', 'en')).toBe('1,500');
  });

  it('fills every {value} placeholder with the formatted value', () => {
    expect(fillValuePlaceholder('{value} out of 10 walk.', 9, 'en')).toBe('9 out of 10 walk.');
    expect(fillValuePlaceholder('{value} von 10 – ja, {value}!', 9.5, 'de')).toBe('9,5 von 10 – ja, 9,5!');
  });

  it('leaves texts without a value unchanged', () => {
    expect(fillValuePlaceholder('A bright spot.', null, 'en')).toBe('A bright spot.');
    expect(fillValuePlaceholder('{value} walk.', null, 'en')).toBe('{value} walk.');
  });
});

describe('public project links', () => {
  it('opens the project through its share key', () => {
    expect(publicProjectQueryParams({ share_key: 'bakeries' })).toEqual({ share_key: 'bakeries' });
  });

  it('adds the validated view params of the bright spot', () => {
    const params = publicProjectQueryParams(
      { share_key: 'bakeries' },
      { map: '11/48.52/9.06', feature: 'm:42', profile_ids: [4, 7], diff: true, bogus: 'x' } as never
    );
    expect(params['share_key']).toBe('bakeries');
    expect(params['map']).toBe('11/48.52/9.06');
    expect(params['feature']).toBe('m:42');
    expect(params['profile_ids']).toBe('4,7');
    expect(params['bogus']).toBeUndefined();
  });

  it('keeps the share key even if a view tries to set one', () => {
    const params = publicProjectQueryParams({ share_key: 'bakeries' }, { share_key: 'other' } as never);
    expect(params['share_key']).toBe('bakeries');
  });
});

describe('publicProjectRegion', () => {
  const state = (id: number) => ({ id, name: `State ${id}` });

  it('names up to three states, then counts them', () => {
    expect(publicProjectRegion({ states: null }).key).toBe('publicProjects.germanyWide');
    expect(publicProjectRegion({ states: [state(1), state(2)] }).params).toEqual({ names: 'State 1, State 2' });
    expect(publicProjectRegion({ states: [1, 2, 3, 4].map(state) })).toEqual({
      key: 'publicProjects.statesCount',
      params: { count: 4 },
    });
  });
});

describe('coversState', () => {
  it('treats projects without a state restriction as covering every state', () => {
    expect(coversState({ states: null }, 7)).toBeTrue();
    expect(coversState({ states: [] }, 7)).toBeTrue();
    expect(coversState({ states: [{ id: 7, name: 'Bayern' }] }, 7)).toBeTrue();
    expect(coversState({ states: [{ id: 1, name: 'Berlin' }] }, 7)).toBeFalse();
  });
});
