import { useState, useEffect, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Workflow, ArrowDown, Activity, Code2,
  Copy, Check, Play, RefreshCw,
  Layers, AlertTriangle, FileCode2,
  Filter, AlertCircle, GitBranch
} from 'lucide-react'
import {
  useCodeFlowGraphQuery,
  useRescanCodeFlowMutation,
  useAnalyzeFileASTMutation
} from '@/hooks/useApi'
import { CodeFlowNode, fetchFileDetails } from '@/services/api'
import { useRepositoryContext } from '@/context/RepositoryContext'

export default function CodeFlow() {
  const { selectedRepo, selectedRepoId } = useRepositoryContext()
  const repoId = selectedRepoId || (selectedRepo?.id ? String(selectedRepo.id) : undefined)

  const [searchParams, setSearchParams] = useSearchParams()
  const initialOp = searchParams.get('op') || ''

  const [selectedOperationId, setSelectedOperationId] = useState(initialOp)
  const [activeTab, setActiveTab] = useState<'flowchart' | 'call-hierarchy' | 'ast-analyzer'>('flowchart')
  const [relationshipFilter, setRelationshipFilter] = useState<string>('all')
  const [copiedSnippet, setCopiedSnippet] = useState(false)

  // Live AST Analyzer State (loads real repository file or user-pasted code — never hardcoded demo)
  const [selectedAstFile, setSelectedAstFile] = useState<string>('')
  const [customCodeInput, setCustomCodeInput] = useState('')
  const [loadingFileCode, setLoadingFileCode] = useState(false)
  const [astAnalysisResult, setAstAnalysisResult] = useState<any>(null)

  const {
    data: graphData,
    isLoading: isGraphLoading,
    isError: isGraphError,
    error: graphError,
    refetch: refetchGraph
  } = useCodeFlowGraphQuery(repoId)

  const rescanMutation = useRescanCodeFlowMutation()
  const analyzeASTMutation = useAnalyzeFileASTMutation()

  const flows = useMemo(() => graphData?.flows || [], [graphData])
  const edges = useMemo(() => graphData?.edges || [], [graphData])
  const nodesMap = useMemo(() => {
    const map = new Map<string, any>()
    for (const n of graphData?.nodes || []) map.set(n.id, n)
    return map
  }, [graphData])
  const unresolvedList = useMemo(() => graphData?.unresolvedRelationships || [], [graphData])
  const parseErrors = useMemo(() => graphData?.parseErrors || [], [graphData])
  const unsupportedFiles = useMemo(() => graphData?.unsupportedFiles || [], [graphData])
  const parsedFiles = useMemo(() => graphData?.files || [], [graphData])

  // Reset operation, error & AST inspector state whenever active repository changes
  useEffect(() => {
    setSelectedOperationId('')
    setSelectedNode(null)
    setRelationshipFilter('all')
    setAstAnalysisResult(null)
    setSelectedAstFile('')
    setCustomCodeInput('')
    rescanMutation.reset()
    analyzeASTMutation.reset()
    if (searchParams.has('op')) {
      const next = new URLSearchParams(searchParams)
      next.delete('op')
      setSearchParams(next, { replace: true })
    }
  }, [repoId])

  // Select first real flow when graph loads
  useEffect(() => {
    if (flows.length > 0) {
      if (!selectedOperationId || !flows.some((op) => op.id === selectedOperationId)) {
        setSelectedOperationId(flows[0].id)
      }
    } else if (selectedOperationId) {
      setSelectedOperationId('')
    }
  }, [flows, selectedOperationId])

  const currentOperation = useMemo(() => {
    if (!repoId || flows.length === 0) return null
    return flows.find((op) => op.id === selectedOperationId) || flows[0]
  }, [repoId, flows, selectedOperationId])

  const steps: CodeFlowNode[] = useMemo(() => currentOperation?.nodes || [], [currentOperation])
  const [selectedNode, setSelectedNode] = useState<CodeFlowNode | null>(null)

  useEffect(() => {
    setSelectedNode(steps.length > 0 ? steps[0] : null)
  }, [steps])

  // Load real repository file into Live AST Analyzer
  const handleLoadRepoFile = async (relPath: string) => {
    setSelectedAstFile(relPath)
    if (!relPath || !repoId) return
    setLoadingFileCode(true)
    setAstAnalysisResult(null)
    try {
      const detail = await fetchFileDetails(relPath, repoId)
      const content = detail?.code || ''
      setCustomCodeInput(content)
      if (content) {
        const res = await analyzeASTMutation.mutateAsync({ code: content, filePath: relPath })
        setAstAnalysisResult(res)
      }
    } catch (err: any) {
      setAstAnalysisResult({ error: err.message || 'Failed to read file from repository.' })
    } finally {
      setLoadingFileCode(false)
    }
  }

  const handleCopySnippet = (snippet: string) => {
    navigator.clipboard.writeText(snippet)
    setCopiedSnippet(true)
    setTimeout(() => setCopiedSnippet(false), 2000)
  }

  const handleRunLiveASTAnalysis = async () => {
    if (!customCodeInput.trim()) return
    try {
      const result = await analyzeASTMutation.mutateAsync({
        code: customCodeInput,
        filePath: selectedAstFile || 'snippet.ts'
      })
      setAstAnalysisResult(result)
    } catch (err: any) {
      setAstAnalysisResult({ error: err?.message || 'Failed to parse code AST.' })
    }
  }

  const filteredEdges = useMemo(() => {
    if (relationshipFilter === 'all') return edges
    return edges.filter((e) => e.relationshipType === relationshipFilter)
  }, [edges, relationshipFilter])

  const relationshipTypes = useMemo(() => {
    return Array.from(new Set(edges.map((e) => e.relationshipType)))
  }, [edges])

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'frontend':
        return { bg: 'rgba(56,189,248,0.12)', text: '#38BDF8', border: 'rgba(56,189,248,0.3)' }
      case 'route':
      case 'controller':
        return { bg: 'rgba(168,85,247,0.12)', text: '#A855F7', border: 'rgba(168,85,247,0.3)' }
      case 'middleware':
        return { bg: 'rgba(245,158,11,0.12)', text: '#F59E0B', border: 'rgba(245,158,11,0.3)' }
      case 'service':
        return { bg: 'rgba(16,185,129,0.12)', text: '#10B981', border: 'rgba(16,185,129,0.3)' }
      case 'model':
      case 'database':
        return { bg: 'rgba(239,68,68,0.12)', text: '#EF4444', border: 'rgba(239,68,68,0.3)' }
      default:
        return { bg: 'rgba(232,210,181,0.12)', text: '#E8D2B5', border: 'rgba(232,210,181,0.3)' }
    }
  }

  const cardStyle: React.CSSProperties = {
    backgroundColor: 'var(--bg-card)',
    backdropFilter: 'blur(12px)',
    border: '1px solid var(--border)',
    borderRadius: '14px'
  }

  return (
    <div style={{ padding: '24px 32px 64px', maxWidth: '1440px', margin: '0 auto' }}>

      {/* ── Top Header & Operation Selector ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16, marginBottom: 24 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <Workflow size={16} color="#E8D2B5" />
            <span style={{ fontFamily: 'var(--font-tech)', fontSize: '10px', letterSpacing: '0.18em', color: '#E8D2B5', textTransform: 'uppercase' }}>
              STATIC AST CODE FLOW & RELATIONSHIP ANALYZER
            </span>
          </div>
          <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: '32px', fontWeight: 400, color: 'var(--text)', margin: 0, letterSpacing: '-0.02em' }}>
            Code Flow Execution Tracing
          </h1>
          <p style={{ fontFamily: 'var(--font-sans)', fontSize: '13px', color: 'var(--text-muted)', marginTop: 6, maxWidth: '720px' }}>
            Statically parsed relationships from the active repository&apos;s actual source files: imports, functions, call sites, routes, handlers, database operations, and unresolved references.
          </p>
        </div>

        {/* Operation Selector & Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <label style={{ display: 'block', fontFamily: 'var(--font-tech)', fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4 }}>
              Execution Path to Inspect
            </label>
            <select
              value={selectedOperationId}
              onChange={(e) => {
                setSelectedOperationId(e.target.value)
                setSearchParams({ op: e.target.value })
              }}
              disabled={!repoId || flows.length === 0}
              style={{
                padding: '9px 16px',
                borderRadius: '8px',
                background: '#141817',
                border: '1px solid rgba(232,210,181,0.3)',
                color: '#E8D2B5',
                fontFamily: 'var(--font-tech)',
                fontSize: '12px',
                fontWeight: 600,
                cursor: repoId && flows.length > 0 ? 'pointer' : 'not-allowed',
                boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
                maxWidth: 360
              }}
            >
              {flows.length > 0 ? (
                flows.map((op) => (
                  <option key={op.id} value={op.id}>
                    {op.title}
                  </option>
                ))
              ) : (
                <option value="">
                  {!repoId
                    ? 'No repository selected'
                    : isGraphLoading
                      ? 'Parsing repository source files...'
                      : 'No execution flows detected'}
                </option>
              )}
            </select>
          </div>

          {repoId && (
            <button
              onClick={() => rescanMutation.mutate(repoId)}
              disabled={rescanMutation.isPending || isGraphLoading}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 16px',
                borderRadius: '8px',
                background: 'rgba(16,185,129,0.1)',
                border: '1px solid rgba(16,185,129,0.3)',
                color: '#10B981',
                fontFamily: 'var(--font-tech)',
                fontSize: '12px',
                cursor: rescanMutation.isPending ? 'not-allowed' : 'pointer',
                marginTop: 18
              }}
            >
              <RefreshCw size={13} style={{ animation: rescanMutation.isPending ? 'spin 1s linear infinite' : 'none' }} />
              {rescanMutation.isPending ? 'Scanning...' : 'Re-scan AST'}
            </button>
          )}

          <Link
            to="/pipeline"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 16px',
              borderRadius: '8px',
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid var(--border)',
              color: 'var(--text)',
              fontFamily: 'var(--font-tech)',
              fontSize: '12px',
              textDecoration: 'none',
              marginTop: 18
            }}
          >
            <Activity size={13} color="#E8D2B5" /> Pipeline View
          </Link>
        </div>
      </div>

      {/* ── Real Repository Summary Bar ── */}
      {graphData && !isGraphError && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 20 }}>
          {[
            { label: 'Files Analyzed', val: graphData.summary.totalFilesAnalyzed, color: '#E8D2B5' },
            { label: 'Functions', val: graphData.summary.functionsCount, color: '#34d399' },
            { label: 'Routes', val: graphData.summary.routesCount, color: '#A855F7' },
            { label: 'Static Edges', val: graphData.summary.staticEdgesCount, color: '#38BDF8' },
            { label: 'Inferred Edges', val: graphData.summary.inferredEdgesCount, color: '#F59E0B' },
            { label: 'Unresolved', val: graphData.summary.unresolvedCount, color: graphData.summary.unresolvedCount > 0 ? '#EF4444' : 'var(--text-muted)' },
            { label: 'Unsupported Files', val: graphData.summary.unsupportedFilesCount, color: 'var(--text-muted)' }
          ].map((stat) => (
            <div key={stat.label} style={{ ...cardStyle, padding: '12px 16px' }}>
              <span style={{ fontFamily: 'var(--font-tech)', fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block' }}>
                {stat.label}
              </span>
              <span style={{ fontFamily: 'var(--font-serif)', fontSize: '22px', color: stat.color }}>
                {stat.val}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* ── Error State (Real API Errors Surfaced) ── */}
      {repoId && (isGraphError || rescanMutation.isError) && (
        <div style={{ ...cardStyle, padding: '28px', marginBottom: 24, border: '1px solid rgba(239,68,68,0.4)', backgroundColor: 'rgba(239,68,68,0.08)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <AlertCircle size={24} color="#EF4444" />
              <div>
                <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '18px', color: '#F87171', margin: 0 }}>
                  Failed to Analyze Repository Code Flow
                </h3>
                <p style={{ fontFamily: 'var(--font-sans)', fontSize: '13px', color: '#fca5a5', margin: '4px 0 0 0' }}>
                  {((rescanMutation.isError ? rescanMutation.error : graphError) as Error)?.message || 'Unable to parse repository source files.'}
                </p>
              </div>
            </div>
            <button
              onClick={() => refetchGraph()}
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                backgroundColor: 'rgba(239,68,68,0.2)',
                border: '1px solid #EF4444',
                color: '#FFF',
                fontFamily: 'var(--font-tech)',
                fontSize: '12px',
                cursor: 'pointer'
              }}
            >
              Retry Analysis
            </button>
          </div>
        </div>
      )}

      {/* ── Operation Header Banner / Empty States ── */}
      {!repoId || isGraphLoading || (!isGraphError && !currentOperation) ? (
        <div
          style={{
            ...cardStyle,
            padding: '48px 24px',
            marginBottom: '28px',
            textAlign: 'center',
            background: 'linear-gradient(135deg, rgba(20,24,23,0.9), rgba(14,17,16,0.9))',
            border: '1px solid var(--border)'
          }}
        >
          <Workflow size={34} color="var(--text-dim)" style={{ margin: '0 auto 14px' }} />
          <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '22px', color: 'var(--text)', margin: '0 0 8px 0' }}>
            {!repoId
              ? 'No Repository Selected'
              : isGraphLoading
                ? 'Parsing Repository Source Files...'
                : 'No Execution Flows Detected'}
          </h3>
          <p style={{ fontFamily: 'var(--font-sans)', fontSize: '13px', color: 'var(--text-muted)', margin: '0 auto 20px', maxWidth: '560px' }}>
            {!repoId
              ? 'Select or import a GitHub repository in Repositories to analyze real AST imports, functions, routes, and call chains.'
              : isGraphLoading
                ? 'Running language-aware AST parsers on the selected repository.'
                : `Analyzed ${graphData?.summary.totalFilesAnalyzed ?? 0} supported file(s) and ${unsupportedFiles.length} unsupported file(s) in ${selectedRepo?.fullName || 'this repository'}, but found no functions, routes, or call relationships.`}
          </p>
          {!repoId && (
            <Link
              to="/repositories"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 18px',
                borderRadius: '8px',
                backgroundColor: 'var(--emerald)',
                color: '#050505',
                fontFamily: 'var(--font-tech)',
                fontSize: '12px',
                fontWeight: 600,
                textDecoration: 'none'
              }}
            >
              Go to Repositories
            </Link>
          )}
        </div>
      ) : currentOperation && (
        <div
          style={{
            ...cardStyle,
            padding: '20px 24px',
            marginBottom: '28px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            background: 'linear-gradient(135deg, rgba(89,9,7,0.35), rgba(20,24,23,0.8))',
            border: '1px solid rgba(232,210,181,0.25)'
          }}
        >
          <div style={{ maxWidth: '780px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6, flexWrap: 'wrap' }}>
              <span style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', color: '#E8D2B5', fontWeight: 500 }}>
                {currentOperation.title}
              </span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', padding: '2px 8px', borderRadius: '4px', background: 'rgba(0,0,0,0.4)', color: '#38BDF8', border: '1px solid rgba(56,189,248,0.2)' }}>
                {currentOperation.repository}
              </span>
              <span style={{ fontFamily: 'var(--font-tech)', fontSize: '11px', padding: '2px 8px', borderRadius: '4px', background: 'rgba(16,185,129,0.1)', color: '#10B981' }}>
                {steps.length} Parsed Step{steps.length === 1 ? '' : 's'}
              </span>
              {currentOperation.detectionMethod && (
                <span style={{ fontFamily: 'var(--font-tech)', fontSize: '10px', padding: '2px 8px', borderRadius: '4px', background: currentOperation.detectionMethod === 'static' ? 'rgba(56,189,248,0.15)' : 'rgba(245,158,11,0.15)', color: currentOperation.detectionMethod === 'static' ? '#38BDF8' : '#F59E0B', textTransform: 'uppercase' }}>
                  {currentOperation.detectionMethod}
                </span>
              )}
            </div>
            <p style={{ fontFamily: 'var(--font-sans)', fontSize: '13px', color: 'var(--text-muted)', margin: 0, lineHeight: 1.6 }}>
              {currentOperation.description}
            </p>
          </div>

          <div style={{ display: 'flex', gap: 20, fontFamily: 'var(--font-mono)', fontSize: '12px' }}>
            <div>
              <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '10px' }}>API ROUTE</span>
              <span style={{ color: '#A855F7', fontWeight: 600 }}>{currentOperation.apiEndpoint}</span>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '10px' }}>DATABASE OPERATION</span>
              <span style={{ color: '#EF4444', fontWeight: 600 }}>{currentOperation.databaseOperation}</span>
            </div>
          </div>
        </div>
      )}

      {/* ── Tab Switcher ── */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border)', paddingBottom: '16px', marginBottom: '28px', flexWrap: 'wrap' }}>
        {[
          { id: 'flowchart', label: 'Execution Flow & Code Inspector', icon: Workflow },
          { id: 'call-hierarchy', label: `Relationships & Unresolved (${edges.length} edges · ${unresolvedList.length} unresolved)`, icon: Layers },
          { id: 'ast-analyzer', label: 'Live AST File Analyzer', icon: FileCode2 }
        ].map((tab) => {
          const Icon = tab.icon
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 16px',
                borderRadius: '8px',
                background: isActive ? 'linear-gradient(135deg, rgba(89,9,7,0.65), rgba(89,9,7,0.3))' : 'transparent',
                border: isActive ? '1px solid rgba(232,210,181,0.3)' : '1px solid transparent',
                color: isActive ? '#E8D2B5' : 'var(--text-muted)',
                fontFamily: 'var(--font-tech)',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.2s'
              }}
            >
              <Icon size={14} />
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* ── TAB 1: EXECUTION FLOW & SOURCE CODE INSPECTOR ── */}
      {activeTab === 'flowchart' && currentOperation && selectedNode && (
        <div className="s-codeflow-grid">

          {/* Left Column: Visual Step-by-Step Flowchart */}
          <div className="s-codeflow-left" style={{ ...cardStyle, padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <div>
                <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '18px', color: 'var(--text)', margin: '0 0 2px 0' }}>
                  Resolved Call Chain
                </h3>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--text-muted)' }}>
                  Click any node to inspect real AST metadata and file location
                </span>
              </div>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: '#10B981' }}>
                Evidence-Backed
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0px' }}>
              {steps.map((node, index) => {
                const isSelected = selectedNode.id === node.id
                const catCfg = getCategoryColor(node.category)

                return (
                  <div key={node.id} style={{ display: 'flex', flexDirection: 'column' }}>
                    <div
                      onClick={() => setSelectedNode(node)}
                      style={{
                        padding: '16px 18px',
                        borderRadius: '12px',
                        background: isSelected
                          ? 'linear-gradient(135deg, rgba(89,9,7,0.45), rgba(28,32,31,0.9))'
                          : 'rgba(255,255,255,0.02)',
                        border: isSelected
                          ? '1.5px solid #E8D2B5'
                          : '1px solid rgba(255,255,255,0.07)',
                        boxShadow: isSelected
                          ? '0 0 20px rgba(89,9,7,0.6), inset 0 0 12px rgba(232,210,181,0.08)'
                          : 'none',
                        cursor: 'pointer',
                        transition: 'all 0.18s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <span
                            style={{
                              width: 24,
                              height: 24,
                              flexShrink: 0,
                              borderRadius: '50%',
                              backgroundColor: isSelected ? '#590907' : 'rgba(255,255,255,0.06)',
                              border: `1px solid ${isSelected ? '#E8D2B5' : 'rgba(255,255,255,0.15)'}`,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontFamily: 'var(--font-mono)',
                              fontSize: '11px',
                              fontWeight: 700,
                              color: isSelected ? '#E8D2B5' : 'var(--text-muted)'
                            }}
                          >
                            {node.stepNumber}
                          </span>
                          <span style={{ fontFamily: 'var(--font-serif)', fontSize: '15px', fontWeight: 600, color: isSelected ? '#E8D2B5' : 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {node.name}
                          </span>
                        </div>

                        <span
                          style={{
                            fontFamily: 'var(--font-tech)',
                            fontSize: '9px',
                            letterSpacing: '0.06em',
                            textTransform: 'uppercase',
                            padding: '3px 8px',
                            borderRadius: '4px',
                            backgroundColor: catCfg.bg,
                            color: catCfg.text,
                            border: `1px solid ${catCfg.border}`,
                            fontWeight: 600,
                            flexShrink: 0
                          }}
                        >
                          {node.category}
                        </span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--text-muted)', gap: 8 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: isSelected ? '#a1a1aa' : 'var(--text-dim)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          <FileCode2 size={12} style={{ flexShrink: 0 }} />
                          {node.filePath}:{node.line}
                        </span>
                        {node.detectionMethod && (
                          <span style={{ color: node.detectionMethod === 'static' ? '#38BDF8' : '#F59E0B', fontSize: '10px', textTransform: 'uppercase', flexShrink: 0 }}>
                            {node.detectionMethod}
                          </span>
                        )}
                      </div>
                    </div>

                    {index < steps.length - 1 && (
                      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '24px' }}>
                        <div style={{ width: '2px', height: '14px', backgroundColor: 'rgba(232,210,181,0.3)' }} />
                        <ArrowDown size={14} color="#E8D2B5" style={{ margin: '-2px 0 0 -6px' }} />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          {/* Right Column: Deep Node Inspector & Real File Snippet */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div style={{ ...cardStyle, padding: '28px', border: '1px solid rgba(232,210,181,0.3)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: 18, marginBottom: 20 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <span style={{ fontFamily: 'var(--font-tech)', fontSize: '10px', textTransform: 'uppercase', padding: '2px 8px', borderRadius: '4px', backgroundColor: '#590907', color: '#E8D2B5', fontWeight: 600 }}>
                      Step {selectedNode.stepNumber} of {steps.length}
                    </span>
                    <span style={{ fontFamily: 'var(--font-tech)', fontSize: '11px', color: 'var(--text-muted)' }}>
                      {selectedNode.type} {selectedNode.language ? `• ${selectedNode.language}` : ''}
                    </span>
                  </div>
                  <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '24px', color: 'var(--text)', margin: '0 0 4px 0' }}>
                    {selectedNode.name}
                  </h2>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: '#38BDF8', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <FileCode2 size={13} />
                    <strong>{selectedNode.filePath}</strong> • Line {selectedNode.line}
                  </div>
                </div>

                {selectedNode.codeSnippet && (
                  <button
                    onClick={() => handleCopySnippet(selectedNode.codeSnippet)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '6px 12px',
                      borderRadius: '6px',
                      background: 'rgba(255,255,255,0.05)',
                      border: '1px solid var(--border)',
                      color: 'var(--text)',
                      fontFamily: 'var(--font-tech)',
                      fontSize: '11px',
                      cursor: 'pointer'
                    }}
                  >
                    {copiedSnippet ? <Check size={12} color="#10B981" /> : <Copy size={12} />}
                    {copiedSnippet ? 'Copied' : 'Copy Code'}
                  </button>
                )}
              </div>

              <p style={{ fontFamily: 'var(--font-sans)', fontSize: '13px', color: '#d4d4d8', lineHeight: 1.6, marginBottom: 20 }}>
                {selectedNode.evidence ? `Evidence: ${selectedNode.evidence}` : selectedNode.summary}
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14, marginBottom: 22 }}>
                <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.06)' }}>
                  <span style={{ fontFamily: 'var(--font-tech)', fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>
                    Parameters
                  </span>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: '#34d399' }}>
                    {selectedNode.params?.length ? selectedNode.params.join(', ') : 'None declared'}
                  </div>
                </div>

                <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.06)' }}>
                  <span style={{ fontFamily: 'var(--font-tech)', fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>
                    Related API Route
                  </span>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: '#A855F7', fontWeight: 600 }}>
                    {selectedNode.apiEndpoint || 'N/A'}
                  </div>
                </div>

                <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.06)' }}>
                  <span style={{ fontFamily: 'var(--font-tech)', fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>
                    Outgoing Relationships
                  </span>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: '#38BDF8' }}>
                    {selectedNode.calls?.length ? selectedNode.calls.join(', ') : 'None detected'}
                  </div>
                </div>

                <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.06)' }}>
                  <span style={{ fontFamily: 'var(--font-tech)', fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>
                    Incoming Callers
                  </span>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: '#E8D2B5' }}>
                    {selectedNode.calledBy?.length ? selectedNode.calledBy.join(', ') : 'Entry / Root'}
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 22 }}>
                <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.2)' }}>
                  <span style={{ fontFamily: 'var(--font-tech)', fontSize: '10px', color: '#F59E0B', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 4, marginBottom: 6 }}>
                    <Filter size={11} /> Conditional Branches (AST)
                  </span>
                  {selectedNode.branchConditions?.length ? (
                    <ul style={{ margin: 0, paddingLeft: 16, fontFamily: 'var(--font-mono)', fontSize: '11px', color: '#d4d4d8', lineHeight: 1.6 }}>
                      {selectedNode.branchConditions.map((cond, cIdx) => (
                        <li key={cIdx}>{cond}</li>
                      ))}
                    </ul>
                  ) : (
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--text-muted)' }}>
                      No conditional branches detected in this symbol.
                    </span>
                  )}
                </div>

                <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.2)' }}>
                  <span style={{ fontFamily: 'var(--font-tech)', fontSize: '10px', color: '#EF4444', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 4, marginBottom: 6 }}>
                    <AlertTriangle size={11} /> Error Handling (AST)
                  </span>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: '#d4d4d8', lineHeight: 1.5 }}>
                    {selectedNode.errorHandling}
                  </div>
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ fontFamily: 'var(--font-tech)', fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Code2 size={13} color="#E8D2B5" /> Source Code Location // {selectedNode.filePath}
                  </span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#10B981' }}>
                    Line {selectedNode.line} AST Anchor
                  </span>
                </div>

                <div style={{ borderRadius: '10px', backgroundColor: '#070908', border: '1px solid rgba(255,255,255,0.12)', overflow: 'hidden' }}>
                  <pre style={{ margin: 0, padding: '16px', fontFamily: 'var(--font-mono)', fontSize: '12px', lineHeight: '1.65', color: '#e4e4e7', overflowX: 'auto' }}>
                    <code>
                      {(selectedNode.codeSnippet || '// Source snippet unavailable').split('\n').map((codeLine, idx) => {
                        const startOffset = Math.max(1, selectedNode.line - 4)
                        const currentLineNum = startOffset + idx
                        const isTargetLine = currentLineNum === selectedNode.line
                        return (
                          <div
                            key={idx}
                            style={{
                              backgroundColor: isTargetLine ? 'rgba(89,9,7,0.35)' : 'transparent',
                              display: 'flex',
                              gap: 12
                            }}
                          >
                            <span style={{ color: '#52525b', width: 32, userSelect: 'none', textAlign: 'right' }}>
                              {currentLineNum}
                            </span>
                            <span style={{ color: isTargetLine ? '#E8D2B5' : '#d4d4d8' }}>
                              {codeLine}
                            </span>
                          </div>
                        )
                      })}
                    </code>
                  </pre>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 2: ALL DETECTED RELATIONSHIPS, UNRESOLVED & DIAGNOSTICS ── */}
      {activeTab === 'call-hierarchy' && graphData && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div style={{ ...cardStyle, padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
              <div>
                <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '20px', color: 'var(--text)', margin: '0 0 4px 0' }}>
                  Extracted Code Relationships ({filteredEdges.length})
                </h3>
                <p style={{ fontFamily: 'var(--font-sans)', fontSize: '13px', color: 'var(--text-muted)', margin: 0 }}>
                  Every edge below is backed by parsed imports, calls, routes, handlers, or database operations in {graphData.repositoryName}.
                </p>
              </div>
              <select
                value={relationshipFilter}
                onChange={(e) => setRelationshipFilter(e.target.value)}
                style={{ padding: '8px 12px', borderRadius: 8, background: '#141817', border: '1px solid var(--border)', color: 'var(--text)', fontFamily: 'var(--font-tech)', fontSize: '12px' }}
              >
                <option value="all">All Relationship Types ({edges.length})</option>
                {relationshipTypes.map((rt) => (
                  <option key={rt} value={rt}>{rt}</option>
                ))}
              </select>
            </div>

            {filteredEdges.length === 0 ? (
              <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)', fontFamily: 'var(--font-sans)', fontSize: '13px' }}>
                No resolved edges detected for this filter.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 460, overflowY: 'auto' }}>
                {filteredEdges.slice(0, 200).map((e) => {
                  const src = nodesMap.get(e.source)
                  const tgt = nodesMap.get(e.target)
                  return (
                    <div
                      key={e.id}
                      style={{
                        padding: '12px 16px',
                        borderRadius: '10px',
                        background: 'rgba(255,255,255,0.02)',
                        border: '1px solid rgba(255,255,255,0.06)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 12
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontFamily: 'var(--font-mono)', fontSize: '12px' }}>
                        <span style={{ color: '#E8D2B5', fontWeight: 600 }}>{src?.name || e.source}</span>
                        <span style={{ color: 'var(--text-dim)', fontSize: '11px' }}>({e.sourceFile}:{e.sourceLine})</span>
                        <span style={{ padding: '2px 8px', borderRadius: 4, background: 'rgba(16,185,129,0.12)', color: '#10B981', fontSize: '10px', fontFamily: 'var(--font-tech)', textTransform: 'uppercase' }}>
                          {e.relationshipType}
                        </span>
                        <span style={{ color: '#38BDF8', fontWeight: 600 }}>{tgt?.name || e.target}</span>
                        {tgt?.filePath && <span style={{ color: 'var(--text-dim)', fontSize: '11px' }}>({tgt.filePath}:{tgt.line})</span>}
                      </div>
                      <span style={{ fontFamily: 'var(--font-tech)', fontSize: '10px', color: e.detectionMethod === 'static' ? '#38BDF8' : '#F59E0B', textTransform: 'uppercase' }}>
                        {e.detectionMethod}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Unresolved Relationships & Parse Errors */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: 20 }}>
            <div style={{ ...cardStyle, padding: '24px' }}>
              <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '18px', color: '#F59E0B', margin: '0 0 6px 0' }}>
                Unresolved Relationships ({unresolvedList.length})
              </h3>
              <p style={{ fontFamily: 'var(--font-sans)', fontSize: '12px', color: 'var(--text-muted)', marginBottom: 14 }}>
                Dynamic imports, unmapped API calls, or dynamic dispatch expressions that were NOT fabricated into fake edges.
              </p>
              {unresolvedList.length === 0 ? (
                <p style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--text-dim)' }}>No unresolved relationships recorded.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 320, overflowY: 'auto' }}>
                  {unresolvedList.slice(0, 100).map((u, i) => (
                    <div key={i} style={{ padding: '10px 12px', borderRadius: 8, background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.2)', fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
                      <div style={{ color: '#FCD34D', fontWeight: 600 }}>{u.filePath}:{u.line} · {u.targetExpression}</div>
                      <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>{u.reason}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ ...cardStyle, padding: '24px' }}>
              <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '18px', color: 'var(--text)', margin: '0 0 6px 0' }}>
                Parse Errors ({parseErrors.length}) & Unsupported Files ({unsupportedFiles.length})
              </h3>
              <p style={{ fontFamily: 'var(--font-sans)', fontSize: '12px', color: 'var(--text-muted)', marginBottom: 14 }}>
                Files that failed syntax parsing or use formats outside static call-graph extraction.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 320, overflowY: 'auto' }}>
                {parseErrors.map((pe, i) => (
                  <div key={`pe-${i}`} style={{ padding: '10px 12px', borderRadius: 8, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
                    <div style={{ color: '#F87171', fontWeight: 600 }}>{pe.filePath}:{pe.line} ({pe.language})</div>
                    <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>{pe.message}</div>
                  </div>
                ))}
                {unsupportedFiles.slice(0, 40).map((uf, i) => (
                  <div key={`uf-${i}`} style={{ padding: '8px 12px', borderRadius: 8, background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
                    <span style={{ color: 'var(--text)' }}>{uf.path}</span>
                    <span style={{ color: 'var(--text-dim)' }}> — {uf.language}: {uf.reason}</span>
                  </div>
                ))}
                {parseErrors.length === 0 && unsupportedFiles.length === 0 && (
                  <p style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--text-dim)' }}>All discovered files parsed cleanly.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 3: LIVE AST FILE ANALYZER ── */}
      {activeTab === 'ast-analyzer' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
          <div style={{ ...cardStyle, padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '18px', color: 'var(--text)', margin: '0 0 2px 0' }}>
                  Repository Source File / Code Input
                </h3>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--text-muted)' }}>
                  Select a real file from {selectedRepo?.name || 'the repository'} or paste code to parse
                </span>
              </div>
              <button
                onClick={handleRunLiveASTAnalysis}
                disabled={analyzeASTMutation.isPending || !customCodeInput.trim()}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '8px 16px',
                  borderRadius: '8px',
                  background: 'linear-gradient(135deg, #740c09, #590907)',
                  border: '1px solid rgba(232,210,181,0.35)',
                  color: '#E8D2B5',
                  fontFamily: 'var(--font-tech)',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: customCodeInput.trim() ? 'pointer' : 'not-allowed'
                }}
              >
                <Play size={12} fill="#E8D2B5" />
                {analyzeASTMutation.isPending ? 'Parsing AST...' : 'Parse AST'}
              </button>
            </div>

            {parsedFiles.length > 0 && (
              <div style={{ marginBottom: 12 }}>
                <select
                  value={selectedAstFile}
                  onChange={(e) => handleLoadRepoFile(e.target.value)}
                  disabled={loadingFileCode}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: 8,
                    background: '#141817',
                    border: '1px solid var(--border)',
                    color: 'var(--text)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '12px'
                  }}
                >
                  <option value="">-- Load a source file from {graphData?.repositoryName} --</option>
                  {parsedFiles.map((f) => (
                    <option key={f.path} value={f.path}>
                      {f.path} ({f.language} · {f.linesCount} lines)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <textarea
              value={customCodeInput}
              onChange={(e) => setCustomCodeInput(e.target.value)}
              placeholder="Select a file from the repository dropdown above, or paste source code here to parse its AST..."
              rows={18}
              style={{
                width: '100%',
                padding: '14px',
                borderRadius: '10px',
                backgroundColor: '#070908',
                border: '1px solid rgba(255,255,255,0.12)',
                color: '#e4e4e7',
                fontFamily: 'var(--font-mono)',
                fontSize: '12px',
                lineHeight: 1.6,
                resize: 'vertical'
              }}
            />
          </div>

          <div style={{ ...cardStyle, padding: '24px' }}>
            <div style={{ marginBottom: 16 }}>
              <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '18px', color: 'var(--text)', margin: '0 0 2px 0' }}>
                Extracted AST Metadata
              </h3>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: '#10B981' }}>
                {astAnalysisResult?.parser ? `Parser: ${astAnalysisResult.parser} (${astAnalysisResult.language})` : 'Language-aware AST extractor'}
              </span>
            </div>

            {astAnalysisResult ? (
              astAnalysisResult.error ? (
                <div style={{ padding: 16, borderRadius: 8, background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#F87171', fontFamily: 'var(--font-mono)', fontSize: '12px' }}>
                  Parse Error: {astAnalysisResult.error}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxHeight: 480, overflowY: 'auto' }}>
                  <div style={{ fontFamily: 'var(--font-tech)', fontSize: '11px', color: '#E8D2B5' }}>
                    FOUND {astAnalysisResult.functions?.length || 0} FUNCTIONS, {astAnalysisResult.calls?.length || 0} CALLS, {astAnalysisResult.imports?.length || 0} IMPORTS, {astAnalysisResult.routes?.length || 0} ROUTES, {astAnalysisResult.exports?.length || 0} EXPORTS
                  </div>

                  {astAnalysisResult.routes?.length > 0 && (
                    <div style={{ padding: '10px 12px', borderRadius: 8, background: 'rgba(168,85,247,0.08)', border: '1px solid rgba(168,85,247,0.25)' }}>
                      <div style={{ fontFamily: 'var(--font-tech)', fontSize: '10px', color: '#A855F7', textTransform: 'uppercase', marginBottom: 6 }}>
                        Detected Routes ({astAnalysisResult.routes.length})
                      </div>
                      {astAnalysisResult.routes.map((rt: any, rIdx: number) => (
                        <div key={rIdx} style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: '#e9d5ff' }}>
                          {rt.method} {rt.rawPath} (L{rt.line}){rt.handlerNames?.length ? ` → ${rt.handlerNames.join(', ')}` : ''}
                        </div>
                      ))}
                    </div>
                  )}

                  {astAnalysisResult.imports?.length > 0 && (
                    <div style={{ padding: '10px 12px', borderRadius: 8, background: 'rgba(56,189,248,0.06)', border: '1px solid rgba(56,189,248,0.2)' }}>
                      <div style={{ fontFamily: 'var(--font-tech)', fontSize: '10px', color: '#38BDF8', textTransform: 'uppercase', marginBottom: 6 }}>
                        Imports ({astAnalysisResult.imports.length})
                      </div>
                      {astAnalysisResult.imports.slice(0, 20).map((imp: any, iIdx: number) => (
                        <div key={iIdx} style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: '#bae6fd' }}>
                          L{imp.line}: {imp.source}
                        </div>
                      ))}
                    </div>
                  )}

                  {astAnalysisResult.unresolved?.length > 0 && (
                    <div style={{ padding: '10px 12px', borderRadius: 8, background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.25)' }}>
                      <div style={{ fontFamily: 'var(--font-tech)', fontSize: '10px', color: '#F59E0B', textTransform: 'uppercase', marginBottom: 6 }}>
                        Unresolved / Dynamic ({astAnalysisResult.unresolved.length})
                      </div>
                      {astAnalysisResult.unresolved.map((u: any, uIdx: number) => (
                        <div key={uIdx} style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: '#fde68a' }}>
                          L{u.line}: {u.targetExpression} — {u.reason}
                        </div>
                      ))}
                    </div>
                  )}

                  {astAnalysisResult.functions?.map((fn: any, fIdx: number) => (
                    <div
                      key={fIdx}
                      style={{
                        padding: '12px 14px',
                        borderRadius: '8px',
                        background: 'rgba(255,255,255,0.02)',
                        border: '1px solid rgba(255,255,255,0.08)'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '13px', fontWeight: 700, color: '#34d399' }}>
                          {fn.name}({fn.params?.join(', ') || ''})
                        </span>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--text-muted)' }}>
                          Lines {fn.startLine} - {fn.endLine}
                        </span>
                      </div>

                      {fn.callees && fn.callees.length > 0 && (
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: '#38BDF8' }}>
                          Invokes: {fn.callees.join(', ')}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )
            ) : (
              <div style={{ textAlign: 'center', padding: '64px 20px', color: 'var(--text-muted)' }}>
                <GitBranch size={36} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
                <p style={{ fontFamily: 'var(--font-sans)', fontSize: '13px', margin: 0 }}>
                  Select a repository file or paste source code and click <strong>&quot;Parse AST&quot;</strong> to extract real syntax metadata.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
