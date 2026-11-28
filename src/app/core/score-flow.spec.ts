import { TestBed } from '@angular/core/testing';
import { HOLD_MS, RoundRow, RoundsService } from './rounds';
import { roundRow } from './rounds.testing';
import { SUPABASE } from './supabase';

// The real queue and the real rounds service together, against a server whose answers and
// Realtime echoes arrive when the test says so.

type Change = { eventType: string; new: unknown; old: unknown };

describe('a score tapped quickly, with the server answering out of order', () => {
  let server: RoundRow[];
  let saves: { strokes: number; done: () => void }[];
  let echo: (strokes: number) => void;
  let reads: number;

  function make(): RoundsService {
    saves = [];
    reads = 0;
    let onScore: (change: Change) => void = () => {};
    const channel = {
      on: vi.fn((_kind: string, filter: { table: string }, handler: (c: Change) => void) => {
        if (filter.table === 'scores') onScore = handler;
        return channel;
      }),
      subscribe: vi.fn(() => channel),
    };
    echo = (strokes) =>
      onScore({
        eventType: 'UPDATE',
        new: { round_id: 'r1', player_id: 'me', hole: 1, strokes, picked_up: false },
        old: {},
      });
    const db = {
      rpc: vi.fn(async () => ({ data: null, error: null })),
      from: (table: string) => {
        if (table === 'scores')
          return {
            upsert: (rows: { strokes: number }[]) =>
              new Promise((resolve) =>
                saves.push({
                  strokes: rows[0].strokes,
                  done: () => resolve({ error: null, status: 201 }),
                }),
              ),
          };
        if (table === 'trips')
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { handicap_allowance: 1, strokes_off_low: true, pickup_net_double: true },
                  error: null,
                }),
              }),
            }),
          };
        return {
          select: () => ({
            eq: () => ({
              order: async () => {
                reads += 1;
                return { data: structuredClone(server), error: null };
              },
            }),
          }),
        };
      },
      channel: vi.fn(() => channel),
      removeChannel: vi.fn(),
    };
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: SUPABASE, useValue: db }] });
    return TestBed.inject(RoundsService);
  }

  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    server = [roundRow({}, { me: [4] })];
  });
  afterEach(() => vi.useRealTimers());

  it('three taps, 5 then 6 then 7: the number only ever goes up, and never falls back', async () => {
    const service = make();
    await service.watch('t1');
    const shown = () => service.for('t1')[0].result.holes[0].strokes['me'];
    const seen: (number | undefined)[] = [];
    const look = () => {
      if (seen.at(-1) !== shown()) seen.push(shown());
    };
    const wait = async (ms: number) => {
      await vi.advanceTimersByTimeAsync(ms);
      look();
    };
    look();

    // First tap; the taps stop long enough for it to be sent. The server is slow to answer.
    service.setScore('r1', 'me', 1, 5);
    look();
    await wait(301);
    expect(saves.map((s) => s.strokes)).toEqual([5]);

    // Two more taps while that is on its way.
    service.setScore('r1', 'me', 1, 6);
    look();
    await wait(100);
    service.setScore('r1', 'me', 1, 7);
    look();
    await wait(500);
    expect(saves.length).toBe(1); // one send at a time

    // A reload that started before any of it comes back with the old number.
    await service.load('t1');
    look();

    // The first save is confirmed: 5 is the server's now, 7 is still ours. 6 was never sent.
    saves[0].done();
    await wait(1);
    expect(saves.map((s) => s.strokes)).toEqual([5, 7]);
    saves[1].done();
    await wait(1);
    expect(shown()).toBe(7);

    // The echoes arrive late and in the wrong order, then a stale reload on top.
    echo(7);
    look();
    echo(5);
    look();
    await service.load('t1');
    look();
    echo(4);
    look();

    expect(seen).toEqual([4, 5, 6, 7]);
    expect(shown()).toBe(7);

    // Once the hold is over, the server is asked again, and by then it has the 7.
    server = [roundRow({}, { me: [7] })];
    const before = reads;
    await wait(HOLD_MS + 10);
    expect(reads).toBe(before + 1);
    expect(seen).toEqual([4, 5, 6, 7]);
  });

  it('after the hold, a change made on another phone shows as usual', async () => {
    const service = make();
    await service.watch('t1');
    const shown = () => service.for('t1')[0].result.holes[0].strokes['me'];
    service.setScore('r1', 'me', 1, 5);
    await vi.advanceTimersByTimeAsync(301);
    saves[0].done();
    await vi.advanceTimersByTimeAsync(1);
    // Someone else corrects it a moment later: kept back for now, picked up when the hold ends.
    echo(6);
    expect(shown()).toBe(5);
    server = [roundRow({}, { me: [6] })];
    await vi.advanceTimersByTimeAsync(HOLD_MS + 10);
    expect(shown()).toBe(6);
    echo(3);
    expect(shown()).toBe(3);
  });
});
