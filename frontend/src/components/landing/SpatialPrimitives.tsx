import React, { useEffect, useRef, useState } from 'react'
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion'

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  })

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  return reduced
}

export function useIsCompactDevice(): boolean {
  const [compact, setCompact] = useState(() => {
    if (typeof window === 'undefined') return false
    return (
      window.innerWidth < 768 ||
      (window.matchMedia?.('(pointer: coarse)').matches ?? false)
    )
  })

  useEffect(() => {
    const check = () => {
      const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false
      setCompact(window.innerWidth < 768 || coarse)
    }
    check()
    window.addEventListener('resize', check, { passive: true })
    return () => window.removeEventListener('resize', check)
  }, [])

  return compact
}

interface SpatialCardProps {
  children: React.ReactNode
  className?: string
  maxTilt?: number
  elevationZ?: number
  glowAccent?: boolean
  onClick?: () => void
  style?: React.CSSProperties
}

export function SpatialCard({
  children,
  className = '',
  maxTilt = 7,
  elevationZ = 18,
  glowAccent = true,
  onClick,
  style,
}: SpatialCardProps) {
  const cardRef = useRef<HTMLDivElement>(null)
  const reduced = usePrefersReducedMotion()
  const compact = useIsCompactDevice()
  const disable3DTilt = reduced || compact

  const mouseX = useMotionValue(0)
  const mouseY = useMotionValue(0)

  const springCfg = { stiffness: 220, damping: 24, mass: 0.6 }
  const rotateX = useSpring(
    useTransform(mouseY, [-0.5, 0.5], [maxTilt, -maxTilt]),
    springCfg
  )
  const rotateY = useSpring(
    useTransform(mouseX, [-0.5, 0.5], [-maxTilt, maxTilt]),
    springCfg
  )
  const zLift = useSpring(0, springCfg)

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const px = (e.clientX - rect.left) / rect.width
    const py = (e.clientY - rect.top) / rect.height

    el.style.setProperty('--sp-mx', `${e.clientX - rect.left}px`)
    el.style.setProperty('--sp-my', `${e.clientY - rect.top}px`)

    if (!disable3DTilt) {
      mouseX.set(px - 0.5)
      mouseY.set(py - 0.5)
    }
  }

  const handleMouseEnter = () => {
    if (!disable3DTilt) {
      zLift.set(elevationZ)
    }
  }

  const handleMouseLeave = () => {
    mouseX.set(0)
    mouseY.set(0)
    zLift.set(0)
  }

  return (
    <div className="sp-perspective h-full" style={style}>
      <motion.div
        ref={cardRef}
        onClick={onClick}
        onMouseMove={handleMouseMove}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        style={
          disable3DTilt
            ? undefined
            : {
                rotateX,
                rotateY,
                z: zLift,
                transformStyle: 'preserve-3d',
              }
        }
        className={`sp-panel ${glowAccent ? 'sp-specular' : ''} rounded-2xl transition-colors duration-300 ${className}`}
      >
        {children}
      </motion.div>
    </div>
  )
}

interface SectionHeaderProps {
  sceneCode?: string
  eyebrow: string
  title: React.ReactNode
  subtitle?: string
  align?: 'left' | 'center'
  className?: string
}

export function SectionHeader({
  sceneCode,
  eyebrow,
  title,
  subtitle,
  align = 'center',
  className = '',
}: SectionHeaderProps) {
  const reduced = usePrefersReducedMotion()
  const alignCls =
    align === 'center'
      ? 'text-center mx-auto items-center'
      : 'text-left items-start'

  return (
    <motion.div
      initial={reduced ? { opacity: 1 } : { opacity: 0, y: 26, rotateX: 8 }}
      whileInView={{ opacity: 1, y: 0, rotateX: 0 }}
      viewport={{ once: true, amount: 0.3 }}
      transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
      style={{ transformPerspective: 1100 }}
      className={`flex flex-col max-w-3xl ${alignCls} ${className}`}
    >
      <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full border border-[#00C997]/25 bg-[#00C997]/[0.06] mb-5">
        <span className="w-1.5 h-1.5 rounded-full bg-[#00C997] shadow-[0_0_8px_#00C997]" />
        <span className="sp-tech-label text-[10px] font-semibold text-[#00C997]">
          {sceneCode ? `${sceneCode} · ${eyebrow}` : eyebrow}
        </span>
      </div>

      <h2 className="sp-serif-display text-3xl sm:text-5xl lg:text-[54px] text-[#EBEBEB] mb-4">
        {title}
      </h2>

      {subtitle && (
        <p className="text-sm sm:text-base text-[#EBEBEB]/60 leading-relaxed max-w-2xl font-light">
          {subtitle}
        </p>
      )}
    </motion.div>
  )
}

export function SyncOpsLogo({ size = 32 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient
            id="syncops-cube-top"
            x1="6"
            y1="4"
            x2="30"
            y2="18"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#EBEBEB" />
            <stop offset="1" stopColor="#00C997" />
          </linearGradient>
          <linearGradient
            id="syncops-cube-side"
            x1="6"
            y1="14"
            x2="30"
            y2="32"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#059669" />
            <stop offset="1" stopColor="#00C997" stopOpacity="0.25" />
          </linearGradient>
        </defs>
        <rect
          x="1"
          y="1"
          width="34"
          height="34"
          rx="9"
          fill="#080808"
          stroke="rgba(0, 201, 151, 0.34)"
          strokeWidth="1.2"
        />
        <path
          d="M18 7L27.5 12.5L18 18L8.5 12.5L18 7Z"
          fill="url(#syncops-cube-top)"
          fillOpacity="0.94"
        />
        <path
          d="M8.5 14.5L17 19.4V29L8.5 24.1V14.5Z"
          fill="url(#syncops-cube-side)"
        />
        <path
          d="M27.5 14.5L19 19.4V29L27.5 24.1V14.5Z"
          fill="#00C997"
          fillOpacity="0.2"
          stroke="#00C997"
          strokeOpacity="0.65"
          strokeWidth="0.9"
        />
      </svg>
      <span
        className="text-xl font-normal tracking-tight text-[#EBEBEB]"
        style={{ fontFamily: 'var(--font-serif)' }}
      >
        SyncOps<span className="text-[#00C997]">.</span>
      </span>
    </span>
  )
}
