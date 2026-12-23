import {
  coversState,
  fillValuePlaceholder,
  formatStoryValue,
  publicProjectQueryParams,
  publicProjectRegion,
  shortVariantNames,
  toPublicProjectCard,
} from './public-project-card.util';
import { PublicProject } from '../interfaces/public-project';
import { environment } from '../../environments/environment';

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
    const allStates = Array.from({ length: 16 }, (_, index) => state(index + 1));
    expect(publicProjectRegion({ states: allStates }).key).toBe('publicProjects.germanyWide');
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

describe('variants', () => {
  it('drops the name part all variants share', () => {
    expect(
      shortVariantNames([
        'Alltagsmobilität - Persona - Auszubildende:r mit PKW',
        'Alltagsmobilität - Persona - Auszubildende:r ohne PKW',
        'Alltagsmobilität - Persona - Erwerbstätige:r ohne PKW',
      ])
    ).toEqual(['Auszubildende:r mit PKW', 'Auszubildende:r ohne PKW', 'Erwerbstätige:r ohne PKW']);
    expect(shortVariantNames(['Eisdielen', 'Eiscafés'])).toEqual(['Eisdielen', 'Eiscafés']);
    expect(shortVariantNames(['A - B'])).toEqual(['A - B']);
    expect(shortVariantNames(['Alltagsmobilität – Personas', 'Alltagsmobilität – Raumtypen (RegioStar 7)'])).toEqual([
      'Personas',
      'Raumtypen (RegioStar 7)',
    ]);
  });

  it('opens each variant with the share key and its project id, counting projects once', () => {
    const project = {
      share_key: 'alltag',
      project_id: 40,
      headline: null,
      highlight: null,
      states: null,
      variant_groups: [
        { id: 1, display_name: 'Persona', projects: [{ project_id: 25, display_name: 'A - Persona - X' }, { project_id: 26, display_name: 'A - Persona - Y' }] },
        { id: 2, display_name: 'RegioStar7', projects: [{ project_id: 21, display_name: 'Metropolen' }, { project_id: 25, display_name: 'X' }] },
      ],
    } as unknown as PublicProject;
    const card = toPublicProjectCard(project, 'de');
    expect(card.variantCount).toBe(3);
    expect(card.variantGroups[0].variants.map((variant) => variant.name)).toEqual(['X', 'Y']);
    expect(card.variantGroups[0].variants[0].params).toEqual({ share_key: 'alltag', project_id: '25' });
    expect(card.variantGroups.map((group) => group.shortName)).toEqual(['Persona', 'RegioStar7']);
    expect(card.thumbnailUrl).toBeNull();
  });
});

describe('thumbnail', () => {
  it('loads the card image from the API host', () => {
    const project = {
      share_key: 'alltag',
      project_id: 40,
      headline: null,
      highlight: null,
      states: null,
      thumbnail_url: '/api/v1/public-projects/3/thumbnail/?v=1',
    } as unknown as PublicProject;
    expect(toPublicProjectCard(project, 'de').thumbnailUrl).toBe(`${environment.baseUrl}/api/v1/public-projects/3/thumbnail/?v=1`);
  });
});
