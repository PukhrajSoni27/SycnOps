/**
 * Code Flow Genuine AST Analysis & API Isolation Test Suite
 *
 * Uses synthetic temporary repositories with known source code and expected
 * relationships to verify:
 * 1. Real JS/TS imports, functions, calls, routes, handlers, controller->service->model, DB ops.
 * 2. Real Python AST parsing (FastAPI routes, imports, functions, cross-file calls, dynamic eval).
 * 3. Unresolved relationships (dynamic imports, computed calls, unmapped API calls, missing modules).
 * 4. Parse error recording & unsupported file reporting.
 * 5. Honest empty state for empty/non-code repos (zero fabricated flows).
 * 6. Revision-hash cache hit and automatic invalidation on file edit.
 * 7. HTTP API user/repository ownership isolation and strict repoId requirement.
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import os from 'os'
import { app, workspace, makeToken } from '../index.js'
import {
  analyzeRepositoryCodeFlow,
  analyzeFileAST,
  clearCodeFlowCache
} from '../lib/astFlowAnalyzer.js'

function writeRepoFile(root, relPath, content) {
  const abs = path.join(root, relPath)
  fs.mkdirSync(path.dirname(abs), { recursive: true })
  fs.writeFileSync(abs, content, 'utf8')
}

test('Code Flow Genuine AST Analysis & Multi-Tenant API Suite', async (t) => {
  const jsRepoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'syncops-cf-js-'))
  const pyRepoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'syncops-cf-py-'))
  const emptyRepoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'syncops-cf-empty-'))

  const testServer = http.createServer(app)
  await new Promise((resolve) => testServer.listen(0, '127.0.0.1', resolve))
  const port = testServer.address().port
  const baseUrl = `http://127.0.0.1:${port}`

  const user1Id = `usr_cf_1_${Date.now()}`
  const user2Id = `usr_cf_2_${Date.now()}`
  const token1 = makeToken(user1Id)
  const token2 = makeToken(user2Id)

  t.after(() => {
    clearCodeFlowCache()
    testServer.close()
    for (const d of [jsRepoDir, pyRepoDir, emptyRepoDir]) {
      try { fs.rmSync(d, { recursive: true, force: true }) } catch {}
    }
  })

  // ── 1. Synthetic JS/TS Full-Stack Repository ───────────────────────────────
  writeRepoFile(jsRepoDir, 'frontend/src/api.ts', `
export async function loadOrders() {
  const res = await fetch('/api/orders');
  return res.json();
}
export async function callMissingEndpoint() {
  return fetch('/api/nonexistent-endpoint', { method: 'POST' });
}
`)

  writeRepoFile(jsRepoDir, 'backend/models/orderModel.js', `
export function queryOrdersFromDb(db) {
  return db.collection('orders').get();
}
`)

  writeRepoFile(jsRepoDir, 'backend/services/orderService.js', `
import { queryOrdersFromDb } from '../models/orderModel.js';
export function fetchOrders(db) {
  return queryOrdersFromDb(db);
}
`)

  writeRepoFile(jsRepoDir, 'backend/controllers/orderController.js', `
import { fetchOrders } from '../services/orderService.js';
export function listOrders(req, res) {
  if (!req.user) {
    return res.status(401).json({ error: 'unauthorized' });
  }
  try {
    return res.json(fetchOrders(req.db));
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
`)

  writeRepoFile(jsRepoDir, 'backend/routes/orderRoutes.js', `
import express from 'express';
import { listOrders } from '../controllers/orderController.js';
const router = express.Router();
router.get('/api/orders', listOrders);
export default router;
`)

  writeRepoFile(jsRepoDir, 'backend/broken/dynamicCases.js', `
import { missingFn } from './doesNotExist.js';
export function runDynamic(modName, obj, key) {
  import(modName);
  return obj[key]();
}
`)

  writeRepoFile(jsRepoDir, 'backend/broken/syntaxErr.js', `
export function broken( {
  return 1;
}
`)

  writeRepoFile(jsRepoDir, 'README.md', '# Synthetic Full-Stack Test Repo\n')

  // ── 2. Synthetic Python FastAPI / ML Repository ────────────────────────────
  writeRepoFile(pyRepoDir, 'app/model.py', `
def load_weights(path):
    return path

def run_inference(x):
    w = load_weights("weights.bin")
    return eval("x")
`)

  writeRepoFile(pyRepoDir, 'app/main.py', `
from fastapi import FastAPI
from app.model import run_inference

app = FastAPI()

@app.get("/predict")
def predict_endpoint(x: int):
    return run_inference(x)
`)

  // ── 3. Empty / Non-Code Repository ─────────────────────────────────────────
  writeRepoFile(emptyRepoDir, 'NOTES.txt', 'Just plain text, no code.')

  const jsRepo = { id: 'cf-js-1', name: 'orders-app', fullName: 'org/orders-app', localPath: jsRepoDir }
  const pyRepo = { id: 'cf-py-1', name: 'ml-api', fullName: 'org/ml-api', localPath: pyRepoDir }
  const emptyRepo = { id: 'cf-empty-1', name: 'docs-only', fullName: 'org/docs-only', localPath: emptyRepoDir }

  workspace(user1Id).repos = [jsRepo, pyRepo, emptyRepo]
  workspace(user2Id).repos = []

  await t.test('1. JS/TS Repo: extracts real imports, calls, routes, handlers, DB ops & unresolved', async () => {
    const analysis = await analyzeRepositoryCodeFlow(jsRepo, user1Id, jsRepoDir)

    // Verify no hardcoded template artifacts
    const rawJson = JSON.stringify(analysis)
    assert.ok(!rawJson.includes('campus-lost-found'), 'Must never contain hardcoded campus-lost-found')
    assert.ok(!rawJson.includes('routes/api.js'), 'Must never fabricate routes/api.js')

    // Real imports
    assert.ok(analysis.edges.some((e) =>
      e.relationshipType === 'imports' &&
      e.source === 'file:backend/controllers/orderController.js' &&
      e.target === 'file:backend/services/orderService.js'
    ), 'Should detect controller -> service import')

    // Controller -> Service & Service -> Model architectural edges
    assert.ok(analysis.edges.some((e) =>
      e.relationshipType === 'controller_to_service' &&
      e.sourceFile === 'backend/controllers/orderController.js'
    ), 'Should detect controller_to_service relationship')

    assert.ok(analysis.edges.some((e) =>
      e.relationshipType === 'service_to_model' &&
      e.sourceFile === 'backend/services/orderService.js'
    ), 'Should detect service_to_model relationship')

    // Route & Handler
    assert.ok(analysis.edges.some((e) =>
      e.relationshipType === 'exposes_route' &&
      e.sourceFile === 'backend/routes/orderRoutes.js' &&
      e.sourceLine === 5
    ), 'Should detect GET /api/orders route at exact line 5')

    assert.ok(analysis.edges.some((e) =>
      e.relationshipType === 'handles_route' &&
      e.target.includes('listOrders')
    ), 'Should link GET /api/orders -> listOrders handler')

    // Cross-file function call: listOrders -> fetchOrders -> queryOrdersFromDb
    assert.ok(analysis.edges.some((e) =>
      e.relationshipType === 'calls' &&
      e.source.includes('listOrders') &&
      e.target.includes('fetchOrders')
    ), 'Should detect listOrders() -> fetchOrders() cross-file call')

    assert.ok(analysis.edges.some((e) =>
      e.relationshipType === 'calls' &&
      e.source.includes('fetchOrders') &&
      e.target.includes('queryOrdersFromDb')
    ), 'Should detect fetchOrders() -> queryOrdersFromDb() cross-file call')

    // Frontend HTTP call matched to Backend route
    assert.ok(analysis.edges.some((e) =>
      e.relationshipType === 'http_request' &&
      e.sourceFile === 'frontend/src/api.ts'
    ), 'Should link loadOrders() fetch("/api/orders") to GET /api/orders')

    // DB Operation
    assert.ok(analysis.edges.some((e) =>
      e.relationshipType === 'db_operation' &&
      e.sourceFile === 'backend/models/orderModel.js' &&
      e.target.includes('orders')
    ), 'Should detect Firestore collection("orders") DB operation')

    // Unresolved relationships recorded honestly
    assert.ok(analysis.unresolvedRelationships.some((u) =>
      u.filePath === 'frontend/src/api.ts' && u.targetExpression.includes('/api/nonexistent-endpoint')
    ), 'Unmatched HTTP endpoint must be recorded as unresolved')

    assert.ok(analysis.unresolvedRelationships.some((u) =>
      u.filePath === 'backend/broken/dynamicCases.js' && u.targetExpression === './doesNotExist.js'
    ), 'Missing relative import must be recorded as unresolved')

    assert.ok(analysis.unresolvedRelationships.some((u) =>
      u.filePath === 'backend/broken/dynamicCases.js' && u.reason.toLowerCase().includes('dynamic import')
    ), 'Dynamic import(modName) must be recorded as unresolved')

    assert.ok(analysis.unresolvedRelationships.some((u) =>
      u.filePath === 'backend/broken/dynamicCases.js' && u.reason.toLowerCase().includes('computed property')
    ), 'Dynamic obj[key]() must be recorded as unresolved')

    // Parse error & unsupported file recorded honestly
    assert.ok(analysis.parseErrors.some((pe) => pe.filePath === 'backend/broken/syntaxErr.js'), 'Syntax error file must be reported')
    assert.ok(analysis.unsupportedFiles.some((uf) => uf.path === 'README.md'), 'Markdown file must be listed in unsupportedFiles')

    // Real flow trace contains AST branches and error handling
    const orderFlow = analysis.flows.find((f) => f.apiEndpoint.includes('/api/orders'))
    assert.ok(orderFlow, 'Should produce real flow for /api/orders')
    const controllerStep = orderFlow.nodes.find((n) => n.filePath === 'backend/controllers/orderController.js')
    assert.ok(controllerStep, 'Order flow must include real orderController.js step')
    assert.ok(controllerStep.branchConditions.some((b) => b.includes('!req.user')), 'Must extract real if (!req.user) branch')
    assert.match(controllerStep.errorHandling, /try\/catch/i)
  })

  await t.test('2. Python FastAPI Repo: extracts Python AST routes, cross-file calls & dynamic eval', async () => {
    const analysis = await analyzeRepositoryCodeFlow(pyRepo, user1Id, pyRepoDir)

    assert.ok(analysis.nodes.some((n) => n.nodeType === 'route' && n.name === 'GET /predict'), 'Should extract @app.get("/predict")')
    assert.ok(analysis.edges.some((e) =>
      e.relationshipType === 'imports' &&
      e.source === 'file:app/main.py' &&
      e.target === 'file:app/model.py'
    ), 'Should resolve Python import app.model')
    assert.ok(analysis.edges.some((e) =>
      e.relationshipType === 'calls' &&
      e.source.includes('predict_endpoint') &&
      e.target.includes('run_inference')
    ), 'Should detect predict_endpoint -> run_inference cross-file call')
    assert.ok(analysis.edges.some((e) =>
      e.relationshipType === 'calls' &&
      e.source.includes('run_inference') &&
      e.target.includes('load_weights')
    ), 'Should detect run_inference -> load_weights call')
    assert.ok(analysis.unresolvedRelationships.some((u) =>
      u.filePath === 'app/model.py' && u.targetExpression === 'eval'
    ), 'Dynamic eval() in Python must be marked unresolved')
  })

  await t.test('3. Empty / Non-Code Repo: returns honest empty flows with zero fabricated nodes', async () => {
    const analysis = await analyzeRepositoryCodeFlow(emptyRepo, user1Id, emptyRepoDir)
    assert.equal(analysis.flows.length, 0)
    assert.equal(analysis.nodes.length, 0)
    assert.equal(analysis.edges.length, 0)
    assert.ok(analysis.unsupportedFiles.some((u) => u.path === 'NOTES.txt'))
  })

  await t.test('4. Cache Key & Revision Invalidation: cache hit then invalidates on file change', async () => {
    clearCodeFlowCache()
    const first = await analyzeRepositoryCodeFlow(pyRepo, user1Id, pyRepoDir)
    assert.equal(first.cacheHit, false)
    const second = await analyzeRepositoryCodeFlow(pyRepo, user1Id, pyRepoDir)
    assert.equal(second.cacheHit, true)

    // Modify file on disk -> revisionHash changes -> cache automatically invalidates
    writeRepoFile(pyRepoDir, 'app/extra.py', 'def helper_new():\n    return 42\n')
    const third = await analyzeRepositoryCodeFlow(pyRepo, user1Id, pyRepoDir)
    assert.equal(third.cacheHit, false)
    assert.notEqual(third.revisionHash, first.revisionHash)
    assert.ok(third.nodes.some((n) => n.name === 'helper_new'))
  })

  await t.test('5. HTTP API Security & Multi-Tenant Isolation', async () => {
    // Missing repoId -> 400
    const missingRes = await fetch(`${baseUrl}/api/code-flow/graph`, {
      headers: { Authorization: `Bearer ${token1}` }
    })
    assert.equal(missingRes.status, 400)

    // User 2 cannot access User 1 repo -> 404
    const crossUserRes = await fetch(`${baseUrl}/api/code-flow/graph?repoId=${jsRepo.id}`, {
      headers: { Authorization: `Bearer ${token2}` }
    })
    assert.equal(crossUserRes.status, 404)

    // User 1 gets real graph for their repo
    const okRes = await fetch(`${baseUrl}/api/code-flow/graph?repoId=${jsRepo.id}`, {
      headers: { Authorization: `Bearer ${token1}` }
    })
    assert.equal(okRes.status, 200)
    const okJson = await okRes.json()
    assert.equal(okJson.success, true)
    assert.equal(okJson.data.repositoryId, jsRepo.id)
    assert.ok(okJson.data.summary.totalEdges > 0)

    // Switch to Repo B (pyRepo) -> returns only Repo B files & functions, zero Repo A leakage
    const switchRes = await fetch(`${baseUrl}/api/code-flow/graph?repoId=${pyRepo.id}`, {
      headers: { Authorization: `Bearer ${token1}` }
    })
    assert.equal(switchRes.status, 200)
    const switchJson = await switchRes.json()
    assert.equal(switchJson.data.repositoryId, pyRepo.id)
    assert.ok(switchJson.data.files.some((f) => f.path.endsWith('.py')))
    assert.ok(!switchJson.data.files.some((f) => f.path.includes('orders')))
    assert.ok(!switchJson.data.nodes.some((n) => n.name === 'loadOrders'))
  })

  await t.test('6. Live Snippet AST Analyzer returns real functions, calls, imports & parse errors', () => {
    const res = analyzeFileAST('import x from "./y";\nfunction a() { return b(); }\nfunction b() { return 1; }', 'sample.js')
    assert.equal(res.functions.length, 2)
    assert.equal(res.calls.length, 1)
    assert.equal(res.calls[0].caller, 'a')
    assert.equal(res.calls[0].callee, 'b')
    assert.equal(res.imports.length, 1)

    const bad = analyzeFileAST('function broken( {', 'bad.js')
    assert.ok(bad.error, 'Syntax error snippet must report error')

    const pyBad = analyzeFileAST('def broken_py(:\n    pass', 'bad.py')
    assert.ok(pyBad.error, 'Python syntax error snippet must report real AST error')
  })

  await t.test('7. Inline Express route handlers link routes -> handlers -> DB & file-details blocks traversal', async () => {
    const inlineRepoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'syncops-cf-inline-'))
    try {
      writeRepoFile(
        inlineRepoDir,
        'server.js',
        `const express = require('express');
const apiRouter = express.Router();
apiRouter.get('/api/widgets', async (req, res) => {
  return Widget.find({ active: true });
});`
      )
      const graph = await analyzeRepositoryCodeFlow({ id: 99123, name: 'inline-routes', fullName: 't/inline-routes' }, user1Id, inlineRepoDir, { force: true })
      assert.ok(graph.edges.some((e) => e.relationshipType === 'handles_route' && e.evidence.includes('/api/widgets')))
      assert.ok(graph.edges.some((e) => e.relationshipType === 'db_operation' && e.evidence.includes('Widget')))

      // Traversal outside authorized repo must be rejected (404)
      const travRes = await fetch(`${baseUrl}/api/file-flow/file-details?repoId=${jsRepo.id}&path=../../backend/.env`, {
        headers: { Authorization: `Bearer ${token1}` }
      })
      assert.equal(travRes.status, 404)
    } finally {
      fs.rmSync(inlineRepoDir, { recursive: true, force: true })
    }
  })
})
