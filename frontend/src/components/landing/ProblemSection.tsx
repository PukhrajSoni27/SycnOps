import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import {
  Code2,
  FolderGit2,
  GitPullRequestDraft,
  BellRing,
  GitCommit,
} from 'lucide-react'
import {
  SectionHeader,
  SpatialCard,
  useIsCompactDevice,
  usePrefersReducedMotion,
} from './SpatialPrimitives'

gsap.registerPlugin(ScrollTrigger)

interface FragmentArtifact {
  id: string
  code: string
  category: string
  title: string
  snippet: string
  icon: typeof Code2
  chaosTilt: { rotateX: number; rotateY: number; rotateZ: number; y: number }
}

const FRAGMENTS: FragmentArtifact[] = [
  {
    id: 'code-window',
    code: 'FRAGMENT_01',
    category: 'Floating Code Window',
    title: 'src/auth/verifyToken.ts',
    snippet: 'if (!session) throw new Error("Unindexed context")',
    icon: Code2,
    chaosTilt: { rotateX: 14, rotateY: -12, rotateZ: -3, y: -24 },
  },
  {
    id: 'repo-node',
    code: 'FRAGMENT_02',
    category: 'GitHub Repository',
    title: 'org/core-gateway · 14 branches',
    snippet: 'Unlinked local forks · stale webhook state',
    icon: FolderGit2,
    chaosTilt: { rotateX: -10, rotateY: 10, rotateZ: 2.5, y: 18 },
  },
  {
    id: 'pr-card',
    code: 'FRAGMENT_03',
    category: 'Pull Request Queue',
    title: 'PR #418 · Waiting 6d for review',
    snippet: '27 files changed · zero architectural summary',
    icon: GitPullRequestDraft,
    chaosTilt: { rotateX: 12, rotateY: 8, rotateZ: -2, y: -12 },
  },
  {
    id: 'issue-alert',
    code: 'FRAGMENT_04',
    category: 'Issue Notification',
    title: 'Issue #109 · P1 Memory spike',
    snippet: 'Buried across Slack threads & email digests',
    icon: BellRing,
    chaosTilt: { rotateX: -12, rotateY: -9, rotateZ: 3, y: 20 },
  },
  {
    id: 'commit-stream',
    code: 'FRAGMENT_05',
    category: 'Commit Stream',
    title: 'e8c41b → main (untracked)',
    snippet: 'Velocity blind spots across 4 active repos',
    icon: GitCommit,
    chaosTilt: { rotateX: 9, rotateY: 11, rotateZ: -1.5, y: -16 },
  },
]

export default function ProblemSection() {
  const sectionRef = useRef<HTMLElement>(null)
  const cardsRef = useRef<(HTMLDivElement | null)[]>([])
  const statusBadgeRef = useRef<HTMLDivElement>(null)
  const reduced = usePrefersReducedMotion()
  const compact = useIsCompactDevice()

  useEffect(() => {
    if (reduced || compact) return

    const ctx = gsap.context(() => {
      const elements = cardsRef.current.filter(Boolean) as HTMLDivElement[]
      if (!elements.length) return

      // Scrub from chaotic 3D scattered angles into organized alignment as the user scrolls toward Scene 3
      elements.forEach((el, i) => {
        const tilt = FRAGMENTS[i].chaosTilt
        gsap.fromTo(
          el,
          {
            rotateX: tilt.rotateX,
            rotateY: tilt.rotateY,
            rotateZ: tilt.rotateZ,
            y: tilt.y,
            opacity: 0.72,
          },
          {
            rotateX: 0,
            rotateY: 0,
            rotateZ: 0,
            y: 0,
            opacity: 1,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: sectionRef.current,
              start: 'top 70%',
              end: 'bottom 55%',
              scrub: 0.85,
            },
          }
        )
      })

      if (statusBadgeRef.current) {
        gsap.fromTo(
          statusBadgeRef.current,
          { opacity: 0.35, scale: 0.96 },
          {
            opacity: 1,
            scale: 1,
            scrollTrigger: {
              trigger: sectionRef.current,
              start: 'center 70%',
              end: 'bottom 60%',
              scrub: 0.6,
            },
          }
        )
      }
    }, sectionRef)

    return () => ctx.revert()
  }, [reduced, compact])

  return (
    <section
      id="problems"
      ref={sectionRef}
      className="relative z-10 py-28 sm:py-36 px-5 sm:px-8 lg:px-12 overflow-hidden"
    >
      <div className="sp-divider mb-20 sm:mb-24" />

      <div className="mx-auto max-w-7xl">
        <SectionHeader
          sceneCode="Scene 02"
          eyebrow="The Fragmentation"
          title={
            <>
              Your engineering workflow{' '}
              <span className="sp-serif-em">is everywhere.</span>
            </>
          }
          subtitle="Repositories, pull requests, issue queues, commit streams, and code reviews drift across disconnected surfaces—forcing engineers to stitch context together manually."
        />

        {/* Scattered 3D Spatial Artifacts that align on scroll */}
        <div className="mt-16 sm:mt-20 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-5 sm:gap-6 sp-perspective">
          {FRAGMENTS.map((item, idx) => {
            const Icon = item.icon
            const spanClass = idx < 3 ? 'lg:col-span-2' : 'lg:col-span-3'

            return (
              <div
                key={item.id}
                ref={(el) => {
                  cardsRef.current[idx] = el
                }}
                className={`${spanClass} sp-preserve-3d`}
              >
                <SpatialCard
                  maxTilt={7}
                  elevationZ={20}
                  className="p-6 h-full flex flex-col justify-between group hover:border-[#00C997]/35"
                >
                  <div>
                    <div className="flex items-center justify-between mb-5">
                      <div className="w-10 h-10 rounded-xl bg-white/[0.03] border border-white/[0.08] group-hover:border-[#00C997]/35 group-hover:bg-[#00C997]/10 flex items-center justify-center text-[#EBEBEB]/70 group-hover:text-[#00C997] transition-colors">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-[10px] font-mono tracking-[0.16em] text-[#EBEBEB]/35">
                        {item.code}
                      </span>
                    </div>

                    <div className="sp-tech-label text-[10px] text-[#00C997]/80 mb-1.5">
                      {item.category}
                    </div>
                    <h3
                      className="text-lg font-medium text-[#EBEBEB] mb-2 tracking-tight"
                      style={{ fontFamily: 'var(--font-tech)' }}
                    >
                      {item.title}
                    </h3>
                    <div className="rounded-xl bg-[#050505]/90 border border-white/[0.06] px-3.5 py-2.5 font-mono text-[11px] text-[#EBEBEB]/55">
                      {item.snippet}
                    </div>
                  </div>

                  <div className="mt-5 pt-3.5 border-t border-white/[0.06] flex items-center justify-between text-[10px] font-mono text-[#EBEBEB]/40">
                    <span>DETACHED SIGNAL</span>
                    <span className="inline-flex items-center gap-1.5 text-[#00C997]/75">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#00C997]/70" />
                      awaiting sync
                    </span>
                  </div>
                </SpatialCard>
              </div>
            )
          })}
        </div>

        {/* Convergence transition cue */}
        <div
          ref={statusBadgeRef}
          className="mt-14 flex justify-center"
        >
          <div className="inline-flex items-center gap-3 px-5 py-2.5 rounded-full sp-panel border-[#00C997]/25">
            <span className="w-2 h-2 rounded-full bg-[#00C997] shadow-[0_0_10px_#00C997]" />
            <span className="font-mono text-xs text-[#EBEBEB]/75">
              Scroll convergence active — aligning disconnected nodes toward the SyncOps core
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}
