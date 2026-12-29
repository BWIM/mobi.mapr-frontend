import { BreakpointObserver } from '@angular/cdk/layout';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { MobilePanel, MobileUiService } from '../../../services/mobile-ui.service';
import { testProviders } from '../../../testing/test-providers';
import { MobilePanelsComponent } from './mobile-panels.component';

describe('MobilePanelsComponent', () => {
  function render() {
    TestBed.configureTestingModule({
      imports: [MobilePanelsComponent],
      providers: [
        testProviders(),
        { provide: BreakpointObserver, useValue: { observe: () => of({ matches: true, breakpoints: {} }) } },
      ],
    });
    const fixture = TestBed.createComponent(MobilePanelsComponent);
    fixture.detectChanges();
    return { fixture, element: fixture.nativeElement as HTMLElement, mobileUi: TestBed.inject(MobileUiService) };
  }

  const contents: Array<[MobilePanel, string]> = [
    ['settings', 'app-mobile-settings-panel'],
    ['project', 'app-mobile-project-panel'],
    ['layer', 'app-mobile-layer-panel'],
    ['legend', 'app-mobile-legend-panel'],
    ['menu', 'app-mobile-menu-panel'],
  ];
  for (const [panel, selector] of contents) {
    it(`shows the ${panel} panel and closes it with its button`, () => {
      const { fixture, element, mobileUi } = render();
      expect(element.querySelector('section')).toBeNull();

      mobileUi.openPanel(panel);
      fixture.detectChanges();
      expect(element.querySelector(selector)).not.toBeNull();

      element.querySelector<HTMLButtonElement>('section button')!.click();
      fixture.detectChanges();
      expect(element.querySelector('section')).toBeNull();
    });
  }

  it('closes with Escape, but not when a dialog on top handles the key', () => {
    const { fixture, mobileUi } = render();
    mobileUi.openPanel('menu');
    fixture.detectChanges();

    const handled = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    handled.preventDefault();
    document.body.dispatchEvent(handled);
    expect(mobileUi.panel()).toBe('menu');

    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(mobileUi.panel()).toBeNull();
  });

  it('keeps the menu open until its dialog is there', async () => {
    const { fixture, element, mobileUi } = render();
    const dialog = TestBed.inject(MatDialog);
    let panelWhenOpened: MobilePanel | null = null;
    const opened = new Promise<void>((resolve) =>
      dialog.afterOpened.subscribe(() => {
        panelWhenOpened = mobileUi.panel();
        resolve();
      })
    );
    mobileUi.openPanel('menu');
    fixture.detectChanges();
    const credits = [...element.querySelectorAll('button')].find((b) => b.textContent?.includes('licenseInfo'))!;
    credits.click();
    credits.click();

    await opened;
    await new Promise((resolve) => setTimeout(resolve));
    expect(panelWhenOpened as MobilePanel | null).toBe('menu');
    expect(mobileUi.panel()).toBeNull();
    expect(dialog.openDialogs.length).toBe(1);
    dialog.closeAll();
  });

  it('offers no tour over the project overview', () => {
    const { fixture, element, mobileUi } = render();
    fixture.componentRef.setInput('inOverview', true);
    mobileUi.openPanel('menu');
    fixture.detectChanges();
    expect(element.textContent).toContain('share.open');
    expect(element.textContent).not.toContain('tutorial.start');
  });

  it('leaves the search to the header', () => {
    const { fixture, element, mobileUi } = render();
    mobileUi.openPanel('search');
    fixture.detectChanges();
    expect(element.querySelector('section')).toBeNull();
  });
});
