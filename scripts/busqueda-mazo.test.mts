#!/usr/bin/env tsx
// npx tsx scripts/busqueda-mazo.test.mts
// El catálogo es local. Solo sustituimos el almacenamiento del navegador.
import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import { db } from '../src/services/db'
import { searchCards } from '../src/services/swuApi'

const datos = [
  ...Array.from({ length: 35 }, () => ['Vigilance']),
  ['Command', 'Villainy'],
  ...Array.from({ length: 32 }, () => ['Command', 'Heroism']),
  [],
].map((aspects, i) => ({
  id: 'c' + i, name: 'Ejemplo ' + i, setCode: 'SOR', setNumber: i + 1,
  aspects, type: 'Unit', cost: 3, traits: [], keywords: [],
}))

const sello = new Map([['swu_db_data_version', '3'], ['swu_db_expected_total', String(datos.length)]])
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: (k: string) => sello.get(k) }, configurable: true })
mock.method(db.cards, 'count', async () => datos.length)
mock.method(db.cards, 'toArray', async () => [...datos])
mock.method(globalThis, 'fetch', async () => { throw new Error('Sin conexión') })

test('filtra todos los aspectos antes de contar y paginar, incluidas las neutrales', async () => {
  const criterio = { allowedAspects: ['Command', 'Heroism'], cost: 3, limit: 30, requireComplete: true }
  const primera = await searchCards(criterio)
  const segunda = await searchCards({ ...criterio, offset: 30 })
  assert.equal(primera.total, 33)
  assert.equal(segunda.total, 33)
  assert.equal(primera.cards.length, 30)
  assert.equal(segunda.cards.length, 3)
  assert.deepEqual([...primera.cards, ...segunda.cards].map(c => c.id), datos.slice(36).map(c => c.id))
  assert.equal((await searchCards({ ...criterio, aspect: 'Heroism' })).total, 32)
  assert.equal((await searchCards({ ...criterio, aspect: 'Vigilance' })).total, 0)
})

test('una lista de favoritas vacía se distingue de no usar el filtro', async () => {
  assert.equal((await searchCards({})).total, datos.length)
  assert.equal((await searchCards({ favoriteIds: new Set() })).total, 0)
  assert.equal((await searchCards({ favoriteIds: new Set(['c68']) })).total, 1)
})

test('el constructor distingue una descarga incompleta de cero coincidencias', async () => {
  sello.set('swu_db_expected_total', String(datos.length + 1))
  try {
    await assert.rejects(searchCards({ requireComplete: true }), /incompleto/)
  } finally {
    sello.set('swu_db_expected_total', String(datos.length))
  }
})
