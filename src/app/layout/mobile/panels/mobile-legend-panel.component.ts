import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { LegendHexagonComponent } from '../legend/legend-hexagon.component';
import { MobileLegendService } from '../legend/mobile-legend.service';

const QUALITY_TEXTS = ['description', 'comparison', 'perception', 'result'].map((key) => `map.legend.quality.${key}`);
const TIME_TEXTS = ['description', 'result', 'perceived', 'conclusion'].map((key) => `map.legend.time.${key}`);

/** Explains the steps of the legend and the rating the map currently shows. */
@Component({
  selector: 'app-mobile-legend-panel',
  imports: [LegendHexagonComponent, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="px-4 pb-5">
      <h3 class="mb-2 text-base font-bold">
        {{ (legend.isTime() ? 'map.legend.time.title' : 'map.legend.quality.title') | translate }}
      </h3>
      <ul class="flex flex-col gap-1">
        @for (step of legend.steps(); track $index) {
          <li class="flex items-center gap-3 text-[15px]">
            <app-legend-hexagon [color]="step.color" [label]="step.label" [width]="30" aria-hidden="true" />
            {{ step.textKey | translate: step.textParams }}
          </li>
        }
      </ul>
      @for (key of texts(); track key) {
        <p class="mt-3 text-[15px] leading-snug">{{ key | translate }}</p>
      }
    </div>
  `,
})
export class MobileLegendPanelComponent {
  protected readonly legend = inject(MobileLegendService);
  protected readonly texts = computed(() => (this.legend.isTime() ? TIME_TEXTS : QUALITY_TEXTS));
}
