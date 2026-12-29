import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { TranslateModule } from '@ngx-translate/core';

/** Explains the transport modes, the routing and the two ratings (content of an info dialog). */
@Component({
  selector: 'app-mobility-info',
  imports: [MatIcon, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './mobility-info.component.html',
})
export class MobilityInfoComponent {}
