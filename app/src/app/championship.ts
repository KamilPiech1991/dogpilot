// Kalkulator championatów ZKwP: na podstawie wystaw psa (data, ranga, klasa, sędzia, tytuły, CWC) i daty urodzenia
// liczy postęp do Championa Polski Szczeniąt, Młodzieży, Championa Polski, Grand Championa Polski i Championa Polski Weteranów.
// Zasady (zkwp.pl/championaty_pl.php i regulamin wystaw ZKwP):
//  - Champion Polski: 3 × CWC od 3 różnych sędziów, w tym min. 1 na wystawie międzynarodowej, klubowej lub specjalistycznej,
//    między pierwszym a ostatnim CWC co najmniej 6 miesięcy. CWC: ocena doskonała + 1. lokata w klasie pośredniej,
//    otwartej, użytkowej lub championów, pies od 15 miesięcy.
//  - Champion Polski Szczeniąt / Młodzieży / Weteranów: 3 × Najlepsze (Młodsze) Szczenię / Zwycięzca Młodzieży /
//    Zwycięzca Weteranów od 3 różnych sędziów, min. 1 na wystawie międzynarodowej, klubowej lub specjalistycznej, bez odstępu.
//  - Grand Champion Polski: po Championie Polski 3 × CWC w klasie championów od 3 różnych sędziów na wystawach
//    międzynarodowych lub championów w Polsce, bez odstępu.
// Liczą się wyniki z wystaw w Polsce. Tytuł zatwierdza ZG ZKwP na wniosek właściciela (e-zkwp.pl).
import type { Championship, Show } from './types';
import { fmtDate } from './format';

export type TrackKey = 'puppy' | 'junior' | 'pl' | 'grand' | 'veteran';

export interface Hit { show: Show; judge: string; judgeKey: string; high: boolean }
export interface Track {
  key: TrackKey;
  title: string;          // nazwa championatu
  award: string;          // co się liczy (np. „CWC”)
  hits: Hit[];            // pasujące wyniki, od najstarszego
  judges: string[];       // różni sędziowie (nazwy jak wpisane)
  noJudge: number;        // wyniki bez wpisanego sędziego (nie da się ich policzyć)
  hasHigh: boolean;       // jest wynik z wystawy międzynarodowej / klubowej / specjalistycznej
  progress: number;       // 0–3
  done: boolean;
  doneDate?: string;      // data wyniku zamykającego warunki
  earliestLast?: string;  // CH PL: najwcześniejsza data ostatniego CWC (6 mies. od pierwszego)
  firstHit?: Hit;
  tips: string[];
  recorded: boolean;      // championat już dopisany w „Championatach”
}

const PUPPY = ['Najlepsze Szczenię', 'Najlepsze Młodsze Szczenię', 'Najlepsze Baby', 'Najlepsze Szczenię w Rasie', 'Najlepsze Szczenię w Grupie', 'Najlepsze Szczenię Wystawy'];
const JUNIOR = ['Zwycięzca Młodzieży'];
const VETERAN = ['Zwycięzca Weteranów', 'Najlepszy Weteran'];
const CWC_CLASSES = ['Klasa pośrednia', 'Klasa otwarta', 'Klasa użytkowa', 'Klasa championów'];
const HIGH = /międzynarod|klubow|specjalist|europejsk|światow/i;
const GRAND_RANK = /międzynarod|champion|europejsk|światow/i;

export const TRACK_TITLE: Record<TrackKey, string> = {
  puppy: 'Champion Polski Szczeniąt', junior: 'Champion Polski Młodzieży', pl: 'Champion Polski',
  grand: 'Grand Champion Polski', veteran: 'Champion Polski Weteranów',
};
// równoważne wpisy w „Championatach” (starsze nazwy z kraju „Polska”)
const SAME: Record<TrackKey, string[]> = { puppy: [], junior: ['Junior Champion'], pl: ['Champion'], grand: ['Grand Champion'], veteran: ['Veteran Champion'] };

const tokens = (v?: string) => (v ?? '').split(',').map(t => t.trim()).filter(Boolean);
const isPoland = (s: Show) => !s.country || /^polska$/i.test(s.country.trim());

/** Klucz sędziego: bez wielkości liter, polskich znaków, tytułów i kolejności słów („Kowalski Jan” = „jan kowalski”). */
export function judgeKey(name?: string): string {
  const s = (name ?? '').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\b(dr|mgr|inz|prof|hab|pan|pani)\b\.?/g, ' ').replace(/[^a-z\s-]/g, ' ');
  return s.split(/[\s-]+/).filter(Boolean).sort().join(' ');
}

// --- daty (YYYY-MM-DD, bez stref czasowych) ---
const parse = (s: string) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return { y, m, d }; };
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
/** Ta sama data n miesięcy później (31.08 + 6 mies. → 28/29.02). */
export function addMonths(s: string, n: number): string {
  const { y, m, d } = parse(s);
  const t = (m - 1) + n; const ny = y + Math.floor(t / 12); const nm = ((t % 12) + 12) % 12 + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return iso(ny, nm, Math.min(d, last));
}
/** Pełne miesiące życia w danym dniu. */
export function monthsBetween(from: string, to: string): number {
  const a = parse(from), b = parse(to);
  let m = (b.y - a.y) * 12 + (b.m - a.m); if (b.d < a.d) m--; return m;
}

// --- wiek i klasy ---
export interface AgeInfo { months: number; stage: string; classes: string[]; milestones: { date: string; label: string }[] }
const CLASS_RULES: { cls: string; from: number; to?: number; note?: string }[] = [
  { cls: 'Klasa baby', from: 4, to: 6 }, { cls: 'Klasa szczeniąt', from: 6, to: 9 }, { cls: 'Klasa młodzieży', from: 9, to: 18 },
  { cls: 'Klasa pośrednia', from: 15, to: 24 }, { cls: 'Klasa otwarta', from: 15 }, { cls: 'Klasa użytkowa', from: 15, note: 'z certyfikatem pracy' },
  { cls: 'Klasa championów', from: 15, note: 'z tytułem championa' }, { cls: 'Klasa weteranów', from: 96 },
];
/** Klasy dostępne w danym wieku (w miesiącach), wg regulaminu wystaw ZKwP. */
export const classesAt = (months: number) => CLASS_RULES.filter(r => months >= r.from && (r.to === undefined || months < r.to)).map(r => r.note ? `${r.cls} (${r.note})` : r.cls);
/** Proponowana klasa na wystawę w danym wieku. */
export function suggestClass(months: number): string {
  if (months < 6) return 'Klasa baby'; if (months < 9) return 'Klasa szczeniąt'; if (months < 15) return 'Klasa młodzieży';
  if (months >= 96) return 'Klasa weteranów'; return 'Klasa otwarta';
}
export function ageInfo(birth: string, at: string): AgeInfo {
  const months = monthsBetween(birth, at);
  const stage = months < 4 ? 'Za młody na wystawy (od 4 mies.)' : months < 6 ? 'Młodsze szczenię' : months < 9 ? 'Szczenię' : months < 15 ? 'Młodzież'
    : months < 18 ? 'Młodzież – już może zdobywać CWC' : months < 96 ? 'Dorosły' : 'Weteran';
  const marks: [number, string][] = [[4, 'pierwsze wystawy (klasa baby)'], [6, 'klasa szczeniąt'], [9, 'klasa młodzieży – start do Championa Młodzieży'], [15, 'pierwsze CWC (klasa pośrednia / otwarta)'], [18, 'koniec klasy młodzieży'], [24, 'koniec klasy pośredniej'], [96, 'klasa weteranów – start do Championa Weteranów']];
  const milestones = marks.filter(([m]) => m > months).map(([m, label]) => ({ date: addMonths(birth, m), label }));
  return { months, stage, classes: classesAt(months), milestones };
}

// --- wyszukiwanie zestawu 3 wyników spełniającego warunki ---
function bestSet(hits: Hit[], needHigh: boolean, minSpanMonths: number): Hit[] | null {
  const h = hits.filter(x => x.judgeKey);
  let best: Hit[] | null = null;
  for (let i = 0; i < h.length; i++) for (let j = i + 1; j < h.length; j++) for (let k = j + 1; k < h.length; k++) {
    const set = [h[i], h[j], h[k]];
    if (new Set(set.map(x => x.judgeKey)).size < 3) continue;
    if (needHigh && !set.some(x => x.high)) continue;
    if (minSpanMonths && set[2].show.date < addMonths(set[0].show.date, minSpanMonths)) continue;
    if (!best || set[2].show.date < best[2].show.date) best = set;
  }
  return best;
}

function makeTrack(key: TrackKey, award: string, hits: Hit[], champs: Championship[], opts: { needHigh: boolean; span: number }, at: string): Track {
  hits.sort((a, b) => a.show.date.localeCompare(b.show.date));
  const byJudge = new Map<string, string>();
  hits.forEach(x => { if (x.judgeKey && !byJudge.has(x.judgeKey)) byJudge.set(x.judgeKey, x.judge); });
  const judges = [...byJudge.values()];
  const hasHigh = hits.some(x => x.high);
  const set = bestSet(hits, opts.needHigh, opts.span);
  const judged = hits.filter(x => x.judgeKey);
  const firstHit = judged[0];
  const title = TRACK_TITLE[key];
  const recorded = champs.some(c => c.title === title || (SAME[key].includes(c.title) && /^polska$/i.test(c.country)));
  const t: Track = {
    key, title, award, hits, judges, noJudge: hits.length - judged.length, hasHigh,
    progress: set ? 3 : Math.min(2, judges.length), done: !!set, doneDate: set?.[2].show.date, firstHit, tips: [], recorded,
  };
  if (t.noJudge) t.tips.push(`${t.noJudge === 1 ? 'Jeden wynik nie ma' : `${t.noJudge} wyniki nie mają`} wpisanego sędziego – uzupełnij, żeby się liczył${t.noJudge === 1 ? '' : 'y'}.`);
  if (set) return t;
  const other = judges.length ? ` (innego niż: ${judges.join(', ')})` : '';
  // czy wystarczy JEDEN kolejny wynik od nowego sędziego – i od kiedy (najwcześniejsza data, wystawa dowolna / wyższej rangi)
  const withOne = (date: string, high: boolean) => bestSet([...hits, { show: { ...(hits[0]?.show ?? ({} as Show)), id: '~', date }, judge: '~', judgeKey: '~nowy', high }], opts.needHigh, opts.span);
  const cands = [...new Set([at, ...judged.map(h => addMonths(h.show.date, opts.span))])].filter(d => d >= at).sort();
  let one: { date: string; high: boolean } | null = null;
  if (judged.length >= 2) for (const d of cands) { if (withOne(d, false)) { one = { date: d, high: false }; break; } if (withOne(d, true)) { one = { date: d, high: true }; break; } }
  if (one) {
    if (opts.span) t.earliestLast = one.date;
    const when = one.date > at ? ` zdobyty ${fmtDate(one.date)} lub później` : '';
    const where = one.high ? ' na wystawie międzynarodowej, klubowej lub specjalistycznej' : '';
    t.tips.push(`Wystarczy jeszcze 1 × ${award} od nowego sędziego${other}${where}${when}.`);
    if (opts.span && one.date > at) t.tips.push(`Dlaczego ${fmtDate(one.date)}: między pierwszym a ostatnim CWC muszą minąć 6 miesięcy.`);
    return t;
  }
  t.tips.push(`Potrzebne jeszcze ${3 - Math.min(2, judges.length)} × ${award} od różnych sędziów${other}.`);
  if (opts.needHigh && !hasHigh) t.tips.push(`Co najmniej jeden wynik (${award}) musi być z wystawy międzynarodowej, klubowej lub specjalistycznej.`);
  if (opts.span && firstHit) {
    t.earliestLast = addMonths(firstHit.show.date, opts.span);
    t.tips.push(`Ostatnie CWC zamknie championat najwcześniej ${fmtDate(t.earliestLast)} – 6 miesięcy od pierwszego (${fmtDate(firstHit.show.date)}, sędzia ${firstHit.judge}).`);
  }
  return t;
}

/** Postęp championatów jednego psa. */
export function championshipTracks(shows: Show[], champs: Championship[], at = new Date().toISOString().slice(0, 10)): Track[] {
  const pl = shows.filter(isPoland);
  const hit = (s: Show): Hit => ({ show: s, judge: (s.judge ?? '').trim(), judgeKey: judgeKey(s.judge), high: HIGH.test(s.rank) });
  const withTitle = (list: string[]) => pl.filter(s => tokens(s.titles).some(t => list.includes(t))).map(hit);
  const cwc = pl.filter(s => tokens(s.certificates).includes('CWC'));
  const puppy = makeTrack('puppy', 'Najlepsze Szczenię', withTitle(PUPPY), champs, { needHigh: true, span: 0 }, at);
  const junior = makeTrack('junior', 'Zwycięzca Młodzieży', withTitle(JUNIOR), champs, { needHigh: true, span: 0 }, at);
  const chpl = makeTrack('pl', 'CWC', cwc.map(hit), champs, { needHigh: true, span: 6 }, at);
  const veteran = makeTrack('veteran', 'Zwycięzca Weteranów', withTitle(VETERAN), champs, { needHigh: true, span: 0 }, at);
  // Grand Champion: CWC w klasie championów po uzyskaniu Championa Polski (data z wyliczenia; gdy championat dopisany ręcznie – wszystkie)
  const after = chpl.doneDate ?? (chpl.recorded ? '' : '9999');
  const grandHits = cwc.filter(s => s.dogClass === 'Klasa championów' && GRAND_RANK.test(s.rank) && s.date > after).map(hit);
  const grand = makeTrack('grand', 'CWC w klasie championów', grandHits, champs, { needHigh: false, span: 0 }, at);
  return [puppy, junior, chpl, grand, veteran];
}

/** Czy wynik CWC spełnia warunki regulaminu (ocena doskonała, 1. lokata, właściwa klasa, wiek ≥ 15 mies.). */
export function cwcProblems(s: Pick<Show, 'dogClass' | 'grade' | 'place' | 'date'>, birthDate?: string): string[] {
  const p: string[] = [];
  if (!CWC_CLASSES.includes(s.dogClass)) p.push('klasa pośrednia, otwarta, użytkowa lub championów');
  if (s.grade && s.grade !== 'Doskonała') p.push('ocena doskonała');
  if (s.place && s.place !== '1') p.push('1. lokata');
  if (birthDate && s.date && monthsBetween(birthDate, s.date) < 15) p.push('ukończone 15 miesięcy');
  return p;
}
