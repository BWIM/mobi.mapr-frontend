import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { PublicProject, PublicProjectTopic } from '../interfaces/public-project';
import { LanguageService } from '../services/language.service';
import { ProjectsService } from '../services/project.service';
import { PublicProjectCard, coversState, toPublicProjectCard } from './public-project-card.util';
import { openPublicProjectDetail } from './public-project-detail.component';
import { PublicProjectHexComponent } from './public-project-hex.component';
import { PublicProjectThumbnailComponent } from './public-project-thumbnail.component';

type CatalogState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; projects: PublicProject[] };

/** Filters appear from this many projects on; below, they would only add noise. */
export const FILTER_MIN_PROJECTS = 8;

/** Query param of the selected topic, so a filtered catalog can be linked. */
export const TOPIC_QUERY_PARAM = 'topic';

/**
 * Public project catalog for visitors without an account. Featured projects are large story
 * cards on top; all others are compact cards that open a detail panel. Topics (independent of
 * the organisational project groups) and states filter the catalog once it is large enough.
 */
@Component({
  selector: 'app-public-projects',
  imports: [
    RouterLink,
    MatIconModule,
    MatProgressSpinnerModule,
    TranslateModule,
    PublicProjectHexComponent,
    PublicProjectThumbnailComponent,
  ],
  templateUrl: './public-projects.component.html',
  styleUrl: './public-projects.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicProjectsComponent {
  private projectsService = inject(ProjectsService);
  private languageService = inject(LanguageService);
  private translate = inject(TranslateService);
  private dialog = inject(MatDialog);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  readonly languages = this.languageService.availableLanguages;

  readonly lang = toSignal(this.translate.onLangChange.pipe(map((event) => event.lang)), {
    initialValue: this.languageService.getCurrentLanguage(),
  });

  /** Bumped by "try again"; together with the language it triggers a (re)load. */
  private reloads = signal(0);

  private readonly state = toSignal(
    toObservable(computed(() => ({ lang: this.lang(), attempt: this.reloads() }))).pipe(
      switchMap(() =>
        this.projectsService.getPublicProjects().pipe(
          map((projects): CatalogState => ({ status: 'ready', projects })),
          catchError(() => of<CatalogState>({ status: 'error' })),
          startWith<CatalogState>({ status: 'loading' })
        )
      )
    ),
    { initialValue: { status: 'loading' } as CatalogState }
  );

  readonly loading = computed(() => this.state().status === 'loading');
  readonly failed = computed(() => this.state().status === 'error');

  private readonly projects = computed(() => {
    const state = this.state();
    return state.status === 'ready' ? state.projects : [];
  });

  readonly isEmpty = computed(() => this.state().status === 'ready' && this.projects().length === 0);

  /** Topics of the catalog in their order, with the number of projects in each. */
  readonly topics = computed(() => {
    const bySlug = new Map<string, { topic: PublicProjectTopic; count: number }>();
    for (const project of this.projects()) {
      if (project.topic) {
        const entry = bySlug.get(project.topic.slug) ?? { topic: project.topic, count: 0 };
        entry.count++;
        bySlug.set(project.topic.slug, entry);
      }
    }
    return [...bySlug.values()].sort(
      (a, b) => a.topic.order - b.topic.order || a.topic.name.localeCompare(b.topic.name)
    );
  });

  /** States that restrict at least one project; Germany-wide projects count for every state. */
  readonly states = computed(() => {
    const byId = new Map<number, string>();
    for (const project of this.projects()) {
      for (const state of project.states ?? []) {
        byId.set(state.id, state.name);
      }
    }
    return [...byId].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  });

  readonly projectCount = computed(() => this.projects().length);
  readonly showFilters = computed(() => this.projectCount() >= FILTER_MIN_PROJECTS);
  readonly showTopicFilter = computed(() => this.showFilters() && this.topics().length > 1);
  readonly showStateFilter = computed(() => this.showFilters() && this.states().length > 1);

  readonly selectedTopic = signal<string | null>(this.route.snapshot.queryParamMap.get(TOPIC_QUERY_PARAM));
  readonly selectedStateId = signal<number | null>(null);

  /** The topic filter in effect: a topic from a link that the catalog doesn't have is ignored. */
  readonly activeTopic = computed(() => {
    const slug = this.selectedTopic();
    return slug !== null && this.showTopicFilter() && this.topics().some((entry) => entry.topic.slug === slug)
      ? slug
      : null;
  });

  private readonly activeStateId = computed(() => (this.showStateFilter() ? this.selectedStateId() : null));

  readonly filtering = computed(() => this.activeTopic() !== null || this.activeStateId() !== null);

  private readonly allCards = computed(() => {
    const lang = this.lang();
    return this.projects().map((project) => toPublicProjectCard(project, lang));
  });

  /** The catalog has a featured section, so the rest is introduced as "all projects". */
  readonly hasFeatured = computed(() => this.projects().some((project) => project.featured));

  /** Large story cards on top; hidden while filtering, the filtered list then includes them. */
  readonly featuredCards = computed(() =>
    this.filtering() ? [] : this.allCards().filter((card) => card.project.featured)
  );

  /** Compact cards: everything not featured, or every match while filtering. */
  readonly cards = computed<PublicProjectCard[]>(() => {
    const topic = this.activeTopic();
    const stateId = this.activeStateId();
    if (!this.filtering()) {
      return this.allCards().filter((card) => !card.project.featured);
    }
    return this.allCards().filter(
      (card) =>
        (topic === null || card.project.topic?.slug === topic) &&
        (stateId === null || coversState(card.project, stateId))
    );
  });

  switchLanguage(lang: string): void {
    this.languageService.setLanguage(lang);
  }

  selectTopic(slug: string | null): void {
    this.selectedTopic.set(slug);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { [TOPIC_QUERY_PARAM]: slug },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  selectState(value: string): void {
    this.selectedStateId.set(value ? Number(value) : null);
  }

  resetFilters(): void {
    this.selectState('');
    this.selectTopic(null);
  }

  openDetail(card: PublicProjectCard): void {
    openPublicProjectDetail(this.dialog, card);
  }

  retry(): void {
    this.reloads.update((count) => count + 1);
  }
}
