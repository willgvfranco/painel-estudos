import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useData, type Subject } from './data'
// ---- short notice (toast)
type Msg = { text: string; action?: { label: string; run: () => void } }
let show: (m: Msg | null) => void = () => {},
  timer = 0
export function toast(text: string, action?: Msg['action']) {
  show({ text, action })
  clearTimeout(timer)
  timer = window.setTimeout(() => show(null), action ? 7000 : 3000)
}
export function Toaster() {
  const [m, set] = useState<Msg | null>(null)
  useEffect(() => {
    show = set
  }, [])
  // The live region stays mounted so screen readers announce each new message.
  return (
    <div className="toasts" role="status" aria-live="polite">
      {m && (
        <div id="toast">
          {m.text}
          {m.action && (
            <button
              onClick={() => {
                m.action!.run()
                set(null)
              }}
            >
              {m.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
/** Runs an action and shows the error instead of swallowing it. */
export async function attempt(fn: () => Promise<unknown>, ok?: string) {
  try {
    await fn()
    if (ok) toast(ok)
    return true
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e))
    return false
  }
}
export const Dot = ({ s }: { s?: Subject }) => (
  <span className="dot" aria-hidden="true" style={{ background: s?.color ?? 'var(--neutral)' }} />
)
export const SubjectName = ({ id }: { id: string }) => {
  const s = useData().subj.get(id)
  return (
    <>
      <Dot s={s} />
      {s?.name ?? 'No subject'}
      {s?.archived ? ' (archived)' : ''}
    </>
  )
}
export function Seg<T extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: [T, string][]
  onChange: (v: T) => void
  label?: string
}) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([v, t]) => (
        <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>
          {t}
        </button>
      ))}
    </div>
  )
}
export const toggle = <T,>(s: Set<T>, v: T) => {
  const n = new Set(s)
  if (n.has(v)) n.delete(v)
  else n.add(v)
  return n
}
export function SubjectChips({ value, onChange }: { value: Set<string>; onChange: (v: Set<string>) => void }) {
  const { subjects } = useData()
  return (
    <div className="row gap6">
      {subjects
        .filter(s => !s.archived || value.has(s.id))
        .map(s => (
          <button
            type="button"
            className="chip"
            key={s.id}
            aria-pressed={value.has(s.id)}
            onClick={() => onChange(toggle(value, s.id))}
          >
            <Dot s={s} />
            {s.name}
          </button>
        ))}
    </div>
  )
}
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null),
    id = useId()
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={e => {
        e.preventDefault()
        onClose()
      }}
    >
      <h2 id={id}>{title}</h2>
      {children}
    </dialog>
  )
}
export function NameModal({
  title,
  initial = '',
  save,
  onRemove,
  onClose,
}: {
  title: string
  initial?: string
  save: (n: string) => Promise<unknown>
  onRemove?: () => Promise<unknown>
  onClose: () => void
}) {
  const [n, set] = useState(initial),
    [err, setErr] = useState('')
  const go = async (f: () => Promise<unknown>) => {
    try {
      await f()
      onClose()
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  return (
    <Modal title={title} onClose={onClose}>
      <form
        onSubmit={e => {
          e.preventDefault()
          go(() => save(n))
        }}
      >
        <label>
          Name
          <input autoFocus maxLength={60} value={n} onChange={e => set(e.target.value)} />
        </label>
        <p className="alert" role="alert">
          {err}
        </p>
        <div className="row">
          <button className="pri">Save</button>
          {onRemove && (
            <button type="button" onClick={() => go(onRemove)}>
              Remove
            </button>
          )}
          <button type="button" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Modal>
  )
}
export const Select = ({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: [string, string][]
  onChange: (v: string) => void
}) => (
  <select aria-label={label} value={value} onChange={e => onChange(e.target.value)}>
    {options.map(([v, t]) => (
      <option key={v} value={v}>
        {t}
      </option>
    ))}
  </select>
)
export const Tiles = ({ items }: { items: [string, ReactNode][] }) => (
  <div className="tiles">
    {items.map(([v, l], i) => (
      <div key={i}>
        <b>{v}</b>
        <span>{l}</span>
      </div>
    ))}
  </div>
)
export const Bar = ({ value, color, mark }: { value: number; color: string; mark?: number }) => (
  <div className="bar">
    <i style={{ width: Math.min(100, value * 100) + '%', background: color }} />
    {mark !== undefined && <u style={{ left: `calc(${Math.min(100, mark * 100)}% - 2px)` }} />}
  </div>
)
/** Typed number: empty = null; invalid = NaN. */
export const parseInt0 = (s: string) => (s.trim() === '' ? null : /^\d+$/.test(s.trim()) ? Number(s) : NaN)
export function checkQA(q: string, c: string): { q: number; c: number; error: string } {
  const a = parseInt0(q),
    b = parseInt0(c)
  if (Number.isNaN(a) || Number.isNaN(b)) return { q: 0, c: 0, error: 'Use whole numbers only.' }
  if (a && b === null) return { q: a, c: 0, error: 'Enter the correct answers (can be 0).' }
  if ((b ?? 0) > (a ?? 0)) return { q: a ?? 0, c: b ?? 0, error: 'Correct answers cannot exceed questions.' }
  return { q: a ?? 0, c: b ?? 0, error: '' }
}
export function LineChart({
  points,
  max,
  min = 0,
  format,
  color,
  label,
}: {
  points: { label: string; value: number | null }[]
  max: number
  min?: number
  format: (v: number) => string
  color: string
  label: string
}) {
  const ref = useRef<HTMLDivElement>(null),
    [W, setW] = useState(500),
    H = 220
  useEffect(() => {
    const ro = new ResizeObserver(e => setW(e[0]!.contentRect.width))
    ro.observe(ref.current!)
    return () => ro.disconnect()
  }, [])
  const x = (i: number) => (points.length < 2 ? W / 2 : 46 + (i * (W - 76)) / (points.length - 1)),
    y = (v: number) => H - 30 - ((Math.min(max, Math.max(min, v)) - min) / (max - min || 1)) * (H - 52)
  const ok = points.map((p, i) => ({ ...p, i })).filter(p => p.value !== null) as {
      label: string
      value: number
      i: number
    }[],
    step = Math.ceil(points.length / Math.max(2, Math.floor(W / 80)))
  return (
    <div ref={ref} className="fig" style={{ height: H }}>
      <svg
        role="img"
        aria-label={label + ': ' + (ok.map(p => p.label + ' ' + format(p.value)).join(', ') || 'no data')}
      >
        {ok.length ? (
          <>
            {[min, (min + max) / 2, max].map(t => (
              <g key={t}>
                <line x1={46} x2={W - 10} y1={y(t)} y2={y(t)} stroke="var(--grid)" />
                <text x={0} y={y(t) + 4}>
                  {format(t)}
                </text>
              </g>
            ))}
            <path
              d={'M' + ok.map(p => x(p.i) + ' ' + y(p.value)).join('L')}
              fill="none"
              stroke={color}
              strokeWidth={2}
            />
            {ok.map(p => (
              <g key={p.i}>
                <circle cx={x(p.i)} cy={y(p.value)} r={4} fill={color} stroke="var(--s)" strokeWidth={2} />
                <circle cx={x(p.i)} cy={y(p.value)} r={14} fill="transparent">
                  <title>
                    {p.label}: {format(p.value)}
                  </title>
                </circle>
              </g>
            ))}
            {points.map((p, i) =>
              i % step ? null : (
                <text key={i} x={x(i)} y={H - 8} textAnchor="middle">
                  {p.label}
                </text>
              ),
            )}
          </>
        ) : (
          <text x={10} y={40}>
            No data for this filter
          </text>
        )}
      </svg>
    </div>
  )
}

/** Ignores a second click while the first one is still saving. */
export function useOnce() {
  const busy = useRef(false)
  return (f: () => Promise<unknown>) => async () => {
    if (busy.current) return
    busy.current = true
    try {
      await f()
    } finally {
      busy.current = false
    }
  }
}
