import { v4, v5 } from 'uuid'
import type { DB } from './db'
import { TABLES, type AnyRow, type Draft, type Rating, type Rows, type Session, type Table } from '../domain/types'
import { clean, problem } from '../domain/validate'
import { dayOf, noon } from '../domain/dates'
import { elapsed, emptyTimer, pause, play, type TimerState } from '../domain/timer'

const NS = '6f1c2a52-7d3e-5b54-9c1b-2f8f7a3d9e10'
/** Same text, same id: two offline devices never create duplicates. */
export const fixedId = (...parts: string[]) => v5(parts.join('/'), NS)
export const newId = () => v4()
export const TIMER_ID = fixedId('timer'),
  SETTINGS_ID = fixedId('settings')
export const COLORS = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263']
/** Old timestamp: any change made on another device beats first-run defaults. */
export const EPOCH = '2000-01-01T00:00:00.000Z'
/** Optional demo content offered on the welcome screen. Fixed ids, so loading it twice is harmless. */
export const SAMPLE = {
  project: 'Sample exam',
  subjects: [
    ['Math', 3],
    ['Economics', 3],
    ['Law', 2],
    ['English', 2],
    ['Logic', 2],
    ['Accounting', 1],
  ] as [string, number][],
}
export const SAMPLE_EXAM = fixedId('exam', 'sample')

export class Repo {
  constructor(
    readonly db: DB,
    private clock: () => number = Date.now,
  ) {}
  now() {
    return this.clock()
  }
  nowIso() {
    return new Date(this.clock()).toISOString()
  }

  /** First run on a device: only the settings row and the timer row. Safe to run again. */
  async init() {
    await this.db.atomic(async () => {
      if (!(await this.db.get('device_id'))) await this.db.set('device_id', newId())
      if (await this.db.get('seeded')) return
      await this.seed([
        ['active_timer', { id: TIMER_ID, ...emptyTimer(fixedId('first-session'), null) }],
        ['settings', { id: SETTINGS_ID, active_exam_id: null, daily_goal_min: 120, pomodoro_min: 25, retention: 0.9 }],
      ])
      await this.db.set('seeded', true)
    })
  }
  /** Writes default rows with an old timestamp, skipping rows that already exist. */
  async seed(rows: [Table, Record<string, unknown>][]) {
    await this.db.atomic(async () => {
      for (const [t, r] of rows)
        if (!(await this.db.rows(t).get(r.id as string))) {
          await this.db.rows(t).put({ deleted_at: null, device_id: 'seed', updated_at: EPOCH, ...r } as AnyRow)
          await this.enqueue(t, r.id as string)
        }
    })
  }
  /** Sample subjects linked to a sample project, so a new user can explore the app right away. */
  async loadSample() {
    await this.db.atomic(async () => {
      const n = await this.db.rows('subjects').count()
      if (!(await this.db.rows('exams').get(SAMPLE_EXAM)))
        await this.put('exams', { id: SAMPLE_EXAM, name: SAMPLE.project, board: '', exam_date: null })
      for (const [i, [name, weight]] of SAMPLE.subjects.entries()) {
        const id = fixedId('subject', 'sample', name)
        if (!(await this.db.rows('subjects').get(id)))
          await this.put('subjects', {
            id,
            name,
            color: COLORS[(n + i) % COLORS.length]!,
            archived: false,
            sort: n + i,
          })
        await this.setWeight(SAMPLE_EXAM, id, weight)
      }
      await this.setSettings({ active_exam_id: SAMPLE_EXAM })
    })
  }
  private enqueue(table: Table, id: string) {
    return this.db.outbox.put({ key: table + ':' + id, table, id, error: null })
  }

  async put<T extends Table>(table: T, draft: Draft<T>) {
    return this.db.atomic(async () => {
      const id = draft.id,
        old = await this.db.rows(table).get(id)
      const at = Math.max(this.now(), old ? Date.parse(old.updated_at) + 1 : 0)
      const row = clean(table, {
        ...draft,
        deleted_at: draft.deleted_at ?? null,
        updated_at: new Date(at).toISOString(),
        device_id: await this.db.get('device_id'),
      })
      const p = problem(table, row)
      if (p) throw Error(p)
      await this.db.rows(table).put(row)
      await this.enqueue(table, id)
      return row as unknown as Rows[T]
    })
  }
  async patch<T extends Table>(table: T, id: string, change: Partial<Rows[T]>) {
    return this.db.atomic(async () => {
      const old = await this.db.rows(table).get(id)
      if (!old) throw Error('Item not found.')
      return this.put(table, { ...old, ...change } as unknown as Draft<T>)
    })
  }
  remove(table: Table, id: string) {
    return this.patch(table, id, { deleted_at: this.nowIso() } as never)
  }

  /** Links a set of tags to a session or a flashcard. */
  private async setTags(table: 'session_tags' | 'flashcard_tags', owner: string, tags: string[]) {
    const key = table === 'session_tags' ? 'session_id' : 'flashcard_id',
      want = new Set(tags)
    const now = (await this.db.rows(table).toArray()).filter(r => r[key] === owner)
    for (const r of now) if (!r.deleted_at && !want.has(r.tag_id as string)) await this.remove(table, r.id)
    for (const tag_id of want)
      if (!now.some(r => r.tag_id === tag_id && !r.deleted_at))
        await this.put(table, { id: fixedId(table, owner, tag_id), [key]: owner, tag_id } as never)
  }

  // ---- subjects, projects and tags
  async unique(table: 'subjects' | 'tags' | 'tag_groups' | 'exams', name: string, id?: string, group?: string) {
    const n = name.trim().toLocaleLowerCase()
    if (!n) throw Error('Enter a name.')
    const same = (await this.db.rows(table).toArray()).find(
      r =>
        !r.deleted_at &&
        r.id !== id &&
        (r.name as string).toLocaleLowerCase() === n &&
        (!group || r.group_id === group),
    )
    if (same)
      throw Error(
        same.archived
          ? 'That name already exists among archived items. Restore it instead.'
          : 'That name already exists.',
      )
  }
  /** A subject starts unlinked. Weights only exist inside a project (setWeight). */
  async addSubject(name: string, color?: string) {
    return this.db.atomic(async () => {
      await this.unique('subjects', name)
      const n = await this.db.rows('subjects').count()
      return this.put('subjects', {
        id: newId(),
        name: name.trim(),
        color: color ?? COLORS[n % COLORS.length]!,
        archived: false,
        sort: n,
      })
    })
  }
  async editSubject(id: string, name: string, color: string) {
    await this.unique('subjects', name, id)
    return this.patch('subjects', id, { name: name.trim(), color })
  }
  async archiveSubject(id: string) {
    return this.db.atomic(async () => {
      const t = await this.timer()
      if (t.subject_id === id && elapsed(t, this.now()) > 0)
        throw Error('Save or discard the timer for this subject first.')
      if ((await this.db.rows('subjects').toArray()).filter(s => !s.deleted_at && !s.archived).length < 2)
        throw Error('Keep at least one subject.')
      if (t.subject_id === id) await this.patch('active_timer', TIMER_ID, { subject_id: null })
      await this.patch('subjects', id, { archived: true })
    })
  }
  restoreSubject(id: string) {
    return this.patch('subjects', id, { archived: false })
  }
  /** A null weight removes the subject from the project. Its hours stay. */
  async setWeight(exam_id: string, subject_id: string, weight: number | null) {
    const id = fixedId('es', exam_id, subject_id)
    if (weight === null) {
      if (await this.db.rows('exam_subjects').get(id)) await this.remove('exam_subjects', id)
      return
    }
    await this.put('exam_subjects', { id, exam_id, subject_id, weight })
  }
  // Project = table `exams`. A project links subjects with weights; hours belong to the subject and count in every project that uses it.
  async addExam(name: string) {
    await this.unique('exams', name)
    return this.put('exams', { id: newId(), name: name.trim(), board: '', exam_date: null })
  }
  async editExam(id: string, name: string, exam_date: string | null) {
    await this.unique('exams', name, id)
    return this.patch('exams', id, { name: name.trim(), exam_date })
  }
  /** Deletes the project and its links. Subjects and hours stay. */
  async removeExam(id: string) {
    return this.db.atomic(async () => {
      for (const r of await this.db.rows('exam_subjects').toArray())
        if (r.exam_id === id && !r.deleted_at) await this.remove('exam_subjects', r.id)
      await this.remove('exams', id)
      if ((await this.settings()).active_exam_id === id) {
        const next = (await this.db.rows('exams').toArray()).find(e => !e.deleted_at)
        await this.setSettings({ active_exam_id: next?.id ?? null })
      }
    })
  }
  async addGroup(name: string) {
    await this.unique('tag_groups', name)
    return this.put('tag_groups', { id: newId(), name: name.trim(), sort: await this.db.rows('tag_groups').count() })
  }
  async addTag(group_id: string, name: string) {
    await this.unique('tags', name, undefined, group_id)
    return this.put('tags', { id: newId(), group_id, name: name.trim(), archived: false })
  }
  async renameTag(id: string, name: string) {
    const t = await this.db.rows('tags').get(id)
    await this.unique('tags', name, id, t?.group_id as string)
    return this.patch('tags', id, { name: name.trim() })
  }
  async settings() {
    return (await this.db.rows('settings').get(SETTINGS_ID)) as unknown as Rows['settings']
  }
  setSettings(c: Partial<Rows['settings']>) {
    return this.patch('settings', SETTINGS_ID, c)
  }

  // ---- timer
  async timer() {
    return (await this.db.rows('active_timer').get(TIMER_ID)) as unknown as Rows['active_timer']
  }
  private setTimer(t: TimerState) {
    return this.put('active_timer', {
      id: TIMER_ID,
      session_id: t.session_id,
      subject_id: t.subject_id,
      running_since: t.running_since,
      accumulated_ms: t.accumulated_ms,
      started_at: t.started_at,
    })
  }
  async play(subject_id: string) {
    return this.db.atomic(async () => {
      let t: TimerState = await this.timer()
      if (elapsed(t, this.now()) === 0 && !t.running_since)
        t = { ...t, session_id: t.started_at ? t.session_id : newId(), subject_id }
      return this.setTimer(play(t, this.now()))
    })
  }
  async pause() {
    return this.db.atomic(async () => this.setTimer(pause(await this.timer(), this.now())))
  }
  /** Switches subject. If the clock has time, saves the current session and starts a new one. */
  async switchSubject(subject_id: string) {
    return this.db.atomic(async () => {
      const t = await this.timer()
      if (t.subject_id === subject_id) return false
      const was = !!t.running_since,
        saved = elapsed(t, this.now()) > 0
      if (saved) await this.saveTimer({})
      await this.setTimer(emptyTimer(newId(), subject_id))
      if (was) await this.play(subject_id)
      return saved
    })
  }
  async saveTimer(o: { duration_ms?: number; questions?: number; correct?: number; tags?: string[]; note?: string }) {
    return this.db.atomic(async () => {
      const t = await this.timer(),
        ms = o.duration_ms ?? elapsed(t, this.now())
      if (!t.subject_id || !t.started_at) throw Error('The timer is empty.')
      await this.put('study_sessions', {
        id: t.session_id,
        subject_id: t.subject_id,
        started_at: t.started_at,
        study_day: dayOf(t.started_at),
        duration_ms: Math.round(ms),
        questions: o.questions ?? 0,
        correct: o.correct ?? 0,
        note: o.note ?? '',
      })
      await this.setTags('session_tags', t.session_id, o.tags ?? [])
      await this.setTimer(emptyTimer(newId(), t.subject_id))
      return t.session_id
    })
  }
  /** Discarding leaves a deleted marker, so the time does not come back from another device. */
  async discardTimer() {
    return this.db.atomic(async () => {
      const t = await this.timer()
      if (!t.subject_id || !t.started_at) return null
      const ms = Math.round(elapsed(t, this.now()))
      await this.put('study_sessions', {
        id: t.session_id,
        subject_id: t.subject_id,
        started_at: t.started_at,
        study_day: dayOf(t.started_at),
        duration_ms: ms,
        questions: 0,
        correct: 0,
        note: '',
        deleted_at: this.nowIso(),
      })
      await this.setTimer(emptyTimer(newId(), t.subject_id))
      return { ...t, accumulated_ms: ms }
    })
  }
  /** Undoes a discard, paused. */
  async undoDiscard(t: TimerState) {
    return this.db.atomic(async () => {
      if (elapsed(await this.timer(), this.now()) > 0) throw Error('Another timer is already running.')
      return this.setTimer({ ...t, session_id: newId(), running_since: null })
    })
  }
  async recoverDraft(id: string) {
    return this.db.atomic(async () => {
      const d = await this.db.drafts.get(id)
      if (!d?.subject_id || d.ms < 1) throw Error('Draft has no subject or time.')
      await this.put('study_sessions', {
        id: d.id,
        subject_id: d.subject_id,
        started_at: d.started_at,
        study_day: dayOf(d.started_at),
        duration_ms: Math.round(d.ms),
        questions: 0,
        correct: 0,
        note: 'Recovered',
      })
      await this.db.drafts.delete(id)
    })
  }

  // ---- sessions and questions
  async saveSession(
    s: Pick<Session, 'id' | 'subject_id' | 'study_day' | 'duration_ms' | 'questions' | 'correct' | 'note'>,
    tags: string[],
  ) {
    return this.db.atomic(async () => {
      const old = await this.db.rows('study_sessions').get(s.id)
      const started_at = old && old.study_day === s.study_day ? (old.started_at as string) : noon(s.study_day)
      await this.put('study_sessions', {
        id: s.id,
        subject_id: s.subject_id,
        started_at,
        study_day: s.study_day,
        duration_ms: s.duration_ms,
        questions: s.questions,
        correct: s.correct,
        note: s.note,
      })
      await this.setTags('session_tags', s.id, tags)
    })
  }
  async addQuestions(day: string, list: { subject_id: string; questions: number; correct: number }[], tags: string[]) {
    return this.db.atomic(async () => {
      for (const x of list)
        await this.saveSession({ id: newId(), study_day: day, duration_ms: 0, note: '', ...x }, tags)
    })
  }

  // ---- mock exams
  async saveMock(m: Draft<'mock_exams'>, results: { subject_id: string; questions: number; correct: number }[]) {
    return this.db.atomic(async () => {
      await this.put('mock_exams', m)
      const old = (await this.db.rows('mock_exam_results').toArray()).filter(
        r => r.mock_exam_id === m.id && !r.deleted_at,
      )
      const keep = results.filter(r => r.questions > 0)
      for (const r of old)
        if (!keep.some(k => k.subject_id === r.subject_id)) await this.remove('mock_exam_results', r.id)
      for (const r of keep)
        await this.put('mock_exam_results', { id: fixedId('mr', m.id, r.subject_id), mock_exam_id: m.id, ...r })
    })
  }
  async removeMock(id: string) {
    return this.db.atomic(async () => {
      for (const r of await this.db.rows('mock_exam_results').toArray())
        if (r.mock_exam_id === id && !r.deleted_at) await this.remove('mock_exam_results', r.id)
      await this.remove('mock_exams', id)
    })
  }

  // ---- flashcards (data layer only; no screen yet)
  async saveCards(
    cards: { id?: string; subject_id: string; front: string; back: string; initial_level: number }[],
    tags: string[],
  ) {
    return this.db.atomic(async () => {
      for (const c of cards) {
        const id = c.id ?? newId()
        await this.put('flashcards', {
          id,
          subject_id: c.subject_id,
          front: c.front.trim(),
          back: c.back.trim(),
          initial_level: c.initial_level,
        })
        await this.setTags('flashcard_tags', id, tags)
      }
    })
  }
  review(flashcard_id: string, rating: Rating, kind: 'fsrs' | 'repeat' | 'free', retention: number) {
    return this.put('flashcard_reviews', {
      id: newId(),
      flashcard_id,
      rating,
      kind,
      retention,
      reviewed_at: this.nowIso(),
    })
  }
  async enqueueAll() {
    await this.db.atomic(async () => {
      for (const t of TABLES) for (const r of await this.db.rows(t).toArray()) await this.enqueue(t, r.id)
    })
  }
}
