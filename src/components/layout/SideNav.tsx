import { useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ChevronDown } from 'lucide-react'
import { InsigniaSobres } from '../ui/InsigniaSobres'
import { AnuncioIcon, BaseIcon, EmpireIcon, HelmetIcon } from '../SWIcons'
import { GRUPOS_NAVEGACION, type ModuloNavegacion } from './gruposNavegacion'
import { NotificationBell } from '../ui/NotificationBell'
import { useAuth } from '../../hooks/useAuth'

const principal: ModuloNavegacion[] = [
  { to: '/', label: 'Inicio', sub: 'Centro de mando', icon: BaseIcon },
  { to: '/profile', label: 'Mi Perfil', sub: 'Holocrón', icon: BaseIcon },
]

const administracion = {
  id: 'administracion', title: 'Cuartel General',
  items: [
    { to: '/estudio', label: 'Transmisión', sub: 'Centro de mando en vivo', icon: HelmetIcon },
    { to: '/admin', label: 'Admin', sub: 'Panel de control', icon: EmpireIcon },
    { to: '/admin/announcements', label: 'Anuncios', sub: 'Centro de comunicaciones', icon: AnuncioIcon },
  ],
}

// Un detalle y su lista comparten entrada. El query de Mercado no forma
// parte de pathname y /galaxy y /galaxia son pantallas diferentes.
function entradaDe(pathname: string) {
  const raiz = '/' + pathname.split('/')[1]
  if (raiz === '/events' || raiz === '/melee') return '/torneos'
  if (raiz === '/pedidos') return '/explore'
  if (raiz === '/scan') return '/collection'
  if (raiz === '/calculadora') return '/contador'
  if (pathname === '/admin/announcements') return pathname
  return raiz
}

function Directorio({ ruta }: { ruta: string }) {
  const isAdmin = useAuth(s => s.isAdmin)
  const grupos = isAdmin ? [...GRUPOS_NAVEGACION, administracion] : GRUPOS_NAVEGACION
  const coincide = (item: ModuloNavegacion) => item.to.split('?')[0] === ruta
  const actual = grupos.find(g => g.items.some(coincide))?.id
  const [seleccion, elegir] = useState<string | null | undefined>()
  const abierto = seleccion === undefined ? actual : seleccion
  const panel = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    // En ventanas bajas, priorizar la fila activa si todo el grupo no cabe.
    const contenido = panel.current
    if (!contenido?.clientHeight) return
    contenido.scrollIntoView({ block: 'nearest' })
    contenido.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' })
  }, [abierto])

  function enlace(item: ModuloNavegacion) {
    const activo = coincide(item)
    return (
      <Link key={item.to} to={item.to} aria-current={activo ? 'page' : undefined}
        className={`group flex min-h-12 items-center gap-3 rounded-xl border px-3 py-2 transition-colors
          focus-visible:outline-2 focus-visible:outline-swu-cyan ${activo
          ? 'border-swu-accent/30 bg-swu-accent/15 text-swu-accent-texto'
          : 'border-transparent text-swu-muted hover:bg-swu-surface-hover hover:text-swu-text'}`}>
        {item.to === '/profile'
          ? <img src="/holocron-icon.png" alt="" className="size-5 shrink-0 object-contain" />
          : <item.icon size={20} className="shrink-0" />}
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{item.label}</span>
          <span className="block text-[11px] leading-snug text-swu-muted">{item.sub}</span>
        </span>
        {item.to === '/sobres' && <InsigniaSobres />}
        {activo && <span className="h-6 w-1 shrink-0 rounded-full bg-swu-accent" />}
      </Link>
    )
  }

  return (
    <nav aria-label="Navegación principal" className="barra-fina min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3">
      {principal.map(enlace)}
      <div className="mt-3 border-t border-swu-border pt-2">
        {grupos.map(grupo => {
          const expandido = abierto === grupo.id
          const Icono = grupo.items[0].icon
          return (
            <div key={grupo.id} ref={expandido ? panel : null} className="mb-1">
              <button type="button" aria-expanded={expandido} aria-controls={`grupo-${grupo.id}`}
                onClick={() => elegir(expandido ? null : grupo.id)}
                className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold hover:bg-swu-surface-hover
                  ${actual === grupo.id || expandido ? 'text-swu-amber' : 'text-swu-text'}`}>
                <Icono size={19} className="shrink-0" />
                <span className="flex-1 text-left">{grupo.title}</span>
                {!expandido && grupo.id === 'minijuegos' && <InsigniaSobres />}
                <ChevronDown size={16} aria-hidden className={expandido ? 'rotate-180' : ''} />
              </button>
              <div id={`grupo-${grupo.id}`} hidden={!expandido} className="ml-5 border-l border-swu-border pl-1">
                {expandido && grupo.items.map(enlace)}
              </div>
            </div>
          )
        })}
      </div>
    </nav>
  )
}

export function SideNav() {
  const { pathname } = useLocation()
  const ruta = entradaDe(pathname)
  return (
    <aside className="fixed top-0 left-0 z-40 hidden h-dvh w-64 flex-col bg-swu-surface shadow-[4px_0_10px_#111118] lg:flex xl:w-72">
      <div className="flex items-center gap-3 border-b border-swu-border px-5 py-4">
        <img src="/swu-logo-title.png" alt="" className="h-12 w-10 object-contain" />
        <div className="flex-1">
          <p className="text-base leading-tight font-extrabold tracking-tight text-swu-amber">HOLOCRON SWU</p>
          <p className="font-mono text-[10px] tracking-widest text-swu-muted uppercase">Centro de mando</p>
        </div>
        {/* El taller es la única vista del layout que oculta la cabecera. */}
        {/^\/(sable|banco-sable-3d)\/?$/.test(pathname) && <NotificationBell />}
      </div>
      <Directorio key={pathname} ruta={ruta} />
    </aside>
  )
}
