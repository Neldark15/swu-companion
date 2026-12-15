import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ChevronRight, Menu, ScanLine, Search, X } from 'lucide-react'
import { InsigniaSobres } from '../ui/InsigniaSobres'
import { AnuncioIcon, EmpireIcon, HelmetIcon } from '../SWIcons'
import { useAuth } from '../../hooks/useAuth'
import { GRUPOS_NAVEGACION, type ModuloNavegacion } from './gruposNavegacion'

const herramientas = {
  id: 'administracion', title: 'Cuartel General',
  items: [
    { to: '/estudio', label: 'Transmisión', sub: 'Centro de mando', icon: HelmetIcon },
    { to: '/admin', label: 'Admin', sub: 'Panel de control', icon: EmpireIcon },
    { to: '/admin/announcements', label: 'Anuncios', sub: 'Comunicaciones', icon: AnuncioIcon },
  ],
}
const escaner: ModuloNavegacion = { to: '/scan', label: 'Escanear carta', sub: 'Añadir a Mi Botín', icon: ScanLine }

function normalizar(texto: string) {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
}

export function MoreNav() {
  const menu = useRef<HTMLDialogElement>(null)
  const buscador = useRef<HTMLInputElement>(null)
  const [abierto, setAbierto] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const isAdmin = useAuth(s => s.isAdmin)
  const { pathname } = useLocation()

  useEffect(() => {
    const dialogo = menu.current
    const ancho = window.matchMedia('(min-width: 64rem)')
    const cerrar = () => dialogo?.close()
    ancho.addEventListener('change', cerrar)
    window.addEventListener('popstate', cerrar)
    return () => {
      ancho.removeEventListener('change', cerrar)
      window.removeEventListener('popstate', cerrar)
    }
  }, [])

  const palabras = normalizar(busqueda).split(/\s+/)
  const grupos = abierto ? [...GRUPOS_NAVEGACION, ...(isAdmin ? [herramientas] : [])].map(grupo => {
    const items = grupo.id === 'coleccion' ? [escaner, ...grupo.items] : grupo.items
    return { ...grupo, items: items.filter(item => {
      const texto = normalizar([grupo.title, item.label, item.sub, item.to === '/decks' ? 'mazos' : ''].join(' '))
      return palabras.every(palabra => texto.includes(palabra))
    }) }
  }).filter(grupo => grupo.items.length > 0) : []

  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-expanded={abierto} aria-controls="menu-movil"
        onClick={() => { setBusqueda(''); menu.current?.showModal(); setAbierto(true) }}
        className="lg:hidden flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-swu-border px-2 text-swu-text active:bg-swu-surface-hover">
        <Menu size={19} className="text-swu-accent-texto" aria-hidden />
        <span className="text-xs font-semibold max-[359px]:sr-only">Menú</span>
      </button>
      <dialog id="menu-movil" ref={menu} aria-labelledby="titulo-menu"
        className="m-0 h-dvh max-h-dvh w-full max-w-[min(24rem,calc(100vw-1.25rem))] overflow-hidden border-r border-swu-border bg-swu-bg p-0 text-swu-text backdrop:bg-black/65"
        onClose={e => { if (!e.currentTarget.open) setAbierto(false) }}
        onClick={e => { if (e.target === e.currentTarget) menu.current?.close() }}>
        <div className="flex h-full flex-col pt-[env(safe-area-inset-top)]">
          <div className="border-b border-swu-border bg-swu-surface px-4 py-3">
            <div className="mb-2 flex items-center justify-between">
              <h2 id="titulo-menu" className="text-xl font-bold">Menú</h2>
              <button type="button" aria-label="Cerrar menú" onClick={() => menu.current?.close()}
                className="grid size-11 place-items-center rounded-xl text-swu-muted hover:bg-swu-surface-hover">
                <X size={21} aria-hidden />
              </button>
            </div>
            <div className="flex items-center gap-2 overflow-hidden rounded-xl border border-swu-border bg-swu-bg pl-3 focus-within:border-swu-cyan">
              <Search size={17} className="shrink-0 text-swu-muted" aria-hidden />
              <input type="search" aria-label="Buscar en el menú" placeholder="Buscar en el menú" ref={buscador}
                value={busqueda} onChange={e => setBusqueda(e.target.value)}
                className="min-h-11 min-w-0 flex-1 bg-transparent text-base outline-none shadow-none! [&::-webkit-search-cancel-button]:hidden" />
              {busqueda && <button aria-label="Limpiar búsqueda" onClick={() => { setBusqueda(''); buscador.current?.focus() }}
                className="grid size-11 place-items-center"><X size={17} aria-hidden /></button>}
            </div>
          </div>
          <nav aria-label="Secciones" key={busqueda} className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 pt-4 pb-[calc(env(safe-area-inset-bottom)+24px)]">
            {grupos.length === 0 && <p role="status" className="text-sm text-swu-muted">Sin coincidencias. Probá con otro nombre.</p>}
            {grupos.map(grupo => (
              <section key={grupo.id}>
                <h3 className="mb-1 text-xs font-bold uppercase tracking-widest text-swu-amber">{grupo.title}</h3>
                {grupo.items.map(item => (
                  <Link key={item.to} to={item.to} aria-current={pathname === item.to.split('?')[0] ? 'page' : undefined}
                    onClick={() => menu.current?.close()}
                    className="relative flex min-h-14 items-center gap-3 border-b border-swu-border py-2 text-swu-text hover:bg-swu-surface-hover aria-[current=page]:text-swu-cyan">
                    <item.icon size={21} className="shrink-0" />
                    <span className="flex-1 text-sm font-semibold">{item.label}
                      <span className="block text-xs font-normal text-swu-muted">{item.sub}</span>
                    </span>
                    {item.to === '/sobres' && <InsigniaSobres />}
                    <ChevronRight size={16} aria-hidden className="text-swu-muted" />
                  </Link>
                ))}
              </section>
            ))}
          </nav>
        </div>
      </dialog>
    </>
  )
}
