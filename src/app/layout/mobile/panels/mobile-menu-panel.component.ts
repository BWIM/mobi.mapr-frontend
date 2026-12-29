import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { TranslateModule } from '@ngx-translate/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LanguageService } from '../../../services/language.service';
import { MobileUiService } from '../../../services/mobile-ui.service';
import { ProjectsService } from '../../../services/project.service';
import { openInfoDialog } from '../../../shared/info-overlay/open-info-dialog';
import { openProjectDataInfoDialog } from '../../../shared/project-info/open-project-data-info-dialog';
import { openShareDialog } from '../../../shared/share-dialog/open-share-dialog';
import { TutorialService } from '../../../tutorial/tutorial.service';
import { openCreditsDialog } from '../../rail/credits-dialog/open-credits-dialog';

/** Everything that is not needed for using the map itself. */
@Component({
  selector: 'app-mobile-menu-panel',
  imports: [DatePipe, MatIcon, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './mobile-panel-row.css',
  template: `
    <button type="button" class="panel-row" (click)="share()">
      <mat-icon aria-hidden="true">share</mat-icon>
      <span>{{ 'share.open' | translate }}</span>
    </button>
    @if (blogUrl(); as url) {
      <a class="panel-row" [href]="url" target="_blank" rel="noopener noreferrer">
        <mat-icon aria-hidden="true">auto_stories</mat-icon>
        <span>{{ 'projectInfo.blogLink' | translate }}</span>
      </a>
    }
    <button type="button" class="panel-row" (click)="openRatingInfo()">
      <mat-icon aria-hidden="true">info</mat-icon>
      <span>{{ 'mobile.menu.ratingInfo' | translate }}</span>
    </button>
    <button type="button" class="panel-row" (click)="openDataInfo()">
      <mat-icon aria-hidden="true">storage</mat-icon>
      <span>{{ 'projectInfo.dataInfo.button' | translate }}</span>
    </button>
    @if (showTour()) {
      <button type="button" class="panel-row" (click)="startTutorial()">
        <mat-icon aria-hidden="true">tour</mat-icon>
        <span>{{ 'tutorial.start' | translate }}</span>
      </button>
    }
    <div class="flex min-h-12 items-center gap-3 px-4" role="group" [attr.aria-label]="'language.select' | translate">
      <mat-icon class="shrink-0" aria-hidden="true">language</mat-icon>
      <div class="flex gap-2">
        @for (lang of languages; track lang.code) {
          <button
            type="button"
            class="h-11 cursor-pointer rounded-full border border-[var(--light-primary-color)] px-4 text-base"
            [class.bg-[var(--primary-color)]]="currentLang() === lang.code"
            [class.text-[var(--background-color)]]="currentLang() === lang.code"
            [attr.aria-pressed]="currentLang() === lang.code"
            (click)="switchLanguage(lang.code)">
            {{ lang.name }}
          </button>
        }
      </div>
    </div>
    <div class="flex items-center justify-between gap-3 px-4 pb-2 text-[13px] opacity-80">
      <button type="button" class="h-11 cursor-pointer underline" (click)="openCredits()">
        {{ 'mobile.menu.licenseInfo' | translate }}
      </button>
      <span>© BWIM {{ project()?.created | date: 'dd.MM.yyyy' }}</span>
    </div>
  `,
})
export class MobileMenuPanelComponent {
  /** The tour explains the map, so it is only offered there. */
  readonly showTour = input(true);

  private dialog = inject(MatDialog);
  private languageService = inject(LanguageService);
  private mobileUi = inject(MobileUiService);
  private tutorial = inject(TutorialService);

  private openingDialog = false;

  protected readonly project = inject(ProjectsService).project;
  protected readonly blogUrl = computed(() => this.project()?.blog_url?.trim() || null);
  protected readonly languages = this.languageService.availableLanguages;
  protected readonly currentLang = signal(this.languageService.getCurrentLanguage());

  constructor() {
    this.languageService
      .onLanguageChange()
      .pipe(takeUntilDestroyed())
      .subscribe((event) => this.currentLang.set(event.lang));
  }

  protected switchLanguage(code: string): void {
    this.languageService.setLanguage(code);
  }

  protected share(): void {
    void this.replaceWithDialog(() => openShareDialog(this.dialog));
  }

  protected openRatingInfo(): void {
    void this.replaceWithDialog(async () => {
      const { MobilityInfoComponent } = await import('../../../shared/mobility-info/mobility-info.component');
      await openInfoDialog(this.dialog, MobilityInfoComponent);
    });
  }

  protected openDataInfo(): void {
    void this.replaceWithDialog(() => openProjectDataInfoDialog(this.dialog, this.project()?.license_info));
  }

  protected openCredits(): void {
    void this.replaceWithDialog(() => openCreditsDialog(this.dialog));
  }

  protected startTutorial(): void {
    this.mobileUi.closePanel();
    this.tutorial.start();
  }

  /**
   * Closes the menu only once the (lazily loaded) dialog is open, so the dialog takes over the
   * menu's history entry. Closing it first makes BackNavigationService go back in the history,
   * and dialogs close when that `popstate` arrives.
   */
  private async replaceWithDialog(open: () => Promise<unknown>): Promise<void> {
    if (this.openingDialog) {
      return;
    }
    this.openingDialog = true;
    try {
      await open();
      this.mobileUi.closePanel();
    } finally {
      this.openingDialog = false;
    }
  }
}
