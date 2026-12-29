import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { EMPTY } from 'rxjs';
import { BackNavigationService } from '../services/back-navigation.service';
import { DashboardSessionService } from '../services/dashboard-session.service';
import { FilterConfigService } from '../services/filter-config.service';
import { LanguageService } from '../services/language.service';
import { MapService } from '../services/map.service';
import { MobileUiService } from '../services/mobile-ui.service';
import { ProjectsService } from '../services/project.service';
import { ScoreColorsService } from '../services/score-colors.service';
import { ShareAccessService } from '../services/share-access.service';
import { UrlStateService } from './url-state.service';

@Component({ template: '' })
class DashboardStubComponent {}

describe('UrlStateService', () => {
  const project = signal<{ id: number; share: { project_id: number } } | null>(null);
  const bewertung = signal<'qualitaet' | 'zeit'>('qualitaet');
  const shownQuality = signal<string[]>([]);
  let applyFilters: jasmine.Spy;
  let router: Router;

  /** Longer than the debounce for writing the URL. */
  async function settle(): Promise<void> {
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve, 350));
    TestBed.tick();
  }

  beforeEach(async () => {
    project.set({ id: 1, share: { project_id: 1 } });
    bewertung.set('qualitaet');
    shownQuality.set(['A', 'B', 'C', 'D', 'E', 'F']);
    applyFilters = jasmine
      .createSpy('applyExternalFilterState')
      .and.callFake((state: { bewertung?: 'qualitaet' | 'zeit' }) => state.bewertung && bewertung.set(state.bewertung));
    const no = () => false;
    const yes = () => true;
    const none = () => [];
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'dashboard', component: DashboardStubComponent }]),
        {
          provide: FilterConfigService,
          useValue: {
            selectedBewertung: bewertung,
            applyExternalFilterState: applyFilters,
            setUrlCompareIntent: () => undefined,
            setStatsLevel: () => undefined,
            isProjectFilterStateReady: yes,
            isMapCompareMode: no,
            pendingMapCompareEnable: no,
            hasUrlCompareIntent: no,
            isMapModeTransitionInProgress: no,
            statsLevel: () => undefined,
            selectedModes: none,
            selectedAdminLevel: () => null,
            layerMode: () => 'auto',
            selectedQualityBrackets: () => ['B'],
            shownQualityBrackets: shownQuality,
            shownTimeBrackets: none,
          },
        },
        { provide: MapService, useValue: { viewport: () => null } },
        { provide: ProjectsService, useValue: { project } },
        { provide: DashboardSessionService, useValue: { isAuthenticated: no, shareKey: () => 'abc' } },
        {
          provide: LanguageService,
          useValue: { getCurrentLanguage: () => 'de', onLanguageChange: () => EMPTY, isLanguageAvailable: yes },
        },
        { provide: ScoreColorsService, useValue: { bracketIds: none } },
        { provide: ShareAccessService, useValue: { canEditAdvancedFilters: no, canAnalyze: yes } },
        { provide: MobileUiService, useValue: { isMobile: no, isAnalyzeOpen: no } },
        { provide: BackNavigationService, useValue: { lastStepStayedOnPage: no } },
      ],
    });
    router = TestBed.inject(Router);
    await router.navigateByUrl('/dashboard?share_key=abc');
    TestBed.inject(UrlStateService);
    await settle();
  });

  it('keeps writing the view into the URL after switching to a sibling project', async () => {
    project.set({ id: 2, share: { project_id: 1 } });
    await router.navigateByUrl('/dashboard?share_key=abc&project_id=2');
    await settle();

    bewertung.set('zeit');
    await settle();

    expect(router.parseUrl(router.url).queryParams).toEqual(
      jasmine.objectContaining({ share_key: 'abc', project_id: '2', bewertung: 'zeit' })
    );
  });

  it('applies view params of a navigation that only changes query params', async () => {
    await router.navigateByUrl('/dashboard?share_key=abc&bewertung=zeit');
    await settle();

    expect(bewertung()).toBe('zeit');
  });

  it('writes the legend brackets shown on the map, not the stored selection', async () => {
    expect(router.parseUrl(router.url).queryParams).toEqual({ share_key: 'abc', lang: 'de', bewertung: 'qualitaet' });

    shownQuality.set(['C']);
    await settle();
    expect(Object.values(router.parseUrl(router.url).queryParams)).toContain('C');
  });

  it('does not read back its own changes', async () => {
    applyFilters.calls.reset();
    bewertung.set('zeit');
    await settle();

    expect(router.url).toContain('bewertung=zeit');
    expect(applyFilters).not.toHaveBeenCalled();
  });
});
