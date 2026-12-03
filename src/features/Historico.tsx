import { useState } from 'react'
import { useData } from '../ui/data'
import { Seg, Select, SubjectName } from '../ui/kit'
import { SessionRows } from '../ui/SessionRows'
import { SessionEditor } from '../ui/SessionEditor'
import { useSubjectOptions, useTagOptions } from './Painel'
import { groupBy, hm, inRange, matches, noFilter, pct, totals, type Entry } from '../domain/stats'
import { addDays, addMonths, daysBetween, DOW, longDay, monday, monthEnd, monthName, monthOf, monthStart, today, weekday } from '../domain/dates'

export function Historico({ go }: { go: (h: string) => void }) {
  const d = useData(), [v, setV] = useState<'lista' | 'semana' | 'mes'>('semana'), [ref, setRef] = useState(today()), [day, setDay] = useState(today()), [s, setS] = useState(''), [tag, setTag] = useState(''), [n, setN] = useState(30), [add, setAdd] = useState(false), tagOpts = useTagOptions(), subOpts = useSubjectOptions()
  const all = d.entries.filter(e => matches(e, { ...noFilter(), subjects: new Set(s ? [s] : []), tags: new Set(tag ? [tag] : []) }, d.groupOf))
  const from = v === 'semana' ? monday(ref) : monthStart(monthOf(ref)), to = v === 'semana' ? addDays(from, 6) : monthEnd(monthOf(ref)), L = v === 'lista' ? all : inRange(all, from, to), days = daysBetween(from, to), on = (x: string) => L.filter(e => e.study_day === x)
  const subj = (a: Entry[]) => [...groupBy(a, 'subject', d.groupOf)].map(([k, x]) => ({ id: k.slice(2), a: x, t: totals(x) })).sort((x, y) => y.t.ms - x.t.ms || y.t.q - x.t.q), G = subj(L), color = (id: string) => ({ ['--c' as string]: d.subj.get(id)!.color })
  const move = (k: number) => { const r = k === 0 ? today() : v === 'semana' ? addDays(ref, 7 * k) : monthStart(addMonths(monthOf(ref), k)); setRef(r); setDay(r) }
  return <><div className="row sp"><h1>Histórico</h1><div className="row"><button onClick={() => setAdd(true)}>Nova sessão</button><button onClick={() => go('ajustes')}>Backup e conta</button></div></div>
    <div className="row"><Seg label="Visão" value={v} options={[['lista', 'Lista'], ['semana', 'Semana'], ['mes', 'Mês']]} onChange={setV} /><Select label="Matéria" value={s} onChange={setS} options={subOpts} /><Select label="Tag" value={tag} onChange={setTag} options={tagOpts} /></div>
    {v !== 'lista' && <div className="row mt"><button aria-label="Período anterior" onClick={() => move(-1)}>‹</button><b>{v === 'semana' ? longDay(from) + ' a ' + longDay(to) : monthName(monthOf(ref))}</b><button aria-label="Próximo período" onClick={() => move(1)}>›</button><button onClick={() => move(0)}>Hoje</button></div>}
    {v === 'lista' && <><p className="mut mt">{L.length} sessões, mostrando {Math.min(n, L.length)}</p><section className="box"><SessionRows list={L.slice(0, n)} />{L.length > n && <button onClick={() => setN(n + 50)}>Mostrar mais</button>}</section></>}
    {v === 'semana' && <section className="box wk"><table className="hide"><thead><tr><th>Matéria</th>{days.map((x, i) => <th className="n" key={x}>{DOW[i]} {Number(x.slice(8))}</th>)}<th className="n">Total</th></tr></thead><tbody>
      {G.map(g => <tr key={g.id}><td><SubjectName id={g.id} /></td>{days.map(x => { const t = totals(g.a.filter(e => e.study_day === x)); return <td className="n" key={x}>{t.n > 0 && <span className="cell" style={color(g.id)}>{hm(t.ms)}{t.q > 0 && <><br /><small>{pct(t.acc)}</small></>}</span>}</td> })}<td className="n"><b>{hm(g.t.ms)}</b><br /><small>{pct(g.t.acc)}</small></td></tr>)}
      <tr><td>Total do dia</td>{days.map(x => { const t = totals(on(x)); return <td className="n" key={x}>{hm(t.ms)}<br /><small>{pct(t.acc)}</small></td> })}<td className="n"><b>{hm(totals(L).ms)}</b><br /><small>{pct(totals(L).acc)}</small></td></tr></tbody></table>
      <div className="only">{days.map((x, i) => <div key={x}><div className="row sp mt"><b>{DOW[i]}, {longDay(x)}</b><span>{hm(totals(on(x)).ms)}</span></div>{subj(on(x)).map(g => <div className="row sp" style={{ flexWrap: 'nowrap' }} key={g.id}><span><SubjectName id={g.id} /></span><span className="n">{hm(g.t.ms)}{g.t.q ? `, ${g.t.correct}/${g.t.q}` : ''}</span></div>)}{!on(x).length && <span className="mut">Sem estudo</span>}</div>)}</div></section>}
    {v === 'mes' && <><section className="box"><div className="cal">{DOW.map(x => <span key={x}>{x}</span>)}{Array.from({ length: weekday(from) }, (_, i) => <span key={'v' + i} />)}{days.map(x => {
      const g = subj(on(x)), t = totals(on(x))
      return <button key={x} aria-pressed={x === day} aria-label={longDay(x) + ': ' + (g.map(y => d.subj.get(y.id)!.name + ' ' + hm(y.t.ms)).join(', ') || 'sem estudo')} onClick={() => setDay(x)}><em><b>{Number(x.slice(8))}</b><span className="hide">{t.n ? hm(t.ms) : ''}</span></em><span className="hide">{t.q ? pct(t.acc) + ' acerto' : ''}</span>{g.slice(0, 3).map(y => <i key={y.id} style={color(y.id)}>{d.subj.get(y.id)!.name}</i>)}{g.length > 3 && <span className="hide">+{g.length - 3}</span>}</button>
    })}</div></section>{day >= from && day <= to && <section className="box"><h2>{longDay(day)}</h2>{on(day).length ? <SessionRows list={on(day)} /> : <p>Sem estudo neste dia.</p>}</section>}</>}
    {v !== 'lista' && <section className="box"><h2>Matérias no período</h2>{G.length ? <table><thead><tr><th>Matéria</th><th className="n">Dias</th><th className="n hide">Sessões</th><th className="n">Horas</th><th className="n">Feitas</th><th className="n">Acerto</th></tr></thead><tbody>{G.map(g => <tr key={g.id}><td><SubjectName id={g.id} /></td><td className="n">{g.t.days}</td><td className="n hide">{g.t.n}</td><td className="n">{hm(g.t.ms)}</td><td className="n">{g.t.q}</td><td className="n">{pct(g.t.acc)}</td></tr>)}</tbody></table> : <p>Nenhuma sessão neste período.</p>}{!s && !tag && G.length > 0 && <p className="mut mt">Sem estudo: {d.active.filter(x => !G.some(g => g.id === x.id)).map(x => x.name).join(', ') || 'nenhuma matéria'}.</p>}</section>}
    {add && <SessionEditor onClose={() => setAdd(false)} />}</>
}
