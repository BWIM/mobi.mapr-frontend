import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { TranslateModule } from '@ngx-translate/core';
import { FilterConfigService } from '../../../services/filter-config.service';
import { MobileUiService } from '../../../services/mobile-ui.service';
import { SettingsService } from '../../../services/settings.service';
import { TutorialService } from '../../../tutorial/tutorial.service';
import { MobileProjectButtonComponent } from './mobile-project-button.component';

/**
 * Floating bar over the mobile map: the project, and a button that shows the current settings and
 * opens them. Wide screens only have the button here, the project is in the header.
 */
@Component({
  selector: 'app-mobile-bottom-bar',
  imports: [MatIcon, MobileProjectButtonComponent, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './mobile-bottom-bar.component.css',
  template: `
    <app-mobile-project-button class="sm:hidden" />
    <button
      type="button"
      class="settings"
      [class.settings--nudge]="nudge()"
      [attr.aria-label]="('mobile.settings.title' | translate) + ': ' + (summary() ? summary() + ', ' : '') + ((isCompareMode() ? 'mobile.settings.compare' : ratingKey()) | translate)"
      (click)="openSettings()">
      @if (isCompareMode()) {
        <mat-icon aria-hidden="true">compare</mat-icon>
      } @else {
        <span class="modes">
          @for (mode of modes(); track mode.id) {
            <mat-icon [class.off]="!mode.selected" aria-hidden="true">{{ mode.icon }}</mat-icon>
          }
        </span>
      }
      <span class="rating">
        {{ (isCompareMode() ? 'mobile.settings.compare' : ratingKey()) | translate }}
        <mat-icon aria-hidden="true">tune</mat-icon>
      </span>
    </button>
  `,
})
export class MobileBottomBarComponent {
  private filterConfig = inject(FilterConfigService);
  private mobileUi = inject(MobileUiService);
  private settings = inject(SettingsService);
  private tutorial = inject(TutorialService);

  private readonly wasOpened = signal(!!this.settings.loadSettings()?.mobileSettingsOpened);
  /** Pulses twice until the settings were opened once on this device. */
  protected readonly nudge = computed(() => !this.wasOpened() && !this.tutorial.isActive());

  protected readonly isCompareMode = this.filterConfig.isMapCompareMode;
  protected readonly ratingKey = computed(() =>
    this.filterConfig.selectedBewertung() === 'zeit' ? 'mobile.settings.time' : 'mobile.settings.quality'
  );
  protected readonly modes = computed(() => {
    const selected = this.filterConfig.selectedModes();
    return this.filterConfig.modeOptions().map((option) => ({
      id: option.id,
      name: option.display_name,
      icon: option.icon,
      selected: selected.includes(option.id),
    }));
  });

  /** Selected modes for screen readers; the compare view has two selections, see the panel. */
  protected readonly summary = computed(() =>
    this.isCompareMode() ? '' : this.modes().filter((mode) => mode.selected).map((mode) => mode.name).join(', ')
  );

  protected openSettings(): void {
    if (!this.wasOpened()) {
      this.wasOpened.set(true);
      this.settings.saveSettings({ mobileSettingsOpened: true });
    }
    this.mobileUi.openPanel('settings');
  }
}
