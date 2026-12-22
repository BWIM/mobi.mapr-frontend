import { inject, Injectable, signal, computed, effect } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, of, switchMap } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  Project
} from '../interfaces/project';
import { PaginatedResponse } from '../interfaces/http';
import { PublicProject } from '../interfaces/public-project';
import { DashboardSessionService } from './dashboard-session.service';

/**
 * Why a project became the open project: `initial` for the first project of this app session,
 * `switch` for every project opened after that (also when another project was briefly cleared
 * in between while the next one loaded).
 */
export type ProjectChangeReason = 'initial' | 'switch';

export interface ProjectContext {
  id: number;
  reason: ProjectChangeReason;
}

@Injectable({
  providedIn: 'root'
})
export class ProjectsService {
  private apiUrl = environment.apiUrl;
  private dashboardSessionService = inject(DashboardSessionService);
  private http = inject(HttpClient);
  private _project = signal<Project | null>(null);
  private _isLoading = signal<boolean>(false);
  private _isInitialized = signal<boolean>(false);
  private _listedProjects = signal<Project[]>([]);
  private _listedProjectsComplete = signal(false);
  private _projectContext = signal<ProjectContext | null>(null);
  /** True once any project has been opened in this app session. */
  private hasOpenedProject = false;
  /** Bumps on each initialize/set/clear so stale HTTP callbacks cannot overwrite newer state. */
  private projectLoadGeneration = 0;

  // Expose readonly signals for reactive access
  readonly project = this._project.asReadonly();
  readonly isLoading = this._isLoading.asReadonly();
  readonly isInitialized = this._isInitialized.asReadonly();
  readonly listedProjects = this._listedProjects.asReadonly();
  readonly listedProjectsComplete = this._listedProjectsComplete.asReadonly();
  /**
   * Changes whenever a different project is opened (or the same one again after it was cleared),
   * together with `project`. Use it to tell the first project of a session from a switch.
   */
  readonly projectContext = this._projectContext.asReadonly();

  // Computed signal to check if project is available
  readonly hasProject = computed(() => this._project() !== null);

  constructor() {
    effect(() => {
      if (!this.dashboardSessionService.isAuthenticated()) {
        this._listedProjects.set([]);
        this._listedProjectsComplete.set(false);
      }
    });
  }

  // Project CRUD Operations
  getProjects(page: number = 1, pageSize: number = 10, groupId?: number): Observable<PaginatedResponse<Project>> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('page_size', pageSize.toString());

    if (groupId !== undefined) {
      params = params.set('group', groupId.toString());
    }

    return this.http.get<PaginatedResponse<Project>>(`${this.apiUrl}/projects/`, { params });
  }

  getAllProjects(groupId?: number, pageSize: number = 200): Observable<Project[]> {
    const loadPage = (page: number, accumulated: Project[]): Observable<Project[]> =>
      this.getProjects(page, pageSize, groupId).pipe(
        switchMap(response => {
          const combined = [...accumulated, ...response.results];
          if (response.next) {
            return loadPage(page + 1, combined);
          }
          return of(combined);
        })
      );

    return loadPage(1, []);
  }

  setListedProjects(projects: Project[], complete = true): void {
    this._listedProjects.set(projects);
    this._listedProjectsComplete.set(complete);
  }

  /**
   * With `shareKey`, the project is read through the share (the share's own project or a sibling
   * it grants); the response then carries the `share` block.
   */
  getProjectById(id: number, shareKey?: string | null): Observable<Project> {
    const params = shareKey ? new HttpParams().set('key', shareKey) : undefined;
    return this.http.get<Project>(`${this.apiUrl}/projects/${id}/`, { params });
  }

  /** The public catalog for anonymous visitors, in the UI language (`lang` added by the interceptor). */
  getPublicProjects(): Observable<PublicProject[]> {
    return this.http.get<PublicProject[]>(`${this.apiUrl}/public-projects/`);
  }

  getProjectByShareKey(shareKey: string): Observable<Project> {
    const params = new HttpParams().set('key', shareKey);
    return this.http.get<Project>(`${this.apiUrl}/projects/share-key/`, { params });
  }

  fetchProject(): Observable<Project> {
    const shareKey = this.dashboardSessionService.getShareKey();
    const projectId = this.dashboardSessionService.getProjectId();
    if (shareKey) {
      return projectId
        ? this.getProjectById(Number(projectId), shareKey)
        : this.getProjectByShareKey(shareKey);
    }
    return this.getProjectById(Number(projectId));
  }

  setProject(project: Project): void {
    this.projectLoadGeneration++;
    this.openProject(project);
    this._isInitialized.set(true);
    this._isLoading.set(false);
  }

  /**
   * Clear the current project and reset initialization state
   */
  clearProject(): void {
    this.projectLoadGeneration++;
    this._project.set(null);
    this._isInitialized.set(false);
    this._isLoading.set(false);
  }
  
  initializeProject(): void {
    // Prevent multiple simultaneous initializations; Dashboard owns load when already set.
    if (this._isLoading() || this._isInitialized()) {
      return;
    }

    const loadGeneration = ++this.projectLoadGeneration;
    this._isLoading.set(true);
    this.fetchProject().subscribe({
      next: (project) => {
        if (loadGeneration !== this.projectLoadGeneration) {
          return;
        }
        this.openProject(project);
        this._isInitialized.set(true);
        this._isLoading.set(false);
      },
      error: (error) => {
        if (loadGeneration !== this.projectLoadGeneration) {
          return;
        }
        console.error('Error loading project:', error);
        this.clearProject();
      }
    });
  }

  /** Sets the project and, when it is a different one than before, a new project context. */
  private openProject(project: Project): void {
    const previous = this._project();
    if (!previous || previous.id !== project.id) {
      this._projectContext.set({
        id: project.id,
        reason: this.hasOpenedProject ? 'switch' : 'initial',
      });
      this.hasOpenedProject = true;
    }
    this._project.set(project);
  }

  // Legacy method for backwards compatibility (returns current value synchronously)
  getProject(): Project | null {
    return this._project();
  }
}
