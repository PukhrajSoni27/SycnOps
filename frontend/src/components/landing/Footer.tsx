import { Link } from 'react-router-dom'
import { SyncOpsLogo } from './SpatialPrimitives'

interface FooterProps {
  onNavigateAnchor: (id: string) => void
}

export default function Footer({ onNavigateAnchor }: FooterProps) {
  return (
    <footer className="relative z-10 border-t border-white/[0.08] bg-[#050505]/95 px-5 sm:px-8 lg:px-12 py-12">
      <div className="mx-auto max-w-7xl flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
        <div className="space-y-2.5">
          <Link to="/" aria-label="SyncOps Home">
            <SyncOpsLogo size={28} />
          </Link>
          <p className="text-xs text-[#EBEBEB]/45 max-w-xs leading-relaxed">
            AI-powered engineering intelligence workspace for repositories, pull requests, code flow, file topology, and developer analytics.
          </p>
        </div>

        <nav
          aria-label="Footer Navigation"
          className="flex flex-wrap items-center gap-x-7 gap-y-3 text-xs font-medium tracking-wider uppercase text-[#EBEBEB]/55"
          style={{ fontFamily: 'var(--font-tech)' }}
        >
          <a
            href="#problems"
            onClick={(e) => {
              e.preventDefault()
              onNavigateAnchor('problems')
            }}
            className="hover:text-[#EBEBEB] transition-colors"
          >
            Chaos
          </a>
          <a
            href="#solution"
            onClick={(e) => {
              e.preventDefault()
              onNavigateAnchor('solution')
            }}
            className="hover:text-[#EBEBEB] transition-colors"
          >
            Core
          </a>
          <a
            href="#features"
            onClick={(e) => {
              e.preventDefault()
              onNavigateAnchor('features')
            }}
            className="hover:text-[#EBEBEB] transition-colors"
          >
            Engine
          </a>
          <a
            href="#dashboard-preview"
            onClick={(e) => {
              e.preventDefault()
              onNavigateAnchor('dashboard-preview')
            }}
            className="hover:text-[#EBEBEB] transition-colors"
          >
            Cockpit
          </a>
          <Link to="/login" className="hover:text-[#EBEBEB] transition-colors">
            Sign In
          </Link>
          <Link
            to="/register"
            className="text-[#00C997] hover:text-[#34D399] transition-colors font-semibold"
          >
            Get Started
          </Link>
        </nav>
      </div>

      <div className="mx-auto max-w-7xl mt-10 pt-6 border-t border-white/[0.06] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#EBEBEB]/40 font-mono">
        <span>© {new Date().getFullYear()} SyncOps. All rights reserved.</span>
        <span>Engineering Intelligence Universe</span>
      </div>
    </footer>
  )
}
