import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { TranslateModule } from '@ngx-translate/core';
import { FilterConfigService } from '../../../services/filter-config.service';
import { ProjectNavigationService } from '../../../services/project-navigation.service';

type Side = 'left' | 'right';

/** Main settings of the mobile map: transport modes, rating and the compare view. */
@Component({
  selector: 'app-mobile-settings-panel',
  imports: [MatIcon, NgTemplateOutlet, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./mobile-panel-row.css', './mobile-settings-panel.component.css'],
  templateUrl: './mobile-settings-panel.component.html',
})
export class MobileSettingsPanelComponent {
  private filterConfig = inject(FilterConfigService);
  private projectNavigation = inject(ProjectNavigationService);

  /** Profiles are named like "Fahrrad - Alltag"; the first part is enough unless it is ambiguous. */
  protected readonly modeOptions = computed(() => {
    const options = this.filterConfig.modeOptions().map((option) => ({
      ...option,
      shortName: option.display_name.split(' - ')[0],
    }));
    const isUnique = new Set(options.map((option) => option.shortName)).size === options.length;
    return isUnique ? options : options.map((option) => ({ ...option, shortName: option.display_name }));
  });
  protected readonly rating = this.filterConfig.selectedBewertung;
  protected readonly isCompareMode = this.filterConfig.isMapCompareMode;
  protected readonly isDifferenceView = this.filterConfig.isDifferenceView;
  protected readonly canUseCompare = this.filterConfig.canUseMapCompare;
  protected readonly canUseDifference = this.filterConfig.canUseDifferenceView;
  protected readonly isModified = this.projectNavigation.isProjectViewModified;
  protected readonly ratings = [
    { value: 'qualitaet', titleKey: 'mobile.settings.quality', textKey: 'mobile.settings.qualityText' },
    { value: 'zeit', titleKey: 'left.mobilityRating.time.label', textKey: 'mobile.settings.timeText' },
  ] as const;

  protected isSelected(modeId: number, side: Side): boolean {
    return side === 'left' ? this.filterConfig.isModeSelected(modeId) : this.filterConfig.isRightModeSelected(modeId);
  }

  protected isLocked(modeId: number): boolean {
    return this.filterConfig.isModeDisabled(modeId) || this.filterConfig.isModeSelectionLocked();
  }

  /** At least one mode stays selected. */
  protected toggleMode(modeId: number, side: Side): void {
    if (this.isLocked(modeId)) {
      return;
    }
    if (side === 'left') {
      if (!this.filterConfig.isOnlySelectedMode(modeId)) {
        this.filterConfig.toggleMode(modeId);
      }
    } else if (!this.filterConfig.isRightOnlySelectedMode(modeId)) {
      this.filterConfig.toggleRightMode(modeId);
    }
  }

  protected selectRating(rating: 'qualitaet' | 'zeit'): void {
    this.filterConfig.setBewertung(rating);
  }

  protected toggleCompare(): void {
    this.filterConfig.toggleMapCompare();
  }

  protected toggleDifference(): void {
    this.filterConfig.toggleDifferenceView();
  }

  protected reset(): void {
    this.projectNavigation.resetProjectView();
  }
}
