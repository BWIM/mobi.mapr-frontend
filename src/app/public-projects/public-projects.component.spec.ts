import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { TranslateService } from '@ngx-translate/core';
import { testProviders } from '../testing/test-providers';
import { PublicProject } from '../interfaces/public-project';
import { Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { PublicProjectCard } from './public-project-card.util';
import { FILTER_MIN_PROJECTS, PublicProjectsComponent } from './public-projects.component';

const project = (overrides: Partial<PublicProject> = {}): PublicProject => ({
  share_key: 'bakeries',
  project_id: 1,
  display_name: 'Bakeries',
  description: '',
  featured: false,
  topic: null,
  question: 'How quickly can you get fresh bread rolls?',
  thumbnail_url: null,
  headline: { value: 78, unit: '%', text: 'reach a bakery within 15 minutes' },
  highlight: {
    title: 'Tübingen',
    text: '{value} out of 10 walk there.',
    value: 9,
    view: { feature: 'm:42' },
  },
  groups: [{ id: 1, display_name: 'Food' }],
  profiles: [],
  states: null,
  variant_groups: [],
  features: {} as PublicProject['features'],
  blog_url: null,
  license_info: null,
  created: '2026-01-01T00:00:00Z',
  updated: '2026-01-01T00:00:00Z',
  expire: null,
  ...overrides,
});

describe('PublicProjectsComponent', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.setItem('mobi.mapr.language', 'en');
    TestBed.configureTestingModule({
      imports: [PublicProjectsComponent],
      providers: [testProviders()],
    });
    TestBed.inject(TranslateService).use('en');
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.removeItem('mobi.mapr.language');
  });

  function render(projects: PublicProject[]) {
    const fixture = TestBed.createComponent(PublicProjectsComponent);
    fixture.detectChanges();
    http.expectOne((req) => req.url.endsWith('/public-projects/')).flush(projects);
    fixture.detectChanges();
    return fixture;
  }

  it('shows the story of a featured card with formatted numbers', () => {
    const fixture = render([project({ featured: true })]);
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('How quickly can you get fresh bread rolls?');
    expect(text).toContain('78%');
    expect(text).toContain('9 out of 10 walk there.');
  });

  it('links a featured card and its bright spot to the dashboard with the share key', () => {
    const fixture = render([project({ featured: true })]);
    const hrefs = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('a'))
      .map((a) => a.getAttribute('href') ?? '')
      .filter((href) => href.startsWith('/dashboard'));
    expect(hrefs).toContain('/dashboard?share_key=bakeries');
    expect(hrefs.some((href) => href.includes('share_key=bakeries') && href.includes('feature=m:42'))).toBeTrue();
  });

  /** A catalog large enough for filters: `count` projects, cycling through the given topics. */
  function catalog(count: number, topics: (PublicProject['topic'])[]): PublicProject[] {
    return Array.from({ length: count }, (_, index) =>
      project({ share_key: `p${index}`, project_id: index + 1, topic: topics[index % topics.length] })
    );
  }

  const health = { slug: 'health', name: 'Health', order: 1 };
  const leisure = { slug: 'leisure', name: 'Leisure', order: 2 };

  it('shows featured projects on top and the others as compact cards', () => {
    const fixture = render([project({ share_key: 'big', featured: true }), project({ share_key: 'small' })]);
    const component = fixture.componentInstance;
    expect(component.featuredCards().map((card) => card.project.share_key)).toEqual(['big']);
    expect(component.cards().map((card) => card.project.share_key)).toEqual(['small']);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('publicProjects.inFocus');
  });

  it('hides the filters in a small catalog', () => {
    const fixture = render(catalog(FILTER_MIN_PROJECTS - 1, [health, leisure]));
    expect(fixture.componentInstance.showTopicFilter()).toBeFalse();
    expect((fixture.nativeElement as HTMLElement).querySelector('.topic-chip')).toBeNull();
  });

  it('filters by topic in topic order and includes featured projects while filtering', async () => {
    const projects = catalog(FILTER_MIN_PROJECTS, [leisure, health]);
    projects[1] = { ...projects[1], featured: true };
    const fixture = render(projects);
    const component = fixture.componentInstance;
    expect(component.topics().map((entry) => [entry.topic.slug, entry.count])).toEqual([
      ['health', 4],
      ['leisure', 4],
    ]);

    component.selectTopic('health');
    await fixture.whenStable();
    expect(component.featuredCards()).toEqual([]);
    expect(component.cards().map((card) => card.project.share_key)).toEqual(['p1', 'p3', 'p5', 'p7']);
    expect(TestBed.inject(Router).url).toContain('topic=health');
  });

  it('ignores an unknown topic', () => {
    const fixture = render(catalog(FILTER_MIN_PROJECTS, [health, leisure]));
    fixture.componentInstance.selectTopic('gone');
    expect(fixture.componentInstance.activeTopic()).toBeNull();
    expect(fixture.componentInstance.cards().length).toBe(FILTER_MIN_PROJECTS);
  });

  it('filters by state, counting Germany-wide projects for every state', () => {
    const bw = { id: 1, name: 'Baden-Württemberg' };
    const by = { id: 2, name: 'Bayern' };
    const projects = catalog(FILTER_MIN_PROJECTS, [health]).map((entry, index) => ({
      ...entry,
      states: index === 0 ? [bw] : index === 1 ? [by] : null,
    }));
    const fixture = render(projects);
    const component = fixture.componentInstance;
    expect(component.states().map((state) => state.name)).toEqual(['Baden-Württemberg', 'Bayern']);

    component.selectState('2');
    const keys = component.cards().map((card) => card.project.share_key);
    expect(keys).not.toContain('p0');
    expect(keys).toContain('p1');
    expect(keys.length).toBe(FILTER_MIN_PROJECTS - 1);
  });

  it('opens the detail panel of a compact card', () => {
    const fixture = render([project()]);
    const dialog = TestBed.inject(MatDialog);
    const open = spyOn(dialog, 'open').and.callThrough();
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('ul button')!.click();
    expect(open).toHaveBeenCalled();
    expect((open.calls.mostRecent().args[1]?.data as PublicProjectCard).project.share_key).toBe('bakeries');
    dialog.closeAll();
  });

  it('closes the detail panel when one of its links opens the dashboard', async () => {
    const fixture = render([project()]);
    const dialog = TestBed.inject(MatDialog);
    spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('ul button')!.click();
    fixture.detectChanges();
    expect(dialog.openDialogs.length).toBe(1);

    const panel = document.querySelector('.public-project-detail-panel')!;
    const links = Array.from(panel.querySelectorAll<HTMLAnchorElement>('a[href*="/dashboard"]'));
    expect(links.length).toBeGreaterThan(0);
    links[links.length - 1].click();
    await fixture.whenStable();
    expect(dialog.openDialogs.length).toBe(0);
  });

  it('shows the variant count on a compact card', () => {
    const fixture = render([
      project({
        variant_groups: [{ id: 1, display_name: 'Persona', projects: [{ project_id: 2, display_name: 'A' }, { project_id: 3, display_name: 'B' }] }],
      }),
    ]);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('publicProjects.variantsMany');
  });

  it('lists the variant groups of a featured project as chips', () => {
    const fixture = render([
      project({
        featured: true,
        variant_groups: [
          { id: 1, display_name: 'Alltag – Personas', projects: [{ project_id: 2, display_name: 'A' }, { project_id: 3, display_name: 'B' }] },
          { id: 2, display_name: 'Alltag – Raumtypen', projects: [{ project_id: 4, display_name: 'C' }] },
        ],
      }),
    ]);
    const chips = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('app-public-project-story-card li button'));
    expect(chips.map((chip) => chip.textContent!.replace(/\s+/g, ' ').trim())).toEqual(['Personas 2', 'Raumtypen 1']);
  });

  it('shows the card image when there is one', () => {
    const fixture = render([project({ thumbnail_url: '/api/v1/public-projects/1/thumbnail/?v=1' })]);
    const image = (fixture.nativeElement as HTMLElement).querySelector('app-public-project-thumbnail img');
    expect(image?.getAttribute('src')).toContain('/api/v1/public-projects/1/thumbnail/?v=1');
  });

  it('reloads after a failed request', () => {
    const fixture = TestBed.createComponent(PublicProjectsComponent);
    fixture.detectChanges();
    http.expectOne((req) => req.url.endsWith('/public-projects/')).flush('', { status: 500, statusText: 'Error' });
    expect(fixture.componentInstance.failed()).toBeTrue();

    fixture.componentInstance.retry();
    fixture.detectChanges();
    http.expectOne((req) => req.url.endsWith('/public-projects/')).flush([project()]);
    expect(fixture.componentInstance.cards().length).toBe(1);
  });
});
