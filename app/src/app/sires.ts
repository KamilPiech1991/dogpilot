import type { AppState } from './types';

export interface Sire { name: string; id?: string; last: string }

const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/** Psy, które już były wpisane jako ojciec / reproduktor (mioty, plany kryć, rodzice psów) – najpierw ostatnio używane. */
export function knownSires(state: AppState): Sire[] {
  const map = new Map<string, Sire>();
  const add = (name: string | undefined, id: string | undefined, date: string | undefined) => {
    const own = id ? state.dogs.find(d => d.id === id) : undefined;
    const n = (own ? own.pedigreeName || own.name : name)?.trim();
    if (!n) return;
    const k = key(n), prev = map.get(k), last = date ?? '';
    if (!prev || last > prev.last) map.set(k, { name: n, id: own?.id ?? prev?.id, last });
    else if (own && !prev.id) prev.id = own.id;
  };
  state.litters.forEach(l => add(l.fatherName, l.fatherId, l.birthDate));
  state.breedings.forEach(b => add(b.maleName.replace(/^.*\((.+)\)$/, '$1'), b.maleId, b.matings[0]?.date ?? b.heatStartDate));
  state.dogs.forEach(d => add(d.fatherName, d.fatherId, d.birthDate));
  return [...map.values()].sort((a, b) => b.last.localeCompare(a.last));
}
