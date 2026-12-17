import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, toISODate, type FoodLog, type CalSettings } from '../db'
import { analyzeMeal, shrinkImage, listModels, DEFAULT_MODEL, type FoodItem } from '../calories/ai'
import { useDailyTarget } from '../calories/target'

const fmt = (n: number) => Math.round(n).toLocaleString('es-ES')

function addDays(iso: string, n: number) {
  const d = new Date(iso + 'T12:00:00')
  d.setDate(d.getDate() + n)
  return toISODate(d)
}

function dayLabel(iso: string) {
  const today = toISODate(new Date())
  if (iso === today) return 'Hoy'
  if (iso === addDays(today, -1)) return 'Ayer'
  return new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' })
}

export function sumItems(items: FoodItem[]) {
  return items.reduce(
    (a, i) => ({ kcal: a.kcal + i.kcal, protein: a.protein + i.protein, carbs: a.carbs + i.carbs, fat: a.fat + i.fat }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  )
}

// Texto del balance: positivo = has comido de más
export function balanceText(eaten: number, target: number) {
  const diff = Math.round(eaten - target)
  if (diff > 0) return { diff, text: `+${fmt(diff)} kcal`, sub: `Te has pasado ${fmt(diff)} kcal`, over: true }
  return { diff, text: `−${fmt(-diff)} kcal`, sub: `Te quedan ${fmt(-diff)} kcal`, over: false }
}

type Draft = {
  id?: number
  name: string
  items: (FoodItem & { per: { kcal: number; protein: number; carbs: number; fat: number } })[]
  photo?: string
  source: 'ai' | 'manual'
  notes?: string
  time: number
}

function withPer(items: FoodItem[]): Draft['items'] {
  return items.map((i) => {
    const g = i.grams || 1
    return { ...i, per: { kcal: i.kcal / g, protein: i.protein / g, carbs: i.carbs / g, fat: i.fat / g } }
  })
}

export default function Calories() {
  const [day, setDay] = useState(() => toISODate(new Date()))
  const [draft, setDraft] = useState<Draft | null>(null)
  const [photo, setPhoto] = useState<{ full: string; thumb: string } | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [showSettings, setShowSettings] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const settings = useLiveQuery(() => db.calSettings.get(1), [])
  const target = useDailyTarget()
  const logs = useLiveQuery(() => db.foodLogs.where('date').equals(day).sortBy('time'), [day]) ?? []
  const weekStartIso = addDays(day, -6)
  const week = useLiveQuery(() => db.foodLogs.where('date').between(weekStartIso, day, true, true).toArray(), [day]) ?? []

  const totals = logs.reduce(
    (a, l) => ({ kcal: a.kcal + l.kcal, protein: a.protein + l.protein, carbs: a.carbs + l.carbs, fat: a.fat + l.fat }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  )
  const isToday = day === toISODate(new Date())

  async function pickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setError('')
    try {
      const [full, thumb] = await Promise.all([shrinkImage(f), shrinkImage(f, 240, 0.7)])
      setPhoto({ full, thumb })
      setNote('')
    } catch {
      setError('No he podido abrir la foto. Prueba con otra.')
    }
  }

  async function analyze() {
    if (!photo) return
    if (!settings?.apiKey) {
      setShowSettings(true)
      return
    }
    setBusy(true)
    setError('')
    try {
      const r = await analyzeMeal({
        apiKey: settings.apiKey,
        model: settings.model ?? DEFAULT_MODEL,
        imageDataUrl: photo.full,
        note,
      })
      if (!r.items.length) throw new Error(r.notes || 'No he visto comida en la foto.')
      const now = new Date()
      const t = new Date(day + 'T12:00:00')
      t.setHours(now.getHours(), now.getMinutes())
      setDraft({ name: r.dish, items: withPer(r.items), photo: photo.thumb, source: 'ai', notes: `${r.notes} (fiabilidad ${r.confidence})`, time: t.getTime() })
      setPhoto(null)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function manual() {
    const now = new Date()
    const t = new Date(day + 'T12:00:00')
    t.setHours(now.getHours(), now.getMinutes())
    setDraft({ name: '', items: withPer([{ name: '', grams: 100, kcal: 0, protein: 0, carbs: 0, fat: 0 }]), source: 'manual', time: t.getTime() })
  }

  function edit(l: FoodLog) {
    setDraft({ id: l.id, name: l.name, items: withPer(l.items), photo: l.photo, source: l.source, notes: l.notes, time: l.time })
  }

  async function save() {
    if (!draft) return
    const items: FoodItem[] = draft.items.filter((i) => i.name.trim() || i.kcal).map(({ per: _p, ...i }) => i)
    const s = sumItems(items)
    const rec: FoodLog = {
      date: toISODate(new Date(draft.time)),
      time: draft.time,
      name: draft.name.trim() || items[0]?.name || 'Comida',
      items,
      ...s,
      photo: draft.photo,
      source: draft.source,
      notes: draft.notes,
    }
    if (draft.id) await db.foodLogs.put({ ...rec, id: draft.id })
    else await db.foodLogs.add(rec)
    setDraft(null)
  }

  // Últimos 7 días (hasta el día que se ve)
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStartIso, i))
  const perDay = days.map((d) => ({ d, kcal: week.filter((l) => l.date === d).reduce((a, l) => a + l.kcal, 0) }))
  const logged = perDay.filter((x) => x.kcal > 0)
  const weekBalance = target ? logged.reduce((a, x) => a + x.kcal - target, 0) : 0
  const maxBar = Math.max(target ?? 0, ...perDay.map((x) => x.kcal), 1)

  const pct = target ? Math.min(totals.kcal / target, 1.5) : 0
  const bal = target ? balanceText(totals.kcal, target) : null
  const R = 52
  const C = 2 * Math.PI * R

  return (
    <div>
      <header className="topbar">
        <h1 className="title">Calorías</h1>
        <button className="icon-btn" onClick={() => setShowSettings(true)} aria-label="Ajustes de calorías">
          ⚙️
        </button>
      </header>

      <div className="cal-daynav">
        <button className="ghost" onClick={() => setDay(addDays(day, -1))} aria-label="Día anterior">‹</button>
        <span className="capitalize">{dayLabel(day)}</span>
        <button className="ghost" onClick={() => setDay(addDays(day, 1))} disabled={isToday} aria-label="Día siguiente">›</button>
      </div>

      <section className="card cal-summary">
        <svg viewBox="0 0 120 120" className="cal-ring" aria-hidden>
          <circle cx="60" cy="60" r={R} className="cal-ring-bg" />
          <circle
            cx="60" cy="60" r={R}
            className={bal?.over ? 'cal-ring-fg over' : 'cal-ring-fg'}
            strokeDasharray={`${C * Math.min(pct, 1)} ${C}`}
            transform="rotate(-90 60 60)"
          />
          <text x="60" y="58" textAnchor="middle" className="cal-ring-num">{fmt(totals.kcal)}</text>
          <text x="60" y="76" textAnchor="middle" className="cal-ring-sub">{target ? `de ${fmt(target)}` : 'kcal'}</text>
        </svg>
        <div className="grow stack">
          {bal ? (
            <div>
              <div className={bal.over ? 'cal-balance big-num over' : 'cal-balance big-num'}>{bal.text}</div>
              <div className="small muted">{bal.sub}</div>
            </div>
          ) : (
            <button className="link" onClick={() => setShowSettings(true)}>Pon tu objetivo diario de kcal</button>
          )}
          <div className="cal-macros small">
            <span><b>{fmt(totals.protein)} g</b> prot.</span>
            <span><b>{fmt(totals.carbs)} g</b> hidr.</span>
            <span><b>{fmt(totals.fat)} g</b> grasa</span>
          </div>
        </div>
      </section>

      <div className="row cal-actions">
        <button className="primary grow" onClick={() => fileRef.current?.click()}>📷 Foto de comida</button>
        <button className="secondary" onClick={manual}>✍️ A mano</button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={pickPhoto} />
      </div>
      {error && !photo && <p className="warn small">{error}</p>}

      <ul className="list">
        {logs.length === 0 && <p className="muted center">Aún no has apuntado nada {isToday ? 'hoy' : 'este día'}.</p>}
        {logs.map((l) => (
          <li key={l.id} className="item tappable cal-meal" onClick={() => edit(l)}>
            {l.photo ? <img src={l.photo} alt="" className="cal-thumb" /> : <span className="cal-thumb cal-thumb-empty">🍽️</span>}
            <div className="grow">
              <div>{l.name}</div>
              <div className="small muted">
                {new Date(l.time).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })} · P {fmt(l.protein)} · H {fmt(l.carbs)} · G {fmt(l.fat)}
              </div>
            </div>
            <b>{fmt(l.kcal)}</b>
          </li>
        ))}
      </ul>

      <section className="card stack">
        <div className="row">
          <h2 className="grow">Últimos 7 días</h2>
          {target && logged.length > 0 && (
            <span className={weekBalance > 0 ? 'cal-balance over small' : 'cal-balance small'}>
              {weekBalance > 0 ? '+' : '−'}{fmt(Math.abs(weekBalance))} kcal
            </span>
          )}
        </div>
        <div className="cal-week">
          {perDay.map(({ d, kcal }) => (
            <button key={d} className={d === day ? 'cal-bar-col sel' : 'cal-bar-col'} onClick={() => setDay(d)}>
              <div className="cal-bar-area">
                {target && <div className="cal-target-line" style={{ bottom: `${(target / maxBar) * 100}%` }} />}
                <div
                  className={target && kcal > target ? 'cal-bar over' : 'cal-bar'}
                  style={{ height: `${(kcal / maxBar) * 100}%` }}
                />
              </div>
              <span className="small muted">{new Date(d + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'narrow' })}</span>
            </button>
          ))}
        </div>
        {target && <p className="small muted">Balance sumando solo los días con comidas apuntadas. La línea es tu objetivo.</p>}
      </section>

      {photo && (
        <div className="sheet-backdrop" onClick={() => !busy && setPhoto(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <img src={photo.full} alt="Tu comida" className="cal-preview" />
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Nota opcional: «me comí la mitad», «con aceite»…" />
            {error && <p className="warn small">{error}</p>}
            <button className="primary" onClick={analyze} disabled={busy}>
              {busy ? 'Analizando…' : settings?.apiKey ? '✨ Calcular calorías' : 'Configurar la IA primero'}
            </button>
          </div>
        </div>
      )}

      {draft && <DraftSheet draft={draft} setDraft={setDraft} onSave={save} onClose={() => setDraft(null)} />}
      {showSettings && <CalSettingsSheet onClose={() => setShowSettings(false)} />}
    </div>
  )
}

function DraftSheet({
  draft, setDraft, onSave, onClose,
}: { draft: Draft; setDraft: (d: Draft) => void; onSave: () => void; onClose: () => void }) {
  const total = sumItems(draft.items)
  const setItem = (i: number, patch: Partial<Draft['items'][number]>) =>
    setDraft({ ...draft, items: draft.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) })

  // Al cambiar los gramos, se recalculan kcal y macros en proporción
  function setGrams(i: number, grams: number) {
    const it = draft.items[i]
    if (it.per.kcal === 0 && draft.source === 'manual') return setItem(i, { grams })
    setItem(i, {
      grams,
      kcal: Math.round(it.per.kcal * grams),
      protein: Math.round(it.per.protein * grams),
      carbs: Math.round(it.per.carbs * grams),
      fat: Math.round(it.per.fat * grams),
    })
  }
  // Al escribir kcal a mano, se guarda como nueva referencia por gramo
  function setKcal(i: number, kcal: number) {
    const it = draft.items[i]
    setItem(i, { kcal, per: { ...it.per, kcal: kcal / (it.grams || 1) } })
  }

  async function remove() {
    if (draft.id && confirm('¿Borrar esta comida?')) {
      await db.foodLogs.delete(draft.id)
      onClose()
    }
  }

  const timeValue = (() => {
    const d = new Date(draft.time)
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  })()

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="row">
          {draft.photo && <img src={draft.photo} alt="" className="cal-thumb big" />}
          <input className="grow" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="¿Qué has comido?" />
        </div>
        {draft.notes && <p className="small muted">{draft.notes}</p>}

        <div className="cal-items">
          <div className="cal-item-row small muted">
            <span>Ingrediente</span><span>g</span><span>kcal</span><span />
          </div>
          {draft.items.map((it, i) => (
            <div key={i} className="cal-item-row">
              <input value={it.name} onChange={(e) => setItem(i, { name: e.target.value })} placeholder="Alimento" />
              <input type="number" inputMode="numeric" value={it.grams || ''} onChange={(e) => setGrams(i, Number(e.target.value))} />
              <input type="number" inputMode="numeric" value={it.kcal || ''} onChange={(e) => setKcal(i, Number(e.target.value))} />
              <button className="ghost" onClick={() => setDraft({ ...draft, items: draft.items.filter((_, j) => j !== i) })} aria-label="Quitar">✕</button>
            </div>
          ))}
          <button
            className="link"
            onClick={() => setDraft({ ...draft, items: [...draft.items, ...withPer([{ name: '', grams: 100, kcal: 0, protein: 0, carbs: 0, fat: 0 }])] })}
          >
            + Añadir ingrediente
          </button>
        </div>

        <div className="row">
          <label className="field grow">
            <span>Hora</span>
            <input
              type="time"
              value={timeValue}
              onChange={(e) => {
                const [h, m] = e.target.value.split(':').map(Number)
                const d = new Date(draft.time)
                d.setHours(h, m)
                setDraft({ ...draft, time: d.getTime() })
              }}
            />
          </label>
          <div className="cal-total">
            <b>{fmt(total.kcal)} kcal</b>
            <span className="small muted">P {fmt(total.protein)} · H {fmt(total.carbs)} · G {fmt(total.fat)}</span>
          </div>
        </div>

        <button className="primary" onClick={onSave} disabled={total.kcal <= 0}>Guardar</button>
        {draft.id && <button className="link danger" onClick={remove}>Borrar comida</button>}
      </div>
    </div>
  )
}

function CalSettingsSheet({ onClose }: { onClose: () => void }) {
  const settings = useLiveQuery(() => db.calSettings.get(1), [])
  const fromBody = useDailyTarget({ ignoreManual: true })
  const [key, setKey] = useState<string | null>(null)
  const [target, setTarget] = useState<string | null>(null)
  const [models, setModels] = useState<string[]>([])
  const [check, setCheck] = useState('')

  const keyValue = key ?? settings?.apiKey ?? ''
  const targetValue = target ?? (settings?.manualTarget ? String(settings.manualTarget) : '')
  const save = (patch: Partial<CalSettings>) => db.calSettings.put({ ...(settings ?? { id: 1 }), ...patch, id: 1 })

  async function verify(k = keyValue.trim()) {
    if (!k) return
    setCheck('Comprobando la clave…')
    try {
      const list = await listModels(k)
      setModels(list)
      const current = settings?.model
      await save({ apiKey: k, model: current && list.includes(current) ? current : list[0] ?? DEFAULT_MODEL })
      setCheck(list.length ? '✅ Clave correcta.' : 'La clave funciona, pero no veo modelos Flash disponibles.')
    } catch (err) {
      setCheck((err as Error).message)
    }
  }

  const modelOptions = models.length ? models : [settings?.model ?? DEFAULT_MODEL]

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <h2>Ajustes de calorías</h2>

        <label className="field">
          <span>Objetivo diario (kcal)</span>
          <input
            type="number"
            inputMode="numeric"
            value={targetValue}
            placeholder={fromBody ? `${fromBody} (de Medidas)` : 'p. ej. 2200'}
            onChange={(e) => setTarget(e.target.value)}
            onBlur={() => save({ manualTarget: Number(targetValue) > 0 ? Number(targetValue) : undefined })}
          />
        </label>
        <p className="small muted">
          {fromBody
            ? `Déjalo vacío para usar el de Medidas (${fromBody} kcal), que se recalcula con tu peso.`
            : 'Cuando rellenes Medidas, se usará el suyo si dejas esto vacío.'}
        </p>

        <label className="field">
          <span>Clave gratis de Google AI Studio</span>
          <input
            type="password"
            autoComplete="off"
            value={keyValue}
            placeholder="AIza…"
            onChange={(e) => setKey(e.target.value)}
            onBlur={() => keyValue.trim() !== (settings?.apiKey ?? '') && verify()}
          />
        </label>
        <div className="row">
          <button className="secondary" onClick={() => verify()} disabled={!keyValue.trim()}>Comprobar</button>
          {settings?.apiKey && (
            <button className="link danger" onClick={() => { setKey(''); setModels([]); setCheck(''); save({ apiKey: undefined }) }}>
              Quitar clave
            </button>
          )}
        </div>
        {check && <p className="small">{check}</p>}
        <p className="small muted">
          Es gratis y sin tarjeta: entra en aistudio.google.com con tu cuenta de Google → «Get API key» → «Create API key» y
          pégala aquí. Se guarda solo en este móvil. En el plan gratuito Google puede usar las fotos para mejorar su IA, así que
          sube solo fotos de comida.
        </p>

        <label className="field">
          <span>Modelo</span>
          <select
            value={settings?.model ?? DEFAULT_MODEL}
            onFocus={() => !models.length && settings?.apiKey && verify(settings.apiKey)}
            onChange={(e) => save({ model: e.target.value })}
          >
            {modelOptions.map((m) => (
              <option key={m} value={m}>{m}{m.includes('lite') ? ' (más límite diario)' : ''}</option>
            ))}
          </select>
        </label>
        <p className="small muted">
          Los «flash» son más precisos; los «flash-lite» permiten muchas más fotos al día. Si te sale el aviso de límite, cambia aquí.
        </p>

        <button className="primary" onClick={() => {
          save({ manualTarget: Number(targetValue) > 0 ? Number(targetValue) : undefined })
          onClose()
        }}>Listo</button>
      </div>
    </div>
  )
}
