import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { TranslateModule } from '@ngx-translate/core';
import { PublicProjectCard } from './public-project-card.util';
import { openPublicProjectDetail } from './public-project-detail.component';
import { PublicProjectHexComponent } from './public-project-hex.component';
import { PublicProjectThumbnailComponent } from './public-project-thumbnail.component';

/** Large card of a featured project: question, headline number, bright spot and links. */
@Component({
  selector: 'app-public-project-story-card',
  imports: [RouterLink, MatIconModule, TranslateModule, PublicProjectHexComponent, PublicProjectThumbnailComponent],
  templateUrl: './public-project-story-card.component.html',
  host: { class: 'block h-full' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicProjectStoryCardComponent {
  readonly card = input.required<PublicProjectCard>();
  /** Heading level of the question, so the card fits the page's outline. */
  readonly headingLevel = input<2 | 3>(3);

  private dialog = inject(MatDialog);

  /** The detail panel lists the variants. */
  showVariants(): void {
    openPublicProjectDetail(this.dialog, this.card());
  }
}
