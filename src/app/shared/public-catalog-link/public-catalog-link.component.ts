import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { TranslateModule } from '@ngx-translate/core';
import { AuthService } from '../../auth/auth.service';

/** Way from a project to the public catalog, for visitors who are not logged in. */
@Component({
  selector: 'app-public-catalog-link',
  imports: [RouterLink, MatIconModule, TranslateModule],
  template: `
    @if (visible) {
      <a routerLink="/projects"
        class="inline-flex min-h-9 items-center gap-1.5 rounded-full text-sm text-[var(--primary-color)] no-underline opacity-80 transition hover:opacity-100 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
        <mat-icon class="!h-5 !w-5 !text-xl leading-none" aria-hidden="true">arrow_back</mat-icon>
        {{ 'publicCatalogLink.label' | translate }}
      </a>
    }
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicCatalogLinkComponent {
  /** Logging in or out reloads the dashboard, so the state is read once. */
  protected readonly visible = !inject(AuthService).isLoggedIn();
}
