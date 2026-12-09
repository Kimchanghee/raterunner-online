// Build-time history: one point per UTC day per corridor, read from the committed versions of src/data/quotes.json
// and src/data/reference.json. Nothing here is estimated: every number is copied or computed (with cost.ts) from a
// snapshot that was published in this repository. Runs in Node only (Astro build, tests, the seed refresh).
import { execFileSync } from 'node:child_process';
import { screen, summarise, type Quote } from './cost.ts';

/** One corridor on one day, at the 1,000 band. */
export interface HistPoint {
  d: string; // UTC day of the quotes snapshot (asOf)
  at: string; // band fetchedAt
  mid: number | null; // rate of the quote Wise marks as mid-market (markup 0), if present
  ecb: number | null; // ECB reference for the pair in that commit, if published
  ecbDate: string | null;
  bestPct: number | null; // best true cost, % of 1,000, after the same screening the pages use
  best: string | null; // provider name of that best quote
  fees: Record<string, [string, number, number]>; // alias -> [name, upfront fee, markup %]
}
export type History = Record<string, HistPoint[]>; // key "USD-MXN"

type QuotesFile = { asOf: string | null; corridors: Record<string, { bands: Record<string, { fetchedAt: string; providers: Quote[] }> }> };
type RefFile = { bases: Record<string, { date: string; rates: Record<string, number> }> };

export const HIST_BAND = 1000;

export function pointsFrom(q: QuotesFile, ref: RefFile | null): Record<string, HistPoint> {
  const out: Record<string, HistPoint> = {};
  if (!q?.asOf || !q.corridors) return out;
  const d = q.asOf.slice(0, 10);
  for (const [key, c] of Object.entries(q.corridors)) {
    const band = c?.bands?.[String(HIST_BAND)];
    if (!band || !Array.isArray(band.providers) || band.providers.length < 1) continue;
    const [from, to] = key.split('-');
    const midQ = band.providers.find((p) => p.isMid && typeof p.rate === 'number');
    const sc = screen(band.providers, band.fetchedAt);
    const s = summarise(HIST_BAND, sc.ranked);
    const b = ref?.bases?.[from!];
    const e = b?.rates?.[to!];
    const fees: HistPoint['fees'] = {};
    for (const p of band.providers) if (typeof p.fee === 'number' && typeof p.markup === 'number') fees[p.alias] = [p.name, p.fee, p.markup];
    out[key] = {
      d, at: band.fetchedAt, mid: midQ ? midQ.rate : null,
      ecb: typeof e === 'number' ? e : null, ecbDate: typeof e === 'number' ? b!.date : null,
      bestPct: s ? s.best.totalPct : null, best: s ? s.best.quote.name : null, fees,
    };
  }
  return out;
}

/** Merge per-day points (later snapshot of the same day wins). */
export function mergeInto(h: History, pts: Record<string, HistPoint>): void {
  for (const [k, p] of Object.entries(pts)) {
    const arr = (h[k] ??= []);
    const i = arr.findIndex((x) => x.d === p.d);
    if (i < 0) arr.push(p);
    else if (Date.parse(p.at) >= Date.parse(arr[i]!.at)) arr[i] = p;
  }
  for (const [k, arr] of Object.entries(h)) {
    arr.sort((a, b) => a.d.localeCompare(b.d));
    // A band that was not re-fetched carries the same fetchedAt into later days: keep only its first appearance.
    h[k] = arr.filter((p, i) => i === 0 || p.at !== arr[i - 1]!.at);
  }
}

/** Seed copy for builds without git history: keep provider fees only on the last two points per corridor. */
export function slim(h: History): History {
  const out: History = {};
  for (const [k, arr] of Object.entries(h)) out[k] = arr.map((p, i) => (i >= arr.length - 2 ? p : { ...p, fees: {} }));
  return out;
}

const git = (cwd: string, args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] });

/** Walk the committed snapshots. Returns null when git or history is unavailable (e.g. a shallow checkout). */
export function historyFromGit(cwd: string): History | null {
  try {
    const commits = git(cwd, ['log', '--format=%H', '--', 'src/data/quotes.json']).split('\n').filter(Boolean).reverse();
    if (commits.length < 2) return null;
    const h: History = {};
    for (const c of commits) {
      let q: QuotesFile, ref: RefFile | null = null;
      try { q = JSON.parse(git(cwd, ['show', `${c}:src/data/quotes.json`])); } catch { continue; }
      try { ref = JSON.parse(git(cwd, ['show', `${c}:src/data/reference.json`])); } catch { ref = null; }
      mergeInto(h, pointsFrom(q, ref));
    }
    return h;
  } catch {
    return null;
  }
}
