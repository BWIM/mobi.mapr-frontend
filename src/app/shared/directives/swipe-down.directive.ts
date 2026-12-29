import { Directive, output } from '@angular/core';

/** Distance in px from which a downward movement counts as a swipe. */
const SWIPE_DISTANCE_PX = 40;

/**
 * Emits when the user swipes down on the element, e.g. on the header of a sheet to close it.
 * Give the element `touch-action: none`, otherwise the browser may take over the gesture.
 */
@Directive({
  selector: '[appSwipeDown]',
  host: {
    '(touchstart)': 'onStart($event)',
    '(touchend)': 'onEnd($event)',
    '(touchcancel)': 'start = null',
  },
})
export class SwipeDownDirective {
  readonly swipeDown = output<void>();

  protected start: { x: number; y: number } | null = null;

  protected onStart(event: TouchEvent): void {
    const touch = event.touches[0];
    this.start = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
  }

  protected onEnd(event: TouchEvent): void {
    if (!this.start) {
      return;
    }
    const touch = event.changedTouches[0];
    const down = touch.clientY - this.start.y;
    const sideways = Math.abs(touch.clientX - this.start.x);
    this.start = null;
    if (down >= SWIPE_DISTANCE_PX && down > sideways) {
      this.swipeDown.emit();
    }
  }
}
