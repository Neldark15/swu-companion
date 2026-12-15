/**
 * Sync Service — Supabase ↔ Dexie
 * Supabase = source of truth, Dexie = offline cache
 */

/** Detect names that look like UIDs/tokens and return 'Jugador' instead */
function sanitizeName(name: string | null | undefined): string {
  if (!name) return 'Jugador'
  if (name.length >= 20 && !/\s/.test(name) && /^[a-zA-Z0-9_-]+$/.test(name)) return 'Jugador'
  return name
}

import { supabase, isSupabaseReady } from './supabase'
import { db } from './db'
import { aplicarMazosRemotos, confirmarEnvio, enOrdenMazo, mismaRevision, type MazoLocal } from './guardadoMazo'
import { guardarCantidadColeccion, fotoCambiosColeccion, aplicarColeccionRemota } from './collectionQueue'
import { perfilColeccionVigente, sincronizarColeccionPendiente } from './collectionSync'
import type { PlayerStats } from './gamification'
import { mesCalendarioSV, diaCalendarioSV } from './horaSV'

// ─── HELPERS ────────────────────────────────────────────────────

/**
 * El mes corriente en El Salvador.
 *
 * `getFullYear()/getMonth()` son los del dispositivo: el 31 de enero por la
 * tarde acá ya es 1 de febrero en Asia, y el XP de ese día se anotaba en el
 * ranking del mes equivocado según dónde estuviera el teléfono.
 */
function getCurrentMonth(): string {
  return mesCalendarioSV()
}

/** Convert camelCase PlayerStats to snake_case for Supabase */
/**
 * La fila de stats que el cliente PUEDE escribir.
 *
 * ── Lo que ya NO manda, y por qué ─────────────────────────────────────
 *
 * `xp`, `level` y los contadores de misiones **son del servidor**. Esto era
 * un upsert de fila ENTERA desde el Dexie local, y el XP tenía dos casas:
 * `claimMissionReward` lo sumaba en la nube sin tocar Dexie, y el siguiente
 * upsert lo pisaba con el valor viejo del aparato.
 *
 * No es teoría: medido en producción, **8 de 11 personas con misiones
 * cobradas perdieron pagos** — Nelson tenía 7 diarias cobradas y solo 2
 * registradas. Y como la misión queda marcada `claimed`, ese XP no se podía
 * volver a cobrar.
 *
 * Ahora el XP se suma con la RPC `sumar_xp`, que hace `xp = xp + n` en el
 * servidor. Un upsert no puede pisar lo que no envía.
 */
function statsToSnake(stats: PlayerStats, userId: string) {
  return {
    user_id: userId,
    wins: stats.wins,
    losses: stats.losses,
    matches_played: stats.matchesPlayed,
    tournaments_created: stats.tournamentsCreated,
    tournaments_finished: stats.tournamentsFinished,
    tournament_wins: stats.tournamentWins,
    tournament_top_placements: stats.tournamentTopPlacements,
    decks_created: stats.decksCreated,
    decks_valid: stats.decksValid,
    cards_collected: stats.cardsCollected,
    cards_favorited: stats.cardsFavorited,
    legendary_cards: stats.legendaryCards,
    rare_cards: stats.rareCards,
    current_streak: stats.currentStreak,
    best_streak: stats.bestStreak,
    login_days: stats.loginDays,
    last_login_date: stats.lastLoginDate,
    modes_played: stats.modesPlayed,
    gifts_received: stats.giftsReceived,
    gifts_sent: stats.giftsSent,
    lecciones_jedi_received: stats.leccionesJediReceived,
    creditos_imperiales_received: stats.creditosImperialesReceived,
    beskar_received: stats.beskarReceived,
    holocron_received: stats.holocronReceived,
    cristal_kyber_received: stats.cristalKyberReceived,
    // Los contadores de misiones también son del servidor: se escriben en el
    // MISMO update que el XP, así que mandarlos desde acá los pisaba igual.
    social_reputation: stats.socialReputation,
    active_title: stats.activeTitle,
    unlocked_titles: stats.unlockedTitles,
    mission_streak: stats.missionStreak,
    best_mission_streak: stats.bestMissionStreak,
    relationship_count: stats.relationshipCount,
    unlocked_achievements: stats.unlockedAchievements,
    achievement_dates: stats.achievementDates,
    updated_at: new Date().toISOString(),
  }
}

/** Convert snake_case from Supabase to camelCase PlayerStats */
export function statsFromSnake(row: Record<string, unknown>, profileId: string): PlayerStats {
  return {
    profileId,
    xp: (row.xp as number) || 0,
    level: (row.level as number) || 1,
    wins: (row.wins as number) || 0,
    losses: (row.losses as number) || 0,
    matchesPlayed: (row.matches_played as number) || 0,
    tournamentsCreated: (row.tournaments_created as number) || 0,
    tournamentsFinished: (row.tournaments_finished as number) || 0,
    tournamentWins: (row.tournament_wins as number) || 0,
    tournamentTopPlacements: (row.tournament_top_placements as number) || 0,
    decksCreated: (row.decks_created as number) || 0,
    decksValid: (row.decks_valid as number) || 0,
    cardsCollected: (row.cards_collected as number) || 0,
    cardsFavorited: (row.cards_favorited as number) || 0,
    legendaryCards: (row.legendary_cards as number) || 0,
    rareCards: (row.rare_cards as number) || 0,
    currentStreak: (row.current_streak as number) || 0,
    bestStreak: (row.best_streak as number) || 0,
    loginDays: (row.login_days as number) || 1,
    lastLoginDate: (row.last_login_date as string) || diaCalendarioSV(new Date()),
    modesPlayed: (row.modes_played as string[]) || [],
    giftsReceived: (row.gifts_received as number) || 0,
    giftsSent: (row.gifts_sent as number) || 0,
    leccionesJediReceived: (row.lecciones_jedi_received as number) || 0,
    creditosImperialesReceived: (row.creditos_imperiales_received as number) || 0,
    beskarReceived: (row.beskar_received as number) || 0,
    holocronReceived: (row.holocron_received as number) || 0,
    cristalKyberReceived: (row.cristal_kyber_received as number) || 0,
    dailyMissionsCompleted: (row.daily_missions_completed as number) || 0,
    weeklyMissionsCompleted: (row.weekly_missions_completed as number) || 0,
    socialReputation: (row.social_reputation as number) || 0,
    activeTitle: (row.active_title as string) || '',
    unlockedTitles: (row.unlocked_titles as string[]) || [],
    missionStreak: (row.mission_streak as number) || 0,
    bestMissionStreak: (row.best_mission_streak as number) || 0,
    relationshipCount: (row.relationship_count as number) || 0,
    unlockedAchievements: (row.unlocked_achievements as string[]) || ['vil_1'],
    achievementDates: (row.achievement_dates as Record<string, number>) || {},
  }
}

// ─── PROFILE SYNC ───────────────────────────────────────────────

/**
 * Guarda nombre y foto en la nube. Devuelve si SE PUDO.
 *
 * La foto de perfil se guarda como data URI en `profiles.avatar` (hasta ~28 KB
 * medidos). Que este guardado falle en silencio es lo que hacía que alguien
 * cambiara su foto, la viera bien en su teléfono, y la perdiera al reinstalar.
 */
export async function syncProfileToCloud(
  userId: string,
  name: string,
  avatar: string,
  country?: string,
  continent?: string,
): Promise<{ ok: boolean; mensaje?: string }> {
  if (!isSupabaseReady()) return { ok: false, mensaje: 'Sin conexión con el servidor.' }

  /* §2f: supabase-js NO lanza ante un error de PostgREST, así que el
     `try/catch` que había acá no se ejecutaba nunca y el `error` no se miraba
     jamás. Una foto que no se guardaba se veía exactamente igual que una
     guardada — hasta que la persona reinstalaba la app y no estaba. */
  const { error } = await supabase.from('profiles').upsert({
    id: userId,
    name,
    avatar,
  })
  if (error) {
    console.warn('[perfil] no se pudo guardar en la nube:', error.message)
    return { ok: false, mensaje: error.message }
  }

  try {

    // If country/continent provided, store them in the settings JSON
    if (country || continent) {
      const { data: existing } = await supabase
        .from('profiles')
        .select('settings')
        .eq('id', userId)
        .single()

      const currentSettings = (existing?.settings as Record<string, unknown>) || {}
      const updatedSettings = {
        ...currentSettings,
        country: country || currentSettings.country || null,
        continent: continent || currentSettings.continent || null,
      }

      await supabase.from('profiles').update({ settings: updatedSettings }).eq('id', userId)
    }
  } catch (e) {
    // El país y el continente son extra: que fallen no invalida el guardado
    // de la foto y el nombre, que es lo que la persona vino a hacer.
    console.warn('[perfil] país/continente no se guardaron:', e)
  }
  return { ok: true }
}

// ─── STATS SYNC ─────────────────────────────────────────────────

export async function syncStatsToCloud(userId: string, stats: PlayerStats) {
  if (!isSupabaseReady()) return
  try {
    await supabase.from('player_stats').upsert(statsToSnake(stats, userId))
  } catch (e) {
    console.warn('[Sync] Failed to sync stats:', e)
  }
}

export async function pullStatsFromCloud(userId: string, localProfileId: string): Promise<PlayerStats | null> {
  if (!isSupabaseReady()) return null
  try {
    const { data, error } = await supabase
      .from('player_stats')
      .select('*')
      .eq('user_id', userId)
      .single()
    if (error || !data) return null
    return statsFromSnake(data, localProfileId)
  } catch {
    return null
  }
}

// ─── MONTHLY XP (RANK DEL MES) ─────────────────────────────────

/**
 * Suma XP al mes en curso.
 *
 * ── Por qué no es un `select` y un `if` ───────────────────────────────
 *
 * La versión anterior era `const { data } = await select().single()` y, si
 * `data` venía `null`, insertaba. Dos agujeros encadenados, y el segundo
 * PIERDE XP de verdad, no solo lo muestra mal:
 *
 * 1. **`.single()` devuelve error en el caso NORMAL** de la primera vez del
 *    mes (`PGRST116`, cero filas). Sin mirar `error`, ese caso legítimo era
 *    indistinguible de un fallo de red o de RLS — el gotcha 2f.
 * 2. `monthly_xp` tiene `PRIMARY KEY (user_id, month)`. Si el SELECT fallaba
 *    por CUALQUIER otra razón, se caía al `insert`, que chocaba con la PK
 *    (23505)… y ese error tampoco se desestructuraba. Resultado: el XP del mes
 *    no se sumaba y nadie se enteraba.
 *
 * Ahora se discrimina por `error.code`, y el 23505 —que también es la carrera
 * real de dos otorgamientos simultáneos— reintenta la suma en vez de perderla.
 * Lo que no se pudo guardar se dice en consola con el código de PostgREST.
 */
export async function addMonthlyXp(userId: string, xpAmount: number) {
  if (!isSupabaseReady()) return
  const month = getCurrentMonth()
  /** Cero filas en `.single()`: no es un fallo, es «todavía no existe». */
  const SIN_FILA = 'PGRST116'
  /** Choque con la PK (user_id, month): alguien la creó entre el select y el insert. */
  const YA_EXISTE = '23505'

  try {
    // Dos vueltas como mucho: la segunda es para el caso en que otra escritura
    // simultánea creara la fila justo entre nuestro select y nuestro insert.
    for (let intento = 0; intento < 2; intento++) {
      const { data, error } = await supabase
        .from('monthly_xp')
        .select('xp_gained')
        .eq('user_id', userId)
        .eq('month', month)
        .maybeSingle()

      if (error && error.code !== SIN_FILA) {
        console.warn('[Sync] monthly XP, no se pudo leer:', error.code, error.message)
        return
      }

      if (data) {
        const { error: errUpd } = await supabase
          .from('monthly_xp')
          .update({ xp_gained: (data.xp_gained ?? 0) + xpAmount, updated_at: new Date().toISOString() })
          .eq('user_id', userId)
          .eq('month', month)
        if (errUpd) console.warn('[Sync] monthly XP, no se pudo sumar:', errUpd.code, errUpd.message)
        return
      }

      const { error: errIns } = await supabase
        .from('monthly_xp')
        .insert({ user_id: userId, month, xp_gained: xpAmount })
      if (!errIns) return
      if (errIns.code !== YA_EXISTE) {
        console.warn('[Sync] monthly XP, no se pudo crear:', errIns.code, errIns.message)
        return
      }
      // La fila apareció mientras tanto: se vuelve a leer y se suma encima.
    }
    console.warn('[Sync] monthly XP: la fila cambió dos veces seguidas, no se sumó.')
  } catch (e) {
    console.warn('[Sync] Failed to add monthly XP:', e)
  }
}

export interface LeaderboardEntry {
  userId: string
  name: string
  avatar: string
  xpGained: number
  level: number
  rank: number
}

export async function getMonthlyLeaderboard(month?: string): Promise<LeaderboardEntry[]> {
  if (!isSupabaseReady()) return []
  const targetMonth = month || getCurrentMonth()
  try {
    const { data, error } = await supabase
      .from('monthly_xp')
      .select(`
        user_id,
        xp_gained,
        profiles!inner(name, avatar),
        player_stats!inner(level)
      `)
      .eq('month', targetMonth)
      .order('xp_gained', { ascending: false })
      .limit(20)

    if (error || !data) return []

    return data.map((row: Record<string, unknown>, index: number) => {
      const profile = row.profiles as Record<string, unknown>
      const stats = row.player_stats as Record<string, unknown>
      return {
        userId: row.user_id as string,
        name: sanitizeName(profile?.name as string),
        avatar: (profile?.avatar as string) || '🎯',
        xpGained: (row.xp_gained as number) || 0,
        level: (stats?.level as number) || 1,
        rank: index + 1,
      }
    })
  } catch {
    return []
  }
}

export async function getMyMonthlyXp(userId: string, month?: string): Promise<number> {
  if (!isSupabaseReady()) return 0
  const targetMonth = month || getCurrentMonth()
  try {
    const { data } = await supabase
      .from('monthly_xp')
      .select('xp_gained')
      .eq('user_id', userId)
      .eq('month', targetMonth)
      .single()
    return data?.xp_gained || 0
  } catch {
    return 0
  }
}

// ─── DECK SYNC ─────────────────────────────────────────────────

export function syncDeckToCloud(userId: string, deck: MazoLocal): Promise<boolean> {
  return enOrdenMazo('nube', deck.id, async () => {
    if (!isSupabaseReady()) return false
    if (deck.pendienteNube) {
      if (deck.pendienteNube.usuario !== userId) return false
      // Si ya se guardó otra edición mientras esperábamos, enviará la última.
      const local: MazoLocal | undefined = await db.decks.get(deck.id)
      if (!mismaRevision(local, deck)) {
        // Otra vista pudo confirmar esta misma edición mientras se reabría el mazo.
        return !!local && local.updatedAt === deck.updatedAt && !local.pendienteNube
      }
    }
    const payload = {
      id: deck.id,
      user_id: userId,
      name: deck.name,
      format: deck.format,
      data: {
        leaders: deck.leaders,
        base: deck.base,
        mainDeck: deck.mainDeck,
        sideboard: deck.sideboard,
        isValid: deck.isValid,
        validationErrors: deck.validationErrors,
        isPublic: deck.isPublic ?? true,
        createdAt: deck.createdAt,
        updatedAt: deck.updatedAt,
      },
    }
    const { error } = await supabase.from('decks').upsert(payload)
    if (error) return false
    await confirmarEnvio(deck)
    return true
  }).catch(() => false)
}

/** Pull decks from Supabase and merge into local IndexedDB */
export async function pullDecksFromCloud(userId: string): Promise<boolean> {
  if (!isSupabaseReady()) return false
  try {
    const { data: decks, error } = await supabase
      .from('decks')
      .select('*')
      .eq('user_id', userId)
    if (error) {
      console.error('[Sync] Pull decks error:', error.code, error.message)
      return false
    }
    if (!decks) return false
    console.log(`[Sync] Pulled ${decks.length} decks from cloud`)

    const localDecks = decks.map(d => ({
      ...d.data,
      id: d.id,
      name: d.name,
      format: d.format,
      isPublic: d.data?.isPublic ?? true,
    }))
    await aplicarMazosRemotos(localDecks)
    return true
  } catch (e) {
    console.error('[Sync] Pull decks exception:', e)
    return false
  }
}

/** DeckCard shape for visual viewer */
export interface PublicDeckCard {
  cardId: string
  name: string
  subtitle: string | null
  quantity: number
  setCode: string
}

/** Full public deck info including all cards */
export interface PublicDeck {
  id: string
  name: string
  format: string
  isValid: boolean
  leaderName: string
  leaderCardId: string
  baseName: string
  baseCardId: string
  mainDeckCount: number
  leaders: PublicDeckCard[]
  base: PublicDeckCard | null
  mainDeck: PublicDeckCard[]
  sideboard: PublicDeckCard[]
}

/** Get public decks for a user (for spy profile).
 *  Reads isPublic from the `data` JSON column since the table may not have
 *  a dedicated `is_public` column yet. Filters client-side. */
export async function getPublicDecks(userId: string): Promise<PublicDeck[]> {
  if (!isSupabaseReady()) return []
  try {
    const { data, error } = await supabase
      .from('decks')
      .select('id, name, format, data')
      .eq('user_id', userId)
    if (error) {
      console.error('[Sync] Public decks query error:', error.code, error.message)
      return []
    }
    if (!data) return []
    console.log(`[Sync] Found ${data.length} decks for spy profile, userId=${userId}`)

    return data
      .filter(d => {
        const deck = d.data as Record<string, unknown> | null
        return deck ? (deck.isPublic !== false) : true
      })
      .map(d => {
        const deck = d.data as Record<string, unknown> || {}
        const leaders = (deck.leaders as PublicDeckCard[]) || []
        const base = deck.base as PublicDeckCard | null
        const mainDeck = (deck.mainDeck as PublicDeckCard[]) || []
        const sideboard = (deck.sideboard as PublicDeckCard[]) || []
        const mainCount = mainDeck.reduce((s, c) => s + (c.quantity || 1), 0)
        return {
          id: d.id,
          name: d.name,
          format: d.format,
          isValid: (deck.isValid as boolean) ?? false,
          leaderName: leaders[0]?.name || '',
          leaderCardId: leaders[0]?.cardId || '',
          baseName: base?.name || '',
          baseCardId: base?.cardId || '',
          mainDeckCount: mainCount,
          leaders,
          base,
          mainDeck,
          sideboard,
        }
      })
  } catch (e) {
    console.warn('[Sync] Failed to get public decks:', e)
    return []
  }
}

export async function deleteDeckFromCloud(deckId: string) {
  if (!isSupabaseReady()) return
  try {
    await enOrdenMazo('nube', deckId, async () => {
      await supabase.from('decks').delete().eq('id', deckId)
    })
  } catch (e) {
    console.warn('[Sync] Failed to delete deck from cloud:', e)
  }
}

// ─── GLOBAL LEADERBOARD ──────────────────────────────────────────

export interface GlobalLeaderboardEntry {
  userId: string
  name: string
  avatar: string
  level: number
  xp: number
  wins: number
  losses: number
  matchesPlayed: number
  tournamentsFinished: number
  tournamentsCreated: number
  decksCreated: number
  bestStreak: number
  unlockedAchievements: string[]
}

/** Una lista vacía indica una consulta sin registros. Un fallo devuelve null. */
export async function getGlobalLeaderboard(countryFilter?: string): Promise<GlobalLeaderboardEntry[] | null> {
  if (!isSupabaseReady()) return null
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select(`
        id,
        name,
        avatar,
        settings,
        player_stats!inner(
          level, xp, wins, losses, matches_played,
          tournaments_finished, tournaments_created,
          decks_created, best_streak, unlocked_achievements
        )
      `)
      .order('name')

    if (error || !data) return null

    return data
      .filter((row: Record<string, unknown>) => {
        if (!countryFilter) return true
        const settings = row.settings as Record<string, unknown> | null
        return settings?.country === countryFilter
      })
      .map((row: Record<string, unknown>) => {
        const stats = row.player_stats as Record<string, unknown>
        return {
          userId: row.id as string,
          name: sanitizeName(row.name as string),
          avatar: (row.avatar as string) || '🎯',
          level: (stats?.level as number) || 1,
          xp: (stats?.xp as number) || 0,
          wins: (stats?.wins as number) || 0,
          losses: (stats?.losses as number) || 0,
          matchesPlayed: (stats?.matches_played as number) || 0,
          tournamentsFinished: (stats?.tournaments_finished as number) || 0,
          tournamentsCreated: (stats?.tournaments_created as number) || 0,
          decksCreated: (stats?.decks_created as number) || 0,
          bestStreak: (stats?.best_streak as number) || 0,
          unlockedAchievements: (stats?.unlocked_achievements as string[]) || [],
        }
      })
      // Sort: tournaments finished DESC, then wins DESC, then XP DESC
      .sort((a, b) =>
        b.tournamentsFinished - a.tournamentsFinished ||
        b.wins - a.wins ||
        b.xp - a.xp
      )
  } catch {
    return null
  }
}

// ─── COLLECTION SYNC ────────────────────────────────────────────

export async function syncCollectionItemToCloud(userId: string, cardId: string, quantity: number) {
  if (!perfilColeccionVigente(userId)) return
  await guardarCantidadColeccion(cardId, Math.max(0, quantity), userId)
  await sincronizarColeccionPendiente(userId)
}

export async function syncFullCollectionToCloud(userId: string) {
  if (!perfilColeccionVigente(userId)) return
  const items = await db.collection.where('profileId').equals(userId).toArray()
  for (const item of items) await guardarCantidadColeccion(item.cardId, item.quantity, userId)
  await sincronizarColeccionPendiente(userId)
}

// ─── FAVORITES SYNC ─────────────────────────────────────────────

export async function syncFavoriteToCloud(userId: string, cardId: string, isFavorite: boolean) {
  if (!isSupabaseReady()) return
  try {
    if (isFavorite) {
      await supabase.from('favorite_cards').upsert({
        user_id: userId,
        card_id: cardId,
      })
    } else {
      await supabase.from('favorite_cards').delete()
        .eq('user_id', userId)
        .eq('card_id', cardId)
    }
  } catch (e) {
    console.warn('[Sync] Failed to sync favorite:', e)
  }
}

export async function syncAllFavoritesToCloud(userId: string) {
  if (!isSupabaseReady()) return
  try {
    const favs = await db.favoriteCards.toArray()
    if (favs.length === 0) return

    const rows = favs.map(f => ({
      user_id: userId,
      card_id: f.cardId,
    }))
    await supabase.from('favorite_cards').upsert(rows)
  } catch (e) {
    console.warn('[Sync] Failed to sync all favorites:', e)
  }
}

// ─── SETTINGS SYNC ──────────────────────────────────────────────

/**
 * Guarda ajustes FUSIONANDO, nunca reemplazando.
 *
 * Antes hacía `update({ settings })`, que sustituye el jsonb ENTERO por lo que
 * traiga el store local — y toda clave que ese store no conozca desaparece.
 * Medido en producción: al abrir la credencial por primera vez se guardaron sus
 * 6 campos y se llevaron por delante `country` y `continent`, que viven en
 * `settings` pero no en ese store. La consecuencia visible fue que la sala de
 * chat del país dejó de existir para esa cuenta, porque la pertenencia se
 * decide con `settings->>'country'`. Se perdieron en 2 cuentas.
 *
 * La mina era vieja —cualquier guardado de ajustes podía dispararla— pero
 * recién con una pantalla que la pisaba seguido se hizo visible.
 *
 * La RPC hace `settings || parche` del lado del servidor: fusión superficial,
 * en UNA sentencia. Dos aparatos guardando a la vez no se pisan, cosa que un
 * leer-modificar-escribir desde el cliente no puede garantizar.
 *
 * Y ahora SÍ se mira el `error` (gotcha 2f): antes un fallo de guardado era
 * completamente invisible.
 */
export async function syncSettingsToCloud(_userId: string, settings: Record<string, unknown>) {
  // `_userId` ya no se usa: la RPC saca la cuenta de `auth.uid()`, que es más
  // seguro que confiar en el id que mande el cliente. Se conserva en la firma
  // para no tocar a quienes la llaman.
  if (!isSupabaseReady()) return
  const { error } = await supabase.rpc('fusionar_settings', { p_parche: settings })
  if (error) console.warn('[Sync] no se pudieron guardar los ajustes:', error.message)
}

export async function pullSettingsFromCloud(userId: string): Promise<Record<string, unknown> | null> {
  if (!isSupabaseReady()) return null
  try {
    const { data } = await supabase
      .from('profiles')
      .select('settings')
      .eq('id', userId)
      .single()
    return (data?.settings as Record<string, unknown>) || null
  } catch {
    return null
  }
}

// ─── FULL PULL (on login) ───────────────────────────────────────

/**
 * Trae la colección completa paginando de a 1000.
 *
 * PostgREST corta cualquier SELECT en 1000 filas por defecto. Una colección
 * completa (playset de todas las expansiones) son ~2100 filas, así que sin
 * paginar el usuario perdía silenciosamente todo lo que pasara del corte.
 */
async function fetchAllCollection(
  userId: string,
): Promise<Array<{ card_id: string; quantity: number }>> {
  const PAGE = 1000
  const all: Array<{ card_id: string; quantity: number }> = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('collection')
      .select('card_id, quantity')
      .eq('user_id', userId)
      .order('card_id')
      .range(from, from + PAGE - 1)
    if (error) throw error
    if (!data || data.length === 0) break
    all.push(...(data as Array<{ card_id: string; quantity: number }>))
    if (data.length < PAGE) break
  }
  return all
}

export async function pullAllFromCloud(userId: string, localProfileId: string) {
  if (!isSupabaseReady()) return

  console.log('[Sync] Starting full pull from cloud for user:', userId)

  // Pull profile (name, avatar, settings) — ensures new devices get the latest
  try {
    const { data: cloudProfile } = await supabase
      .from('profiles')
      .select('name, avatar, settings')
      .eq('id', userId)
      .single()
    if (cloudProfile) {
      const localProfile = await db.profiles.get(localProfileId)
      if (localProfile) {
        const cloudSettings = (cloudProfile.settings as Record<string, unknown>) || {}
        const updated = {
          ...localProfile,
          name: cloudProfile.name || localProfile.name,
          avatar: cloudProfile.avatar || localProfile.avatar,
          country: (cloudSettings.country as string) || localProfile.country,
          continent: (cloudSettings.continent as string) || localProfile.continent,
        }
        await db.profiles.put(updated)
      }

      // Restore settings if cloud has them and this device hasn't made its
      // own choices yet. NO se escribe el JSON crudo a localStorage: el store
      // ya rehidrató con defaults, así que eso no se aplicaba hasta recargar
      // y el primer ajuste tocado subía los defaults pisando la nube. Se pasa
      // por aplicarSettingsDeNube (validado, campo por campo): setState aplica
      // al instante y persist escribe el localStorage solo.
      if (cloudProfile.settings && typeof cloudProfile.settings === 'object') {
        const settings = cloudProfile.settings as Record<string, unknown>
        if (Object.keys(settings).length > 0) {
          const existing = localStorage.getItem('swu-settings')
          if (!existing || existing === '{}') {
            const { aplicarSettingsDeNube } = await import('../hooks/useSettings')
            aplicarSettingsDeNube(settings)
            console.log('[Sync] Restored settings from cloud')
          }
        }
      }
    }
  } catch { /* offline */ }

  // Pull stats
  const cloudStats = await pullStatsFromCloud(userId, localProfileId)
  if (cloudStats) {
    // Merge: keep higher values (cloud wins if XP/wins are higher)
    const localStats = await db.playerStats.get(localProfileId)
    if (localStats) {
      const merged = {
        ...cloudStats,
        xp: Math.max(cloudStats.xp, localStats.xp),
        wins: Math.max(cloudStats.wins, localStats.wins),
        losses: Math.max(cloudStats.losses, localStats.losses),
        matchesPlayed: Math.max(cloudStats.matchesPlayed, localStats.matchesPlayed),
        bestStreak: Math.max(cloudStats.bestStreak, localStats.bestStreak),
        decksCreated: Math.max(cloudStats.decksCreated, localStats.decksCreated),
        tournamentsFinished: Math.max(cloudStats.tournamentsFinished, localStats.tournamentsFinished),
        tournamentWins: Math.max(cloudStats.tournamentWins, localStats.tournamentWins),
        tournamentTopPlacements: Math.max(cloudStats.tournamentTopPlacements, localStats.tournamentTopPlacements),
        legendaryCards: Math.max(cloudStats.legendaryCards, localStats.legendaryCards),
        rareCards: Math.max(cloudStats.rareCards, localStats.rareCards),
        giftsReceived: Math.max(cloudStats.giftsReceived, localStats.giftsReceived),
        giftsSent: Math.max(cloudStats.giftsSent, localStats.giftsSent),
        leccionesJediReceived: Math.max(cloudStats.leccionesJediReceived, localStats.leccionesJediReceived),
        creditosImperialesReceived: Math.max(cloudStats.creditosImperialesReceived, localStats.creditosImperialesReceived),
        beskarReceived: Math.max(cloudStats.beskarReceived, localStats.beskarReceived),
        holocronReceived: Math.max(cloudStats.holocronReceived, localStats.holocronReceived),
        cristalKyberReceived: Math.max(cloudStats.cristalKyberReceived, localStats.cristalKyberReceived),
        dailyMissionsCompleted: Math.max(cloudStats.dailyMissionsCompleted, localStats.dailyMissionsCompleted),
        weeklyMissionsCompleted: Math.max(cloudStats.weeklyMissionsCompleted, localStats.weeklyMissionsCompleted),
        socialReputation: Math.max(cloudStats.socialReputation, localStats.socialReputation),
        missionStreak: Math.max(cloudStats.missionStreak, localStats.missionStreak),
        bestMissionStreak: Math.max(cloudStats.bestMissionStreak, localStats.bestMissionStreak),
        relationshipCount: Math.max(cloudStats.relationshipCount, localStats.relationshipCount),
        // Non-numeric fields: keep the more complete/recent value
        currentStreak: Math.max(cloudStats.currentStreak, localStats.currentStreak),
        loginDays: Math.max(cloudStats.loginDays, localStats.loginDays),
        lastLoginDate: cloudStats.lastLoginDate > localStats.lastLoginDate ? cloudStats.lastLoginDate : localStats.lastLoginDate,
        modesPlayed: Array.from(new Set([...cloudStats.modesPlayed, ...localStats.modesPlayed])),
        activeTitle: cloudStats.activeTitle || localStats.activeTitle,
        unlockedTitles: Array.from(new Set([...cloudStats.unlockedTitles, ...localStats.unlockedTitles])),
        unlockedAchievements: Array.from(new Set([...cloudStats.unlockedAchievements, ...localStats.unlockedAchievements])),
        achievementDates: { ...localStats.achievementDates, ...cloudStats.achievementDates },
      }
      await db.playerStats.put(merged)
      // Push merged stats back to cloud so both sides stay in sync
      syncStatsToCloud(userId, merged).catch(() => {})
    } else {
      await db.playerStats.put(cloudStats)
    }
    console.log('[Sync] Stats pulled from cloud')
  }

  // Pull matches, decks, collection, favorites — ALL IN PARALLEL with bulkPut
  const results = await Promise.allSettled([
    // Matches
    supabase.from('matches').select('*').eq('user_id', userId).then(({ data }) => {
      if (data && data.length > 0) {
        const items = data.map(m => ({ ...m.data, id: m.id, profileId: localProfileId }))
        return db.matches.bulkPut(items).then(() => console.log(`[Sync] Pulled ${data.length} matches`))
      }
    }),
    // Decks
    supabase.from('decks').select('*').eq('user_id', userId).then(({ data }) => {
      if (data && data.length > 0) {
        const items = data.map(d => ({ ...d.data, id: d.id, name: d.name, format: d.format, isPublic: d.data?.isPublic ?? true, profileId: localProfileId }))
        return aplicarMazosRemotos(items)
      }
    }),
    // Collection — paginado: Supabase corta los SELECT en 1000 filas y una
    // colección completa pasa de 2000, así que sin esto se truncaba en
    // silencio (el usuario perdía cartas al sincronizar).
    (async () => {
      if (localProfileId !== userId || !perfilColeccionVigente(userId)) return
      const foto = await fotoCambiosColeccion(localProfileId)
      const rows = await fetchAllCollection(userId)
      await aplicarColeccionRemota(localProfileId, rows, foto, () => perfilColeccionVigente(userId))
      await sincronizarColeccionPendiente(userId)
    })(),
    // Favorites
    supabase.from('favorite_cards').select('*').eq('user_id', userId).then(({ data }) => {
      if (data && data.length > 0) {
        const items = data.map(f => ({ cardId: f.card_id, profileId: localProfileId }))
        return db.favoriteCards.bulkPut(items).then(() => console.log(`[Sync] Pulled ${data.length} favorites`))
      }
    }),
  ])

  // Log any failures
  results.forEach((r, i) => {
    if (r.status === 'rejected') console.warn(`[Sync] Pull #${i} failed:`, r.reason)
  })

  console.log('[Sync] Full pull complete')
}

/**
 * Suma XP en el SERVIDOR (`xp = xp + n`), en vez de escribir el total.
 *
 * Es la única forma de que dos caminos que dan XP no se pisen. Devuelve el
 * XP y el nivel nuevos, o `null` si no se pudo — y `null` NO es cero: quien
 * llame no debe pintar un total inventado.
 */
export async function sumarXpEnLaNube(
  cantidad: number,
  motivo?: string,
): Promise<{ xp: number; nivel: number } | null> {
  if (!isSupabaseReady() || cantidad <= 0) return null
  const { data, error } = await supabase.rpc('sumar_xp', {
    p_cantidad: Math.round(cantidad),
    p_motivo: motivo ?? null,
  })
  // §2f: supabase-js NO lanza ante un error de PostgREST.
  if (error) return null
  const r = data as { ok?: boolean; xp?: number; nivel?: number } | null
  if (!r?.ok || typeof r.xp !== 'number') return null
  return { xp: r.xp, nivel: r.nivel ?? 1 }
}

/** Suma 1 al contador de misiones del tipo dado, también en el servidor. */
export async function contarMisionEnLaNube(tipo: string): Promise<void> {
  if (!isSupabaseReady()) return
  await supabase.rpc('contar_mision', { p_tipo: tipo })
}
