import { SHOWS_2026, SHOW_CALENDAR_SOURCE } from './shows2026';
import { SHOWS_2027, SHOW_CALENDAR_SOURCE_2027 } from './shows2027';

export type { ShowEvent, ShowKind } from './shows2026';

/** Wszystkie wystawy ze wszystkich lat, posortowane po dacie. */
export const SHOWS = [...SHOWS_2026, ...SHOWS_2027].sort((a, b) => a.dateFrom.localeCompare(b.dateFrom));
export const SHOW_SOURCES = { 2026: SHOW_CALENDAR_SOURCE, 2027: SHOW_CALENDAR_SOURCE_2027 } as const;
export type ShowYear = keyof typeof SHOW_SOURCES;
export const SHOW_YEARS = Object.keys(SHOW_SOURCES).map(Number) as ShowYear[];
