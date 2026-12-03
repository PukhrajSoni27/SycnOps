import { lazy, Suspense, useCallback, useEffect, useRef } from 'react'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import '../styles/landing.css'
import Navbar from '../components/landing/Navbar'
import JourneyProgress from '../components/landing/JourneyProgress'
import HeroSection from '../components/landing/HeroSection'
import ProblemSection from '../components/landing/ProblemSection'
import SolutionSection from '../components/landing/SolutionSection'
import FeaturesSection from '../components/landing/FeaturesSection'
import DashboardPreview from '../components/landing/DashboardPreview'
import AISection from '../components/landing/AISection'
import CTASection from '../components/landing/CTASection'
import Footer from '../components/landing/Footer'
import {
  useIsCompactDevice,
  usePrefersReducedMotion,
} from '../components/landing/SpatialPrimitives'

gsap.registerPlugin(ScrollTrigger)

const SceneCanvas = lazy(() => import('../components/landing/SceneCanvas'))

export default function Landing() {
  const scrollProgressRef = useRef(0)
  const lenisRef = useRef<Lenis | null>(null)
  const reducedMotion = usePrefersReducedMotion()
  const isCompact = useIsCompactDevice()

  // Update scroll progress smoothly without triggering React re-renders
  useEffect(() => {
    const updateProgress = () => {
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      )
      scrollProgressRef.current = Math.min(
        1,
        Math.max(0, window.scrollY / maxScroll)
      )
    }

    updateProgress()
    window.addEventListener('scroll', updateProgress, { passive: true })
    window.addEventListener('resize', updateProgress, { passive: true })

    return () => {
      window.removeEventListener('scroll', updateProgress)
      window.removeEventListener('resize', updateProgress)
    }
  }, [])

  // Initialize Lenis smooth scroll synced with GSAP ScrollTrigger on desktop
  useEffect(() => {
    if (reducedMotion || isCompact) {
      lenisRef.current = null
      return
    }

    const lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      touchMultiplier: 1.5,
    })

    lenisRef.current = lenis
    lenis.on('scroll', ScrollTrigger.update)

    const rafTick = (time: number) => {
      lenis.raf(time * 1000)
    }

    gsap.ticker.add(rafTick)
    gsap.ticker.lagSmoothing(0)

    return () => {
      gsap.ticker.remove(rafTick)
      lenis.destroy()
      lenisRef.current = null
    }
  }, [reducedMotion, isCompact])

  const handleNavigateAnchor = useCallback(
    (id: string) => {
      const target = document.getElementById(id)
      if (!target) return

      if (lenisRef.current && !reducedMotion) {
        lenisRef.current.scrollTo(target, { offset: -20 })
      } else {
        target.scrollIntoView({
          behavior: reducedMotion ? 'auto' : 'smooth',
          block: 'start',
        })
      }
    },
    [reducedMotion]
  )

  return (
    <div className="sync-landing">
      {/* Persistent Continuous 3D WebGL Universe (Lazy-loaded) */}
      <Suspense fallback={null}>
        <SceneCanvas
          scrollProgressRef={scrollProgressRef}
          isCompact={isCompact}
          reducedMotion={reducedMotion}
        />
      </Suspense>

      {/* Deep Matte Black Atmospheric Vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[1] bg-[radial-gradient(circle_at_50%_15%,transparent_30%,rgba(5,5,5,0.78)_100%)]"
      />

      <Navbar onNavigateAnchor={handleNavigateAnchor} />
      <JourneyProgress onNavigateAnchor={handleNavigateAnchor} />

      <main className="relative z-10">
        {/* Scene 1: The Opening — The Digital Void */}
        <HeroSection onExploreClick={() => handleNavigateAnchor('problems')} />
        {/* Scene 2: The Problem — Development is Fragmented */}
        <ProblemSection />
        {/* Scene 3: The Transformation — Everything Connects */}
        <SolutionSection />
        {/* Scene 4: The Engine — Explore the Features */}
        <FeaturesSection />
        {/* Scene 5: The Control Center — Dashboard Reveal */}
        <DashboardPreview />
        {/* Scene 6: The Intelligence — AI Working With Your Code */}
        <AISection />
        {/* Scene 7: The Final Experience — Take Control */}
        <CTASection />
      </main>

      <Footer onNavigateAnchor={handleNavigateAnchor} />
    </div>
  )
}
