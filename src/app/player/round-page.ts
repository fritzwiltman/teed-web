import { NgTemplateOutlet, Location } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { COURSE_RETURN } from '../admin/course-edit';
import {
  AdminData,
  AdminError,
  CourseChoice,
  NASSAU_DEFAULT,
  NassauFields,
  RosterPlayer,
  RoundSetupFields,
} from '../admin/data';
import { formatDay, formatName, formatTime, localDate } from '../core/format';
import { RoundsService } from '../core/rounds';
import { SessionService } from '../core/session';
import {
  BoardRow,
  Choice,
  PickerOption,
  UiBoard,
  UiButton,
  UiCard,
  UiCheckbox,
  UiConfirmSheet,
  UiField,
  UiHeaderBand,
  UiIndexSheet,
  UiListRow,
  UiPickerSheet,
  UiSection,
  UiSegmented,
  UiSkeleton,
  UiSwitch,
  UiTeesChip,
  teeDetail,
} from '../core/ui';
import { moneyText, pointValueText } from '../scoring';

const HOLES = { '18': '18 holes', front: 'Front 9', back: 'Back 9' };
const POINT_VALUES = [25, 50, 100];
const DRAFT_KEY = 'teed.round-draft';

/**
 * A round's own page. Everyone sees its setup, the strokes each player gets (laid out like GHIN)
 * and the scores so far. There is no edit mode: the organizer and co-organizers always see the
 * setup as rows they can change (course and tees open sheets; holes, day, tee time, the group with
 * each player's tees chip and the amber "!" for a missing handicap index, and the game change in
 * place), and every change saves as it is made. /trip/rounds/new is the same page for a round
 * not made yet: it is added once a course (and its tees) is picked.
 */
@Component({
  selector: 'app-round-page',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    UiBoard,
    UiButton,
    UiCard,
    UiCheckbox,
    UiConfirmSheet,
    UiField,
    UiHeaderBand,
    UiIndexSheet,
    UiListRow,
    UiPickerSheet,
    UiSection,
    UiSegmented,
    UiSkeleton,
    UiSwitch,
    UiTeesChip,
  ],
  template: `
    <ui-header-band [title]="heading()" back="/trip/courses" backLabel="Trip" />
    <main class="content">
      @if (canEdit()) {
        @if (loadingSetup()) {
          <ui-skeleton shape="block" height="320px" />
        } @else {
          <ui-section title="Round setup" aria-label="Round setup">
            <ui-card>
              <button
                ui-list-row
                type="button"
                title="Course"
                [detail]="courseName() || 'Pick a course'"
                chevron
                (click)="pickingCourse.set(true)"
              ></button>
              <button
                ui-list-row
                type="button"
                title="Tees"
                [detail]="
                  roundTeeLine() || (f().course_id ? 'Pick the tees' : 'Pick a course first')
                "
                chevron
                [disabled]="!tees().length"
                (click)="pickingTee.set(true)"
              ></button>
              <ui-list-row title="Holes">
                <ui-segmented
                  label="Holes"
                  [options]="holeChoices"
                  [value]="f().holes"
                  (valueChange)="set('holes', $event ?? '18')"
                />
              </ui-list-row>
              <div class="when pair">
                <ui-field label="Day">
                  <input
                    name="day"
                    type="date"
                    [value]="f().play_date"
                    (change)="set('play_date', text($event))"
                  />
                </ui-field>
                <ui-field label="Tee time">
                  <input
                    name="time"
                    type="time"
                    [value]="f().tee_time ?? ''"
                    (change)="set('tee_time', text($event) || null)"
                  />
                </ui-field>
              </div>
              @if (pastDay()) {
                <p class="past" role="status">
                  <span class="mark" aria-hidden="true">!</span> {{ pastDay() }} has passed
                </p>
              }
            </ui-card>
          </ui-section>

          <ui-section [title]="'Players · ' + f().player_ids.length" aria-label="Players">
            <span action class="column">Tees</span>
            <ui-card>
              @for (p of roster(); track p.id) {
                <ui-list-row
                  [title]="p.name"
                  [detail]="
                    p.handicap_index === null
                      ? 'No handicap index'
                      : p.handicap_index.toFixed(1) + ' HCI'
                  "
                >
                  @if (p.handicap_index === null) {
                    <button
                      after-title
                      type="button"
                      class="mark"
                      [attr.aria-label]="'Add ' + p.name + '’s handicap index'"
                      (click)="indexFor.set(p)"
                    >
                      !
                    </button>
                  }
                  @if (picked(p.id) && tees().length) {
                    <ui-tees-chip
                      [tees]="tees()"
                      [label]="p.name + '’s tees'"
                      [value]="teeFor(p.id)"
                      [changed]="ownTees(p.id)"
                      (valueChange)="setPlayerTee(p.id, $event)"
                    />
                  }
                  <ui-checkbox
                    [label]="p.name + ' plays'"
                    [checked]="picked(p.id)"
                    (checkedChange)="pick(p.id, $event)"
                  />
                </ui-list-row>
              }
            </ui-card>
          </ui-section>

          <ui-section title="Game" aria-label="Game">
            <ui-card>
              <label
                ui-list-row
                title="9-point game"
                [detail]="threesome() ? null : 'For a group of exactly 3'"
              >
                <ui-switch
                  label="9-point game"
                  [checked]="f().nine_point && threesome()"
                  [disabled]="!threesome()"
                  (checkedChange)="set('nine_point', $event)"
                />
              </label>
              @if (f().nine_point && threesome()) {
                <ui-list-row title="A point is worth">
                  <ui-segmented
                    label="A point is worth"
                    [options]="pointChoices"
                    [value]="f().point_value_cents"
                    (valueChange)="set('point_value_cents', $event ?? 50)"
                  />
                </ui-list-row>
              }
              <label
                ui-list-row
                title="Nassau"
                [detail]="twosome() ? null : 'For a group of exactly 2'"
              >
                <ui-switch
                  label="Nassau"
                  [checked]="!!f().nassau && twosome()"
                  [disabled]="!twosome()"
                  (checkedChange)="setNassau($event)"
                />
              </label>
              @if (twosome() && f().nassau; as n) {
                @if (customStakes()) {
                  <div class="stakes three">
                    <ui-field label="Front ($)">
                      <input
                        name="stake-front"
                        inputmode="decimal"
                        autocomplete="off"
                        [value]="stakes().front"
                        (input)="setStake('front', text($event))"
                      />
                    </ui-field>
                    <ui-field label="Back ($)">
                      <input
                        name="stake-back"
                        inputmode="decimal"
                        autocomplete="off"
                        [value]="stakes().back"
                        (input)="setStake('back', text($event))"
                      />
                    </ui-field>
                    <ui-field label="Overall ($)">
                      <input
                        name="stake-overall"
                        inputmode="decimal"
                        autocomplete="off"
                        [value]="stakes().overall"
                        (input)="setStake('overall', text($event))"
                      />
                    </ui-field>
                  </div>
                } @else {
                  <div class="stakes pair">
                    <ui-field label="Each ($)">
                      <input
                        name="stake-each"
                        inputmode="decimal"
                        autocomplete="off"
                        [value]="stakes().front"
                        (input)="setEach(text($event))"
                      />
                    </ui-field>
                    <button
                      ui-button
                      type="button"
                      variant="text"
                      class="customize"
                      (click)="customStakes.set(true)"
                    >
                      Customize
                    </button>
                  </div>
                }
                <ui-list-row title="Press when">
                  <ui-segmented
                    label="Press when"
                    [options]="pressChoices"
                    [value]="n.press_at"
                    [disabled]="scored()"
                    (valueChange)="setPress('press_at', $event ?? 'closed')"
                  />
                </ui-list-row>
                <label
                  ui-list-row
                  title="Auto press"
                  [detail]="scored() ? 'Set before the round' : null"
                >
                  <ui-switch
                    label="Auto press"
                    [checked]="n.auto_press"
                    [disabled]="scored()"
                    (checkedChange)="setPress('auto_press', $event)"
                  />
                </label>
              }
            </ui-card>
          </ui-section>

          @if (error(); as text) {
            <p class="error-text" role="alert">{{ text }}</p>
          }
          @if (view(); as v) {
            <ng-container *ngTemplateOutlet="played; context: { $implicit: v }" />
          }
          @if (id()) {
            <button
              ui-button
              type="button"
              variant="text"
              class="center"
              tone="danger"
              [disabled]="busy()"
              (click)="deleting.set(true)"
            >
              Delete round
            </button>
          }

          <ui-picker-sheet
            [(open)]="pickingCourse"
            title="Course"
            searchable
            addLabel="+ Add a course"
            [options]="courseOptions()"
            [value]="f().course_id || null"
            (picked)="setCourse($event)"
            (added)="addCourse()"
          />
          <ui-picker-sheet
            [(open)]="pickingTee"
            title="Tees"
            [options]="teeOptions()"
            [value]="f().tee_id || null"
            (picked)="setRoundTee($event)"
          />
          <ui-index-sheet
            [open]="!!indexFor()"
            (openChange)="!$event && indexFor.set(null)"
            [name]="indexFor()?.name ?? ''"
            [busy]="busy()"
            [error]="indexError()"
            (saved)="saveIndex($event)"
          />
          <ui-confirm-sheet
            [(open)]="deleting"
            [title]="'Delete Round ' + (number() ?? '') + '?'"
            line="Its scores go away for everyone. This can't be undone."
            action="Delete round"
            [busy]="busy()"
            (confirmed)="remove()"
          />
        }
      } @else if (view(); as v) {
        <ui-section title="Round setup" aria-label="Round setup">
          <ui-card>
            <ui-list-row [title]="v.row.courses?.name ?? ''" [detail]="when()" />
            <ui-list-row title="Tees" [value]="viewTees()" />
            <ui-list-row title="Holes" [value]="holes()" />
            @for (game of games(); track game.name) {
              <ui-list-row [title]="game.name" [value]="game.value" />
            }
          </ui-card>
        </ui-section>
        <ng-container *ngTemplateOutlet="played; context: { $implicit: v }" />
      } @else if (loading()) {
        <ui-skeleton shape="block" height="260px" />
      } @else {
        <ui-card pad><p>That round isn't on this trip.</p></ui-card>
      }
    </main>

    <!-- The strokes, the scores and the scorecard: everyone sees these under the setup. -->
    <ng-template #played let-v>
      <ui-board
        plain
        aria-label="Strokes"
        title="Strokes"
        [note]="rule()"
        [columns]="strokes().columns"
        [valueColumn]="strokes().columns.length - 1"
        [rows]="strokes().rows"
      />

      @if (scores().length) {
        <ui-section title="Scores" aria-label="Scores">
          <ui-card>
            @for (line of scores(); track line.name) {
              <ui-list-row [title]="line.name" [detail]="line.holes" [value]="line.gross" />
            }
          </ui-card>
        </ui-section>
      }

      <a ui-button variant="outline" routerLink="/score" [queryParams]="{ round: v.row.id }">
        Scorecard
      </a>
    </ng-template>
  `,
  styles: `
    .when {
      padding: 0 var(--s4) var(--s4);
    }
    .stakes {
      padding: 0 var(--s4) var(--s4);
    }
    .stakes.three {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: var(--s3);
    }
    .customize {
      align-self: end;
      justify-self: start;
    }
    .past {
      display: flex;
      align-items: center;
      gap: var(--s2);
      padding: 0 var(--s4) var(--s4);
      font-size: 15px;
      font-weight: 600;
    }
    .past .mark {
      cursor: default;
    }
    .column {
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 1px;
      text-transform: uppercase;
      color: var(--muted);
    }
    .mark {
      display: inline-grid;
      place-items: center;
      width: 20px;
      height: 20px;
      padding: 0;
      border: 1.5px solid var(--warn-edge);
      border-radius: 50%;
      background: var(--warn-bg);
      color: var(--warn-edge);
      font: 800 13px/1 var(--font-body);
      cursor: pointer;
    }
  `,
})
export class RoundPage {
  /** Absent on /trip/rounds/new. */
  readonly roundId = input<string>();
  /** ?course=<id>: back from adding a course, with it picked. */
  readonly course = input<string>();

  protected readonly sessions = inject(SessionService);
  private readonly live = inject(RoundsService);
  private readonly data = inject(AdminData);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly loading = signal(true);
  protected readonly tripId = computed(() => this.sessions.session()?.trip.id);
  /** The round's id: from the address, or the one just added on /trip/rounds/new. */
  protected readonly id = computed(() => this.roundId() ?? this.created());
  private readonly created = signal<string | null>(null);
  protected readonly view = computed(
    () => this.live.for(this.tripId()).find((r) => r.row.id === this.id()) ?? null,
  );
  protected readonly canEdit = computed(
    () => this.sessions.canManage() && this.sessions.session()?.trip.status !== 'final',
  );

  // ── The setup, as organizers change it ─────────────────────────────────────

  /** The setup has been loaded (once per page). */
  private readonly editing = signal(false);
  /** A change waiting to be saved, and whether a save is under way. */
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private saving = false;
  private again = false;
  private readonly location = inject(Location);
  protected readonly loadingSetup = signal(false);
  protected readonly courses = signal<CourseChoice[]>([]);
  protected readonly roster = signal<RosterPlayer[]>([]);
  protected readonly number = signal<number | null>(null);
  /** Courses this trip has played, most recent first: the course sheet lists them first. */
  private readonly recent = signal<string[]>([]);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly pickingCourse = signal(false);
  protected readonly pickingTee = signal(false);
  protected readonly deleting = signal(false);
  protected readonly indexFor = signal<RosterPlayer | null>(null);
  protected readonly indexError = signal<string | null>(null);
  /** Someone has a score in this round: auto press and when a press comes are settled. */
  protected readonly scored = signal(false);
  /** The Nassau's stakes as typed, in dollars. "Each" fills all three until Customize. */
  protected readonly stakes = signal({ front: '5', back: '5', overall: '5' });
  protected readonly customStakes = signal(false);

  protected readonly f = signal<RoundSetupFields>({
    course_id: '',
    tee_id: '',
    holes: '18',
    play_date: '',
    tee_time: null,
    player_ids: [],
    player_tees: {},
    nine_point: false,
    point_value_cents: 50,
  });

  protected readonly holeChoices: Choice<RoundSetupFields['holes']>[] = [
    { value: '18', label: '18' },
    { value: 'front', label: 'Front 9' },
    { value: 'back', label: 'Back 9' },
  ];
  protected readonly pressChoices: Choice<NassauFields['press_at']>[] = [
    { value: 'closed', label: 'Closed out' },
    { value: 'dormie', label: 'Dormie' },
  ];
  protected readonly pointChoices: Choice<number>[] = POINT_VALUES.map((cents) => ({
    value: cents,
    label: pointValueText(cents),
  }));

  protected readonly heading = computed(() => {
    if (!this.id()) return 'Add round';
    const number = this.view()?.row.round_number ?? this.number();
    return number ? `Round ${number}` : 'Round';
  });

  protected readonly tees = computed(
    () => this.courses().find((c) => c.id === this.f().course_id)?.tees ?? [],
  );
  protected readonly courseName = computed(
    () => this.courses().find((c) => c.id === this.f().course_id)?.name ?? '',
  );
  /** "Blue · 6,412 yds" */
  protected readonly roundTeeLine = computed(() => {
    const tee = this.tees().find((t) => t.id === this.f().tee_id);
    return tee ? [tee.name, teeDetail(tee)].join(' · ') : '';
  });
  protected readonly courseOptions = computed<PickerOption[]>(() => {
    const order = this.recent();
    const rank = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
    return [...this.courses()]
      .sort((a, b) => rank(a.id) - rank(b.id) || a.name.localeCompare(b.name))
      .map((c) => ({ value: c.id, title: c.name, detail: c.location }));
  });
  protected readonly teeOptions = computed<PickerOption[]>(() =>
    this.tees().map((t) => ({ value: t.id, title: t.name, detail: teeDetail(t) })),
  );
  protected readonly threesome = computed(() => this.f().player_ids.length === 3);
  protected readonly twosome = computed(() => this.f().player_ids.length === 2);
  /** "Sat, Nov 21" when the day picked is before today, so a slip is seen and fixed. */
  protected readonly pastDay = computed(() => {
    const day = this.f().play_date;
    return day && day < localDate() ? formatDay(day) : '';
  });
  protected readonly ready = computed(() => {
    const f = this.f();
    return !!f.course_id && !!f.tee_id && !!f.play_date && f.player_ids.length > 0;
  });

  // ── View ───────────────────────────────────────────────────────────────────

  /** "Thu, Nov 26 · 8:10 AM" */
  protected readonly when = computed(() => {
    const row = this.view()?.row;
    return row
      ? [formatDay(row.play_date), formatTime(row.tee_time)].filter(Boolean).join(' · ')
      : '';
  });

  /** "Blue · 6,412 yds · par 72" */
  protected readonly viewTees = computed(() => {
    const tee = this.view()?.row.tees;
    if (!tee) return '';
    return [
      tee.name,
      tee.yards ? `${tee.yards.toLocaleString('en-US')} yds` : '',
      `par ${tee.par.reduce((a, b) => a + b, 0)}`,
    ]
      .filter(Boolean)
      .join(' · ');
  });

  protected readonly holes = computed(() => HOLES[this.view()?.row.holes ?? '18']);

  /**
   * The side games, with what they are played for: "9-point game · 50¢ a point". Net stroke play
   * is always on the board, so it is listed only when it is the only game.
   */
  protected readonly games = computed(() => {
    const formats = (this.view()?.row.round_formats ?? [])
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order);
    const side = formats.filter((f) => f.format_key !== 'stroke');
    return (side.length ? side : formats).map((f) => {
      const cents = Number(f.settings?.['point_value_cents']);
      return {
        name: formatName(f.format_key),
        value:
          f.format_key === 'nassau'
            ? nassauLine(f.settings ?? {})
            : cents > 0
              ? `${pointValueText(cents)} a point`
              : '',
      };
    });
  });

  /** Each player's strokes hole by hole, a pickup marked "PU": "5 · 4 · 7 PU · 3". */
  protected readonly scores = computed(() => {
    const result = this.view()?.result;
    if (!result || result.state === 'scheduled') return [];
    return result.players
      .filter((p) => p.thru > 0)
      .map((p) => ({
        name: p.name,
        gross: `${p.gross}`,
        holes: result.holes
          .filter((h) => h.strokes[p.id] !== undefined)
          .map((h) => `${h.strokes[p.id]}${h.pickedUp[p.id] ? ' PU' : ''}`)
          .join(' · '),
      }));
  });

  /**
   * Laid out like GHIN: the name over "18.7 HCI" (and the tees, when they differ), then CH
   * (course handicap), PH (playing handicap, only when it isn't simply the CH) and SO (shots off
   * the low man).
   */
  protected readonly strokes = computed<{ columns: string[]; rows: BoardRow[] }>(() => {
    const players = this.view()?.result.players ?? [];
    const allowance = Number(this.live.rules()?.handicap_allowance ?? 1);
    const showPlaying = allowance !== 1 || players.some((p) => p.parAdjustment !== 0);
    const text = (n: number | null) => (n === null ? '–' : `${n}`);
    return {
      columns: ['CH', ...(showPlaying ? ['PH'] : []), 'SO'],
      rows: players.map((p) => ({
        pos: '',
        name: p.name,
        detail: [
          p.index === null ? 'No handicap index' : `${p.index.toFixed(1)} HCI`,
          p.teeName ? `${p.teeName} tees` : '',
        ]
          .filter(Boolean)
          .join(' · '),
        cells: [text(p.course), ...(showPlaying ? [text(p.playing)] : []), text(p.strokes)],
      })),
    };
  });

  /** The allowance alone: "90%". */
  protected readonly rule = computed(() => {
    const rules = this.live.rules();
    return rules ? `${Math.round(Number(rules.handicap_allowance) * 100)}%` : '';
  });

  constructor() {
    effect(() => {
      const tripId = this.tripId();
      if (!tripId) return;
      if (this.live.tripId() === tripId) this.loading.set(false);
      else void this.live.load(tripId).finally(() => this.loading.set(false));
    });
    // Organizers get the setup to change, straight away.
    effect(() => {
      if (this.tripId() && this.canEdit()) void this.startEdit();
    });
    inject(DestroyRef).onDestroy(() => {
      // Leaving with a change not yet sent: send it now.
      if (this.saveTimer) {
        clearTimeout(this.saveTimer);
        void this.save();
      }
    });
  }

  protected text(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected set<K extends keyof RoundSetupFields>(key: K, value: RoundSetupFields[K]): void {
    this.f.update((f) => ({ ...f, [key]: value }));
    this.changed();
  }

  /** Every change saves on its own, a moment after the last one (typing a stake is one save). */
  private changed(): void {
    this.error.set(null);
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      void this.save();
    }, 400);
  }

  protected setNassau(on: boolean): void {
    this.set('nassau', on ? { ...NASSAU_DEFAULT } : null);
    if (on) this.showStakes(NASSAU_DEFAULT);
  }

  protected setPress<K extends 'auto_press' | 'press_at'>(key: K, value: NassauFields[K]): void {
    const nassau = this.f().nassau;
    if (nassau) this.set('nassau', { ...nassau, [key]: value });
  }

  /** "Each": one amount for the front, the back and the overall. */
  protected setEach(text: string): void {
    this.stakes.set({ front: text, back: text, overall: text });
    this.changed();
  }

  protected setStake(side: 'front' | 'back' | 'overall', text: string): void {
    this.stakes.update((s) => ({ ...s, [side]: text }));
    this.changed();
  }

  /** Puts a Nassau's stakes in the fields: one amount when all three match. */
  private showStakes(n: NassauFields): void {
    const dollars = (cents: number) => String(cents / 100);
    this.stakes.set({
      front: dollars(n.front),
      back: dollars(n.back),
      overall: dollars(n.overall),
    });
    this.customStakes.set(n.front !== n.back || n.back !== n.overall);
  }

  /** The stakes typed, in cents. Null when one isn't an amount in dollars and cents. */
  private stakeCents(): { front: number; back: number; overall: number } | null {
    const cents = (text: string) => {
      const value = Number(text.trim().replace(/^\$/, ''));
      const whole = Math.round(value * 100);
      return text.trim() === '' || !Number.isFinite(value) || value < 0 ? null : whole;
    };
    const typed = this.stakes();
    const front = cents(typed.front);
    const back = cents(typed.back);
    const overall = cents(typed.overall);
    return front === null || back === null || overall === null ? null : { front, back, overall };
  }

  /** A new course: its only tees if it has one set, else none until picked; everyone back on them. */
  protected setCourse(courseId: string): void {
    const tees = this.courses().find((c) => c.id === courseId)?.tees ?? [];
    this.f.update((f) => ({
      ...f,
      course_id: courseId,
      tee_id: tees.length === 1 ? tees[0].id : '',
      player_tees: {},
    }));
    this.changed();
  }

  /** The round's tees, like GHIN: picking them puts every player on them. */
  protected setRoundTee(teeId: string): void {
    this.f.update((f) => ({ ...f, tee_id: teeId, player_tees: {} }));
    this.changed();
  }

  protected picked(playerId: string): boolean {
    return this.f().player_ids.includes(playerId);
  }

  /** The tees a player plays: their own, else the round's. */
  protected teeFor(playerId: string): string {
    return this.f().player_tees[playerId] || this.f().tee_id;
  }

  /** On tees of their own (the chip is drawn bold). */
  protected ownTees(playerId: string): boolean {
    const own = this.f().player_tees[playerId];
    return !!own && own !== this.f().tee_id;
  }

  /** Picking the round's tees for a player puts them back on "the round's tees". */
  protected setPlayerTee(playerId: string, teeId: string | null): void {
    this.set('player_tees', {
      ...this.f().player_tees,
      [playerId]: teeId && teeId !== this.f().tee_id ? teeId : null,
    });
  }

  /** Players keep the roster's order in the group. */
  protected pick(playerId: string, on: boolean): void {
    const picked = new Set(this.f().player_ids);
    if (on) picked.add(playerId);
    else picked.delete(playerId);
    this.set(
      'player_ids',
      this.roster()
        .filter((p) => picked.has(p.id))
        .map((p) => p.id),
    );
  }

  /** "+ Add a course": to the course library, keeping this form, and back with it picked. */
  protected async addCourse(): Promise<void> {
    try {
      sessionStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({
          round: this.id() ?? 'new',
          fields: {
            ...this.f(),
            nassau: this.f().nassau && { ...this.f().nassau, ...(this.stakeCents() ?? {}) },
          },
        }),
      );
    } catch {
      // storage unavailable: the form starts over
    }
    const here = this.id() ? `/trip/rounds/${this.id()}` : '/trip/rounds/new';
    try {
      sessionStorage.setItem(COURSE_RETURN, here);
    } catch {
      // storage unavailable: the course library keeps the new course and stays there
    }
    await this.router.navigateByUrl('/courses/add');
  }

  /** "Charlie's handicap index", saved in place: the form keeps everything else. */
  protected async saveIndex(index: number | null): Promise<void> {
    const player = this.indexFor();
    const tripId = this.tripId();
    if (!player || !tripId) return;
    this.busy.set(true);
    this.indexError.set(null);
    try {
      await this.data.setIndex(player.id, index);
      this.roster.set(await this.data.roster(tripId));
      this.indexFor.set(null);
      void this.live.load(tripId);
    } catch (e) {
      this.indexError.set(
        e instanceof AdminError ? e.message : "Couldn't save the handicap index.",
      );
    } finally {
      this.busy.set(false);
    }
  }

  /**
   * Saves the setup as it stands, once it can be (a course and tees, a day, someone playing).
   * One save at a time; a change made during one is saved straight after. The first save of a
   * new round adds it, and the address becomes the round's own.
   */
  private async save(): Promise<void> {
    const tripId = this.tripId();
    if (!tripId || !this.ready()) return;
    if (this.saving) {
      this.again = true;
      return;
    }
    const f = this.f();
    const playsNassau = !!f.nassau && this.twosome();
    const stakes = playsNassau ? this.stakeCents() : null;
    if (playsNassau && !stakes) {
      this.error.set('A stake is an amount in dollars.');
      return;
    }
    this.saving = true;
    try {
      const id = await this.data.saveRound(tripId, this.id(), {
        ...f,
        nine_point: f.nine_point && this.threesome(),
        nassau: playsNassau ? { ...f.nassau!, ...stakes! } : null,
      });
      if (!this.id()) {
        this.created.set(id);
        this.location.replaceState(`/trip/rounds/${id}`);
      }
      await this.live.load(tripId);
    } catch (e) {
      this.error.set(e instanceof AdminError ? e.message : "Couldn't save the round.");
    } finally {
      this.saving = false;
    }
    if (this.again) {
      this.again = false;
      await this.save();
    }
  }

  protected async remove(): Promise<void> {
    const roundId = this.id();
    const tripId = this.tripId();
    if (!roundId || !tripId || this.busy()) return;
    this.busy.set(true);
    try {
      await this.data.deleteRound(roundId);
      await this.live.load(tripId);
      this.deleting.set(false);
      await this.router.navigateByUrl('/trip/courses');
    } catch (e) {
      this.deleting.set(false);
      this.error.set(e instanceof AdminError ? e.message : "Couldn't delete the round.");
    } finally {
      this.busy.set(false);
    }
  }

  /** Loads what changing the setup needs: the course library, the people, and this round's setup (or a new one's). */
  private async startEdit(): Promise<void> {
    const tripId = this.tripId();
    if (!tripId || this.editing()) return;
    this.editing.set(true);
    this.loadingSetup.set(true);
    const roundId = this.roundId();
    try {
      const [trip, courses, roster, round, lastValue, rounds] = await Promise.all([
        this.data.trip(tripId),
        this.data.courseChoices(),
        this.data.roster(tripId),
        roundId ? this.data.roundSetup(roundId) : null,
        this.data.lastPointValue(tripId),
        this.data.rounds(tripId),
      ]);
      this.courses.set(courses);
      this.roster.set(roster);
      this.recent.set(
        [...this.live.for(tripId)]
          .sort((a, b) => b.row.play_date.localeCompare(a.row.play_date))
          .map((r) => r.row.courses?.id ?? '')
          .filter((id, i, all) => id && all.indexOf(id) === i),
      );
      if (round) {
        const { id: _id, round_number, status: _status, scored, ...fields } = round;
        this.number.set(round_number);
        this.scored.set(scored);
        this.f.set({ ...fields, point_value_cents: fields.point_value_cents || lastValue || 50 });
        if (fields.nassau) this.showStakes(fields.nassau);
      } else {
        // A new round: today while the trip is on (or over), else the first trip day with no
        // round; the last group, its game, and the point value the trip last played for.
        const last = rounds.at(-1);
        const previous = last ? await this.data.roundSetup(last.id) : null;
        this.scored.set(false);
        const day = newRoundDay(
          trip.start_date,
          trip.end_date,
          rounds.map((r) => r.play_date),
        );
        const players = previous?.player_ids ?? (roster.length <= 4 ? roster.map((p) => p.id) : []);
        this.f.set({
          course_id: '',
          tee_id: '',
          holes: '18',
          play_date: day,
          tee_time: null,
          player_ids: players,
          player_tees: {},
          nine_point: previous ? previous.nine_point : players.length === 3,
          point_value_cents: lastValue ?? 50,
          nassau: previous?.nassau && players.length === 2 ? previous.nassau : null,
        });
        if (previous?.nassau) this.showStakes(previous.nassau);
      }
      this.restoreDraft();
    } catch (e) {
      this.error.set(e instanceof AdminError ? e.message : "Couldn't load the round.");
    } finally {
      this.loadingSetup.set(false);
    }
  }

  /** Back from "+ Add a course": the form as it was, with the new course picked. */
  private restoreDraft(): void {
    try {
      const saved = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null') as {
        round: string;
        fields: RoundSetupFields;
      } | null;
      sessionStorage.removeItem(DRAFT_KEY);
      if (saved && saved.round === (this.id() ?? 'new')) {
        this.f.set(saved.fields);
        if (saved.fields.nassau) this.showStakes(saved.fields.nassau);
      }
    } catch {
      // nothing saved
    }
    const course = this.course();
    if (course && this.courses().some((c) => c.id === course)) this.setCourse(course);
    if (course) void this.router.navigate([], { relativeTo: this.route, replaceUrl: true });
  }
}

/**
 * The day a new round starts on: today once the trip has begun (a round added during or after
 * the trip is being played now), else the trip's first day with no round on it. Never a day
 * that has passed.
 */
export function newRoundDay(
  start: string,
  end: string,
  taken: string[],
  today = localDate(),
): string {
  if (today >= start) return today;
  for (let day = start; day <= end; day = nextDay(day)) if (!taken.includes(day)) return day;
  return end;
}

/** "$5 · $5 · $5 · auto press when closed out" */
function nassauLine(settings: Record<string, unknown>): string {
  const stake = (key: string) => moneyText(Number(settings[key]) || 0).replace('.00', '');
  const stakes = ['stake_front_cents', 'stake_back_cents', 'stake_overall_cents'].map(stake);
  const when = settings['press_at'] === 'dormie' ? 'at dormie' : 'when closed out';
  return [
    stakes.every((s) => s === stakes[0]) ? `${stakes[0]} each` : stakes.join(' · '),
    `${settings['auto_press'] === true ? 'auto press' : 'press'} ${when}`,
  ].join(' · ');
}

function nextDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
