import { Injectable, Signal, computed, effect, inject, signal, untracked } from '@angular/core';
import { BreakpointObserver } from '@angular/cdk/layout';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { NavigationEnd, Router } from '@angular/router';
import { filter, fromEvent, map } from 'rxjs';
import { MOBILE_MEDIA_QUERY } from '../utils/breakpoints';

/** Something that lies on top of the page (sheet, panel, tour) and closes with the back button. */
export interface BackLayer {
  /** How many steps "back" are needed until it is closed; 0 when it is closed. */
  depth: Signal<number>;
  /** Goes one step back. Must lower `depth` right away. */
  back: () => void;
}

/** Stored in `history.state`: which page visit an entry belongs to and how many layers are open. */
interface HistoryMarker {
  page: string;
  depth: number;
}

const STATE_KEY = 'backLayers';

function readMarker(state: unknown): HistoryMarker | null {
  const marker = (state as Record<string, unknown> | null)?.[STATE_KEY] as HistoryMarker | undefined;
  return typeof marker?.page === 'string' && typeof marker.depth === 'number' ? marker : null;
}

/**
 * Makes the browser's back button (and back gesture) close the topmost layer on mobile instead of
 * leaving the page.
 *
 * The browser history holds one extra entry per open layer. Opening a layer adds an entry; going
 * back removes it and closes the layer; closing a layer in the UI goes back in the history.
 * Entries of one page visit share the same URL, apart from view state (see UrlStateService, which
 * ignores the outdated view state of an entry that is reached this way).
 *
 * Material dialogs are layers automatically, everything else is added with `register`.
 */
@Injectable({
  providedIn: 'root',
})
export class BackNavigationService {
  private router = inject(Router);

  private readonly isMobile = toSignal(
    inject(BreakpointObserver).observe(MOBILE_MEDIA_QUERY).pipe(map((result) => result.matches)),
    { initialValue: false }
  );

  /** Bottom to top. Dialogs always lie above these. */
  private readonly layers = signal<readonly BackLayer[]>([]);
  private readonly dialogs = signal<readonly MatDialogRef<unknown>[]>([]);
  private readonly depth = computed(() =>
    this.isMobile()
      ? this.layers().reduce((sum, layer) => sum + layer.depth(), this.dialogs().length)
      : 0
  );

  /** Marker of the current history entry. */
  private entry = readMarker(history.state);
  private path = this.currentPath();
  /** A `history.go()` of this service has not arrived yet. */
  private traversing = false;
  /** The router has not handled the last `popstate` yet. */
  private settling = false;
  private readonly settled = signal(0);
  private withinPage = false;

  constructor() {
    inject(MatDialog)
      .afterOpened.pipe(takeUntilDestroyed())
      .subscribe((ref) => {
        this.dialogs.update((dialogs) => [...dialogs, ref]);
        ref.beforeClosed().subscribe(() => this.removeDialog(ref));
        ref.afterClosed().subscribe(() => this.removeDialog(ref));
      });

    fromEvent<PopStateEvent>(window, 'popstate')
      .pipe(takeUntilDestroyed())
      .subscribe((event) => this.onPopState(event.state));

    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed()
      )
      .subscribe(() => this.onNavigationEnd());

    effect(() => {
      const depth = this.depth();
      this.settled();
      if (!this.router.currentNavigation()) {
        untracked(() => this.syncHistory(depth));
      }
    });
  }

  /** Adds a layer above the ones registered so far. Returns a function that removes it. */
  register(layer: BackLayer): () => void {
    this.layers.update((layers) => [...layers, layer]);
    return () => this.layers.update((layers) => layers.filter((other) => other !== layer));
  }

  /**
   * True when the last back/forward step only opened or closed layers of the current page, so the
   * reached URL is an older state of what is already shown.
   */
  lastStepStayedOnPage(): boolean {
    return this.withinPage;
  }

  private onPopState(state: unknown): void {
    const target = readMarker(state);
    this.withinPage = !!target && target.page === this.entry?.page;
    this.entry = target;

    const byUser = !this.traversing;
    this.traversing = false;
    if (byUser) {
      this.closeLayersDownTo(this.withinPage ? target!.depth : 0);
    }

    // The router starts its navigation in a timeout; wait for it before touching the history.
    this.settling = true;
    setTimeout(() =>
      setTimeout(() => {
        this.settling = false;
        this.settled.update((count) => count + 1);
      })
    );
  }

  /** Navigations that replace the URL of the same page drop the marker; put it back. */
  private onNavigationEnd(): void {
    const navigation = this.router.currentNavigation();
    const path = this.currentPath();
    const marker = readMarker(history.state);
    if (
      !marker &&
      this.entry &&
      path === this.path &&
      navigation?.trigger === 'imperative' &&
      navigation.extras.replaceUrl
    ) {
      this.writeEntry('replace', this.entry);
    } else {
      this.entry = marker;
    }
    this.path = path;
  }

  /** Makes the number of history entries match the number of open layers. */
  private syncHistory(depth: number): void {
    if (this.traversing || this.settling) {
      return;
    }
    const current = this.entry?.depth ?? 0;
    if (depth < current) {
      this.traversing = true;
      history.go(depth - current);
      return;
    }
    if (depth === current) {
      return;
    }
    if (!this.entry) {
      this.writeEntry('replace', { page: `${Date.now()}-${Math.random()}`, depth: 0 });
    }
    const { page } = this.entry!;
    for (let next = current + 1; next <= depth; next++) {
      this.writeEntry('push', { page, depth: next });
    }
  }

  private writeEntry(mode: 'push' | 'replace', marker: HistoryMarker): void {
    const state = { ...history.state, [STATE_KEY]: marker };
    if (mode === 'push') {
      history.pushState(state, '');
    } else {
      history.replaceState(state, '');
    }
    this.entry = marker;
  }

  private closeLayersDownTo(target: number): void {
    for (let steps = this.depth() - target; steps > 0 && this.depth() > target; steps--) {
      const dialog = this.dialogs().at(-1);
      if (dialog) {
        this.removeDialog(dialog);
        dialog.close();
      } else {
        [...this.layers()].reverse().find((layer) => layer.depth() > 0)?.back();
      }
    }
  }

  private removeDialog(ref: MatDialogRef<unknown>): void {
    if (this.dialogs().includes(ref)) {
      this.dialogs.update((dialogs) => dialogs.filter((other) => other !== ref));
    }
  }

  private currentPath(): string {
    return this.router.url.split(/[?#]/)[0];
  }
}
