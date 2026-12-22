import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MAT_DIALOG_DATA, MatDialog, MatDialogClose, MatDialogConfig, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { TranslateModule } from '@ngx-translate/core';
import { PublicProjectCard } from './public-project-card.util';
import { PublicProjectHexComponent } from './public-project-hex.component';
import { PublicProjectThumbnailComponent } from './public-project-thumbnail.component';

/** Side panel on the right, full height; full width on small screens. */
const DETAIL_PANEL_CONFIG: MatDialogConfig = {
  position: { top: '0', right: '0' },
  width: 'min(560px, 100vw)',
  maxWidth: '100vw',
  height: '100dvh',
  maxHeight: '100dvh',
  panelClass: 'public-project-detail-panel',
  autoFocus: 'dialog',
};

/** Opens the detail panel of a catalog card. */
export function openPublicProjectDetail(
  dialog: MatDialog,
  card: PublicProjectCard
): MatDialogRef<PublicProjectDetailComponent> {
  return dialog.open(PublicProjectDetailComponent, {
    ...DETAIL_PANEL_CONFIG,
    data: card,
    ariaLabel: card.project.question || card.project.display_name,
  });
}

/** Everything about one public project: its story, "show on map" and the links to open it. */
@Component({
  selector: 'app-public-project-detail',
  imports: [RouterLink, MatIconModule, MatDialogClose, TranslateModule, PublicProjectHexComponent, PublicProjectThumbnailComponent],
  templateUrl: './public-project-detail.component.html',
  styleUrl: './public-project-detail.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicProjectDetailComponent {
  protected readonly card = inject<PublicProjectCard>(MAT_DIALOG_DATA);
}
