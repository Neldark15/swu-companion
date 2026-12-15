import { inicioDelDiaSVenUTC } from './horaSV'
import type { OfficialEvent } from './events'

type Evento = Pick<OfficialEvent, 'status' | 'date'>

// La inscripción se conserva durante todo el día en El Salvador. Una ronda
// en juego tiene prioridad sobre la fecha, incluso al cruzar medianoche.
export function grupoDeEvento(evento: Evento, corte = inicioDelDiaSVenUTC().getTime()) {
  if (evento.status === 'active') return 'enJuego'
  if (evento.status !== 'open') return 'cerrados'
  if (!evento.date) return 'sinFecha'
  return Date.parse(evento.date) >= corte ? 'proximos' : 'pasados'
}

export function motivoInscripcionCerrada(evento: Evento) {
  const grupo = grupoDeEvento(evento)
  if (grupo === 'pasados') return 'La fecha del torneo ya pasó.'
  if (grupo === 'enJuego') return 'El torneo ya está en juego. La inscripción está cerrada.'
  if (grupo === 'cerrados') return 'La inscripción de este torneo está cerrada.'
  return null
}

export function partirPorFecha<T extends Evento>(eventos: T[], corte = inicioDelDiaSVenUTC().getTime()) {
  const grupos: Record<Exclude<ReturnType<typeof grupoDeEvento>, 'cerrados'>, T[]> = {
    enJuego: [], proximos: [], sinFecha: [], pasados: [],
  }
  // La consulta ya viene ordenada por inicio ascendente.
  for (const evento of eventos) {
    const grupo = grupoDeEvento(evento, corte)
    if (grupo !== 'cerrados') grupos[grupo].push(evento)
  }
  grupos.pasados.reverse()
  return grupos
}

export function cantidadJugadores(total: number) {
  return total === 1 ? '1 jugador' : `${total} jugadores`
}

function normalizar(texto: string) {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
}

/** Busca palabras en cualquier orden, también con nombres o sedes sin tilde. */
export function buscarEnArchivo(busqueda: string) {
  const terminos = normalizar(busqueda).split(/\s+/)
  return (...campos: (string | null | undefined)[]) => {
    const texto = normalizar(campos.join(' '))
    return terminos.every(termino => texto.includes(termino))
  }
}
