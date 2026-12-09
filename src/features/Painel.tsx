import { useState } from 'react'
import { useData } from '../ui/data'
import { Bar, Dot, LineChart, Seg, Select, SubjectChips, SubjectName, TagPicker, Tiles } from '../ui/kit'
import { accDelta, balance, groupBy, hm, inRange, matches, metricOf, noFilter, pct, prevRange, series, sum, totals, type Filter, type Metric, type Totals } from '../domain/stats'
import { addDays, addMonths, br, daysBetween, DOW, hourOf, isDay, longDay, monthEnd, monthName, monthOf, monthStart, today, weekday } from '../domain/dates'

export function Painel() {
  const [v, set] = useState<'r' | 'e'>('r')
  return <><div style={{ marginBottom: 16 }}><Seg label="Visão" value={v} options={[['r', 'Resumo'], ['e', 'Evolução']]} onChange={set} /></div>{v === 'r' ? <Resumo /> : <Evolucao />}</>
}
export const useTagOptions = (): [string, string][] => {
  const d = useData()
  return [['', 'Todas as tags'], ...d.groups.flatMap(g => d.tags.filter(t => t.group_id === g.id && !t.archived).map(t => [t.id, g.name + ': ' + t.name] as [string, string]))]
}
export const useSubjectOptions = (): [string, string][] => [['', 'Todas as matérias'], ...useData().subjects.map(x => [x.id, x.name + (x.archived ? ' (arquivada)' : '')] as [string, string])]
const nice = (v: number, s: number) => Math.max(s, Math.ceil(v / s) * s)

function Resumo() {
  const d = useData(), [m, setM] = useState(monthOf(today())), [s, setS] = useState(''), [tag, setTag] = useState(''), tagOpts = useTagOptions(), subOpts = useSubjectOptions()
  const first = d.entries.reduce((x, e) => e.study_day < x ? e.study_day : x, today()), months: string[] = []
  for (let k = monthOf(today()); k >= monthOf(first); k = addMonths(k, -1)) months.push(k)
  const f: Filter = { ...noFilter(), subjects: new Set(s ? [s] : []), tags: new Set(tag ? [tag] : []) }
  const all = d.entries.filter(e => matches(e, f, d.groupOf)), L = inRange(all, monthStart(m), monthEnd(m)), t = totals(L)
  const bal = balance(L, d.weights).sort((a, b) => d.subj.get(a.subject_id)!.sort - d.subj.get(b.subject_id)!.sort)
  const late = bal.filter(b => b.late).sort((a, b) => (b.goal - b.real) - (a.goal - a.real)), mx = Math.max(.3, ...bal.map(b => Math.max(b.goal, b.real)))
  const days = daysBetween(monthStart(m), monthEnd(m)), per = days.map(x => L.filter(e => e.study_day === x)), top = Math.max(1, ...per.map(a => sum(a, e => e.duration_ms)))
  const heat = [0, 1, 2, 3, 4, 5].map(b => DOW.map((_, w) => sum(L.filter(e => weekday(e.study_day) === w && Math.floor(hourOf(e.started_at) / 4) === b), e => e.duration_ms))), hx = Math.max(1, ...heat.flat())
  const from = addDays(today(), -69), week = (k: Metric) => series(inRange(all, from, today()), from, today(), k).points, H = week('h'), types = d.groups[0]
  const title = s ? d.subj.get(s)!.name : late.length ? 'Falta tempo em ' + late.slice(0, 2).map(b => d.subj.get(b.subject_id)!.name).join(' e ') : t.ms ? 'Estudo perto da meta' : 'Nenhum tempo neste mês'
  return <><h1>{title}</h1>
    <div className="row"><Select label="Mês" value={m} onChange={setM} options={months.map(k => [k, monthName(k)])} /><Select label="Matéria" value={s} onChange={setS} options={subOpts} /><Select label="Tag" value={tag} onChange={setTag} options={tagOpts} /><button onClick={() => { setS(''); setTag('') }}>Limpar</button></div>
    <Tiles items={[[hm(t.ms), 'horas líquidas'], [String(t.days), 'dias estudados'], [hm(t.perDay), 'média por dia estudado'], [String(t.q), 'questões'], [pct(t.acc), 'de acerto geral']]} />
    {s ? <p className="mut mt">Meta e real comparam todas as matérias. Limpe o filtro de matéria para ver o equilíbrio.</p>
      : <section className="box"><h2>Equilíbrio entre matérias{d.project ? ': ' + d.project.name : ''}</h2><p className="mut">Barra: tempo real. Risco branco: meta pelo peso do projeto. Matéria fora do projeto aparece com –.</p><table><thead><tr><th>Matéria</th><th className="hide">Meta e real</th><th className="n">Horas</th><th className="n">Meta</th><th className="n">Real</th><th className="n hide">Questões</th><th className="n">Acerto</th></tr></thead><tbody>
        {bal.map(b => <tr key={b.subject_id}><td><SubjectName id={b.subject_id} /></td><td className="hide"><Bar value={b.real / mx} mark={b.goal / mx} color={d.subj.get(b.subject_id)!.color} /></td><td className="n">{hm(b.t.ms)}</td><td className="n">{b.weight ? pct(b.goal) : '–'}</td><td className={'n' + (b.late ? ' alert' : '')}>{b.late ? '▼ ' : ''}{b.weight ? pct(b.real) : '–'}</td><td className="n hide">{b.t.q}</td><td className="n">{pct(b.t.acc)}</td></tr>)}</tbody></table></section>}
    <section className="box"><h2>Horas por dia</h2><div className="days">{per.map((a, i) => {
      const g = d.subjects.map(x => ({ x, ms: sum(a.filter(e => e.subject_id === x.id), e => e.duration_ms) })).filter(y => y.ms)
      return <div key={days[i]} title={longDay(days[i]!) + ': ' + hm(sum(a, e => e.duration_ms)) + g.map(y => '\n' + y.x.name + ' ' + hm(y.ms)).join('')}>{g.map(y => <i key={y.x.id} style={{ height: y.ms / top * 90 + '%', background: y.x.color }} />)}</div>
    })}</div><div className="dl">{days.map((x, i) => <span key={x}>{i % 5 ? '' : i + 1}</span>)}</div><div className="leg">{d.subjects.filter(x => L.some(e => e.subject_id === x.id)).map(x => <span key={x.id}><Dot s={x} />{x.name}</span>)}</div></section>
    <div className="two"><section className="box"><h2>Horas por semana</h2><p className="mut">Últimas 10 semanas. A semana atual pode estar incompleta.</p><LineChart label="Horas por semana" points={H} max={nice(Math.max(0, ...H.map(p => p.value ?? 0)), 4)} format={v => Math.round(v * 10) / 10 + 'h'} color="#338ced" /></section>
      <section className="box"><h2>Acerto por semana</h2><p className="mut">Semanas sem questões ficam de fora.</p><LineChart label="Acerto por semana" points={week('acc')} max={1} format={pct} color="#00a888" /></section></div>
    <div className="two"><section className="box"><h2>Quando você estuda</h2><p className="mut">Mais claro significa mais horas.</p><div className="heat"><span />{['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((x, i) => <span key={i}>{x}</span>)}{heat.flatMap((r, b) => [<span key={b}>{b * 4}h</span>, ...r.map((v, i) => <i key={b + '-' + i} title={hm(v)} style={{ background: `color-mix(in srgb,#84b9f3 ${Math.round(v / hx * 100)}%,#242424)` }} />)])}</div></section>
      {types && <section className="box"><h2>{types.name}</h2><p className="mut">Tempo, questões e acerto</p><table><tbody>{d.tags.filter(x => x.group_id === types.id && !x.archived).map(x => { const y = totals(L.filter(e => e.tags.includes(x.id))); return <tr key={x.id}><td>{x.name}</td><td className="n">{hm(y.ms)}</td><td className="n">{y.q} q.</td><td className="n">{pct(y.acc)}</td></tr> })}</tbody></table></section>}</div></>
}

function Evolucao() {
  const d = useData(), now = today(), [preset, setPreset] = useState('30'), [from, setFrom] = useState(addDays(now, -29)), [to, setTo] = useState(now), [f, setF] = useState<Filter>(noFilter()), [by, setBy] = useState('subject'), [met, setMet] = useState<Metric>('acc'), [row, setRow] = useState('')
  const firstDay = d.entries.reduce((x, e) => e.study_day < x ? e.study_day : x, now)
  const period = (p: string) => {
    const m = monthOf(now), last = addMonths(m, -1)
    setPreset(p); setTo(p === 'ant' ? monthEnd(last) : now)
    setFrom(p === '7' ? addDays(now, -6) : p === '30' ? addDays(now, -29) : p === 'mes' ? monthStart(m) : p === 'ant' ? monthStart(last) : firstDay)
  }
  const ok = d.entries.filter(e => matches(e, f, d.groupOf)), L = inRange(ok, from, to), pr = prevRange(from, to), full = pr.from >= firstDay, P = full ? inRange(ok, pr.from, pr.to) : [], t = totals(L), pt = totals(P)
  const G = groupBy(L, by, d.groupOf), PG = groupBy(P, by, d.groupOf), time = by === 'week' || by === 'month', MN = { acc: '% de acerto', h: 'Horas', q: 'Questões' }[met]
  const rows = [...G].map(([k, a]) => ({ k, t: totals(a) })).sort((x, y) => time ? (x.k < y.k ? -1 : 1) : (metricOf(x.t, met) ?? 1e15) - (metricOf(y.t, met) ?? 1e15)), sel = G.has(row) ? row : ''
  const name = (k: string) => k.split('|').map(p => { const id = p.slice(2); return p[0] === 's' ? d.subj.get(id)?.name : p[0] === 't' ? d.tag.get(id)?.name ?? 'Sem tag' : p[0] === 'w' ? br(id) : monthName(id) }).join(', ')
  const subjOf = (k: string) => d.subj.get(k.slice(2).split('|')[0]!)
  const ser = series(sel ? G.get(sel)! : L, from, to, met), mx = Math.max(0, ...ser.points.map(p => p.value ?? 0)), color = sel.startsWith('s:') ? subjOf(sel)!.color : '#338ced'
  const delta = (a: Totals, b: Totals) => { const x = full ? accDelta(a, b) : null; return x === null ? '–' : <span className={x > 0 ? 'good' : x < 0 ? 'alert' : ''}>{x > 0 ? '▲ +' : x < 0 ? '▼ ' : ''}{x} p.p.</span> }
  const BY: [string, string][] = [['subject', 'Matéria'], ...d.groups.map(g => [g.id, g.name] as [string, string]), ...(d.groups[0] ? [['subject+' + d.groups[0].id, 'Matéria + ' + d.groups[0].name] as [string, string]] : []), ['week', 'Semana'], ['month', 'Mês']]
  const active = f.subjects.size + f.tags.size + (f.onlyQuestions ? 1 : 0)
  return <><h1>Evolução</h1><section className="box"><div className="row"><Seg label="Período" value={preset} options={[['7', '7 dias'], ['30', '30 dias'], ['mes', 'Este mês'], ['ant', 'Mês passado'], ['tudo', 'Tudo']]} onChange={period} />
    <input type="date" aria-label="De" value={from} onChange={e => { const v = e.target.value; if (!isDay(v)) return; setFrom(v); if (v > to) setTo(v); setPreset('') }} />
    <input type="date" aria-label="Até" value={to} onChange={e => { const v = e.target.value; if (!isDay(v)) return; setTo(v); if (v < from) setFrom(v); setPreset('') }} /></div>
    <details className="mt"><summary>Filtrar matérias e tags ({active} ativos)</summary><p className="mut">Matérias</p><SubjectChips value={f.subjects} onChange={subjects => setF({ ...f, subjects })} /><TagPicker value={f.tags} onChange={tags => setF({ ...f, tags })} />
      <div className="row mt"><Select label="Tags da mesma categoria" value={f.mode} onChange={v => setF({ ...f, mode: v as 'any' | 'all' })} options={[['any', 'Qualquer tag da categoria'], ['all', 'Todas as tags da categoria']]} /><button aria-pressed={f.onlyQuestions} onClick={() => setF({ ...f, onlyQuestions: !f.onlyQuestions })}>Só sessões com questões</button></div></details>
    <div className="row mt"><label>Agrupar por<select value={by} onChange={e => { setBy(e.target.value); setRow('') }}>{BY.map(([v, x]) => <option key={v} value={v}>{x}</option>)}</select></label><label>Gráfico e ordem<select value={met} onChange={e => setMet(e.target.value as Metric)}><option value="acc">% de acerto</option><option value="h">Horas</option><option value="q">Questões</option></select></label><button onClick={() => { setF(noFilter()); setRow('') }}>Limpar filtros</button></div></section>
    <Tiles items={[[pct(t.acc), <>acerto {delta(t, pt)}</>], [String(t.q), `questões, ${t.q - t.correct} erros`], [hm(t.ms), 'horas ' + (full ? (t.ms >= pt.ms ? '+' : '-') + hm(Math.abs(t.ms - pt.ms)) : '')], [t.ms ? (t.q / (t.ms / 36e5)).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : '–', 'questões por hora de estudo'], [String(t.days), 'dias estudados']]} />
    <p className="mut mt">{full ? `Comparado com ${br(pr.from)} a ${br(pr.to)}.` : 'Sem período anterior completo para comparar.'}</p>
    <section className="box"><div className="row sp"><h2>{MN}: {sel ? name(sel) : 'total filtrado'}</h2>{sel && <button onClick={() => setRow('')}>Ver total</button>}</div><LineChart label={MN} points={ser.points} max={met === 'acc' ? 1 : nice(mx, met === 'h' ? 4 : 20)} format={met === 'acc' ? pct : v => String(Math.round(v * 10) / 10) + (met === 'h' ? 'h' : '')} color={color} /></section>
    <section className="box"><h2>Por {BY.find(x => x[0] === by)?.[1].toLowerCase()}</h2><p className="mut">{time ? 'Em ordem de data.' : 'Do menor para o maior.'} Toque numa linha para ver no gráfico.{d.groups.some(g => by.endsWith(g.id)) && ' Uma sessão com várias tags conta em cada uma.'}</p>
      {rows.length ? <table className="ev"><thead><tr><th>Grupo</th><th className="n">Horas</th><th className="n">Feitas</th><th className="n hide">Acertos</th><th className="n">Acerto</th>{!time && <th className="n">Mudança</th>}</tr></thead><tbody>
        {rows.map(r => <tr key={r.k} style={r.k === sel ? { background: 'var(--s2)' } : undefined}><td><button style={{ textAlign: 'left', background: 'none', color: 'inherit', borderColor: 'transparent', padding: '4px 0' }} aria-pressed={r.k === sel} onClick={() => setRow(r.k === sel ? '' : r.k)}>{r.k[0] === 's' && <Dot s={subjOf(r.k)} />}{name(r.k)}</button></td><td className="n">{hm(r.t.ms)}</td><td className="n">{r.t.q}</td><td className="n hide">{r.t.correct}</td><td className="n">{pct(r.t.acc)}{r.t.q > 0 && r.t.q < 20 ? ' *' : ''}</td>{!time && <td className="n">{delta(r.t, totals(PG.get(r.k) ?? []))}</td>}</tr>)}</tbody></table> : <p>Nenhuma sessão com estes filtros.</p>}
      <p className="mut mt">* Menos de 20 questões: percentual pouco confiável.</p></section></>
}
