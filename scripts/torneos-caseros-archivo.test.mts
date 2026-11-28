import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { db } from '../src/services/db/index.ts'
import { leerTorneosDelDispositivo, caserosDelArchivo } from '../src/services/torneosCaserosLocales.ts'
import type { Tournament } from '../src/types/index.ts'

function torneo(id: string, cambios: Partial<Tournament> = {}): Tournament {
  return {
    id, name: 'Amistoso del sábado', format: 'premier', matchType: 'bo3', maxRounds: 3,
    avoidRematches: true, players: [], rounds: [], status: 'finished', eventCode: 'ABC123',
    createdAt: 1, updatedAt: 1, ...cambios,
  }
}

try {
  // Misma base e índices que usa el jugador. orderBy('updatedAt') fallaba con SchemaError.
  await db.tournaments.bulkPut([
    torneo('viejito', { createdAt: 10, updatedAt: undefined }),
    torneo('publicado', { profileId: 'ana', updatedAt: 30, codigoArchivo: 'CAS-123456789ABC' }),
    torneo('activo', { status: 'active', updatedAt: 40 }),
    torneo('otra-cuenta', { profileId: 'bea', updatedAt: 50 }),
  ])
  const locales = await leerTorneosDelDispositivo('ana')
  assert.deepEqual(locales.map(t => t.id), ['activo', 'publicado', 'viejito'])
  assert.deepEqual(caserosDelArchivo(locales, []).map(t => t.id), ['publicado', 'viejito'])
  assert.deepEqual(caserosDelArchivo(locales, [{ fuente: 'casero', code: 'CAS-123456789ABC' }]).map(t => t.id), ['viejito'])
  assert.equal(caserosDelArchivo(locales, [{ fuente: null, code: 'CAS-123456789ABC' }]).length, 2)
  assert.ok((await leerTorneosDelDispositivo('bea')).some(t => t.id === 'viejito'))
  console.log('Archivo casero: lectura con los índices reales, compatibilidad, aislamiento por cuenta y deduplicación correctos.')
} finally {
  await db.delete()
}
