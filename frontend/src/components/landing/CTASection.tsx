import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight, LayoutDashboard } from 'lucide-react'
import { SyncOpsLogo, usePrefersReducedMotion } from './SpatialPrimitives'

export default function CTASection() {
  const reduced = usePrefersReducedMotion()

  return (
    <section
      id="take-control"
      className="relative z-10 py-32 sm:py-40 px-5 sm:px-8 lg:px-12 overflow-hidden"
    >
      <div className="sp-divider mb-20 sm:mb-24" />

      {/* Spatial Converging Emerald Horizon */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[440px] sp-grid-floor opacity-70"
        style={{
          transform: 'perspective(850px) rotateX(65deg) translateY(22%)',
          transformOrigin: 'bottom center',
        }}
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[580px] h-[320px] rounded-full bg-[#00C997]/[0.09] blur-[130px]"
      />

      <div className="relative z-10 mx-auto max-w-4xl text-center sp-perspective">
        <motion.div
          initial={
            reduced
              ? { opacity: 1 }
              : { opacity: 0, y: 36, rotateX: 12, scale: 0.96 }
          }
          whileInView={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }}
          viewport={{ once: true, amount: 0.35 }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          className="sp-panel-elevated rounded-3xl px-6 py-14 sm:px-14 sm:py-20 border-[#00C997]/25 shadow-[0_40px_120px_-24px_rgba(0,0,0,0.96)]"
        >
          <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full border border-[#00C997]/25 bg-[#00C997]/[0.07] mb-7">
            <span className="w-1.5 h-1.5 rounded-full bg-[#00C997] shadow-[0_0_8px_#00C997]" />
            <span className="sp-tech-label text-[10px] font-semibold text-[#00C997]">
              Scene 07 · Take Control
            </span>
          </div>

          <h2 className="sp-serif-display text-4xl sm:text-5xl lg:text-6xl text-[#EBEBEB] mb-6">
            Your Codebase. Your Workflow.{' '}
            <span className="sp-serif-em">In Sync.</span>
          </h2>

          <p className="text-base sm:text-lg text-[#EBEBEB]/60 max-w-xl mx-auto mb-10 leading-relaxed font-light">
            Bring your development workflow together with SyncOps.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link to="/register" className="sp-btn-primary px-8 py-4">
              Get Started
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link to="/dashboard" className="sp-btn-secondary px-7 py-4">
              <LayoutDashboard className="w-4 h-4 text-[#00C997]" />
              Explore Dashboard
            </Link>
          </div>

          {/* Monumental SyncOps Brand Reveal */}
          <div className="mt-14 pt-8 border-t border-white/[0.07] flex flex-col items-center gap-3">
            <SyncOpsLogo size={36} />
            <span className="font-mono text-[11px] tracking-[0.22em] uppercase text-[#EBEBEB]/35">
              Chaos → Connection → Automation → Intelligence → Complete Control
            </span>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
