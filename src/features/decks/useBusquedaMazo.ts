import { useEffect, useMemo, useState } from 'react'
import { searchCards, type SearchParams } from '../../services/swuApi'
import type { Card } from '../../types'

const TAMANO_PAGINA = 30

interface Pedido {
  consulta: SearchParams
  cards: Card[]
  total: number
}

interface Respuesta {
  pedido: Pedido
  cards: Card[]
  total: number
  error: boolean
}

export function useBusquedaMazo(consulta: SearchParams | null) {
  const inicio = useMemo<Pedido | null>(() => consulta && { consulta, cards: [], total: 0 }, [consulta])
  const [siguiente, setSiguiente] = useState<Pedido | null>(null)
  const [respuesta, setRespuesta] = useState<Respuesta | null>(null)

  // Un cambio de consulta invalida tanto las páginas anteriores como cualquier
  // respuesta en vuelo, incluso durante la espera mientras se escribe.
  const pedido = siguiente?.consulta === consulta ? siguiente : inicio
  useEffect(() => {
    if (!pedido) return
    let vigente = true
    const timer = setTimeout(async () => {
      const { cards, total } = pedido
      try {
        const pagina = await searchCards({
          ...pedido.consulta, requireComplete: true, offset: cards.length, limit: TAMANO_PAGINA,
        })
        if (vigente) setRespuesta({
          pedido, cards: cards.concat(pagina.cards), total: pagina.total, error: false,
        })
      } catch {
        if (vigente) setRespuesta({ pedido, cards, total, error: true })
      }
    }, pedido === inicio ? 300 : 0)
    return () => { vigente = false; clearTimeout(timer) }
  }, [pedido, inicio])

  const actual = respuesta?.pedido === pedido ? respuesta : null
  const cards = actual?.cards ?? pedido?.cards ?? []
  const total = actual?.total ?? pedido?.total ?? 0
  function cargar() {
    if (consulta && actual) setSiguiente({ consulta, cards, total })
  }

  return {
    cards, total, cargar,
    buscando: !!pedido && !actual,
    fallo: actual?.error ?? false,
  }
}
