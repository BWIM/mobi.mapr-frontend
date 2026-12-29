import { Injectable, computed, inject } from '@angular/core';
import { FilterConfigService } from '../../../services/filter-config.service';
import { ScoreColorsService } from '../../../services/score-colors.service';
import { getGradePalette } from '../../../utils/grade.util';
import { getStepMinutes } from '../../../utils/score-colors.util';

export interface MobileLegendStep {
  color: string;
  /** Short text inside the hexagon: grade letter or upper limit in minutes. */
  label: string;
  /** Translation key and parameters of the explanation. */
  textKey: string;
  textParams?: Record<string, number | null>;
}

/** Steps of the mobile legend for the current rating, best first. */
@Injectable({ providedIn: 'root' })
export class MobileLegendService {
  private filterConfig = inject(FilterConfigService);
  private scoreColors = inject(ScoreColorsService);

  readonly isTime = computed(() => this.filterConfig.selectedBewertung() === 'zeit');
  readonly steps = computed((): MobileLegendStep[] => {
    if (!this.isTime()) {
      return getGradePalette().map(({ letter, color }) => ({
        color,
        label: letter,
        textKey: `map.legend.quality.${letter.toLowerCase()}.title`,
      }));
    }
    return (this.scoreColors.config()?.steps ?? []).map((step) => {
      const { from, to } = getStepMinutes(step);
      return {
        color: step.color,
        label: to === null ? `${from}+` : String(to),
        textKey: to === null ? 'mobile.legend.rangeOpen' : 'mobile.legend.range',
        textParams: { from, to },
      };
    });
  });
}
