import { Signal, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { TranslateService } from '@ngx-translate/core';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { PublicProject } from '../interfaces/public-project';
import { LanguageService } from '../services/language.service';
import { ProjectsService } from '../services/project.service';

export type CatalogState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; projects: PublicProject[] };

export interface PublicCatalog {
  /** Active UI language; the catalog is reloaded in it. */
  lang: Signal<string>;
  state: Signal<CatalogState>;
  /** Projects once loaded, else empty. */
  projects: Signal<PublicProject[]>;
  retry: () => void;
}

/**
 * The public project catalog in the active language, reloaded when the language changes.
 * Call in an injection context (field initializer or constructor).
 */
export function injectPublicCatalog(): PublicCatalog {
  const projectsService = inject(ProjectsService);
  const languageService = inject(LanguageService);
  const translate = inject(TranslateService);

  const lang = toSignal(translate.onLangChange.pipe(map((event) => event.lang)), {
    initialValue: languageService.getCurrentLanguage(),
  });
  const attempts = signal(0);

  const state = toSignal(
    toObservable(computed(() => ({ lang: lang(), attempt: attempts() }))).pipe(
      switchMap(() =>
        projectsService.getPublicProjects().pipe(
          map((projects): CatalogState => ({ status: 'ready', projects })),
          catchError(() => of<CatalogState>({ status: 'error' })),
          startWith<CatalogState>({ status: 'loading' })
        )
      )
    ),
    { initialValue: { status: 'loading' } as CatalogState }
  );

  const projects = computed(() => {
    const current = state();
    return current.status === 'ready' ? current.projects : [];
  });

  return { lang, state, projects, retry: () => attempts.update((count) => count + 1) };
}
