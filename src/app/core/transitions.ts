import { inject } from '@angular/core';
import { Router, ViewTransitionInfo } from '@angular/router';

const TABS = ['home', 'score', 'board', 'trip', 'profile'];

/** A tab's own page: /home, /board, /trip/people (the Trip tab's segments count as its page). */
function isTabPage(path: string): boolean {
  const parts = path.split(/[?#]/)[0].split('/').filter(Boolean);
  if (parts.length === 1) return TABS.includes(parts[0]);
  return parts.length === 2 && parts[0] === 'trip' && parts[1] !== 'rounds';
}

function depth(path: string): number {
  return path.split(/[?#]/)[0].split('/').filter(Boolean).length;
}

/**
 * How one screen gives way to the next: a fade between tabs, a slide in from the right going
 * deeper (a round's page from Courses), a slide back the other way. None at all under Reduce
 * Motion. The direction goes on <html> for the view-transition CSS in styles.scss.
 */
export function onViewTransition(info: ViewTransitionInfo): void {
  if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) {
    info.transition.skipTransition();
    return;
  }
  const router = inject(Router);
  const from = router.url;
  const to = router.getCurrentNavigation()?.finalUrl?.toString() ?? from;
  const kind =
    isTabPage(from) && isTabPage(to)
      ? 'fade'
      : depth(to) > depth(from)
        ? 'push'
        : depth(to) < depth(from)
          ? 'back'
          : 'fade';
  const root = document.documentElement;
  root.dataset['transition'] = kind;
  void info.transition.finished.finally(() => delete root.dataset['transition']);
}
