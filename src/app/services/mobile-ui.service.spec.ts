import { BreakpointObserver } from '@angular/cdk/layout';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import type { AllCategoriesDialogData } from '../layout/right/analyze/overlay/all-categories-dialog.component';
import type { PlacesDialogData } from '../layout/right/analyze/places/places-dialog.component';
import { AnalyzeFeatureFacadeService } from './analyze-feature-facade.service';
import { MobileUiService } from './mobile-ui.service';
import { ShareAccessService } from './share-access.service';

describe('MobileUiService', () => {
  const activities = {} as AllCategoriesDialogData;
  const places = {} as PlacesDialogData;
  let service: MobileUiService;

  beforeEach(() => {
    const allowed = () => true;
    TestBed.configureTestingModule({
      providers: [
        { provide: BreakpointObserver, useValue: { observe: () => of({ matches: true, breakpoints: {} }) } },
        { provide: AnalyzeFeatureFacadeService, useValue: jasmine.createSpyObj('facade', ['connect', 'disconnect']) },
        { provide: ShareAccessService, useValue: { canUseStats: allowed, canAnalyze: allowed, canUsePlaces: allowed } },
      ],
    });
    service = TestBed.inject(MobileUiService);
  });

  it('goes back from places to the activity list they were opened from', () => {
    service.openAnalyze();
    service.openAnalyzeDetail('activities', activities);
    service.openAnalyzePlaces(places);
    expect(service.isPlacesFromActivities()).toBeTrue();

    service.back();
    expect(service.analyzeStep()).toBe('activities');
    service.back();
    expect(service.analyzeStep()).toBe('main');
    service.back();
    expect(service.isSheetOpen()).toBeFalse();
  });

  it('goes back from places to the analysis when opened from there', () => {
    service.openAnalyze();
    service.openAnalyzePlaces(places);
    expect(service.isPlacesFromActivities()).toBeFalse();

    service.back();
    expect(service.analyzeStep()).toBe('main');
  });

  it('returns to the ranking when an analysis opened from it is closed', () => {
    service.openStats();
    service.openAnalyze();
    service.openAnalyze();
    service.openAnalyzePlaces(places);
    expect(service.depth()).toBe(3);

    service.closeSheet();
    expect(service.sheet()).toBe('stats');
    service.closeSheet();
    expect(service.isSheetOpen()).toBeFalse();
  });

  it('closes everything at once', () => {
    service.openStats();
    service.openAnalyze();
    service.closeAllSheets();
    expect(service.depth()).toBe(0);
  });

  it('shows either a panel or a sheet, never both', () => {
    service.openStats();
    service.openPanel('settings');
    expect(service.isSheetOpen()).toBeFalse();
    expect(service.panel()).toBe('settings');

    service.openPanel('legend');
    expect(service.panel()).toBe('legend');

    service.openAnalyze();
    expect(service.panel()).toBeNull();
    expect(service.isAnalyzeOpen()).toBeTrue();
  });

  it('keeps the open panel when no sheet has to be closed', () => {
    service.openPanel('menu');
    service.closeAllSheets();
    expect(service.panel()).toBe('menu');
    service.closePanel();
    expect(service.panel()).toBeNull();
  });
});
