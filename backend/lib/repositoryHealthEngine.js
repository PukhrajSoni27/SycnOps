/**
 * SyncOps Repository Health Engine
 *
 * Computes a genuine, transparent, multi-dimensional 0-100 Repository Health
 * score strictly from real repository measurements:
 *   1. Code Quality Health   (default 30%): Persisted ESLint/Ruff/Semgrep scan or SAST analysis
 *   2. Security Health       (default 25%): Verified security scanner findings & package CVEs
 *   3. Issue Management      (default 15%): GitHub open/closed issues (PRs excluded) & stale threshold
 *   4. Pull Request Health   (default 10%): GitHub PR open/merged/closed rates & stale PRs
 *   5. Maintenance Health    (default 10%): Commits in past 30d, last commit age, releases, repo hygiene
 *   6. Test Health           (default 10%): Actual recorded test execution results (never inferred from file presence)
 *
 * Unavailable dimensions are excluded cleanly and remaining weights are
 * normalized so missing data is never treated as 0 or 100. If insufficient
 * real metrics exist, status is 'insufficient_data' with healthScore: null.
 *
 * Cache entries are strictly isolated by userId + repositoryId + revisionKey.
 */

export const DEFAULT_HEALTH_WEIGHTS = Object.freeze({
  codeQuality: 0.30,
  security: 0.25,
  issueManagement: 0.15,
  pullRequests: 0.10,
  maintenance: 0.10,
  testHealth: 0.10
})

export const DEFAULT_HEALTH_CONFIG = Object.freeze({
  staleThresholdDays: 90,
  commitsWindowDays: 30,
  minAvailableWeightForScore: 0.20,
  cacheTtlMs: 5 * 60 * 1000
})

export const GRADE_RANGES = Object.freeze([
  { grade: 'A', min: 90, max: 100, tier: 'Excellent' },
  { grade: 'B', min: 80, max: 89, tier: 'Good' },
  { grade: 'C', min: 70, max: 79, tier: 'Fair' },
  { grade: 'D', min: 60, max: 69, tier: 'Poor' },
  { grade: 'F', min: 0, max: 59, tier: 'Critical' }
])

// Strictly isolated cache: `${userId}:${repoId}` -> { revisionKey, calculatedAtMs, data }
const _HEALTH_CACHE = new Map()

function clampScore(value) {
  return Math.max(0, Math.min(100, Math.round(value)))
}

export function gradeFromScore(score) {
  if (typeof score !== 'number' || Number.isNaN(score)) {
    return { grade: null, tier: 'Insufficient Data' }
  }
  const rounded = clampScore(score)
  const hit = GRADE_RANGES.find((r) => rounded >= r.min && rounded <= r.max) || GRADE_RANGES[GRADE_RANGES.length - 1]
  return { grade: hit.grade, tier: hit.tier }
}

export function clearHealthCache(userId = null, repoId = null) {
  if (userId && repoId) {
    _HEALTH_CACHE.delete(`${String(userId)}:${String(repoId)}`)
    return
  }
  if (userId) {
    const prefix = `${String(userId)}:`
    for (const key of _HEALTH_CACHE.keys()) {
      if (key.startsWith(prefix)) _HEALTH_CACHE.delete(key)
    }
    return
  }
  _HEALTH_CACHE.clear()
}

export function getCachedHealth(userId, repoId, revisionKey, ttlMs = DEFAULT_HEALTH_CONFIG.cacheTtlMs) {
  if (!userId || !repoId) return null
  const key = `${String(userId)}:${String(repoId)}`
  const entry = _HEALTH_CACHE.get(key)
  if (!entry) return null
  if (entry.revisionKey !== revisionKey) return null
  if (Date.now() - entry.calculatedAtMs > ttlMs) return null
  return {
    ...entry.data,
    freshness: {
      ...(entry.data.freshness || {}),
      cached: true,
      cacheHit: true
    }
  }
}

export function setCachedHealth(userId, repoId, revisionKey, data) {
  if (!userId || !repoId || !data) return
  const key = `${String(userId)}:${String(repoId)}`
  _HEALTH_CACHE.set(key, {
    revisionKey,
    calculatedAtMs: Date.now(),
    data
  })
}

/**
 * Normalizes custom weights so positive finite weights sum to 1.
 */
export function resolveHealthWeights(customWeights = {}) {
  const merged = { ...DEFAULT_HEALTH_WEIGHTS }
  for (const key of Object.keys(DEFAULT_HEALTH_WEIGHTS)) {
    if (customWeights && typeof customWeights[key] === 'number' && Number.isFinite(customWeights[key]) && customWeights[key] >= 0) {
      merged[key] = customWeights[key]
    }
  }
  const total = Object.values(merged).reduce((s, v) => s + v, 0)
  if (total <= 0) return { ...DEFAULT_HEALTH_WEIGHTS }
  const normalized = {}
  for (const [k, v] of Object.entries(merged)) {
    normalized[k] = v / total
  }
  return normalized
}

/**
 * Pure, deterministic Repository Health Engine.
 * Accepts real measurements for each dimension (null when unavailable).
 */
export function calculateRepositoryHealth(inputs = {}, options = {}) {
  const nowMs = options.nowMs || Date.now()
  const config = {
    ...DEFAULT_HEALTH_CONFIG,
    ...(options.config || {})
  }
  const weights = resolveHealthWeights(options.weights)

  const latestScan = inputs.latestScan || null
  const scanResult = inputs.scanResult || null
  const issuesMetrics = inputs.issuesMetrics || null // { available, openCount, closedCount, bugCount, staleCount, securityLabeledCount, error }
  const prMetrics = inputs.prMetrics || null         // { available, totalCount, openCount, mergedCount, closedCount, staleCount, mergeRate, error }
  const maintenanceMetrics = inputs.maintenanceMetrics || null // { available, commits30d, daysSinceCommit, totalReleases, hasLicense, hasDescription, isArchived, error }
  const testMetrics = inputs.testMetrics || null     // { available, executed, passed, totalTests, passedTests, failedTests, coveragePct, source, ranAt }

  const unavailableMetrics = []

  // ── 1. Code Quality Dimension (30%) ──────────────────────────────────────
  let codeQualityDim
  if (latestScan && latestScan.status === 'completed') {
    const s = latestScan.summary || {}
    const crit = Number(s.critical || 0)
    const high = Number(s.high || 0)
    const med = Number(s.medium || 0)
    const low = Number(s.low || 0)
    const info = Number(s.informational || 0)
    const qScore = typeof latestScan.qualityScore === 'number'
      ? clampScore(latestScan.qualityScore)
      : clampScore(100 - (crit * 10 + high * 5 + med * 2 + low * 0.5))

    const lastCommitMs = maintenanceMetrics?.lastCommitDate ? new Date(maintenanceMetrics.lastCommitDate).getTime() : null
    const scanMs = latestScan.createdAt ? new Date(latestScan.createdAt).getTime() : null
    const isScanOutdated = Boolean(lastCommitMs && scanMs && lastCommitMs > scanMs)

    codeQualityDim = {
      key: 'codeQuality',
      label: 'Code Quality',
      weight: weights.codeQuality,
      available: true,
      score: qScore,
      source: 'code_quality_scan',
      lastScanAt: latestScan.createdAt || null,
      isScanOutdated,
      severityCounts: { critical: crit, high, medium: med, low, informational: info },
      totalFindings: s.totalFindings ?? (crit + high + med + low + info),
      formula: 'max(0, 100 - (critical*10 + high*5 + medium*2 + low*0.5)) from persisted Code Quality scan'
    }
  } else if (scanResult && scanResult.metrics) {
    // Fallback to static tree SAST scan if CodeQualityScan hasn't been triggered yet
    const vulns = Array.isArray(scanResult.securityVulnerabilities) ? scanResult.securityVulnerabilities : []
    const crit = vulns.filter((v) => v.severity === 'critical').length
    const high = vulns.filter((v) => v.severity === 'high').length
    const med = vulns.filter((v) => v.severity === 'medium').length
    const low = vulns.filter((v) => v.severity === 'low').length
    const qScore = clampScore(100 - (crit * 10 + high * 5 + med * 2 + low * 0.5))
    codeQualityDim = {
      key: 'codeQuality',
      label: 'Code Quality',
      weight: weights.codeQuality,
      available: true,
      score: qScore,
      source: 'sast_tree_scan',
      lastScanAt: new Date(nowMs).toISOString(),
      isScanOutdated: false,
      severityCounts: { critical: crit, high, medium: med, low, informational: 0 },
      totalFindings: vulns.length,
      formula: 'max(0, 100 - (critical*10 + high*5 + medium*2 + low*0.5)) from source tree SAST scan (run Code Quality scan for ESLint/Ruff/Semgrep)'
    }
  } else {
    unavailableMetrics.push({ metric: 'Code Quality', reason: 'No completed Code Quality or SAST scan available yet' })
    codeQualityDim = {
      key: 'codeQuality',
      label: 'Code Quality',
      weight: weights.codeQuality,
      available: false,
      score: null,
      source: 'unavailable',
      severityCounts: null,
      reason: 'Run a Code Quality scan to measure real linter/SAST findings.'
    }
  }

  // ── 2. Security Dimension (25%) ──────────────────────────────────────────
  let securityDim
  if (latestScan && latestScan.status === 'completed') {
    const findings = Array.isArray(latestScan.findings) ? latestScan.findings : []
    const secFindings = findings.filter((f) => String(f.category || '').toLowerCase() === 'security')
    const critSec = secFindings.filter((f) => f.severity === 'critical').length
    const highSec = secFindings.filter((f) => f.severity === 'high').length
    const medSec = secFindings.filter((f) => f.severity === 'medium').length
    const lowSec = secFindings.filter((f) => f.severity === 'low').length
    const cveVulns = Array.isArray(scanResult?.securityVulnerabilities)
      ? scanResult.securityVulnerabilities.filter((v) => String(v.issueType || '').toLowerCase().includes('cve') || String(v.issueType || '').toLowerCase().includes('package'))
      : []

    const penalty = critSec * 18 + highSec * 10 + medSec * 4 + lowSec * 1 + cveVulns.length * 5
    const secScore = clampScore(100 - penalty)

    securityDim = {
      key: 'security',
      label: 'Security',
      weight: weights.security,
      available: true,
      score: secScore,
      source: 'code_quality_scan',
      securityFindingsCount: secFindings.length + cveVulns.length,
      severityCounts: { critical: critSec, high: highSec, medium: medSec, low: lowSec },
      packageVulnerabilitiesCount: cveVulns.length,
      formula: 'max(0, 100 - (criticalSec*18 + highSec*10 + mediumSec*4 + lowSec*1 + packageCVEs*5))'
    }
  } else if (scanResult && Array.isArray(scanResult.securityVulnerabilities)) {
    const vulns = scanResult.securityVulnerabilities
    const critSec = vulns.filter((v) => v.severity === 'critical').length
    const highSec = vulns.filter((v) => v.severity === 'high').length
    const medSec = vulns.filter((v) => v.severity === 'medium').length
    const lowSec = vulns.filter((v) => v.severity === 'low').length
    const penalty = critSec * 18 + highSec * 10 + medSec * 4 + lowSec * 1
    securityDim = {
      key: 'security',
      label: 'Security',
      weight: weights.security,
      available: true,
      score: clampScore(100 - penalty),
      source: 'sast_tree_scan',
      securityFindingsCount: vulns.length,
      severityCounts: { critical: critSec, high: highSec, medium: medSec, low: lowSec },
      packageVulnerabilitiesCount: 0,
      formula: 'max(0, 100 - (criticalSec*18 + highSec*10 + mediumSec*4 + lowSec*1))'
    }
  } else {
    unavailableMetrics.push({ metric: 'Security', reason: 'No completed security scan or manifest vulnerability audit available' })
    securityDim = {
      key: 'security',
      label: 'Security',
      weight: weights.security,
      available: false,
      score: null,
      source: 'unavailable',
      securityFindingsCount: null,
      reason: 'Run a Code Quality/Security scan to evaluate repository vulnerabilities.'
    }
  }

  // ── 3. Issue Management Dimension (15%) ──────────────────────────────────
  let issueDim
  if (issuesMetrics && issuesMetrics.available) {
    const openCount = Number(issuesMetrics.openCount || 0)
    const closedCount = Number(issuesMetrics.closedCount || 0)
    const totalIssues = openCount + closedCount
    const bugCount = Number(issuesMetrics.bugCount || 0)
    const staleCount = Number(issuesMetrics.staleCount || 0)

    if (totalIssues === 0) {
      unavailableMetrics.push({ metric: 'Issue Close %', reason: 'Repository has 0 issues (issue resolution rate not applicable)' })
      issueDim = {
        key: 'issueManagement',
        label: 'Issue Management',
        weight: weights.issueManagement,
        available: false,
        score: null,
        source: 'github_issues',
        openCount: 0,
        closedCount: 0,
        totalIssues: 0,
        issueCloseRate: null,
        staleIssues: 0,
        reason: 'Repository has no open or closed issues; excluded rather than penalized.'
      }
    } else {
      const issueCloseRate = Math.round((closedCount / totalIssues) * 100)
      const stalePenalty = Math.min(35, staleCount * 5)
      const bugPenalty = Math.min(20, bugCount * 1.5)
      const issueScore = clampScore((issueCloseRate * 0.85 + 15) - stalePenalty - bugPenalty)
      issueDim = {
        key: 'issueManagement',
        label: 'Issue Management',
        weight: weights.issueManagement,
        available: true,
        score: issueScore,
        source: 'github_issues',
        openCount,
        closedCount,
        totalIssues,
        issueCloseRate,
        openBugs: bugCount,
        staleIssues: staleCount,
        formula: `clamp(0..100, (closeRate*0.85 + 15) - min(35, stale*5) - min(20, openBugs*1.5)); threshold=${config.staleThresholdDays}d`
      }
    }
  } else {
    unavailableMetrics.push({
      metric: 'Issue Management',
      reason: issuesMetrics?.error || 'GitHub Issues API data unavailable'
    })
    issueDim = {
      key: 'issueManagement',
      label: 'Issue Management',
      weight: weights.issueManagement,
      available: false,
      score: null,
      source: 'unavailable',
      issueCloseRate: null,
      reason: issuesMetrics?.error || 'GitHub Issues API unavailable'
    }
  }

  // ── 4. Pull Request Health Dimension (10%) ───────────────────────────────
  let prDim
  if (prMetrics && prMetrics.available) {
    const openCount = Number(prMetrics.openCount || 0)
    const mergedCount = Number(prMetrics.mergedCount || 0)
    const closedCount = Number(prMetrics.closedCount || 0)
    const totalCount = prMetrics.totalCount ?? (openCount + mergedCount + closedCount)
    const staleCount = Number(prMetrics.staleCount || 0)

    if (totalCount === 0) {
      unavailableMetrics.push({ metric: 'PR Merge %', reason: 'Repository has 0 pull requests (merge rate not applicable)' })
      prDim = {
        key: 'pullRequests',
        label: 'Pull Request Health',
        weight: weights.pullRequests,
        available: false,
        score: null,
        source: 'github_pulls',
        totalCount: 0,
        openCount: 0,
        mergedCount: 0,
        closedCount: 0,
        prMergeRate: null,
        stalePRs: 0,
        reason: 'Repository has no pull requests; excluded rather than penalized.'
      }
    } else {
      const prMergeRate = Math.round((mergedCount / totalCount) * 100)
      const finishedCount = mergedCount + closedCount
      const finishedMergeRatio = finishedCount > 0 ? Math.round((mergedCount / finishedCount) * 100) : 100
      const stalePenalty = Math.min(35, staleCount * 6)
      // Blend overall PR merge rate with closed-PR merge ratio (avoids punishing active fresh open PRs harshly)
      const baseScore = finishedCount > 0
        ? (prMergeRate * 0.55 + finishedMergeRatio * 0.45)
        : 75 // Only fresh open PRs exist and none closed unmerged
      const prScore = clampScore(baseScore - stalePenalty)

      prDim = {
        key: 'pullRequests',
        label: 'Pull Request Health',
        weight: weights.pullRequests,
        available: true,
        score: prScore,
        source: 'github_pulls',
        totalCount,
        openCount,
        mergedCount,
        closedCount,
        prMergeRate,
        stalePRs: staleCount,
        formula: `clamp(0..100, (mergeRate*0.55 + (merged/(merged+closed))*0.45) - min(35, stalePRs*6)); denominator=totalPRs(${totalCount}), stale>=${config.staleThresholdDays}d`
      }
    }
  } else {
    unavailableMetrics.push({
      metric: 'Pull Requests',
      reason: prMetrics?.error || 'GitHub Pull Requests API data unavailable'
    })
    prDim = {
      key: 'pullRequests',
      label: 'Pull Request Health',
      weight: weights.pullRequests,
      available: false,
      score: null,
      source: 'unavailable',
      prMergeRate: null,
      reason: prMetrics?.error || 'GitHub Pull Requests API unavailable'
    }
  }

  // ── 5. Maintenance Dimension (10%) ───────────────────────────────────────
  let maintDim
  if (maintenanceMetrics && maintenanceMetrics.available) {
    const commits30d = Number(maintenanceMetrics.commits30d || 0)
    const daysSinceCommit = maintenanceMetrics.daysSinceCommit
    const totalReleases = Number(maintenanceMetrics.totalReleases || 0)
    const hasLicense = Boolean(maintenanceMetrics.hasLicense)
    const hasDescription = Boolean(maintenanceMetrics.hasDescription)
    const isArchived = Boolean(maintenanceMetrics.isArchived)

    let recencyScore = 10
    if (daysSinceCommit === null || daysSinceCommit === undefined) recencyScore = 10
    else if (daysSinceCommit <= 7) recencyScore = 55
    else if (daysSinceCommit <= 30) recencyScore = 45
    else if (daysSinceCommit <= 90) recencyScore = 30
    else if (daysSinceCommit <= 180) recencyScore = 18
    else recencyScore = 5

    const commitFreqScore = Math.min(25, commits30d * 1.5)
    const releaseAndHygiene = (totalReleases > 0 ? 12 : 0) + (hasLicense ? 5 : 0) + (hasDescription ? 3 : 0)
    let maintScore = clampScore(recencyScore + commitFreqScore + releaseAndHygiene)
    if (isArchived) maintScore = Math.min(maintScore, 40)

    maintDim = {
      key: 'maintenance',
      label: 'Maintenance',
      weight: weights.maintenance,
      available: true,
      score: maintScore,
      source: maintenanceMetrics.source || 'github_commits_meta',
      commits30d,
      daysSinceCommit: daysSinceCommit ?? null,
      totalReleases,
      hasLicense,
      hasDescription,
      isArchived,
      formula: 'recency(5..55) + min(25, commits30d*1.5) + releases(12) + license(5) + description(3)'
    }
  } else {
    unavailableMetrics.push({
      metric: 'Maintenance / Commits (30d)',
      reason: maintenanceMetrics?.error || 'Commit history and repository metadata unavailable'
    })
    maintDim = {
      key: 'maintenance',
      label: 'Maintenance',
      weight: weights.maintenance,
      available: false,
      score: null,
      source: 'unavailable',
      commits30d: null,
      reason: maintenanceMetrics?.error || 'GitHub Commits & repository metadata unavailable'
    }
  }

  // ── 6. Test Health Dimension (10%) ───────────────────────────────────────
  let testDim
  if (testMetrics && testMetrics.available && testMetrics.executed) {
    let tScore
    if (typeof testMetrics.totalTests === 'number' && testMetrics.totalTests > 0) {
      const passRate = ((testMetrics.passedTests ?? (testMetrics.passed ? testMetrics.totalTests : 0)) / testMetrics.totalTests) * 100
      tScore = clampScore(passRate)
    } else {
      tScore = testMetrics.passed ? 100 : 25
    }
    if (typeof testMetrics.coveragePct === 'number' && Number.isFinite(testMetrics.coveragePct)) {
      tScore = clampScore(tScore * 0.75 + Math.min(100, Math.max(0, testMetrics.coveragePct)) * 0.25)
    }

    testDim = {
      key: 'testHealth',
      label: 'Test Health',
      weight: weights.testHealth,
      available: true,
      score: tScore,
      source: testMetrics.source || 'test_runner',
      executed: true,
      passed: Boolean(testMetrics.passed),
      totalTests: testMetrics.totalTests ?? null,
      passedTests: testMetrics.passedTests ?? null,
      failedTests: testMetrics.failedTests ?? null,
      coveragePct: testMetrics.coveragePct ?? null,
      ranAt: testMetrics.ranAt || null,
      formula: typeof testMetrics.coveragePct === 'number'
        ? 'passRate*0.75 + measuredCoveragePct*0.25'
        : 'Actual executed test pass rate (or 100 pass / 25 fail)'
    }
  } else {
    unavailableMetrics.push({
      metric: 'Test Health',
      reason: 'No executed test run recorded (test file presence is never assumed to pass)'
    })
    testDim = {
      key: 'testHealth',
      label: 'Test Health',
      weight: weights.testHealth,
      available: false,
      score: null,
      source: 'unavailable',
      executed: false,
      reason: 'No test execution result available for this repository'
    }
  }

  // ── Weighted Normalized Aggregation ──────────────────────────────────────
  const dimensions = {
    codeQuality: codeQualityDim,
    security: securityDim,
    issueManagement: issueDim,
    pullRequests: prDim,
    maintenance: maintDim,
    testHealth: testDim
  }

  const availableDims = Object.values(dimensions).filter((d) => d.available && typeof d.score === 'number')
  const availableWeight = availableDims.reduce((sum, d) => sum + d.weight, 0)

  let healthScore = null
  let grade = null
  let healthTier = 'Insufficient Data'
  let healthStatus = 'insufficient_data'

  if (availableDims.length > 0 && availableWeight >= config.minAvailableWeightForScore) {
    const weightedSum = availableDims.reduce((sum, d) => sum + (d.score * d.weight), 0)
    healthScore = clampScore(weightedSum / availableWeight)
    const graded = gradeFromScore(healthScore)
    grade = graded.grade
    healthTier = graded.tier
    healthStatus = availableDims.length === Object.keys(dimensions).length ? 'computed' : 'partial'
  }

  // Add effective normalized weight onto each dimension for transparency
  for (const d of Object.values(dimensions)) {
    d.effectiveWeight = d.available && availableWeight > 0
      ? Math.round((d.weight / availableWeight) * 1000) / 1000
      : 0
  }

  return {
    healthScore,
    grade,
    healthTier,
    healthStatus,
    weights,
    availableWeight: Math.round(availableWeight * 1000) / 1000,
    availableDimensionsCount: availableDims.length,
    totalDimensionsCount: Object.keys(dimensions).length,
    dimensions,
    unavailableMetrics,
    gradeRanges: GRADE_RANGES,
    config: {
      staleThresholdDays: config.staleThresholdDays,
      commitsWindowDays: config.commitsWindowDays,
      minAvailableWeightForScore: config.minAvailableWeightForScore
    },
    calculatedAt: new Date(nowMs).toISOString()
  }
}

export default {
  DEFAULT_HEALTH_WEIGHTS,
  DEFAULT_HEALTH_CONFIG,
  GRADE_RANGES,
  gradeFromScore,
  resolveHealthWeights,
  calculateRepositoryHealth,
  getCachedHealth,
  setCachedHealth,
  clearHealthCache
}
