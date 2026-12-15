/**
 * WelcomeHome — pantalla principal cuando el usuario NO ha iniciado sesión.
 *
 * Diseñada como entry point estilo app: hero corto, form de login inline,
 * tarjeta de instalar PWA, opción de continuar sin cuenta.
 */

import { useState } from 'react'
import { TarjetaOferta } from '../../sobres/OfertaSobresDiarios'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  LogIn, UserPlus, Eye, EyeOff, AlertTriangle, Loader2, ArrowRight,
  CircleArrowDown,
} from 'lucide-react'
import { useAuth } from '../../../hooks/useAuth'
import { PWAInstallCard } from './PWAInstallCard'
import { ContinuarMesa } from '../../calculadora/ContinuarMesa'
import { ChanceCubeIcon, HolocronIcon, HolonetIcon, MandoTrophyIcon } from '../../../components/SWIcons'
import { rutaAccesoPerfil } from '../../profile/accesoPerfil'

export function WelcomeHome() {
  const navigate = useNavigate()
  const { search } = useLocation()
  const login = useAuth(s => s.login)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleLogin = async (e?: React.FormEvent) => {
    e?.preventDefault()
    setError('')
    if (!email.trim() || !password) {
      setError('Email y contraseña son obligatorios')
      return
    }
    setLoading(true)
    const result = await login(email.trim(), password)
    setLoading(false)
    if (!result.ok) {
      setError(result.error || 'Email o contraseña incorrectos')
      return
    }
    // Auth state updates — HomePage re-renders into the logged-in view
  }

  return (
    <div className="min-h-screen bg-swu-bg pb-10">
      {/* ── Hero con banner ── */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 z-0">
          <img src="/banner-base.png" alt="" className="w-full h-full object-cover object-center" />
          <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-black/70 to-swu-bg" />
        </div>
        <div
          className="absolute inset-0 z-10 pointer-events-none opacity-[0.04]"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(255,255,255,0.08) 2px, rgba(255,255,255,0.08) 4px)',
          }}
        />

        <div className="relative z-20 px-5 pt-10 pb-6 text-center lg:pt-6 lg:pb-3">
          <img
            src="/icon-192.png"
            alt="HOLOCRON SWU"
            className="w-20 h-20 mx-auto rounded-2xl shadow-2xl border border-swu-amber/30 mb-4"
          />
          <h1 className="text-2xl font-extrabold text-white tracking-tight drop-shadow">
            HOLOCRON SWU
          </h1>
          <p className="text-[10px] tracking-[0.35em] uppercase text-swu-amber font-bold mt-1">
            Centro de Mando
          </p>
          <p className="text-[12px] text-swu-text/80 mt-3 max-w-xs mx-auto leading-snug">
            Tu companion para <span className="text-swu-amber font-semibold">Star Wars: Unlimited</span> —
            tracker, torneos, colección y comunidad.
          </p>

          <div className="mt-4 flex items-center justify-center gap-1.5 lg:hidden">
            <CircleArrowDown size={12} className="text-swu-amber/60 animate-bounce" />
            <span className="text-[10px] text-swu-amber/60 font-mono tracking-wider uppercase">
              Jugá, consultá cartas o iniciá sesión
            </span>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-lg lg:grid lg:max-w-5xl lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:items-start">
        <div>
          <section className="px-5 pt-4 space-y-3" aria-label="Herramientas sin cuenta">
            <ContinuarMesa />
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-swu-text lg:text-base">A la mesa, sin cuenta</h2>
              <span className="text-[10px] text-swu-muted">Instalar es opcional</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[
                { to: '/contador', label: 'Contador de daños', sub: 'Premier y Twin Suns', icon: ChanceCubeIcon },
                { to: '/cards', label: 'Cartas', sub: 'Consultar el catálogo', icon: HolonetIcon },
                { to: '/rulings', label: 'Reglas', sub: 'Reglamento y aclaraciones', icon: HolocronIcon },
                { to: '/torneos', label: 'Torneos', sub: 'Próximos y resultados', icon: MandoTrophyIcon },
              ].map(herramienta => (
                <button key={herramienta.to} onClick={() => navigate(herramienta.to)}
                  className="min-h-20 flex items-center gap-2 rounded-xl border border-swu-accent/25 bg-swu-surface px-3 py-3 text-left active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-swu-accent">
                  <herramienta.icon size={22} className="shrink-0 text-swu-accent-texto" />
                  <span className="min-w-0">
                    <span className="block text-xs lg:text-sm font-bold text-swu-text">{herramienta.label}</span>
                    <span className="mt-1 block text-[10px] lg:text-xs text-swu-muted">{herramienta.sub}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* El premio, entre la portada y el formulario: es lo primero que ve quien
              llega por un enlace compartido, y es la razón por la que se registra. */}
          <div className="px-5 pt-4">
            <TarjetaOferta />
          </div>
        </div>
        {/* ── Login form (principal) ── */}
        <div className="px-5 pt-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className="bg-swu-surface rounded-2xl border border-swu-accent/30 p-5 space-y-4 shadow-lg">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-swu-accent/15 flex items-center justify-center">
                <LogIn size={16} className="text-swu-accent-texto" />
              </div>
              <div>
                <h2 className="text-base font-bold text-swu-text">Iniciar sesión</h2>
                <p className="text-[11px] text-swu-muted">Sincroniza tu progreso entre dispositivos</p>
              </div>
            </div>

            <form onSubmit={handleLogin} className="space-y-3">
              <div>
                <label htmlFor="bienvenida-email" className="text-[10px] uppercase tracking-wider text-swu-muted font-medium block mb-1">
                  Email
                </label>
                <input
                  id="bienvenida-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  placeholder="tu@email.com"
                  className="w-full px-3 py-2.5 bg-swu-bg border border-swu-border rounded-lg text-base text-swu-text placeholder-swu-muted focus:border-swu-accent outline-none"
                />
              </div>

              <div>
                <label htmlFor="bienvenida-clave" className="text-[10px] uppercase tracking-wider text-swu-muted font-medium block mb-1">
                  Contraseña
                </label>
                <div className="relative">
                  <input
                    id="bienvenida-clave"
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    className="w-full px-3 py-2.5 pr-12 bg-swu-bg border border-swu-border rounded-lg text-base text-swu-text placeholder-swu-muted focus:border-swu-accent outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw(v => !v)}
                    className="absolute right-0 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-lg text-swu-muted hover:text-swu-text"
                    aria-label={showPw ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  >
                    {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="bg-swu-red/10 border border-swu-red/30 rounded-lg p-2 text-[11px] text-swu-red-texto flex items-center gap-1.5">
                  <AlertTriangle size={12} />
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-lg bg-swu-accent text-white font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-50"
              >
                {loading ? <Loader2 size={14} className="animate-spin" /> : <ArrowRight size={14} />}
                {loading ? 'Entrando…' : 'Entrar'}
              </button>

              <button
                type="button"
                onClick={() => navigate(rutaAccesoPerfil('forgot-password', search))}
                className="min-h-11 w-full text-[11px] text-swu-muted hover:text-swu-text"
              >
                ¿Olvidaste tu contraseña?
              </button>
            </form>

            <div className="flex items-center gap-3 pt-2">
              <div className="flex-1 h-px bg-swu-border" />
              <span className="text-[10px] text-swu-muted font-mono">o</span>
              <div className="flex-1 h-px bg-swu-border" />
            </div>

            <button
              onClick={() => navigate(rutaAccesoPerfil('register', search))}
              className="w-full py-2.5 rounded-lg bg-swu-surface border border-swu-accent/30 text-swu-accent-texto font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98]"
            >
              <UserPlus size={14} />
              Crear cuenta nueva
            </button>
          </div>
        </div>

        {/* ── PWA install card ── */}
        <div className="px-5 pt-4">
          <PWAInstallCard />
        </div>
      </div>

      <p className="px-5 pt-5 text-center text-[11px] leading-relaxed text-swu-muted">
        Iniciá sesión para sincronizar tu colección, mazos y partidas entre dispositivos.
        El contador casual se guarda en este dispositivo.
      </p>

      {/* ── Footer ──
          Sin país. Decía «— EL SALVADOR» y la comunidad ya no es solo de acá:
          de 38 perfiles, 5 son de España, 1 de México y 1 de Argentina. Un
          rótulo de país en la portada le dice a esa gente que la app no es
          para ellos, y no hay nada en el producto que lo justifique. */}
      <div className="px-5 pt-6 text-center">
        <p className="text-[9px] text-swu-muted/40 font-mono tracking-widest">
          HOLOCRON SWU v1.0
        </p>
      </div>
    </div>
  )
}
