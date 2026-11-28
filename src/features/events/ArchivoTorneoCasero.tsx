import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { db } from '../../services/db'
import { consultarPublicacionCasera, publicarTorneoCasero, tieneActaCompleta } from '../../services/publicarTorneoCasero'
import type { Tournament } from '../../types'

interface Props {
  torneo: Tournament
  usuario: string | undefined
  alPublicar: (codigo: string) => void
}

export function ArchivoTorneoCasero({ torneo, usuario, alPublicar }: Props) {
  const [acceso, setAcceso] = useState<Awaited<ReturnType<typeof consultarPublicacionCasera>> | 'leyendo'>('leyendo')
  const [consulta, setConsulta] = useState(0)
  const [enviando, setEnviando] = useState(false)
  const [aviso, setAviso] = useState('')
  const enCurso = useRef(false)
  const codigo = torneo.codigoArchivo
  const completo = tieneActaCompleta(torneo)

  useEffect(() => {
    if (!usuario || codigo || !completo) return
    let vigente = true
    void consultarPublicacionCasera().then(estado => {
      if (vigente) setAcceso(estado)
    }).catch(() => { if (vigente) setAcceso('error') })
    return () => { vigente = false }
  }, [usuario, codigo, completo, consulta])

  async function publicar() {
    if (!usuario || acceso !== 'operador' || !completo || codigo || enCurso.current) return
    const perfil = useAuth.getState().currentProfileId
    enCurso.current = true
    setEnviando(true)
    setAviso('')
    try {
      const r = await publicarTorneoCasero(torneo, usuario)
      const cuenta = useAuth.getState()
      if (cuenta.currentProfileId !== perfil || cuenta.supabaseUser?.id !== usuario) return
      if (!r.ok) { setAviso(r.mensaje); return }
      alPublicar(r.code)
      // El resultado ya es público. Un fallo de IndexedDB solo afecta el enlace local.
      try {
        if (await db.tournaments.update(torneo.id, { codigoArchivo: r.code }) !== 1) {
          setAviso('El torneo está publicado. La copia local ya no está disponible.')
        }
      } catch {
        setAviso('El torneo está publicado. Este navegador no pudo guardar el enlace.')
      }
    } catch {
      setAviso('No se pudo confirmar la publicación. Revisá tu conexión y reintentá.')
    } finally {
      enCurso.current = false
      setEnviando(false)
    }
  }

  return (
    <section className="space-y-2 rounded-xl border border-swu-border bg-swu-surface p-3" aria-label="Publicación del torneo">
      <h3 className="text-sm font-bold text-swu-text">{codigo ? 'Publicado en el archivo' : 'Guardado en este dispositivo'}</h3>
      {codigo ? (
        <div className="flex flex-wrap items-center gap-x-5">
          <Link className="inline-flex min-h-11 items-center font-bold text-sm text-swu-accent-texto" to={`/torneos/${codigo}`}>Ver torneo público</Link>
          <Link className="inline-flex min-h-11 items-center text-sm text-swu-text underline" to="/rank">Ver ranking</Link>
        </div>
      ) : !completo ? <p className="text-xs text-swu-muted">Faltan rondas o marcadores para publicar esta clasificación.</p>
      : !usuario || acceso === 'lector' ? <p className="text-xs text-swu-muted">Un organizador habilitado puede publicar estos resultados desde este dispositivo.</p>
      : acceso === 'pendiente' ? <p className="text-xs text-swu-muted">La publicación en el archivo aún no está habilitada. Podés consultar la clasificación en este dispositivo.</p>
      : acceso === 'error' ? (
        <div className="text-xs text-swu-muted">
          <p>No se pudo comprobar si podés publicar en el archivo.</p>
          <button type="button" className="min-h-11 text-swu-accent-texto underline"
            onClick={() => { setAcceso('leyendo'); setConsulta(n => n + 1) }}>Reintentar</button>
        </div>
      ) : acceso === 'leyendo' ? <p className="text-xs text-swu-muted" role="status">Comprobando acceso al archivo…</p> : (
        <>
          <p className="text-xs leading-relaxed text-swu-muted">La clasificación con los nombres y los marcadores de cada ronda será pública. Los resultados sumarán al ranking de torneos.</p>
          <button type="button" disabled={enviando} onClick={() => void publicar()}
            className="min-h-11 rounded-lg bg-swu-accent px-4 text-sm font-bold text-white disabled:opacity-60">
            {enviando ? 'Publicando…' : 'Publicar en archivo y ranking'}
          </button>
        </>
      )}
      {aviso && <p role="status" className="text-xs text-swu-amber">{aviso}</p>}
    </section>
  )
}
