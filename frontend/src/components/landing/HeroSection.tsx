import React, { useRef } from 'react'
import { Link } from 'react-router-dom'
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion'
import {
  ArrowRight,
  ChevronDown,
  GitBranch,
  GitCommit,
  GitPullRequest,
  Terminal,
  CheckCircle2,
} from 'lucide-react'
import { useIsCompactDevice, usePrefersReducedMotion } from './SpatialPrimitives'

interface HeroSectionProps {
  onExploreClick: () => void
}

export default function HeroSection({ onExploreClick }: HeroSectionProps) {
  const stageRef = useRef<HTMLDivElement>(null)
  const reduced = usePrefersReducedMotion()
  const compact = useIsCompactDevice()
  const disableParallax = reduced || compact

  const mx = useMotionValue(0)
  const my = useMotionValue(0)

  const spring = { stiffness: 115, damping: 24, mass: 0.7 }
  const sx = useSpring(mx, spring)
  const sy = useSpring(my, spring)

  const stageRotateX = useTransform(sy, [-0.5, 0.5], [6, -6])
  const stageRotateY = useTransform(sx, [-0.5, 0.5], [-8, 8])

  const layer1X = useTransform(sx, [-0.5, 0.5], [-10, 10])
  const layer1Y = useTransform(sy, [-0.5, 0.5], [-8, 8])
  const layer2X = useTransform(sx, [-0.5, 0.5], [-20, 20])
  const layer2Y = useTransform(sy, [-0.5, 0.5], [-14, 14])

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (disableParallax || !stageRef.current) return
    const rect = stageRef.current.getBoundingClientRect()
    mx.set((e.clientX - rect.left) / rect.width - 0.5)
    my.set((e.clientY - rect.top) / rect.height - 0.5)
  }

  const handleMouseLeave = () => {
    mx.set(0)
    my.set(0)
  }

  return (
    <section
      id="hero"
      ref={stageRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative min-h-screen flex flex-col justify-between pt-28 sm:pt-32 pb-10 px-5 sm:px-8 lg:px-12 overflow-hidden"
    >
      {/* Subtle architectural emerald grid floor */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[52vh] sp-grid-floor opacity-55"
        style={{
          transform: 'perspective(950px) rotateX(64deg) translateY(20%)',
          transformOrigin: 'bottom center',
        }}
      />

      {/* Ambient deep emerald top glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-36 left-1/2 -translate-x-1/2 w-[780px] h-[420px] rounded-full bg-[#00C997]/[0.07] blur-[140px]"
      />

      <div className="relative z-10 mx-auto w-full max-w-7xl my-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
        {/* Left: Progressive Editorial Typography */}
        <div className="lg:col-span-7 flex flex-col items-start">
          <motion.div
            initial={reduced ? { opacity: 1 } : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full border border-[#00C997]/25 bg-[#00C997]/[0.06] mb-7"
          >
            <span className="relative flex h-2 w-2">
              <span className="sp-pulse-ring absolute inline-flex h-full w-full rounded-full bg-[#00C997] opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00C997]" />
            </span>
            <span className="sp-tech-label text-[10px] font-semibold text-[#00C997]">
              Scene 01 · The Digital Void
            </span>
          </motion.div>

          <motion.div
            initial={reduced ? { opacity: 1 } : { opacity: 0, y: 28, rotateX: 10 }}
            animate={{ opacity: 1, y: 0, rotateX: 0 }}
            transition={{ duration: 0.9, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformPerspective: 1200 }}
            className="mb-7"
          >
            <h1 className="sp-serif-display text-5xl sm:text-6xl xl:text-[80px] text-[#EBEBEB]">
              Your Development Workflow.
              <br />
              <span className="sp-serif-em">Finally in Sync.</span>
            </h1>
          </motion.div>

          <motion.p
            initial={reduced ? { opacity: 1 } : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.85, delay: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="text-base sm:text-lg text-[#EBEBEB]/60 leading-relaxed max-w-xl mb-10 font-light"
          >
            One intelligent workspace to connect your repositories, automate
            engineering workflows, and understand your codebase.
          </motion.p>

          <motion.div
            initial={reduced ? { opacity: 1 } : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.34, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-wrap items-center gap-4"
          >
            <button
              type="button"
              onClick={onExploreClick}
              className="sp-btn-primary"
            >
              Explore SyncOps
              <ArrowRight className="w-4 h-4" />
            </button>

            <Link to="/register" className="sp-btn-secondary">
              Get Started
            </Link>
          </motion.div>
        </div>

        {/* Right: Minimal Spatial Telemetry Anchors flanking the 3D Core */}
        <div className="lg:col-span-5 sp-perspective">
          <motion.div
            initial={reduced ? { opacity: 1 } : { opacity: 0, scale: 0.94, rotateY: -8 }}
            animate={{ opacity: 1, scale: 1, rotateY: 0 }}
            transition={{ duration: 1, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
            style={
              disableParallax
                ? undefined
                : {
                    rotateX: stageRotateX,
                    rotateY: stageRotateY,
                    transformStyle: 'preserve-3d',
                  }
            }
            className="relative mx-auto w-full max-w-[460px] min-h-[340px] sm:min-h-[400px] flex flex-col justify-between gap-4 py-4"
          >
            {/* Floating Spatial Node A: Repository Core Link */}
            <motion.div
              style={
                disableParallax
                  ? undefined
                  : { x: layer1X, y: layer1Y, transform: 'translateZ(20px)' }
              }
              className="sp-panel rounded-2xl p-4 sm:p-5 w-[90%] mr-auto border-white/[0.08]"
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-[#00C997]/10 border border-[#00C997]/30 flex items-center justify-center text-[#00C997]">
                    <GitBranch className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <div className="sp-tech-label text-[9px] text-[#EBEBEB]/45">
                      Core Link
                    </div>
                    <div className="text-xs font-mono text-[#EBEBEB]">
                      syncops/engineering-core
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-[#00C997]/10 text-[#00C997] border border-[#00C997]/25">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#00C997]" />
                  indexed
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono text-[#EBEBEB]/50 pt-2.5 border-t border-white/[0.06]">
                <span>AST + Git Graph</span>
                <span className="text-[#00C997]">stream ready</span>
              </div>
            </motion.div>

            {/* Floating Spatial Node B: Live Engineering Signal */}
            <motion.div
              style={
                disableParallax
                  ? undefined
                  : { x: layer2X, y: layer2Y, transform: 'translateZ(50px)' }
              }
              className="sp-panel-elevated rounded-2xl p-4 sm:p-5 w-[90%] ml-auto border-[#00C997]/25"
            >
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-2 text-xs font-mono text-[#00C997]">
                  <GitPullRequest className="w-3.5 h-3.5" />
                  <span>PR #284 · Review Intelligence</span>
                </div>
                <CheckCircle2 className="w-3.5 h-3.5 text-[#00C997]" />
              </div>

              <div className="rounded-xl bg-[#050505]/90 border border-white/[0.06] p-3 font-mono text-[11px] space-y-1.5">
                <div className="flex items-center gap-2 text-[#EBEBEB]/85">
                  <Terminal className="w-3.5 h-3.5 text-[#00C997] shrink-0" />
                  <span className="truncate">AI diff summary &amp; topology mapped</span>
                </div>
                <div className="flex items-center gap-2 text-[#EBEBEB]/45">
                  <GitCommit className="w-3.5 h-3.5 text-[#EBEBEB]/40 shrink-0" />
                  <span className="truncate">9f2a1d · pipeline verified</span>
                </div>
              </div>
            </motion.div>
          </motion.div>
        </div>
      </div>

      {/* Scroll cue */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.75, duration: 0.6 }}
        className="relative z-10 mx-auto mt-8 flex flex-col items-center gap-2 text-[#EBEBEB]/40"
      >
        <span className="sp-tech-label text-[9px]">
          Scroll to enter the universe
        </span>
        <motion.div
          animate={reduced ? undefined : { y: [0, 5, 0] }}
          transition={{ duration: 1.9, repeat: Infinity, ease: 'easeInOut' }}
        >
          <ChevronDown className="w-4 h-4 text-[#00C997]/80" />
        </motion.div>
      </motion.div>
    </section>
  )
}
