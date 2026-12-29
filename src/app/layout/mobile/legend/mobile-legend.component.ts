import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { FilterConfigService } from '../../../services/filter-config.service';
import { MobileUiService } from '../../../services/mobile-ui.service';
import { LegendHexagonComponent } from './legend-hexagon.component';
import { MobileLegendService } from './mobile-legend.service';

/** Upright legend on the mobile map. Only shows the steps; tapping it opens the explanation. */
@Component({
  selector: 'app-mobile-legend',
  imports: [LegendHexagonComponent, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- The difference view has its own legend (see MapLegendComponent). -->
    @if (!isDifferenceView() && legend.steps().length > 0) {
      <button
        type="button"
        data-tour="legend"
        class="flex w-11 cursor-pointer flex-col items-center gap-px p-1"
        [attr.aria-label]="'mobile.legend.open' | translate"
        (click)="mobileUi.openPanel('legend')">
        @for (step of legend.steps(); track $index) {
          <app-legend-hexagon [color]="step.color" [label]="step.label" [width]="legend.isTime() ? 30 : 24" />
        }
        @if (legend.isTime()) {
          <span class="mt-0.5 rounded bg-white/85 px-1.5 text-[13px] leading-4 text-[var(--background-color)]">
            {{ 'mobile.legend.min' | translate }}
          </span>
        }
      </button>
    }
  `,
})
export class MobileLegendComponent {
  protected readonly legend = inject(MobileLegendService);
  protected readonly mobileUi = inject(MobileUiService);
  protected readonly isDifferenceView = inject(FilterConfigService).isDifferenceView;
}
