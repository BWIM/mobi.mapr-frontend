import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { TranslateModule } from '@ngx-translate/core';
import { MobileUiService } from '../../../services/mobile-ui.service';
import { ProjectsService } from '../../../services/project.service';

/** Name of the open project; opens the project panel. In the bottom bar or, on wide screens, in the header. */
@Component({
  selector: 'app-mobile-project-button',
  imports: [MatIcon, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'min-w-0' },
  template: `
    @if (project(); as project) {
      <button
        type="button"
        class="flex min-h-12 max-w-full cursor-pointer items-center gap-1 text-left text-[var(--primary-color)]"
        [attr.aria-label]="('mobile.project.title' | translate) + ': ' + project.display_name"
        (click)="mobileUi.openPanel('project')">
        <span class="min-w-0">
          <span class="block text-xs leading-[14px] opacity-80">{{ 'projectSwitcher.fieldLabel' | translate }}</span>
          <span class="line-clamp-2 text-[15px] font-bold leading-[17px] [overflow-wrap:anywhere]">{{ project.display_name }}</span>
        </span>
        <mat-icon class="shrink-0 !h-[18px] !w-[18px] !text-[18px] leading-none" aria-hidden="true">unfold_more</mat-icon>
      </button>
    }
  `,
})
export class MobileProjectButtonComponent {
  protected readonly mobileUi = inject(MobileUiService);
  protected readonly project = inject(ProjectsService).project;
}
