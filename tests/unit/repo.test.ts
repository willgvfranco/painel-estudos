import { describe, expect, it } from 'vitest'
import { device } from './helpers'
import { fixedId, newId, QUESTIONS_TAG } from '../../src/db/repo'
import { checkDump } from '../../src/domain/validate'
import { dump, importCsv, parseCsv, restore, toCsv } from '../../src/db/backup'
import { DB } from '../../src/db/db'
import { Repo } from '../../src/db/repo'
import { TABLES } from '../../src/domain/types'
const DT = fixedId('subject', 'Direito Tributário'), EC = fixedId('subject', 'Economia')
const live = async (db: DB, t: string) => (await db.table(t).toArray()).filter(x => !x.deleted_at)

describe('gravação', () => {
  it('primeiro uso cria os dados iniciais uma vez só', async () => { const { db, repo } = await device(); expect(await db.table('subjects').count()).toBe(8); await repo.init(); expect(await db.table('subjects').count()).toBe(8); expect(await db.outbox.count()).toBeGreaterThan(20) })
  it('dois aparelhos novos têm os mesmos IDs iniciais', async () => { const a = await device(), b = await device(); expect((await a.db.table('tags').toCollection().primaryKeys()).sort()).toEqual((await b.db.table('tags').toCollection().primaryKeys()).sort()) })
  it('erro no meio não grava nada', async () => {
    const { db, repo } = await device(), before = await db.outbox.count()
    await expect(repo.addQuestions('2026-11-10', [{ subject_id: DT, questions: 5, correct: 4 }, { subject_id: EC, questions: 5, correct: 9 }], [])).rejects.toThrow('Acertos')
    expect(await db.table('study_sessions').count()).toBe(0); expect(await db.outbox.count()).toBe(before)
  })
  it('dados sobrevivem a fechar o banco e abrir de novo', async () => {
    const { db, repo, clock } = await device(); await repo.play(DT); db.close(); clock.add(5 * 3600_000)
    const r2 = new Repo(new DB(db.name), clock.now); await r2.saveTimer({}); expect((await live(r2.db, 'study_sessions'))[0].duration_ms).toBe(5 * 3600_000)
  })
  it('updated_at sempre cresce, mesmo se o relógio voltar', async () => { const { repo, clock } = await device(), a = await repo.addSubject('X'); clock.add(-9e8); const b = await repo.editSubject(a.id, 'Y', '#112233'); expect(b.updated_at > a.updated_at).toBe(true) })
})
describe('cronômetro gravado', () => {
  it('play, pausa, save e zera', async () => {
    const { db, repo, clock } = await device(); await repo.play(DT); clock.add(60000); await repo.pause(); clock.add(9e6); await repo.play(DT); clock.add(30000)
    const id = await repo.saveTimer({ questions: 4, correct: 3, tags: [QUESTIONS_TAG] })
    const s = await db.table('study_sessions').get(id); expect([s.duration_ms, s.questions, s.correct, s.study_day]).toEqual([90000, 4, 3, '2026-11-10'])
    const t = await repo.timer(); expect([t.accumulated_ms, t.running_since, t.session_id === id]).toEqual([0, null, false]); expect(await live(db, 'session_tags')).toHaveLength(1)
  })
  it('salvar zerado é recusado', async () => { const { repo } = await device(); await expect(repo.saveTimer({})).rejects.toThrow('zerado') })
  it('erro ao salvar mantém o tempo no relógio', async () => { const { repo, clock } = await device(); await repo.play(DT); clock.add(60000); await expect(repo.saveTimer({ questions: 1, correct: 2 })).rejects.toThrow(); expect((await repo.timer()).started_at).not.toBeNull() })
  it('trocar de matéria salva a atual e continua contando', async () => { const { db, repo, clock } = await device(); await repo.play(DT); clock.add(60000); expect(await repo.switchSubject(EC)).toBe(true); const t = await repo.timer(); expect([t.subject_id, !!t.running_since]).toEqual([EC, true]); expect((await live(db, 'study_sessions'))[0].subject_id).toBe(DT) })
  it('trocar pausado sem tempo não cria sessão', async () => { const { db, repo } = await device(); expect(await repo.switchSubject(EC)).toBe(false); expect(await live(db, 'study_sessions')).toHaveLength(0); await repo.play(EC); expect((await repo.timer()).subject_id).toBe(EC) })
  it('descartar e desfazer recupera o tempo', async () => { const { db, repo, clock } = await device(); await repo.play(DT); clock.add(60000); const old = (await repo.discardTimer())!; expect(await live(db, 'study_sessions')).toHaveLength(0); await repo.undoDiscard(old); expect((await repo.timer()).accumulated_ms).toBe(60000); await repo.saveTimer({}); expect((await live(db, 'study_sessions'))[0].duration_ms).toBe(60000) })
  it('sessão que passa da meia-noite fica no dia inicial', async () => { const { db, repo, clock } = await device(); clock.t = Date.parse('2026-11-11T02:30:00Z'); await repo.play(DT); clock.add(3600_000); await repo.saveTimer({}); expect((await live(db, 'study_sessions'))[0].study_day).toBe('2026-11-10') })
})
describe('matérias e tags', () => {
  it('nome repetido é recusado, sem ligar para maiúsculas', async () => { const { repo } = await device(); await expect(repo.addSubject(' ECONOMIA ')).rejects.toThrow('já existe'); await expect(repo.addSubject('  ')).rejects.toThrow('nome') })
  it('arquivar mantém sessões e pode voltar', async () => { const { db, repo } = await device(); await repo.addQuestions('2026-11-10', [{ subject_id: EC, questions: 5, correct: 4 }], []); await repo.archiveSubject(EC); expect((await db.table('subjects').get(EC)).archived).toBe(true); expect(await live(db, 'study_sessions')).toHaveLength(1); await repo.restoreSubject(EC); expect((await db.table('subjects').get(EC)).archived).toBe(false) })
  it('não arquiva com o cronômetro em uso nem a última matéria', async () => { const { db, repo, clock } = await device(); await repo.play(EC); clock.add(1000); await expect(repo.archiveSubject(EC)).rejects.toThrow('cronômetro'); await repo.discardTimer(); const ids = (await db.table('subjects').toArray()).map(s => s.id); for (const id of ids.slice(1)) await repo.archiveSubject(id); await expect(repo.archiveSubject(ids[0])).rejects.toThrow('pelo menos uma') })
  it('editar sessão troca tags sem duplicar', async () => { const { db, repo } = await device(), id = newId(), b = fixedId('tag', 'Tipo', 'Teoria'), s = { id, subject_id: DT, study_day: '2026-11-10', duration_ms: 1000, questions: 0, correct: 0, note: '' }; await repo.saveSession(s, [QUESTIONS_TAG]); await repo.saveSession(s, [b]); await repo.saveSession(s, [QUESTIONS_TAG, b]); expect((await live(db, 'session_tags')).map(x => x.tag_id).sort()).toEqual([QUESTIONS_TAG, b].sort()); expect(await db.table('session_tags').count()).toBe(2) })
  it('matéria nova nasce fora dos projetos', async () => { const { db, repo } = await device(), s = await repo.addSubject('Inglês'); expect((await live(db, 'exam_subjects')).filter(x => x.subject_id === s.id)).toHaveLength(0) })
  it('apagar projeto tira as ligações e escolhe outro', async () => { const { db, repo } = await device(), e = await repo.addExam('Inglês'); await repo.setSettings({ active_exam_id: e.id }); await repo.setWeight(e.id, DT, 3); await repo.removeExam(e.id); expect((await live(db, 'exam_subjects')).filter(x => x.exam_id === e.id)).toHaveLength(0); const s = await repo.settings(); expect(s.active_exam_id).not.toBe(e.id); expect(s.active_exam_id).not.toBeNull() })
  it('peso por concurso é independente e pode sair', async () => { const { db, repo } = await device(), e = await repo.addExam('Outro'); await repo.setWeight(e.id, DT, 9); expect((await live(db, 'exam_subjects')).filter(x => x.subject_id === DT).map(x => x.weight).sort()).toEqual([1, 5, 9]); await repo.setWeight(e.id, DT, null); expect((await live(db, 'exam_subjects')).filter(x => x.subject_id === DT)).toHaveLength(2) })
})
it('simulado: editar remove matérias tiradas; apagar e desfazer', async () => {
  const { db, repo } = await device(), m = { id: newId(), exam_id: null, date: '2026-11-10', name: 'S1', board: '', duration_min: 180 }
  await repo.saveMock(m, [{ subject_id: DT, questions: 10, correct: 7 }, { subject_id: EC, questions: 5, correct: 5 }]); await repo.saveMock(m, [{ subject_id: DT, questions: 10, correct: 8 }])
  expect((await live(db, 'mock_exam_results')).map(x => x.correct)).toEqual([8]); await repo.removeMock(m.id); expect(await live(db, 'mock_exam_results')).toHaveLength(0)
  await repo.saveMock(m, [{ subject_id: DT, questions: 10, correct: 8 }]); expect(await live(db, 'mock_exams')).toHaveLength(1); expect(await live(db, 'study_sessions')).toHaveLength(0)
})
async function full() {
  const d = await device(); const { repo, clock } = d
  await repo.play(DT); clock.add(3600_000); await repo.saveTimer({ questions: 10, correct: 7, tags: [QUESTIONS_TAG], note: 'com "aspas"; e ; ponto\nlinha' })
  await repo.saveMock({ id: newId(), exam_id: null, date: '2026-11-10', name: 'S1', board: 'FURB', duration_min: 180 }, [{ subject_id: EC, questions: 5, correct: 3 }])
  await repo.saveCards([{ subject_id: DT, front: 'P', back: 'R', initial_level: 0 }], [QUESTIONS_TAG]); const c = (await d.db.table('flashcards').toArray())[0]
  await repo.review(c.id, 3, 'fsrs', .9); await repo.addQuestions('2026-11-09', [{ subject_id: EC, questions: 3, correct: 0 }], []); await repo.archiveSubject(EC); await repo.addTag(fixedId('group', 'Assunto'), 'Juros'); await repo.play(DT); clock.add(5000)
  return d
}
const bare = (d: Awaited<ReturnType<typeof dump>>) => TABLES.map(t => [t, d.tables[t].map(r => ({ ...r, updated_at: 0, device_id: 0 })).sort((a, b) => a.id < b.id ? -1 : 1)])
describe('backup', () => {
  it('JSON restaura tudo num aparelho novo', async () => { const a = await full(), b = await device(a.clock), j = JSON.stringify(await dump(a.db)); await restore(b.repo, JSON.parse(j)); expect(bare(await dump(b.db))).toEqual(bare(await dump(a.db))) })
  it('restaurar duas vezes não duplica nem gera nova fila', async () => { const a = await full(), j = await dump(a.db); const b = await device(a.clock); await restore(b.repo, j); const one = bare(await dump(b.db)); await b.db.outbox.clear(); await restore(b.repo, j); expect(bare(await dump(b.db))).toEqual(one); expect(await b.db.outbox.count()).toBe(0) })
  it('traz de volta o que foi apagado', async () => { const a = await full(), j = await dump(a.db), s = (await live(a.db, 'study_sessions'))[0]; await a.repo.remove('study_sessions', s.id); await restore(a.repo, j); expect((await a.db.table('study_sessions').get(s.id)).deleted_at).toBeNull() })
  it('não derruba um cronômetro em uso', async () => { const a = await full(), j = await dump(a.db), b = await device(a.clock); await b.repo.play(EC); a.clock.add(60000); const t = await b.repo.timer(); await restore(b.repo, j); expect((await b.repo.timer()).session_id).toBe(t.session_id) })
  it.each([['vazio', {}], ['outro app', { app: 'x' }], ['nulo', null]])('recusa arquivo %s', (_n, f) => { expect(() => checkDump(f)).toThrow('não é um backup') })
  it('arquivo estragado não muda nada', async () => { const a = await full(), b = await device(a.clock), j = JSON.parse(JSON.stringify(await dump(a.db))), before = await dump(b.db); j.tables.study_sessions[0].correct = 99; await expect(restore(b.repo, j)).rejects.toThrow(); expect((await dump(b.db)).tables).toEqual(before.tables); j.tables.study_sessions[0].correct = 0; j.tables.subjects = []; await expect(restore(b.repo, j)).rejects.toThrow('incompleto') })
  it('CSV vai e volta, com aspas e quebras de linha, sem duplicar', async () => { const a = await full(), csv = await toCsv(a.db), b = await device(a.clock); expect(await importCsv(b.repo, csv)).toBe(2); expect(await importCsv(b.repo, csv)).toBe(0); expect(parseCsv(await toCsv(b.db))).toEqual(parseCsv(csv)) })
  it('CSV com erro não grava nada', async () => { const b = await device(); await expect(importCsv(b.repo, 'dia;materia;minutos;questoes;acertos;nota\n2026-11-10;Nova;30;0;0;\n2026-02-30;Nova;30;0;0;')).rejects.toThrow('linha 3'); expect(await live(b.db, 'study_sessions')).toHaveLength(0); expect(await b.db.table('subjects').count()).toBe(8) })
  it('CSV não deixa fórmula executar no Excel', async () => { const b = await device(); await b.repo.saveSession({ id: newId(), subject_id: DT, study_day: '2026-11-10', duration_ms: 60000, questions: 0, correct: 0, note: '=HYPERLINK("x")' }, []); expect(await toCsv(b.db)).toContain("'=HYPERLINK") })
})
