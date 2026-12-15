import { useState, useEffect, useMemo, useCallback, useRef, useLayoutEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  ScanLine, Settings2, Plus, Search, SlidersHorizontal, Eye, EyeOff,
  Package, DollarSign, Layers, TrendingUp, RefreshCw, Upload, Download, X, FileUp, Trash2, AlertTriangle,
  Tag, ChartNoAxesColumn, LayoutGrid, List,
} from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { getCardsByIds, loadFullDatabase, getLocalCardCount, isDatabaseComplete, MAIN_SET_LABELS } from '../../services/swuApi'
import { byCanonicalCard, compareCardsBySetNumber } from '../../services/cardSort'
import { listFaceUrl, listFaceIsLandscape } from '../../services/cardArt'
import {
  getSetProgress, getSetBinder, getRarityProgress,
  type SetProgress, type BinderSlot, type RarityProgress,
} from '../../services/collectionProgress'
import { BinderGrid } from './BinderGrid'
import { CardQuickView } from './CardQuickView'
import { Sheet } from '../../components/ui/Sheet'
import { SaleModal } from './SaleModal'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { ProgressRing } from '../../components/ui/ProgressRing'
import { Button } from '../../components/ui/Button'
import { irA, posicion } from '../../services/scrollApp'
import {
  getMyCollectionWithPrices,
  updateCollectionQuantity,
  borrarMiColeccion,
  calculateCollectionStats,
  toggleProfilePublic,
  getMyPublicStatus,
  getMyListings,
  markCardForSale,
  unmarkCardForSale,
  type CollectionCardWithPrice,
  type MyListingSummary,
} from '../../services/collectionService'
import { formatPrice, fetchTCGPrices, precioPromedio } from '../../services/pricing'
import { importCollectionFromFile, type ImportResult } from '../../services/collectionImport'
import { exportCollection, downloadFile, EXPORT_FORMATS, type ExportFormat } from '../../services/collectionExport'
import { AvisoSyncColeccion } from '../../components/SincronizacionColeccion'
import { CardImage } from '../../components/CardImage'
import type { Card } from '../../types'

type SortKey = 'canonical' | 'name' | 'price' | 'quantity' | 'rarity' | 'set'
type FilterType = '' | 'Unit' | 'Event' | 'Upgrade' | 'Leader' | 'Base'
type SaleFilter = 'all' | 'for_sale' | 'not_for_sale'
type Panel = 'filtros' | 'progreso' | 'gestion'
type Vista = 'binder' | 'list'

// Solo se recuerda la vista durante esta sesión. Las cantidades, ventas y
// permisos se vuelven a leer al regresar del catálogo, escáner o detalle.
interface VistaBotin {
  perfil: string | null
  busqueda: string
  tipo: FilterType
  expansion: string
  rareza: string
  venta: SaleFilter
  orden: SortKey
  vista: Vista
  filas: number
  scroll: number
}
let ultimaVista: VistaBotin | null = null

const estadoVenta: Record<SaleFilter, string> = {
  all: 'Todas', for_sale: 'En venta', not_for_sale: 'No en venta',
}
const criteriosOrden: Record<SortKey, string> = {
  canonical: 'Orden del juego', set: 'Expansión', name: 'Nombre', price: 'Precio',
  quantity: 'Cantidad', rarity: 'Rareza',
}
const selector = 'block w-full min-h-11 mt-1 rounded-xl border border-swu-border bg-swu-bg px-3 text-base text-swu-text'

const SET_LABELS = MAIN_SET_LABELS

const RARITY_ORDER: Record<string, number> = {
  Legendary: 0, Special: 1, Rare: 2, Uncommon: 3, Common: 4,
}

/** Filas dibujadas por tanda — mismo patrón de paginado que usa el buscador. */
const PAGE_SIZE = 200

// Mientras se leen los totales de cada expansión, reservar sus filas.
const SETS_PLACEHOLDER: SetProgress[] = Object.entries(SET_LABELS).map(
  ([code, label]) => ({ code, label, owned: 0, total: 0, pct: 0 }),
)

export function CollectionPage() {
  const perfil = useAuth(s => s.currentProfileId)
  return <BotinDelPerfil key={perfil} />
}

function BotinDelPerfil() {
  const navigate = useNavigate()
  const { currentProfileId, supabaseUser } = useAuth()

  const [inicio] = useState(() => ultimaVista?.perfil === currentProfileId ? ultimaVista : null)
  const [params, setParams] = useSearchParams()
  const [panelLocal, setPanel] = useState<Panel | null>(null)
  const desdeAjustes = params.get('panel') === 'gestion'
  const panel = desdeAjustes ? 'gestion' : panelLocal
  const cerrarGestion = () => {
    if (deleting) return
    setShowDeleteConfirm(false)
    setPanel(null)
    if (desdeAjustes) {
      const otros = new URLSearchParams(params)
      otros.delete('panel')
      setParams(otros, { replace: true })
    }
  }
  const [items, setItems] = useState<CollectionCardWithPrice[]>([])
  const [cards, setCards] = useState<Map<string, Card>>(new Map())
  const [loading, setLoading] = useState(true)
  // `searchInput` es lo que se teclea; `search` es el valor con retardo que
  // dispara el filtrado. Sin esta separación, cada tecla volvía a filtrar y
  // ordenar las 2,089 filas y el teléfono se trababa mientras escribías.
  const [searchInput, setSearchInput] = useState(inicio?.busqueda ?? '')
  const [search, setSearch] = useState(inicio?.busqueda ?? '')
  // Por defecto el orden del juego (líderes → bases → unidades → eventos),
  // que es como uno hojea un binder.
  const [sortBy, setSortBy] = useState<SortKey>(inicio?.orden ?? 'canonical')
  const [filterType, setFilterType] = useState<FilterType>(inicio?.tipo ?? '')
  const [visibleCount, setVisibleCount] = useState(inicio?.filas ?? PAGE_SIZE)
  const [filterSet, setFilterSet] = useState(inicio?.expansion ?? '')
  const [filterRarity, setFilterRarity] = useState(inicio?.rareza ?? '')
  const [isPublic, setIsPublic] = useState<boolean | null>(null)
  const [actualizandoVisibilidad, setActualizandoVisibilidad] = useState(false)
  const [errorGestion, setErrorGestion] = useState('')
  const [fetchingPrices, setFetchingPrices] = useState(false)
  const [priceStatus, setPriceStatus] = useState('')
  const [showImport, setShowImport] = useState(false)
  const [importing, setImporting] = useState(false)
  const [importResult, setImportResult] = useState<ImportResult | null>(null)
  const [importProgress, setImportProgress] = useState('')
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge')
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [showExport, setShowExport] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportStatus, setExportStatus] = useState('')
  const [errorGuardado, setErrorGuardado] = useState('')

  // Marketplace state — which of my cards are listed for sale
  const [listings, setListings] = useState<Map<string, MyListingSummary>>(new Map())
  const [saleFilter, setSaleFilter] = useState<SaleFilter>(inicio?.venta ?? 'all')
  const [ventasListas, setVentasListas] = useState(!supabaseUser)
  const [saleModal, setSaleModal] = useState<{ cardId: string; current: MyListingSummary | null } | null>(null)
  const [saleSubmitting, setSaleSubmitting] = useState(false)

  // Load collection
  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      try {
        const collItems = await getMyCollectionWithPrices(currentProfileId ?? undefined)
        if (cancelled) return
        setItems(collItems)

        // Mismo centinela que el buscador. El control viejo (`< 2000`) daba
        // por buena una descarga cortada a la mitad.
        const localCount = await getLocalCardCount()
        if (!(await isDatabaseComplete())) {
          loadFullDatabase({ force: true }).catch(() => {})
        }

        // Load card details in a single batch query (with network fallback for missing)
        const cardIds = collItems.map(i => i.cardId)
        const cardMap = await getCardsByIds(cardIds)
        if (!cancelled) setCards(cardMap)

        // Second pass: if any cards still missing after initial load and DB was sparse, retry
        if (localCount < 2000 && cardMap.size < cardIds.length) {
          const missingIds = cardIds.filter(id => !cardMap.has(id))
          if (missingIds.length > 0) {
            const extra = await getCardsByIds(missingIds)
            if (!cancelled) {
              setCards(prev => {
                const merged = new Map(prev)
                extra.forEach((v, k) => merged.set(k, v))
                return merged
              })
            }
          }
        }
      } catch (e) {
        console.warn('[Collection] Failed to load:', e)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [currentProfileId])

  // Load public status
  useEffect(() => {
    if (!supabaseUser) return
    let vigente = true
    getMyPublicStatus(supabaseUser.id).then(s => { if (vigente) setIsPublic(s.isPublic) })
    return () => { vigente = false }
  }, [supabaseUser])

  // Load my marketplace listings
  const refreshListings = useCallback(async () => {
    if (!supabaseUser) { setListings(new Map()); return }
    const list = await getMyListings(supabaseUser.id)
    setListings(new Map(list.map(l => [l.cardId, l])))
  }, [supabaseUser])

  useEffect(() => {
    let vigente = true
    void refreshListings().finally(() => { if (vigente) setVentasListas(true) })
    return () => { vigente = false }
  }, [refreshListings])

  const handleSaveSale = async (
    cardId: string, price: number | null, notes: string, cantidad: number,
  ) => {
    if (!supabaseUser) return
    setSaleSubmitting(true)
    const r = await markCardForSale(cardId, supabaseUser.id, {
      price,
      notes,
      saleQuantity: cantidad,
      cardName: cards.get(cardId)?.name,
    })
    setSaleSubmitting(false)
    if (!r.ok) { alert(`Error: ${r.error}`); return }
    setSaleModal(null)
    await refreshListings()
  }

  const handleUnlist = async (cardId: string) => {
    if (!supabaseUser) return
    if (!confirm('¿Quitar esta carta del mercado?')) return
    await unmarkCardForSale(cardId, supabaseUser.id)
    setSaleModal(null)
    await refreshListings()
  }

  // Retardo de la búsqueda — mismo valor que el buscador global (300ms).
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput), 300)
    return () => clearTimeout(t)
  }, [searchInput])

  // Stats
  const stats = useMemo(() => calculateCollectionStats(items), [items])

  // Se recalculaba sobre las 2,089 filas en CADA redibujado, fuera de memo,
  // justo en la pantalla que queremos que no trabe.
  const withPriceCount = useMemo(
    () => items.filter(i => i.price?.market).length,
    [items],
  )

  // Progreso por expansión — la única métrica de esta pantalla que se mueve
  // solo cuando comprás cartas de verdad.
  const [progress, setProgress] = useState<
    { sets: SetProgress[]; ownedTotal: number; grandTotal: number } | null
  >(null)

  useEffect(() => {
    let cancelled = false
    if (panel !== 'progreso' || !items.length) return
    const qtys = new Map(items.map(i => [i.cardId, i.quantity]))
    getSetProgress(qtys)
      .then(p => { if (!cancelled) setProgress(p) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [items, panel])

  // ── Binder ────────────────────────────────────────────────────────
  /**
   * 'list' es el valor por defecto A PROPÓSITO.
   *
   * El binder necesita una expansión elegida para tener sentido (los huecos
   * son del SET, no de la colección). Arrancando en 'binder' sin set, la
   * pantalla abría mostrando el cartel "Elegí una expansión" y CERO cartas:
   * una colección de 2,089 cartas se veía vacía al entrar.
   */
  const [viewMode, setViewMode] = useState<Vista>(inicio?.vista ?? 'list')
  const [binder, setBinder] = useState<{ expansion: string; slots: BinderSlot[]; error?: boolean } | null>(null)
  const binderActual = binder?.expansion === filterSet ? binder : null
  const [rarity, setRarity] = useState<RarityProgress[]>([])
  const [quickSlot, setQuickSlot] = useState<BinderSlot | null>(null)

  const qtyMap = useMemo(
    () => new Map(items.map(i => [i.cardId, i.quantity])),
    [items],
  )

  /** Últimos precios vistos por carta, para no perderlos al bajar a 0. */
  const priceMemo = useRef(new Map<string, CollectionCardWithPrice['price']>())
  useEffect(() => {
    for (const i of items) if (i.price) priceMemo.current.set(i.cardId, i.price)
  }, [items])

  // Las casillas del binder salen de la EXPANSIÓN, no de la colección: por eso
  // aparecen las que faltan. Sin set elegido no hay binder que dibujar — serían
  // 2,089 casillas sin contexto — así que se cae a la lista.
  useEffect(() => {
    let cancelled = false
    if (viewMode !== 'binder' || !filterSet || loading) return
    getSetBinder(filterSet, qtyMap)
      .then(slots => { if (!cancelled) setBinder({ expansion: filterSet, slots }) })
      .catch(() => { if (!cancelled) setBinder({ expansion: filterSet, slots: [], error: true }) })
    return () => { cancelled = true }
  }, [viewMode, filterSet, qtyMap, loading])

  /**
   * El binder respeta los mismos filtros que la lista.
   *
   * Antes solo miraba el set: el buscador y el panel de filtros seguían a la
   * vista y marcados, pero no hacían nada sobre la cuadrícula — la pantalla
   * decía que estaba filtrando y no filtraba. Se aplica en memoria porque son
   * como mucho 264 casillas.
   */
  const visibleSlots = useMemo(() => {
    let list = binderActual?.slots ?? []
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      list = list.filter(s =>
        s.card.name.toLowerCase().includes(q) ||
        (s.card.subtitle?.toLowerCase().includes(q) ?? false))
    }
    if (filterType) list = list.filter(s => s.card.type === filterType)
    if (filterRarity) list = list.filter(s => s.card.rarity === filterRarity)
    // Los chips de venta y "sin dueño" solo tienen sentido sobre lo que tengo.
    if (saleFilter === 'for_sale') list = list.filter(s => listings.has(s.card.id))
    else if (saleFilter === 'not_for_sale') list = list.filter(s => s.qty > 0 && !listings.has(s.card.id))
    return list
  }, [binderActual, search, filterType, filterRarity, saleFilter, listings])

  useEffect(() => {
    let cancelled = false
    if (panel !== 'progreso' || !items.length) return
    getRarityProgress(qtyMap, filterSet || undefined)
      .then(r => { if (!cancelled) setRarity(r) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [qtyMap, filterSet, items.length, panel])

  // Available sets in collection
  const availableSets = useMemo(() => {
    const sets = new Set<string>()
    // Una expansión elegida en Progreso puede no tener todavía cartas propias.
    if (filterSet) sets.add(filterSet)
    for (const item of items) {
      const card = cards.get(item.cardId)
      if (card?.setCode) sets.add(card.setCode)
    }
    return Array.from(sets).sort()
  }, [items, cards, filterSet])

  // Available rarities in collection
  const availableRarities = useMemo(() => {
    const rarities = new Set<string>()
    if (filterRarity) rarities.add(filterRarity)
    for (const item of items) {
      const card = cards.get(item.cardId)
      if (card?.rarity) rarities.add(card.rarity)
    }
    return ['Legendary', 'Special', 'Rare', 'Uncommon', 'Common'].filter(r => rarities.has(r))
  }, [items, cards, filterRarity])

  // Filtered + sorted items
  const displayed = useMemo(() => {
    let list = [...items]

    // Filter by search
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      list = list.filter(item => {
        const card = cards.get(item.cardId)
        if (!card) return item.cardId.toLowerCase().includes(q)
        return card.name.toLowerCase().includes(q) ||
          (card.subtitle?.toLowerCase().includes(q))
      })
    }

    // Filter by type
    if (filterType) {
      list = list.filter(item => {
        const card = cards.get(item.cardId)
        return card?.type === filterType
      })
    }

    // Filter by set
    if (filterSet) {
      list = list.filter(item => {
        const card = cards.get(item.cardId)
        return card?.setCode === filterSet
      })
    }

    // Filter by rarity
    if (filterRarity) {
      list = list.filter(item => {
        const card = cards.get(item.cardId)
        return card?.rarity === filterRarity
      })
    }

    // Filter by sale status
    if (saleFilter === 'for_sale') {
      list = list.filter(item => listings.has(item.cardId))
    } else if (saleFilter === 'not_for_sale') {
      list = list.filter(item => !listings.has(item.cardId))
    }

    // Sort
    const canonical = byCanonicalCard<typeof list[number]>(i => cards.get(i.cardId))
    list.sort((a, b) => {
      const ca = cards.get(a.cardId)
      const cb = cards.get(b.cardId)
      switch (sortBy) {
        case 'canonical':
          return canonical(a, b)
        case 'name':
          return (ca?.name ?? '').localeCompare(cb?.name ?? '')
        case 'price': {
          const pa = a.price?.market ?? 0
          const pb = b.price?.market ?? 0
          return pb - pa
        }
        case 'quantity':
          return b.quantity - a.quantity
        case 'rarity': {
          const ra = RARITY_ORDER[ca?.rarity ?? 'Common'] ?? 5
          const rb = RARITY_ORDER[cb?.rarity ?? 'Common'] ?? 5
          return ra - rb
        }
        case 'set': {
          // Vista de binder: set por set, cada uno en su numeración oficial
          // (que ya es líderes → bases → unidades → eventos).
          if (!ca || !cb) return ca ? -1 : cb ? 1 : 0
          return compareCardsBySetNumber(ca, cb)
        }
        default:
          return canonical(a, b)
      }
    })

    return list
    // `saleFilter` y `listings` FALTABAN acá: por eso los chips "En venta /
    // No en venta" no filtraban nada. El linter ya lo venía advirtiendo.
  }, [items, cards, search, filterType, filterSet, filterRarity, sortBy, saleFilter, listings])

  const restaurar = useRef(inicio?.scroll ?? 0)
  const criterio = JSON.stringify([search, filterType, filterSet, filterRarity, sortBy, saleFilter, viewMode])
  const anterior = useRef(criterio)
  useLayoutEffect(() => {
    if (criterio === anterior.current) return
    anterior.current = criterio
    restaurar.current = 0
    setVisibleCount(PAGE_SIZE)
    irA(0)
  }, [criterio])

  // Esperar a las filas antes de mover el <main>. El desmontaje de la ruta
  // puede reducir su altura a cero, por eso se lee la posición en layout.
  const vistaActual = useRef<VistaBotin | null>(null)
  const cargandoBinder = viewMode === 'binder' && !!filterSet && !binderActual && items.length > 0
  const esperando = loading || cargandoBinder || (saleFilter !== 'all' && !ventasListas)
  useLayoutEffect(() => {
    vistaActual.current = {
      perfil: currentProfileId, busqueda: searchInput, tipo: filterType, expansion: filterSet,
      rareza: filterRarity, venta: saleFilter, orden: sortBy, vista: viewMode, filas: visibleCount, scroll: 0,
    }
  })
  useLayoutEffect(() => () => {
    if (vistaActual.current) ultimaVista = { ...vistaActual.current, scroll: restaurar.current || posicion() }
  }, [])
  useLayoutEffect(() => {
    if (esperando || !restaurar.current) return
    irA(restaurar.current)
    restaurar.current = 0
  }, [esperando])

  const filtros = [
    filterType, filterSet, filterRarity, saleFilter !== 'all' && estadoVenta[saleFilter],
    viewMode === 'list' && sortBy !== 'canonical' && `Orden · ${criteriosOrden[sortBy]}`,
  ].filter(Boolean)
  const sinResultados = !esperando && items.length > 0 && (viewMode === 'list'
    ? displayed.length === 0 : !!filterSet && !binderActual?.error && visibleSlots.length === 0)

  function limpiarFiltros() {
    setSearchInput('')
    setSearch('')
    setFilterType('')
    setFilterSet('')
    setFilterRarity('')
    setSaleFilter('all')
    setSortBy('canonical')
    setViewMode('list')
    setPanel(null)
  }

  // Handlers
  const handleTogglePublic = useCallback(async () => {
    if (!supabaseUser || isPublic === null || actualizandoVisibilidad) return
    setActualizandoVisibilidad(true)
    setErrorGestion('')
    const actualizado = await toggleProfilePublic(supabaseUser.id, !isPublic)
    if (actualizado) setIsPublic(!isPublic)
    else setErrorGestion('No se pudo cambiar la visibilidad del perfil. Probá de nuevo.')
    setActualizandoVisibilidad(false)
  }, [supabaseUser, isPublic, actualizandoVisibilidad])

  /**
   * Fija la cantidad EXACTA. La vista rápida del binder trabaja con valores
   * absolutos (incluido el ×3), no con incrementos.
   *
   * Si la carta no estaba en la colección se agrega la fila: en el binder se
   * tocan casillas vacías todo el tiempo, y `items.map` sola nunca las crearía.
   */
  const handleSetQuantity = useCallback(async (
    cardId: string,
    newQty: number,
    /** La carta, cuando el llamador la tiene (el binder siempre la tiene). */
    card?: Card,
  ) => {
    const qty = Math.max(0, newQty)
    setErrorGuardado('')

    // El mapa `cards` solo se llenaba en la carga inicial, así que una carta
    // agregada desde una casilla VACÍA del binder no estaba ahí: la fila nueva
    // aparecía en la lista mostrando el uuid en vez del nombre.
    if (card) setCards(prev => (prev.has(card.id) ? prev : new Map(prev).set(card.id, card)))

    setItems(prev => {
      if (qty <= 0) return prev.filter(i => i.cardId !== cardId)
      const existing = prev.find(i => i.cardId === cardId)
      // Se conserva el precio ya conocido: bajar a 0 y volver a subir es el
      // gesto normal en el binder (la casilla no desaparece), y sin esto la
      // carta perdía su precio y el valor total de la colección bajaba solo.
      if (!existing) {
        const known = priceMemo.current.get(cardId) ?? null
        return [...prev, { cardId, quantity: qty, price: known }]
      }
      return prev.map(i => (i.cardId === cardId ? { ...i, quantity: qty } : i))
    })

    const guardado = await updateCollectionQuantity(
      cardId,
      qty,
      currentProfileId ?? undefined,
      supabaseUser?.id,
    )
    if (!guardado) {
      setItems(await getMyCollectionWithPrices(currentProfileId ?? undefined))
      setErrorGuardado('No se pudo guardar el cambio. Revisá el almacenamiento del dispositivo e intentá de nuevo.')
    }
  }, [currentProfileId, supabaseUser])

  const handleQuantityChange = useCallback(async (cardId: string, delta: number) => {
    const item = items.find(i => i.cardId === cardId)
    const current = item?.quantity ?? 0
    await handleSetQuantity(cardId, current + delta)
  }, [items, handleSetQuantity])

  const handleFetchPrices = useCallback(async () => {
    if (fetchingPrices || items.length === 0) return
    setFetchingPrices(true)
    setPriceStatus('Conectando con TCGPlayer...')

    try {
      // Build card info for pricing
      const cardInfos = items
        .map(item => {
          const card = cards.get(item.cardId)
          if (!card) return null
          // `setNumber` faltaba: sin él se desactiva la estrategia de emparejado
          // por número de carta, que es la más confiable de las cuatro.
          return { id: card.id, name: card.name, subtitle: card.subtitle, setCode: card.setCode, setNumber: card.setNumber }
        })
        .filter(Boolean) as { id: string; name: string; subtitle: string | null; setCode: string; setNumber: number }[]

      const count = await fetchTCGPrices(cardInfos, (setCode, fetched) => {
        setPriceStatus(`${setCode}... ${fetched} precios`)
      })

      setPriceStatus(`✓ ${count} precios actualizados`)

      // Reload collection with new prices
      const collItems = await getMyCollectionWithPrices(currentProfileId ?? undefined)
      setItems(collItems)
    } catch (e) {
      console.warn('[Collection] Price fetch failed:', e)
      setPriceStatus('Error al obtener precios')
    } finally {
      setFetchingPrices(false)
      setTimeout(() => setPriceStatus(''), 4000)
    }
  }, [fetchingPrices, items, cards, currentProfileId])

  const handleImportFile = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || importing) return

    setImporting(true)
    setImportResult(null)
    setImportProgress('Leyendo archivo...')

    try {
      const result = await importCollectionFromFile(
        file,
        supabaseUser?.id,
        importMode,
        (processed, total) => {
          setImportProgress(`Procesando... ${processed}/${total} cartas`)
        },
        currentProfileId ?? undefined,
      )

      setImportResult(result)
      setImportProgress('')

      // Reload collection
      const collItems = await getMyCollectionWithPrices(currentProfileId ?? undefined)
      setItems(collItems)
      const cardIds = collItems.map(i => i.cardId)
      const cardMap = await getCardsByIds(cardIds)
      setCards(cardMap)
    } catch (err) {
      setImportResult({
        total: 0, matched: 0, added: 0, updated: 0,
        notFound: [],
        errors: [`Error: ${err}`],
      })
      setImportProgress('')
    } finally {
      setImporting(false)
      // Reset file input
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }, [importing, supabaseUser, importMode, currentProfileId])

  const handleDeleteCollection = async () => {
    setErrorGestion('')
    setDeleting(true)
    try {
      await borrarMiColeccion(currentProfileId ?? undefined)
      setItems([])
      setCards(new Map())
      cerrarGestion()
      limpiarFiltros()
    } catch (e) {
      console.warn('[Collection] Failed to delete:', e)
      setErrorGestion('No se pudo borrar la colección. Intentá de nuevo.')
    } finally {
      setDeleting(false)
    }
  }

  const handleExport = useCallback(async (format: ExportFormat) => {
    if (exporting || items.length === 0) return
    setExporting(true)
    setExportStatus('Preparando exportación...')

    try {
      const { content, filename, mimeType } = await exportCollection(format, currentProfileId ?? undefined)
      downloadFile(content, filename, mimeType)
      setExportStatus(`✓ ${filename} descargado`)
      setTimeout(() => {
        setExportStatus('')
        setShowExport(false)
      }, 2500)
    } catch (e) {
      console.warn('[Collection] Export failed:', e)
      setExportStatus(`Error: ${e instanceof Error ? e.message : 'Error al exportar'}`)
      setTimeout(() => setExportStatus(''), 4000)
    } finally {
      setExporting(false)
    }
  }, [exporting, items, currentProfileId])

  const rarityColor = (r?: string) => {
    switch (r) {
      case 'Legendary': return 'text-swu-amber'
      case 'Rare': return 'text-swu-accent-texto'
      case 'Uncommon': return 'text-swu-green'
      case 'Special': return 'text-purple-400'
      default: return 'text-swu-muted'
    }
  }

  const totalVisible = viewMode === 'binder' ? visibleSlots.length : displayed.length
  const abrirPanel = (nombre: Panel) => {
    setErrorGestion('')
    setPanel(nombre)
  }

  return (
    <div className="mx-auto max-w-lg space-y-3 bg-swu-bg px-4 pb-8 lg:max-w-5xl lg:px-6">
      <h1 className="sr-only">Mi Botín de Cartas</h1>
      <div className="sticky top-0 z-30 flex gap-2 bg-swu-bg py-2 lg:pt-4">
        <div className="relative min-w-0 flex-1">
          <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-swu-muted" aria-hidden />
          <input
            type="search"
            aria-label="Buscar en colección"
            placeholder="Buscar en colección"
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
            className="min-h-11 w-full rounded-xl border border-swu-border bg-swu-surface pl-9 pr-10 placeholder-shown:pr-2 text-base text-swu-text max-[360px]:placeholder:text-[13px]
                       placeholder:text-swu-muted focus-visible:border-swu-accent [&::-webkit-search-cancel-button]:hidden"
          />
          {searchInput && (
            <button type="button" aria-label="Limpiar búsqueda" className="absolute inset-y-0 right-0 grid size-11 place-items-center text-swu-muted"
                    onClick={() => { setSearchInput(''); setSearch('') }}>
              <X size={16} aria-hidden />
            </button>
          )}
        </div>
        <Button size="sm" variant="primary" onClick={() => navigate('/scan')}>
          <ScanLine size={18} aria-hidden /> Escanear
        </Button>
      </div>
      <div className="grid grid-cols-4 gap-1.5 lg:flex lg:gap-2 max-[380px]:[&>button]:flex-col max-[380px]:[&>button]:gap-0.5 [&>button]:px-1 lg:[&>button]:px-4">
        <Button size="sm" onClick={() => navigate('/cards')} aria-label="Agregar cartas del catálogo">
          <Plus size={15} aria-hidden /> Agregar
        </Button>
        <Button size="sm" aria-haspopup="dialog" onClick={() => abrirPanel('filtros')}
                className={filtros.length ? 'text-swu-amber' : ''}>
          <SlidersHorizontal size={15} aria-hidden /> Filtros
        </Button>
        <Button size="sm" aria-haspopup="dialog" onClick={() => abrirPanel('progreso')} disabled={!items.length}>
          <ChartNoAxesColumn size={15} aria-hidden /> Progreso
        </Button>
        <Button size="sm" aria-haspopup="dialog" onClick={() => abrirPanel('gestion')} className="lg:ml-auto">
          <Settings2 size={15} aria-hidden /> Gestión
        </Button>
      </div>

      <div className="space-y-3">
        <AvisoSyncColeccion />
        {errorGuardado && <p role="alert" className="rounded-xl border border-red-400/30 bg-red-400/10 p-3 text-sm text-red-300">{errorGuardado}</p>}

        <Sheet title="Progreso de colección" open={panel === 'progreso'} onClose={() => setPanel(null)}>
          <div className="space-y-3 p-4">
            {/* Stats */}
            <div className="grid grid-cols-2 gap-2 lg:gap-3">
              <div className="bg-swu-surface rounded-xl p-3 text-center border border-swu-border">
                <Package size={16} className="mx-auto text-swu-accent-texto mb-1" />
                <div className="text-lg font-bold text-swu-text">{stats.uniqueCards}</div>
                <div className="text-[10px] text-swu-muted">Únicas</div>
              </div>
              <div className="bg-swu-surface rounded-xl p-3 text-center border border-swu-border">
                <Layers size={16} className="mx-auto text-swu-amber mb-1" />
                <div className="text-lg font-bold text-swu-text">{stats.totalCopies}</div>
                <div className="text-[10px] text-swu-muted">Copias</div>
              </div>
              <div className="bg-swu-surface rounded-xl p-3 text-center border border-swu-border">
                <DollarSign size={16} className="mx-auto text-swu-green mb-1" />
                <div className="text-lg font-bold text-swu-text">{stats.formattedValue}</div>
                <div className="text-[10px] text-swu-muted">Valor</div>
              </div>
              <div className="bg-swu-surface rounded-xl p-3 text-center border border-swu-border">
                <TrendingUp size={16} className="mx-auto text-purple-400 mb-1" />
                <div className="text-lg font-bold text-swu-text">
                  {withPriceCount}
                  <span className="text-xs text-swu-muted font-normal">/{stats.uniqueCards}</span>
                </div>
                {/* Con el denominador a la vista se entiende que el Valor de al
                    lado está subestimado: solo suma las cartas que tienen precio. */}
                <div className="text-[10px] text-swu-muted">Con precio</div>
              </div>
            </div>

            {(loading || items.length > 0) && (
              <div className="bg-swu-surface rounded-xl border border-swu-border p-3 space-y-2">
                <div className="flex items-center gap-3">
                  <ProgressRing
                    pct={progress && progress.grandTotal > 0 ? (progress.ownedTotal / progress.grandTotal) * 100 : 0}
                    sub={progress && progress.grandTotal > 0
                      ? `${progress.ownedTotal.toLocaleString()}/${progress.grandTotal.toLocaleString()}`
                      : '—'}
                    size={72}
                    stroke={7}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-swu-text">Progreso de colección</p>
                    <p className="text-[11px] text-swu-muted leading-snug mt-0.5">
                      Impresiones estándar sin fichas. Tocá una expansión para filtrar las cartas.
                    </p>
                  </div>
                </div>

                <div className="space-y-1">
                  {(progress?.sets ?? SETS_PLACEHOLDER).map(s => {
                    const active = filterSet === s.code
                    const listo = s.total > 0
                    return (
                      <button
                        key={s.code}
                        onClick={() => { setFilterSet(active && viewMode === 'list' ? '' : s.code); setPanel(null) }}
                        aria-pressed={active}
                        disabled={!listo}
                        title={s.label}
                        className="w-full flex items-center gap-2 min-h-11 active:scale-[0.99] transition-transform"
                      >
                        <span className={`text-[10px] font-bold font-mono w-9 text-left ${active ? 'text-swu-amber' : 'text-swu-muted'}`}>
                          {s.code}
                        </span>
                        <div className="flex-1 h-2 rounded-full bg-swu-bg overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              s.pct === 100 ? 'bg-swu-green' : active ? 'bg-swu-amber' : 'bg-swu-accent'
                            }`}
                            style={{ width: `${s.pct}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-mono text-swu-muted w-16 text-right">
                          {listo ? `${s.owned}/${s.total}` : '—'}
                        </span>
                        <span className={`text-[10px] font-bold font-mono w-9 text-right ${
                          s.pct === 100 ? 'text-swu-green' : s.pct === 0 ? 'text-swu-muted/50' : 'text-swu-text'
                        }`}>
                          {listo ? `${s.pct}%` : '—'}
                        </span>
                      </button>
                    )
                  })}
                </div>

              </div>
            )}

            {!loading && rarity.length > 0 && (
              <div className="bg-swu-surface rounded-xl border border-swu-border p-3">
                <p className="text-[10px] font-mono tracking-[0.2em] uppercase text-swu-muted mb-2">
                  Por rareza{filterSet ? ` · ${filterSet}` : ''}
                </p>
                <div className="space-y-1">
                  {rarity.map(r => (
                    <div key={r.rarity} className="flex items-center gap-2">
                      <span className={`text-[10px] font-semibold w-20 ${rarityColor(r.rarity)}`}>
                        {r.rarity}
                      </span>
                      <div className="flex-1 h-1.5 rounded-full bg-swu-bg overflow-hidden">
                        <div
                          className={`h-full rounded-full ${r.pct === 100 ? 'bg-swu-green' : 'bg-swu-amber'}`}
                          style={{ width: `${r.pct}%` }}
                        />
                      </div>
                      <span className="text-[10px] font-mono text-swu-muted w-14 text-right">
                        {r.owned}/{r.total}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

          </div>
        </Sheet>

        <Sheet title={showDeleteConfirm ? '¿Borrar toda la colección?' : 'Gestión de Mi Botín'}
               open={panel === 'gestion'}
               onClose={cerrarGestion}>
          <div className="space-y-4 p-4">
            {errorGestion && <p role="alert" className="text-sm text-swu-red-texto">{errorGestion}</p>}
            {showDeleteConfirm ? (
              <div className="space-y-4">
                <p className="flex gap-3 text-sm text-swu-text">
                  <AlertTriangle className="shrink-0 text-swu-amber" size={20} aria-hidden />
                  Se eliminarán todas tus cartas ({stats.totalCopies} copias), incluso las que quedan fuera de los filtros.
                  Esta acción no se puede deshacer.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <Button disabled={deleting} autoFocus onClick={() => { setShowDeleteConfirm(false); setErrorGestion('') }}>Cancelar</Button>
                  <Button variant="danger" loading={deleting} onClick={handleDeleteCollection}>Sí, borrar todo</Button>
                </div>
              </div>
            ) : (
              <>
                {supabaseUser && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-swu-text">Visibilidad del perfil</span>
                    <Button size="sm" disabled={isPublic === null} loading={actualizandoVisibilidad} onClick={handleTogglePublic}
                            aria-pressed={!!isPublic} aria-label="Perfil público">
                      {isPublic ? <Eye size={15} aria-hidden /> : <EyeOff size={15} aria-hidden />}
                      {isPublic === null ? 'Cargando…' : isPublic ? 'Público' : 'Privado'}
                    </Button>
                  </div>
                )}
                {/* Fetch Prices button */}
                <button
                  onClick={handleFetchPrices}
                  disabled={fetchingPrices || items.length === 0}
                  className={`w-full min-h-11 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-medium
                             border transition-colors ${
                               fetchingPrices
                                 ? 'bg-swu-green/10 border-swu-green/30 text-swu-green'
                                 : 'bg-swu-surface border-swu-border text-swu-muted hover:text-swu-green hover:border-swu-green/30'
                             }`}
                >
                  <RefreshCw size={14} className={fetchingPrices ? 'animate-spin' : ''} />
                  {fetchingPrices ? priceStatus : 'Actualizar Precios (TCGPlayer)'}
                </button>
                {priceStatus && !fetchingPrices && (
                  <div className="text-center text-[10px] text-swu-green font-mono">{priceStatus}</div>
                )}

                <div className="flex gap-2">
                  <button
                    onClick={() => { setShowImport(!showImport); setShowExport(false); setImportResult(null) }}
                    className={`flex-1 min-h-11 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium
                               border transition-colors ${
                      showImport
                        ? 'bg-swu-amber/10 border-swu-amber/40 text-swu-amber'
                        : 'bg-swu-surface border-swu-border text-swu-muted'
                    }`}
                  >
                    <Upload size={12} /> Importar
                  </button>
                  <button
                    onClick={() => { setShowExport(!showExport); setShowImport(false); setExportStatus('') }}
                    disabled={items.length === 0}
                    className={`flex-1 min-h-11 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium
                               border transition-colors disabled:opacity-40 ${
                      showExport
                        ? 'bg-swu-green/10 border-swu-green/40 text-swu-green'
                        : 'bg-swu-surface border-swu-border text-swu-muted'
                    }`}
                  >
                    <Download size={12} /> Exportar
                  </button>
                </div>

                {showImport && (
                  <div className="bg-swu-surface rounded-xl border border-swu-amber/20 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-swu-amber flex items-center gap-2">
                        <FileUp size={16} /> Importar desde swudb.com
                      </h3>
                      <button onClick={() => setShowImport(false)} aria-label="Cerrar importación" className="grid size-11 place-items-center text-swu-muted">
                        <X size={16} />
                      </button>
                    </div>

                    <p className="text-[11px] text-swu-muted leading-relaxed">
                      Exporte su colección desde swudb.com en formato <b className="text-swu-text">CSV</b> o{' '}
                      <b className="text-swu-text">JSON</b> y súbala aquí. El formato esperado es:{' '}
                      <code className="text-swu-amber text-[10px]">Set,CardNumber,Count,IsFoil</code>
                    </p>

                    {/* Mode selector */}
                    <div className="flex gap-2">
                      <button
                        onClick={() => setImportMode('merge')}
                        className={`flex-1 py-2 rounded-lg text-xs font-medium border transition-colors ${
                          importMode === 'merge'
                            ? 'bg-swu-amber/15 border-swu-amber/40 text-swu-amber'
                            : 'bg-swu-bg border-swu-border text-swu-muted'
                        }`}
                      >
                        Combinar (sumar)
                      </button>
                      <button
                        onClick={() => setImportMode('replace')}
                        className={`flex-1 py-2 rounded-lg text-xs font-medium border transition-colors ${
                          importMode === 'replace'
                            ? 'bg-red-500/15 border-red-500/40 text-red-400'
                            : 'bg-swu-bg border-swu-border text-swu-muted'
                        }`}
                      >
                        Reemplazar todo
                      </button>
                    </div>
                    {importMode === 'replace' && (
                      <p className="text-[10px] text-red-400 text-center">
                        ⚠ Esto borrará su colección actual y la reemplazará con el archivo
                      </p>
                    )}

                    {/* File input */}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,.json,.txt"
                      onChange={handleImportFile}
                      disabled={importing}
                      className="hidden"
                    />
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      disabled={importing}
                      className={`w-full py-3 rounded-xl text-sm font-medium border-2 border-dashed transition-colors ${
                        importing
                          ? 'border-swu-amber/30 text-swu-amber bg-swu-amber/5'
                          : 'border-swu-border text-swu-muted hover:border-swu-amber/40 hover:text-swu-amber'
                      }`}
                    >
                      {importing ? importProgress || 'Importando...' : '📁 Seleccionar archivo CSV / JSON'}
                    </button>

                    {/* Import result */}
                    {importResult && (
                      <div className={`rounded-xl p-3 text-xs space-y-1 border ${
                        importResult.errors.length > 0
                          ? 'bg-red-500/5 border-red-500/20'
                          : 'bg-swu-green/5 border-swu-green/20'
                      }`}>
                        <div className="font-bold text-swu-text">
                          {importResult.errors.length > 0 && importResult.matched === 0
                            ? '❌ Error en la importación'
                            : '✅ Importación completada'}
                        </div>
                        {importResult.matched > 0 && (
                          <>
                            <div className="text-swu-green">
                              {importResult.added} cartas nuevas, {importResult.updated} actualizadas
                            </div>
                            <div className="text-swu-muted">
                              {importResult.matched} de {importResult.total} reconocidas
                            </div>
                          </>
                        )}
                        {importResult.notFound.length > 0 && (
                          <details className="text-swu-muted">
                            <summary className="cursor-pointer text-swu-amber">
                              {importResult.notFound.length} no encontradas
                            </summary>
                            <div className="mt-1 text-[10px] max-h-20 overflow-y-auto font-mono">
                              {importResult.notFound.slice(0, 20).join(', ')}
                              {importResult.notFound.length > 20 && ` ...y ${importResult.notFound.length - 20} más`}
                            </div>
                          </details>
                        )}
                        {importResult.errors.map((err, i) => (
                          <div key={i} className="text-red-400">{err}</div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {showExport && (
                  <div className="bg-swu-surface rounded-xl border border-swu-green/20 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-swu-green flex items-center gap-2">
                        <Download size={16} /> Exportar colección
                      </h3>
                      <button onClick={() => setShowExport(false)} aria-label="Cerrar exportación" className="grid size-11 place-items-center text-swu-muted">
                        <X size={16} />
                      </button>
                    </div>

                    <p className="text-[11px] text-swu-muted leading-relaxed">
                      Descargue su colección en el formato que prefiera.
                      El formato <b className="text-swu-text">CSV</b> es compatible con swudb.com.
                    </p>

                    <div className="grid grid-cols-2 gap-2">
                      {EXPORT_FORMATS.map(fmt => (
                        <button
                          key={fmt.id}
                          onClick={() => handleExport(fmt.id)}
                          disabled={exporting}
                          className="flex flex-col items-center gap-1.5 p-3 rounded-xl border border-swu-border
                                     bg-swu-bg hover:border-swu-green/40 hover:bg-swu-green/5
                                     transition-colors active:scale-[0.97] disabled:opacity-50"
                        >
                          <span className="text-xl">{fmt.icon}</span>
                          <span className="text-xs font-bold text-swu-text">{fmt.label}</span>
                          <span className="text-[10px] text-swu-muted leading-tight text-center">{fmt.description}</span>
                        </button>
                      ))}
                    </div>

                    {exportStatus && (
                      <div className={`text-center text-xs font-medium py-2 rounded-lg ${
                        exportStatus.startsWith('✓')
                          ? 'text-swu-green bg-swu-green/5'
                          : exportStatus.startsWith('Error')
                            ? 'text-red-400 bg-red-500/5'
                            : 'text-swu-amber bg-swu-amber/5'
                      }`}>
                        {exporting && (
                          <span className="inline-block w-3 h-3 border-2 border-swu-amber/30 border-t-swu-amber rounded-full animate-spin mr-2 align-middle" />
                        )}
                        {exportStatus}
                      </div>
                    )}
                  </div>
                )}

                {/* Delete collection button */}
                {!loading && items.length > 0 && (
                  <div className="pt-4 border-t border-swu-border/30">
                    <button
                      onClick={() => { setShowDeleteConfirm(true); setErrorGestion('') }} disabled={importing || exporting || fetchingPrices}
                      className="w-full min-h-11 rounded-xl border border-swu-red/30 text-swu-red-texto disabled:opacity-40
                                 font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
                    >
                      <Trash2 size={16} />
                      Borrar colección completa
                    </button>
                  </div>
                )}

              </>
            )}
          </div>
        </Sheet>

        <Sheet title="Filtros y orden" open={panel === 'filtros'} onClose={() => setPanel(null)}>
          <div className="space-y-3 p-4 text-sm font-semibold text-swu-text">
            <label className="block">Tipo
              <select value={filterType} onChange={e => setFilterType(e.target.value as FilterType)} className={selector}>
                <option value="">Todos</option>
                {['Unit', 'Event', 'Upgrade', 'Leader', 'Base'].map(tipo => <option key={tipo}>{tipo}</option>)}
              </select>
            </label>
            <label className="block">Expansión
              <select value={filterSet} onChange={e => setFilterSet(e.target.value)} className={selector}>
                <option value="">{viewMode === 'binder' ? 'Elegí una expansión' : 'Todas'}</option>
                {(viewMode === 'binder' ? Object.keys(SET_LABELS) : availableSets).map(s =>
                  <option key={s} value={s}>{SET_LABELS[s] ? `${s} · ${SET_LABELS[s]}` : s}</option>)}
              </select>
            </label>
            <label className="block">Rareza
              <select value={filterRarity} onChange={e => setFilterRarity(e.target.value)} className={selector}>
                <option value="">Todas</option>
                {(viewMode === 'binder' ? Object.keys(RARITY_ORDER) : availableRarities).map(r => <option key={r}>{r}</option>)}
              </select>
            </label>
            {supabaseUser && <label className="block">Venta
              <select value={saleFilter} onChange={e => setSaleFilter(e.target.value as SaleFilter)} className={selector}>
                {Object.entries(estadoVenta).map(([valor, texto]) =>
                  <option key={valor} value={valor}>{texto}{valor === 'for_sale' && ventasListas && ` (${listings.size})`}</option>)}
              </select>
            </label>}
            {viewMode === 'list' && <label className="block">Ordenar por
              <select value={sortBy} onChange={e => setSortBy(e.target.value as SortKey)} className={selector}>
                {Object.entries(criteriosOrden).map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
              </select>
            </label>}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <Button size="sm" onClick={limpiarFiltros}>Limpiar filtros</Button>
              <Button size="sm" variant="primary" onClick={() => setPanel(null)}>
                {esperando || (viewMode === 'binder' && !filterSet) ? 'Listo' : `Ver ${totalVisible} ${totalVisible === 1 ? 'carta' : 'cartas'}`}
              </Button>
            </div>
          </div>
        </Sheet>

        {filtros.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {filtros.map(f => <span key={String(f)} className="rounded-lg bg-swu-amber/10 px-2 py-1 font-semibold text-swu-amber">{f}</span>)}
            {!sinResultados && <button className="ml-auto min-h-11 font-semibold text-swu-cyan" onClick={limpiarFiltros}>Limpiar filtros</button>}
          </div>
        )}

        {/* Loading */}
        {loading && (
          <div className="text-center py-12 text-swu-muted">
            <div className="animate-spin w-8 h-8 border-2 border-swu-accent border-t-transparent rounded-full mx-auto mb-3" />
            Cargando colección...
          </div>
        )}

        {/* Empty state */}
        {!loading && items.length === 0 && (
          <div className="text-center py-12">
            <Package size={48} className="mx-auto text-swu-muted/30 mb-4" />
            <p className="text-swu-muted mb-4">Tu colección está vacía</p>
            <button
              onClick={() => navigate('/cards')}
              className="bg-swu-accent text-white px-4 py-2 rounded-xl text-sm font-medium"
            >
              Explorar cartas
            </button>
          </div>
        )}

        {!loading && items.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div aria-live="polite" className="text-sm font-semibold text-swu-text">
              <span>{viewMode === 'list'
                ? `${displayed.length}${displayed.length !== stats.uniqueCards ? ` de ${stats.uniqueCards}` : ''} ${stats.uniqueCards === 1 ? 'carta' : 'cartas'}`
                : 'Binder'}</span>
              <p className="mt-0.5 text-xs font-normal text-swu-muted">{stats.totalCopies} {stats.totalCopies === 1 ? 'copia' : 'copias'} en total</p>
            </div>
            <SegmentedControl
              label="Cómo ver la colección"
              className="w-44 lg:w-56 [&>button]:min-h-11"
              value={viewMode}
              onChange={setViewMode}
              options={[
                { value: 'list', label: 'Lista', icon: <List size={14} aria-hidden /> },
                { value: 'binder', label: 'Binder', icon: <LayoutGrid size={14} aria-hidden /> },
              ]}
            />
          </div>
        )}

        {!loading && items.length > 0 && viewMode === 'binder' && (
          <div className="space-y-2">
            <select value={filterSet} aria-label="Expansión del binder"
                    onChange={e => setFilterSet(e.target.value)} className={selector}>
              <option value="">Elegí una expansión</option>
              {Object.entries(SET_LABELS).map(([codigo, nombre]) =>
                <option key={codigo} value={codigo}>{codigo} · {nombre}</option>)}
            </select>
            {!filterSet && <p className="text-sm text-swu-muted">Elegí una expansión para ver las cartas que tenés y las que te faltan.</p>}
            {cargandoBinder && <p role="status" className="text-sm text-swu-muted">Cargando expansión…</p>}
            {binderActual?.error && <p role="alert" className="text-sm text-swu-red-texto">No se pudo cargar la expansión.</p>}
            {visibleSlots.length > 0 && (
              <>
                <div className="text-xs text-swu-muted">
                  {visibleSlots.filter(s => s.qty > 0).length}/{visibleSlots.length} {visibleSlots.length === 1 ? 'carta' : 'cartas'}
                </div>
                <BinderGrid slots={visibleSlots} onSelect={setQuickSlot} />
              </>
            )}
          </div>
        )}

        {/* Card list */}
        {!loading && viewMode === 'list' && displayed.length > 0 && (
          <div>
            <div className="space-y-1.5 lg:grid lg:grid-cols-2 lg:gap-2 lg:space-y-0">
            {displayed.slice(0, visibleCount).map(item => {
              const card = cards.get(item.cardId)
              const listing = listings.get(item.cardId)
              const isListed = !!listing
              return (
                <div
                  key={item.cardId}
                  className={`bg-swu-surface rounded-xl p-2.5 lg:p-3 border flex max-[350px]:flex-wrap items-center gap-2 lg:gap-3 ${
                    isListed ? 'border-swu-amber/50' : 'border-swu-border'
                  }`}
                >
                  {/* Card image */}
                  <button
                    onClick={() => navigate(`/cards/${item.cardId}`)}
                    aria-label={`Ver ${card?.name ?? item.cardId}`}
                    className="flex-shrink-0"
                  >
                    {/* Los líderes se muestran por su cara vertical y las bases
                        completas: apaisadas y recortadas eran irreconocibles. */}
                    <CardImage
                      src={listFaceUrl(card)}
                      orientacion={listFaceIsLandscape(card) ? 'apaisada' : 'vertical'}
                      fit="cover"
                      alt={card?.name}
                      className={listFaceIsLandscape(card) ? 'w-20 aspect-[400/286]' : 'w-14 aspect-[286/400]'}
                    />
                  </button>

                  {/* Card info */}
                  <button
                    onClick={() => navigate(`/cards/${item.cardId}`)}
                    className="min-h-11 flex-1 min-w-0 text-left"
                  >
                    <div className="text-sm font-bold leading-tight text-swu-text line-clamp-3">
                      {card?.name ?? item.cardId}
                    </div>
                    {card?.subtitle && <p className="mt-0.5 line-clamp-2 text-xs text-swu-muted">{card.subtitle}</p>}
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      {card?.rarity && (
                        <span className={`text-[10px] font-medium ${rarityColor(card.rarity)}`}>
                          {card.rarity}
                        </span>
                      )}
                      {card?.setCode && (
                        <span className="text-[10px] text-swu-muted">{card.setCode} · #{card.setNumber}</span>
                      )}
                      {isListed && (
                        <span className="text-[9px] font-bold bg-swu-amber/15 text-swu-amber px-1.5 py-0.5 rounded inline-flex items-center gap-0.5">
                          <Tag size={8} /> EN VENTA{listing?.price != null && ` · $${listing.price.toFixed(2)}`}
                        </span>
                      )}
                    </div>
                    {(() => {
                      // Precio promedio (bajo–alto) en vez del market, que se
                      // leía como «el más barato». Pedido de Nel.
                      const prom = precioPromedio(item.price)
                      return (
                        <div className={`text-xs mt-0.5 ${prom ? 'text-swu-green' : 'text-swu-muted/50'}`}>
                          {formatPrice(prom)}
                          {prom != null && item.quantity > 1 && (
                            <span className="text-swu-muted ml-1">
                              (×{item.quantity} = {formatPrice(prom * item.quantity)})
                            </span>
                          )}
                        </div>
                      )
                    })()}
                    {isListed && listing?.notes && (
                      <p className="text-[10px] text-swu-muted/80 italic mt-0.5 truncate">"{listing.notes}"</p>
                    )}
                  </button>

                  {/* Right side: sale button + qty controls */}
                  <div className="flex flex-col max-[350px]:w-full max-[350px]:flex-row items-center gap-1.5 flex-shrink-0">
                    {/* Vender — con TEXTO. Antes era un cuadrito de 28x28 cuya
                        única explicación era un tooltip, que en móvil no existe:
                        el marketplace no tuvo un solo anuncio en toda su vida.
                        Estando publicada, abre el modal EN MODO EDICIÓN — antes
                        había que despublicar y republicar para cambiar el precio. */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        setSaleModal({ cardId: item.cardId, current: listing ?? null })
                      }}
                      aria-label={`${isListed ? 'Editar venta de' : 'Vender'} ${card?.name ?? item.cardId}`}
                      className={`w-full min-h-11 rounded-lg text-xs font-semibold flex items-center justify-center gap-1
                                  border active:scale-95 transition-transform ${
                        isListed
                          ? 'bg-swu-green/15 border-swu-green/40 text-swu-green'
                          : 'bg-swu-bg border-swu-border text-swu-muted hover:text-swu-amber hover:border-swu-amber/40'
                      }`}
                    >
                      <Tag size={13} aria-hidden />
                      {isListed ? 'Editar' : 'Vender'}
                    </button>
                    {/* Quantity controls */}
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleQuantityChange(item.cardId, -1)}
                        aria-label={`Quitar una copia de ${card?.name ?? item.cardId}`}
                        className="size-11 rounded-lg bg-swu-bg text-swu-muted flex items-center justify-center
                                   text-xs font-bold active:scale-95"
                      >
                        −
                      </button>
                      <span className="min-w-4 text-center text-sm font-bold text-swu-text">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() => handleQuantityChange(item.cardId, 1)}
                        aria-label={`Agregar una copia de ${card?.name ?? item.cardId}`}
                        className="size-11 rounded-lg bg-swu-accent/15 text-swu-accent-texto flex items-center justify-center
                                   text-xs font-bold active:scale-95"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
            </div>

            {/* Dibujar las 2,089 filas de golpe reconciliaba ~35 mil nodos.
                Mismo patrón de "cargar más" que ya usa el buscador. */}
            {displayed.length > visibleCount && (
              <button
                onClick={() => setVisibleCount(v => v + PAGE_SIZE)}
                className="w-full mt-2 py-3 rounded-xl bg-swu-surface border border-swu-border
                           text-swu-accent-texto font-bold text-sm active:scale-[0.99] transition-transform"
              >
                Mostrar más ({visibleCount.toLocaleString()}/{displayed.length.toLocaleString()})
              </button>
            )}
          </div>
        )}

        {/* Vista rápida del binder — no saca del lugar en la cuadrícula */}
        <Sheet
          open={!!quickSlot}
          onClose={() => setQuickSlot(null)}
          title={quickSlot?.card.name ?? ''}
        >
          {quickSlot && (
            <CardQuickView
              slot={quickSlot}
              price={items.find(i => i.cardId === quickSlot.card.id)?.price?.market ?? null}
              listed={listings.has(quickSlot.card.id)}
              onChangeQty={(n) => handleSetQuantity(quickSlot.card.id, n, quickSlot.card)}
              onSell={supabaseUser
                ? () => {
                    const cardId = quickSlot.card.id
                    setQuickSlot(null)
                    setSaleModal({ cardId, current: listings.get(cardId) ?? null })
                  }
                : undefined}
            />
          )}
        </Sheet>

        {/* Sale modal */}
        {saleModal && (
          <SaleModal
            key={saleModal.cardId}
            cardId={saleModal.cardId}
            cardName={cards.get(saleModal.cardId)?.name ?? saleModal.cardId}
            owned={items.find(i => i.cardId === saleModal.cardId)?.quantity ?? 1}
            current={saleModal.current}
            submitting={saleSubmitting}
            onCancel={() => setSaleModal(null)}
            onSave={(price, notes, cantidad) => handleSaveSale(saleModal.cardId, price, notes, cantidad)}
            onUnlist={saleModal.current ? () => handleUnlist(saleModal.cardId) : undefined}
          />
        )}

        {sinResultados && (
          <div role="status" className="space-y-3 rounded-2xl border border-swu-border bg-swu-surface p-6 text-center">
            <Search size={24} aria-hidden className="mx-auto text-swu-muted" />
            <p className="text-sm font-semibold text-swu-text">No se encontraron cartas con esos filtros.</p>
            <Button onClick={limpiarFiltros}>Limpiar filtros</Button>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Sale Modal ───────────────────────────────────────────

