import { Component, computed, inject, input, output } from '@angular/core';
import { tripLine } from '../core/format';
import { SessionService } from '../core/session';
import { IconName, UiHeaderBand } from '../core/ui';

/**
 * The header band on every trip screen: the trip line ("SOUTHERN PINES · OCT 8–12", a plain
 * label) over the screen's title. An optional pill sits at the right (Alert, for organizers on
 * Home). `label` replaces the trip line where a screen needs its own ("Round 4 · Mon, Oct 12" on
 * the scorecard). Another trip is opened from Profile.
 */
@Component({
  selector: 'app-trip-header',
  imports: [UiHeaderBand],
  host: { style: 'display: contents' },
  template: `
    <ui-header-band
      [label]="label() ?? line()"
      [title]="title()"
      [action]="action()"
      [actionIcon]="actionIcon()"
      [titleTap]="titleTap()"
      (acted)="acted.emit()"
      (titleTapped)="titleTapped.emit()"
    />
  `,
})
export class TripHeader {
  readonly title = input.required<string>();
  readonly label = input<string>();
  readonly action = input<string>();
  readonly actionIcon = input<IconName>();
  readonly titleTap = input(false);
  readonly acted = output<void>();
  readonly titleTapped = output<void>();

  private readonly session = inject(SessionService).session;

  protected readonly line = computed(() => {
    const trip = this.session()?.trip;
    return trip ? tripLine(trip) : '';
  });
}
