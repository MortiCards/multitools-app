import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, toISODate } from '../db'
import {
  ACTIVITY,
  GOALS,
  SEX_LABEL,
  ageFrom,
  bmi,
  bmiCategory,
  calorieTarget,
  healthyRange,
  type Activity,
  type BodyGoal,
  type BodyProfile,
  type Sex,
  type WeightLog,
} from '../body/calc'

const fmt = (n: number, d = 1) => n.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d })
const parseNum = (s: string) => {
  const n = parseFloat(s.replace(',', '.'))
  return Number.isFinite(n) ? n : NaN
}
const shortDate = (iso: string) =>
  new Date(iso + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })

async function saveWeight(date: string, kg: number) {
  const existing = await db.weights.where('date').equals(date).first()
  if (existing) await db.weights.update(existing.id!, { kg })
  else await db.weights.add({ date, kg, createdAt: Date.now() })
}

export default function Body() {
  const profile = useLiveQuery(() => db.bodyProfile.get(1), [], null)
  const weights = useLiveQuery(() => db.weights.orderBy('date').toArray(), []) ?? []
  const [editing, setEditing] = useState(false)

  if (profile === null) return null
  if (!profile || weights.length === 0) return <Setup profile={profile} />

  return (
    <div>
      <header className="topbar">
        <h1 className="title">Medidas</h1>
        <button className="icon-btn" onClick={() => setEditing(true)} aria-label="Editar datos">⚙️</button>
      </header>
      <Overview profile={profile} weights={weights} />
      {editing && (
        <div className="sheet-backdrop" onClick={() => setEditing(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <ProfileForm profile={profile} onDone={() => setEditing(false)} />
          </div>
        </div>
      )}
    </div>
  )
}

// ---------- Primera vez ----------

function Setup({ profile }: { profile?: BodyProfile }) {
  return (
    <div>
      <header className="topbar">
        <h1 className="title">Medidas</h1>
      </header>
      <p className="muted" style={{ marginTop: -6 }}>
        Con tu altura, edad, sexo y actividad calculo cuántas calorías necesitas al día. Luego solo tienes que ir
        apuntando tu peso.
      </p>
      <div className="card">
        <ProfileForm profile={profile} askWeight />
      </div>
    </div>
  )
}

function ProfileForm({ profile, askWeight, onDone }: { profile?: BodyProfile; askWeight?: boolean; onDone?: () => void }) {
  const [height, setHeight] = useState(profile ? String(profile.heightCm) : '')
  const [birth, setBirth] = useState(profile?.birthDate ?? '')
  const [sex, setSex] = useState<Sex>(profile?.sex ?? 'male')
  const [activity, setActivity] = useState<Activity>(profile?.activity ?? 'moderate')
  const [goal, setGoal] = useState<BodyGoal>(profile?.goal ?? 'maintain')
  const [target, setTarget] = useState(profile?.targetKg ? String(profile.targetKg) : '')
  const [weight, setWeight] = useState('')

  const h = parseNum(height)
  const w = parseNum(weight)
  const age = birth ? ageFrom(birth) : NaN
  const valid =
    h >= 100 && h <= 250 && age >= 12 && age <= 110 && (!askWeight || (w >= 25 && w <= 350))

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!valid) return
    const t = parseNum(target)
    await db.bodyProfile.put({
      id: 1,
      heightCm: Math.round(h),
      birthDate: birth,
      sex,
      activity,
      goal,
      targetKg: t > 0 ? Math.round(t * 10) / 10 : undefined,
      createdAt: profile?.createdAt ?? Date.now(),
    })
    if (askWeight) await saveWeight(toISODate(new Date()), Math.round(w * 10) / 10)
    onDone?.()
  }

  return (
    <form className="stack" style={{ marginBottom: 0 }} onSubmit={save}>
      {!askWeight && <h2>Tus datos</h2>}
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <label className="field grow">
          <span>Altura (cm)</span>
          <input inputMode="numeric" value={height} onChange={(e) => setHeight(e.target.value)} placeholder="175" />
        </label>
        {askWeight && (
          <label className="field grow">
            <span>Peso hoy (kg)</span>
            <input inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="75,0" />
          </label>
        )}
      </div>
      <label className="field">
        <span>Fecha de nacimiento{Number.isFinite(age) ? ` · ${age} años` : ''}</span>
        <input type="date" value={birth} onChange={(e) => setBirth(e.target.value)} />
      </label>
      <div className="field">
        <span>Sexo (para la fórmula)</span>
        <div className="choices">
          {(Object.keys(SEX_LABEL) as Sex[]).map((s) => (
            <button type="button" key={s} className={sex === s ? 'choice selected' : 'choice'} onClick={() => setSex(s)}>
              {SEX_LABEL[s]}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>Actividad</span>
        <div className="option-list">
          {(Object.keys(ACTIVITY) as Activity[]).map((a) => (
            <button type="button" key={a} className={activity === a ? 'option selected' : 'option'} onClick={() => setActivity(a)}>
              <b>{ACTIVITY[a].label}</b>
              <span>{ACTIVITY[a].hint}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>Objetivo</span>
        <div className="option-list">
          {(Object.keys(GOALS) as BodyGoal[]).map((g) => (
            <button type="button" key={g} className={goal === g ? 'option selected' : 'option'} onClick={() => setGoal(g)}>
              <b>{GOALS[g].label}</b>
              <span>{GOALS[g].hint}</span>
            </button>
          ))}
        </div>
      </div>
      <label className="field">
        <span>Peso objetivo (kg, opcional)</span>
        <input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="Sin objetivo" />
      </label>
      <button className="primary big" disabled={!valid}>
        {askWeight ? 'Calcular mis calorías' : 'Guardar'}
      </button>
    </form>
  )
}

// ---------- Vista principal ----------

function Overview({ profile, weights }: { profile: BodyProfile; weights: WeightLog[] }) {
  const last = weights[weights.length - 1]
  const prev = weights[weights.length - 2]
  const first = weights[0]
  const t = calorieTarget(profile, last.kg)
  const b = bmi(last.kg, profile.heightCm)
  const cat = bmiCategory(b)
  const [lo, hi] = healthyRange(profile.heightCm)
  const goal = GOALS[profile.goal]

  return (
    <>
      <section className="card hero body-hero">
        <p className="eyebrow">Hoy necesitas comer</p>
        <h1>
          {t.kcal.toLocaleString('es-ES')} <small>kcal</small>
        </h1>
        <p className="small" style={{ margin: 0 }}>
          {goal.label}
          {t.delta !== 0 && ` (${t.delta > 0 ? '+' : '−'}${Math.abs(t.delta)} sobre mantenimiento)`}
        </p>
        <div className="body-kpis">
          <div><b>{t.tdee.toLocaleString('es-ES')}</b><span>Mantenimiento</span></div>
          <div><b>{t.bmr.toLocaleString('es-ES')}</b><span>Basal</span></div>
          <div><b>{t.proteinG} g</b><span>Proteína</span></div>
        </div>
      </section>

      <div className="body-stats">
        <div className="card cm-stat">
          <b>{fmt(last.kg)}</b>
          <span>kg · {shortDate(last.date)}</span>
          {prev && <Delta v={last.kg - prev.kg} label="vs anterior" />}
        </div>
        <div className="card cm-stat">
          <b style={{ color: cat.color }}>{fmt(b)}</b>
          <span>IMC · {cat.label}</span>
          <span className="small muted">Sano: {fmt(lo, 0)}-{fmt(hi, 0)} kg</span>
        </div>
        <div className="card cm-stat">
          {profile.targetKg ? (
            <>
              <b>{fmt(Math.abs(last.kg - profile.targetKg))}</b>
              <span>kg para {fmt(profile.targetKg)}</span>
            </>
          ) : (
            <>
              <b>{profile.heightCm}</b>
              <span>cm de altura</span>
            </>
          )}
          {first !== last && <Delta v={last.kg - first.kg} label="desde inicio" />}
        </div>
      </div>

      <AddWeight lastKg={last.kg} />
      <Chart weights={weights} targetKg={profile.targetKg} healthy={[lo, hi]} />
      <History weights={weights} />
    </>
  )
}

function Delta({ v, label }: { v: number; label: string }) {
  if (Math.abs(v) < 0.05) return <span className="small muted">= {label}</span>
  return (
    <span className="small" style={{ color: 'var(--muted)' }}>
      {v > 0 ? '▲' : '▼'} {fmt(Math.abs(v))} {label}
    </span>
  )
}

function AddWeight({ lastKg }: { lastKg: number }) {
  const [kg, setKg] = useState('')
  const [date, setDate] = useState(toISODate(new Date()))
  const n = parseNum(kg)
  const ok = n >= 25 && n <= 350 && !!date

  async function add(e: React.FormEvent) {
    e.preventDefault()
    if (!ok) return
    await saveWeight(date, Math.round(n * 10) / 10)
    setKg('')
    setDate(toISODate(new Date()))
  }

  return (
    <form className="card add-form body-add" onSubmit={add}>
      <h2>Apuntar peso</h2>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <input inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} placeholder={`${fmt(lastKg)} kg`} />
        <input type="date" value={date} max={toISODate(new Date())} onChange={(e) => setDate(e.target.value)} />
      </div>
      <button className="primary" disabled={!ok}>Guardar peso</button>
    </form>
  )
}

const RANGES = [
  ['1M', 31],
  ['3M', 92],
  ['1A', 366],
  ['Todo', Infinity],
] as const

function Chart({ weights, targetKg, healthy }: { weights: WeightLog[]; targetKg?: number; healthy: [number, number] }) {
  const [range, setRange] = useState<(typeof RANGES)[number][0]>('3M')
  const days = RANGES.find((r) => r[0] === range)![1]

  const data = useMemo(() => {
    const from = days === Infinity ? '' : toISODate(new Date(Date.now() - days * 864e5))
    return weights.filter((w) => w.date >= from)
  }, [weights, days])

  const W = 320
  const H = 170
  const P = { l: 34, r: 10, t: 12, b: 22 }

  let body: React.ReactNode
  if (data.length < 2) {
    body = <p className="muted small center" style={{ padding: '40px 0' }}>Apunta al menos dos pesos en este periodo para ver la gráfica.</p>
  } else {
    const t0 = new Date(data[0].date).getTime()
    const t1 = new Date(data[data.length - 1].date).getTime()
    const vals = data.map((d) => d.kg).concat(targetKg ? [targetKg] : [])
    let min = Math.min(...vals)
    let max = Math.max(...vals)
    const pad = Math.max(0.5, (max - min) * 0.15)
    min -= pad
    max += pad
    const x = (iso: string) => P.l + ((new Date(iso).getTime() - t0) / Math.max(1, t1 - t0)) * (W - P.l - P.r)
    const y = (kg: number) => P.t + (1 - (kg - min) / (max - min)) * (H - P.t - P.b)
    const pts = data.map((d) => [x(d.date), y(d.kg)] as const)
    const line = pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join(' ')
    const area = `${line} L${pts[pts.length - 1][0].toFixed(1)},${H - P.b} L${pts[0][0].toFixed(1)},${H - P.b} Z`
    const ticks = [min + (max - min) * 0.15, (min + max) / 2, max - (max - min) * 0.15]
    const bandTop = Math.min(max, healthy[1])
    const bandBot = Math.max(min, healthy[0])

    body = (
      <svg viewBox={`0 0 ${W} ${H}`} className="body-chart" role="img" aria-label="Evolución del peso">
        <defs>
          <linearGradient id="wfill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--accent)" stopOpacity="0.35" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {bandTop > bandBot && (
          <rect x={P.l} width={W - P.l - P.r} y={y(bandTop)} height={y(bandBot) - y(bandTop)} fill="#34d399" opacity="0.08" />
        )}
        {ticks.map((v) => (
          <g key={v}>
            <line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} stroke="rgba(255,255,255,0.07)" />
            <text x={P.l - 6} y={y(v) + 4} textAnchor="end" className="chart-label">{fmt(v, 0)}</text>
          </g>
        ))}
        {targetKg && (
          <g>
            <line x1={P.l} x2={W - P.r} y1={y(targetKg)} y2={y(targetKg)} stroke="#34d399" strokeDasharray="4 4" />
            <text x={W - P.r} y={y(targetKg) - 4} textAnchor="end" className="chart-label" fill="#34d399">Objetivo</text>
          </g>
        )}
        <path d={area} fill="url(#wfill)" />
        <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {pts.length <= 40 && pts.map(([px, py], i) => <circle key={i} cx={px} cy={py} r="3" fill="var(--accent)" />)}
        <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="5" fill="white" stroke="var(--accent)" strokeWidth="2.5" />
        <text x={P.l} y={H - 6} className="chart-label">{shortDate(data[0].date)}</text>
        <text x={W - P.r} y={H - 6} textAnchor="end" className="chart-label">{shortDate(data[data.length - 1].date)}</text>
      </svg>
    )
  }

  return (
    <section className="card body-chart-card">
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        <h2>Evolución</h2>
        <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
          {RANGES.map(([r]) => (
            <button key={r} className={range === r ? 'choice selected mini' : 'choice mini'} onClick={() => setRange(r)}>
              {r}
            </button>
          ))}
        </div>
      </div>
      {body}
    </section>
  )
}

function History({ weights }: { weights: WeightLog[] }) {
  const [all, setAll] = useState(false)
  const rev = [...weights].reverse()
  const shown = all ? rev : rev.slice(0, 6)
  return (
    <>
      <h2 className="section-title">Historial</h2>
      <ul className="list">
        {shown.map((w, i) => {
          const before = rev[i + 1]
          return (
            <li key={w.id} className="item">
              <div className="grow">
                <div style={{ fontWeight: 600 }}>{fmt(w.kg)} kg</div>
                <div className="small muted capitalize">
                  {new Date(w.date + 'T00:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                </div>
              </div>
              {before && <Delta v={w.kg - before.kg} label="" />}
              {weights.length > 1 && (
                <button className="ghost" onClick={() => db.weights.delete(w.id!)} aria-label="Borrar">✕</button>
              )}
            </li>
          )
        })}
      </ul>
      {rev.length > 6 && (
        <button className="link" onClick={() => setAll((a) => !a)}>
          {all ? 'Ver menos' : `Ver todo (${rev.length})`}
        </button>
      )}
    </>
  )
}
