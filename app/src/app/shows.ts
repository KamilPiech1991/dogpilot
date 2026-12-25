import { SHOWS_2026, SHOW_CALENDAR_SOURCE } from './shows2026';
import { SHOWS_2027, SHOW_CALENDAR_SOURCE_2027 } from './shows2027';

export type { ShowEvent, ShowKind } from './shows2026';

/** Wszystkie wystawy ze wszystkich lat, posortowane po dacie. */
export const SHOWS = [...SHOWS_2026, ...SHOWS_2027].sort((a, b) => a.dateFrom.localeCompare(b.dateFrom));
export const SHOW_SOURCES = { 2026: SHOW_CALENDAR_SOURCE, 2027: SHOW_CALENDAR_SOURCE_2027 } as const;
export type ShowYear = keyof typeof SHOW_SOURCES;
export const SHOW_YEARS = Object.keys(SHOW_SOURCES).map(Number) as ShowYear[];

/** Pierwszy rok, w którym są jeszcze wystawy przed nami (domyślny w kalendarzu i w kosztach wystaw). */
export const defaultShowYear = (t: string): ShowYear => SHOW_YEARS.find(y => SHOWS.some(s => s.dateFrom.startsWith(String(y)) && s.dateTo >= t)) ?? SHOW_YEARS[SHOW_YEARS.length - 1];
/** Wystawa z terminarza ZKwP po id (koszty można przypisać, zanim wynik trafi do profilu psa). */
export const calendarShow = (id?: string) => id ? SHOWS.find(s => s.id === id) : undefined;
