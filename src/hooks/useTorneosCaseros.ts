import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { leerTorneosDelDispositivo } from '../services/torneosCaserosLocales'
import { useAuth } from './useAuth'

export function useTorneosCaseros() {
  const perfilId = useAuth(s => s.currentProfileId)
  const [intento, setIntento] = useState(0)
  const lectura = useLiveQuery(async () => {
    try {
      return { perfilId, torneos: perfilId ? await leerTorneosDelDispositivo(perfilId) : [], fallo: false }
    } catch {
      return { perfilId, torneos: [], fallo: true }
    }
  }, [perfilId, intento])

  const actual = lectura?.perfilId === perfilId ? lectura : undefined
  return {
    torneos: actual?.torneos,
    fallo: actual?.fallo ?? false,
    reintentar: () => setIntento(n => n + 1),
  }
}
