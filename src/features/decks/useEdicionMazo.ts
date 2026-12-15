import { useEffect, useMemo, useRef, useState } from 'react'
import { db } from '../../services/db'
import { enOrdenMazo, guardarLocal, nuevaRevision, type MazoLocal } from '../../services/guardadoMazo'
import { syncDeckToCloud } from '../../services/sync'
import { getCardById } from '../../services/swuApi'
import { validateDeck } from '../../services/deckValidator'
import { updateMissionProgress } from '../../services/missionService'
import type { Deck } from '../../types'

type Estado = 'leyendo' | 'errorLectura' | 'guardando' | 'errorLocal' | 'local' |
  'sincronizando' | 'errorNube' | 'sincronizado'

function nuevoMazo(): Deck {
  const ahora = Date.now()
  return {
    id: `d_${ahora}_${Math.random().toString(36).slice(2, 6)}`,
    name: 'Nuevo Deck', format: 'premier', leaders: [], base: null, mainDeck: [], sideboard: [],
    isValid: false, validationErrors: [], isPublic: true, createdAt: ahora, updatedAt: ahora,
  }
}

function validar(mazo: Deck, texto: string) {
  const { isValid, errors } = validateDeck(mazo, texto)
  return { ...mazo, isValid, validationErrors: errors }
}

export function useEdicionMazo(id: string, usuario?: string) {
  const [borrador, setBorrador] = useState<MazoLocal>(nuevoMazo)
  const [estado, setEstado] = useState<Estado>('leyendo')
  const [intento, setIntento] = useState(0)
  const [base, setBase] = useState<{ id: string; texto: string }>()
  const actual = useRef(borrador)
  const yaConto = useRef(false)
  const baseId = borrador.base?.cardId
  const baseText = base && base.id === baseId ? base.texto : ''
  const deck = useMemo(() => validar(borrador, baseText), [borrador, baseText])

  useEffect(() => {
    if (!baseId) return
    let vigente = true
    getCardById(baseId).then(c => {
      if (vigente) setBase({ id: baseId, texto: c?.text || '' })
    })
    return () => { vigente = false }
  }, [baseId])

  useEffect(() => {
    let vigente = true
    async function abrir() {
      if (id === 'new') {
        // La pantalla vacía se crea solo en el dispositivo.
        try {
          await guardarLocal(actual.current)
          if (vigente) setEstado('local')
        } catch {
          if (vigente) setEstado('errorLocal')
        }
        return
      }
      try {
        const leido: MazoLocal | undefined = await enOrdenMazo('local', id, () => db.decks.get(id))
        if (!vigente) return
        if (!leido || (leido.pendienteNube && leido.pendienteNube.usuario !== usuario)) {
          setEstado('errorLectura')
          return
        }
        actual.current = leido
        setBorrador(leido)
        setEstado(leido.pendienteNube ? 'errorNube' : 'local')
      } catch {
        if (vigente) setEstado('errorLectura')
      }
    }
    void abrir()
    return () => { vigente = false }
  }, [id, usuario, intento])

  async function sincronizar(mazo: MazoLocal) {
    if (!usuario) { setEstado('local'); return }
    setEstado('sincronizando')
    const ok = await syncDeckToCloud(usuario, mazo)
    if (actual.current === mazo) setEstado(ok ? 'sincronizado' : 'errorNube')
  }

  async function guardar(mazo: Deck) {
    const copia = nuevaRevision(validar(mazo, mazo.base?.cardId === baseId ? baseText : ''), usuario)
    // Actualizar antes de esperar evita perder el segundo toque y mantiene
    // las escrituras fuera de los actualizadores que React puede repetir.
    actual.current = copia
    setBorrador(copia)
    setEstado('guardando')
    try {
      await guardarLocal(copia)
    } catch {
      if (actual.current === copia) setEstado('errorLocal')
      return
    }
    if (actual.current !== copia) return
    if (id === 'new' && usuario && !yaConto.current && copia.leaders.length && copia.base) {
      yaConto.current = true
      void updateMissionProgress(usuario, 'deck_created').catch(() => {})
    }
    await sincronizar(copia)
  }

  function editar(cambio: (anterior: Deck) => Deck) {
    const siguiente = cambio(actual.current)
    if (siguiente !== actual.current) void guardar(siguiente)
  }

  function reintentar() {
    if (estado === 'errorLectura') setIntento(i => i + 1)
    else if (estado === 'errorNube') void sincronizar(actual.current)
    else void guardar(actual.current)
  }

  return { deck, baseText, estado, editar, reintentar }
}
