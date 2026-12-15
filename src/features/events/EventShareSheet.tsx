import { useRef, useState } from 'react'
import { Check, Copy, Share2 } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Sheet } from '../../components/ui/Sheet'
import type { Tournament, TournamentRound } from '../../types'

function textoPareos(torneo: Tournament, ronda: TournamentRound) {
  const nombres = new Map(torneo.players.map(p => [p.id, p.name]))
  const nombre = (id: string) => nombres.get(id) ?? 'Sin nombre'
  const mesas = ronda.pairings.map(({ player1Id, player2Id }, i) => {
    if (!player1Id || !player2Id) return `Descansa (BYE) · ${nombre(player1Id || player2Id || '')}`
    return `Mesa ${i + 1} · ${nombre(player1Id)} vs. ${nombre(player2Id)}`
  })
  return [torneo.name, `Pareos · Ronda ${ronda.number}`, '', ...mesas].join('\n')
}

interface EventShareSheetProps {
  tournament: Tournament
  onClose: () => void
}

export function EventShareSheet({ tournament, onClose }: EventShareSheetProps) {
  const [estado, setEstado] = useState<'inicial' | 'copiado' | 'manual' | 'error'>('inicial')
  const vista = useRef<HTMLTextAreaElement>(null)
  const ronda = tournament.rounds[tournament.rounds.length - 1]
  const codigo = tournament.status === 'finished' ? tournament.codigoArchivo : undefined
  const enlace = codigo && new URL(`/torneos/${encodeURIComponent(codigo)}`, window.location.origin).href
  const texto = enlace || textoPareos(tournament, ronda)
  const puedeCompartir = typeof navigator.share === 'function'

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto)
      setEstado('copiado')
    } catch {
      vista.current?.focus()
      vista.current?.select()
      setEstado('manual')
    }
  }

  async function compartir() {
    setEstado('inicial')
    try {
      await navigator.share({
        title: tournament.name,
        ...(enlace ? { url: enlace } : { text: texto }),
      })
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) setEstado('error')
    }
  }

  return (
    <Sheet open title={enlace ? 'Compartir clasificación' : 'Compartir pareos'} onClose={onClose}>
      <div className="p-4 space-y-3">
        <p className="text-sm text-swu-muted">
          {enlace ? 'Este enlace abre los resultados públicos del torneo.'
            : 'Compartí las mesas como texto. El torneo sigue guardado en este dispositivo.'}
        </p>
        <textarea
          ref={vista}
          readOnly
          aria-label={enlace ? 'Enlace a la clasificación' : 'Pareos de la ronda actual'}
          rows={enlace ? 2 : Math.min(ronda.pairings.length + 3, 9)}
          value={texto}
          className="block w-full max-h-[32dvh] select-text resize-none rounded-xl border border-swu-border bg-swu-bg p-3 text-sm leading-relaxed text-swu-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-swu-accent"
        />
        <div className="flex flex-wrap gap-2">
          {puedeCompartir && (
            <Button type="button" variant="primary" className="flex-1" onClick={compartir}>
              <Share2 size={16} aria-hidden /> Compartir
            </Button>
          )}
          <Button type="button" variant={puedeCompartir ? 'secondary' : 'primary'} className="flex-1 whitespace-nowrap" onClick={copiar}>
            {estado === 'copiado' ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
            {enlace ? 'Copiar enlace' : 'Copiar pareos'}
          </Button>
        </div>
        <p role="status" className="text-sm text-swu-text empty:hidden">
          {estado === 'copiado' && (enlace ? 'Enlace copiado.' : 'Pareos copiados.')}
          {estado === 'manual' && 'No se pudo copiar automáticamente. Usá la opción Copiar del texto seleccionado.'}
          {estado === 'error' && 'No se pudo compartir. Podés copiar el contenido y enviarlo por mensaje.'}
        </p>
      </div>
    </Sheet>
  )
}
