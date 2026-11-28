import { TestBed } from '@angular/core/testing';
import { Router, ViewTransitionInfo } from '@angular/router';
import { onViewTransition } from './transitions';

describe('screen transitions', () => {
  function run(from: string, to: string, reduce = false) {
    const skip = vi.fn();
    const finished = new Promise<void>(() => {});
    const router = {
      url: from,
      getCurrentNavigation: () => ({ finalUrl: { toString: () => to } }),
    };
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: reduce && q.includes('reduce') }));
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: Router, useValue: router }] });
    TestBed.runInInjectionContext(() =>
      onViewTransition({
        transition: { skipTransition: skip, finished },
      } as unknown as ViewTransitionInfo),
    );
    return { skip, kind: document.documentElement.dataset['transition'] };
  }
  afterEach(() => {
    vi.unstubAllGlobals();
    delete document.documentElement.dataset['transition'];
    TestBed.resetTestingModule();
  });

  it('fades between tabs, the Trip tab’s segments too', () => {
    expect(run('/home', '/board').kind).toBe('fade');
    expect(run('/trip/people', '/profile').kind).toBe('fade');
  });

  it('slides in going deeper and back coming out', () => {
    expect(run('/trip/courses', '/trip/rounds/r1').kind).toBe('push');
    expect(run('/trip/rounds/r1', '/trip/courses').kind).toBe('back');
  });

  it('does nothing under Reduce Motion', () => {
    const { skip, kind } = run('/trip/courses', '/trip/rounds/r1', true);
    expect(skip).toHaveBeenCalled();
    expect(kind).toBeUndefined();
  });
});
