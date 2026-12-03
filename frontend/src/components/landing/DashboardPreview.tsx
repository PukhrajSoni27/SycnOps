import { useEffect, useRef, useState } from 'react'
import { motion, useScroll, useTransform } from 'framer-motion'
import {
  GitBranch,
  GitCommit,
  GitPullRequest,
  AlertCircle,
  Sparkles,
  Layers,
  Activity,
  ShieldCheck,
  BarChart3,
  CheckCircle2,
  Clock,
} from 'lucide-react'
import {
  SectionHeader,
  useIsCompactDevice,
  usePrefersReducedMotion,
} from './SpatialPrimitives'
import { fetchDashboard, fetchRepositories } from '@/services/api'

type CockpitTab = 'overview' | 'prs' | 'issues' | 'pipeline' | 'analytics'

interface LiveSummary {
  isLive: boolean
  repoCount: number
  openPRs: number
  openIssues: number
  velocityScore: string
  commits: Array<{ id: string; message: string; author: string; time: string; repo?: string }>
  repoNames: string[]
}

const ILLUSTRATIVE_SUMMARY: LiveSummary = {
  isLive: false,
  repoCount: 4,
  openPRs: 3,
  openIssues: 5,
  velocityScore: '88/100',
  commits: [
    { id: '9f2a1d', message: 'feat(topology): stream incremental AST edges', author: 'syncops-bot', time: 'Illustrative', repo: 'syncops/core' },
    { id: '4b8c0e', message: 'fix(auth): enforce stateless JWT guard', author: 'eng-team', time: 'Illustrative', repo: 'syncops/api' },
    { id: 'c81f9e', message: 'docs(pipeline): sync release specification', author: 'syncops-ai', time: 'Illustrative', repo: 'syncops/docs' },
  ],
  repoNames: ['syncops/core', 'syncops/api', 'syncops/web-studio'],
}

const SIDEBAR_MODULES = [
  { label: 'Dashboard', tab: 'overview' as CockpitTab },
  { label: 'Repositories', tab: 'overview' as CockpitTab },
  { label: 'Pull Requests', tab: 'prs' as CockpitTab },
  { label: 'Issues', tab: 'issues' as CockpitTab },
  { label: 'Analytics', tab: 'analytics' as CockpitTab },
  { label: 'Pipeline', tab: 'pipeline' as CockpitTab },
  { label: 'Code Quality', tab: 'pipeline' as CockpitTab },
]

export default function DashboardPreview() {
  const [tab, setTab] = useState<CockpitTab>('overview')
  const [summary, setSummary] = useState<LiveSummary>(ILLUSTRATIVE_SUMMARY)
  const containerRef = useRef<HTMLDivElement>(null)
  const reduced = usePrefersReducedMotion()
  const compact = useIsCompactDevice()

  // Only fetch real application data when an authenticated session already exists
  useEffect(() => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('sycnops_token') : null
    if (!token) return

    let cancelled = false
    Promise.allSettled([fetchRepositories(), fetchDashboard()]).then(
      ([reposRes, dashRes]) => {
        if (cancelled) return
        if (
          reposRes.status === 'fulfilled' &&
          dashRes.status === 'fulfilled' &&
          Array.isArray(reposRes.value) &&
          reposRes.value.length > 0
        ) {
          const repos = reposRes.value
          const dash = dashRes.value
          setSummary({
            isLive: true,
            repoCount: repos.length,
            openPRs: dash?.openPullRequests ?? dash?.stats?.openPRs ?? 0,
            openIssues: dash?.openIssues ?? dash?.stats?.openIssues ?? 0,
            velocityScore: dash?.velocityScore ? `${dash.velocityScore}/100` : 'Active',
            commits: Array.isArray(dash?.recentCommits) && dash.recentCommits.length > 0
              ? dash.recentCommits.slice(0, 3)
              : ILLUSTRATIVE_SUMMARY.commits,
            repoNames: repos.slice(0, 3).map((r) => r.fullName || r.name),
          })
        }
      }
    )

    return () => {
      cancelled = true
    }
  }, [])

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start end', 'center center'],
  })

  const tiltX = useTransform(scrollYProgress, [0, 1], [16, 0])
  const tiltY = useTransform(scrollYProgress, [0, 1], [-5, 0])
  const scale = useTransform(scrollYProgress, [0, 1], [0.91, 1])

  return (
    <section
      id="dashboard-preview"
      ref={containerRef}
      className="relative z-10 py-28 sm:py-36 px-5 sm:px-8 lg:px-12 overflow-hidden"
    >
      <div className="sp-divider mb-20 sm:mb-24" />

      <div className="mx-auto max-w-7xl">
        <SectionHeader
          sceneCode="Scene 05"
          eyebrow="The Control Center"
          title={
            <>
              Designed Like Your{' '}
              <span className="sp-serif-em">Engineering Cockpit.</span>
            </>
          }
          subtitle="Repository overview, pull request queues, commit streams, issue triage, pipeline monitoring, code quality, and velocity analytics—unified in one matte-black command surface."
        />

        {/* 3D Perspective Dashboard Reveal */}
        <div className="mt-14 sm:mt-16 sp-perspective relative">
          <motion.div
            style={
              reduced || compact
                ? undefined
                : {
                    rotateX: tiltX,
                    rotateY: tiltY,
                    scale,
                    transformStyle: 'preserve-3d',
                  }
            }
            className="relative mx-auto max-w-6xl"
          >
            <div className="sp-panel-elevated rounded-3xl overflow-hidden border border-[#00C997]/25 shadow-[0_40px_110px_-24px_rgba(0,0,0,0.96)]">
              {/* Top Chrome Bar */}
              <div className="flex flex-wrap items-center justify-between gap-4 px-5 sm:px-7 py-4 bg-[#050505]/95 border-b border-white/[0.08]">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
                    <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#00C997]/80" />
                  </div>
                  <div className="h-4 w-px bg-white/10" />
                  <span className="text-xs font-mono text-[#EBEBEB]/55">
                    syncops // cockpit
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-[0.14em] border ${
                      summary.isLive
                        ? 'bg-[#00C997]/15 border-[#00C997]/40 text-[#00C997]'
                        : 'bg-white/[0.04] border-white/[0.1] text-[#EBEBEB]/60'
                    }`}
                  >
                    {summary.isLive ? 'Live Workspace Data' : 'Illustrative Preview'}
                  </span>
                </div>

                {/* Interactive View Switcher */}
                <div
                  role="tablist"
                  aria-label="Control center views"
                  className="flex flex-wrap items-center gap-1 bg-white/[0.02] p-1 rounded-xl border border-white/[0.07]"
                >
                  {(
                    [
                      { id: 'overview', label: 'Overview' },
                      { id: 'prs', label: 'Pull Requests' },
                      { id: 'issues', label: 'Issues & Commits' },
                      { id: 'pipeline', label: 'Pipeline & Quality' },
                      { id: 'analytics', label: 'Analytics' },
                    ] as const
                  ).map((item) => {
                    const active = tab === item.id
                    return (
                      <button
                        key={item.id}
                        role="tab"
                        aria-selected={active}
                        type="button"
                        onClick={() => setTab(item.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                          active
                            ? 'bg-[#00C997]/15 text-[#00C997] border border-[#00C997]/40'
                            : 'text-[#EBEBEB]/55 hover:text-[#EBEBEB] border border-transparent'
                        }`}
                      >
                        {item.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Authentic Dashboard Body matching MainLayout + Dashboard.tsx */}
              <div className="bg-[#050505] grid grid-cols-1 lg:grid-cols-12">
                {/* Simulated Sidebar matching MainLayout.tsx */}
                <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-white/[0.08] bg-white/[0.015] p-5 flex flex-col justify-between gap-6">
                  <div>
                    <div className="flex items-center gap-2.5 mb-6 px-2">
                      <span className="w-6 h-6 rounded-md bg-[#EBEBEB] text-[#050505] flex items-center justify-center text-xs font-bold">
                        S
                      </span>
                      <span
                        className="text-lg text-[#EBEBEB]"
                        style={{ fontFamily: 'var(--font-serif)' }}
                      >
                        SyncOps<span className="text-[#00C997]">.</span>
                      </span>
                    </div>

                    <div className="space-y-1">
                      {SIDEBAR_MODULES.map((nav) => {
                        const isActive =
                          (nav.label === 'Dashboard' && tab === 'overview') ||
                          (nav.label === 'Pull Requests' && tab === 'prs') ||
                          (nav.label === 'Issues' && tab === 'issues') ||
                          (nav.label === 'Analytics' && tab === 'analytics') ||
                          (nav.label === 'Pipeline' && tab === 'pipeline')
                        return (
                          <button
                            key={nav.label}
                            type="button"
                            onClick={() => setTab(nav.tab)}
                            className={`w-full text-left px-3 py-2 text-xs transition-colors border-l-2 ${
                              isActive
                                ? 'border-[#00C997] text-[#00C997] bg-[#00C997]/[0.06]'
                                : 'border-transparent text-[#EBEBEB]/55 hover:text-[#EBEBEB] hover:bg-white/[0.02]'
                            }`}
                          >
                            {nav.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#080808] border border-white/[0.07] p-3.5">
                    <div className="flex items-center gap-2 text-xs text-[#EBEBEB] font-medium mb-1">
                      <GitBranch className="w-3.5 h-3.5 text-[#00C997]" />
                      <span>Active Context</span>
                    </div>
                    <p className="text-[11px] font-mono text-[#EBEBEB]/45 leading-relaxed">
                      {summary.isLive
                        ? `Connected to ${summary.repoCount} repositories.`
                        : 'Sample preview mode. Sign in to connect your live GitHub repositories.'}
                    </p>
                  </div>
                </aside>

                {/* Main Cockpit Content matching Dashboard.tsx */}
                <div className="lg:col-span-9 p-5 sm:p-7 space-y-6">
                  {/* Cockpit Header */}
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <span className="sp-tech-label text-[10px] font-semibold text-[#00C997]">
                        ENGINEERING COCKPIT
                      </span>
                      <h3
                        className="text-3xl font-light text-[#EBEBEB] mt-1"
                        style={{ fontFamily: 'var(--font-serif)' }}
                      >
                        Dashboard
                      </h3>
                    </div>
                    <div className="flex flex-wrap gap-2 font-mono text-[11px]">
                      {summary.repoNames.map((name) => (
                        <span
                          key={name}
                          className="px-2.5 py-1 rounded-lg bg-[#080808] border border-white/[0.08] text-[#EBEBEB]/70"
                        >
                          {name}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* 4 Key Metric Cards matching Dashboard.tsx */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                    {[
                      {
                        label: 'Repositories',
                        value: String(summary.repoCount),
                        sub: summary.isLive ? 'Live GitHub Sync' : 'Preview Repos',
                        icon: Layers,
                      },
                      {
                        label: 'Active PRs',
                        value: String(summary.openPRs),
                        sub: 'Review queue',
                        icon: GitPullRequest,
                      },
                      {
                        label: 'Open Issues',
                        value: String(summary.openIssues),
                        sub: 'Priority tracked',
                        icon: AlertCircle,
                      },
                      {
                        label: 'Velocity Score',
                        value: summary.velocityScore,
                        sub: 'Cadence index',
                        icon: Sparkles,
                      },
                    ].map((card) => {
                      const Icon = card.icon
                      return (
                        <div
                          key={card.label}
                          className="rounded-2xl bg-white/[0.02] border border-white/[0.08] hover:border-[#00C997]/35 transition-colors p-4"
                        >
                          <div className="flex items-center justify-between mb-2.5">
                            <span className="sp-tech-label text-[9px] text-[#EBEBEB]/50">
                              {card.label}
                            </span>
                            <Icon className="w-3.5 h-3.5 text-[#00C997]" />
                          </div>
                          <div
                            className="text-2xl sm:text-3xl font-light text-[#EBEBEB] leading-none"
                            style={{ fontFamily: 'var(--font-serif)' }}
                          >
                            {card.value}
                          </div>
                          <div className="text-[11px] font-mono text-[#00C997]/85 mt-2">
                            {card.sub}
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  {/* Dynamic Tab Content */}
                  {tab === 'overview' && (
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                      {/* Recent Commits */}
                      <div className="md:col-span-7 rounded-2xl bg-white/[0.02] border border-white/[0.08] overflow-hidden">
                        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <GitCommit className="w-4 h-4 text-[#00C997]" />
                            <span
                              className="text-base text-[#EBEBEB]"
                              style={{ fontFamily: 'var(--font-serif)' }}
                            >
                              Recent Commits
                            </span>
                          </div>
                          <span className="sp-tech-label text-[9px] text-[#EBEBEB]/45">
                            {summary.isLive ? 'LIVE GITHUB' : 'PREVIEW'}
                          </span>
                        </div>
                        <div className="divide-y divide-white/[0.05]">
                          {summary.commits.map((c, idx) => (
                            <div
                              key={c.id + idx}
                              className="px-5 py-3.5 flex items-center gap-3"
                            >
                              <span className="font-mono text-[11px] text-[#00C997] bg-[#00C997]/10 border border-[#00C997]/25 px-2 py-0.5 rounded">
                                {c.id}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="text-xs text-[#EBEBEB] truncate">
                                  {c.message}
                                </div>
                                <div className="text-[11px] font-mono text-[#EBEBEB]/40 mt-0.5">
                                  @{c.author} · {c.time}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Open Pull Requests */}
                      <div className="md:col-span-5 rounded-2xl bg-white/[0.02] border border-white/[0.08] overflow-hidden">
                        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <GitPullRequest className="w-4 h-4 text-[#00C997]" />
                            <span
                              className="text-base text-[#EBEBEB]"
                              style={{ fontFamily: 'var(--font-serif)' }}
                            >
                              Open Pull Requests
                            </span>
                          </div>
                        </div>
                        <div className="p-4 space-y-2.5 text-xs">
                          {[
                            { title: 'feat(ast): incremental topology stream', status: 'Checks Passed' },
                            { title: 'fix(webhooks): deduplicate delivery queue', status: 'In Review' },
                            { title: 'docs(api): sync endpoint reference', status: 'Merged' },
                          ].map((pr) => (
                            <div
                              key={pr.title}
                              className="rounded-xl bg-[#080808] border border-white/[0.07] p-3 flex items-center justify-between gap-2"
                            >
                              <span className="text-[#EBEBEB]/85 truncate">{pr.title}</span>
                              <span className="shrink-0 font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#00C997]/10 border border-[#00C997]/30 text-[#00C997]">
                                {pr.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {tab === 'prs' && (
                    <div className="rounded-2xl bg-white/[0.02] border border-white/[0.08] p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <h4
                          className="text-lg text-[#EBEBEB]"
                          style={{ fontFamily: 'var(--font-serif)' }}
                        >
                          Pull Request Activity Queue
                        </h4>
                        <span className="text-xs font-mono text-[#00C997]">
                          AI Summaries Attached
                        </span>
                      </div>
                      {[
                        { id: '#284', title: 'feat(pipeline): stream AST topology updates', branch: 'feat/ast-stream → main', state: 'Checks Passed', icon: CheckCircle2 },
                        { id: '#283', title: 'refactor(webhooks): deduplicate GitHub delivery events', branch: 'fix/webhook-dedup → main', state: 'In Review', icon: Clock },
                        { id: '#281', title: 'docs(api): update repository analysis endpoints', branch: 'docs/repo-api → main', state: 'Merged', icon: GitPullRequest },
                      ].map((pr) => {
                        const Icon = pr.icon
                        return (
                          <div
                            key={pr.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#080808] border border-white/[0.07] px-4 py-3"
                          >
                            <div>
                              <div className="text-xs font-mono text-[#00C997]">
                                {pr.id} · {pr.branch}
                              </div>
                              <div className="text-sm text-[#EBEBEB] mt-0.5">{pr.title}</div>
                            </div>
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono bg-[#00C997]/10 text-[#00C997] border border-[#00C997]/30">
                              <Icon className="w-3.5 h-3.5" />
                              {pr.state}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {tab === 'issues' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div className="rounded-2xl bg-white/[0.02] border border-white/[0.08] p-5 space-y-2.5">
                        <h4
                          className="text-lg text-[#EBEBEB] mb-2"
                          style={{ fontFamily: 'var(--font-serif)' }}
                        >
                          Issue Triage Queue
                        </h4>
                        {[
                          { id: '#119', title: 'Guard webhook retry burst under concurrent pushes', priority: 'High' },
                          { id: '#114', title: 'Export dependency graph snapshot as JSON', priority: 'Medium' },
                          { id: '#108', title: 'Add keyboard shortcut for repository switcher', priority: 'Low' },
                        ].map((issue) => (
                          <div
                            key={issue.id}
                            className="rounded-xl bg-[#080808] border border-white/[0.07] px-4 py-3 flex items-center justify-between gap-3 text-xs"
                          >
                            <span className="text-[#EBEBEB]/85 truncate">
                              <span className="font-mono text-[#00C997] mr-2">{issue.id}</span>
                              {issue.title}
                            </span>
                            <span className="font-mono text-[10px] px-2 py-0.5 rounded-full border border-white/10 text-[#EBEBEB]/70 shrink-0">
                              {issue.priority}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="rounded-2xl bg-white/[0.02] border border-white/[0.08] p-5 space-y-2.5">
                        <h4
                          className="text-lg text-[#EBEBEB] mb-2"
                          style={{ fontFamily: 'var(--font-serif)' }}
                        >
                          Commit History Stream
                        </h4>
                        {summary.commits.map((c, idx) => (
                          <div
                            key={c.id + idx}
                            className="rounded-xl bg-[#080808] border border-white/[0.07] px-4 py-3 flex items-center justify-between gap-3 font-mono text-xs"
                          >
                            <span className="text-[#EBEBEB]/80 truncate">{c.message}</span>
                            <span className="text-[#00C997] shrink-0">{c.id}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {tab === 'pipeline' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div className="rounded-2xl bg-white/[0.02] border border-white/[0.08] p-5 space-y-3">
                        <div className="flex items-center gap-2 text-[#00C997] text-xs font-mono">
                          <Activity className="w-4 h-4" />
                          <span>Pipeline Monitoring</span>
                        </div>
                        {[
                          { stage: 'Clone & AST Index', status: 'Completed', dur: '1.8s' },
                          { stage: 'Dependency & Topology Scan', status: 'Completed', dur: '2.4s' },
                          { stage: 'AI Summary & Quality Audit', status: 'Completed', dur: '3.1s' },
                        ].map((s) => (
                          <div
                            key={s.stage}
                            className="rounded-xl bg-[#080808] border border-white/[0.07] px-4 py-2.5 flex items-center justify-between font-mono text-xs"
                          >
                            <span className="text-[#EBEBEB]">{s.stage}</span>
                            <span className="text-[#00C997]">
                              {s.status} · {s.dur}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="rounded-2xl bg-white/[0.02] border border-white/[0.08] p-5 space-y-3">
                        <div className="flex items-center gap-2 text-[#00C997] text-xs font-mono">
                          <ShieldCheck className="w-4 h-4" />
                          <span>Code Quality Posture (Illustrative)</span>
                        </div>
                        {[
                          { label: 'Architecture Maintainability', pct: 92 },
                          { label: 'Static Security Checks', pct: 97 },
                          { label: 'Documentation Coverage', pct: 85 },
                        ].map((q) => (
                          <div key={q.label} className="space-y-1">
                            <div className="flex justify-between font-mono text-xs text-[#EBEBEB]/75">
                              <span>{q.label}</span>
                              <span className="text-[#00C997]">{q.pct}%</span>
                            </div>
                            <div className="h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#00C997]"
                                style={{ width: `${q.pct}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {tab === 'analytics' && (
                    <div className="rounded-2xl bg-white/[0.02] border border-white/[0.08] p-5 space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <BarChart3 className="w-4 h-4 text-[#00C997]" />
                          <h4
                            className="text-lg text-[#EBEBEB]"
                            style={{ fontFamily: 'var(--font-serif)' }}
                          >
                            Engineering Velocity &amp; Commit Cadence
                          </h4>
                        </div>
                        <span className="text-[11px] font-mono text-[#EBEBEB]/50">
                          Illustrative Trend
                        </span>
                      </div>
                      <div className="h-36 flex items-end gap-2 pt-4">
                        {[36, 52, 44, 68, 72, 58, 86, 64, 92, 74, 84, 94].map(
                          (val, idx) => (
                            <div
                              key={idx}
                              className="flex-1 h-full flex items-end"
                            >
                              <div
                                style={{ height: `${val}%` }}
                                className={`w-full rounded-t-md ${
                                  idx > 8
                                    ? 'bg-gradient-to-t from-[#059669]/45 to-[#00C997]'
                                    : 'bg-white/[0.12]'
                                }`}
                              />
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  )
}
