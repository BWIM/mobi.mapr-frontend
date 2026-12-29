import { Injectable, inject, signal, computed, effect, untracked } from '@angular/core';
import { BreakpointObserver } from '@angular/cdk/layout';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs/operators';
import type { AllCategoriesDialogData } from '../layout/right/analyze/overlay/all-categories-dialog.component';
import type { PlacesDialogData } from '../layout/right/analyze/places/places-dialog.component';
import { AnalyzeFeatureFacadeService } from './analyze-feature-facade.service';
import { ShareAccessService } from './share-access.service';
import { MOBILE_MEDIA_QUERY } from '../utils/breakpoints';

export type MobileSheet = 'none' | 'stats' | 'analyze';

/** Panels opened from the header, the bottom bar and the map buttons. Only one is open at a time. */
export type MobilePanel = 'settings' | 'project' | 'layer' | 'legend' | 'menu' | 'search';

export type AnalyzeStep = 'main' | 'activities' | 'places';

export type AnalyzeSubSheetPayload =
  | { type: 'analyze-activities'; data: AllCategoriesDialogData }
  | { type: 'analyze-places'; data: PlacesDialogData };

/** One view of the mobile sheet. Views lie on top of each other; going back shows the one below. */
type SheetView =
  | { sheet: 'stats' }
  | { sheet: 'analyze'; step: 'main' }
  | { sheet: 'analyze'; step: 'activities'; payload: AnalyzeSubSheetPayload }
  | { sheet: 'analyze'; step: 'places'; payload: AnalyzeSubSheetPayload };

@Injectable({
  providedIn: 'root',
})
export class MobileUiService {
  private breakpointObserver = inject(BreakpointObserver);
  private analyzeFacade = inject(AnalyzeFeatureFacadeService);
  private shareAccess = inject(ShareAccessService);

  readonly isMobile = toSignal(
    this.breakpointObserver
      .observe(MOBILE_MEDIA_QUERY)
      .pipe(map((result) => result.matches)),
    { initialValue: false },
  );

  private readonly _panel = signal<MobilePanel | null>(null);
  /** The open panel. Panels and sheets replace each other, they are never open together. */
  readonly panel = this._panel.asReadonly();

  /** Open views, bottom to top. Empty when no sheet is open. */
  private readonly views = signal<readonly SheetView[]>([]);
  private readonly topView = computed(() => this.views().at(-1) ?? null);

  readonly sheet = computed((): MobileSheet => this.topView()?.sheet ?? 'none');
  readonly analyzeStep = computed((): AnalyzeStep => {
    const view = this.topView();
    return view?.sheet === 'analyze' ? view.step : 'main';
  });
  readonly analyzeSubSheet = computed((): AnalyzeSubSheetPayload | null => {
    const view = this.topView();
    return view && 'payload' in view ? view.payload : null;
  });
  readonly isStatsOpen = computed(() => this.sheet() === 'stats');
  readonly isAnalyzeOpen = computed(() => this.sheet() === 'analyze');
  readonly isSheetOpen = computed(() => this.sheet() !== 'none');
  /** Number of `back()` steps until the sheet is closed. */
  readonly depth = computed(() => this.views().length);
  /** The ranking is open, possibly below the analysis that was opened from it. */
  readonly hasStatsView = computed(() => this.views().some((view) => view.sheet === 'stats'));
  /** The places view was opened from the activity list, so going back leads there. */
  readonly isPlacesFromActivities = computed(() => {
    const below = this.views().at(-2);
    return this.analyzeStep() === 'places' && below?.sheet === 'analyze' && below.step === 'activities';
  });

  constructor() {
    // Close sheets whose feature the share disables (e.g. after a 403 from the backend).
    effect(() => {
      const sheet = this.sheet();
      const blocked =
        (sheet === 'stats' && !this.shareAccess.canUseStats()) ||
        (sheet === 'analyze' && !this.shareAccess.canAnalyze());
      if (blocked) {
        untracked(() => this.closeAllSheets());
      } else if (this.analyzeStep() === 'places' && !this.shareAccess.canUsePlaces()) {
        untracked(() => this.back());
      }
    });
  }

  openPanel(panel: MobilePanel): void {
    if (!this.isMobile()) {
      return;
    }
    this.closeAllSheets();
    this._panel.set(panel);
  }

  closePanel(): void {
    this._panel.set(null);
  }

  openStats(): void {
    if (!this.isMobile() || !this.shareAccess.canUseStats()) {
      return;
    }
    this.setViews([{ sheet: 'stats' }]);
  }

  /** Opens the analysis; when the ranking is open, it stays below and closing leads back to it. */
  openAnalyze(): void {
    if (!this.isMobile() || !this.shareAccess.canAnalyze()) {
      return;
    }
    this.analyzeFacade.connect();
    this.setViews([...this.viewsBelowAnalyze(), { sheet: 'analyze', step: 'main' }]);
  }

  openAnalyzeDetail(
    step: 'activities',
    data: AllCategoriesDialogData,
  ): void {
    if (!this.isMobile() || !this.shareAccess.canAnalyze()) {
      return;
    }
    this.openAnalyzeStep({ sheet: 'analyze', step, payload: { type: 'analyze-activities', data } });
  }

  openAnalyzePlaces(data: PlacesDialogData): void {
    if (!this.isMobile() || !this.shareAccess.canAnalyze() || !this.shareAccess.canUsePlaces()) {
      return;
    }
    this.openAnalyzeStep({ sheet: 'analyze', step: 'places', payload: { type: 'analyze-places', data } });
  }

  /** @deprecated Use openAnalyzeDetail / openAnalyzePlaces — kept for desktop analyze mobile branches */
  openAnalyzeSubSheet(
    type: 'analyze-activities' | 'analyze-places',
    data: AllCategoriesDialogData | PlacesDialogData,
  ): void {
    if (type === 'analyze-activities') {
      this.openAnalyzeDetail('activities', data as AllCategoriesDialogData);
    } else {
      this.openAnalyzePlaces(data as PlacesDialogData);
    }
  }

  /** Goes one view back; closes the sheet when there is none below. */
  back(): void {
    this.setViews(this.views().slice(0, -1));
  }

  /** Leaves the activity list / places and shows the start of the analysis. */
  backToAnalyze(): void {
    if (this.isAnalyzeOpen()) {
      this.setViews([...this.viewsBelowAnalyze(), { sheet: 'analyze', step: 'main' }]);
    }
  }

  /** Closes the current sheet with all its steps; the ranking below an analysis shows up again. */
  closeSheet(): void {
    this.setViews(this.isAnalyzeOpen() ? this.viewsBelowAnalyze() : []);
  }

  closeAllSheets(): void {
    this.setViews([]);
  }

  private openAnalyzeStep(view: SheetView): void {
    if (!this.isAnalyzeOpen()) {
      this.openAnalyze();
    }
    this.setViews([...this.views(), view]);
  }

  private viewsBelowAnalyze(): SheetView[] {
    return this.views().filter((view) => view.sheet !== 'analyze');
  }

  private setViews(views: readonly SheetView[]): void {
    if (views.length > 0) {
      this.closePanel();
    }
    this.views.set(views);
    if (this.sheet() !== 'analyze') {
      this.analyzeFacade.disconnect();
    }
  }
}
