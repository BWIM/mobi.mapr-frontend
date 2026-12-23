import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { HEXAGON_POINTS } from './public-project-hex.component';

interface Cell {
  x: number;
  y: number;
  opacity: number;
}

const CELL_RADIUS = 9;
const CELL_SCALE = 0.82;
const RINGS = 5;

/**
 * Image of a catalog card. Without one (or if it fails to load) this draws a calm honeycomb
 * in the app's colours (no data), varied per project so cards don't look identical.
 */
@Component({
  selector: 'app-public-project-thumbnail',
  template: `
    @if (src() && src() !== failedSrc()) {
      <img [src]="src()" alt="" loading="lazy" decoding="async" (error)="failedSrc.set(src())"
        class="block h-full w-full bg-[var(--background-color)] object-cover" />
    } @else {
    <svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"
      class="block h-full w-full bg-[var(--background-color)]">
      @for (cell of cells(); track $index) {
        <polygon [attr.points]="points" fill="#ffffff" [attr.fill-opacity]="cell.opacity"
          [attr.transform]="'translate(' + cell.x + ' ' + cell.y + ') scale(' + scale + ') translate(-50 -57.735)'" />
      }
    </svg>
    }
  `,
  host: { class: 'block aspect-[16/9] w-full overflow-hidden' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicProjectThumbnailComponent {
  /** Seed of the placeholder pattern (the project id). */
  readonly seed = input(0);
  /** Card image; null = placeholder. */
  readonly src = input<string | null>(null);

  /** Image that failed to load: the placeholder shows instead (a new image gets a new try). */
  protected readonly failedSrc = signal<string | null>(null);

  protected readonly points = HEXAGON_POINTS;
  protected readonly scale = (2 * CELL_RADIUS * CELL_SCALE) / 115.47;

  protected readonly cells = computed<Cell[]>(() => {
    let state = (this.seed() * 2654435761) % 4294967296 || 1;
    const random = () => {
      state = (state * 1664525 + 1013904223) % 4294967296;
      return state / 4294967296;
    };
    const width = Math.sqrt(3) * CELL_RADIUS;
    const centreX = 190 + random() * 40;
    const centreY = 90;
    const cells: Cell[] = [];
    for (let q = -RINGS; q <= RINGS; q++) {
      for (let r = Math.max(-RINGS, -q - RINGS); r <= Math.min(RINGS, -q + RINGS); r++) {
        const distance = (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
        if (random() < distance / (RINGS + 2)) {
          continue;
        }
        cells.push({
          x: centreX + width * (q + r / 2),
          y: centreY + 1.5 * CELL_RADIUS * r,
          opacity: 0.05 + 0.2 * (1 - distance / (RINGS + 1)),
        });
      }
    }
    return cells;
  });
}
