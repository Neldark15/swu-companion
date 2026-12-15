import { strict as assert } from 'node:assert'
import { buscarEnArchivo, cantidadJugadores, grupoDeEvento, motivoInscripcionCerrada, partirPorFecha } from '../src/services/agendaTorneos.ts'
import { inicioDelDiaSVenUTC } from '../src/services/horaSV.ts'

const corte = inicioDelDiaSVenUTC('2026-12-16T05:59:00.000Z').getTime()
const abierto = (date: string | null) => ({ date, status: 'open' as const })
const enJuego = { date: '2026-01-10T12:00:00Z', status: 'active' as const }
const anterior = abierto('2026-11-28T12:00:00Z')
const ayer = abierto('2026-12-15T05:59:59.999Z')
const hoy = abierto('2026-12-15T00:00:00-06:00')
const despues = abierto('2026-12-19T16:00:00Z')
const sinFecha = abierto(null)
const cerrado = { ...hoy, status: 'finished' as const }
const cancelado = { ...despues, status: 'cancelled' as const }
assert.deepEqual(partirPorFecha([enJuego, anterior, ayer, hoy, despues, sinFecha, cerrado, cancelado], corte), {
  enJuego: [enJuego], proximos: [hoy, despues], sinFecha: [sinFecha], pasados: [ayer, anterior],
})
assert.equal(grupoDeEvento(abierto('2026-12-15T06:00:00+00:00'), corte), 'proximos')
assert.equal(grupoDeEvento(abierto('invalida'), corte), 'pasados')
assert.equal(grupoDeEvento({ ...enJuego, date: null }, corte), 'enJuego')
assert.equal(motivoInscripcionCerrada(sinFecha), null)
assert.equal(motivoInscripcionCerrada(abierto(new Date().toISOString())), null)
assert.match(motivoInscripcionCerrada(abierto('2000-01-01T00:00:00Z')) ?? '', /pasó/)
for (const torneo of [enJuego, cancelado, cerrado]) assert.ok(motivoInscripcionCerrada(torneo))

assert.equal(cantidadJugadores(1), '1 jugador')
assert.equal(cantidadJugadores(0), '0 jugadores')
assert.equal(cantidadJugadores(8), '8 jugadores')
const archivo = ['Torneo de Sábado', 'Antiguo Cuscatlán', 'SV123']
assert.ok(buscarEnArchivo('  CUSCATLAN  sabado ')(...archivo))
assert.ok(buscarEnArchivo('sv123')(...archivo))
assert.ok(buscarEnArchivo(' ')(null, undefined))
assert.equal(buscarEnArchivo('Cuscatlán')('Otro torneo', null), false)
console.log('Agenda, inscripción vigente en El Salvador y búsqueda de Archivo correctas.')
