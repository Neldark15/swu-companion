import assert from 'node:assert/strict'
import { destinoTrasAcceso, leerModoAcceso, rutaAccesoPerfil, rutaDeIngreso } from '../src/features/profile/accesoPerfil.ts'

for (const modo of ['register', 'login', 'forgot-password'] as const) {
  const destino = '/liga/puente?temporada=3&mesa=2'
  const ruta = rutaAccesoPerfil(modo, `?next=${encodeURIComponent(destino)}`)
  const url = new URL(ruta, 'https://swusv.com')
  assert.equal(url.pathname, '/profile')
  assert.equal(leerModoAcceso(url.search), modo)
  assert.equal(destinoTrasAcceso(url.search), destino)
  // Cambiar el formulario mantiene el retorno de AuthGate.
  assert.equal(destinoTrasAcceso(new URL(rutaAccesoPerfil('login', url.search), url).search), destino)
}

for (const modo of ['', 'reset-password', 'profile', 'customize', 'otro']) {
  assert.equal(leerModoAcceso(`?modo=${modo}`), 'select')
}
assert.equal(destinoTrasAcceso('?modo=register'), null)
for (const destino of ['https://otro.test', '//otro.test', '/\\otro.test', '\\otro.test', '/\n/otro.test']) {
  const search = `?next=${encodeURIComponent(destino)}`
  assert.equal(destinoTrasAcceso(search), '/profile')
  assert.equal(new URL(rutaAccesoPerfil('register', search), 'https://swusv.com').searchParams.has('next'), false)
}
assert.equal(destinoTrasAcceso('?next=%2Fexplore%3Ftab%3Dmarket%26carta%3Dabc'), '/explore?tab=market&carta=abc')
for (const destino of ['/profile?next=/otra', '/torneos#access_token=no', '/rank?refresh_token=no', '/a/..//otro.test']) {
  assert.equal(destinoTrasAcceso(new URLSearchParams({ next: destino }).toString()), '/profile')
}
for (const ruta of ['/torneos?t=proximos&origen=chat', '/events/join?code=SWU1234', '/liga/ejemplo?mesa=2&tab=partidas']) {
  const origen = new URL(ruta + '#access_token=no', 'https://swusv.com')
  const login = new URL(rutaDeIngreso(origen), origen)
  assert.equal(leerModoAcceso(login.search), 'login')
  assert.equal(destinoTrasAcceso(login.search), ruta)
  assert.equal(login.search.includes('access_token'), false)
}
console.log('Acceso: modos públicos, retorno de AuthGate y destinos externos verificados.')
