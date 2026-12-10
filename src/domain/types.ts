/** Shape of each table. Changed here? Also change validate.ts and add a migration in supabase/migrations. */
export interface Base {
  id: string
  updated_at: string
  deleted_at: string | null
  device_id: string
}
export interface Subject extends Base {
  name: string
  color: string
  archived: boolean
  sort: number
}
export interface Exam extends Base {
  name: string
  board: string
  exam_date: string | null
}
export interface ExamSubject extends Base {
  exam_id: string
  subject_id: string
  weight: number
}
export interface TagGroup extends Base {
  name: string
  sort: number
}
export interface Tag extends Base {
  group_id: string
  name: string
  archived: boolean
}
export interface Session extends Base {
  subject_id: string
  started_at: string
  study_day: string
  duration_ms: number
  questions: number
  correct: number
  note: string
}
export interface SessionTag extends Base {
  session_id: string
  tag_id: string
}
export interface MockExam extends Base {
  exam_id: string | null
  date: string
  name: string
  board: string
  duration_min: number
}
export interface MockResult extends Base {
  mock_exam_id: string
  subject_id: string
  questions: number
  correct: number
}
export interface Flashcard extends Base {
  subject_id: string
  front: string
  back: string
  initial_level: number
}
export interface FlashcardTag extends Base {
  flashcard_id: string
  tag_id: string
}
export type Rating = 1 | 3 | 4
export interface Review extends Base {
  flashcard_id: string
  rating: Rating
  reviewed_at: string
  kind: 'fsrs' | 'repeat' | 'free'
  retention: number
}
export interface ActiveTimer extends Base {
  session_id: string
  subject_id: string | null
  running_since: string | null
  accumulated_ms: number
  started_at: string | null
}
export interface Settings extends Base {
  active_exam_id: string | null
  daily_goal_min: number
  pomodoro_min: number
  retention: number
}

export interface Rows {
  subjects: Subject
  exams: Exam
  exam_subjects: ExamSubject
  tag_groups: TagGroup
  tags: Tag
  study_sessions: Session
  session_tags: SessionTag
  mock_exams: MockExam
  mock_exam_results: MockResult
  flashcards: Flashcard
  flashcard_tags: FlashcardTag
  flashcard_reviews: Review
  active_timer: ActiveTimer
  settings: Settings
}
export type Table = keyof Rows
/** Push order: parents before children. */
export const TABLES: Table[] = [
  'subjects',
  'exams',
  'exam_subjects',
  'tag_groups',
  'tags',
  'study_sessions',
  'session_tags',
  'mock_exams',
  'mock_exam_results',
  'flashcards',
  'flashcard_tags',
  'flashcard_reviews',
  'active_timer',
  'settings',
]
/** What the caller provides; the repository fills in the rest. */
export type Draft<T extends Table> = Omit<Rows[T], 'updated_at' | 'deleted_at' | 'device_id'> & {
  deleted_at?: string | null
}
export type AnyRow = Base & Record<string, unknown>
