import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconName, UiIcon } from './icon';
import { UiLiveDot } from './feedback';

export interface Tab {
  key: string;
  label: string;
  icon: IconName;
  link: string | readonly unknown[];
  /** Your round is being played: the pill is filled and the red dot pulses. */
  live?: boolean;
  /** A letter in a circle instead of the icon: Profile shows your initial. */
  initial?: string;
}

/**
 * The docked bottom bar: up to five tabs, icon over label. The active tab's icon sits on a tinted
 * pill and its label is bold. The frame decides which tab is active (a sub-page keeps its tab lit).
 */
@Component({
  selector: 'ui-tab-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, UiIcon, UiLiveDot],
  template: `
    <nav [attr.aria-label]="label()">
      @for (tab of tabs(); track tab.key) {
        <a
          [routerLink]="tab.link"
          [class.on]="tab.key === active()"
          [class.live]="tab.live"
          [attr.aria-current]="tab.key === active() ? 'page' : null"
        >
          <span class="pill">
            @if (tab.initial) {
              <span class="initial" aria-hidden="true">{{ tab.initial }}</span>
            } @else {
              <ui-icon [name]="tab.icon" />
            }
            @if (tab.live) {
              <ui-live-dot />
            }
          </span>
          <span class="name">{{ tab.label }}</span>
        </a>
      }
    </nav>
  `,
  styles: `
    :host {
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 30;
      background: var(--card);
      border-top: 1px solid var(--line);
      padding-bottom: env(safe-area-inset-bottom);
    }
    /* The app's own bar stays put while the screen above it slides or fades (one per page). */
    :host(.app) {
      view-transition-name: tab-bar;
    }
    nav {
      display: flex;
      max-width: var(--column);
      height: var(--tab-bar);
      margin: 0 auto;
    }
    a {
      flex: 1 1 0;
      min-width: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      color: var(--muted);
      font-size: 12px;
      text-decoration: none;
      touch-action: manipulation;
    }
    .pill {
      position: relative;
      display: grid;
      place-items: center;
      width: 60px;
      height: 32px;
      border-radius: var(--radius-pill);
    }
    a.on {
      color: var(--accent);
      font-weight: 700;
    }
    a.on .pill,
    a.live .pill {
      background: var(--tab-on);
    }
    /* The letter in the card colour on a filled circle. */
    .initial {
      display: grid;
      place-items: center;
      width: 24px;
      height: 24px;
      border-radius: 50%;
      background: var(--muted);
      color: var(--card);
      font: 700 13px/1 var(--font-heading);
    }
    a.on .initial {
      background: var(--accent);
    }
    ui-live-dot {
      position: absolute;
      top: 4px;
      right: 12px;
    }
    @media (max-width: 360px) {
      .pill {
        width: 52px;
      }
    }
  `,
})
export class UiTabBar {
  readonly tabs = input.required<Tab[]>();
  readonly active = input<string | null>(null);
  readonly label = input('Main');
}
