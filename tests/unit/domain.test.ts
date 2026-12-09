import { describe, expect, it } from 'vitest'
import * as D from '../../src/domain/dates'
import * as T from '../../src/domain/timer'
import * as S from '../../src/domain/stats'
import * as R from '../../src/domain/srs'
import { problem } from '../../src/domain/validate'
import { checkQA } from '../../src/ui/kit'
import { checkConfig } from '../../src/sync/supabase'
import type { Rating, Review } from '../../src/domain/types'

const H = 3600_000
let n = 0
const entry = (o: Partial<S.Entry>): S.Entry => ({ id: String(n++), subject_id: 'a', started_at: '2026-11-10T15:00:00.000Z', study_day: '2026-11-10', duration_ms: 0, questions: 0, correct: 0, note: '', tags: [], updated_at: '', deleted_at: null, device_id: '', ...o })

describe('datas', () => {
  it('usa o dia de São Paulo, não o UTC', () => { expect(D.dayOf('2026-11-11T02:30:00Z')).toBe('2026-11-10'); expect(D.dayOf('2026-11-11T03:00:00Z')).toBe('2026-11-11') })
  it('vira mês, ano e bissexto', () => { expect(D.addDays('2026-12-31', 1)).toBe('2027-01-01'); expect(D.monthEnd('2028-02')).toBe('2028-02-29'); expect(D.addMonths('2026-01', -1)).toBe('2025-12') })
  it('semana começa na segunda', () => { expect(D.weekday('2026-11-30')).toBe(0); expect(D.monday('2026-12-06')).toBe('2026-11-30') })
  it('recusa datas que não existem', () => { for (const x of ['2026-02-30', '2026-13-01', 'x', '', null]) expect(D.isDay(x)).toBe(false) })
})
describe('cronômetro', () => {
  const t0 = Date.parse('2026-11-10T10:00:00Z')
  it('conta por horário, mesmo com o app fechado', () => { const t = T.play(T.emptyTimer('s', 'a'), t0); expect(T.elapsed(JSON.parse(JSON.stringify(t)), t0 + 8 * H)).toBe(8 * H) })
  it('pausa, continua e não perde o início', () => {
    let t = T.play(T.emptyTimer('s', 'a'), t0); t = T.pause(t, t0 + 1000); expect(T.elapsed(t, t0 + 9e9)).toBe(1000)
    t = T.play(t, t0 + 5000); expect(T.elapsed(t, t0 + 7000)).toBe(3000); expect(t.started_at).toBe('2026-11-10T10:00:00.000Z')
  })
  it('play repetido não reinicia; pausar parado não soma', () => { const t = T.play(T.emptyTimer('s', 'a'), t0); expect(T.play(t, t0 + 5000)).toEqual(t); const p = T.pause(t, t0 + 1000); expect(T.pause(p, t0 + 9000)).toEqual(p) })
  it('relógio do aparelho para trás não dá tempo negativo', () => expect(T.elapsed(T.play(T.emptyTimer('s', 'a'), t0), t0 - H)).toBe(0))
  it('pomodoro só conta blocos', () => { expect(T.blocks(49 * 60000, 25)).toBe(1); expect(T.blocks(50 * 60000, 25)).toBe(2); expect(T.blocks(1e9, 0)).toBe(0) })
  it('avisa depois de 3 horas ligado', () => { const t = T.play(T.emptyTimer('s', 'a'), t0); expect(T.maybeForgotten(t, t0 + 3 * H)).toBe(false); expect(T.maybeForgotten(t, t0 + 3 * H + 1)).toBe(true) })
})
describe('contas do painel', () => {
  it('soma questões; não faz média de percentuais', () => { const t = S.totals([entry({ questions: 10, correct: 10 }), entry({ questions: 90, correct: 45 })]); expect(t.acc).toBe(.55); expect(t.q).toBe(100) })
  it('só questões não vira dia estudado', () => { const t = S.totals([entry({ questions: 5, correct: 1 }), entry({ study_day: '2026-11-11', duration_ms: H })]); expect(t.days).toBe(1); expect(t.perDay).toBe(H) })
  it('sem questões, acerto é vazio e não zero', () => { expect(S.totals([entry({ duration_ms: H })]).acc).toBeNull(); expect(S.pct(null)).toBe('–') })
  it('meta e real pelo peso', () => {
    const b = S.balance([entry({ duration_ms: 3 * H }), entry({ subject_id: 'b', duration_ms: H })], new Map([['a', 1], ['b', 1]])), B = b.find(x => x.subject_id === 'b')!
    expect([B.goal, B.real, B.late]).toEqual([.5, .25, true]); expect(b.find(x => x.subject_id === 'a')!.late).toBe(false)
  })
  it('exatos 5 pontos não alertam; acima, sim', () => {
    const w = new Map([['a', 1], ['b', 1]]), f = (b: number) => S.balance([entry({ duration_ms: (100 - b) * H }), entry({ subject_id: 'b', duration_ms: b * H })], w).find(x => x.subject_id === 'b')!.late
    expect(f(45)).toBe(false); expect(f(44)).toBe(true)
  })
  it('dias seguidos: conta até ontem se hoje está zerado e para no buraco', () => {
    const e = (study_day: string, duration_ms = H) => entry({ study_day, duration_ms })
    expect(S.streak([e('2026-12-07'), e('2026-12-08')], '2026-12-09')).toBe(2)
    expect(S.streak([e('2026-12-07'), e('2026-12-09')], '2026-12-09')).toBe(1)
    expect(S.streak([e('2026-12-08', 0)], '2026-12-09')).toBe(0)
  })
  it('matéria fora do concurso não distorce o real', () => expect(S.balance([entry({ duration_ms: H }), entry({ subject_id: 'z', duration_ms: 9 * H })], new Map([['a', 2]])).find(x => x.subject_id === 'a')!.real).toBe(1))
  it('mês sem estudo não alerta nem quebra', () => { const b = S.balance([], new Map([['a', 1]]))[0]!; expect([b.real, b.late]).toEqual([0, false]) })
  const g = (t: string) => t[0]
  it('filtros: E entre categorias, OU/E dentro', () => {
    const x = entry({ tags: ['x1', 'y1'] }), f = (tags: string[], mode: 'any' | 'all' = 'any') => S.matches(x, { ...S.noFilter(), tags: new Set(tags), mode }, g)
    expect(f(['x1', 'y1'])).toBe(true); expect(f(['x1', 'x2'])).toBe(true); expect(f(['x1', 'x2'], 'all')).toBe(false); expect(f(['x1', 'y2'])).toBe(false)
  })
  it('sessão com duas tags entra nos dois grupos; sem tag tem grupo próprio', () => { const m = S.groupBy([entry({ tags: ['x1', 'x2'] }), entry({})], 'x', g); expect([...m.keys()]).toEqual(['t:x1', 't:x2', 't:']) })
  it('grupos por semana somam o total', () => { const a = Array.from({ length: 40 }, (_, i) => entry({ study_day: D.addDays('2026-10-01', i), duration_ms: i * 60000 })); expect(S.sum([...S.groupBy(a, 'week', g).values()].flat(), x => x.duration_ms)).toBe(S.totals(a).ms) })
  it('período anterior tem o mesmo tamanho', () => expect(S.prevRange('2026-11-01', '2026-11-30')).toEqual({ from: '2026-10-02', to: '2026-10-31' }))
  it('diferença em pontos percentuais', () => expect(S.accDelta(S.totals([entry({ questions: 10, correct: 8 })]), S.totals([entry({ questions: 10, correct: 5 })]))).toBe(30))
  it('série: dia, semana ou mês, sem buraco', () => { expect(S.series([], '2026-11-01', '2026-11-07', 'h').points).toHaveLength(7); expect(S.series([], '2026-10-01', '2026-12-03', 'h').unit).toBe('week'); expect(S.series([], '2025-01-15', '2026-12-03', 'h').points).toHaveLength(24) })
  it('formata horas sem virar 1h60', () => { expect(S.hm(59.6 * 60000)).toBe('1h00'); expect(S.hm(0)).toBe('0h00'); expect(S.clock(3661000)).toBe('01:01:01') })
})
describe('questões', () => {
  it.each([['10', '11', true], ['10', '', true], ['-1', '0', true], ['1.5', '1', true], ['abc', '', true], ['', '3', true], ['10', '0', false], ['', '', false], ['10', '10', false]])('feitas %s, acertos %s: erro=%s', (a, b, bad) => expect(!!checkQA(a, b).error).toBe(bad))
})
describe('flashcards', () => {
  const rev = (day: string, rating: Rating, o: Partial<Review> = {}): Review => ({ id: day + rating, flashcard_id: 'c', rating, reviewed_at: day + 'T15:00:00.000Z', kind: 'fsrs', retention: .9, updated_at: '', deleted_at: null, device_id: '', ...o })
  it('novo está disponível hoje', () => { const s = R.replay([]); expect(R.dueIn(s, '2026-11-10')).toBe(0); expect(s.card).toBeNull() })
  it('difícil volta amanhã; fácil depois do médio', () => { const s = R.replay([]), now = new Date('2026-11-10T15:00:00Z'); expect(R.preview(s, 1, .9, now)).toBe(1); expect(R.preview(s, 4, .9, now)).toBeGreaterThan(R.preview(s, 3, .9, now)) })
  it('a prévia é a data que acontece', () => { const s0 = R.replay([rev('2026-11-01', 3)]), p = R.preview(s0, 4, .9, new Date('2026-11-10T15:00:00.000Z')); expect(R.replay([rev('2026-11-01', 3), rev('2026-11-10', 4)]).due).toBe(D.addDays('2026-11-10', p)) })
  it('acertos seguidos aumentam o intervalo; meta maior reduz', () => { const a = R.replay([rev('2026-11-01', 3), rev('2026-11-04', 3)]); expect(D.diffDays('2026-11-04', a.due!)).toBeGreaterThan(3); const now = new Date('2026-11-20T15:00:00Z'); expect(R.preview(a, 3, .95, now)).toBeLessThan(R.preview(a, 3, .85, now)) })
  it('ordem de chegada não muda o resultado (dois aparelhos)', () => { const x = [rev('2026-11-01', 3), rev('2026-11-04', 1), rev('2026-11-05', 4)]; expect(R.replay([...x].reverse())).toEqual(R.replay(x)) })
  it('livre, repetição e desfeita não mudam a data', () => { const a = R.replay([rev('2026-11-01', 3)]); expect(R.replay([rev('2026-11-01', 3), rev('2026-11-02', 1, { kind: 'free' }), rev('2026-11-03', 1, { kind: 'repeat' }), rev('2026-11-04', 1, { deleted_at: 'x' })])).toEqual(a) })
  const view = (id: string, tags: string[], state = R.replay([]), initial_level = 1): R.CardView => ({ card: { id, subject_id: 's' + id[0], front: '', back: '', initial_level, updated_at: '', deleted_at: null, device_id: '' }, tags, state })
  it('filtra por matéria, tags e tipo', () => {
    const all = [view('a', ['x', 'y']), view('b', ['x'], R.replay([rev('2026-11-09', 1)])), view('c', [])], f = (o: Partial<R.CardFilter>) => R.selectCards(all, { subjects: new Set(), tags: new Set(), mode: 'any', pick: 'all', ...o }, '2026-11-09').map(v => v.card.id).join('')
    expect(f({})).toBe('abc'); expect(f({ tags: new Set(['x', 'y']) })).toBe('ab'); expect(f({ tags: new Set(['x', 'y']), mode: 'all' })).toBe('a'); expect(f({ pick: 'hard' })).toBe('b'); expect(f({ pick: 'new' })).toBe('ac'); expect(f({ pick: 'due' })).toBe('ac'); expect(f({ subjects: new Set(['sc']) })).toBe('c')
  })
  it('ordem: quase esquecido, depois novos difíceis', () => expect(R.smartOrder([view('a', [], undefined, 2), view('b', [], undefined, 0), view('c', [], R.replay([rev('2026-11-01', 3)]))], new Date('2026-11-20')).map(v => v.card.id).join('')).toBe('cba'))
  it('embaralhar não perde cards', () => expect(R.shuffle([1, 2, 3, 4, 5]).sort()).toEqual([1, 2, 3, 4, 5]))
  it('colar vários acusa a linha errada', () => expect(R.parseBulk('a ; b\n\nc\r\nd ; e; f')).toEqual({ ok: [{ front: 'a', back: 'b' }, { front: 'd', back: 'e; f' }], bad: [3] }))
})
describe('segurança', () => {
  it('recusa a chave secreta do Supabase', () => {
    const jwt = (role: string) => 'eyJhbGciOiJIUzI1NiJ9.' + btoa(JSON.stringify({ role })).replace(/=/g, '') + '.assinatura', url = 'https://x.supabase.co'
    expect(() => checkConfig({ url, key: jwt('service_role') })).toThrow('secreta'); expect(() => checkConfig({ url, key: 'sb_secret_' + 'a'.repeat(30) })).toThrow('secreta'); expect(checkConfig({ url: url + '/', key: jwt('anon') }).url).toBe(url); expect(() => checkConfig({ url: 'http://x.com', key: jwt('anon') })).toThrow('https')
  })
  it('valida cada campo', () => { const ok = { id: '6f1c2a52-7d3e-4b54-9c1b-2f8f7a3d9e10', updated_at: '2026-01-01T00:00:00.000Z', deleted_at: null, device_id: 'd', name: 'A', color: '#112233', archived: false, sort: 0 }; expect(problem('subjects', ok)).toBeNull(); for (const bad of [{ name: ' ' }, { color: 'red;' }, { id: '1' }, { sort: 1.5 }, { updated_at: 'ontem' }]) expect(problem('subjects', { ...ok, ...bad })).not.toBeNull() })
})
