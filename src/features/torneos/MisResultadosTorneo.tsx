import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FileCheck2, Search } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { useAuth } from '../../hooks/useAuth'
import { puntosPorPartidasDeTorneo } from '../../services/rankingFuentes'
import { fechaCorta } from '../../services/horaSV'
import { supabase } from '../../services/supabase'

interface ResultadoPersonal {
  id: string
  tournament_name: string
  played_at: string | null
  created_at: string | null
  position: number
  total_players: number
  match_wins: number | null
  match_draws: number | null
}

function ResultadosDeCuenta({ cuenta }: { cuenta: string }) {
  const [intento, setIntento] = useState(0)
  const [consulta, setConsulta] = useState<{ datos?: ResultadoPersonal[]; error?: boolean } | null>(null)
  useEffect(() => {
    let vigente = true
    const cargar = async () => {
      try {
        const { data, error } = await supabase.from('tournament_results')
          .select('id,tournament_name,played_at,created_at,position,total_players,match_wins,match_draws')
          .eq('user_id', cuenta).order('played_at', { ascending: false, nullsFirst: false })
          .order('created_at', { ascending: false }).limit(30)
        if (vigente) setConsulta(error ? { error: true } : { datos: data ?? [] })
      } catch {
        if (vigente) setConsulta({ error: true })
      }
    }
    void cargar()
    return () => { vigente = false }
  }, [cuenta, intento])

  return (
    <section aria-labelledby="comprobantes" className="space-y-3">
      <div className="space-y-1">
        <h3 id="comprobantes" className="flex items-center gap-2 font-bold text-swu-text">
          <FileCheck2 size={18} className="text-swu-cyan" aria-hidden /> Comprobantes personales
        </h3>
        <p className="text-sm leading-relaxed text-swu-muted">
          Acá aparecen los últimos 30 resultados vinculados a tu cuenta. Para que sumen al ranking, el organizador tiene que publicar la clasificación.
        </p>
      </div>
      {consulta === null && <p role="status" className="text-sm text-swu-muted">Cargando tus resultados…</p>}
      {consulta?.error && (
        <div role="alert" className="space-y-2">
          <p className="text-sm text-swu-text">No se pudieron cargar tus resultados.</p>
          <Button onClick={() => { setConsulta(null); setIntento(n => n + 1) }}>Reintentar</Button>
        </div>
      )}
      {consulta?.datos?.length === 0 && (
        <p role="status" className="rounded-2xl border border-swu-border bg-swu-surface p-4 text-sm text-swu-muted">
          Todavía no hay resultados guardados para esta cuenta. Si organizaste un torneo casero en este dispositivo, buscá el acta en Archivo.
        </p>
      )}
      {consulta?.datos && consulta.datos.length > 0 && (
        <ul className="space-y-2.5">
          {consulta.datos.map(r => (
            <li key={r.id} className="rounded-2xl border border-swu-border bg-swu-surface px-4 pt-4">
              <h4 className="break-words font-bold leading-tight text-swu-text">{r.tournament_name}</h4>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-sm font-bold text-swu-amber">Puesto {r.position} de {r.total_players}</span>
                {(r.played_at || r.created_at) && <span className="text-xs text-swu-muted">{fechaCorta(r.played_at || r.created_at)}</span>}
              </div>
              {r.match_wins != null && r.match_draws != null && (
                <p className="mt-1 text-sm text-swu-text">
                  <strong>{puntosPorPartidasDeTorneo(r.match_wins, r.match_draws)} pts por partidas</strong>
                  {' · '}{r.match_wins} {r.match_wins === 1 ? 'victoria' : 'victorias'}
                  {' · '}{r.match_draws} {r.match_draws === 1 ? 'empate' : 'empates'}
                </p>
              )}
              <Link to={`/torneos?t=archivo&q=${encodeURIComponent(r.tournament_name)}`}
                    aria-label={`Buscar ${r.tournament_name} en Archivo`}
                    className="mt-2 flex min-h-11 items-center gap-1.5 border-t border-swu-border text-sm font-semibold text-swu-accent-texto">
                <Search size={14} aria-hidden /> Buscar en Archivo
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-swu-muted">Cada victoria en torneo vale 3 puntos y cada empate vale 1.</p>
      <Link to="/profile" className="inline-flex min-h-11 items-center text-sm font-semibold text-swu-cyan">Volver a mi perfil</Link>
    </section>
  )
}

export function MisResultadosTorneo() {
  const cuenta = useAuth(s => s.supabaseUser?.id)
  return cuenta ? <ResultadosDeCuenta key={cuenta} cuenta={cuenta} /> : null
}
