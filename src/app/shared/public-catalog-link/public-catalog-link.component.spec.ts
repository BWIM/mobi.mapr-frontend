import { TestBed } from '@angular/core/testing';
import { AuthService } from '../../auth/auth.service';
import { testProviders } from '../../testing/test-providers';
import { PublicCatalogLinkComponent } from './public-catalog-link.component';

describe('PublicCatalogLinkComponent', () => {
  function render(loggedIn: boolean): HTMLElement {
    TestBed.configureTestingModule({ imports: [PublicCatalogLinkComponent], providers: [testProviders()] });
    spyOn(TestBed.inject(AuthService), 'isLoggedIn').and.returnValue(loggedIn);
    const fixture = TestBed.createComponent(PublicCatalogLinkComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('links visitors who are not logged in to the public projects', () => {
    expect(render(false).querySelector('a')?.getAttribute('href')).toBe('/projects');
  });

  it('is hidden for logged-in users', () => {
    expect(render(true).querySelector('a')).toBeNull();
  });
});
