import { Component, DestroyRef, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { AuthService } from '../core/auth';
import { LaunchService } from '../core/launch';
import { RoundsService } from '../core/rounds';
import { SessionService } from '../core/session';
import { Tab, UiTabBar } from '../core/ui';

const TAB_KEYS = ['home', 'score', 'board', 'trip', 'profile'];

/**
 * The app's frame: the current page over the docked tab bar. Home, Scorecard, Board and Trip
 * follow the current trip; Profile is outside any one trip. Someone on no trip at all sees
 * Profile alone, with no tab bar.
 */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, UiTabBar],
  template: `
    <div class="screen" [class.with-tabs]="showTabs()"><router-outlet /></div>
    @if (showTabs()) {
      <ui-tab-bar class="app" [tabs]="tabs()" [active]="active()" />
    }
  `,
})
export class Shell {
  private readonly auth = inject(AuthService);
  private readonly sessions = inject(SessionService);
  private readonly router = inject(Router);
  private readonly rounds = inject(RoundsService);
  private readonly launch = inject(LaunchService);

  protected readonly showTabs = this.sessions.hasTrips;

  /** I'm in a round being played right now: the Scorecard tab gets the live dot. */
  private readonly playing = computed(() => {
    const session = this.sessions.session();
    if (!session) return false;
    return this.rounds
      .for(session.trip.id)
      .some(
        (r) =>
          r.result.state === 'live' && r.result.players.some((p) => p.id === session.player.id),
      );
  });

  protected readonly tabs = computed<Tab[]>(() => {
    const me = this.auth.me();
    const initial = (me?.display_name || me?.email || '?').trim().charAt(0).toUpperCase();
    return [
      { key: 'home', label: 'Home', icon: 'home', link: '/home' },
      { key: 'score', label: 'Scorecard', icon: 'card', link: '/score', live: this.playing() },
      { key: 'board', label: 'Board', icon: 'board', link: '/board' },
      { key: 'trip', label: 'Trip', icon: 'trip', link: '/trip' },
      { key: 'profile', label: 'Profile', icon: 'person', link: '/profile', initial },
    ];
  });

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  protected readonly active = computed(() => {
    const first = this.url().split(/[/?#]/)[1];
    return TAB_KEYS.includes(first) ? first : null;
  });

  constructor() {
    // Signed out, or the open trip went away (deleted, or taken off it) with no other to follow.
    effect(() => {
      if (!this.auth.me()) void this.router.navigateByUrl('/login');
      else if (!this.sessions.session() && this.active() !== 'profile')
        void this.router.navigateByUrl('/profile');
    });
    // The open trip's rounds and scores, kept live for every tab.
    effect(() => {
      const tripId = this.sessions.session()?.trip.id;
      if (tripId) void this.rounds.watch(tripId).then(() => this.launch.loaded());
      else this.rounds.unwatch();
    });
    // Opening the app mid-round lands on your hole; so does coming back to it after a while.
    this.launch.opened();
    const seen = () => this.launch.seen(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', seen);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('visibilitychange', seen);
      this.rounds.unwatch();
    });
  }
}
