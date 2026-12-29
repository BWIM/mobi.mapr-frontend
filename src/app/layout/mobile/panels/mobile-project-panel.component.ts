import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatIcon } from '@angular/material/icon';
import { TranslateModule } from '@ngx-translate/core';
import { AuthService } from '../../../auth/auth.service';
import { MobileUiService } from '../../../services/mobile-ui.service';
import { ProjectsService } from '../../../services/project.service';
import { ProjectNavigationService } from '../../../services/project-navigation.service';

/** Switches between the projects of a group and leads to the overviews. */
@Component({
  selector: 'app-mobile-project-panel',
  imports: [MatIcon, RouterLink, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './mobile-panel-row.css',
  template: `
    @if (hasGroup()) {
      <p class="px-4 pb-2 text-sm opacity-80">{{ 'mobile.project.hint' | translate }}</p>
      @for (section of sections(); track section.id) {
        @if (sections().length > 1) {
          <h3 class="px-4 pt-3 pb-1 text-sm font-bold opacity-80">{{ section.display_name }}</h3>
        }
        @for (member of section.projects; track member.id) {
          <button
            type="button"
            class="panel-row"
            [class.panel-row--active]="member.id === activeProjectId()"
            [attr.aria-current]="member.id === activeProjectId() ? 'true' : null"
            (click)="switchTo(member.id)">
            <span>{{ member.display_name }}</span>
            @if (member.id === activeProjectId()) {
              <mat-icon aria-hidden="true">check</mat-icon>
            }
          </button>
        }
      }
      <div class="panel-divider"></div>
      <button type="button" class="panel-row" (click)="openGroupOverview()">
        <mat-icon aria-hidden="true">view_list</mat-icon>
        <span>{{ 'mobile.project.overview' | translate }}</span>
      </button>
    } @else {
      <p class="px-4 pb-2 text-base">{{ project()?.display_name }}</p>
    }
    @if (showPublicProjects) {
      <a class="panel-row" routerLink="/projects">
        <mat-icon aria-hidden="true">arrow_back</mat-icon>
        <span>{{ 'mobile.project.publicProjects' | translate }}</span>
      </a>
    }
    <div class="h-2"></div>
  `,
})
export class MobileProjectPanelComponent {
  private projectNavigation = inject(ProjectNavigationService);
  private mobileUi = inject(MobileUiService);

  protected readonly project = inject(ProjectsService).project;
  protected readonly hasGroup = this.projectNavigation.hasGroup;
  protected readonly sections = this.projectNavigation.groupSections;
  protected readonly activeProjectId = this.projectNavigation.activeProjectId;
  /** Logging in or out reloads the dashboard, so the state is read once. */
  protected readonly showPublicProjects = !inject(AuthService).isLoggedIn();

  /** The dashboard closes the panel once the URL names the other project. */
  protected switchTo(projectId: number): void {
    if (projectId === this.activeProjectId()) {
      this.mobileUi.closePanel();
      return;
    }
    this.projectNavigation.switchToProject(projectId).subscribe();
  }

  protected openGroupOverview(): void {
    this.projectNavigation.openGroupOverview();
  }
}
