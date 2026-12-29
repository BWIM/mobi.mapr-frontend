import { ChangeDetectionStrategy, Component, ElementRef, booleanAttribute, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIcon } from '@angular/material/icon';
import { TranslateModule } from '@ngx-translate/core';
import { Subject } from 'rxjs';
import { GEOCODING_MIN_QUERY_LENGTH, GeocodingAnswer, GeocodingResult, GeocodingService } from '../../../services/geocoding.service';
import { MapService } from '../../../services/map.service';
import { MobileUiService } from '../../../services/mobile-ui.service';
import { MobileProjectButtonComponent } from '../bottom-bar/mobile-project-button.component';

/** Header of the mobile dashboard: logo, place search and menu. The open search takes its place. */
@Component({
  selector: 'app-mobile-header',
  imports: [MatIcon, MobileProjectButtonComponent, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../panels/mobile-panel-row.css',
  templateUrl: './mobile-header.component.html',
  host: { class: 'relative z-30 block', '(document:keydown.escape)': 'isSearchOpen() && mobileUi.closePanel()' },
})
export class MobileHeaderComponent {
  private geocoding = inject(GeocodingService);
  private mapService = inject(MapService);
  protected readonly mobileUi = inject(MobileUiService);

  /** The project overview is shown instead of the map: no place search and no project button. */
  readonly inOverview = input(false, { transform: booleanAttribute });

  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');
  private readonly queries = new Subject<string>();
  protected readonly query = signal('');
  private readonly lastAnswer = signal<GeocodingAnswer | null>(null);
  /**
   * Results for the current query; null while they are not known yet. Compared by query, because
   * the search does not answer again when only spaces change or a letter is typed and deleted.
   */
  private readonly answer = computed(() => {
    const last = this.lastAnswer();
    return last?.query === this.query().trim() ? last.results : null;
  });
  protected readonly isSearchOpen = computed(() => this.mobileUi.panel() === 'search');
  protected readonly results = computed(() => this.answer() ?? []);
  protected readonly hasNoResults = computed(
    () => this.query().trim().length >= GEOCODING_MIN_QUERY_LENGTH && this.answer()?.length === 0
  );

  constructor() {
    this.geocoding
      .searchAsYouType(this.queries)
      .pipe(takeUntilDestroyed())
      .subscribe((answer) => this.lastAnswer.set(answer));

    effect(() => this.searchInput()?.nativeElement.focus());
  }

  protected onInput(value: string): void {
    this.query.set(value);
    // Short queries go through too (answered with no results) so retyping a query searches again.
    this.queries.next(value);
  }

  protected openSearch(): void {
    this.onInput('');
    this.mobileUi.openPanel('search');
  }

  protected showPlace({ lat, lon }: GeocodingResult): void {
    this.mapService.getMap()?.flyTo({ center: [lon, lat], zoom: 12, duration: 1500 });
    this.mobileUi.closePanel();
  }
}
