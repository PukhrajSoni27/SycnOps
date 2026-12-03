/**
 * Pull Request Integration, Pagination, Metrics & Error Handling Test Suite
 *
 * Verifies:
 * 1. Mocked GitHub REST API pagination (multi-page Link headers & per_page=100).
 * 2. Exact PR field mapping (number, title, description, author, head, base, state, merged, dates, url).
 * 3. Accurate PR metrics (total, open, merged, closed-not-merged without double counting).
 * 4. Empty PR repository returns 0 PRs cleanly.
 * 5. Proper error differentiation: 401 invalid token, 403 forbidden, 429 rate limit, 404 private/missing, network error.
 * 6. HTTP /api/pull-requests never returns 200+[] when a GitHub repository fetch fails.
 * 7. User-scoped encrypted GitHub token storage & multi-tenant repository isolation.
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { app, workspace, makeToken } from '../index.js'
import {
  fetchAllGitHubPullRequests,
  computePullRequestMetrics
} from '../lib/github.js'
import {
  saveGitHubAccountToken,
  getGitHubTokenForUser,
  deleteGitHubAccountToken
} from '../models/GitHubAccount.js'

function mockResponse(status, body, headersObj = {}) {
  const map = new Map(Object.entries(headersObj).map(([k, v]) => [k.toLowerCase(), v]))
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (k) => map.get(String(k).toLowerCase()) ?? null
    },
    json: async () => body
  }
}

test('Pull Request Parsing, Pagination, Metrics & Error Handling Suite', async (t) => {
  const testServer = http.createServer(app)
  await new Promise((resolve) => testServer.listen(0, '127.0.0.1', resolve))
  const port = testServer.address().port
  const baseUrl = `http://127.0.0.1:${port}`

  const user1Id = `usr_pr_1_${Date.now()}`
  const user2Id = `usr_pr_2_${Date.now()}`
  const token1 = makeToken(user1Id)
  const token2 = makeToken(user2Id)

  t.after(async () => {
    await deleteGitHubAccountToken(user1Id)
    await deleteGitHubAccountToken(user2Id)
    testServer.closeAllConnections?.()
    testServer.close()
  })

  await t.test('1. Pagination & Mapping: retrieves all pages via Link header and maps full PR fields', async () => {
    const requestedUrls = []
    const page1 = [
      {
        id: 101,
        number: 1,
        title: 'Add auth middleware',
        body: 'Implements JWT verification.',
        user: { login: 'alice', avatar_url: 'https://example.com/a.png' },
        state: 'open',
        merged_at: null,
        closed_at: null,
        draft: false,
        comments: 3,
        created_at: '2026-11-20T10:00:00Z',
        updated_at: '2026-11-21T10:00:00Z',
        html_url: 'https://github.com/acme/app/pull/1',
        head: { ref: 'feat/auth' },
        base: { ref: 'main' }
      },
      {
        id: 102,
        number: 2,
        title: 'WIP: Refactor parser',
        body: '',
        user: { login: 'bob', avatar_url: '' },
        state: 'open',
        merged_at: null,
        closed_at: null,
        draft: true,
        comments: 0,
        created_at: '2026-11-21T10:00:00Z',
        updated_at: '2026-11-22T10:00:00Z',
        html_url: 'https://github.com/acme/app/pull/2',
        head: { ref: 'wip/parser' },
        base: { ref: 'main' }
      }
    ]
    const page2 = [
      {
        id: 103,
        number: 3,
        title: 'Fix SQL query',
        body: 'Parameterized queries.',
        user: { login: 'alice' },
        state: 'closed',
        merged_at: '2026-11-23T12:00:00Z',
        closed_at: '2026-11-23T12:00:00Z',
        draft: false,
        comments: 5,
        created_at: '2026-11-22T09:00:00Z',
        updated_at: '2026-11-23T12:00:00Z',
        html_url: 'https://github.com/acme/app/pull/3',
        head: { ref: 'fix/sql' },
        base: { ref: 'main' }
      },
      {
        id: 104,
        number: 4,
        title: 'Abandoned experiment',
        body: 'Closing without merge.',
        user: { login: 'charlie' },
        state: 'closed',
        merged_at: null,
        closed_at: '2026-11-24T08:00:00Z',
        draft: false,
        comments: 1,
        created_at: '2026-11-23T08:00:00Z',
        updated_at: '2026-11-24T08:00:00Z',
        html_url: 'https://github.com/acme/app/pull/4',
        head: { ref: 'exp/old' },
        base: { ref: 'develop' }
      }
    ]

    const mockFetch = async (url) => {
      requestedUrls.push(url)
      const pageNum = new URL(url).searchParams.get('page')
      if (pageNum === '1') {
        return mockResponse(200, page1, {
          link: '<https://api.github.com/repos/acme/app/pulls?state=all&per_page=100&page=2>; rel="next"'
        })
      }
      return mockResponse(200, page2)
    }

    const prs = await fetchAllGitHubPullRequests('acme', 'app', 'ghp_testtoken', { fetchImpl: mockFetch })
    assert.equal(requestedUrls.length, 2)
    assert.equal(prs.length, 4)

    // Verify mapped fields
    const mergedPR = prs.find((p) => p.number === 3)
    assert.equal(mergedPR.title, 'Fix SQL query')
    assert.equal(mergedPR.description, 'Parameterized queries.')
    assert.equal(mergedPR.author, 'alice')
    assert.equal(mergedPR.head, 'fix/sql')
    assert.equal(mergedPR.base, 'main')
    assert.equal(mergedPR.state, 'closed')
    assert.equal(mergedPR.merged, true)
    assert.equal(mergedPR.status, 'merged')
    assert.equal(mergedPR.htmlUrl, 'https://github.com/acme/app/pull/3')

    // Verify metrics do NOT double count merged PR as closed
    const metrics = computePullRequestMetrics(prs)
    assert.equal(metrics.total, 4)
    assert.equal(metrics.open, 2)
    assert.equal(metrics.merged, 1)
    assert.equal(metrics.closed, 1)
    assert.equal(metrics.drafts, 1)
    assert.equal(metrics.mergeRate, 25)
    assert.equal(metrics.contributorsCount, 3)
  })

  await t.test('2. Empty Repository: returns 0 PRs cleanly', async () => {
    const prs = await fetchAllGitHubPullRequests('acme', 'empty', 'ghp_test', {
      fetchImpl: async () => mockResponse(200, [])
    })
    assert.deepEqual(prs, [])
    const metrics = computePullRequestMetrics(prs)
    assert.equal(metrics.total, 0)
    assert.equal(metrics.open, 0)
    assert.equal(metrics.merged, 0)
    assert.equal(metrics.closed, 0)
  })

  await t.test('3. Error Handling: distinguishes 401, 403, 429 rate limit, 404 private, and network failures', async () => {
    await assert.rejects(
      () => fetchAllGitHubPullRequests('acme', 'priv', 'bad', { fetchImpl: async () => mockResponse(401, { message: 'Bad credentials' }) }),
      (e) => e.status === 401 && e.code === 'INVALID_GITHUB_TOKEN'
    )

    await assert.rejects(
      () => fetchAllGitHubPullRequests('acme', 'priv', 'tok', { fetchImpl: async () => mockResponse(403, { message: 'Resource not accessible' }) }),
      (e) => e.status === 403 && e.code === 'GITHUB_FORBIDDEN'
    )

    await assert.rejects(
      () => fetchAllGitHubPullRequests('acme', 'pub', null, {
        fetchImpl: async () => mockResponse(403, { message: 'API rate limit exceeded' }, { 'x-ratelimit-remaining': '0' })
      }),
      (e) => e.status === 429 && e.code === 'RATE_LIMITED'
    )

    await assert.rejects(
      () => fetchAllGitHubPullRequests('acme', 'secret', null, { fetchImpl: async () => mockResponse(404, { message: 'Not Found' }) }),
      (e) => e.status === 404 && e.code === 'REPO_NOT_FOUND_OR_PRIVATE'
    )

    await assert.rejects(
      () => fetchAllGitHubPullRequests('acme', 'net', null, {
        fetchImpl: async () => { throw new Error('connect ECONNREFUSED') }
      }),
      (e) => e.status === 502 && e.code === 'NETWORK_ERROR'
    )
  })

  await t.test('4. Encrypted GitHub Credential Isolation & Masked Status', async () => {
    const rawSecret = 'ghp_SecretTokenValue9876543210'
    const status = await saveGitHubAccountToken(user1Id, { accessToken: rawSecret, login: 'tester1', source: 'pat' })
    assert.equal(status.connected, true)
    assert.equal(status.login, 'tester1')
    assert.ok(!status.tokenPreview.includes('9876543210'.slice(0, 6)), 'Preview must mask token')

    // User 1 gets their decrypted token in backend; User 2 does not
    assert.equal(await getGitHubTokenForUser(user1Id), rawSecret)
    assert.equal(await getGitHubTokenForUser(user2Id), null)

    const meGhRes = await fetch(`${baseUrl}/api/github/account`, {
      headers: { Authorization: `Bearer ${token1}` }
    })
    assert.equal(meGhRes.status, 200)
    const meGhJson = await meGhRes.json()
    assert.equal(meGhJson.data.connected, true)
    assert.ok(!JSON.stringify(meGhJson).includes(rawSecret), 'Must never expose plaintext GitHub token in HTTP response')
  })

  await t.test('5. HTTP /api/pull-requests enforces ownership and never hides GitHub failure behind 200 []', async () => {
    const privateRepo = {
      id: 999888777,
      name: 'definitely-private-or-missing-repo-xyz',
      fullName: 'PukhrajSoni27/definitely-private-or-missing-repo-xyz',
      owner: 'PukhrajSoni27',
      source: 'github',
      visibility: 'private'
    }
    workspace(user1Id).repos = [privateRepo]
    workspace(user2Id).repos = []

    // User 2 cannot query User 1's repository
    const crossRes = await fetch(`${baseUrl}/api/pull-requests?repoId=${privateRepo.id}`, {
      headers: { Authorization: `Bearer ${token2}` }
    })
    assert.equal(crossRes.status, 404)

    // User 1 querying an inaccessible GitHub repo must receive non-200 failure (401/403/404/429/502), NOT 200 with []
    const failRes = await fetch(`${baseUrl}/api/pull-requests?repoId=${privateRepo.id}`, {
      headers: { Authorization: `Bearer ${token1}` }
    })
    assert.ok(failRes.status >= 400, `Expected error HTTP status (>=400), got ${failRes.status}`)
    const failJson = await failRes.json()
    assert.equal(failJson.success, false)
    assert.ok(failJson.message)
  })

  await t.test('6. Disconnecting GitHub revokes stored repo credentials and returns 401 on private repos', async () => {
    const repoWithToken = {
      id: 999888778,
      name: 'private-team-repo',
      fullName: 'acme/private-team-repo',
      owner: 'acme',
      source: 'github',
      visibility: 'private',
      githubToken: 'ghp_ShouldBeRevokedOnDisconnect123'
    }
    workspace(user1Id).repos = [repoWithToken]
    await saveGitHubAccountToken(user1Id, { accessToken: 'ghp_AccountTok987654', login: 'tester1', source: 'pat' })

    const delRes = await fetch(`${baseUrl}/api/github/account`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token1}` }
    })
    assert.equal(delRes.status, 200)
    assert.equal(await getGitHubTokenForUser(user1Id), null)
    assert.equal(workspace(user1Id).repos[0].githubToken, undefined)

    const prRes = await fetch(`${baseUrl}/api/pull-requests?repoId=${repoWithToken.id}`, {
      headers: { Authorization: `Bearer ${token1}` }
    })
    assert.equal(prRes.status, 401)
    const prJson = await prRes.json()
    assert.equal(prJson.success, false)
    assert.equal(prJson.error, 'INVALID_GITHUB_TOKEN')
  })
})
