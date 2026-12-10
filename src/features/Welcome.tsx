import { useState } from 'react'
import { attempt } from '../ui/kit'
import { repo } from '../core'
import { APP } from '../brand'

/** First run: no subjects yet. Every other screen assumes at least one subject. */
export function Welcome({ go }: { go: (h: string) => void }) {
  const [name, setName] = useState('')
  return (
    <section className="welcome" aria-labelledby="welcome-title">
      <svg className="logo" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M10 8.5l5 3.5-5 3.5z" />
      </svg>
      <h1 id="welcome-title">Welcome to {APP.name}</h1>
      <p className="lead">Track the net hours you study, by subject, and see if your pace holds.</p>
      <ol className="steps">
        <li>
          <b>Add a subject</b>
          <span>Anything you study: Math, Spanish, a certification.</span>
        </li>
        <li>
          <b>Start the timer</b>
          <span>Pause for breaks. Only real study time counts.</span>
        </li>
        <li>
          <b>Watch your progress</b>
          <span>Daily goal, streak, and hours per subject on the home screen.</span>
        </li>
      </ol>
      <form
        className="box start"
        onSubmit={e => {
          e.preventDefault()
          void attempt(() => repo.addSubject(name))
        }}
      >
        <label htmlFor="first-subject">First subject name</label>
        <div className="row">
          <input
            id="first-subject"
            autoFocus
            placeholder="e.g. Math"
            maxLength={60}
            aria-describedby="first-subject-hint"
            value={name}
            onChange={e => setName(e.target.value)}
          />
          <button className="pri">Add subject</button>
        </div>
        <p className="mut" id="first-subject-hint">
          You can rename it, pick a color and add more later on the Subjects tab.
        </p>
      </form>
      <p className="mut alt">
        Just looking?{' '}
        <button className="link" onClick={() => attempt(() => repo.loadSample())}>
          load sample subjects
        </button>
        . Used it before?{' '}
        <button className="link" onClick={() => go('settings')}>
          sign in / restore a backup
        </button>
        .
      </p>
    </section>
  )
}
