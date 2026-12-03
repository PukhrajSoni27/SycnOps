import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Sparkles,
  GitPullRequest,
  Code2,
  BookOpen,
  HeartPulse,
  Terminal,
  GitCommit,
  FileCode2,
} from 'lucide-react'
import {
  SectionHeader,
  SpatialCard,
  usePrefersReducedMotion,
} from './SpatialPrimitives'

interface AICapability {
  id: string
  title: string
  shortLabel: string
  icon: typeof GitPullRequest
  sourceFile: string
  commitRef: string
  prRef: string
  sourceDiff: string[]
  outputLines: string[]
}

const AI_CAPABILITIES: AICapability[] = [
  {
    id: 'pr-summary',
    title: 'AI PR Summaries',
    shortLabel: 'PR Summary',
    icon: GitPullRequest,
    sourceFile: 'src/middleware/verifyToken.ts',
    commitRef: '9f2a1d',
    prRef: 'PR #284',
    sourceDiff: [
      '+ export function verifySessionToken(req, res, next) {',
      '+   const header = req.headers.authorization;',
      '+   if (!header?.startsWith("Bearer ")) return res.status(401).end();',
      '-   // legacy inline session parser removed',
    ],
    outputLines: [
      'Summary: Extracts bearer verification into dedicated stateless middleware.',
      'Scope: 3 files modified across auth guards & API routes.',
      'Impact: Eliminates duplicated token parsing while preserving HTTP codes.',
    ],
  },
  {
    id: 'code-explain',
    title: 'Code Explanations',
    shortLabel: 'Code Explain',
    icon: Code2,
    sourceFile: 'src/services/webhookQueue.ts',
    commitRef: '4b8c0e',
    prRef: 'PR #283',
    sourceDiff: [
      '+ const dedupKey = `${event.deliveryId}:${event.repositoryId}`;',
      '+ if (await cache.exists(dedupKey)) return { skipped: true };',
      '+ await cache.set(dedupKey, "1", { ttlSeconds: 300 });',
    ],
    outputLines: [
      'Explanation: Prevents duplicate GitHub webhook ingestion during delivery retries.',
      'Mechanism: Keys deliveryId + repositoryId with a 300s idempotency window.',
      'Resilience: Graceful fallback keeps ingestion active on cache miss.',
    ],
  },
  {
    id: 'doc-gen',
    title: 'Documentation Generation',
    shortLabel: 'Docs Gen',
    icon: BookOpen,
    sourceFile: 'docs/REPO_ANALYSIS_API.md',
    commitRef: 'c81f9e',
    prRef: 'PR #281',
    sourceDiff: [
      'GET /api/repositories/:id/analysis',
      'POST /api/repositories/:id/sync',
      'Returns: healthBreakdown, prMergeRate, recentCommits',
    ],
    outputLines: [
      'Generated: Endpoint reference & response schema synchronized with code.',
      'Updated: Auth header specifications & repository analysis payloads.',
      'Status: Staged cleanly alongside your pull request.',
    ],
  },
  {
    id: 'health',
    title: 'Repository Health Recommendations',
    shortLabel: 'Repo Health',
    icon: HeartPulse,
    sourceFile: 'diagnostics // syncops-core',
    commitRef: '7a20d1',
    prRef: 'Health Scan',
    sourceDiff: [
      'Open PR age > 5d: 2 pull requests',
      'Stale issues: 4 unresolved > 30d',
      'Docs coverage: 2 new routes undocumented',
    ],
    outputLines: [
      'Recommendation 1: Prioritize review on PR #283 touching shared auth guard.',
      'Recommendation 2: Triage 2 high-priority bug reports before release cut.',
      'Recommendation 3: Sync generated API docs for newly added endpoints.',
    ],
  },
]

export default function AISection() {
  const [activeIdx, setActiveIdx] = useState(0)
  const [typedChars, setTypedChars] = useState(0)
  const reduced = usePrefersReducedMotion()

  const active = AI_CAPABILITIES[activeIdx]
  const fullOutput = active.outputLines.join('\n')

  useEffect(() => {
    if (reduced) {
      setTypedChars(fullOutput.length)
      return
    }
    setTypedChars(0)
    const interval = window.setInterval(() => {
      setTypedChars((prev) => {
        if (prev >= fullOutput.length) {
          window.clearInterval(interval)
          return prev
        }
        return prev + 3
      })
    }, 18)

    return () => window.clearInterval(interval)
  }, [activeIdx, fullOutput, reduced])

  const visibleText = fullOutput.slice(0, typedChars)

  return (
    <section
      id="ai-intelligence"
      className="relative z-10 py-28 sm:py-36 px-5 sm:px-8 lg:px-12 overflow-hidden"
    >
      <div className="sp-divider mb-20 sm:mb-24" />

      <div className="mx-auto max-w-7xl">
        <SectionHeader
          sceneCode="Scene 06"
          eyebrow="The Intelligence"
          title={
            <>
              Less Manual Work.{' '}
              <span className="sp-serif-em">More Engineering Intelligence.</span>
            </>
          }
          subtitle="Code files, commit deltas, and pull requests flow through an emerald analysis graph—producing structured PR summaries, clear explanations, documentation, and health recommendations."
        />

        {/* Trace Graph Header: Code -> Commits -> Pull Requests -> Insights */}
        <div className="mt-12 mx-auto max-w-4xl rounded-2xl sp-panel px-5 py-4 border border-[#00C997]/20 flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
          <div className="flex items-center gap-2 text-[#EBEBEB]/85">
            <FileCode2 className="w-4 h-4 text-[#00C997]" />
            <span>{active.sourceFile}</span>
          </div>
          <span className="text-[#00C997]/60">→</span>
          <div className="flex items-center gap-2 text-[#EBEBEB]/85">
            <GitCommit className="w-4 h-4 text-[#00C997]" />
            <span>{active.commitRef}</span>
          </div>
          <span className="text-[#00C997]/60">→</span>
          <div className="flex items-center gap-2 text-[#EBEBEB]/85">
            <GitPullRequest className="w-4 h-4 text-[#00C997]" />
            <span>{active.prRef}</span>
          </div>
          <span className="text-[#00C997]/60">→</span>
          <div className="flex items-center gap-2 text-[#00C997]">
            <Sparkles className="w-4 h-4" />
            <span>{active.shortLabel}</span>
          </div>
        </div>

        <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center sp-perspective">
          {/* Left: 4 Technical AI Capabilities */}
          <div className="lg:col-span-5 space-y-3.5">
            {AI_CAPABILITIES.map((cap, idx) => {
              const Icon = cap.icon
              const isSelected = idx === activeIdx
              return (
                <button
                  key={cap.id}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  className={`w-full text-left rounded-2xl p-5 border transition-all duration-300 ${
                    isSelected
                      ? 'sp-panel-elevated border-[#00C997]/50 translate-x-1'
                      : 'sp-panel border-white/[0.08] hover:border-[#00C997]/30'
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 transition-colors ${
                        isSelected
                          ? 'bg-[#00C997]/15 border-[#00C997]/45 text-[#00C997]'
                          : 'bg-white/[0.03] border-white/[0.08] text-[#EBEBEB]/70'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h3
                        className="text-base sm:text-lg font-medium text-[#EBEBEB] mb-1"
                        style={{ fontFamily: 'var(--font-tech)' }}
                      >
                        {cap.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-[#EBEBEB]/55 leading-relaxed">
                        {cap.id === 'pr-summary' &&
                          'Distill multi-file pull request diffs into structured review briefs.'}
                        {cap.id === 'code-explain' &&
                          'Clarify unfamiliar modules, edge cases, and architectural intent.'}
                        {cap.id === 'doc-gen' &&
                          'Keep technical documentation and API specs aligned with every merge.'}
                        {cap.id === 'health' &&
                          'Surface actionable repository health recommendations proactively.'}
                      </p>
                    </div>
                  </div>
                </button>
              )
            })}
          </div>

          {/* Right: Layered 3D Code Analysis Workbench */}
          <div className="lg:col-span-7 sp-perspective">
            <div className="relative space-y-4 sm:space-y-0 sm:min-h-[420px] flex flex-col justify-center">
              {/* Background Code Context Plane */}
              <motion.div
                key={`src-${active.id}`}
                initial={reduced ? { opacity: 1 } : { opacity: 0, y: -12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45 }}
                className="sp-panel rounded-2xl p-5 border-white/[0.08] sm:w-[88%] sm:mr-auto sm:-mb-6 relative z-10"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2 text-xs font-mono text-[#EBEBEB]/60">
                    <Terminal className="w-3.5 h-3.5 text-[#00C997]" />
                    <span>{active.sourceFile}</span>
                  </div>
                  <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#EBEBEB]/40">
                    Code Input
                  </span>
                </div>
                <pre className="font-mono text-[11px] sm:text-xs text-[#EBEBEB]/80 leading-relaxed overflow-x-auto">
                  {active.sourceDiff.join('\n')}
                </pre>
              </motion.div>

              {/* Foreground Elevated AI Output Plane */}
              <SpatialCard
                maxTilt={5}
                elevationZ={22}
                className="sp-panel-elevated rounded-2xl p-6 sm:w-[92%] sm:ml-auto relative z-20 border-[#00C997]/35"
              >
                <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/[0.08]">
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-[#00C997]/15 border border-[#00C997]/40 flex items-center justify-center text-[#00C997]">
                      <Sparkles className="w-3.5 h-3.5" />
                    </div>
                    <span className="sp-tech-label text-[11px] font-semibold text-[#00C997]">
                      SyncOps Analysis · {active.shortLabel}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-[#EBEBEB]/45">
                    Illustrative Synthesis
                  </span>
                </div>

                <div className="min-h-[120px] font-mono text-xs sm:text-[13px] text-[#EBEBEB] leading-7 whitespace-pre-line">
                  {visibleText}
                  {!reduced && typedChars < fullOutput.length && (
                    <span className="inline-block w-2 h-4 bg-[#00C997] ml-1 align-middle sp-caret" />
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#EBEBEB]/45">
                  <span>Connected to commit {active.commitRef} · {active.prRef}</span>
                  <span className="text-[#00C997]">Human-in-the-loop</span>
                </div>
              </SpatialCard>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
