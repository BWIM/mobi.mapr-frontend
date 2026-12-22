import { PublicProject } from '../interfaces/public-project';
import { ShareDefaultView } from '../interfaces/share';
import { URL_PARAM, shareDefaultViewQueryParams } from '../url-state/url-params';

export const VALUE_PLACEHOLDER = '{value}';

/** Number in the UI language; `%` uses the locale's percent format ("78 %" in de, "78%" in en). */
export function formatStoryValue(value: number, unit: string, lang: string): string {
  const trimmedUnit = unit.trim();
  if (trimmedUnit === '%') {
    return new Intl.NumberFormat(lang, { style: 'percent', maximumFractionDigits: 1 }).format(value / 100);
  }
  const number = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(value);
  return trimmedUnit ? `${number} ${trimmedUnit}` : number;
}

/** Bright spot text with `{value}` replaced by the formatted value. */
export function fillValuePlaceholder(text: string, value: number | null, lang: string): string {
  if (value === null || !text.includes(VALUE_PLACEHOLDER)) {
    return text;
  }
  return text.split(VALUE_PLACEHOLDER).join(formatStoryValue(value, '', lang));
}

/**
 * Dashboard query params that open the project through its share key. With a view, the view
 * params are added; they replace the share's default view, so the backend sends it complete.
 */
export function publicProjectQueryParams(
  project: Pick<PublicProject, 'share_key'>,
  view?: ShareDefaultView | null
): Record<string, string> {
  const params: Record<string, string> = { [URL_PARAM.shareKey]: project.share_key };
  if (!view) {
    return params;
  }
  return { ...shareDefaultViewQueryParams(view as Record<string, unknown>), ...params };
}

/** A catalog entry prepared for the templates (overview and detail panel). */
export interface PublicProjectCard {
  project: PublicProject;
  openParams: Record<string, string>;
  headlineValue: string | null;
  highlightText: string | null;
  mapParams: Record<string, string> | null;
  region: { key: string; params?: Record<string, unknown> };
}

/** States listed by name up to this count, then only counted. */
const MAX_NAMED_STATES = 3;

/** Translation key and params of the region line ("Germany-wide", state names or a count). */
export function publicProjectRegion(
  project: Pick<PublicProject, 'states'>
): { key: string; params?: Record<string, unknown> } {
  const states = project.states;
  if (states === null || states.length === 0) {
    return { key: 'publicProjects.germanyWide' };
  }
  if (states.length <= MAX_NAMED_STATES) {
    return { key: 'publicProjects.states', params: { names: states.map((state) => state.name).join(', ') } };
  }
  return { key: 'publicProjects.statesCount', params: { count: states.length } };
}

export function toPublicProjectCard(project: PublicProject, lang: string): PublicProjectCard {
  const { headline, highlight } = project;
  return {
    project,
    openParams: publicProjectQueryParams(project),
    headlineValue: headline ? formatStoryValue(headline.value, headline.unit, lang) : null,
    highlightText: highlight ? fillValuePlaceholder(highlight.text, highlight.value, lang) : null,
    mapParams: highlight ? publicProjectQueryParams(project, highlight.view) : null,
    region: publicProjectRegion(project),
  };
}

/** True when the project covers the state; projects without a state restriction cover every state. */
export function coversState(project: Pick<PublicProject, 'states'>, stateId: number): boolean {
  return project.states === null || project.states.length === 0 || project.states.some((state) => state.id === stateId);
}
