import { ChangeDetectionStrategy, Component, booleanAttribute, computed, inject, input } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { MobilePanel, MobileUiService } from '../../../services/mobile-ui.service';
import { ProjectNavigationService } from '../../../services/project-navigation.service';
import { MobileLayerPanelComponent } from './mobile-layer-panel.component';
import { MobileLegendPanelComponent } from './mobile-legend-panel.component';
import { MobileMenuPanelComponent } from './mobile-menu-panel.component';
import { MobilePanelShellComponent } from './mobile-panel-shell.component';
import { MobileProjectPanelComponent } from './mobile-project-panel.component';
import { MobileSettingsPanelComponent } from './mobile-settings-panel.component';

/** Shows the open mobile panel. The search is part of the header instead. */
@Component({
  selector: 'app-mobile-panels',
  imports: [
    TranslateModule,
    MobileLayerPanelComponent,
    MobileLegendPanelComponent,
    MobileMenuPanelComponent,
    MobilePanelShellComponent,
    MobileProjectPanelComponent,
    MobileSettingsPanelComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (titleKey(); as key) {
      <!-- The map stays bright while its settings change, so the effect is visible. -->
      <app-mobile-panel-shell
        [heading]="key | translate"
        [dimmed]="mobileUi.panel() !== 'settings'"
        (closed)="mobileUi.closePanel()">
        @switch (mobileUi.panel()) {
          @case ('settings') { <app-mobile-settings-panel /> }
          @case ('project') { <app-mobile-project-panel /> }
          @case ('layer') { <app-mobile-layer-panel /> }
          @case ('legend') { <app-mobile-legend-panel /> }
          @case ('menu') { <app-mobile-menu-panel [showTour]="!inOverview()" /> }
        }
      </app-mobile-panel-shell>
    }
  `,
})
export class MobilePanelsComponent {
  /** Shown over the project overview, where there is no map. */
  readonly inOverview = input(false, { transform: booleanAttribute });
  protected readonly mobileUi = inject(MobileUiService);
  private readonly hasGroup = inject(ProjectNavigationService).hasGroup;

  protected readonly titleKey = computed(() => {
    const panel = this.mobileUi.panel();
    if (!panel || panel === 'search') {
      return null;
    }
    const titles: Record<Exclude<MobilePanel, 'search'>, string> = {
      settings: 'mobile.settings.title',
      project: this.hasGroup() ? 'mobile.project.title' : 'mobile.project.titleSingle',
      layer: 'mobile.layer.title',
      legend: 'mobile.legend.title',
      menu: 'mobile.menu.title',
    };
    return titles[panel];
  });
}
