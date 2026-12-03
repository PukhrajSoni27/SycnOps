import { useEffect, useState } from 'react'

export interface JourneyChapter {
  id: string
  code: string
  label: string
}

export const JOURNEY_CHAPTERS: JourneyChapter[] = [
  { id: 'hero', code: '01', label: 'Digital Void' },
  { id: 'problems', code: '02', label: 'Fragmented' },
  { id: 'solution', code: '03', label: 'Connected' },
  { id: 'features', code: '04', label: 'The Engine' },
  { id: 'dashboard-preview', code: '05', label: 'Cockpit' },
  { id: 'ai-intelligence', code: '06', label: 'Intelligence' },
  { id: 'take-control', code: '07', label: 'Take Control' },
]

interface JourneyProgressProps {
  onNavigateAnchor: (id: string) => void
}

export default function JourneyProgress({ onNavigateAnchor }: JourneyProgressProps) {
  const [activeId, setActiveId] = useState<string>('hero')
  const [progressPct, setProgressPct] = useState<number>(0)

  useEffect(() => {
    const onScroll = () => {
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      )
      setProgressPct(
        Math.min(100, Math.max(0, (window.scrollY / maxScroll) * 100))
      )
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id)
          }
        }
      },
      { rootMargin: '-40% 0px -45% 0px', threshold: 0.05 }
    )

    JOURNEY_CHAPTERS.forEach((c) => {
      const el = document.getElementById(c.id)
      if (el) observer.observe(el)
    })

    return () => observer.disconnect()
  }, [])

  return (
    <aside
      aria-label="Storyline Progress"
      className="hidden xl:flex fixed right-4 top-1/2 -translate-y-1/2 z-40 flex-col items-end pointer-events-auto"
    >
      <div className="sp-panel rounded-full px-2.5 py-3.5 border border-white/[0.08] flex flex-col items-center gap-3">
        <span className="font-mono text-[9px] font-semibold text-[#00C997] tabular-nums">
          {Math.round(progressPct)}%
        </span>

        <div className="w-[2px] h-8 bg-white/10 rounded-full overflow-hidden">
          <div
            className="w-full bg-[#00C997] transition-all duration-150"
            style={{ height: `${progressPct}%` }}
          />
        </div>

        <div className="flex flex-col items-center gap-2.5">
          {JOURNEY_CHAPTERS.map((chapter) => {
            const isActive = activeId === chapter.id
            return (
              <button
                key={chapter.id}
                type="button"
                onClick={() => onNavigateAnchor(chapter.id)}
                className="group relative flex items-center justify-center w-4 h-4 focus:outline-none"
                aria-label={`Jump to Scene ${chapter.code}: ${chapter.label}`}
              >
                <span
                  className="pointer-events-none absolute right-7 whitespace-nowrap rounded-lg bg-[#080808]/95 border border-white/[0.1] px-2.5 py-1 text-[10px] font-mono tracking-[0.12em] uppercase text-[#EBEBEB] opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200 shadow-lg"
                >
                  {chapter.code} · {chapter.label}
                </span>
                <span
                  className={`block rounded-full transition-all duration-300 ${
                    isActive
                      ? 'w-2.5 h-2.5 bg-[#00C997] shadow-[0_0_10px_#00C997]'
                      : 'w-1.5 h-1.5 bg-white/25 group-hover:bg-[#00C997]/75'
                  }`}
                />
              </button>
            )
          })}
        </div>
      </div>
    </aside>
  )
}
