import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { TranslateModule } from '@ngx-translate/core';
import { MobileUiService } from '../../../services/mobile-ui.service';
import { ShareAccessService } from '../../../services/share-access.service';

/** Buttons at the top right of the mobile map. */
@Component({
  selector: 'app-mobile-map-controls',
  imports: [MatIcon, TranslateModule],
  templateUrl: './mobile-map-controls.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './mobile-map-controls.component.css',
})
export class MobileMapControlsComponent {
  protected readonly mobileUi = inject(MobileUiService);
  /** Hidden when a share disables `stats`. */
  protected readonly showStats = inject(ShareAccessService).canUseStats;
}
