import { Component, computed, input, model } from '@angular/core';
import { holeCard } from '../core/hole-card';
import { UiHoleCard, UiSheet } from '../core/ui';
import { RoundResult } from '../scoring';

/**
 * The group's hole-by-hole card in a sheet, opened by tapping a player's row on a board (the
 * players' Board and the spectator page). The tapped player's column is tinted.
 */
@Component({
  selector: 'app-hole-card-sheet',
  imports: [UiHoleCard, UiSheet],
  host: { style: 'display: contents' },
  template: `
    <ui-sheet [(open)]="open" [label]="title()">
      <h2>{{ title() }}</h2>
      @if (card(); as c) {
        <ui-hole-card [players]="names()" [rows]="c.rows" [highlight]="highlight()" />
      }
    </ui-sheet>
  `,
})
export class HoleCardSheet {
  readonly open = model(false);
  readonly round = input<RoundResult | null>(null);
  /** "Round 4 · Champion" */
  readonly title = input.required<string>();
  /** The player whose row was tapped. */
  readonly player = input<string | null>(null);

  protected readonly card = computed(() => {
    const round = this.round();
    return round ? holeCard(round) : null;
  });
  protected readonly names = computed(() => this.card()?.players.map((p) => p.name) ?? []);
  protected readonly highlight = computed(() => {
    const index = this.card()?.players.findIndex((p) => p.id === this.player()) ?? -1;
    return index < 0 ? null : index;
  });
}
