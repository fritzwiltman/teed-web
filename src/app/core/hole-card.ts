import { RoundResult } from '../scoring';

/** One player's hole on the card: the strokes, a dot per stroke received, a pickup, a game's share. */
export interface HoleCardCell {
  strokes: string;
  dots: number;
  pickedUp: boolean;
  /** What a points game made of the hole: "5 pts". */
  note: string;
  /** Under par on this player's own tees: drawn in red. */
  under: boolean;
}

/** A line of the card: a hole, or the Out / In / Total that adds up the holes above it. */
export interface HoleCardRow {
  /** The hole's number; null for Out, In and Total. */
  hole: number | null;
  label: string;
  par: string;
  cells: HoleCardCell[];
  total: boolean;
}

export interface HoleCard {
  players: { id: string; name: string }[];
  rows: HoleCardRow[];
}

/**
 * The group's whole card, hole by hole, from a round's results: each player's strokes with the
 * strokes they get as dots and "PU" for a pickup, and what each points game (the 9-point game)
 * gave them. Out after the front nine, In after the back, then Total. Nothing here knows a format:
 * a game's share is whatever the engine put on the hole.
 */
export function holeCard(round: RoundResult): HoleCard {
  const players = round.players.map((p) => ({ id: p.id, name: p.name }));
  const points = round.games.filter((g) => !g.bets);
  const rows: HoleCardRow[] = [];
  const total = (label: string, holes: typeof round.holes, side: 'out' | 'in' | 'total') => {
    const par = holes.reduce((n, h) => n + h.par, 0);
    rows.push({
      hole: null,
      label,
      par: String(par),
      total: true,
      cells: players.map((p) => {
        const played = holes.filter((h) => h.strokes[p.id] !== undefined);
        return {
          strokes: played.length ? String(played.reduce((n, h) => n + h.strokes[p.id]!, 0)) : '–',
          dots: 0,
          pickedUp: false,
          under: false,
          note: points.map((g) => pts(g[side][p.id] ?? 0)).join(' · '),
        };
      }),
    });
  };

  const front = round.holes.filter((h) => h.hole <= 9);
  const back = round.holes.filter((h) => h.hole > 9);
  for (const h of round.holes) {
    rows.push({
      hole: h.hole,
      label: String(h.hole),
      par: String(h.par),
      total: false,
      cells: players.map((p) => ({
        strokes: h.strokes[p.id] === undefined ? '' : String(h.strokes[p.id]),
        dots: Math.max(0, h.received[p.id] ?? 0),
        pickedUp: !!h.pickedUp[p.id],
        under: h.strokes[p.id] !== undefined && h.strokes[p.id]! < (h.parFor[p.id] ?? h.par),
        note: h.games
          .filter((g) => points.some((game) => game.key === g.key))
          .map((g) => pts(g.values[p.id]))
          .join(' · '),
      })),
    });
    if (h.hole === 9 && front.length && back.length) total('Out', front, 'out');
  }
  if (back.length && front.length) total('In', back, 'in');
  total('Total', round.holes, 'total');
  return { players, rows };
}

/** "1 pt", "5 pts" */
function pts(n: number): string {
  return `${n} ${n === 1 ? 'pt' : 'pts'}`;
}
