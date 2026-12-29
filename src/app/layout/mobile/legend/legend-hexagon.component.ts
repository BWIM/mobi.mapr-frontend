import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { getContrastTextColor } from '../../../utils/grade.util';

/** One legend step in the shape of the map's hexagons, with its letter or minutes inside. */
@Component({
  selector: 'app-legend-hexagon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative flex shrink-0 items-center justify-center text-[13px] font-bold leading-none lining-nums',
    '[style.width.px]': 'width()',
    '[style.height.px]': 'height()',
    '[style.color]': 'textColor()',
  },
  styles: `
    svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      overflow: visible;
      filter: drop-shadow(0 1px 1.5px rgba(0, 0, 0, 0.35));
    }
    path {
      stroke: #fff;
      stroke-width: 2;
      stroke-linejoin: round;
    }
    span {
      position: relative;
    }
  `,
  template: `
    <svg viewBox="0 0 26 30" aria-hidden="true">
      <path d="M13 1.5L24.7 8.25V21.75L13 28.5L1.3 21.75V8.25Z" [attr.fill]="color()" />
    </svg>
    <span>{{ label() }}</span>
  `,
})
export class LegendHexagonComponent {
  readonly color = input.required<string>();
  readonly label = input.required<string>();
  readonly width = input(24);
  protected readonly height = computed(() => Math.round((this.width() * 30) / 26));
  protected readonly textColor = computed(() => getContrastTextColor(this.color(), 120));
}
