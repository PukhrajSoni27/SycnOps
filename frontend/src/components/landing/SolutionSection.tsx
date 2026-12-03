import { useState } from 'react'
import { motion } from 'framer-motion'
import {
  FolderGit2,
  GitPullRequest,
  CircleDot,
  GitCommit,
  Workflow,
  Sparkles,
  Cpu,
} from 'lucide-react'
import {
  SectionHeader,
  SpatialCard,
  usePrefersReducedMotion,
} from './SpatialPrimitives'

interface CoreNode {
  id: string
  label: string
  icon: typeof FolderGit2
  metric: string
  detail: string
  side: 'left' | 'right'
  depth: string
}

const NODES: CoreNode[] = [
  {
    id: 'repos',
    label: 'GitHub Repositories',
    icon: FolderGit2,
    metric: 'AST & Branch Sync',
    detail:
      'Repositories lock directly into the SyncOps graph with instant branch topology and webhook streaming.',
    side: 'left',
    depth: 'Z +18px',
  },
  {
    id: 'prs',
    label: 'Pull Requests',
    icon: GitPullRequest,
    metric: 'Diff & Review State',
    detail:
      'Pull requests stream into one review surface with automated merge-readiness checks and AI context.',
    side: 'left',
    depth: 'Z +28px',
  },
  {
    id: 'issues',
    label: 'Issue Tracking',
    icon: CircleDot,
    metric: 'Priority Matrix',
    detail:
      'High-priority bugs, blockers, and triage labels synchronize directly with active branches and PRs.',
    side: 'left',
    depth: 'Z +20px',
  },
  {
    id: 'commits',
    label: 'Commit Streams',
    icon: GitCommit,
    metric: 'SHA Cadence',
    detail:
      'Every commit SHA, contributor delta, and branch push converges into unified velocity telemetry.',
    side: 'right',
    depth: 'Z +20px',
  },
  {
    id: 'pipelines',
    label: 'Code Flow & Pipelines',
    icon: Workflow,
    metric: 'Execution Graph',
    detail:
      'CI/CD stages, AST file flows, and dependency edges map cleanly around a single operational engine.',
    side: 'right',
    depth: 'Z +28px',
  },
  {
    id: 'ai',
    label: 'AI Intelligence',
    icon: Sparkles,
    metric: 'Semantic Synthesis',
    detail:
      'Context-aware summaries, explanations, and repository health signals emerge from connected telemetry.',
    side: 'right',
    depth: 'Z +18px',
  },
]

export default function SolutionSection() {
  const [activeNode, setActiveNode] = useState<string>('repos')
  const reduced = usePrefersReducedMotion()

  const selected = NODES.find((n) => n.id === activeNode) ?? NODES[0]
  const leftNodes = NODES.filter((n) => n.side === 'left')
  const rightNodes = NODES.filter((n) => n.side === 'right')

  return (
    <section
      id="solution"
      className="relative z-10 py-28 sm:py-36 px-5 sm:px-8 lg:px-12 overflow-hidden"
    >
      <div className="sp-divider mb-20 sm:mb-24" />

      <div className="mx-auto max-w-7xl">
        <SectionHeader
          sceneCode="Scene 03"
          eyebrow="The Transformation"
          title={
            <>
              One Platform.{' '}
              <span className="sp-serif-em">Complete Engineering Intelligence.</span>
            </>
          }
          subtitle="SyncOps brings your entire development workflow into one connected system."
        />

        {/* Interconnected Emerald Core & Convergence Beams */}
        <div className="relative mt-16 lg:mt-20 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center sp-perspective">
          {/* Desktop SVG Animated Emerald Data Lines */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1200 460"
            preserveAspectRatio="none"
            className="hidden lg:block pointer-events-none absolute inset-0 w-full h-full z-0"
          >
            {/* Left nodes -> Center Core */}
            <path
              d="M 320 76 C 450 76, 480 230, 560 230"
              fill="none"
              stroke={activeNode === 'repos' ? '#00C997' : 'rgba(0,201,151,0.22)'}
              strokeWidth={activeNode === 'repos' ? 2.2 : 1.2}
              className="sp-beam-line transition-colors"
            />
            <path
              d="M 320 230 L 560 230"
              fill="none"
              stroke={activeNode === 'prs' ? '#00C997' : 'rgba(0,201,151,0.22)'}
              strokeWidth={activeNode === 'prs' ? 2.2 : 1.2}
              className="sp-beam-line transition-colors"
            />
            <path
              d="M 320 384 C 450 384, 480 230, 560 230"
              fill="none"
              stroke={activeNode === 'issues' ? '#00C997' : 'rgba(0,201,151,0.22)'}
              strokeWidth={activeNode === 'issues' ? 2.2 : 1.2}
              className="sp-beam-line transition-colors"
            />

            {/* Center Core -> Right nodes */}
            <path
              d="M 640 230 C 720 230, 750 76, 880 76"
              fill="none"
              stroke={activeNode === 'commits' ? '#00C997' : 'rgba(0,201,151,0.22)'}
              strokeWidth={activeNode === 'commits' ? 2.2 : 1.2}
              className="sp-beam-line transition-colors"
            />
            <path
              d="M 640 230 L 880 230"
              fill="none"
              stroke={activeNode === 'pipelines' ? '#00C997' : 'rgba(0,201,151,0.22)'}
              strokeWidth={activeNode === 'pipelines' ? 2.2 : 1.2}
              className="sp-beam-line transition-colors"
            />
            <path
              d="M 640 230 C 720 230, 750 384, 880 384"
              fill="none"
              stroke={activeNode === 'ai' ? '#00C997' : 'rgba(0,201,151,0.22)'}
              strokeWidth={activeNode === 'ai' ? 2.2 : 1.2}
              className="sp-beam-line transition-colors"
            />
          </svg>

          {/* Left Column Panels */}
          <div className="lg:col-span-4 flex flex-col gap-4 relative z-10">
            {leftNodes.map((node, i) => {
              const Icon = node.icon
              const isSelected = activeNode === node.id
              return (
                <motion.div
                  key={node.id}
                  initial={reduced ? { opacity: 1 } : { opacity: 0, x: -24 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, amount: 0.3 }}
                  transition={{ duration: 0.6, delay: i * 0.08 }}
                >
                  <button
                    type="button"
                    onMouseEnter={() => setActiveNode(node.id)}
                    onClick={() => setActiveNode(node.id)}
                    className={`w-full text-left rounded-2xl p-4 sm:p-5 transition-all duration-300 border ${
                      isSelected
                        ? 'sp-panel-elevated border-[#00C997]/50 translate-x-1'
                        : 'sp-panel border-white/[0.08] hover:border-[#00C997]/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3.5">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center border transition-colors ${
                            isSelected
                              ? 'bg-[#00C997]/15 border-[#00C997]/45 text-[#00C997]'
                              : 'bg-white/[0.03] border-white/[0.08] text-[#EBEBEB]/70'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <div
                            className="text-sm font-medium text-[#EBEBEB]"
                            style={{ fontFamily: 'var(--font-tech)' }}
                          >
                            {node.label}
                          </div>
                          <div className="text-xs font-mono text-[#EBEBEB]/45 mt-0.5">
                            {node.metric}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-[#00C997]/75">
                        {node.depth}
                      </span>
                    </div>
                  </button>
                </motion.div>
              )
            })}
          </div>

          {/* Central Activated Emerald SyncOps Engine */}
          <div className="lg:col-span-4 relative z-10">
            <SpatialCard
              maxTilt={8}
              elevationZ={24}
              className="p-7 sm:p-8 text-center sp-panel-elevated"
            >
              <div className="mx-auto mb-5 relative w-20 h-20 flex items-center justify-center">
                <div className="absolute inset-0 rounded-full border border-[#00C997]/35 sp-pulse-ring" />
                <div className="absolute inset-2 rounded-full border border-[#00C997]/25" />
                <div className="w-14 h-14 rounded-2xl bg-[#00C997]/15 border border-[#00C997]/50 flex items-center justify-center text-[#00C997] shadow-[0_0_32px_rgba(0,201,151,0.3)]">
                  <Cpu className="w-7 h-7" />
                </div>
              </div>

              <div className="sp-tech-label text-[10px] font-semibold text-[#00C997] mb-2">
                SyncOps Engine Active
              </div>
              <h3
                className="text-2xl font-light text-[#EBEBEB] mb-2"
                style={{ fontFamily: 'var(--font-serif)' }}
              >
                {selected.label}
              </h3>
              <p className="text-sm text-[#EBEBEB]/60 leading-relaxed min-h-[60px]">
                {selected.detail}
              </p>

              <div className="mt-5 pt-4 border-t border-white/[0.08] flex items-center justify-center gap-2 text-[11px] font-mono text-[#00C997]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#00C997]" />
                <span>6 engineering telemetry streams synchronized</span>
              </div>
            </SpatialCard>
          </div>

          {/* Right Column Panels */}
          <div className="lg:col-span-4 flex flex-col gap-4 relative z-10">
            {rightNodes.map((node, i) => {
              const Icon = node.icon
              const isSelected = activeNode === node.id
              return (
                <motion.div
                  key={node.id}
                  initial={reduced ? { opacity: 1 } : { opacity: 0, x: 24 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, amount: 0.3 }}
                  transition={{ duration: 0.6, delay: i * 0.08 }}
                >
                  <button
                    type="button"
                    onMouseEnter={() => setActiveNode(node.id)}
                    onClick={() => setActiveNode(node.id)}
                    className={`w-full text-left rounded-2xl p-4 sm:p-5 transition-all duration-300 border ${
                      isSelected
                        ? 'sp-panel-elevated border-[#00C997]/50 -translate-x-1'
                        : 'sp-panel border-white/[0.08] hover:border-[#00C997]/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3.5">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center border transition-colors ${
                            isSelected
                              ? 'bg-[#00C997]/15 border-[#00C997]/45 text-[#00C997]'
                              : 'bg-white/[0.03] border-white/[0.08] text-[#EBEBEB]/70'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <div
                            className="text-sm font-medium text-[#EBEBEB]"
                            style={{ fontFamily: 'var(--font-tech)' }}
                          >
                            {node.label}
                          </div>
                          <div className="text-xs font-mono text-[#EBEBEB]/45 mt-0.5">
                            {node.metric}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-[#00C997]/75">
                        {node.depth}
                      </span>
                    </div>
                  </button>
                </motion.div>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
