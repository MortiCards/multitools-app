import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Exercise } from '../gym/exercises'
import { HOWTO } from '../gym/howto'

// Ficha del ejercicio: dos fotos (inicio y final) que se alternan como una animación, y los pasos.
export default function ExerciseSheet({ exercise, onClose }: { exercise: Exercise; onClose: () => void }) {
  const how = HOWTO[exercise.id]
  const [frame, setFrame] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setFrame((f) => 1 - f), 1100)
    return () => clearInterval(t)
  }, [])
  const img = (i: number) => `${import.meta.env.BASE_URL}exercises/${exercise.id}-${i}.jpg`

  return createPortal(
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <h2>{exercise.name}</h2>
        {how?.images && (
          <div className="ex-anim">
            <img src={img(0)} alt={`${exercise.name}: posición inicial`} className={frame === 0 ? 'on' : ''} />
            <img src={img(1)} alt={`${exercise.name}: posición final`} className={frame === 1 ? 'on' : ''} />
            <span className="ex-step-label">{frame === 0 ? 'Inicio' : 'Final'}</span>
          </div>
        )}
        {how && (
          <>
            <ol className="ex-steps">
              {how.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
            <p className="ex-tip">💡 {how.tip}</p>
          </>
        )}
        {how?.images && <p className="small muted" style={{ margin: 0 }}>Imágenes: free-exercise-db (dominio público).</p>}
        <button className="secondary" onClick={onClose}>Cerrar</button>
      </div>
    </div>,
    document.querySelector('.app') ?? document.body,
  )
}
