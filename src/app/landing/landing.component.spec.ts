import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { AuthService } from '../auth/auth.service';
import { PublicProject } from '../interfaces/public-project';
import { testProviders } from '../testing/test-providers';
import { LandingComponent } from './landing.component';

const project = (shareKey: string, featured: boolean): PublicProject => ({
  share_key: shareKey,
  project_id: 1,
  display_name: shareKey,
  description: '',
  featured,
  topic: null,
  question: `Question ${shareKey}`,
  thumbnail_url: null,
  headline: null,
  highlight: null,
  groups: [],
  profiles: [],
  states: null,
  variant_groups: [],
  features: {} as PublicProject['features'],
  blog_url: null,
  license_info: null,
  created: '2026-01-01T00:00:00Z',
  updated: '2026-01-01T00:00:00Z',
  expire: null,
});

describe('LandingComponent', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LandingComponent],
      providers: [testProviders()],
    });
    spyOn(TestBed.inject(AuthService), 'isLoggedIn').and.returnValue(false);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function render(projects: PublicProject[]) {
    const fixture = TestBed.createComponent(LandingComponent);
    fixture.detectChanges();
    http.expectOne((req) => req.url.endsWith('/public-projects/')).flush(projects);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('previews at most two featured projects and links to the catalog', () => {
    const element = render([project('a', true), project('b', false), project('c', true), project('d', true)]);
    const text = element.textContent ?? '';
    expect(text).toContain('Question a');
    expect(text).toContain('Question c');
    expect(text).not.toContain('Question d');
    expect(text).not.toContain('Question b');
    expect(element.querySelectorAll('a[href="/projects"]').length).toBe(1);
  });

  it('keeps the plain catalog link without featured projects', () => {
    const element = render([project('a', false)]);
    expect(element.querySelector('app-public-project-story-card')).toBeNull();
    expect(element.querySelectorAll('a[href="/projects"]').length).toBe(1);
  });
});
