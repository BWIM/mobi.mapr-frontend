import { BreakpointObserver } from '@angular/cdk/layout';
import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { of } from 'rxjs';
import { MapService } from '../../../services/map.service';
import { testProviders } from '../../../testing/test-providers';
import { MobileHeaderComponent } from './mobile-header.component';

describe('MobileHeaderComponent', () => {
  function render() {
    TestBed.configureTestingModule({
      imports: [MobileHeaderComponent],
      providers: [
        testProviders(),
        { provide: MapService, useValue: { getMap: () => null } },
        { provide: BreakpointObserver, useValue: { observe: () => of({ matches: true, breakpoints: {} }) } },
      ],
    });
    const fixture = TestBed.createComponent(MobileHeaderComponent);
    fixture.detectChanges();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('keeps the results when the input changes but the query stays the same', fakeAsync(() => {
    const { fixture, element } = render();
    element.querySelector<HTMLButtonElement>('[aria-label="mobile.header.search"]')!.click();
    fixture.detectChanges();
    const type = (value: string) => {
      const input = element.querySelector('input')!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    const resultCount = () => element.querySelectorAll('.panel-row').length;

    type('Berlin');
    tick(300);
    TestBed.inject(HttpTestingController)
      .expectOne((r) => r.params.get('q') === 'Berlin')
      .flush({
        features: [
          { geometry: { type: 'Point', coordinates: [13.4, 52.5] }, properties: { name: 'Berlin', countrycode: 'DE' } },
        ],
      });
    fixture.detectChanges();
    expect(resultCount()).toBe(1);

    type('Berlin ');
    tick(300);
    fixture.detectChanges();
    expect(resultCount()).toBe(1);

    type('Berlinx');
    expect(resultCount()).toBe(0);
    type('Berlin');
    tick(300);
    fixture.detectChanges();
    expect(resultCount()).toBe(1);
  }));

  it('offers only the menu over the project overview', () => {
    const { fixture, element } = render();
    fixture.componentRef.setInput('inOverview', true);
    fixture.detectChanges();
    expect(element.querySelector('[aria-label="mobile.header.search"]')).toBeNull();
    expect(element.querySelector('[aria-label="mobile.header.menu"]')).not.toBeNull();
  });
});
