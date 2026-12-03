import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Menu, X } from 'lucide-react'
import { SyncOpsLogo } from './SpatialPrimitives'

interface NavbarProps {
  onNavigateAnchor: (id: string) => void
}

const NAV_ITEMS = [
  { id: 'problems', label: 'Chaos' },
  { id: 'solution', label: 'Core' },
  { id: 'features', label: 'Engine' },
  { id: 'dashboard-preview', label: 'Cockpit' },
  { id: 'ai-intelligence', label: 'Intelligence' },
]

export default function Navbar({ onNavigateAnchor }: NavbarProps) {
  const [scrolled, setScrolled] = useState(false)
  const [activeId, setActiveId] = useState<string>('')
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 28)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const sectionIds = [
      'hero',
      'problems',
      'solution',
      'features',
      'dashboard-preview',
      'ai-intelligence',
      'take-control',
    ]
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const id = entry.target.id
            setActiveId(id === 'hero' ? '' : id)
          }
        }
      },
      { rootMargin: '-38% 0px -44% 0px', threshold: 0.05 }
    )

    sectionIds.forEach((id) => {
      const el = document.getElementById(id)
      if (el) observer.observe(el)
    })

    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const handleLinkClick = (id: string) => {
    setMobileOpen(false)
    onNavigateAnchor(id)
  }

  return (
    <header className="fixed top-0 left-0 right-0 z-50 px-4 sm:px-6 lg:px-10 pt-3 sm:pt-4 pointer-events-none">
      <div
        className={`mx-auto max-w-7xl rounded-2xl transition-all duration-500 pointer-events-auto ${
          scrolled
            ? 'bg-[#050505]/85 backdrop-blur-xl border border-white/[0.09] shadow-[0_18px_48px_-16px_rgba(0,0,0,0.9)]'
            : 'bg-transparent border border-transparent'
        }`}
      >
        <div className="flex items-center justify-between h-16 px-4 sm:px-6">
          {/* Logo */}
          <Link
            to="/"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C997] rounded-lg"
            aria-label="SyncOps Home"
          >
            <SyncOpsLogo size={32} />
          </Link>

          {/* Desktop Navigation */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-1 rounded-full px-2 py-1 bg-white/[0.02] border border-white/[0.06]"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeId === item.id
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(e) => {
                    e.preventDefault()
                    handleLinkClick(item.id)
                  }}
                  className={`relative px-4 py-1.5 text-xs font-medium tracking-wide rounded-full transition-colors duration-200 ${
                    isActive
                      ? 'text-[#EBEBEB]'
                      : 'text-[#EBEBEB]/55 hover:text-[#EBEBEB]'
                  }`}
                  style={{ fontFamily: 'var(--font-tech)' }}
                >
                  {isActive && (
                    <motion.span
                      layoutId="nav-active-pill"
                      transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-[#00C997]/12 border border-[#00C997]/35 -z-10"
                    />
                  )}
                  {item.label}
                </a>
              )
            })}
          </nav>

          {/* Auth Actions */}
          <div className="hidden md:flex items-center gap-3">
            <Link
              to="/login"
              className="px-4 py-2 text-xs font-medium tracking-wider uppercase text-[#EBEBEB]/70 hover:text-[#EBEBEB] transition-colors rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C997]"
              style={{ fontFamily: 'var(--font-tech)' }}
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold tracking-wider uppercase bg-[#00C997] text-[#050505] hover:bg-[#10d9a6] transition-all shadow-[0_8px_24px_-8px_rgba(0,201,151,0.5)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C997]"
              style={{ fontFamily: 'var(--font-tech)' }}
            >
              Get Started
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl border border-white/10 bg-white/[0.03] text-[#EBEBEB] hover:border-[#00C997]/40 transition-colors"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="md:hidden overflow-hidden border-t border-white/[0.08] bg-[#050505]/95 backdrop-blur-2xl rounded-b-2xl"
            >
              <div className="px-5 py-5 flex flex-col gap-2">
                {NAV_ITEMS.map((item) => (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    onClick={(e) => {
                      e.preventDefault()
                      handleLinkClick(item.id)
                    }}
                    className={`px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      activeId === item.id
                        ? 'bg-[#00C997]/10 text-[#00C997] border border-[#00C997]/25'
                        : 'text-[#EBEBEB]/75 hover:bg-white/[0.04] hover:text-[#EBEBEB]'
                    }`}
                    style={{ fontFamily: 'var(--font-tech)' }}
                  >
                    {item.label}
                  </a>
                ))}

                <div className="my-2 h-px bg-white/[0.08]" />

                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="px-3 py-2.5 rounded-xl text-sm font-medium text-[#EBEBEB]/80 hover:bg-white/[0.04]"
                  style={{ fontFamily: 'var(--font-tech)' }}
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileOpen(false)}
                  className="sp-btn-primary justify-center mt-1"
                >
                  Get Started
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </header>
  )
}
