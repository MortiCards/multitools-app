import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import ExerciseSheet from './ExerciseSheet'
import type { Equipment, Exercise, Zone } from '../gym/exercises'
import {
  buildSession,
  effectiveDays,
  EQUIP_LABEL,
  GOAL_LABEL,
  LEVEL_LABEL,
  nextSessionPosition,
  suggestWeight,
  ZONE_LABEL,
  type Goal,
  type GymLog,
  type GymProfile,
  type Level,
  type PlannedSession,
} from '../gym/planner'

const fmtClock = (min: number) => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')}`
const fmtRest = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s} s`)

export default function Gym() {
  const profile = useLiveQuery(() => db.gymProfile.get(1), [], null)
  const logs = useLiveQuery(() => db.gymLogs.orderBy('date').toArray(), []) ?? []
  const [editing, setEditing] = useState(false)
  const [workout, setWorkout] = useState<PlannedSession | null>(null)
  const [info, setInfo] = useState<Exercise | null>(null)

  if (profile === null) return null
  if (!profile || editing) return <Questionnaire initial={profile} onDone={() => setEditing(false)} />
  if (workout) return <Workout profile={profile} session={workout} logs={logs} onClose={() => setWorkout(null)} />

  const pos = nextSessionPosition(profile, logs)
  const next = buildSession(profile, pos.index, pos.week)
  const perWeek = effectiveDays(profile)
  const weekSessions = Array.from({ length: perWeek }, (_, i) => buildSession(profile, i, pos.week))
  const recent = [...logs].reverse().slice(0, 5)

  return (
    <div>
      <header className="topbar">
        <h1 className="title">Gimnasio</h1>
        <button className="chip" onClick={() => setEditing(true)}>Ajustar plan</button>
      </header>

      <section className="card hero gym-hero">
        <p className="eyebrow">
          Semana {pos.week} de 4{next.deload ? ' · descarga' : ''} · sesión {pos.index + 1} de {perWeek}
        </p>
        <h1>Te toca: {next.name}</h1>
        <p className="muted" style={{ margin: '0 0 14px' }}>
          {next.exercises.length} ejercicios · unos {next.totalMinutes} min
        </p>
        <button className="primary big" onClick={() => setWorkout(next)}>💪 Hoy voy al gimnasio</button>
      </section>

      <p className="small muted">
        {GOAL_LABEL[profile.goal]} · {LEVEL_LABEL[profile.level]} · {perWeek} días/semana · {profile.minutes} min ·{' '}
        {EQUIP_LABEL[profile.equipment]}
        {perWeek < profile.days && ` · Pediste ${profile.days} días; para tu nivel recomiendo ${perWeek}.`}
      </p>

      <h2 className="section-title">Plan de esta semana</h2>
      <div className="stack-list">
        {weekSessions.map((s) => (
          <details key={s.index} className="card plan-day" open={s.index === pos.index}>
            <summary>
              <span className={s.index < pos.index ? 'badge done' : s.index === pos.index ? 'badge now' : 'badge'}>
                {s.index < pos.index ? '✓' : s.index + 1}
              </span>
              <span className="grow">{s.name}</span>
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
        ))}
      </div>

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

  const capped = effectiveDays({ days, level })

  async function save() {
    await db.gymProfile.put({ id: 1, goal, level, days, minutes, equipment, avoid, createdAt: initial?.createdAt ?? Date.now() })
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
          <span>Días por semana</span>
          <Choice options={[2, 3, 4, 5, 6].map((d) => [d, String(d)] as [number, string])} value={days} onChange={setDays} />
          {capped < days && <span className="small warn">Para empezar, recomiendo {capped} días: el plan usará {capped}.</span>}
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
        Semana {session.week}{session.deload ? ' (descarga: menos series y peso)' : ''} · unos {session.totalMinutes} min · acabas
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
