import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { TranslateModule } from '@ngx-translate/core';
import { MobileUiService } from '../../../services/mobile-ui.service';
import { AdminLevel, FilterConfigService } from '../../../services/filter-config.service';

const LEVELS: readonly AdminLevel[] = ['state', 'county', 'municipality', 'hexagon'];

/** Chooses the map level. Normally it follows the zoom, so this is rarely needed. */
@Component({
  selector: 'app-mobile-layer-panel',
  imports: [MatIcon, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './mobile-panel-row.css',
  template: `
    <button
      type="button"
      class="panel-row"
      [class.panel-row--active]="isAuto()"
      [attr.aria-pressed]="isAuto()"
      (click)="selectAuto()">
      <span>
        {{ 'mobile.layer.auto' | translate }}
        @if (isAuto()) {
          <small>{{ 'mobile.layer.current' | translate: { level: ('map.layerSwitcher.' + currentLevel() | translate) } }}</small>
        }
      </span>
      @if (isAuto()) {
        <mat-icon aria-hidden="true">check</mat-icon>
      }
    </button>
    @for (level of levels(); track level.value) {
      <button
        type="button"
        class="panel-row"
        [class.panel-row--active]="level.active"
        [disabled]="!level.available"
        [attr.aria-pressed]="level.active"
        (click)="select(level.value)">
        <span>
          {{ 'map.layerSwitcher.' + level.value | translate }}
          @if (level.hintKey) {
            <small>{{ level.hintKey | translate: { zoom: 8 } }}</small>
          }
        </span>
        @if (level.active) {
          <mat-icon aria-hidden="true">check</mat-icon>
        }
      </button>
    }
    <div class="h-2"></div>
  `,
})
export class MobileLayerPanelComponent {
  private filterConfig = inject(FilterConfigService);
  private mobileUi = inject(MobileUiService);

  protected readonly currentLevel = this.filterConfig.effectiveAdminLevel;
  protected readonly isAuto = computed(() => this.filterConfig.layerMode() === 'auto');
  protected readonly levels = computed(() => {
    const available = this.filterConfig.availableAdminLevels();
    return LEVELS.map((value) => ({
      value,
      available: available.includes(value),
      active: !this.isAuto() && this.currentLevel() === value,
      hintKey: available.includes(value) ? null : this.filterConfig.getAdminLevelDisabledHintKey(value),
    }));
  });

  protected selectAuto(): void {
    if (!this.isAuto()) {
      this.filterConfig.setLayerModeAuto();
    }
    this.mobileUi.closePanel();
  }

  protected select(level: AdminLevel): void {
    // Selecting the fixed level again would switch back to automatic.
    if (this.isAuto() || this.currentLevel() !== level) {
      this.filterConfig.selectLayerFromUi(level);
    }
    this.mobileUi.closePanel();
  }
}
