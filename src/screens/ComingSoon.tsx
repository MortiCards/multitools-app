import { MODULES, type ModuleId } from '../modules/registry'

export default function ComingSoon({ id }: { id: ModuleId }) {
  const m = MODULES.find((x) => x.id === id)!
  return (
    <div className="center-screen">
      <div className="big-emoji">{m.emoji}</div>
      <h1>{m.name}</h1>
      <p className="muted">{m.description}. Llega en una próxima versión.</p>
    </div>
  )
}
