import { db } from './db'
import type { Deck } from '../types'

// Metadatos exclusivos de IndexedDB. El JSON que se publica se construye en sync.ts.
export type MazoLocal = Deck & { pendienteNube?: { usuario: string; revision: string } }

// Los envíos de un mazo terminan en orden. Una mala conexión nunca bloquea
// su guardado local ni la edición de otro mazo.
const colas = new Map<string, Promise<void>>()
export function enOrdenMazo<T>(destino: 'local' | 'nube', id: string, operacion: () => Promise<T>): Promise<T> {
  const clave = destino + ':' + id
  const anterior = colas.get(clave) ?? Promise.resolve()
  const tarea = anterior.then(operacion)
  const final = tarea.then(limpiar, limpiar)
  colas.set(clave, final)
  function limpiar() { if (colas.get(clave) === final) colas.delete(clave) }
  return tarea
}

export function nuevaRevision(mazo: Deck, usuario?: string): MazoLocal {
  return {
    ...mazo,
    updatedAt: Math.max(Date.now(), (mazo.updatedAt || 0) + 1),
    pendienteNube: usuario ? { usuario, revision: crypto.randomUUID() } : undefined,
  }
}

export function guardarLocal(mazo: MazoLocal) {
  return enOrdenMazo('local', mazo.id, () => db.decks.put(mazo))
}

export function mismaRevision(actual: MazoLocal | undefined, enviada: MazoLocal) {
  return !!actual && actual.updatedAt === enviada.updatedAt &&
    actual.pendienteNube?.revision === enviada.pendienteNube?.revision
}

export async function confirmarEnvio(mazo: MazoLocal) {
  if (!mazo.pendienteNube) return
  await db.decks.where('id').equals(mazo.id).modify((local: MazoLocal) => {
    if (mismaRevision(local, mazo)) delete local.pendienteNube
  })
}

export function aceptaRemoto(local: MazoLocal | undefined, remoto: Deck) {
  return !local || (!local.pendienteNube && (local.updatedAt || 0) <= (remoto.updatedAt || 0))
}

// La lectura y la mezcla comparten transacción para que un guardado que
// coincida con el retorno a la lista no se pierda al aplicar la descarga.
export async function aplicarMazosRemotos(mazos: Deck[]) {
  if (!mazos.length) return
  await db.transaction('rw', db.decks, async () => {
    const locales = await db.decks.bulkGet(mazos.map(m => m.id))
    const nuevos = mazos.filter((m, i) => aceptaRemoto(locales[i], m))
    if (nuevos.length) await db.decks.bulkPut(nuevos)
  })
}
