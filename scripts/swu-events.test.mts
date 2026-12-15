import assert from 'node:assert/strict'
import test from 'node:test'
import { parseList, parseUpcoming, parseEvent } from '../api/swu-events.ts'

function render(datos: object, total = 2) {
  const json = '2c:' + JSON.stringify(['$', 'tabla', null, datos]) + '\n'
  const parte = (str: string) => '<script>self.__next_f.push(' + JSON.stringify([1, str]) + ')</script>'
  return '<p>Showing 1 to 1 of ' + total + ' entries</p>' + parte(json.slice(0, 37)) + parte(json.slice(37))
}

test('incluye las páginas siguientes sin otras descargas y conserva ausencias', () => {
  const fila = {
    date: '2026-12-01', href: '/event/copa-2026-12-01-centro/', nom: 'Copa del Centro',
    leader: { nom: 'Sol' }, base: { nom: 'Blue' }, joueurs: 32,
    niveau: { nom: 'Regional' }, pays: { nom: 'SV' }, set: 'ASH',
  }
  const r = parseList(render({ lignes: [fila, {
    ...fila, href: '/event/copa-2026-12-01-sur/', leader: { nom: 'Unknow Leader' }, base: null, joueurs: null,
  }] }))
  assert.equal(r.filas, 2)
  assert.deepEqual(r.tournaments[0], {
    slug: 'copa-2026-12-01-centro', name: 'Copa del Centro', date: '2026-12-01',
    leader: 'Sol', base: 'Blue', country: 'SV', level: 'Regional', players: 32, set: 'ASH',
  })
  assert.equal(r.tournaments[1].leader, null)
  assert.equal(r.tournaments[1].base, null)
  assert.equal(r.tournaments[1].players, 0)
  assert.throws(() => parseList(render({ lignes: [fila] })), /incompleta/)
})

test('admite enlaces relativos y anteriores con caracteres codificados', () => {
  const row = (url: string) => `<tr><td>2026/11/28</td><td><a href="${url}">Copa</a></td>
    <td><img alt="Sol"><img alt="Blue"></td><td>SV</td><td>Regional</td><td>16 players</td>
    <td>ASH</td><td></td></tr>`
  const a = row('https://www.swu-competitivehub.com/event/copa-2026-11-28-%E5%8C%97/')
  const b = row('/event/copa-2026-11-28-sur/')
  const tabla = parseList(`<table id="tableTournaments"><tbody>${a}${b}</tbody></table>`)
  assert.deepEqual(tabla.tournaments.map(t => t.slug), ['copa-2026-11-28-北', 'copa-2026-11-28-sur'])
  assert.equal(tabla.tournaments[1].date, '2026-11-28')
})

test('agenda ordena por fecha y distingue capacidad de inscritos', () => {
  const evento = { date: '20261227', name: 'Copa', level: 'Regional', city: 'Santa Ana',
    country: 'SV', players: '120', permalink: '/event/copa-2026-12-27-santa-ana/' }
  const r = parseUpcoming(render({ donnees: { events: [evento, { ...evento, date: '20261219', players: '' }] } }))
  assert.deepEqual(r.events.map(e => e.date), ['2026-12-19', '2026-12-27'])
  assert.equal(r.events[1].players, 0)
  assert.equal(r.events[1].capacity, 120)
  assert.equal(r.events[0].capacity, undefined)
})

test('parseEvent conserva los enlaces antiguos y resuelve las listas nuevas del Hub', () => {
  const melee = 'https://melee.gg/Decklist/View/00000000-0000-4000-8000-000000000001'
  const fila = (puesto: number, href: string) =>
    `<tr><td>${puesto}</td><td><img alt="Astra"><img alt="Blue"></td>
       <td><a href="${href}">See list</a></td><td><a>Sol ${puesto}</a></td></tr>`
  const vacia = '<tr data-aucune=""><td colSpan="4">No matching entries</td></tr>'
  const tabla = (filas: string) => `<table><caption>Results</caption><tbody>${filas}${vacia}</tbody></table>`
  const actual = parseEvent(tabla(fila(1, '/decklist/123/') + fila(2, 'https://otro.invalid/decklist/77/')))
  assert.equal(actual.filas, 2)
  assert.deepEqual(actual.standings[0], {
    place: 1, player: 'Sol 1', leader: 'Astra', base: 'Blue',
    decklistUrl: 'https://www.swu-competitivehub.com/decklist/123/',
  })
  assert.equal(actual.standings[1].decklistUrl, null)
  assert.deepEqual(parseEvent(tabla('')), { filas: 0, standings: [] })
  const anterior = parseEvent(`<table id="tableResults"><tbody>${fila(2, '')}${fila(1, melee)}</tbody></table>`)
  assert.deepEqual(anterior.standings.map(f => f.place), [1, 2])
  assert.equal(anterior.standings[0].decklistUrl, melee)
})
