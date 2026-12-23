import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Points of a pointy-top hexagon in a 100 x 115.47 box. */
export const HEXAGON_POINTS = '50,0 100,28.87 100,86.6 50,115.47 0,86.6 0,28.87';
const HEXAGON_OUTLINE_POINTS = '50,6 95,32 95,83.5 50,109.5 5,83.5 5,32';

/** Small decorative hexagon (the catalog's bullet), filled or as an outline in the text colour. */
@Component({
  selector: 'app-public-project-hex',
  template: `
    <svg viewBox="0 0 100 115.47" aria-hidden="true" focusable="false" [style.width.px]="size()" class="block flex-none">
      @if (outline()) {
        <polygon [attr.points]="outlinePoints" fill="none" stroke="currentColor" stroke-width="12" />
      } @else {
        <polygon [attr.points]="points" [attr.fill]="color()" />
      }
    </svg>
  `,
  host: { class: 'inline-flex', 'aria-hidden': 'true' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicProjectHexComponent {
  readonly size = input(12);
  readonly outline = input(false);
  /** Fill colour; the default is the green of good scores. */
  readonly color = input('#66bb6a');

  protected readonly points = HEXAGON_POINTS;
  protected readonly outlinePoints = HEXAGON_OUTLINE_POINTS;
}
