import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth';
import { daysUntil, formatShortRange } from '../core/format';
import { MyTrip, SessionService } from '../core/session';
import {
  TripStage,
  UiBadge,
  UiButton,
  UiCard,
  UiField,
  UiIndexSheet,
  UiListRow,
  UiLogo,
  UiSection,
  UiSheet,
  UiSkeleton,
} from '../core/ui';

const STAGE: Record<MyTrip['stage'], TripStage> = {
  draft: 'draft',
  upcoming: 'upcoming',
  in_progress: 'in-progress',
  final: 'final',
};

/**
 * Profile, the fifth tab: your trips (the next one big, with its countdown and Open trip; then
 * Upcoming and Past), then Your golf (name, handicap index, email). Opening a trip makes it the
 * current trip, which the other four tabs follow. The header is the teed lockup alone. Trip
 * creators get "+ New trip" floating above the tab bar; the app admin also gets Trip creators.
 * Someone on no trip sees this screen alone, with no tab bar.
 */
@Component({
  selector: 'app-profile',
  imports: [
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiField,
    UiIndexSheet,
    UiListRow,
    UiLogo,
    UiSection,
    UiSheet,
    UiSkeleton,
  ],
  template: `
    <header class="band">
      <div class="inner">
        <h1><ui-logo tone="band" [size]="30" /></h1>
      </div>
    </header>
    <main class="content" [class.floating]="me()?.is_trip_creator">
      @if (error(); as text) {
        <p class="error-text" role="alert">{{ text }}</p>
      }

      <ui-section title="Trips" aria-label="Trips">
        <ui-card>
          @if (loading() && !trips().length) {
            <div class="next"><ui-skeleton shape="block" height="120px" /></div>
          } @else if (next(); as t) {
            <div class="next">
              <div class="next-top">
                <div class="next-text">
                  <p class="eyebrow">
                    Next
                    @if (t.stage === 'draft') {
                      <ui-badge stage="draft" />
                    }
                  </p>
                  <h2>{{ t.name }}</h2>
                  <p class="facts">{{ facts(t) }}</p>
                </div>
                @if (t.stage !== 'in_progress') {
                  <div class="count">
                    <span class="days">{{ days(t) }}</span>
                    <span class="unit">{{ days(t) === 1 ? 'day' : 'days' }}</span>
                  </div>
                }
              </div>
              @if (t.id !== currentId()) {
                <button ui-button type="button" (click)="open(t)">Open trip</button>
              } @else {
                <a ui-button routerLink="/home">Open trip</a>
              }
            </div>
          } @else {
            <div class="next">
              <h2>No trips yet</h2>
              <p class="facts">
                {{
                  me()?.is_trip_creator
                    ? 'Start one and invite your group.'
                    : 'When an organizer adds you, the trip shows up here.'
                }}
              </p>
            </div>
          }
          @if (upcoming().length) {
            <p class="group">Upcoming</p>
            @for (t of upcoming(); track t.id) {
              <button
                ui-list-row
                type="button"
                [title]="t.name"
                [detail]="facts(t)"
                chevron
                (click)="open(t)"
              >
                @if (t.stage === 'draft') {
                  <ui-badge stage="draft" />
                }
              </button>
            }
          }
          @if (past().length) {
            <p class="group">Past</p>
            @for (t of past(); track t.id) {
              <button
                ui-list-row
                type="button"
                [title]="t.name"
                [detail]="pastDetail(t)"
                chevron
                (click)="open(t)"
              >
                <ui-badge [stage]="stage(t)" />
              </button>
            }
          }
        </ui-card>
      </ui-section>

      @if (me(); as m) {
        <ui-section title="Your golf" aria-label="Your golf">
          <ui-card>
            <button
              ui-list-row
              type="button"
              title="Name"
              [value]="m.display_name || null"
              chevron
              (click)="startName()"
            >
              @if (!m.display_name) {
                <span class="warn-text">Add</span>
              }
            </button>
            <button
              ui-list-row
              type="button"
              title="Handicap index"
              [value]="m.handicap_index === null ? null : m.handicap_index.toFixed(1)"
              chevron
              (click)="editingIndex.set(true)"
            >
              @if (m.handicap_index === null) {
                <span class="warn-text">Add</span>
              }
            </button>
            <ui-list-row title="Email" [value]="m.email" />
          </ui-card>
        </ui-section>

        @if (m.is_admin || m.is_trip_creator) {
          <ui-card aria-label="Organizing">
            @if (m.is_admin) {
              <a ui-list-row routerLink="/profile/creators" title="Trip creators" chevron></a>
            }
            @if (m.is_trip_creator) {
              <a ui-list-row routerLink="/courses" title="Course library" chevron></a>
            }
          </ui-card>
        }
      }

      <button ui-button variant="text" type="button" class="center" (click)="signOut()">
        Sign out
      </button>
    </main>

    @if (me()?.is_trip_creator) {
      <a class="fab" [class.over-tabs]="hasTrips()" routerLink="/profile/new-trip">+ New trip</a>
    }

    <ui-sheet [(open)]="editingName" label="Your name">
      <h2>Your name</h2>
      <form class="stack" (submit)="$event.preventDefault(); saveName()">
        <ui-field label="Name">
          <input
            name="display-name"
            autocomplete="name"
            [value]="name()"
            (input)="name.set(text($event))"
          />
        </ui-field>
        @if (nameError(); as text) {
          <p class="error-text" role="alert">{{ text }}</p>
        }
        <button ui-button type="submit" [busy]="saving()" [disabled]="!name().trim()">
          {{ saving() ? 'Saving…' : 'Save' }}
        </button>
      </form>
    </ui-sheet>

    <ui-index-sheet
      [(open)]="editingIndex"
      [value]="me()?.handicap_index ?? null"
      allowClear
      [busy]="saving()"
      [error]="indexError()"
      (saved)="saveIndex($event)"
    />
  `,
  styles: `
    .band {
      background: var(--band);
      color: var(--on-band);
    }
    .band {
      padding-top: calc(env(safe-area-inset-top) + 8px);
    }
    .band .inner {
      display: flex;
      align-items: center;
      max-width: var(--column);
      margin: 0 auto;
      padding: var(--s3) var(--s4) var(--s4);
    }
    .band h1 {
      display: flex;
      line-height: 1;
    }
    .floating {
      padding-bottom: 104px;
    }
    .next {
      display: flex;
      flex-direction: column;
      gap: var(--s3);
      padding: var(--s1) var(--s4) var(--s4);
    }
    .next-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: var(--s3);
    }
    .next-text {
      min-width: 0;
    }
    .eyebrow,
    .group {
      display: flex;
      align-items: center;
      gap: var(--s2);
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.5px;
      text-transform: uppercase;
      color: var(--muted);
    }
    .group {
      padding: var(--s3) var(--s4) var(--s1);
      border-top: 1px solid var(--line);
    }
    .next h2 {
      font-size: 24px;
    }
    .facts {
      font-size: 15px;
      font-weight: 500;
      color: var(--ink-2);
    }
    .count {
      flex: none;
      text-align: right;
    }
    .days {
      display: block;
      font: 700 40px/1 var(--font-heading);
    }
    .unit {
      font-size: 13px;
      color: var(--muted);
    }
    .fab {
      position: fixed;
      left: 50%;
      bottom: calc(var(--s5) + env(safe-area-inset-bottom));
      transition: none;
      z-index: 30;
      transform: translateX(-50%);
      display: inline-flex;
      align-items: center;
      height: 52px;
      padding: 0 26px;
      border-radius: var(--radius-pill);
      background: var(--fill);
      color: var(--on-fill);
      box-shadow: var(--shadow-raised);
      font-size: 17px;
      font-weight: 700;
      text-decoration: none;
      white-space: nowrap;
    }
    /* Floats above the docked tab bar. */
    .fab.over-tabs {
      bottom: calc(var(--tab-bar) + var(--s4) + env(safe-area-inset-bottom));
    }
  `,
})
export class Profile {
  private readonly auth = inject(AuthService);
  private readonly sessions = inject(SessionService);
  private readonly router = inject(Router);

  protected readonly me = this.auth.me;
  protected readonly trips = this.sessions.trips;
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly next = computed(() => this.trips().find((t) => t.bucket === 'next') ?? null);
  protected readonly upcoming = computed(() => this.trips().filter((t) => t.bucket === 'upcoming'));
  protected readonly past = computed(() => this.trips().filter((t) => t.bucket === 'past'));

  protected readonly hasTrips = this.sessions.hasTrips;
  protected readonly currentId = computed(() => this.sessions.session()?.trip.id ?? null);

  protected readonly editingName = signal(false);
  protected readonly name = signal('');
  protected readonly nameError = signal<string | null>(null);
  protected readonly editingIndex = signal(false);
  protected readonly saving = signal(false);
  protected readonly indexError = signal<string | null>(null);

  constructor() {
    // Fresh trips, and a current trip for the other tabs if there wasn't one (a first trip added).
    void this.sessions
      .loadTrips()
      .then(() => (this.sessions.session() ? true : this.sessions.openCurrent()))
      .finally(() => this.loading.set(false));
  }

  protected text(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected startName(): void {
    this.name.set(this.me()?.display_name ?? '');
    this.nameError.set(null);
    this.editingName.set(true);
  }

  protected async saveName(): Promise<void> {
    const me = this.me();
    const name = this.name().trim();
    if (!me || !name || this.saving()) return;
    this.saving.set(true);
    this.nameError.set(null);
    const ok = await this.auth.saveProfile({
      display_name: name,
      handicap_index: me.handicap_index,
    });
    this.saving.set(false);
    if (ok) this.editingName.set(false);
    else this.nameError.set("That didn't save. Check your signal and try again.");
  }

  protected stage(trip: MyTrip): TripStage {
    return STAGE[trip.stage];
  }

  protected days(trip: MyTrip): number {
    return daysUntil(trip.start_date);
  }

  /** "Jan 14–17 · 4 players" */
  protected facts(trip: MyTrip): string {
    return `${formatShortRange(trip.start_date, trip.end_date)} · ${trip.player_count} ${
      trip.player_count === 1 ? 'player' : 'players'
    }`;
  }

  /** "Oct 8–12 · 1st · $190" once the finish and winnings are known; until then the dates. */
  protected pastDetail(trip: MyTrip): string {
    return [
      formatShortRange(trip.start_date, trip.end_date),
      trip.finish,
      trip.winnings == null ? null : `$${trip.winnings}`,
    ]
      .filter(Boolean)
      .join(' · ');
  }

  /** Opens a trip at its Home and makes it the current trip on this phone. */
  protected async open(trip: MyTrip): Promise<void> {
    this.error.set(null);
    if (await this.sessions.pick(trip.id)) await this.router.navigateByUrl('/home');
    else this.error.set("Couldn't open that trip. Check your signal and try again.");
  }

  protected async saveIndex(index: number | null): Promise<void> {
    const me = this.me();
    if (!me) return;
    this.saving.set(true);
    this.indexError.set(null);
    const ok = await this.auth.saveProfile({
      display_name: me.display_name,
      handicap_index: index,
    });
    this.saving.set(false);
    if (ok) this.editingIndex.set(false);
    else this.indexError.set("That didn't save. Check your signal and try again.");
  }

  protected async signOut(): Promise<void> {
    await this.auth.signOut();
    await this.router.navigateByUrl('/login');
  }
}
