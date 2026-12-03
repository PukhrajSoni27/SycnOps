/**
 * Repository Health Engine & Dynamic Overview Metrics Test Suite
 *
 * Tests controlled repositories & known metrics across all dimensions:
 * 1. Clean repo (no findings) -> real high score & Grade A (never 57 Fair)
 * 2. One high-severity finding -> exact documented formula drop
 * 3. Multiple critical findings -> Code Quality & Security penalty + lower Grade
 * 4. Open and merged PRs (no double-counting, excludes PRs from GitHub Issues count)
 * 5. Zero PRs & zero Issues -> excluded via normalized weights (no fake -10 / -8 penalty)
 * 6. Missing scanner results & insufficient data -> honest 'insufficient_data' (healthScore: null)
 * 7. Unavailable GitHub credentials / API failures -> real error propagation (never 0 or 57)
 * 8. Outdated scan detection + user/repo/revision cache hit & invalidation
 * 9. Test Health strictly requires executed test results (never inferred from file presence)
 * 10. Multi-tenant isolation across users on HTTP /api/repositories/:id/analysis & /refresh
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { app, workspace, makeToken } from '../index.js'
import {
  DEFAULT_HEALTH_WEIGHTS,
  GRADE_RANGES,
  calculateRepositoryHealth,
  clearHealthCache,
  getCachedHealth,
  setCachedHealth
} from '../lib/repositoryHealthEngine.js'
import { buildAnalysis } from '../lib/github.js'
import { saveScan } from '../lib/codeQualityStorage.js'

function mockJsonResponse(status, body, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (k) => headers[String(k).toLowerCase()] ?? null
    },
    json: async () => body
  }
}

test('Repository Health Engine & Dynamic Overview Suite', async (t) => {
  const testServer = http.createServer(app)
  await new Promise((resolve) => testServer.listen(0, '127.0.0.1', resolve))
  const port = testServer.address().port
  const baseUrl = `http://127.0.0.1:${port}`

  const user1Id = `usr_health_1_${Date.now()}`
  const user2Id = `usr_health_2_${Date.now()}`
  const token1 = makeToken(user1Id)
  const token2 = makeToken(user2Id)

  t.after(() => {
    clearHealthCache()
    testServer.close()
  })

  await t.test('1. Repository with no findings & healthy activity scores >= 90 (Grade A)', () => {
    const clean = calculateRepositoryHealth({
      latestScan: {
        status: 'completed',
        qualityScore: 100,
        summary: { critical: 0, high: 0, medium: 0, low: 0, informational: 0, totalFindings: 0 },
        findings: [],
        createdAt: '2026-12-01T10:00:00.000Z'
      },
      issuesMetrics: { available: true, openCount: 1, closedCount: 9, bugCount: 0, staleCount: 0 },
      prMetrics: { available: true, totalCount: 10, openCount: 1, mergedCount: 9, closedCount: 0, staleCount: 0 },
      maintenanceMetrics: {
        available: true,
        commits30d: 20,
        daysSinceCommit: 1,
        lastCommitDate: '2026-12-01T08:00:00.000Z',
        totalReleases: 3,
        hasLicense: true,
        hasDescription: true,
        isArchived: false
      },
      testMetrics: { available: true, executed: true, passed: true, totalTests: 40, passedTests: 40, failedTests: 0 }
    })

    assert.equal(clean.healthStatus, 'computed')
    assert.ok(clean.healthScore >= 90, `Expected >= 90, got ${clean.healthScore}`)
    assert.equal(clean.grade, 'A')
    assert.equal(clean.healthTier, 'Excellent')
    assert.equal(clean.dimensions.codeQuality.score, 100)
    assert.equal(clean.dimensions.security.score, 100)
    assert.equal(clean.dimensions.testHealth.score, 100)
  })

  await t.test('2. Mathematical progression: clean -> one high finding -> multiple critical findings', () => {
    const baseMaintenance = {
      available: true,
      commits30d: 12,
      daysSinceCommit: 2,
      lastCommitDate: '2026-12-01T00:00:00.000Z',
      totalReleases: 1,
      hasLicense: true,
      hasDescription: true,
      isArchived: false
    }

    const oneHigh = calculateRepositoryHealth({
      latestScan: {
        status: 'completed',
        qualityScore: 95,
        summary: { critical: 0, high: 1, medium: 0, low: 0, totalFindings: 1 },
        findings: [{ severity: 'high', category: 'security', ruleId: 'sec-1' }],
        createdAt: '2026-12-01T01:00:00.000Z'
      },
      maintenanceMetrics: baseMaintenance
    })

    const multiCrit = calculateRepositoryHealth({
      latestScan: {
        status: 'completed',
        qualityScore: 40,
        summary: { critical: 6, high: 0, medium: 0, low: 0, totalFindings: 6 },
        findings: Array.from({ length: 6 }, (_, i) => ({ severity: 'critical', category: 'security', ruleId: `crit-${i}` })),
        createdAt: '2026-12-01T01:00:00.000Z'
      },
      maintenanceMetrics: baseMaintenance
    })

    // Exact dimension checks
    assert.equal(oneHigh.dimensions.codeQuality.score, 95)
    assert.equal(oneHigh.dimensions.security.score, 90)
    assert.equal(multiCrit.dimensions.codeQuality.score, 40)
    assert.equal(multiCrit.dimensions.security.score, 0) // 100 - 6*18 = -8 -> 0

    // Normalized weighted check for oneHigh:
    // weights available = 0.30 + 0.25 + 0.10 = 0.65
    const expectedOneHigh = Math.round(
      (oneHigh.dimensions.codeQuality.score * DEFAULT_HEALTH_WEIGHTS.codeQuality +
        oneHigh.dimensions.security.score * DEFAULT_HEALTH_WEIGHTS.security +
        oneHigh.dimensions.maintenance.score * DEFAULT_HEALTH_WEIGHTS.maintenance) / 0.65
    )
    assert.equal(oneHigh.healthScore, expectedOneHigh)
    assert.ok(oneHigh.healthScore > multiCrit.healthScore)
    assert.ok(multiCrit.healthScore < 60)
    assert.equal(multiCrit.grade, 'F')
  })

  await t.test('3. Repo with 0 PRs and 0 Issues is NOT penalized (no 57 Fair bug) & excludes PRs from Issues count', async () => {
    const now = Date.now()
    const recentIso = new Date(now - 2 * 86400000).toISOString()

    // GitHub /issues endpoint intentionally includes 1 pull_request item that MUST be excluded from issue counts
    const mockFetch = async (url) => {
      const u = String(url)
      if (u.includes('/issues')) {
        return mockJsonResponse(200, [
          { id: 1, number: 1, state: 'open', title: 'PR masquerading as issue', pull_request: { url: '...' }, labels: [], updated_at: recentIso, created_at: recentIso }
        ])
      }
      if (u.includes('/pulls')) return mockJsonResponse(200, [])
      if (u.includes('/releases')) return mockJsonResponse(200, [{ tag_name: 'v1.0.0', name: 'v1', published_at: recentIso, html_url: 'https://github.com/a/b/releases/v1.0.0', prerelease: false }])
      if (u.includes('/commits')) return mockJsonResponse(200, [{ sha: 'abc1234', commit: { message: 'init', author: { name: 'Dev', date: recentIso } }, html_url: 'https://github.com/a/b/commit/abc1234' }])
      if (u.includes('/contributors')) return mockJsonResponse(200, [{ login: 'dev', avatar_url: '', contributions: 10 }])
      if (u.includes('/languages')) return mockJsonResponse(200, { TypeScript: 5000 })
      if (u.includes('/branches')) return mockJsonResponse(200, [{ name: 'main' }])
      if (u.includes('/git/trees')) return mockJsonResponse(200, { tree: [] })
      if (u.includes('/repos/acme/clean')) {
        return mockJsonResponse(200, {
          name: 'clean',
          full_name: 'acme/clean',
          default_branch: 'main',
          license: { spdx_id: 'MIT' },
          description: 'Clean repo with 0 issues and 0 PRs',
          topics: ['ts'],
          archived: false,
          fork: false,
          size: 100,
          watchers_count: 2
        })
      }
      return mockJsonResponse(404, {})
    }

    const analysis = await buildAnalysis(
      'acme',
      'clean',
      { id: 7771, name: 'clean', fullName: 'acme/clean', source: 'github' },
      'ghp_test',
      {
        fetchImpl: mockFetch,
        nowMs: now,
        latestScan: {
          status: 'completed',
          qualityScore: 100,
          summary: { critical: 0, high: 0, medium: 0, low: 0, totalFindings: 0 },
          findings: [],
          createdAt: recentIso
        }
      }
    )

    assert.equal(analysis.totalOpenIssues, 0)
    assert.equal(analysis.totalClosedIssues, 0)
    assert.equal(analysis.openBugs, 0)
    assert.equal(analysis.issueCloseRate, null)
    assert.equal(analysis.prMergeRate, null)
    assert.equal(analysis.openPRs, 0)
    assert.equal(analysis.mergedPRs, 0)
    assert.equal(analysis.totalReleases, 1)
    assert.equal(analysis.recentCommits30d, 1)
    assert.ok(analysis.healthScore >= 90, `Clean repo with 0 issues/PRs must not get penalized to 57; got ${analysis.healthScore}`)
    assert.equal(analysis.healthGrade, 'A')
    // Must not fabricate fake "low" finding
    assert.equal(analysis.summary.lowFindings, 0)
  })

  await t.test('4. Open + Merged PRs metrics agree cleanly and stale threshold (90d) works', async () => {
    const now = Date.now()
    const recentIso = new Date(now - 5 * 86400000).toISOString()
    const staleIso = new Date(now - 120 * 86400000).toISOString()

    const mockFetch = async (url) => {
      const u = String(url)
      if (u.includes('/pulls')) {
        return mockJsonResponse(200, [
          { id: 1, number: 1, state: 'closed', merged_at: recentIso, created_at: recentIso, updated_at: recentIso, user: { login: 'a' } },
          { id: 2, number: 2, state: 'closed', merged_at: recentIso, created_at: recentIso, updated_at: recentIso, user: { login: 'a' } },
          { id: 3, number: 3, state: 'open', merged_at: null, created_at: staleIso, updated_at: staleIso, draft: false, user: { login: 'b' } },
          { id: 4, number: 4, state: 'closed', merged_at: null, created_at: recentIso, updated_at: recentIso, user: { login: 'b' } }
        ])
      }
      if (u.includes('/issues')) {
        return mockJsonResponse(200, [
          { id: 10, number: 10, state: 'open', title: 'Bug 1', labels: [{ name: 'bug', color: 'f00' }], created_at: staleIso, updated_at: staleIso, user: { login: 'u' }, comments: 0 },
          { id: 11, number: 11, state: 'closed', title: 'Resolved', labels: [], created_at: recentIso, updated_at: recentIso, user: { login: 'u' }, comments: 1 }
        ])
      }
      if (u.includes('/commits?since=')) return mockJsonResponse(200, [{ sha: '1', commit: { author: { date: recentIso } } }, { sha: '2', commit: { author: { date: recentIso } } }])
      if (u.includes('/commits')) return mockJsonResponse(200, [{ sha: '1', commit: { message: 'fix', author: { name: 'a', date: recentIso } } }])
      if (u.includes('/releases')) return mockJsonResponse(200, [])
      if (u.includes('/repos/acme/active')) return mockJsonResponse(200, { name: 'active', full_name: 'acme/active', default_branch: 'main' })
      return mockJsonResponse(200, [])
    }

    const analysis = await buildAnalysis(
      'acme',
      'active',
      { id: 7772, name: 'active', fullName: 'acme/active', source: 'github' },
      'ghp_test',
      { fetchImpl: mockFetch, nowMs: now }
    )

    assert.equal(analysis.openPRs, 1)
    assert.equal(analysis.mergedPRs, 2)
    assert.equal(analysis.closedPRs, 1) // Must not include merged PRs
    assert.equal(analysis.stalePRs, 1)
    assert.equal(analysis.prMergeRate, 50) // 2 merged / 4 total
    assert.equal(analysis.openBugs, 1)
    assert.equal(analysis.staleIssues, 1)
    assert.equal(analysis.issueCloseRate, 50) // 1 closed / 2 issues
    assert.equal(analysis.recentCommits30d, 2)
  })

  await t.test('5. Missing scanner results & insufficient data never become 0 or 100', () => {
    const empty = calculateRepositoryHealth({})
    assert.equal(empty.healthStatus, 'insufficient_data')
    assert.equal(empty.healthScore, null)
    assert.equal(empty.grade, null)
    assert.equal(empty.healthTier, 'Insufficient Data')
    assert.equal(empty.dimensions.codeQuality.available, false)
    assert.equal(empty.dimensions.security.available, false)
    assert.equal(empty.dimensions.testHealth.available, false)
    assert.ok(empty.unavailableMetrics.length >= 5)
    assert.ok(GRADE_RANGES.length === 5)
  })

  await t.test('6. Unavailable GitHub credentials throws real HTTP error instead of returning fake zeroes or 57', async () => {
    const failFetch = async () => mockJsonResponse(401, { message: 'Bad credentials' })
    await assert.rejects(
      () => buildAnalysis('acme', 'priv', { id: 7773, name: 'priv', fullName: 'acme/priv', source: 'github' }, 'bad_tok', { fetchImpl: failFetch }),
      (e) => e.status === 401 && e.code === 'INVALID_GITHUB_TOKEN'
    )
  })

  await t.test('7. Outdated scan detection & user+repo+revision cache invalidation', () => {
    const outdated = calculateRepositoryHealth({
      latestScan: {
        status: 'completed',
        qualityScore: 90,
        summary: { critical: 0, high: 2, medium: 0, low: 0, totalFindings: 2 },
        findings: [],
        createdAt: '2026-11-01T00:00:00.000Z'
      },
      maintenanceMetrics: {
        available: true,
        commits30d: 5,
        daysSinceCommit: 1,
        lastCommitDate: '2026-12-01T00:00:00.000Z',
        totalReleases: 0,
        hasLicense: true,
        hasDescription: true,
        isArchived: false
      }
    })
    assert.equal(outdated.dimensions.codeQuality.isScanOutdated, true)

    // Revision-keyed & user-isolated cache
    setCachedHealth('u1', 'r1', 'revA', { healthScore: 88, freshness: { cached: false } })
    assert.equal(getCachedHealth('u1', 'r1', 'revA')?.freshness?.cacheHit, true)
    assert.equal(getCachedHealth('u1', 'r1', 'revB'), null) // Invalidated on revision change
    assert.equal(getCachedHealth('u2', 'r1', 'revA'), null) // Isolated by user
  })

  await t.test('8. Multi-tenant HTTP isolation & persisted scan integration on /api/repositories/:id/analysis', async () => {
    const localRepo = {
      id: 8889991,
      name: 'local-health-repo',
      fullName: 'studio/local-health-repo',
      owner: 'studio',
      source: 'custom'
    }
    workspace(user1Id).repos = [localRepo]
    workspace(user2Id).repos = []

    // Before scan: insufficient data (never hardcoded 0 'Local' or 57 Fair)
    const beforeRes = await fetch(`${baseUrl}/api/repositories/${localRepo.id}/analysis`, {
      headers: { Authorization: `Bearer ${token1}` }
    })
    assert.equal(beforeRes.status, 200)
    const beforeJson = await beforeRes.json()
    assert.equal(beforeJson.data.healthScore, null)
    assert.equal(beforeJson.data.healthStatus, 'insufficient_data')

    // User 2 gets 404 on User 1 repo
    const crossRes = await fetch(`${baseUrl}/api/repositories/${localRepo.id}/analysis`, {
      headers: { Authorization: `Bearer ${token2}` }
    })
    assert.equal(crossRes.status, 404)

    // Save a real persisted scan with 1 high security finding -> refresh/fetch updates score!
    await saveScan({
      repositoryId: String(localRepo.id),
      userId: user1Id,
      status: 'completed',
      findings: [
        { scanner: 'semgrep', ruleId: 'js-eval', severity: 'high', category: 'security', filePath: 'index.js', line: 5, column: 1, message: 'Avoid eval' }
      ]
    })

    const afterRes = await fetch(`${baseUrl}/api/repositories/${localRepo.id}/analysis/refresh`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token1}` }
    })
    assert.equal(afterRes.status, 200)
    const afterJson = await afterRes.json()
    assert.equal(afterJson.data.summary.highFindings, 1)
    assert.equal(afterJson.data.securityIssues, 1)
    assert.ok(typeof afterJson.data.healthScore === 'number' && afterJson.data.healthScore > 80)
    assert.equal(afterJson.data.freshness.cached, false)

    // Subsequent GET uses user+repo cache cleanly
    const cachedRes = await fetch(`${baseUrl}/api/repositories/${localRepo.id}/analysis`, {
      headers: { Authorization: `Bearer ${token1}` }
    })
    const cachedJson = await cachedRes.json()
    assert.equal(cachedJson.data.freshness.cached, true)
    assert.equal(cachedJson.data.healthScore, afterJson.data.healthScore)
  })

  await t.test('9. Test Health strictly requires executed test results (never assumed from file presence)', () => {
    const baseScan = {
      status: 'completed',
      qualityScore: 100,
      summary: { critical: 0, high: 0, medium: 0, low: 0, totalFindings: 0 },
      findings: [],
      createdAt: '2026-12-01T10:00:00.000Z'
    }

    const noTestsRun = calculateRepositoryHealth({
      latestScan: baseScan,
      testMetrics: { available: false, executed: false }
    })
    assert.equal(noTestsRun.dimensions.testHealth.available, false)
    assert.equal(noTestsRun.dimensions.testHealth.score, null)

    const partialPass = calculateRepositoryHealth({
      latestScan: baseScan,
      testMetrics: { available: true, executed: true, passed: false, totalTests: 10, passedTests: 7, failedTests: 3 }
    })
    assert.equal(partialPass.dimensions.testHealth.available, true)
    assert.equal(partialPass.dimensions.testHealth.score, 70)
    assert.ok(partialPass.healthScore < noTestsRun.healthScore)
  })
})
