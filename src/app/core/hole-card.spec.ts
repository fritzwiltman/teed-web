import { holeCard } from './hole-card';
import { TripRules, roundInput, safeResult } from './rounds';
import { roundRow } from './rounds.testing';

const RULES: TripRules = { handicap_allowance: 1, strokes_off_low: true, pickup_net_double: true };

describe('the hole-by-hole card', () => {
  const all = (n: number, strokes: number) => Array<number>(n).fill(strokes);
  const card = (scores: Record<string, number[]>) =>
    holeCard(safeResult(roundInput(roundRow({}, scores), RULES, [])));

  it('is a row per hole and a column per player, with Out, In and Total', () => {
    const c = card({ me: all(18, 4), dad: all(18, 5), bro: all(18, 4) });
    expect(c.players.map((p) => p.name)).toEqual(['Fritz', 'Dad', 'Brother']);
    expect(c.rows.map((r) => r.label)).toEqual([
      ...['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Out'],
      ...['10', '11', '12', '13', '14', '15', '16', '17', '18', 'In', 'Total'],
    ]);
    const total = c.rows.at(-1)!;
    expect(total.total).toBe(true);
    expect(total.par).toBe('72');
    expect(total.cells.map((x) => x.strokes)).toEqual(['72', '90', '72']);
  });

  it('shows strokes received as dots and the 9-point split on each hole', () => {
    // Dad (20.0) gets 10 off the low man: a stroke on stroke index 1 to 10.
    const c = card({ me: [4], dad: [5], bro: [6] });
    const one = c.rows[0];
    expect(one.cells.map((x) => x.dots)).toEqual([0, 1, 0]);
    // Nets 4, 4, 6: Fritz and Dad tie for low, 4-4-1.
    expect(one.cells.map((x) => x.note)).toEqual(['4 pts', '4 pts', '1 pt']);
    expect(c.rows.find((r) => r.label === 'Out')!.cells.map((x) => x.note)).toEqual([
      '4 pts',
      '4 pts',
      '1 pt',
    ]);
    // Not played yet: empty.
    expect(c.rows[1].cells.map((x) => x.strokes)).toEqual(['', '', '']);
  });

  it('marks a pickup', () => {
    const row = roundRow({}, { me: [4], dad: [4], bro: [6] });
    row.groups[0].group_players.find((gp) => gp.player?.id === 'bro')!.scores[0].picked_up = true;
    const c = holeCard(safeResult(roundInput(row, RULES, [])));
    expect(c.rows[0].cells.map((x) => x.pickedUp)).toEqual([false, false, true]);
  });
});
