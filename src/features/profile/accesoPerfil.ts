import { esRutaInterna } from '../../services/rutaInterna'

export type ModoAcceso = 'select' | 'register' | 'login' | 'forgot-password'

/** El query solo puede abrir formularios públicos, nunca el cambio de contraseña. */
export function leerModoAcceso(search: string): ModoAcceso {
  const modo = new URLSearchParams(search).get('modo')
  return modo === 'register' || modo === 'login' || modo === 'forgot-password'
    ? modo
    : 'select'
}

/** Mantiene la ruta pedida por AuthGate y descarta destinos externos. */
export function destinoTrasAcceso(search: string): string | null {
  const destino = new URLSearchParams(search).get('next')
  if (!destino) return null
  if (!esRutaInterna(destino) || destino.includes('#')) return '/profile'
  const ruta = new URL(destino, 'https://holocron.invalid')
  // No volver a encadenar un formulario ni copiar tokens de recuperación.
  if (/^\/profile\/?$/i.test(ruta.pathname) || !esRutaInterna(ruta.pathname)) return '/profile'
  if (['access_token', 'refresh_token', 'token_hash', 'provider_token'].some(k => ruta.searchParams.has(k))) {
    return '/profile'
  }
  return destino
}

export function rutaAccesoPerfil(modo: Exclude<ModoAcceso, 'select'>, search = ''): string {
  const params = new URLSearchParams({ modo })
  const destino = destinoTrasAcceso(search)
  if (destino && destino !== '/profile') params.set('next', destino)
  return `/profile?${params.toString()}`
}

/** El hash del enlace de recuperación se queda en la página de origen. */
export function rutaDeIngreso({ pathname, search }: { pathname: string; search: string }) {
  return rutaAccesoPerfil('login', new URLSearchParams({ next: pathname + search }).toString())
}
