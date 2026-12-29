import { Component, computed, inject, ChangeDetectionStrategy } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { SharedModule } from '../shared.module';
import { TranslateModule } from '@ngx-translate/core';
import { ProjectsService } from '../../services/project.service';
import { openProjectDataInfoDialog } from './open-project-data-info-dialog';

@Component({
  selector: 'app-project-info',
  imports: [SharedModule, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './project-info.component.html',
})
export class ProjectInfoComponent {
  private projectsService = inject(ProjectsService);
  private dialog = inject(MatDialog);
  private project = this.projectsService.project;

  readonly blogUrl = computed(() => this.project()?.blog_url?.trim() || null);

  openDataInfo(): void {
    void openProjectDataInfoDialog(this.dialog, this.project()?.license_info);
  }
}
