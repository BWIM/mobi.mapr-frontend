import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { TranslateModule } from '@ngx-translate/core';
import { SwipeDownDirective } from '../../../shared/directives/swipe-down.directive';

/**
 * Frame of everything that slides over the mobile map: title, close button and scrolling content.
 * Lies at the bottom on phones and at the right side on wider screens (landscape, tablets), so
 * part of the map stays visible. Closes by button, by swiping the header down, by tapping the map
 * and with Escape.
 */
@Component({
  selector: 'app-mobile-panel-shell',
  imports: [MatIcon, TranslateModule, SwipeDownDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'absolute inset-0 z-20 flex flex-col justify-end',
    '(document:keydown.escape)': 'onEscape($event)',
  },
  template: `
    <div class="absolute inset-0" [class.bg-black/25]="dimmed()" (click)="closed.emit()" aria-hidden="true"></div>
    <section
      role="dialog"
      [attr.data-tour]="tourTarget()"
      [attr.aria-label]="heading()"
      class="relative flex max-h-[calc(100%-2rem)] w-full flex-col overflow-hidden rounded-t-[20px] bg-[var(--background-color)] text-[var(--primary-color)] shadow-2xl sm:ml-auto sm:max-h-full sm:w-[25rem] sm:rounded-tr-none">
      <div
        class="flex shrink-0 touch-none items-center justify-between gap-2 pt-2 pr-1.5 pl-4"
        appSwipeDown
        (swipeDown)="closed.emit()">
        <h2 class="min-w-0 text-lg font-bold leading-6 break-words">{{ heading() }}</h2>
        <button
          type="button"
          class="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full"
          (click)="closed.emit()"
          [attr.aria-label]="'common.close' | translate">
          <mat-icon aria-hidden="true">close</mat-icon>
        </button>
      </div>
      <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[var(--mobile-bottom-inset)]">
        <ng-content />
      </div>
    </section>
  `,
})
export class MobilePanelShellComponent {
  readonly heading = input.required<string>();
  /** Darkens the map behind the panel. */
  readonly dimmed = input(true);
  /** `data-tour` marker of the panel. */
  readonly tourTarget = input<string | null>(null);
  readonly closed = output<void>();

  private dialog = inject(MatDialog);

  /** Escape belongs to whatever lies on top: a dialog, or an overlay that already handled it. */
  protected onEscape(event: Event): void {
    if (!event.defaultPrevented && this.dialog.openDialogs.length === 0) {
      this.closed.emit();
    }
  }
}
