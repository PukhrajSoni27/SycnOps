import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Github,
  FolderTree,
  GitPullRequest,
  Workflow,
  Network,
  ShieldCheck,
  Sparkles,
  BarChart3,
  RefreshCw,
  CheckCircle2,
  Clock,
  GitMerge,
  Play,
} from 'lucide-react'
import {
  SectionHeader,
  SpatialCard,
  usePrefersReducedMotion,
} from './SpatialPrimitives'

type FeatureId =
  | 'github'
  | 'repo-intel'
  | 'pr-mgmt'
  | 'code-flow'
  | 'file-topology'
  | 'code-quality'
  | 'ai-insights'
  | 'analytics'

interface FeatureSpec {
  id: FeatureId
  num: string
  title: string
  badge: string
  desc: string
  icon: typeof Github
}

const FEATURES: FeatureSpec[] = [
  {
    id: 'github',
    num: '01',
    title: 'GitHub Integration',
    badge: 'Foundation',
    desc: 'Connect public or private repositories via OAuth and real-time webhooks with continuous metadata synchronization.',
    icon: Github,
  },
  {
    id: 'repo-intel',
    num: '02',
    title: 'Repository Intelligence',
    badge: 'Structure',
    desc: 'Inspect language composition, module boundaries, branch health, and codebase structure in one spatial index.',
    icon: FolderTree,
  },
  {
    id: 'pr-mgmt',
    num: '03',
    title: 'Pull Request Management',
    badge: 'Reviews',
    desc: 'Track open, in-review, and merged pull requests with automated readiness signals and diff summaries.',
    icon: GitPullRequest,
  },
  {
    id: 'code-flow',
    num: '04',
    title: 'Code Flow',
    badge: 'Execution',
    desc: 'Trace request lifecycles, AST call paths, and automated pipeline transitions across your architecture.',
    icon: Workflow,
  },
  {
    id: 'file-topology',
    num: '05',
    title: 'File Topology',
    badge: '3D Graph',
    desc: 'Explore interactive file-to-file dependency graphs to understand blast radius before merging changes.',
    icon: Network,
  },
  {
    id: 'code-quality',
    num: '06',
    title: 'Code Quality',
    badge: 'Diagnostics',
    desc: 'Monitor maintainability signals, complexity hotspots, and security scan posture across repositories.',
    icon: ShieldCheck,
  },
  {
    id: 'ai-insights',
    num: '07',
    title: 'AI-Powered Insights',
    badge: 'Intelligence',
    desc: 'Generate concise PR summaries, architectural code explanations, and repository health recommendations.',
    icon: Sparkles,
  },
  {
    id: 'analytics',
    num: '08',
    title: 'Engineering Analytics',
    badge: 'Telemetry',
    desc: 'Visualize commit cadence, pull request throughput, and issue resolution velocity over time.',
    icon: BarChart3,
  },
]

function FeatureInteractiveStage({ activeId }: { activeId: FeatureId }) {
  const [syncPulse, setSyncPulse] = useState(0)
  const [selectedFolder, setSelectedFolder] = useState<'frontend' | 'backend' | 'services'>('frontend')
  const [prStage, setPrStage] = useState<'open' | 'checks' | 'merged'>('checks')
  const [flowStep, setFlowStep] = useState(2)
  const [activeFileNode, setActiveFileNode] = useState<string>('Dashboard.tsx')
  const [aiMode, setAiMode] = useState<'summary' | 'explain'>('summary')
  const [range, setRange] = useState<'7d' | '14d'>('14d')

  switch (activeId) {
    case 'github':
      return (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-mono text-[#EBEBEB]/60">
              Interactive Webhook &amp; OAuth Sync
            </span>
            <button
              type="button"
              onClick={() => setSyncPulse((n) => n + 1)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#00C997]/15 border border-[#00C997]/40 text-xs font-mono text-[#00C997] hover:bg-[#00C997]/25 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Simulate Sync ({syncPulse})
            </button>
          </div>

          <div className="rounded-2xl bg-[#050505]/90 border border-white/[0.08] p-5 flex flex-col sm:flex-row items-center justify-between gap-4 font-mono text-xs">
            <div className="px-4 py-3 rounded-xl bg-white/[0.03] border border-white/[0.1] flex items-center gap-2.5 text-[#EBEBEB]">
              <Github className="w-4 h-4 text-[#EBEBEB]" />
              <span>GitHub OAuth</span>
            </div>
            <div className="flex-1 w-full sm:w-auto h-[2px] bg-white/10 relative overflow-hidden rounded-full">
              <motion.div
                key={syncPulse}
                initial={{ x: '-100%' }}
                animate={{ x: '100%' }}
                transition={{ duration: 1.1, ease: 'easeInOut' }}
                className="w-1/2 h-full bg-gradient-to-r from-transparent via-[#00C997] to-transparent"
              />
            </div>
            <div className="px-4 py-3 rounded-xl bg-[#00C997]/10 border border-[#00C997]/35 text-[#00C997]">
              SyncOps Core · Live
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-[11px]">
            {[
              { repo: 'syncops/core-api', branch: 'main', state: 'Webhook Active' },
              { repo: 'syncops/web-studio', branch: 'main', state: 'AST Indexed' },
              { repo: 'syncops/workers', branch: 'release/v2', state: 'Synced' },
            ].map((r) => (
              <div
                key={r.repo}
                className="rounded-xl bg-[#080808] border border-white/[0.07] p-3.5"
              >
                <div className="text-[#EBEBEB] truncate">{r.repo}</div>
                <div className="text-[#EBEBEB]/40 mt-1">branch: {r.branch}</div>
                <div className="text-[#00C997] mt-2 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#00C997]" />
                  {r.state}
                </div>
              </div>
            ))}
          </div>
        </div>
      )

    case 'repo-intel': {
      const folderDetails = {
        frontend: { files: '42 TSX/TS modules', lang: 'TypeScript · 68%', note: 'React + Three.js spatial views & dashboard routes' },
        backend: { files: '31 Python/Node handlers', lang: 'Python / FastAPI · 24%', note: 'Webhook ingestion, repo indexer & AI analysis services' },
        services: { files: '14 shared utilities', lang: 'Config & Schemas · 8%', note: 'AST graph builders, auth guards & telemetry queues' },
      }[selectedFolder]

      return (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(['frontend', 'backend', 'services'] as const).map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => setSelectedFolder(dir)}
                className={`px-3.5 py-1.5 rounded-lg font-mono text-xs border transition-colors ${
                  selectedFolder === dir
                    ? 'bg-[#00C997]/15 border-[#00C997]/45 text-[#00C997]'
                    : 'bg-[#080808] border-white/[0.08] text-[#EBEBEB]/60 hover:text-[#EBEBEB]'
                }`}
              >
                /{dir}
              </button>
            ))}
          </div>

          <div className="rounded-2xl bg-[#050505]/90 border border-white/[0.08] p-5 space-y-3 font-mono text-xs">
            <div className="flex items-center justify-between text-[#00C997]">
              <span>Directory Insight · /{selectedFolder}</span>
              <span>Illustrative Structure</span>
            </div>
            <div className="text-sm text-[#EBEBEB]">{folderDetails.files}</div>
            <div className="text-[#EBEBEB]/60">{folderDetails.lang}</div>
            <div className="pt-2 border-t border-white/[0.06] text-[#EBEBEB]/50">
              {folderDetails.note}
            </div>
          </div>
        </div>
      )
    }

    case 'pr-mgmt':
      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'open', label: 'Open Review' },
                { id: 'checks', label: 'Checks Passing' },
                { id: 'merged', label: 'Merged' },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setPrStage(s.id)}
                className={`px-3 py-1.5 rounded-lg font-mono text-xs border transition-colors ${
                  prStage === s.id
                    ? 'bg-[#00C997]/15 border-[#00C997]/45 text-[#00C997]'
                    : 'bg-[#080808] border-white/[0.08] text-[#EBEBEB]/60 hover:text-[#EBEBEB]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="space-y-2.5 font-mono text-xs">
            <div className="rounded-xl bg-[#080808] border border-[#00C997]/35 p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-[#00C997]">PR #284 · feat/ast-topology</div>
                <div className="text-[#EBEBEB] text-sm mt-1">
                  Stream incremental file topology updates
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#00C997]/15 border border-[#00C997]/40 text-[#00C997]">
                {prStage === 'open' && <Clock className="w-3.5 h-3.5" />}
                {prStage === 'checks' && <CheckCircle2 className="w-3.5 h-3.5" />}
                {prStage === 'merged' && <GitMerge className="w-3.5 h-3.5" />}
                {prStage === 'open'
                  ? 'Awaiting Review'
                  : prStage === 'checks'
                    ? 'Checks Passed'
                    : 'Merged to main'}
              </span>
            </div>
            <div className="rounded-xl bg-[#050505] border border-white/[0.06] p-3.5 flex items-center justify-between text-[#EBEBEB]/55">
              <span>PR #283 · fix/webhook-idempotency</span>
              <span>AI Summary Ready</span>
            </div>
          </div>
        </div>
      )

    case 'code-flow': {
      const stages = ['Webhook Event', 'AST Parser', 'Call Graph', 'Insight Output']
      return (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-[#EBEBEB]/60">
              Click any execution stage to inspect flow
            </span>
            <button
              type="button"
              onClick={() => setFlowStep((s) => (s + 1) % stages.length)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#00C997]/15 border border-[#00C997]/35 text-xs font-mono text-[#00C997]"
            >
              <Play className="w-3 h-3" />
              Advance Flow
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {stages.map((label, idx) => {
              const active = idx === flowStep
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setFlowStep(idx)}
                  className={`rounded-xl p-3.5 text-left border font-mono text-xs transition-all ${
                    active
                      ? 'bg-[#00C997]/15 border-[#00C997]/50 text-[#EBEBEB] shadow-[0_0_20px_rgba(0,201,151,0.18)]'
                      : 'bg-[#080808] border-white/[0.07] text-[#EBEBEB]/50 hover:border-white/20'
                  }`}
                >
                  <div className="text-[10px] text-[#00C997] mb-1">0{idx + 1}</div>
                  <div>{label}</div>
                </button>
              )
            })}
          </div>
          <div className="rounded-xl bg-[#050505]/90 border border-white/[0.07] p-4 font-mono text-xs text-[#EBEBEB]/75">
            Active trace: <span className="text-[#00C997]">{stages[flowStep]}</span> — deterministic function-level flow telemetry mapped with zero manual instrumentation.
          </div>
        </div>
      )
    }

    case 'file-topology': {
      const nodes = [
        { id: 'App.tsx', x: 70, y: 80, deps: ['Dashboard.tsx', 'Landing.tsx'] },
        { id: 'Dashboard.tsx', x: 205, y: 45, deps: ['useApi.ts'] },
        { id: 'Landing.tsx', x: 205, y: 120, deps: ['SceneCanvas.tsx'] },
        { id: 'useApi.ts', x: 340, y: 45, deps: ['api.ts'] },
        { id: 'SceneCanvas.tsx', x: 340, y: 120, deps: [] },
        { id: 'api.ts', x: 455, y: 75, deps: [] },
      ]
      const edges: [string, string][] = [
        ['App.tsx', 'Dashboard.tsx'],
        ['App.tsx', 'Landing.tsx'],
        ['Dashboard.tsx', 'useApi.ts'],
        ['Landing.tsx', 'SceneCanvas.tsx'],
        ['useApi.ts', 'api.ts'],
      ]

      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs font-mono text-[#EBEBEB]/60">
            <span>Interactive 3D-Projected File Graph (click a node)</span>
            <span className="text-[#00C997]">{activeFileNode}</span>
          </div>
          <div className="rounded-2xl bg-[#050505]/95 border border-white/[0.08] p-3 overflow-hidden">
            <svg viewBox="0 0 520 165" className="w-full h-44">
              {edges.map(([from, to]) => {
                const a = nodes.find((n) => n.id === from)!
                const b = nodes.find((n) => n.id === to)!
                const highlighted = from === activeFileNode || to === activeFileNode
                return (
                  <line
                    key={`${from}-${to}`}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={highlighted ? '#00C997' : 'rgba(255,255,255,0.12)'}
                    strokeWidth={highlighted ? 2.2 : 1.1}
                    strokeDasharray={highlighted ? undefined : '4 4'}
                  />
                )
              })}
              {nodes.map((node) => {
                const isSelected = node.id === activeFileNode
                return (
                  <g
                    key={node.id}
                    onClick={() => setActiveFileNode(node.id)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={isSelected ? 11 : 8}
                      fill={isSelected ? '#00C997' : '#0b100e'}
                      stroke="#00C997"
                      strokeOpacity={isSelected ? 1 : 0.45}
                      strokeWidth={1.6}
                    />
                    <text
                      x={node.x}
                      y={node.y + 23}
                      textAnchor="middle"
                      fill={isSelected ? '#00C997' : '#EBEBEB'}
                      fillOpacity={isSelected ? 1 : 0.65}
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {node.id}
                    </text>
                  </g>
                )
              })}
            </svg>
          </div>
        </div>
      )
    }

    case 'code-quality':
      return (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-[#EBEBEB]/60">Static &amp; Structural Diagnostics</span>
            <span className="px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-[10px] text-[#EBEBEB]/50">
              Illustrative Preview
            </span>
          </div>
          <div className="space-y-3 font-mono text-xs">
            {[
              { label: 'Maintainability Index', pct: 91 },
              { label: 'Test & Route Coverage', pct: 84 },
              { label: 'Dependency Hygiene', pct: 96 },
            ].map((row) => (
              <div key={row.label} className="space-y-1.5">
                <div className="flex justify-between text-[#EBEBEB]/80">
                  <span>{row.label}</span>
                  <span className="text-[#00C997]">{row.pct}%</span>
                </div>
                <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#059669] to-[#00C997]"
                    style={{ width: `${row.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )

    case 'ai-insights':
      return (
        <div className="space-y-4">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setAiMode('summary')}
              className={`px-3 py-1.5 rounded-lg font-mono text-xs border transition-colors ${
                aiMode === 'summary'
                  ? 'bg-[#00C997]/15 border-[#00C997]/45 text-[#00C997]'
                  : 'bg-[#080808] border-white/[0.08] text-[#EBEBEB]/60'
              }`}
            >
              PR Summary
            </button>
            <button
              type="button"
              onClick={() => setAiMode('explain')}
              className={`px-3 py-1.5 rounded-lg font-mono text-xs border transition-colors ${
                aiMode === 'explain'
                  ? 'bg-[#00C997]/15 border-[#00C997]/45 text-[#00C997]'
                  : 'bg-[#080808] border-white/[0.08] text-[#EBEBEB]/60'
              }`}
            >
              Code Explanation
            </button>
          </div>
          <div className="rounded-2xl bg-[#050505]/95 border border-[#00C997]/25 p-4 font-mono text-xs text-[#EBEBEB]/85 leading-relaxed">
            {aiMode === 'summary' ? (
              <>
                <div className="text-[#00C997] mb-1.5">&gt; ai.summary(PR #284)</div>
                Refactors token verification into stateless middleware across 3 auth guards, eliminating duplicate header parsing while preserving existing HTTP status codes.
              </>
            ) : (
              <>
                <div className="text-[#00C997] mb-1.5">&gt; ai.explain(webhookQueue.ts)</div>
                Uses delivery-ID + repository-ID idempotency keys with a 300s TTL so GitHub retry bursts never trigger duplicate repository scans.
              </>
            )}
          </div>
        </div>
      )

    case 'analytics': {
      const bars =
        range === '7d'
          ? [42, 64, 58, 82, 74, 90, 86]
          : [34, 48, 40, 62, 54, 70, 66, 78, 60, 84, 76, 92, 85, 96]
      return (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-[#EBEBEB]/60">
              Commit &amp; PR Throughput (Illustrative)
            </span>
            <div className="flex gap-1.5 font-mono text-xs">
              {(['7d', '14d'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`px-2.5 py-1 rounded-md border ${
                    range === r
                      ? 'bg-[#00C997]/15 border-[#00C997]/45 text-[#00C997]'
                      : 'bg-[#080808] border-white/[0.08] text-[#EBEBEB]/50'
                  }`}
                >
                  {r.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          <div className="h-32 rounded-2xl bg-[#050505]/90 border border-white/[0.07] p-4 flex items-end gap-2">
            {bars.map((val, idx) => (
              <div
                key={idx}
                className="flex-1 h-full flex items-end"
              >
                <div
                  style={{ height: `${val}%` }}
                  className={`w-full rounded-t-sm transition-all duration-300 ${
                    idx >= bars.length - 3
                      ? 'bg-gradient-to-t from-[#059669]/50 to-[#00C997]'
                      : 'bg-white/[0.12]'
                  }`}
                />
              </div>
            ))}
          </div>
        </div>
      )
    }
  }
}

export default function FeaturesSection() {
  const [activeId, setActiveId] = useState<FeatureId>('github')
  const reduced = usePrefersReducedMotion()

  const activeFeature =
    FEATURES.find((f) => f.id === activeId) ?? FEATURES[0]
  const ActiveIcon = activeFeature.icon

  return (
    <section
      id="features"
      className="relative z-10 py-28 sm:py-36 px-5 sm:px-8 lg:px-12 overflow-hidden"
    >
      <div className="sp-divider mb-20 sm:mb-24" />

      <div className="mx-auto max-w-7xl">
        <SectionHeader
          sceneCode="Scene 04"
          eyebrow="The Engine"
          title={
            <>
              Eight Core Capabilities.{' '}
              <span className="sp-serif-em">One Spatial Engine.</span>
            </>
          }
          subtitle="Select or scroll through each engineering subsystem to inspect how SyncOps unifies repositories, code flow, file topology, and AI intelligence."
        />

        {/* 3D Floating Feature Exploration Stage */}
        <div className="mt-16 grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch sp-perspective">
          {/* Left: 8-Module Spatial Selector Rail */}
          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
            {FEATURES.map((feat) => {
              const Icon = feat.icon
              const isSelected = feat.id === activeId
              return (
                <button
                  key={feat.id}
                  type="button"
                  onClick={() => setActiveId(feat.id)}
                  className={`text-left rounded-2xl px-4 py-3.5 border transition-all duration-300 flex items-center justify-between gap-3 ${
                    isSelected
                      ? 'sp-panel-elevated border-[#00C997]/50 lg:translate-x-2'
                      : 'sp-panel border-white/[0.07] hover:border-[#00C997]/30'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`text-[10px] font-mono shrink-0 ${
                        isSelected ? 'text-[#00C997]' : 'text-[#EBEBEB]/35'
                      }`}
                    >
                      {feat.num}
                    </span>
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center border shrink-0 transition-colors ${
                        isSelected
                          ? 'bg-[#00C997]/15 border-[#00C997]/40 text-[#00C997]'
                          : 'bg-white/[0.03] border-white/[0.08] text-[#EBEBEB]/60'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <span
                      className={`text-sm font-medium truncate ${
                        isSelected ? 'text-[#EBEBEB]' : 'text-[#EBEBEB]/75'
                      }`}
                      style={{ fontFamily: 'var(--font-tech)' }}
                    >
                      {feat.title}
                    </span>
                  </div>

                  <span
                    className={`hidden sm:inline-block text-[10px] font-mono uppercase tracking-[0.14em] shrink-0 ${
                      isSelected ? 'text-[#00C997]' : 'text-[#EBEBEB]/35'
                    }`}
                  >
                    {feat.badge}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Right: Elevated 3D Interactive Stage */}
          <div className="lg:col-span-7 sp-perspective">
            <SpatialCard
              maxTilt={5}
              elevationZ={22}
              className="sp-panel-elevated rounded-3xl p-6 sm:p-8 h-full flex flex-col justify-between border-[#00C997]/25"
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeFeature.id}
                  initial={
                    reduced
                      ? { opacity: 1 }
                      : { opacity: 0, y: 14, rotateX: 4 }
                  }
                  animate={{ opacity: 1, y: 0, rotateX: 0 }}
                  exit={reduced ? { opacity: 1 } : { opacity: 0, y: -10 }}
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-white/[0.08]">
                    <div className="flex items-start gap-4">
                      <div className="w-12 h-12 rounded-2xl bg-[#00C997]/12 border border-[#00C997]/40 flex items-center justify-center text-[#00C997] shrink-0">
                        <ActiveIcon className="w-6 h-6" />
                      </div>
                      <div>
                        <div className="sp-tech-label text-[10px] text-[#00C997] mb-1">
                          Module {activeFeature.num} · {activeFeature.badge}
                        </div>
                        <h3 className="sp-serif-display text-2xl sm:text-3xl text-[#EBEBEB]">
                          {activeFeature.title}
                        </h3>
                      </div>
                    </div>
                  </div>

                  <p className="text-sm sm:text-base text-[#EBEBEB]/65 leading-relaxed">
                    {activeFeature.desc}
                  </p>

                  {/* Unique Interactive Module Visualization */}
                  <FeatureInteractiveStage activeId={activeFeature.id} />
                </motion.div>
              </AnimatePresence>

              <div className="mt-6 pt-4 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#EBEBEB]/40">
                <span>SYNCOPS SPATIAL ENGINE // MODULE {activeFeature.num} OF 08</span>
                <span className="text-[#00C997]">Interactive 3D Plane</span>
              </div>
            </SpatialCard>
          </div>
        </div>
      </div>
    </section>
  )
}
