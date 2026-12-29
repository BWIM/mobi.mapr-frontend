import { Component, signal } from '@angular/core';
import { BreakpointObserver } from '@angular/cdk/layout';
import { APP_BASE_HREF, BrowserPlatformLocation, PlatformLocation } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { BackNavigationService } from './back-navigation.service';

@Component({ template: '' })
class PageComponent {}

describe('BackNavigationService', () => {
  let service: BackNavigationService;
  let router: Router;
  let depth: ReturnType<typeof signal<number>>;
  let startUrl: string;

  async function setup(mobile: boolean): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        // The real browser history instead of the test double.
        { provide: PlatformLocation, useClass: BrowserPlatformLocation },
        { provide: APP_BASE_HREF, useValue: '/' },
        provideRouter([{ path: '**', component: PageComponent }]),
        { provide: BreakpointObserver, useValue: { observe: () => of({ matches: mobile, breakpoints: {} }) } },
      ],
    });
    router = TestBed.inject(Router);
    router.initialNavigation();
    await router.navigateByUrl('/page');
    service = TestBed.inject(BackNavigationService);
    depth = signal(0);
    service.register({ depth, back: () => depth.update((value) => value - 1) });
    await settle();
  }

  /** Lets effects, the browser's popstate and the router's follow-up navigation run. */
  async function settle(): Promise<void> {
    for (let i = 0; i < 4; i++) {
      TestBed.tick();
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  }

  async function goBack(): Promise<void> {
    history.back();
    await settle();
  }

  beforeEach(() => (startUrl = location.href));
  afterEach(() => history.replaceState(null, '', startUrl));

  it('closes one step per "back" and then leaves the page', async () => {
    await setup(true);
    await router.navigateByUrl('/other');
    depth.set(1);
    await settle();
    depth.set(2);
    await settle();

    await goBack();
    expect(depth()).toBe(1);
    expect(router.url).toBe('/other');
    expect(service.lastStepStayedOnPage()).toBeTrue();

    await goBack();
    expect(depth()).toBe(0);
    expect(router.url).toBe('/other');

    await goBack();
    expect(router.url).toBe('/page');
    expect(service.lastStepStayedOnPage()).toBeFalse();
  });

  it('leaves no history entry behind when a layer is closed in the UI', async () => {
    await setup(true);
    await router.navigateByUrl('/other');
    depth.set(2);
    await settle();
    depth.set(0);
    await settle();

    await goBack();
    expect(router.url).toBe('/page');
  });

  it('still closes the layer after the URL was replaced meanwhile', async () => {
    await setup(true);
    depth.set(1);
    await settle();
    await router.navigateByUrl('/page?map=1', { replaceUrl: true });
    await settle();

    await goBack();
    expect(depth()).toBe(0);
    expect(router.url).toBe('/page');
  });

  it('treats dialogs as the topmost layer', async () => {
    await setup(true);
    depth.set(1);
    await settle();
    const dialog = TestBed.inject(MatDialog);
    dialog.open(PageComponent);
    await settle();

    await goBack();
    expect(dialog.openDialogs.length).toBe(0);
    expect(depth()).toBe(1);
  });

  it('does not touch the history on desktop', async () => {
    await setup(false);
    await router.navigateByUrl('/other');
    depth.set(1);
    await settle();

    await goBack();
    expect(router.url).toBe('/page');
    expect(depth()).toBe(1);
  });
});
