#!/usr/bin/env tsx
// npx tsx scripts/guardado-mazo.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  aceptaRemoto, enOrdenMazo, mismaRevision, nuevaRevision,
} from '../src/services/guardadoMazo'
import type { Deck } from '../src/types'

const base: Deck = {
  id: 'mazo-a', name: 'Prueba', format: 'premier', leaders: [], base: null, mainDeck: [],
  sideboard: [], isValid: false, validationErrors: [], isPublic: false, createdAt: 1, updatedAt: 1,
}

test('las ediciones rápidas se confirman por revisión, sin sobrescribir cambios pendientes', () => {
  const primera = nuevaRevision(base, 'un-usuario')
  const segunda = nuevaRevision(primera, 'un-usuario')
  assert.ok(segunda.updatedAt > primera.updatedAt)
  assert.notEqual(primera.pendienteNube?.revision, segunda.pendienteNube?.revision)
  assert.equal(mismaRevision(segunda, primera), false)
  assert.equal(mismaRevision({ ...segunda }, segunda), true)
  assert.equal(aceptaRemoto(segunda, { ...base, updatedAt: segunda.updatedAt + 10 }), false)
  const confirmada = { ...segunda, pendienteNube: undefined }
  assert.equal(aceptaRemoto(confirmada, primera), false)
  assert.equal(aceptaRemoto(confirmada, { ...base, updatedAt: segunda.updatedAt + 10 }), true)
  assert.equal(aceptaRemoto(undefined, base), true)
  assert.equal(nuevaRevision(base).pendienteNube, undefined)
})

test('una subida lenta no bloquea IndexedDB ni el envío de otro mazo', async () => {
  const orden: string[] = []
  let terminar!: () => void
  const esperar = new Promise<void>(resolve => { terminar = resolve })
  const primero = enOrdenMazo('nube', 'a', async () => {
    orden.push('iniciar')
    await esperar
    orden.push('terminar')
  })
  const segundo = enOrdenMazo('nube', 'a', async () => { orden.push('siguiente') })
  await enOrdenMazo('local', 'a', async () => { orden.push('local') })
  await enOrdenMazo('nube', 'b', async () => { orden.push('otro') })
  assert.deepEqual(orden, ['iniciar', 'local', 'otro'])
  terminar()
  await Promise.all([primero, segundo])
  assert.deepEqual(orden, ['iniciar', 'local', 'otro', 'terminar', 'siguiente'])
})

test('un fallo de escritura se informa y no bloquea el reintento', async () => {
  const fallo = enOrdenMazo('local', 'a', async () => { throw new Error('Sin espacio') })
  const siguiente = enOrdenMazo('local', 'a', async () => 'ok')
  await assert.rejects(fallo, /Sin espacio/)
  assert.equal(await siguiente, 'ok')
})
