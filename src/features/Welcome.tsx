import { useState } from 'react'
import { attempt } from '../ui/kit'
import { repo } from '../core'
import { APP } from '../brand'

/** First run: no subjects yet. Every other screen assumes at least one subject. */
export function Welcome({ go }: { go: (h: string) => void }) {
  const [name, setName] = useState('')
  return <section className="welcome">
    <h1>Welcome to {APP.name}</h1>
    <p className="lead">Track the net hours you study, by subject, and see if your pace holds.</p>
    <ol className="steps"><li><b>Add a subject</b><span>Anything you study: Math, Spanish, a certification.</span></li><li><b>Start the timer</b><span>Pause for breaks. Only real study time counts.</span></li><li><b>Watch your progress</b><span>Daily goal, streak, and hours per subject on the home screen.</span></li></ol>
    <form className="row mt" onSubmit={e => { e.preventDefault(); void attempt(() => repo.addSubject(name)) }}><input style={{ flex: '1 1 220px' }} autoFocus aria-label="First subject name" placeholder="Your first subject" maxLength={60} value={name} onChange={e => setName(e.target.value)} /><button className="pri">Add subject</button></form>
    <p className="mut mt">Or <button className="link" onClick={() => attempt(() => repo.loadSample())}>load sample subjects</button> to look around, or <button className="link" onClick={() => go('settings')}>sign in / restore a backup</button>.</p>
  </section>
}
