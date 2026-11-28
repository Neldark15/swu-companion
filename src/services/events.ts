import type { TipoTorneo } from './tipoTorneo'
import { supabase, isSupabaseReady } from './supabase'
import { inicioDelDiaSVenUTC } from './horaSV'

// ─── Types ───────────────────────────────────────────────────

export interface OfficialEvent {
  id: string
  organizer_id: string
  name: string
  description: string | null
  format: string
  match_type: string
  code: string
  max_players: number
  date: string | null
  location: string | null
  status: 'open' | 'active' | 'finished' | 'cancelled'
  /* Estaban en la fila (la consulta es `select('*')`) pero no en el tipo, así
     que cualquier pantalla que quisiera ramificar por el tipo de torneo no
     compilaba — y era justo lo que hacía falta para los torneos de mesas. */
  tournament_type: TipoTorneo
  max_rounds: number | null
  current_round: number
  /**
   * El logo del torneo, como URL de Storage.
   *
   * Viajaba en la fila desde siempre —la consulta es `select('*')`— pero no
   * estaba en el tipo, así que ninguna pantalla podía pintarlo sin que
   * TypeScript la parara. Otra capacidad entera sin puerta.
   */
  image_url: string | null
  created_at: string
  updated_at: string
  // Joined data
  organizer_name?: string
  organizer_avatar?: string
  /**
   * Cuánta gente se inscribió. **`undefined` significa «sin dato»**, no cero:
   * si la consulta de inscripciones falla (RLS, red, 5xx de PostgREST) o llega
   * recortada, este campo NO viaja y la UI tiene que decir «—». Pintar un 0
   * ahí es anunciar un torneo vacío que tiene 12 inscritos.
   */
  registered_count?: number
  is_registered?: boolean
}

/**
 * Cuántos inscritos tiene cada evento. `null` = no se pudo saber.
 *
 * Dos defectos que tapaba la versión de una línea (`(regCounts || []).filter…`):
 *
 * 1. **Sin `error`.** Un fallo dejaba `regCounts` en `null` y `.length` daba
 *    **0** — el gotcha 2f exacto, en la pantalla que ve todo el mundo.
 * 2. **Sin tope.** PostgREST corta en 1.000 filas EN SILENCIO, así que en
 *    cuanto la suma de inscripciones de los eventos listados pasara de 1.000
 *    todos los contadores empezaban a mentir hacia abajo sin aviso.
 *
 * Se pide una fila de más que el tope: si vuelven `TOPE + 1`, hay recorte y se
 * devuelve `null` en vez de un conteo bajo que parece cierto.
 */
const TOPE_INSCRIPCIONES = 2000

async function contarInscritos(eventIds: string[]): Promise<Map<string, number> | null> {
  if (eventIds.length === 0) return new Map()

  const { data, error } = await supabase
    .from('event_registrations')
    .select('event_id')
    .in('event_id', eventIds)
    .limit(TOPE_INSCRIPCIONES + 1)

  if (error || !data) {
    console.warn('[eventos] inscritos:', error?.message)
    return null
  }
  if (data.length > TOPE_INSCRIPCIONES) {
    console.warn('[eventos] inscritos: más de', TOPE_INSCRIPCIONES, '— el conteo sería parcial')
    return null
  }

  const mapa = new Map<string, number>()
  for (const r of data) {
    const id = r.event_id as string
    mapa.set(id, (mapa.get(id) ?? 0) + 1)
  }
  // Un evento sin inscripciones sí es un 0 de verdad.
  for (const id of eventIds) if (!mapa.has(id)) mapa.set(id, 0)
  return mapa
}

export interface EventRegistration {
  id: string
  event_id: string
  user_id: string
  status: 'registered' | 'checked_in' | 'dropped'
  registered_at: string
  /** «Nombre — Subtítulo», igual que en la clasificación. */
  leader_1?: string | null
  /** El segundo líder de un Twin Suns. `null` en Premier. */
  leader_2?: string | null
  /** Nombre pelado de la base. */
  base_carta?: string | null
  deck_nombre?: string | null
  // Joined
  player_name?: string
  player_avatar?: string
}

/** Lo que se declara al inscribirse. Todo opcional: nadie queda fuera por no saberlo todavía. */
export interface MazoDeclarado {
  leader_1?: string | null
  leader_2?: string | null
  base_carta?: string | null
  deck_nombre?: string | null
}

// ─── Code Generator ──────────────────────────────────────────

function generateEventCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // No I, O, 0, 1 to avoid confusion
  let code = 'SWU'
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)]
  }
  return code
}

// ─── Admin Check ─────────────────────────────────────────────

/**
 * El rol del usuario, o `null` cuando NO SE PUDO AVERIGUAR.
 *
 * Antes esto devolvía `'user'` en los dos casos: cuando efectivamente no sos
 * admin, y cuando la consulta falló por red mala, timeout o RLS. Como
 * `initAuth` pisa con el resultado el `isAdmin` que ya venía persistido —el
 * último dato bueno—, un admin con mala señal se degradaba a usuario normal y
 * `AdminLayout` lo expulsaba con `navigate('/', { replace: true })`; con
 * `replace` ni el botón Atrás lo devolvía.
 *
 * A quién le pasa: los organizadores. Y por el gotcha 2u organizador ⇒ admin,
 * o sea que es justo la persona corriendo el torneo en el local con la señal
 * peor la que perdía el panel del torneo en curso.
 *
 * Distinguir «no sé» permite conservar lo persistido. No es escalada de
 * privilegios: el rol en el cliente es cosmético, el servidor valida por RLS y
 * por `set_user_role()` / `cerrar_torneo()`.
 */
export async function getUserRole(userId: string): Promise<string | null> {
  return (await getPermisos(userId))?.role ?? null
}

/**
 * Rol y permisos de una persona, en UNA consulta.
 *
 * `blog_autor` va acá y no en su propia llamada porque se necesita en el mismo
 * momento y por la misma razón: decidir qué puertas pintar. Dos consultas
 * serían dos viajes para responder una sola pregunta.
 *
 * Devuelve `null` cuando NO SE PUDO averiguar, que es distinto de «no tiene
 * permiso»: quien llama no debe degradar a `user` ante un fallo de red, o
 * expulsa del panel a un admin con mala señal (§2v).
 */
export async function getPermisos(
  userId: string,
): Promise<{ role: string; blogAutor: boolean } | null> {
  if (!isSupabaseReady()) return { role: 'user', blogAutor: false }

  const { data, error } = await supabase
    .from('profiles')
    .select('role, blog_autor')
    .eq('id', userId)
    .single()

  if (error) return null

  return { role: (data?.role as string) || 'user', blogAutor: data?.blog_autor === true }
}

export async function checkIsAdmin(userId: string): Promise<boolean> {
  const role = await getUserRole(userId)
  // `null === 'admin'` daría false y reintroduciría el bug entero por la puerta
  // de atrás, así que el «no sé» se trata acá con el mismo criterio que arriba:
  // no afirmar que NO es admin cuando no se pudo comprobar.
  if (role === null) return false
  return role === 'admin'
}

// ─── Events CRUD ─────────────────────────────────────────────

export async function createOfficialEvent(data: {
  name: string
  description?: string
  format: string
  matchType: string
  tournamentType?: TipoTorneo
  maxPlayers: number
  date?: string
  location?: string
  /** Sede donde se juega. Liga el torneo a su página pública. */
  venueId?: string | null
  /** Afiche del evento. Sin él, la tarjeta del calendario cae al banner de la sede. */
  imageUrl?: string | null
  organizerId: string
}): Promise<{ ok: boolean; event?: OfficialEvent; error?: string }> {
  if (!isSupabaseReady()) return { ok: false, error: 'Sin conexión al servidor' }

  // Generate unique code (retry if collision)
  let code = generateEventCode()
  let attempts = 0
  while (attempts < 5) {
    const { data: existing } = await supabase
      .from('official_events')
      .select('id')
      .eq('code', code)
      .single()
    if (!existing) break
    code = generateEventCode()
    attempts++
  }

  const { data: event, error } = await supabase
    .from('official_events')
    .insert({
      organizer_id: data.organizerId,
      name: data.name,
      description: data.description || null,
      format: data.format,
      match_type: data.matchType,
      tournament_type: data.tournamentType || 'swiss',
      code,
      max_players: data.maxPlayers,
      date: data.date || null,
      location: data.location || null,
      venue_id: data.venueId || null,
      image_url: data.imageUrl || null,
    })
    .select()
    .single()

  if (error) {
    if (error.message.includes('policy')) {
      return { ok: false, error: 'No tiene permisos para crear eventos' }
    }
    return { ok: false, error: error.message }
  }

  return { ok: true, event }
}

export type ResultadoEventos =
  | { ok: true; datos: OfficialEvent[] }
  | { ok: false; mensaje: string }

/**
 * Los eventos abiertos y en curso, para la pantalla unificada de Torneos.
 *
 * ── Por qué no se reusa `getOfficialEvents` ──────────────────────────
 *
 * Esa devuelve `[]` ante un error de PostgREST, de RLS o de red, y encima
 * quien la llama le pone `.catch(() => [])`. O sea que un fallo se ve **byte a
 * byte** igual que «no hay torneos». En una pantalla que además es pública y
 * es la que abre la gente desde un enlace de WhatsApp, eso se lee como «esta
 * comunidad no hace torneos» (§2f, §4d). Acá el error viaja.
 *
 * ── El conteo de inscritos se pide APARTE y solo si sirve ────────────
 *
 * La policy `reg_select` solo deja ver TODAS las inscripciones a un admin: un
 * jugador normal y un anónimo leen 0 filas **sin error**, así que el conteo
 * les daría 0 de verdad para un torneo con doce adentro. Por eso `contar` es
 * explícito: si quien mira no puede contar, no se cuenta —ni se pinta.
 *
 * `is_registered` sí es fiable para cualquiera: la policy deja ver la fila
 * propia. Por eso se consulta solo con `userId` y no depende de `contar`.
 */
export async function listarEnCurso(
  userId?: string,
  contar = false,
): Promise<ResultadoEventos> {
  if (!isSupabaseReady()) return { ok: false, mensaje: 'Sin conexión con el servidor.' }

  const { data: events, error } = await supabase
    .from('official_events')
    .select('*')
    .in('status', ['open', 'active'])
    // Por cuándo EMPIEZA, no por cuándo se creó. Sin fecha va al final: un
    // evento sin fecha no es «el más viejo», es uno que no se sabe cuándo es.
    .order('date', { ascending: true, nullsFirst: false })

  if (error) return { ok: false, mensaje: error.message }
  if (!events || events.length === 0) return { ok: true, datos: [] }

  const ids = events.map(e => e.id as string)

  const [perfiles, inscritos, mias] = await Promise.all([
    supabase.from('profiles').select('id, name, avatar')
      .in('id', [...new Set(events.map(e => e.organizer_id as string))]),
    contar ? contarInscritos(ids) : Promise.resolve(null),
    userId
      ? supabase.from('event_registrations').select('event_id')
          .eq('user_id', userId).in('event_id', ids)
      : Promise.resolve({ data: null }),
  ])

  const porId = new Map((perfiles.data ?? []).map(p => [p.id, p]))
  const inscrito = new Set(((mias as { data: { event_id: string }[] | null }).data ?? [])
    .map(r => r.event_id))

  return {
    ok: true,
    datos: events.map(e => ({
      ...e,
      organizer_name: porId.get(e.organizer_id)?.name || 'Organizador',
      organizer_avatar: porId.get(e.organizer_id)?.avatar || '🎯',
      // `undefined` si no se contó o si el conteo falló: «no se sabe» no es cero.
      registered_count: inscritos?.get(e.id) ?? undefined,
      is_registered: userId ? inscrito.has(e.id) : undefined,
    })) as OfficialEvent[],
  }
}

/**
 * Parte la lista en «lo que viene» y «lo demás».
 *
 * El corte es la medianoche de El Salvador —la misma que usa
 * `getUpcomingOfficialEvents`—, no `Date.now()`: un torneo que arrancó esta
 * mañana sigue siendo «hoy» hasta que termine el día, y con la hora exacta
 * desaparecería de la lista a mitad de la primera ronda.
 *
 * Lo viejo NO se esconde: los eventos que nadie cerró siguen existiendo y
 * alguien tiene que poder verlos para cerrarlos. Solo se bajan de arriba.
 */
export function partirPorFecha(eventos: OfficialEvent[]): {
  vienen: OfficialEvent[]; pasados: OfficialEvent[]
} {
  const corte = inicioDelDiaSVenUTC().toISOString()
  const vienen: OfficialEvent[] = []
  const pasados: OfficialEvent[] = []
  for (const e of eventos) {
    if (e.date && e.date >= corte) vienen.push(e)
    else pasados.push(e)
  }
  // Los de atrás, del más reciente al más viejo. Los sin fecha, al final.
  pasados.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
  return { vienen, pasados }
}

export async function getOfficialEvents(userId?: string): Promise<OfficialEvent[]> {
  if (!isSupabaseReady()) return []

  // Fetch events
  const { data: events, error } = await supabase
    .from('official_events')
    .select('*')
    .in('status', ['open', 'active'])
    .order('created_at', { ascending: false })

  if (error || !events || events.length === 0) return []

  // Fetch organizer profiles separately (organizer_id refs auth.users, profiles.id = auth.users.id)
  const organizerIds = [...new Set(events.map(e => e.organizer_id))]
  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, name, avatar')
    .in('id', organizerIds)
  const profileMap = new Map((profiles || []).map(p => [p.id, p]))

  // Get registration counts
  const eventIds = events.map(e => e.id)
  const inscritos = await contarInscritos(eventIds)

  // Get user's registrations
  let userRegs: string[] = []
  if (userId) {
    const { data: myRegs } = await supabase
      .from('event_registrations')
      .select('event_id')
      .eq('user_id', userId)
      .in('event_id', eventIds)
    userRegs = (myRegs || []).map(r => r.event_id)
  }

  return events.map(e => {
    const profile = profileMap.get(e.organizer_id)
    return {
      ...e,
      organizer_name: profile?.name || 'Organizador',
      organizer_avatar: profile?.avatar || '🎯',
      // `undefined` cuando no se pudo contar: ver `contarInscritos`.
      registered_count: inscritos?.get(e.id),
      is_registered: userRegs.includes(e.id),
    } as OfficialEvent
  })
}

/**
 * Los eventos que todavía no pasaron, para anunciarlos en el Inicio.
 *
 * ── Cuándo deja de verse un evento ────────────────────────────────────
 *
 * El corte NO es «cuando empieza» sino **el final de su día**: un torneo que
 * arranca a las 9 de la mañana se sigue anunciando toda esa tarde —la gente
 * llega tarde, pregunta, se suma a la siguiente ronda— y recién desaparece al
 * día siguiente. Es lo que pidió Nel y además es lo correcto: un evento en
 * curso es justo el que más interesa ver.
 *
 * El límite es la medianoche de EL SALVADOR, mandada en UTC (las 06:00Z de
 * ese mismo día). Con un corte fijo en UTC, acá —seis horas detrás— los
 * eventos se caerían del Inicio a las 6 de la tarde del día anterior.
 *
 * Y tampoco puede ser la medianoche de quien mira: `setHours(0,0,0,0)` usa la
 * zona del DISPOSITIVO. Medido corriendo el mismo cálculo con el reloj en
 * otras zonas, para un instante que en SV es el 8 de agosto a las 23:30:
 *
 *     El Salvador → 2026-08-08T06:00:00.000Z   ← el correcto
 *     Asia/Tokyo  → 2026-08-08T15:00:00.000Z   ← 9 h tarde
 *     UTC         → 2026-08-09T00:00:00.000Z   ← el día equivocado
 *
 * Con el corte de Tokio, un torneo de esa mañana desaparece del Inicio; con el
 * de UTC desaparecen todos los del día. El torneo se juega en la tienda, así
 * que el día que cuenta es el de la tienda.
 *
 * Se excluyen los `finished` y `cancelled`: un evento cancelado no se anuncia
 * aunque su fecha no haya llegado.
 */
export async function getUpcomingOfficialEvents(limite = 3): Promise<OfficialEvent[]> {
  if (!isSupabaseReady()) return []

  const medianocheDeHoy = inicioDelDiaSVenUTC()

  const { data: events, error } = await supabase
    .from('official_events')
    .select('*')
    .in('status', ['open', 'active'])
    .not('date', 'is', null)
    .gte('date', medianocheDeHoy.toISOString())
    // Por cuándo EMPIEZA, no por cuándo se creó: en una lista de «lo que
    // viene», lo más cercano va primero.
    .order('date', { ascending: true })
    .limit(limite)

  // Gotcha 2f: sin mirar `error`, un fallo de RLS se vería igual que «no hay
  // eventos» y el Inicio se quedaría mudo sin que nadie se entere.
  if (error) {
    console.warn('[eventos] próximos:', error.message)
    return []
  }
  if (!events || events.length === 0) return []

  const organizerIds = [...new Set(events.map(e => e.organizer_id))]
  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, name, avatar')
    .in('id', organizerIds)
  const profileMap = new Map((profiles || []).map(p => [p.id, p]))

  const inscritos = await contarInscritos(events.map(e => e.id))

  return events.map(e => ({
    ...e,
    organizer_name: profileMap.get(e.organizer_id)?.name || 'Organizador',
    organizer_avatar: profileMap.get(e.organizer_id)?.avatar || '🎯',
    registered_count: inscritos?.get(e.id),
  } as OfficialEvent))
}

/**
 * El evento por código, EN CUALQUIER ESTADO.
 *
 * `getEventByCode` filtra `status in ('open','active')` porque su uso es
 * inscribirse: a un torneo cerrado no se entra. Pero para OPERARLO —ver la
 * clasificación, exportar la tabla, redactar el artículo— hace falta poder
 * abrir uno terminado, y con el filtro puesto la pantalla decía «no se
 * encontró el torneo» para todos los torneos ya jugados.
 */
export async function getEventByCodeAnyStatus(code: string): Promise<OfficialEvent | null> {
  if (!isSupabaseReady()) return null

  const { data, error } = await supabase
    .from('official_events')
    .select('*')
    .eq('code', code.toUpperCase())
    .maybeSingle()

  if (error || !data) return null

  const { data: profile } = await supabase
    .from('profiles')
    .select('name, avatar')
    .eq('id', (data as { organizer_id: string }).organizer_id)
    .maybeSingle()

  const { count } = await supabase
    .from('event_registrations')
    .select('*', { count: 'exact', head: true })
    .eq('event_id', (data as { id: string }).id)

  return {
    ...(data as object),
    organizer_name: profile?.name || 'Organizador',
    organizer_avatar: profile?.avatar || '🎯',
    // `undefined` si la consulta falló: «no se sabe» no es cero.
    registered_count: count ?? undefined,
  } as OfficialEvent
}

export async function getEventByCode(code: string): Promise<OfficialEvent | null> {
  if (!isSupabaseReady()) return null

  const { data, error } = await supabase
    .from('official_events')
    .select('*')
    .eq('code', code.toUpperCase())
    .in('status', ['open', 'active'])
    .single()

  if (error || !data) return null

  // Get organizer profile
  const { data: profile } = await supabase
    .from('profiles')
    .select('name, avatar')
    .eq('id', data.organizer_id)
    .single()

  /* El conteo va bajo RLS: cuenta SOLO las filas que quien pregunta puede
     ver. Para un jugador normal eso era 1 (la suya) o 0, y el `|| 0` remataba
     convirtiendo el `null` de un error en un cero creíble: un torneo con doce
     inscritos se le pintaba «0/16» y decidía no ir.
     `?? undefined` deja que la pantalla diga «—» en vez de inventar un cero. */
  const { count } = await supabase
    .from('event_registrations')
    .select('*', { count: 'exact', head: true })
    .eq('event_id', data.id)

  return {
    ...data,
    organizer_name: profile?.name || 'Organizador',
    organizer_avatar: profile?.avatar || '🎯',
    registered_count: count ?? undefined,
  } as OfficialEvent
}

export async function joinOfficialEvent(
  eventId: string,
  userId: string,
  mazo?: MazoDeclarado,
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseReady()) return { ok: false, error: 'Sin conexión' }

  const { error } = await supabase
    .from('event_registrations')
    .insert({
      event_id: eventId,
      user_id: userId,
      leader_1: mazo?.leader_1 ?? null,
      leader_2: mazo?.leader_2 ?? null,
      base_carta: mazo?.base_carta ?? null,
      deck_nombre: mazo?.deck_nombre ?? null,
    })

  if (error) {
    if (error.message.includes('duplicate')) {
      return { ok: false, error: 'Ya está inscrito en este evento' }
    }
    return { ok: false, error: error.message }
  }

  return { ok: true }
}

/**
 * Cambiar el mazo declarado sin volver a inscribirse.
 *
 * Hace falta porque la gente se anota temprano y decide el mazo la noche
 * anterior. Sin esto tendría que darse de baja y volver a entrar, y eso pierde
 * el lugar en un torneo con cupo.
 */
export async function declararMazo(
  eventId: string,
  userId: string,
  mazo: MazoDeclarado,
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseReady()) return { ok: false, error: 'Sin conexión' }

  const { data, error } = await supabase
    .from('event_registrations')
    .update({
      leader_1: mazo.leader_1 ?? null,
      leader_2: mazo.leader_2 ?? null,
      base_carta: mazo.base_carta ?? null,
      deck_nombre: mazo.deck_nombre ?? null,
    })
    .eq('event_id', eventId)
    .eq('user_id', userId)
    .select('id')

  if (error) return { ok: false, error: error.message }
  // §2u: un UPDATE frenado por RLS toca 0 filas SIN error.
  if (!data || data.length === 0) {
    return { ok: false, error: 'No se pudo guardar: ¿seguís inscrito en este torneo?' }
  }
  return { ok: true }
}

export async function leaveOfficialEvent(eventId: string, userId: string): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseReady()) return { ok: false, error: 'Sin conexión' }

  const { error } = await supabase
    .from('event_registrations')
    .delete()
    .eq('event_id', eventId)
    .eq('user_id', userId)

  if (error) return { ok: false, error: error.message }
  return { ok: true }
}

/**
 * Los inscritos de un torneo.
 *
 * Devuelve `null` cuando NO SE PUDO saber, y `[]` solo cuando de verdad no hay
 * nadie. Antes las dos cosas eran `[]`: un fallo de RLS o de red pintaba
 * «Esperando jugadores…» en un torneo con doce adentro, y desde afuera se veía
 * exactamente igual que una sala vacía (§2f, §4d).
 */
export async function getEventRegistrations(eventId: string): Promise<EventRegistration[] | null> {
  if (!isSupabaseReady()) return null

  /* El perfil se pide APARTE, no con un `profiles!fk(...)` embebido.
   *
   * Acá estaba el bug que dejaba el lobby vacío para todo el mundo: la
   * consulta decía `profiles!event_registrations_user_id_fkey(name, avatar)`,
   * o sea «traeme el perfil siguiendo esa clave foránea». Pero esa clave
   * apunta a `auth.users`, NO a `public.profiles` (verificado en
   * pg_constraint). PostgREST no puede resolver el enlace y devuelve error…
   * y como el error se tragaba, «no tengo permiso de leer esto» se veía
   * exactamente igual que «no se anotó nadie».
   *
   * Dos consultas y un mapa es lo que ya hacen `getOfficialEvents` y
   * `listarEnCurso` en este mismo archivo, por esta misma razón.
   */
  const { data, error } = await supabase
    .from('event_registrations')
    .select('*')
    .eq('event_id', eventId)
    .order('registered_at', { ascending: true })

  if (error) {
    console.warn('[eventos] inscritos:', error.message)
    return null
  }
  if (!data) return null
  if (data.length === 0) return []

  const ids = [...new Set(data.map(r => r.user_id as string))]
  const { data: perfiles } = await supabase
    .from('profiles')
    .select('id, name, avatar')
    .in('id', ids)
  const porId = new Map((perfiles ?? []).map(p => [p.id as string, p]))

  return data.map(r => {
    const p = porId.get(r.user_id as string)
    return {
      ...r,
      // Si el perfil no vino, el nombre se deja indefinido y la pantalla dirá
      // «Jugador». No se inventa: la inscripción sí existe.
      player_name: (p?.name as string | undefined),
      player_avatar: (p?.avatar as string | undefined),
    }
  }) as EventRegistration[]
}

export async function updateEventStatus(
  eventId: string,
  status: 'open' | 'active' | 'finished' | 'cancelled'
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseReady()) return { ok: false, error: 'Sin conexión' }

  const { error } = await supabase
    .from('official_events')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', eventId)

  if (error) return { ok: false, error: error.message }
  return { ok: true }
}

export async function updateOfficialEvent(
  eventId: string,
  updates: { date?: string | null; location?: string | null; name?: string; image_url?: string | null }
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseReady()) return { ok: false, error: 'Supabase no configurado' }

  // Verify we have an authenticated session
  const { data: session } = await supabase.auth.getSession()
  if (!session?.session) {
    return { ok: false, error: 'No hay sesión activa. Cierre sesión y vuelva a iniciar.' }
  }

  const payload: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (updates.date !== undefined) payload.date = updates.date
  if (updates.location !== undefined) payload.location = updates.location
  if (updates.name !== undefined) payload.name = updates.name
  if (updates.image_url !== undefined) payload.image_url = updates.image_url

  const { data, error } = await supabase
    .from('official_events')
    .update(payload)
    .eq('id', eventId)
    .select()

  if (error) return { ok: false, error: error.message }
  /* §2u: un UPDATE frenado por RLS toca 0 filas SIN error, así que esto NO se
     puede quitar. El texto sí cambió: el anterior le pedía a la persona que
     «ejecutara el SQL fix en el Dashboard de Supabase» — una instrucción de
     desarrollo, dirigida a alguien que solo quería cambiarle el nombre a su
     torneo y no puede hacer nada con eso. */
  if (!data || data.length === 0) {
    return { ok: false, error: 'No tenés permiso para editar este torneo.' }
  }
  return { ok: true }
}

export async function deleteOfficialEvent(eventId: string): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseReady()) return { ok: false, error: 'Sin conexión' }

  // CASCADE on event_registrations handles cleanup automatically
  const { data, error } = await supabase
    .from('official_events')
    .delete()
    .eq('id', eventId)
    .select()

  if (error) return { ok: false, error: error.message }
  if (!data || data.length === 0) {
    return { ok: false, error: 'Sin permiso para eliminar este evento' }
  }
  return { ok: true }
}

/**
 * Marcar que llegaste al local (check-in), o deshacerlo.
 *
 * ── Por qué esto no existía y por qué importa ────────────────────────
 *
 * El botón «Estoy listo» del lobby movía un estado de React y nada más: nadie
 * más lo veía, el contador «X listos de N» era siempre 0 para todos menos
 * para vos, y se reiniciaba al recargar. Aunque hubiera querido escribir, no
 * podía: `event_registrations` no tenía policy de UPDATE, ninguna.
 *
 * Ahora sí escribe, y como esa tabla publica sus cambios, el organizador ve
 * llegar a la gente en vivo — que es exactamente el dato con el que decide
 * cuándo arrancar.
 *
 * Presencia y check-in son cosas distintas: la presencia dice «tiene la app
 * abierta» y se va sola al guardar el teléfono; esto dice «llegué» y se
 * queda.
 */
export async function marcarLlegada(
  eventId: string,
  userId: string,
  llegue: boolean,
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseReady()) return { ok: false, error: 'Sin conexión' }

  const { data, error } = await supabase
    .from('event_registrations')
    .update({ status: llegue ? 'checked_in' : 'registered' })
    .eq('event_id', eventId)
    .eq('user_id', userId)
    .select('id')

  if (error) return { ok: false, error: error.message }
  // §2u: un UPDATE frenado por RLS afecta 0 filas SIN error. Sin esta
  // comprobación, no tener permiso se vería igual que haber marcado bien.
  if (!data || data.length === 0) {
    return { ok: false, error: 'No se pudo marcar: ¿seguís inscrito en este torneo?' }
  }
  return { ok: true }
}

/** ¿Esta persona puede llevar torneos? La regla vive en el servidor. */
export async function consultarPermisoTorneos(): Promise<boolean | null> {
  if (!isSupabaseReady()) return null
  const { data, error } = await supabase.rpc('puede_operar_torneo')
  // §2f: sin mirar el error, «no se pudo preguntar» se leería como «no puede»
  // y el organizador se quedaría sin sus botones sin saber por qué.
  if (error) { console.warn('[torneos] no se pudo saber si opera:', error.message); return null }
  return data === true
}

export async function puedoOperarTorneos(): Promise<boolean> {
  return (await consultarPermisoTorneos()) === true
}

/**
 * Cargar el mazo de OTRA persona. Solo quien organiza.
 *
 * En la mesa real media sala no abre la app hasta que empieza el torneo, y el
 * organizador necesita poder anotar «este juega Vader / Mos Eisley» sin
 * perseguir a nadie. El permiso lo comprueba el servidor, no esta función.
 */
export async function declararMazoDe(
  eventId: string,
  personaId: string,
  mazo: MazoDeclarado,
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseReady()) return { ok: false, error: 'Sin conexión' }
  const { error } = await supabase.rpc('declarar_mazo_de', {
    p_evento: eventId,
    p_persona: personaId,
    p_leader_1: mazo.leader_1 ?? null,
    p_leader_2: mazo.leader_2 ?? null,
    p_base: mazo.base_carta ?? null,
    p_nombre: mazo.deck_nombre ?? null,
  })
  if (error) return { ok: false, error: error.message }
  return { ok: true }
}

/** Tipos e imagen: lo mismo que acepta el bucket, para avisar ANTES de subir. */
const LOGO_TIPOS = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']
const LOGO_MAX = 3 * 1024 * 1024

/**
 * Sube el logo de un torneo y devuelve su URL pública.
 *
 * ── Por qué a Storage y no como texto en la fila ─────────────────────
 *
 * La tentación es guardarlo como data URI en `image_url`, que es lo que hacen
 * los avatares. Acá sería caro: esa fila se lee en CADA carga de la lista de
 * torneos, y un data URI dentro de un JSON no lo cachea el navegador (§4m).
 * Un logo de 200 KB se bajaría entero cada vez que alguien abre la lista, por
 * cada torneo. En Storage se baja una vez y queda cacheado.
 */
export async function subirLogoTorneo(
  archivo: File,
  userId: string,
): Promise<{ ok: boolean; url?: string; error?: string }> {
  if (!isSupabaseReady()) return { ok: false, error: 'Sin conexión con el servidor.' }
  if (!LOGO_TIPOS.includes(archivo.type)) {
    return { ok: false, error: 'Tiene que ser una imagen JPG, PNG, WebP o AVIF.' }
  }
  if (archivo.size > LOGO_MAX) {
    return { ok: false, error: `La imagen pesa ${(archivo.size / 1048576).toFixed(1)} MB y el máximo son 3 MB.` }
  }

  const ext = archivo.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'png'
  // La carpeta ES el uid: es lo que la política de Storage exige para dejar
  // escribir, y lo que impide tocar la carpeta de otro.
  const ruta = `${userId}/logo-${Date.now()}.${ext}`

  const { error } = await supabase.storage.from('torneos').upload(ruta, archivo, {
    cacheControl: '3600',
    upsert: false,
  })
  if (error) return { ok: false, error: error.message }

  const { data } = supabase.storage.from('torneos').getPublicUrl(ruta)
  return { ok: true, url: data.publicUrl }
}

/**
 * El logo por defecto de cada formato.
 *
 * ── Por qué esto y no un archivo en el repo ──────────────────────────
 *
 * Un archivo en `public/` obliga a un despliegue cada vez que cambie un logo.
 * Acá lo sube quien organiza, una vez, desde la app.
 *
 * Y es una tabla aparte y no una columna de `official_events` porque contesta
 * otra pregunta: `image_url` es «el logo DE ESTE torneo», esto es «el logo por
 * omisión de los torneos de este formato». Un torneo puede poner el suyo sin
 * tocar el de los demás.
 */
export async function getLogosPorFormato(): Promise<Map<string, string>> {
  if (!isSupabaseReady()) return new Map()
  const { data, error } = await supabase.from('torneo_logo_formato').select('formato, url')
  if (error) { console.warn('[torneos] logos por formato:', error.message); return new Map() }
  return new Map((data ?? []).map(r => [r.formato as string, r.url as string]))
}

export async function fijarLogoDeFormato(
  formato: string,
  url: string | null,
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseReady()) return { ok: false, error: 'Sin conexión' }

  if (url === null) {
    const { error } = await supabase.from('torneo_logo_formato').delete().eq('formato', formato)
    if (error) return { ok: false, error: error.message }
    return { ok: true }
  }

  const { data, error } = await supabase
    .from('torneo_logo_formato')
    .upsert({ formato, url, actualizado_en: new Date().toISOString() })
    .select('formato')
  if (error) return { ok: false, error: error.message }
  // §2u: un upsert frenado por RLS no devuelve filas Y NO da error.
  if (!data || data.length === 0) {
    return { ok: false, error: 'No tenés permiso para fijar el logo de un formato.' }
  }
  return { ok: true }
}

/**
 * Lo MÍNIMO que hay que saber de un torneo para darle su logo.
 *
 * Pide los tres campos que se leen y no un `OfficialEvent` entero, porque la
 * pantalla de proyección no trae un evento entero: trae lo que se puede leer
 * sin sesión. Exigir el tipo completo obligaría a inventarle campos vacíos
 * —y un campo inventado se ve igual que uno de verdad en la línea siguiente—.
 */
export type ConLogo = {
  image_url: string | null
  match_type: string
  format: string
}

/**
 * El logo que le toca a un torneo: el suyo, o el de su formato.
 *
 * El propio siempre gana. Si un torneo tiene arte especial, no se lo puede
 * pisar el de su formato — eso sería que subirlo no hiciera nada.
 */
export function logoDe(
  evento: ConLogo,
  porFormato: Map<string, string>,
): string | null {
  return evento.image_url
    ?? porFormato.get(evento.match_type)
    ?? porFormato.get(evento.format)
    ?? null
}

/**
 * El torneo en el que ESTÁS inscrito, si hay uno.
 *
 * ── Por qué es una consulta aparte y no un filtro de la lista ────────
 *
 * «Qué torneos hay» y «en cuál juego yo» son dos preguntas distintas y se
 * miran en momentos distintos. La primera es una lista para curiosear; la
 * segunda es lo que la persona necesita AHORA —dónde entrar, a qué hora, en
 * qué mesa quedó—, y por eso va arriba en el Inicio y no en una franja al pie.
 *
 * Empieza por `event_registrations` y no por los eventos: quien está inscrito
 * suele estarlo en UNO, así que se pregunta por esa fila y se traen solo esos
 * eventos, en vez de bajar todos los abiertos para descartarlos en el cliente.
 */
export async function miTorneoEnCurso(userId: string): Promise<OfficialEvent | null> {
  if (!isSupabaseReady() || !userId) return null

  const { data: mias, error: errMias } = await supabase
    .from('event_registrations')
    .select('event_id')
    .eq('user_id', userId)
  // §2f: sin mirar el error, «no se pudo preguntar» se leería como «no estás
  // inscrito en nada» y la tarjeta no aparecería nunca.
  if (errMias) { console.warn('[torneos] mi inscripción:', errMias.message); return null }
  if (!mias || mias.length === 0) return null

  const { data, error } = await supabase
    .from('official_events')
    .select('*')
    .in('id', mias.map(r => r.event_id as string))
    .in('status', ['open', 'active'])
    // El más cercano primero; los sin fecha, al final.
    .order('date', { ascending: true, nullsFirst: false })
    .limit(1)
  if (error) { console.warn('[torneos] mi torneo:', error.message); return null }
  if (!data || data.length === 0) return null

  const ev = data[0]
  const { data: perfil } = await supabase
    .from('profiles').select('name, avatar').eq('id', ev.organizer_id).maybeSingle()

  return {
    ...ev,
    organizer_name: perfil?.name || 'Organizador',
    organizer_avatar: perfil?.avatar || '🎯',
    is_registered: true,
  } as OfficialEvent
}
