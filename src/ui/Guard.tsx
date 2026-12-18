import { Component, type ReactNode } from 'react'

/** Fängt Fehler in einem Bereich ab, damit nicht die ganze App weiß wird (z. B. 3D lädt am iPhone nicht). */
export default class Guard extends Component<{ children: ReactNode; label?: string; small?: boolean }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(e: unknown) { console.error('Lookbook-Fehler', e) }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="card" role="alert" style={{ margin: this.props.small ? 0 : '16px 0', display: 'grid', gap: 10, placeItems: 'center', textAlign: 'center', height: this.props.small ? '100%' : undefined, alignContent: 'center' }}>
        <p className="muted small" style={{ margin: 0 }}>{this.props.label ?? 'Hier ist etwas schiefgelaufen.'} Deine Teile und Looks sind sicher gespeichert.</p>
        <button className="btn ghost" onClick={() => location.reload()}>Neu laden</button>
      </div>
    )
  }
}
