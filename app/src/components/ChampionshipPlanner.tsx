import { useMemo } from 'react';
import { Award, BellPlus, Check, CircleDashed, ExternalLink, Plus, Route } from 'lucide-react';
import { useStore } from '../app/store';
import { ageInfo, championshipTracks, type Track } from '../app/championship';
import { ageText, fmtDate, today, uid } from '../app/format';
import type { Dog } from '../app/types';
import { Card } from './ui';

/** „Droga do championatu”: wiek i klasy psa, postęp championatów ZKwP liczony z wystaw (CWC, tytuły, sędziowie, daty). */
export default function ChampionshipPlanner({ dog }: { dog: Dog }) {
  const { state, upsert, toast } = useStore();
  const t = today();
  const shows = useMemo(() => state.shows.filter(s => s.dogId === dog.id), [state.shows, dog.id]);
  const champs = useMemo(() => state.championships.filter(c => c.dogId === dog.id), [state.championships, dog.id]);
  const tracks = useMemo(() => championshipTracks(shows, champs), [shows, champs]);
  const age = dog.birthDate ? ageInfo(dog.birthDate, t) : null;
  const m = age?.months ?? 0;
  const byKey = Object.fromEntries(tracks.map(x => [x.key, x])) as Record<Track['key'], Track>;
  const window: Record<Track['key'], boolean> = {
    puppy: m >= 3 && m < 9, junior: m >= 8 && m < 18, pl: m >= 12, grand: byKey.pl.done || byKey.pl.recorded, veteran: m >= 90,
  };
  const visible = tracks.filter(x => x.hits.length || x.recorded || (age && window[x.key]));
  const next = age?.milestones[0];

  const record = (x: Track) => { upsert('championships', { id: uid(), dogId: dog.id, country: 'Polska', title: x.title }); toast(`Dopisano: ${x.title}`); };
  const remindTitle = `${dog.name}: od dziś liczy się ostatnie CWC do Championa Polski`;
  const reminded = (d?: string) => state.reminders.some(r => r.title === remindTitle && r.date === d);
  const remind = (d: string) => { upsert('reminders', { id: uid(), title: remindTitle, date: d, dogId: dog.id, done: false, notes: 'Wystawa w Polsce, klasa pośrednia / otwarta / użytkowa / championów, sędzia inny niż przy wcześniejszych CWC.' }); toast(`Przypomnienie ustawione na ${fmtDate(d)}`); };

  return (
    <Card title="Droga do championatu" icon={<Route size={18} />}>
      {age ? (
        <div className="cp-age">
          <div><b>{age.stage}</b><small className="muted"> · {ageText(dog.birthDate)}</small></div>
          {age.classes.length > 0 && <div className="cp-classes">{age.classes.map(c => <span key={c} className="badge gray">{c.replace('Klasa ', '')}</span>)}</div>}
          {next && <small className="muted">Od {fmtDate(next.date)}: {next.label}.</small>}
        </div>
      ) : <small className="muted">Uzupełnij datę urodzenia psa, żeby policzyć wiek i klasy.</small>}

      {visible.length === 0 && <small className="muted" style={{ display: 'block', marginTop: 10 }}>Dodaj wystawę z tytułem lub CWC (z nazwiskiem sędziego) – policzymy, ile brakuje do championatu.</small>}

      <div className="cp-tracks">
        {visible.map(x => (
          <div key={x.key} className={`cp-track ${x.done || x.recorded ? 'ok' : ''}`}>
            <div className="row between" style={{ gap: 8, alignItems: 'flex-start' }}>
              <div><b><Award size={16} /> {x.title}</b><small className="muted" style={{ display: 'block' }}>3 × {x.award} od 3 różnych sędziów</small></div>
              <div className="cp-dots" aria-label={`${x.progress} z 3`}>{[0, 1, 2].map(i => <i key={i} className={i < x.progress ? 'on' : ''} />)}<small>{x.progress}/3</small></div>
            </div>

            <ul className="cp-checks">
              <li className={x.judges.length >= 3 ? 'ok' : ''}>{x.judges.length >= 3 ? <Check size={14} /> : <CircleDashed size={14} />} Różni sędziowie: {x.judges.length ? x.judges.join(', ') : 'brak'}</li>
              {x.key !== 'grand' && <li className={x.hasHigh ? 'ok' : ''}>{x.hasHigh ? <Check size={14} /> : <CircleDashed size={14} />} Wystawa międzynarodowa, klubowa lub specjalistyczna</li>}
              {x.key === 'pl' && <li className={x.done ? 'ok' : ''}>{x.done ? <Check size={14} /> : <CircleDashed size={14} />} 6 miesięcy między pierwszym a ostatnim CWC{x.earliestLast && !x.done ? ` – ostatnie najwcześniej ${fmtDate(x.earliestLast)}` : ''}</li>}
              {x.key === 'grand' && <li><CircleDashed size={14} /> Po Championie Polski, klasa championów, wystawa międzynarodowa lub championów</li>}
            </ul>

            {x.hits.length > 0 && <div className="cp-hits">{x.hits.map(h => <div key={h.show.id}><span>{fmtDate(h.show.date)}</span> {h.show.city || h.show.country} · {h.show.rank.replace('Wystawa ', '')}{h.judge ? ` · ${h.judge}` : <em> · brak sędziego</em>}</div>)}</div>}

            {x.done && <div className="cp-done"><Check size={16} /> Warunki spełnione {fmtDate(x.doneDate)}. Złóż wniosek o dyplom w <a href="https://www.e-zkwp.pl/" target="_blank" rel="noopener">e-zkwp.pl <ExternalLink size={12} /></a></div>}
            {!x.done && x.tips.map((tip, i) => <small key={i} className="cp-tip">{tip}</small>)}

            <div className="row" style={{ gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
              {x.done && !x.recorded && <button className="btn sm" onClick={() => record(x)}><Plus size={14} /> Dopisz do championatów</button>}
              {x.recorded && <span className="badge">W championatach</span>}
              {x.key === 'pl' && !x.done && x.earliestLast && x.earliestLast > t && <button className="btn secondary sm" disabled={reminded(x.earliestLast)} onClick={() => remind(x.earliestLast!)}><BellPlus size={14} /> {reminded(x.earliestLast) ? 'Przypomnienie ustawione' : `Przypomnij ${fmtDate(x.earliestLast)}`}</button>}
            </div>
          </div>
        ))}
      </div>
      <small className="muted" style={{ display: 'block', marginTop: 10 }}>Wyliczenie wg zasad ZKwP na podstawie wystaw w Polsce. Regulamin nie wyznacza terminu, do którego trzeba zdobyć ostatnie CWC – liczy się minimalny odstęp 6 miesięcy. Tytuł zatwierdza ZG ZKwP na wniosek właściciela.</small>
    </Card>
  );
}
