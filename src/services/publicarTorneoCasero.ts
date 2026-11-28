import type { Tournament } from '../types'
import { consultarPermisoTorneos } from './events'
import { supabase } from './supabase'
import { sortStandings } from './swiss'

export async function consultarPublicacionCasera(): Promise<'operador' | 'lector' | 'pendiente' | 'error'> {
  const permitido = await consultarPermisoTorneos()
  if (permitido === null) return 'error'
  if (!permitido) return 'lector'
  // Esta columna y el RPC de publicación se instalan en la misma migración.
  const { error } = await supabase.from('official_events').select('casero_huella').limit(0)
  if (!error) return 'operador'
  return error.code === '42703' || error.code === 'PGRST204' ? 'pendiente' : 'error'
}

export function tieneActaCompleta(torneo: Tournament): boolean {
  return torneo.status === 'finished' && torneo.players.length >= 2 &&
    torneo.maxRounds > 0 && torneo.rounds.length === torneo.maxRounds &&
    torneo.rounds.every((r, i) => r.number === i + 1 && r.completed &&
      r.pairings.length > 0 && r.pairings.every(p => p.result != null))
}

type Publicacion = { ok: true; code: string } | { ok: false; mensaje: string }

export async function publicarTorneoCasero(torneo: Tournament, operador: string): Promise<Publicacion> {
  if (!tieneActaCompleta(torneo)) return { ok: false, mensaje: 'El torneo necesita todas las rondas y sus resultados.' }
  const { data: sesion, error: errorSesion } = await supabase.auth.getSession()
  if (errorSesion || sesion.session?.user.id !== operador) {
    return { ok: false, mensaje: 'Revisá tu sesión antes de publicar el torneo.' }
  }
  const { data, error } = await supabase.rpc('publicar_torneo_casero', {
    p_torneo: { ...torneo, players: sortStandings(torneo.players, torneo.players) },
  })
  if (error) {
    if (error.code === '42501') return { ok: false, mensaje: 'Tu cuenta necesita permiso de organizador para publicar.' }
    if (error.code === '22023' || error.code === 'P0001') return { ok: false, mensaje: error.message }
    return { ok: false, mensaje: 'No se pudo confirmar la publicación. Podés reintentar con este mismo torneo.' }
  }
  if (data?.ok === true && typeof data.code === 'string' && /^CAS-[A-F0-9]{12}$/.test(data.code)) {
    return { ok: true, code: data.code }
  }
  return { ok: false, mensaje: typeof data?.error === 'string' ? data.error : 'El servidor no confirmó la publicación. Reintentá.' }
}
