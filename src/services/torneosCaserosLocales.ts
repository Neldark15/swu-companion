import { db } from './db'
import type { Tournament } from '../types'
import type { TorneoResumen } from './torneosHistoricos'

/** updatedAt no es índice Dexie. Un torneo antiguo puede no traerlo. */
export async function leerTorneosDelDispositivo(perfilId: string): Promise<Tournament[]> {
  const torneos = await db.tournaments.toArray()
  return torneos
    .filter(t => !t.profileId || t.profileId === perfilId)
    .sort((a, b) => (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt))
}

/** Si la nube no responde, las copias de este dispositivo siguen accesibles. */
export function caserosDelArchivo(
  locales: Tournament[],
  publicos: Pick<TorneoResumen, 'fuente' | 'code'>[],
): Tournament[] {
  const publicados = new Set(publicos.filter(t => t.fuente === 'casero').map(t => t.code))
  return locales.filter(t => t.status === 'finished' && !(t.codigoArchivo && publicados.has(t.codigoArchivo)))
}
