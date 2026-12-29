import { MatDialog } from '@angular/material/dialog';
import type { ProjectDataInfoDialogData } from './project-data-info-dialog.component';

/** Opens the information about the project's data (loaded on demand). */
export async function openProjectDataInfoDialog(dialog: MatDialog, licenseInfo?: string | null): Promise<void> {
  const { ProjectDataInfoDialogComponent } = await import('./project-data-info-dialog.component');
  dialog.open<InstanceType<typeof ProjectDataInfoDialogComponent>, ProjectDataInfoDialogData>(
    ProjectDataInfoDialogComponent,
    { data: { licenseInfo: licenseInfo?.trim() || null } }
  );
}
