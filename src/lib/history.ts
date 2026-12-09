// History and day-over-day changes, derived only from published snapshots (see history-git.ts).
// Git history is preferred; the committed seed is the fallback for builds without history.
import seedRaw from './history-seed.json';
import { historyFromGit, mergeInto, pointsFrom, HIST_BAND, type History, type HistPoint } from './history-git.ts';
import { quotes, reference, meta, corridorUrl, slugOf } from './data.ts';

let cache: History | null = null;

export function history(): History {
  if (cache) return cache;
  const fromGit = historyFromGit(process.cwd());
  const h: History = fromGit ?? (JSON.parse(JSON.stringify(seedRaw)) as History);
  // The working copy of the data may be newer than the last commit.
  mergeInto(h, pointsFrom(quotes as never, reference as never));
  cache = h;
  return h;
}

export function series(from: string, to: string): HistPoint[] {
  return history()[`${from}-${to}`] ?? [];
}

/** The rate used for movement: Wise's mid-market quote, else the ECB reference. */
export function rateOf(p: HistPoint): number | null {
  return p.mid ?? p.ecb ?? null;
}

export interface RateMove { key: string; from: string; to: string; url: string; prev: HistPoint; cur: HistPoint; prevRate: number; curRate: number; changePct: number; basis: 'Wise mid-market quote' | 'ECB reference' }
export interface FeeChange { key: string; from: string; to: string; url: string; name: string; prevFee: number; curFee: number; prevAt: string; curAt: string }
export interface CostMove { key: string; from: string; to: string; url: string; prevPct: number; curPct: number; prevBest: string; curBest: string }
export interface Changes { moves: RateMove[]; fees: FeeChange[]; costs: CostMove[]; latest: string | null; previous: string | null; corridors: number }

/** Compare each corridor's last two distinct snapshots at the 1,000 band. */
export function changes(): Changes {
  const moves: RateMove[] = [], fees: FeeChange[] = [], costs: CostMove[] = [];
  const latestDays = new Set<string>(), prevDays = new Set<string>();
  let n = 0;
  for (const c of meta.list) {
    const arr = series(c.from, c.to);
    if (arr.length < 2) continue;
    const cur = arr[arr.length - 1]!, prev = arr[arr.length - 2]!;
    n++; latestDays.add(cur.d); prevDays.add(prev.d);
    const key = `${c.from}-${c.to}`, url = corridorUrl(c.from, c.to);
    const basis = cur.mid !== null && prev.mid !== null ? 'Wise mid-market quote' : 'ECB reference';
    const a = basis === 'Wise mid-market quote' ? prev.mid : prev.ecb, b = basis === 'Wise mid-market quote' ? cur.mid : cur.ecb;
    if (a && b && a > 0) moves.push({ key, from: c.from, to: c.to, url, prev, cur, prevRate: a, curRate: b, changePct: (b / a - 1) * 100, basis });
    for (const [alias, [name, fee]] of Object.entries(cur.fees)) {
      const old = prev.fees[alias];
      if (old && Math.abs(old[1] - fee) >= 0.005) fees.push({ key, from: c.from, to: c.to, url, name, prevFee: old[1], curFee: fee, prevAt: prev.at, curAt: cur.at });
    }
    if (cur.bestPct !== null && prev.bestPct !== null && cur.best && prev.best) costs.push({ key, from: c.from, to: c.to, url, prevPct: prev.bestPct, curPct: cur.bestPct, prevBest: prev.best, curBest: cur.best });
  }
  moves.sort((x, y) => Math.abs(y.changePct) - Math.abs(x.changePct));
  fees.sort((x, y) => Math.abs(y.curFee - y.prevFee) - Math.abs(x.curFee - x.prevFee));
  costs.sort((x, y) => Math.abs(y.curPct - y.prevPct) - Math.abs(x.curPct - x.prevPct));
  const pick = (s: Set<string>) => [...s].sort().at(-1) ?? null;
  return { moves, fees, costs, latest: pick(latestDays), previous: pick(prevDays), corridors: n };
}

export { HIST_BAND, slugOf };
export type { HistPoint };
