import { Component, computed, effect, inject, signal } from '@angular/core';
import { formatName } from '../core/format';
import { RoundView, RoundsService } from '../core/rounds';
import { SessionService } from '../core/session';
import {
  Choice,
  UiBadge,
  UiBoard,
  UiButton,
  UiCard,
  UiChoicePills,
  UiConfirmSheet,
  UiGameCard,
  UiListRow,
  UiSection,
  UiSkeleton,
} from '../core/ui';
import {
  BoardTable,
  SettleUp,
  matchCards,
  pointValueText,
  roundBoard,
  roundNets,
  settleUp,
  tripBoard,
  tripNets,
} from '../scoring';
import { HoleCardSheet } from './hole-card-sheet';
import { TripHeader } from './trip-header';

/** Which board is on show: a round's id, or the whole trip. */
type Shown = string | 'trip';

/** The round a board opens on: the one in play, else the last with a score, else the first. */
export function boardToOpen(rounds: RoundView[]): Shown {
  const started = rounds.filter((r) => r.result.state !== 'scheduled');
  return (
    rounds.find((r) => r.result.state === 'live' || r.result.state === 'complete')?.row.id ??
    started.at(-1)?.row.id ??
    rounds[0]?.row.id ??
    'trip'
  );
}

/** "Settle up" for a round or the trip, worded for whoever is looking. */
export function settleFor(
  nets: Record<string, number> | null,
  rounds: RoundView[],
  me: string | null,
): SettleUp | null {
  if (!nets) return null;
  const names: Record<string, string> = {};
  for (const r of rounds) for (const p of r.result.players) names[p.id] = p.name;
  return settleUp(nets, names, me);
}

/**
 * Leaderboards: each round (gross, net, to par, thru, and a column per game) and the trip, live.
 * Under a board, "Settle up": who is up and down, and the fewest payments that square it.
 */
@Component({
  selector: 'app-board',
  imports: [
    HoleCardSheet,
    TripHeader,
    UiBadge,
    UiBoard,
    UiButton,
    UiCard,
    UiChoicePills,
    UiConfirmSheet,
    UiGameCard,
    UiListRow,
    UiSection,
    UiSkeleton,
  ],
  template: `
    <app-trip-header title="Leaderboard" />
    <main class="content">
      @if (views().length) {
        <ui-choice-pills
          label="Board"
          [options]="choices()"
          [value]="shown()"
          (valueChange)="picked.set($event)"
        />

        @if (round(); as r) {
          @if (r.result.state === 'complete') {
            @if (sessions.canManage()) {
              <ui-section title="All scores are in" aria-label="Finalize">
                <ui-card pad>
                  <p class="detail">Check it, then make it official</p>
                  <button ui-button type="button" [busy]="finalizing()" (click)="finalize(r)">
                    {{ finalizing() ? 'Finalizing…' : 'Finalize' }}
                  </button>
                  @if (error(); as text) {
                    <p class="error-text" role="alert">{{ text }}</p>
                  }
                </ui-card>
              </ui-section>
            } @else {
              <ui-badge stage="complete" class="status" />
            }
          }
          <ui-board
            [title]="title(r)"
            [columns]="table().columns"
            [valueColumn]="table().valueColumn"
            [rows]="table().rows"
            [live]="r.result.state === 'live'"
            tappable
            (rowTapped)="openCard(r, $event)"
          />
          <app-hole-card-sheet
            [(open)]="cardOpen"
            [round]="r.result"
            [title]="'Round ' + r.row.round_number + ' · ' + title(r)"
            [player]="cardFor()"
          />
          @for (match of matches(); track match.title) {
            <ui-game-card [title]="match.title" [note]="match.note" [rows]="match.rows" />
          }
        } @else {
          <ui-board
            title="Trip"
            [columns]="table().columns"
            [valueColumn]="table().valueColumn"
            [rows]="table().rows"
          />
        }

        @if (settle(); as s) {
          <ui-section title="Settle up" [note]="settleNote()" aria-label="Settle up">
            <ui-card>
              @for (line of s.nets; track line.name) {
                <ui-list-row [title]="line.name" [value]="line.text" />
              }
              @for (payment of s.payments; track payment) {
                <ui-list-row [title]="payment" />
              }
              @if (!s.payments.length) {
                <ui-list-row title="All square" />
              }
            </ui-card>
          </ui-section>
        }

        @if (round(); as r) {
          @if (r.result.state === 'final' && sessions.canManage()) {
            <button
              ui-button
              type="button"
              variant="text"
              class="center"
              (click)="reopening.set(true)"
            >
              Reopen round
            </button>
            @if (error(); as text) {
              <p class="error-text" role="alert">{{ text }}</p>
            }
            <ui-confirm-sheet
              [(open)]="reopening"
              [title]="'Reopen Round ' + r.row.round_number + '?'"
              line="Scores can be changed until it's finalized again."
              action="Reopen round"
              tone="normal"
              [busy]="finalizing()"
              (confirmed)="reopen(r)"
            />
          }
        }
      } @else if (loading()) {
        <ui-skeleton shape="block" height="260px" />
      } @else {
        <ui-card pad><p>No rounds yet.</p></ui-card>
      }
    </main>
  `,
  styles: `
    .status {
      align-self: flex-start;
    }
  `,
})
export class Board {
  protected readonly sessions = inject(SessionService);
  private readonly rounds = inject(RoundsService);
  protected readonly session = this.sessions.session;

  protected readonly picked = signal<Shown | null>(null);
  protected readonly loading = signal(true);
  protected readonly finalizing = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly reopening = signal(false);
  /** The hole-by-hole card, and whose row opened it. */
  protected readonly cardOpen = signal(false);
  protected readonly cardFor = signal<string | null>(null);

  protected readonly views = computed(() => this.rounds.for(this.session()?.trip.id));
  protected readonly shown = computed<Shown>(() => {
    const picked = this.picked();
    const views = this.views();
    return picked && (picked === 'trip' || views.some((r) => r.row.id === picked))
      ? picked
      : boardToOpen(views);
  });
  protected readonly round = computed(
    () => this.views().find((r) => r.row.id === this.shown()) ?? null,
  );

  protected readonly choices = computed<Choice<Shown>[]>(() => [
    ...this.views().map((r) => ({
      value: r.row.id,
      label: `R${r.row.round_number}${r.result.state === 'live' ? ' · Live' : ''}`,
    })),
    { value: 'trip', label: 'Trip' },
  ]);

  private readonly me = computed(() => this.session()?.player.id ?? null);

  protected readonly table = computed<BoardTable>(() => {
    const round = this.round();
    return round
      ? roundBoard(round.result, this.me())
      : tripBoard(
          this.views().map((r) => r.result),
          this.me(),
        );
  });

  protected readonly settle = computed<SettleUp | null>(() => {
    const round = this.round();
    const nets = round ? roundNets(round.result) : tripNets(this.views().map((r) => r.result));
    return settleFor(nets, this.views(), this.me());
  });

  /** A match game's bets: "Front · Fritz 2 & 1", "Front press · AS", "Back · Halved". */
  protected readonly matches = computed(() => {
    const round = this.round();
    if (!round) return [];
    return matchCards(round.result).map((m) => {
      const thru = round.result.games.find((g) => g.key === m.key)?.holesCounted ?? 0;
      return {
        title: formatName(m.key),
        note: round.result.state === 'final' ? 'Final' : `Thru ${thru}`,
        rows: m.rows,
      };
    });
  });

  /** "If it ended now · 50¢ a point" until the round is final; then "Final · 50¢ a point". */
  protected readonly settleNote = computed(() => {
    const round = this.round();
    if (!round) {
      const open = this.views().some(
        (r) => r.result.state === 'live' || r.result.state === 'complete',
      );
      return open ? 'If it ended now' : '';
    }
    const cents = round.result.games.find((g) => g.settle)?.settle?.pointValueCents;
    return [
      round.result.state === 'final' ? 'Final' : 'If it ended now',
      cents ? `${pointValueText(cents)} a point` : '',
    ]
      .filter(Boolean)
      .join(' · ');
  });

  constructor() {
    effect(() => {
      const tripId = this.session()?.trip.id;
      if (!tripId) return;
      if (this.rounds.tripId() === tripId) this.loading.set(false);
      else void this.rounds.load(tripId).finally(() => this.loading.set(false));
    });
  }

  /** "Palmer · net stroke play" */
  protected title(r: RoundView): string {
    return r.row.courses?.short_name || r.row.courses?.name || `Round ${r.row.round_number}`;
  }

  protected async finalize(r: RoundView): Promise<void> {
    if (this.finalizing()) return;
    this.finalizing.set(true);
    this.error.set(null);
    const done = await this.rounds.finalize(r.row.id);
    if (!done) this.error.set("Couldn't finalize the round. Check your signal and try again.");
    this.finalizing.set(false);
  }

  /** A player's row on the round's board: the group's card, hole by hole. */
  protected openCard(r: RoundView, row: number): void {
    const name = this.table().rows[row]?.name;
    this.cardFor.set(r.result.players.find((p) => p.name === name)?.id ?? null);
    this.cardOpen.set(true);
  }

  /** Sets a final round back to live so a score can be corrected. */
  protected async reopen(r: RoundView): Promise<void> {
    if (this.finalizing()) return;
    this.finalizing.set(true);
    this.error.set(null);
    const done = await this.rounds.reopen(r.row.id);
    if (!done) this.error.set("Couldn't reopen the round. Check your signal and try again.");
    this.finalizing.set(false);
    this.reopening.set(false);
  }
}
