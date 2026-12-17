import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import ExerciseSheet from './ExerciseSheet'
import type { Equipment, Exercise, Zone } from '../gym/exercises'
import {
  ALL_GROUPS,
  buildSession,
  chainOf,
  DEFAULT_CHAIN,
  EQUIP_LABEL,
  GOAL_LABEL,
  GROUPS,
  LEVEL_LABEL,
  nextFocus,
  suggestWeight,
  ZONE_LABEL,
  type Goal,
  type Group,
  type GymLog,
  type GymProfile,
  type Level,
  type PlannedSession,
} from '../gym/planner'

const fmtClock = (min: number) => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')}`
const DAY = 24 * 3600 * 1000
function sinceLabel(date?: number) {
  if (!date) return 'aún sin hacer'
  const d = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(date).setHours(0, 0, 0, 0)) / DAY)
  return d === 0 ? 'hecho hoy' : d === 1 ? 'hace 1 día' : `hace ${d} días`
}
const fmtRest = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s} s`)

export default function Gym() {
  const profile = useLiveQuery(() => db.gymProfile.get(1), [], null)
  const logs = useLiveQuery(() => db.gymLogs.orderBy('date').toArray(), []) ?? []
  const [editing, setEditing] = useState(false)
  const [workout, setWorkout] = useState<PlannedSession | null>(null)
  const [info, setInfo] = useState<Exercise | null>(null)
  const [pick, setPick] = useState<Group | null>(null) // cambio de grupo solo para hoy

  if (profile === null) return null
  if (!profile || editing) return <Questionnaire initial={profile} onDone={() => setEditing(false)} />
  if (workout)
    return (
      <Workout
        profile={profile}
        session={workout}
        logs={logs}
        onClose={() => {
          setWorkout(null)
          setPick(null)
        }}
      />
    )

  const nf = nextFocus(profile, logs)
  const chain = chainOf(profile)
  const todayGroup = pick ?? nf.group
  const next = buildSession(profile, todayGroup, nf.week)
  const recent = [...logs].reverse().slice(0, 5)
  const everyDays = Math.round((chain.length / Math.max(profile.days, 1)) * 7)

  return (
    <div>
      <header className="topbar">
        <h1 className="title">Gimnasio</h1>
        <button className="chip" onClick={() => setEditing(true)}>Ajustar plan</button>
      </header>

      <section className="card hero gym-hero">
        <p className="eyebrow">
          Vuelta {nf.round} a la cadena{next.deload ? ' · descarga (más suave)' : ''}
        </p>
        <h1>
          {pick ? 'Hoy:' : 'Te toca:'} {GROUPS[todayGroup].emoji} {next.name}
        </h1>
        <p className="muted" style={{ margin: '0 0 14px' }}>
          {next.exercises.length} ejercicios · unos {next.totalMinutes} min · {sinceLabel(nf.last[todayGroup])}
        </p>
        <button className="primary big" onClick={() => setWorkout(next)}>💪 Hoy voy al gimnasio</button>
      </section>

      <p className="small muted" style={{ marginBottom: 6 }}>¿Prefieres otro grupo hoy?</p>
      <div className="choices group-picker">
        {ALL_GROUPS.map((g) => (
          <button
            key={g}
            type="button"
            className={g === todayGroup ? 'choice selected' : 'choice'}
            onClick={() => setPick(g === nf.group ? null : g)}
          >
            {GROUPS[g].emoji} {GROUPS[g].name}
          </button>
        ))}
      </div>
      {pick && (
        <p className="small muted">
          Hoy cambias a {GROUPS[pick].name}. {chain.includes(nf.group) && `${GROUPS[nf.group].name} te seguirá esperando el próximo día.`}
        </p>
      )}

      <div className="row" style={{ marginTop: 18, alignItems: 'baseline' }}>
        <h2 className="section-title grow" style={{ margin: 0 }}>Tu cadena</h2>
        <button className="chip" onClick={() => setEditing(true)}>Editar</button>
      </div>
      <p className="small muted">
        Cada vez que vas te toca el siguiente grupo, sin días fijos. Yendo unos {profile.days} días por semana, cada grupo se
        repite cada {everyDays} días aprox.
        {everyDays > 10 && ' Si quieres repetirlos más a menudo, quita algún grupo de la cadena.'}
      </p>
      <div className="stack-list">
        {chain.map((g, i) => {
          const s = buildSession(profile, g, nf.week)
          const isNext = g === nf.group
          return (
            <details key={g} className="card plan-day" open={g === todayGroup}>
              <summary>
                <span className={isNext ? 'badge now' : 'badge'}>{i + 1}</span>
                <span className="grow">
                  {GROUPS[g].emoji} {s.name}
                  <span className="small muted" style={{ display: 'block', fontWeight: 400 }}>
                    {isNext ? 'Siguiente' : sinceLabel(nf.last[g])}
                  </span>
                </span>
                <span className="small muted">{s.totalMinutes} min</span>
              </summary>
              <ul className="plan-list">
                {s.exercises.map((e) => (
                  <li key={e.exercise.id} className="tappable" onClick={() => setInfo(e.exercise)}>
                    <span className="info-dot">i</span>
                    <span className="grow">{e.exercise.name}</span>
                    <span className="muted small">
                      {e.sets} × {e.reps}
                    </span>
                  </li>
                ))}
                {s.cardio > 0 && (
                  <li>
                    <span className="grow">Cardio</span>
                    <span className="muted small">{s.cardio} min</span>
                  </li>
                )}
              </ul>
            </details>
          )
        })}
      </div>

      <p className="small muted">
        {GOAL_LABEL[profile.goal]} · {LEVEL_LABEL[profile.level]} · {profile.minutes} min · {EQUIP_LABEL[profile.equipment]}
      </p>

      {recent.length > 0 && (
        <>
          <h2 className="section-title">Últimos entrenamientos</h2>
          <ul className="list">
            {recent.map((l) => (
              <li key={l.id} className="item">
                <div className="grow">
                  <div>{l.name}</div>
                  <div className="small muted">
                    {new Date(l.date).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })} ·{' '}
                    {l.entries.filter((e) => e.done).length}/{l.entries.length} completados
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {info && <ExerciseSheet exercise={info} onClose={() => setInfo(null)} />}
    </div>
  )
}

// ---------- Cuestionario ----------

function Questionnaire({ initial, onDone }: { initial?: GymProfile; onDone: () => void }) {
  const [goal, setGoal] = useState<Goal>(initial?.goal ?? 'muscle')
  const [level, setLevel] = useState<Level>(initial?.level ?? 'beginner')
  const [days, setDays] = useState(initial?.days ?? 3)
  const [minutes, setMinutes] = useState(initial?.minutes ?? 60)
  const [equipment, setEquipment] = useState<Equipment>(initial?.equipment ?? 'gym')
  const [avoid, setAvoid] = useState<Zone[]>(initial?.avoid ?? [])
  const [chain, setChain] = useState<Group[]>(initial ? chainOf(initial) : DEFAULT_CHAIN)

  const move = (i: number, d: number) => {
    const c = [...chain]
    ;[c[i], c[i + d]] = [c[i + d], c[i]]
    setChain(c)
  }

  async function save() {
    await db.gymProfile.put({ id: 1, goal, level, days, minutes, equipment, avoid, chain, createdAt: initial?.createdAt ?? Date.now() })
    onDone()
  }

  const Choice = <T extends string | number>({
    options,
    value,
    onChange,
  }: {
    options: [T, string][]
    value: T
    onChange: (v: T) => void
  }) => (
    <div className="choices">
      {options.map(([v, label]) => (
        <button key={String(v)} type="button" className={v === value ? 'choice selected' : 'choice'} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  )

  return (
    <div>
      <header className="topbar">
        <h1 className="title">{initial ? 'Ajustar plan' : 'Tu plan de gimnasio'}</h1>
      </header>
      <section className="card stack">
        <div className="field">
          <span>Objetivo</span>
          <Choice options={Object.entries(GOAL_LABEL) as [Goal, string][]} value={goal} onChange={setGoal} />
        </div>
        <div className="field">
          <span>Nivel</span>
          <Choice options={Object.entries(LEVEL_LABEL) as [Level, string][]} value={level} onChange={setLevel} />
        </div>
        <div className="field">
          <span>¿Cuántos días sueles ir a la semana?</span>
          <Choice options={[1, 2, 3, 4, 5, 6].map((d) => [d, String(d)] as [number, string])} value={days} onChange={setDays} />
          <span className="small muted">Es orientativo: no hay días fijos, tú dices cuándo vas.</span>
        </div>
        <div className="field">
          <span>Cadena de grupos musculares</span>
          <span className="small muted">Cada entreno se centra en uno, en este orden, y al acabar vuelve a empezar.</span>
          <ol className="chain-edit">
            {chain.map((g, i) => (
              <li key={g}>
                <span className="grow">
                  {i + 1}. {GROUPS[g].emoji} {GROUPS[g].name}
                </span>
                <button type="button" className="icon-btn" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Subir">↑</button>
                <button type="button" className="icon-btn" disabled={i === chain.length - 1} onClick={() => move(i, 1)} aria-label="Bajar">↓</button>
                <button type="button" className="icon-btn" disabled={chain.length === 1} onClick={() => setChain(chain.filter((x) => x !== g))} aria-label="Quitar">✕</button>
              </li>
            ))}
          </ol>
          {chain.length < ALL_GROUPS.length && (
            <div className="choices">
              {ALL_GROUPS.filter((g) => !chain.includes(g)).map((g) => (
                <button key={g} type="button" className="choice" onClick={() => setChain([...chain, g])}>
                  + {GROUPS[g].emoji} {GROUPS[g].name}
                </button>
              ))}
            </div>
          )}
          <button type="button" className="chip" style={{ alignSelf: 'flex-start' }} onClick={() => setChain(DEFAULT_CHAIN)}>
            Volver a la cadena recomendada
          </button>
        </div>
        <div className="field">
          <span>Tiempo por sesión</span>
          <Choice options={[30, 45, 60, 75, 90].map((m) => [m, `${m} min`] as [number, string])} value={minutes} onChange={setMinutes} />
        </div>
        <div className="field">
          <span>Material</span>
          <Choice options={Object.entries(EQUIP_LABEL) as [Equipment, string][]} value={equipment} onChange={setEquipment} />
        </div>
        <div className="field">
          <span>Zonas a cuidar (opcional)</span>
          <div className="choices">
            {(Object.entries(ZONE_LABEL) as [Zone, string][]).map(([z, label]) => (
              <button
                key={z}
                type="button"
                className={avoid.includes(z) ? 'choice selected' : 'choice'}
                onClick={() => setAvoid(avoid.includes(z) ? avoid.filter((x) => x !== z) : [...avoid, z])}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="row">
          <button className="primary grow" onClick={save}>{initial ? 'Guardar cambios' : 'Crear mi plan'}</button>
          {initial && <button className="secondary" onClick={onDone}>Cancelar</button>}
        </div>
      </section>
    </div>
  )
}

// ---------- Sesión de hoy ----------

interface Row {
  weight: string
  done: boolean
}

function Workout({
  profile,
  session,
  logs,
  onClose,
}: {
  profile: GymProfile
  session: PlannedSession
  logs: GymLog[]
  onClose: () => void
}) {
  const lastDate = logs.length ? logs[logs.length - 1].date : null
  const longBreak = lastDate !== null && Date.now() - lastDate > 7 * 24 * 3600 * 1000
  const hints = session.exercises.map((e) => suggestWeight(e.exercise, logs, longBreak, session.deload))
  const [rows, setRows] = useState<Row[]>(() =>
    hints.map((h) => ({ weight: h.weight !== null ? String(h.weight) : '', done: false })),
  )
  const [startedAt] = useState(() => new Date())
  const [info, setInfo] = useState<Exercise | null>(null)

  // Agenda: hora de inicio de cada bloque
  let t = 0
  const agenda: { at: number; label: string; detail: string; idx?: number }[] = []
  agenda.push({ at: t, label: 'Calentamiento', detail: `${session.warmup} min · movilidad y series ligeras` })
  t += session.warmup
  session.exercises.forEach((e, idx) => {
    agenda.push({ at: t, label: e.exercise.name, detail: '', idx })
    t += e.seconds / 60
  })
  if (session.cardio) {
    agenda.push({ at: t, label: 'Cardio', detail: `${session.cardio} min a ritmo moderado` })
    t += session.cardio
  }
  agenda.push({ at: t, label: 'Estiramientos', detail: `${session.cooldown} min` })
  const clockAt = (min: number) =>
    new Date(startedAt.getTime() + min * 60000).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })

  async function finish() {
    await db.gymLogs.add({
      date: Date.now(),
      week: session.week,
      index: session.index,
      focus: session.group,
      name: session.name,
      entries: session.exercises.map((e, i) => ({
        exerciseId: e.exercise.id,
        sets: e.sets,
        reps: e.reps,
        weight: rows[i].weight ? Number(rows[i].weight.replace(',', '.')) : null,
        done: rows[i].done,
      })),
    })
    onClose()
  }

  const doneCount = rows.filter((r) => r.done).length

  return (
    <div>
      <header className="topbar">
        <h1 className="title">{session.name}</h1>
        <button className="chip" onClick={onClose}>Salir</button>
      </header>
      <p className="muted small" style={{ marginTop: -8 }}>
        {GROUPS[session.group].emoji}{session.deload ? ' Vuelta de descarga: menos series y peso ·' : ''} unos {session.totalMinutes} min · acabas
        hacia las {clockAt(session.totalMinutes)}
        {longBreak && ' · Llevas más de una semana sin entrenar: bajo un 10 % el peso.'}
      </p>

      <div className="progress"><div style={{ width: `${(doneCount / session.exercises.length) * 100}%` }} /></div>

      <ol className="agenda">
        {agenda.map((a, i) => {
          if (a.idx === undefined)
            return (
              <li key={i} className="agenda-item soft">
                <span className="agenda-time">{fmtClock(a.at)}</span>
                <div className="grow">
                  <div className="agenda-title">{a.label}</div>
                  <div className="small muted">{a.detail}</div>
                </div>
              </li>
            )
          const e = session.exercises[a.idx]
          const r = rows[a.idx]
          const set = (patch: Partial<Row>) => setRows(rows.map((x, j) => (j === a.idx ? { ...x, ...patch } : x)))
          return (
            <li key={i} className={r.done ? 'agenda-item done' : 'agenda-item'}>
              <span className="agenda-time">{fmtClock(a.at)}</span>
              <div className="grow">
                <button className="agenda-title tappable" onClick={() => setInfo(e.exercise)}>
                  {e.exercise.name} <span className="info-dot">i</span>
                </button>
                <div className="agenda-rx">
                  <b>{e.sets} × {e.reps}</b>
                  <span className="muted"> · descanso {fmtRest(e.rest)} · {Math.round(e.seconds / 60)} min</span>
                </div>
                {e.exercise.weighted && (
                  <div className="row weight-row">
                    <input
                      inputMode="decimal"
                      placeholder="kg"
                      value={r.weight}
                      onChange={(ev) => set({ weight: ev.target.value })}
                    />
                    <span className="small muted">{hints[a.idx].note}</span>
                  </div>
                )}
              </div>
              <button className={r.done ? 'check checked' : 'check'} onClick={() => set({ done: !r.done })} aria-label="Hecho" />
            </li>
          )
        })}
      </ol>

      <p className="small muted">Marca ✓ solo si completas todas las series y repeticiones: así la próxima vez subo el peso.</p>
      <button className="primary big" onClick={finish}>Terminar entrenamiento ({doneCount}/{session.exercises.length})</button>
      {info && <ExerciseSheet exercise={info} onClose={() => setInfo(null)} />}
    </div>
  )
}
