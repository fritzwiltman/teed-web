import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, booleanAttribute, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { UiIcon } from './icon';

/**
 * A card. Rows (ui-list-row, ui-section-head) run edge to edge; add `pad` for a card that is one
 * block of content. Give `link` and the whole card is a link.
 */
@Component({
  selector: 'ui-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, NgTemplateOutlet],
  host: { '[class.pad]': 'pad()' },
  template: `
    <ng-template #body><ng-content /></ng-template>
    @if (link(); as to) {
      <a class="all" [routerLink]="to"><ng-container *ngTemplateOutlet="body" /></a>
    } @else {
      <ng-container *ngTemplateOutlet="body" />
    }
  `,
  styles: `
    :host {
      display: block;
      background: var(--card);
      border-radius: var(--radius-card);
      box-shadow: var(--shadow-card);
      overflow: hidden;
    }
    :host(.pad),
    :host(.pad) .all {
      display: flex;
      flex-direction: column;
      gap: var(--s3);
    }
    :host(.pad) {
      padding: var(--s4);
    }
    .all {
      display: block;
      color: inherit;
      text-decoration: none;
    }
  `,
})
export class UiCard {
  readonly pad = input(false, { transform: booleanAttribute });
  readonly link = input<string | readonly unknown[]>();
}

/**
 * A section's heading, which sits ABOVE its card: the title in the heading font (24 px bold), an
 * optional muted note at the right, and an optional chevron. Something small that belongs to the
 * title (the amber "!") goes inside with the `lead` attribute; an action at the right with
 * `action`. Cards hold content only: never put this inside a ui-card.
 *
 * Usually written for you by ui-section, which also spaces it from its card.
 */
@Component({
  selector: 'ui-section-head',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiIcon],
  template: `
    <h2><ng-content select="[lead]" />{{ title() }}</h2>
    @if (note()) {
      <span class="note">{{ note() }}</span>
    }
    @if (chevron()) {
      <ui-icon name="chevron-right" />
    }
    <ng-content select="[action]" />
  `,
  styles: `
    :host {
      display: flex;
      align-items: baseline;
      gap: var(--s3);
      padding: 0 var(--s1);
    }
    h2 {
      flex: 1;
      min-width: 0;
      display: flex;
      align-items: center;
      gap: var(--s2);
      font-size: 24px;
      letter-spacing: -0.3px;
    }
    .note {
      flex: none;
      white-space: nowrap;
      font-size: 14px;
      font-weight: 500;
      color: var(--muted);
    }
    ui-icon {
      align-self: center;
      color: var(--muted);
      width: 20px;
      height: 20px;
    }
  `,
})
export class UiSectionHead {
  readonly title = input.required<string>();
  readonly note = input<string>();
  readonly chevron = input(false, { transform: booleanAttribute });
}

/**
 * A section of a page: its heading (ui-section-head) above, then whatever goes in it (a card,
 * a board, a few rows of buttons), 10 px apart. Pages stack sections 28 px apart.
 *
 *   <ui-section title="House rules" note="90%"><ui-card>…</ui-card></ui-section>
 *
 * Without a title it is only the spacing. `[lead]` and `[action]` children go to the heading.
 * `editable` (organizers, with no edit mode): the heading becomes a button with a chevron that
 * emits `opened`, and the page opens that section's sheet.
 */
@Component({
  selector: 'ui-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiSectionHead],
  template: `
    @if (title() && editable()) {
      <button type="button" class="open" (click)="opened.emit()">
        <ui-section-head [title]="title()!" [note]="note()" chevron>
          <ng-container ngProjectAs="[lead]"><ng-content select="[lead]" /></ng-container>
        </ui-section-head>
      </button>
    } @else if (title()) {
      <ui-section-head [title]="title()!" [note]="note()">
        <ng-container ngProjectAs="[lead]"><ng-content select="[lead]" /></ng-container>
        <ng-container ngProjectAs="[action]"><ng-content select="[action]" /></ng-container>
      </ui-section-head>
    }
    <ng-content />
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 10px;
      min-width: 0;
    }
    .open {
      display: block;
      width: 100%;
      min-height: var(--tap);
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
  `,
})
export class UiSection {
  readonly title = input<string>();
  readonly note = input<string>();
  readonly editable = input(false, { transform: booleanAttribute });
  readonly opened = output<void>();
}
