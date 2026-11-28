import { useEffect, useState } from 'react'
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
  const [abierto, setAbierto] = useState(false)
  const [intento, setIntento] = useState(0)
  const [consulta, setConsulta] = useState<{ datos?: ResultadoPersonal[]; error?: boolean } | null>(null)
  useEffect(() => {
    if (!abierto) return
    let vigente = true
    const cargar = async () => {
      try {
        const { data, error } = await supabase.from('tournament_results')
          .select('id,tournament_name,played_at,created_at,position,total_players,match_wins,match_draws')
          .eq('user_id', cuenta).order('played_at', { ascending: false, nullsFirst: false }).limit(30)
        if (vigente) setConsulta(error ? { error: true } : { datos: data ?? [] })
      } catch {
        if (vigente) setConsulta({ error: true })
      }
    }
    void cargar()
    return () => { vigente = false }
  }, [abierto, cuenta, intento])

  return <details className="rounded-2xl border border-swu-border bg-swu-surface px-4"
    onToggle={e => setAbierto(e.currentTarget.open)}>
    <summary className="cursor-pointer py-3 text-sm font-bold text-swu-text">Mis resultados guardados</summary>
    {abierto && <div className="space-y-3 pb-4">
      <p className="text-xs text-swu-muted">Tus últimos 30 resultados con cuenta vinculada. Cada victoria vale 3 puntos y cada empate vale 1. Para el ranking general se usa la clasificación publicada.</p>
      {consulta === null && <p role="status" className="text-sm text-swu-muted">Cargando tus resultados…</p>}
      {consulta?.error && <div role="status"><p className="text-sm text-swu-text">No se pudieron cargar tus resultados.</p>
        <button type="button" className="min-h-11 text-sm text-swu-cyan" onClick={() => { setConsulta(null); setIntento(n => n + 1) }}>Reintentar</button></div>}
      {consulta?.datos?.length === 0 && <p className="text-sm text-swu-muted">Todavía no hay resultados guardados para esta cuenta.</p>}
      {consulta?.datos && consulta.datos.length > 0 && <ul className="divide-y divide-swu-border">
        {consulta.datos.map(r => <li key={r.id} className="py-2">
          <p className="font-semibold text-swu-text">{r.tournament_name}</p>
          <p className="text-xs text-swu-muted">{(r.played_at || r.created_at) && fechaCorta(r.played_at || r.created_at)} · Puesto {r.position} de {r.total_players}</p>
          {r.match_wins !== null && r.match_draws !== null && <p className="text-sm text-swu-text"><strong>{puntosPorPartidasDeTorneo(r.match_wins, r.match_draws)} pts por partidas</strong> · {r.match_wins} {r.match_wins === 1 ? 'victoria' : 'victorias'} · {r.match_draws} {r.match_draws === 1 ? 'empate' : 'empates'}</p>}
        </li>)}
      </ul>}
    </div>}
  </details>
}

export function MisResultadosTorneo() {
  const cuenta = useAuth(s => s.supabaseUser?.id)
  return cuenta ? <ResultadosDeCuenta key={cuenta} cuenta={cuenta} /> : null
}
