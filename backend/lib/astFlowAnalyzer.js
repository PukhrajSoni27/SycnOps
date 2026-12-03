/**
 * astFlowAnalyzer.js
 *
 * Genuine Language-Aware Code Flow & AST Relationship Analyzer for SyncOps.
 *
 * Parses the selected repository's actual source files on disk without executing
 * repository code, extracting:
 *  - Files and modules (with layer inference from real directory/role)
 *  - Imports, exports, and unresolved module references
 *  - Classes, inheritance, functions, and methods (with line numbers & params)
 *  - Intra-file and cross-file function call relationships
 *  - HTTP routes, handlers, and frontend API calls (static vs inferred)
 *  - Controller-to-service and service-to-model relationships (evidence-backed only)
 *  - Database operations where statically detectable
 *  - Dynamic/unresolved relationships with explicit reasons
 *
 * All caches are strictly isolated by userId + repositoryId + source revision hash.
 */

import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { spawnSync } from 'child_process'
import * as babelParser from '@babel/parser'
import babelTraverse from '@babel/traverse'
import { VENDOR_AND_BUILD_DIRS } from './universalProjectDetector.js'

const traverse = babelTraverse.default || babelTraverse

// User + repo isolated cache: `${userId}:${repoId}` -> { revisionHash, data }
const codeFlowCache = new Map()

const JS_TS_EXTS = new Set(['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs'])
const PYTHON_EXTS = new Set(['.py', '.pyw'])
const STRUCTURAL_EXTS = new Map([
  ['.java', 'Java'],
  ['.kt', 'Kotlin'],
  ['.go', 'Go'],
  ['.rs', 'Rust'],
  ['.php', 'PHP'],
  ['.rb', 'Ruby'],
  ['.c', 'C'],
  ['.cpp', 'C++'],
  ['.cc', 'C++'],
  ['.cs', 'C#'],
  ['.swift', 'Swift']
])

const LANGUAGE_NAMES = {
  '.js': 'JavaScript',
  '.jsx': 'JavaScript (React)',
  '.ts': 'TypeScript',
  '.tsx': 'TypeScript (React)',
  '.mjs': 'JavaScript',
  '.cjs': 'JavaScript',
  '.py': 'Python',
  '.pyw': 'Python',
  '.java': 'Java',
  '.kt': 'Kotlin',
  '.go': 'Go',
  '.rs': 'Rust',
  '.php': 'PHP',
  '.rb': 'Ruby',
  '.c': 'C',
  '.cpp': 'C++',
  '.cc': 'C++',
  '.cs': 'C#',
  '.swift': 'Swift',
  '.json': 'JSON',
  '.yaml': 'YAML',
  '.yml': 'YAML',
  '.html': 'HTML',
  '.css': 'CSS',
  '.scss': 'SCSS',
  '.sql': 'SQL',
  '.md': 'Markdown'
}

const SKIP_BINARY_EXTS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.ico', '.svg', '.webp', '.woff', '.woff2',
  '.ttf', '.eot', '.mp3', '.mp4', '.zip', '.tar', '.gz', '.pdf', '.exe', '.dll',
  '.so', '.dylib', '.pyc', '.class', '.jar', '.lock', '.db', '.sqlite'
])

const MAX_CODE_FILES = 600
const MAX_FILE_BYTES = 512 * 1024

/**
 * Normalizes an API route path for cross-layer matching (:id / {id} -> :param).
 */
export function normalizeApiRoute(route) {
  if (!route || typeof route !== 'string') return ''
  let cleaned = route.split('?')[0].trim().replace(/\/+$/, '')
  if (!cleaned.startsWith('/')) cleaned = '/' + cleaned
  return cleaned
    .replace(/:[a-zA-Z0-9_]+/g, ':param')
    .replace(/\{[a-zA-Z0-9_]+\}/g, ':param')
}

function inferLayerFromPath(relPath, parsed = {}) {
  const lower = relPath.toLowerCase()
  if (/(^|\/)(controllers?|handlers?)(\/|$)/.test(lower) || /controller\./i.test(lower)) return 'controller'
  if (/(^|\/)(services?|usecases?)(\/|$)/.test(lower) || /service\./i.test(lower)) return 'service'
  if (/(^|\/)(models?|entities?|schemas?)(\/|$)/.test(lower) || /model\./i.test(lower)) return 'model'
  if (/(^|\/)(routes?|routers?|endpoints?|api)(\/|$)/.test(lower) || /route(s)?\./i.test(lower)) return 'route'
  if (/(^|\/)(db|database|repositories|dao)(\/|$)/.test(lower)) return 'database'
  if (/(^|\/)(middleware|middlewares)(\/|$)/.test(lower)) return 'middleware'
  if (/(^|\/)(frontend|client|pages|components|views|ui)(\/|$)/.test(lower) || /\.(tsx|jsx)$/.test(lower)) return 'frontend'
  if (parsed.routes?.length > 0) return 'route'
  if (parsed.dbOperations?.length > 0) return 'database'
  return 'module'
}

function isConfinedPath(baseDir, targetPath) {
  const resolvedBase = path.resolve(baseDir)
  const resolvedTarget = path.resolve(targetPath)
  const rel = path.relative(resolvedBase, resolvedTarget)
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))
}

/**
 * Reads a bounded snippet around targetLine strictly within repoDir.
 */
function extractSnippet(repoDir, relPath, targetLine = 1, radius = 4) {
  try {
    const absPath = path.resolve(repoDir, relPath)
    if (!isConfinedPath(repoDir, absPath) || !fs.existsSync(absPath)) {
      return ''
    }
    const content = fs.readFileSync(absPath, 'utf8')
    const lines = content.split(/\r?\n/)
    const lineIdx = Math.max(0, (targetLine || 1) - 1)
    const start = Math.max(0, lineIdx - radius)
    const end = Math.min(lines.length - 1, lineIdx + radius)
    return lines.slice(start, end + 1).join('\n')
  } catch {
    return ''
  }
}

/**
 * Walks repository source files safely, excluding vendor/build/secret files.
 */
function discoverRepositoryFiles(repoDir) {
  const normRoot = path.resolve(repoDir)
  const supported = []
  const unsupported = []

  function walk(currentDir) {
    if (supported.length + unsupported.length >= MAX_CODE_FILES * 2) return
    let entries = []
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true })
    } catch {
      return
    }
    entries.sort((a, b) => a.name.localeCompare(b.name))

    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue
      if (VENDOR_AND_BUILD_DIRS.has(entry.name)) continue
      if (entry.name.startsWith('.') && entry.name !== '.env.example') continue

      const fullPath = path.join(currentDir, entry.name)
      const relPath = path.relative(normRoot, fullPath).replace(/\\/g, '/')

      if (entry.isDirectory()) {
        walk(fullPath)
        continue
      }

      if (!entry.isFile()) continue
      if (entry.name.endsWith('.env') || entry.name === 'backend.env' || entry.name === 'package-lock.json') continue

      const ext = path.extname(entry.name).toLowerCase()
      if (SKIP_BINARY_EXTS.has(ext)) continue

      let stat
      try {
        stat = fs.statSync(fullPath)
      } catch {
        continue
      }
      if (stat.size > MAX_FILE_BYTES) {
        unsupported.push({
          path: relPath,
          language: LANGUAGE_NAMES[ext] || ext || 'Unknown',
          reason: `File exceeds ${Math.round(MAX_FILE_BYTES / 1024)}KB static parse limit`
        })
        continue
      }

      if (JS_TS_EXTS.has(ext) || PYTHON_EXTS.has(ext) || STRUCTURAL_EXTS.has(ext)) {
        if (supported.length < MAX_CODE_FILES) {
          supported.push({ fullPath, relPath, ext, size: stat.size, mtimeMs: stat.mtimeMs })
        }
      } else {
        unsupported.push({
          path: relPath,
          language: LANGUAGE_NAMES[ext] || (ext ? ext.slice(1).toUpperCase() : 'Text'),
          reason: 'Static call-graph parsing is not supported for this file format'
        })
      }
    }
  }

  walk(normRoot)
  return { supported, unsupported }
}

/**
 * Computes a deterministic source revision hash for cache invalidation.
 */
export function computeRepoRevisionHash(repoDir, discoveredFiles = null) {
  const hash = crypto.createHash('sha256')
  try {
    const headPath = path.join(repoDir, '.git', 'HEAD')
    if (fs.existsSync(headPath)) {
      hash.update(fs.readFileSync(headPath, 'utf8').trim())
    }
  } catch {}

  const files = discoveredFiles || discoverRepositoryFiles(repoDir).supported
  for (const f of files) {
    hash.update(`${f.relPath}:${f.size}:${f.mtimeMs}:`)
    try {
      hash.update(fs.readFileSync(f.fullPath))
    } catch {}
    hash.update(';')
  }
  return hash.digest('hex').slice(0, 24)
}

export function clearCodeFlowCache(userId = null, repoId = null) {
  if (userId && repoId) {
    codeFlowCache.delete(`${userId}:${repoId}`)
    return
  }
  if (userId) {
    for (const key of codeFlowCache.keys()) {
      if (key.startsWith(`${userId}:`)) codeFlowCache.delete(key)
    }
    return
  }
  codeFlowCache.clear()
}

function paramName(p) {
  if (!p) return 'param'
  if (p.type === 'Identifier') return p.name
  if (p.type === 'AssignmentPattern' && p.left?.type === 'Identifier') return p.left.name
  if (p.type === 'RestElement' && p.argument?.type === 'Identifier') return `...${p.argument.name}`
  if (p.type === 'ObjectPattern') return '{...}'
  if (p.type === 'ArrayPattern') return '[...]'
  if (p.type === 'TSParameterProperty' && p.parameter) return paramName(p.parameter)
  return 'param'
}

function getCalleeInfo(callee) {
  if (!callee) return { name: null, object: null, isDynamic: false }
  if (callee.type === 'Identifier') {
    return { name: callee.name, object: null, isDynamic: false }
  }
  if (callee.type === 'MemberExpression') {
    const objName = callee.object?.type === 'Identifier'
      ? callee.object.name
      : (callee.object?.type === 'ThisExpression' ? 'this' : (callee.object?.property?.name || null))
    if (callee.computed) {
      return { name: null, object: objName, isDynamic: true }
    }
    return { name: callee.property?.name || null, object: objName, isDynamic: false }
  }
  return { name: null, object: null, isDynamic: false }
}

function describeCondition(testNode, code) {
  if (!testNode || testNode.start == null || testNode.end == null) return 'conditional branch'
  const raw = code.slice(testNode.start, testNode.end).replace(/\s+/g, ' ').trim()
  return raw.length > 80 ? raw.slice(0, 77) + '...' : raw
}

/**
 * Parses a JS/TS/JSX/TSX file via Babel AST without executing any code.
 */
function parseJsTsFile(relPath, code, ext) {
  const language = LANGUAGE_NAMES[ext] || 'JavaScript'
  const result = {
    path: relPath,
    name: path.basename(relPath),
    ext,
    language,
    parser: '@babel/parser',
    linesCount: code.split(/\r?\n/).length,
    sizeBytes: Buffer.byteLength(code, 'utf8'),
    imports: [],
    exports: [],
    classes: [],
    functions: [],
    routes: [],
    apiCalls: [],
    dbOperations: [],
    unresolved: [],
    parseError: null
  }

  let ast
  try {
    ast = babelParser.parse(code, {
      sourceType: 'unambiguous',
      allowReturnOutsideFunction: true,
      plugins: [
        'jsx',
        'typescript',
        'asyncGenerators',
        'classProperties',
        'classPrivateProperties',
        'classPrivateMethods',
        'decorators-legacy',
        'dynamicImport',
        'objectRestSpread',
        'optionalChaining',
        'nullishCoalescingOperator',
        'topLevelAwait'
      ]
    })
  } catch (err) {
    result.parseError = {
      filePath: relPath,
      language,
      line: err.loc?.line || 1,
      message: err.message
    }
    return result
  }

  const fnStack = []
  const classStack = []
  const fnByKey = new Map()
  const inlineRouteHandlers = new Map() // AST node start position -> route metadata

  const isRouteCallee = (callee) =>
    callee?.type === 'MemberExpression' &&
    ['get', 'post', 'put', 'delete', 'patch'].includes(callee.property?.name) &&
    /(app|router|fastify|server|route)$/i.test(callee.object?.name || '')

  const routeHandlerName = (method, routePath, line) =>
    `route:${method} ${routePath}@L${line}`

  const registerFunction = (name, kind, node, params = []) => {
    const line = node.loc?.start.line || 1
    const endLine = node.loc?.end.line || line
    const cls = classStack[classStack.length - 1]
    const fullName = cls && kind === 'method' ? `${cls.name}.${name}` : name
    const entry = {
      name: fullName,
      shortName: name,
      kind,
      line,
      endLine,
      async: Boolean(node.async),
      params: params.map(paramName),
      calls: [],
      branches: [],
      hasTryCatch: false,
      throwsErrors: false
    }
    const key = `${fullName}:${line}`
    if (!fnByKey.has(key)) {
      fnByKey.set(key, entry)
      result.functions.push(entry)
    }
    return fnByKey.get(key)
  }

  const currentFn = () => {
    for (let i = fnStack.length - 1; i >= 0; i--) {
      if (fnStack[i]) return fnStack[i]
    }
    return null
  }

  traverse(ast, {
    ImportDeclaration(p) {
      const source = p.node.source?.value
      const line = p.node.loc?.start.line || 1
      const specifiers = (p.node.specifiers || []).map((s) => ({
        local: s.local?.name || '',
        imported: s.type === 'ImportDefaultSpecifier'
          ? 'default'
          : (s.type === 'ImportNamespaceSpecifier' ? '*' : (s.imported?.name || s.imported?.value || s.local?.name || ''))
      }))
      if (source) {
        result.imports.push({ source, specifiers, line, isDynamic: false })
      }
    },

    ImportExpression(p) {
      const line = p.node.loc?.start.line || 1
      const enclosing = currentFn()
      const arg = p.node.source
      if (arg && (arg.type === 'StringLiteral' || arg.type === 'Literal')) {
        result.imports.push({ source: arg.value, specifiers: [{ local: '*', imported: '*' }], line, isDynamic: true })
      } else {
        result.unresolved.push({
          filePath: relPath,
          sourceSymbol: enclosing?.name || '(top-level)',
          targetExpression: `import(${describeCondition(arg, code)})`,
          relationshipType: 'imports',
          line,
          reason: 'Dynamic import() expression cannot be statically resolved'
        })
      }
    },

    ExportNamedDeclaration(p) {
      const line = p.node.loc?.start.line || 1
      if (p.node.declaration) {
        if (p.node.declaration.declarations) {
          p.node.declaration.declarations.forEach((d) => {
            if (d.id?.name) result.exports.push({ name: d.id.name, localName: d.id.name, type: 'named', line })
          })
        } else if (p.node.declaration.id?.name) {
          result.exports.push({ name: p.node.declaration.id.name, localName: p.node.declaration.id.name, type: 'named', line })
        }
      }
      if (p.node.specifiers) {
        p.node.specifiers.forEach((s) => {
          const exportedName = s.exported?.name || s.exported?.value
          const localName = s.local?.name || exportedName
          if (exportedName) result.exports.push({ name: exportedName, localName, type: 'named', line })
        })
      }
    },

    ExportDefaultDeclaration(p) {
      const line = p.node.loc?.start.line || 1
      const localName = p.node.declaration?.id?.name || p.node.declaration?.name || 'default'
      result.exports.push({ name: 'default', localName, type: 'default', line })
    },

    ClassDeclaration: {
      enter(p) {
        const name = p.node.id?.name || 'AnonymousClass'
        const superClass = p.node.superClass?.name || (p.node.superClass?.property?.name || null)
        const cls = {
          name,
          superClass,
          line: p.node.loc?.start.line || 1,
          endLine: p.node.loc?.end.line || (p.node.loc?.start.line || 1),
          methods: []
        }
        result.classes.push(cls)
        classStack.push(cls)
      },
      exit() {
        classStack.pop()
      }
    },

    ClassMethod: {
      enter(p) {
        const methodName = p.node.key?.name || p.node.key?.value || 'method'
        const fn = registerFunction(methodName, 'method', p.node, p.node.params || [])
        const cls = classStack[classStack.length - 1]
        if (cls) cls.methods.push({ name: methodName, line: fn.line, endLine: fn.endLine, params: fn.params })
        fnStack.push(fn)
      },
      exit() {
        fnStack.pop()
      }
    },

    FunctionDeclaration: {
      enter(p) {
        const name = p.node.id?.name || 'anonymous'
        const fn = registerFunction(name, 'function', p.node, p.node.params || [])
        fnStack.push(fn)
      },
      exit() {
        fnStack.pop()
      }
    },

    ArrowFunctionExpression: {
      enter(p) {
        const parent = p.parent
        let name = null
        if (parent?.type === 'VariableDeclarator' && parent.id?.name) {
          name = parent.id.name
        } else if (parent?.type === 'AssignmentExpression' && parent.left?.property?.name) {
          name = parent.left.property.name
        } else if (parent?.type === 'ObjectProperty' && (parent.key?.name || parent.key?.value)) {
          name = parent.key.name || parent.key.value
        } else if (parent?.type === 'CallExpression' && isRouteCallee(parent.callee)) {
          const firstArg = parent.arguments?.[0]
          if (firstArg && (firstArg.type === 'StringLiteral' || firstArg.type === 'Literal') && String(firstArg.value).startsWith('/')) {
            const method = parent.callee.property.name.toUpperCase()
            const line = p.node.loc?.start.line || parent.loc?.start.line || 1
            name = routeHandlerName(method, firstArg.value, line)
            inlineRouteHandlers.set(p.node.start, name)
          }
        }
        if (name) {
          const fn = registerFunction(name, 'arrow', p.node, p.node.params || [])
          fnStack.push(fn)
        } else {
          fnStack.push(null)
        }
      },
      exit() {
        fnStack.pop()
      }
    },

    FunctionExpression: {
      enter(p) {
        const parent = p.parent
        let name = p.node.id?.name || null
        if (!name && parent?.type === 'VariableDeclarator' && parent.id?.name) {
          name = parent.id.name
        } else if (!name && parent?.type === 'ObjectProperty' && (parent.key?.name || parent.key?.value)) {
          name = parent.key.name || parent.key.value
        } else if (!name && parent?.type === 'AssignmentExpression' && parent.left?.property?.name) {
          name = parent.left.property.name
        } else if (!name && parent?.type === 'CallExpression' && isRouteCallee(parent.callee)) {
          const firstArg = parent.arguments?.[0]
          if (firstArg && (firstArg.type === 'StringLiteral' || firstArg.type === 'Literal') && String(firstArg.value).startsWith('/')) {
            const method = parent.callee.property.name.toUpperCase()
            const line = p.node.loc?.start.line || parent.loc?.start.line || 1
            name = routeHandlerName(method, firstArg.value, line)
            inlineRouteHandlers.set(p.node.start, name)
          }
        }
        if (name) {
          const fn = registerFunction(name, 'function', p.node, p.node.params || [])
          fnStack.push(fn)
        } else {
          fnStack.push(null)
        }
      },
      exit() {
        fnStack.pop()
      }
    },

    AssignmentExpression(p) {
      // CommonJS exports.foo = fn / module.exports = { foo }
      const line = p.node.loc?.start.line || 1
      const left = p.node.left
      if (left?.type === 'MemberExpression' && left.object?.name === 'exports' && left.property?.name) {
        const expName = left.property.name
        const localName = p.node.right?.type === 'Identifier' ? p.node.right.name : expName
        result.exports.push({ name: expName, localName, type: 'named', line })
      } else if (
        left?.type === 'MemberExpression' &&
        left.object?.name === 'module' &&
        left.property?.name === 'exports'
      ) {
        if (p.node.right?.type === 'ObjectExpression') {
          for (const prop of p.node.right.properties || []) {
            const expName = prop.key?.name || prop.key?.value
            const localName = prop.value?.type === 'Identifier' ? prop.value.name : expName
            if (expName) result.exports.push({ name: expName, localName, type: 'named', line })
          }
        } else if (p.node.right?.type === 'Identifier') {
          result.exports.push({ name: 'default', localName: p.node.right.name, type: 'default', line })
        }
      }
    },

    IfStatement(p) {
      const fn = currentFn()
      if (fn && fn.branches.length < 12) {
        fn.branches.push(`if (${describeCondition(p.node.test, code)})`)
      }
    },

    SwitchStatement(p) {
      const fn = currentFn()
      if (fn && fn.branches.length < 12) {
        fn.branches.push(`switch (${describeCondition(p.node.discriminant, code)})`)
      }
    },

    TryStatement() {
      const fn = currentFn()
      if (fn) fn.hasTryCatch = true
    },

    ThrowStatement() {
      const fn = currentFn()
      if (fn) fn.throwsErrors = true
    },

    CallExpression(p) {
      const callee = p.node.callee
      const line = p.node.loc?.start.line || 1
      const enclosing = currentFn()

      // Dynamic import('...') or import(expr)
      if (callee.type === 'Import') {
        const arg = p.node.arguments[0]
        if (arg && (arg.type === 'StringLiteral' || arg.type === 'Literal')) {
          result.imports.push({ source: arg.value, specifiers: [{ local: '*', imported: '*' }], line, isDynamic: true })
        } else {
          result.unresolved.push({
            filePath: relPath,
            sourceSymbol: enclosing?.name || '(top-level)',
            targetExpression: describeCondition(arg, code),
            relationshipType: 'imports',
            line,
            reason: 'Dynamic import() expression cannot be statically resolved'
          })
        }
        return
      }

      // CommonJS require(...)
      if (callee.type === 'Identifier' && callee.name === 'require' && p.node.arguments.length > 0) {
        const arg = p.node.arguments[0]
        if (arg && (arg.type === 'StringLiteral' || arg.type === 'Literal')) {
          let specifiers = []
          if (p.parent?.type === 'VariableDeclarator') {
            if (p.parent.id?.type === 'Identifier') {
              specifiers = [{ local: p.parent.id.name, imported: 'default' }]
            } else if (p.parent.id?.type === 'ObjectPattern') {
              specifiers = (p.parent.id.properties || [])
                .map((prop) => ({
                  local: prop.value?.name || prop.key?.name || '',
                  imported: prop.key?.name || ''
                }))
                .filter((s) => s.local)
            }
          }
          result.imports.push({ source: arg.value, specifiers, line, isDynamic: false, isRequire: true })
        } else {
          result.unresolved.push({
            filePath: relPath,
            sourceSymbol: enclosing?.name || '(top-level)',
            targetExpression: `require(${describeCondition(arg, code)})`,
            relationshipType: 'imports',
            line,
            reason: 'Dynamic require() argument cannot be statically resolved'
          })
        }
        return
      }

      // Express/Fastify/Router route registration: app.get('/...', ...handlers)
      if (isRouteCallee(callee)) {
        const firstArg = p.node.arguments[0]
        if (firstArg && (firstArg.type === 'StringLiteral' || firstArg.type === 'Literal') && String(firstArg.value).startsWith('/')) {
          const method = callee.property.name.toUpperCase()
          const handlerNames = []
          for (const arg of p.node.arguments.slice(1)) {
            if (arg.type === 'Identifier') handlerNames.push(arg.name)
            else if (arg.type === 'MemberExpression' && arg.property?.name) {
              handlerNames.push(arg.object?.name ? `${arg.object.name}.${arg.property.name}` : arg.property.name)
            } else if (arg.type === 'ArrowFunctionExpression' || arg.type === 'FunctionExpression') {
              const argLine = arg.loc?.start.line || line
              const hName = inlineRouteHandlers.get(arg.start) || routeHandlerName(method, firstArg.value, argLine)
              handlerNames.push(hName)
            }
          }
          result.routes.push({
            method,
            rawPath: firstArg.value,
            normalizedPath: normalizeApiRoute(firstArg.value),
            handlerNames,
            line,
            file: relPath
          })
        }
      }

      // HTTP API client calls: fetch(), api(), axios.get/post(...)
      if (
        callee.type === 'Identifier' &&
        ['api', 'fetch', 'apiGet', 'apiPost'].includes(callee.name)
      ) {
        const firstArg = p.node.arguments[0]
        let endpoint = ''
        let isTemplateDynamic = false
        if (firstArg?.type === 'StringLiteral' || firstArg?.type === 'Literal') {
          endpoint = firstArg.value
        } else if (firstArg?.type === 'TemplateLiteral') {
          endpoint = firstArg.quasis.map((q) => q.value.raw).join(':param')
          isTemplateDynamic = firstArg.expressions?.length > 0
        }

        if (endpoint) {
          let method = callee.name === 'apiPost' ? 'POST' : 'GET'
          const secondArg = p.node.arguments[1]
          if (secondArg?.type === 'ObjectExpression') {
            const mProp = secondArg.properties.find((pr) => pr.key?.name === 'method' || pr.key?.value === 'method')
            if (mProp && (mProp.value?.type === 'StringLiteral' || mProp.value?.type === 'Literal')) {
              method = mProp.value.value.toUpperCase()
            }
          }
          let fullPath = endpoint.startsWith('/') ? endpoint : '/' + endpoint
          if (callee.name !== 'fetch' && !fullPath.startsWith('/api') && !fullPath.startsWith('http')) {
            fullPath = '/api' + fullPath
          }
          if (endpoint.startsWith('/') || callee.name === 'api' || callee.name === 'apiGet' || callee.name === 'apiPost') {
            result.apiCalls.push({
              method,
              rawEndpoint: endpoint,
              normalizedPath: normalizeApiRoute(fullPath),
              callerFunction: enclosing?.name || '(top-level)',
              isDynamic: isTemplateDynamic,
              line,
              file: relPath
            })
          }
        }
      } else if (
        callee.type === 'MemberExpression' &&
        callee.object?.name === 'axios' &&
        ['get', 'post', 'put', 'delete', 'patch'].includes(callee.property?.name)
      ) {
        const firstArg = p.node.arguments[0]
        if (firstArg?.type === 'StringLiteral' || firstArg?.type === 'Literal') {
          result.apiCalls.push({
            method: callee.property.name.toUpperCase(),
            rawEndpoint: firstArg.value,
            normalizedPath: normalizeApiRoute(firstArg.value),
            callerFunction: enclosing?.name || '(top-level)',
            isDynamic: false,
            line,
            file: relPath
          })
        }
      }

      // Database operations: Firestore db.collection('...'), Mongoose, Prisma, SQL
      if (
        callee.type === 'MemberExpression' &&
        callee.property?.name === 'collection' &&
        (callee.object?.name === 'db' || callee.object?.property?.name === 'db')
      ) {
        const firstArg = p.node.arguments[0]
        if (firstArg && (firstArg.type === 'StringLiteral' || firstArg.type === 'Literal')) {
          result.dbOperations.push({
            database: 'Firestore',
            collection: firstArg.value,
            op: 'collection',
            callerFunction: enclosing?.name || '(top-level)',
            line,
            file: relPath
          })
        }
      } else if (
        callee.type === 'MemberExpression' &&
        ['find', 'findOne', 'findById', 'create', 'updateOne', 'deleteOne', 'insertMany', 'save'].includes(callee.property?.name) &&
        callee.object?.name &&
        /^[A-Z]/.test(callee.object.name)
      ) {
        result.dbOperations.push({
          database: 'ORM / Model',
          collection: callee.object.name,
          op: callee.property.name,
          callerFunction: enclosing?.name || '(top-level)',
          line,
          file: relPath
        })
      } else if (
        callee.type === 'MemberExpression' &&
        ['query', 'execute'].includes(callee.property?.name) &&
        ['pool', 'db', 'conn', 'client', 'knex', 'sequelize'].includes((callee.object?.name || '').toLowerCase())
      ) {
        result.dbOperations.push({
          database: 'SQL Database',
          collection: callee.object.name,
          op: callee.property.name,
          callerFunction: enclosing?.name || '(top-level)',
          line,
          file: relPath
        })
      }

      // Function call tracking
      const { name: callName, object: callObj, isDynamic } = getCalleeInfo(callee)
      if (isDynamic) {
        result.unresolved.push({
          filePath: relPath,
          sourceSymbol: enclosing?.name || '(top-level)',
          targetExpression: `${callObj || 'expr'}[...]()` ,
          relationshipType: 'calls',
          line,
          reason: 'Dynamic computed property call cannot be statically resolved'
        })
      } else if (callName) {
        if (callName === 'eval' || callName === 'Function') {
          result.unresolved.push({
            filePath: relPath,
            sourceSymbol: enclosing?.name || '(top-level)',
            targetExpression: `${callName}(...)`,
            relationshipType: 'calls',
            line,
            reason: `Dynamic code evaluation (${callName}) cannot be statically traced`
          })
        } else if (enclosing) {
          enclosing.calls.push({ callee: callName, object: callObj, line })
        }
      }
    }
  })

  return result
}

const PYTHON_AST_SCRIPT = `
import ast, json, sys

files = json.loads(sys.stdin.read())
out = []

def get_name(node):
    if isinstance(node, ast.Name):
        return node.id
    if isinstance(node, ast.Attribute):
        parent = get_name(node.value)
        return f"{parent}.{node.attr}" if parent else node.attr
    return None

for item in files:
    rel = item["relPath"]
    path_abs = item["fullPath"]
    res = {
        "path": rel,
        "imports": [],
        "exports": [],
        "classes": [],
        "functions": [],
        "routes": [],
        "apiCalls": [],
        "dbOperations": [],
        "unresolved": [],
        "parseError": None,
        "linesCount": 0
    }
    try:
        if item.get("code") is not None:
            code = item["code"]
        else:
            with open(path_abs, "r", encoding="utf-8", errors="replace") as f:
                code = f.read()
        res["linesCount"] = len(code.splitlines())
        tree = ast.parse(code, filename=rel)
    except SyntaxError as e:
        res["parseError"] = {
            "filePath": rel,
            "language": "Python",
            "line": e.lineno or 1,
            "message": str(e.msg or e)
        }
        out.append(res)
        continue
    except Exception as e:
        res["parseError"] = {"filePath": rel, "language": "Python", "line": 1, "message": str(e)}
        out.append(res)
        continue

    class Visitor(ast.NodeVisitor):
        def __init__(self):
            self.fn_stack = []
            self.cls_stack = []

        def visit_Import(self, node):
            for alias in node.names:
                res["imports"].append({
                    "source": alias.name,
                    "specifiers": [{"local": alias.asname or alias.name.split(".")[0], "imported": "*"}],
                    "line": node.lineno,
                    "isDynamic": False
                })

        def visit_ImportFrom(self, node):
            mod = ("." * (node.level or 0)) + (node.module or "")
            specs = [{"local": a.asname or a.name, "imported": a.name} for a in node.names]
            res["imports"].append({
                "source": mod,
                "specifiers": specs,
                "line": node.lineno,
                "isDynamic": False
            })

        def visit_ClassDef(self, node):
            bases = [get_name(b) for b in node.bases if get_name(b)]
            cls = {
                "name": node.name,
                "superClass": bases[0] if bases else None,
                "line": node.lineno,
                "endLine": getattr(node, "end_lineno", node.lineno),
                "methods": []
            }
            res["classes"].append(cls)
            res["exports"].append({"name": node.name, "localName": node.name, "type": "class", "line": node.lineno})
            self.cls_stack.append(cls)
            self.generic_visit(node)
            self.cls_stack.pop()

        def _handle_fn(self, node, is_async=False):
            cls = self.cls_stack[-1] if self.cls_stack else None
            full_name = f"{cls['name']}.{node.name}" if cls else node.name
            params = [a.arg for a in node.args.args]
            fn = {
                "name": full_name,
                "shortName": node.name,
                "kind": "method" if cls else "function",
                "line": node.lineno,
                "endLine": getattr(node, "end_lineno", node.lineno),
                "async": is_async,
                "params": params,
                "calls": [],
                "branches": [],
                "hasTryCatch": False,
                "throwsErrors": False
            }
            if cls:
                cls["methods"].append({"name": node.name, "line": fn["line"], "endLine": fn["endLine"], "params": params})
            else:
                res["exports"].append({"name": node.name, "localName": node.name, "type": "function", "line": node.lineno})
            res["functions"].append(fn)

            for dec in getattr(node, "decorator_list", []):
                if isinstance(dec, ast.Call):
                    dname = get_name(dec.func) or ""
                    parts = dname.split(".")
                    if len(parts) >= 2 and parts[-1] in ("get", "post", "put", "delete", "patch", "route"):
                        if dec.args and isinstance(dec.args[0], ast.Constant) and isinstance(dec.args[0].value, str):
                            method = "GET" if parts[-1] == "route" else parts[-1].upper()
                            res["routes"].append({
                                "method": method,
                                "rawPath": dec.args[0].value,
                                "handlerNames": [full_name],
                                "line": dec.lineno,
                                "file": rel
                            })

            self.fn_stack.append(fn)
            self.generic_visit(node)
            self.fn_stack.pop()

        def visit_FunctionDef(self, node):
            self._handle_fn(node, False)

        def visit_AsyncFunctionDef(self, node):
            self._handle_fn(node, True)

        def visit_If(self, node):
            if self.fn_stack and len(self.fn_stack[-1]["branches"]) < 12:
                try:
                    cond = ast.unparse(node.test)[:77]
                except Exception:
                    cond = "condition"
                self.fn_stack[-1]["branches"].append(f"if {cond}")
            self.generic_visit(node)

        def visit_Try(self, node):
            if self.fn_stack:
                self.fn_stack[-1]["hasTryCatch"] = True
            self.generic_visit(node)

        def visit_Raise(self, node):
            if self.fn_stack:
                self.fn_stack[-1]["throwsErrors"] = True
            self.generic_visit(node)

        def visit_Call(self, node):
            full_call = get_name(node.func)
            enclosing = self.fn_stack[-1] if self.fn_stack else None
            if full_call:
                parts = full_call.split(".")
                callee = parts[-1]
                obj = ".".join(parts[:-1]) if len(parts) > 1 else None
                if callee in ("__import__", "import_module", "eval", "exec"):
                    res["unresolved"].append({
                        "filePath": rel,
                        "sourceSymbol": enclosing["name"] if enclosing else "(module)",
                        "targetExpression": full_call,
                        "relationshipType": "calls" if callee in ("eval", "exec") else "imports",
                        "line": node.lineno,
                        "reason": f"Dynamic Python call '{full_call}' cannot be statically resolved"
                    })
                else:
                    if callee == "collection" and obj and "db" in obj.lower():
                        if node.args and isinstance(node.args[0], ast.Constant) and isinstance(node.args[0].value, str):
                            res["dbOperations"].append({
                                "database": "Firestore",
                                "collection": node.args[0].value,
                                "op": "collection",
                                "callerFunction": enclosing["name"] if enclosing else "(module)",
                                "line": node.lineno,
                                "file": rel
                            })
                    elif callee in ("execute", "query", "commit", "find", "find_one", "insert_one") and obj:
                        res["dbOperations"].append({
                            "database": "Python DB / ORM",
                            "collection": obj,
                            "op": callee,
                            "callerFunction": enclosing["name"] if enclosing else "(module)",
                            "line": node.lineno,
                            "file": rel
                        })
                    if enclosing:
                        enclosing["calls"].append({"callee": callee, "object": obj, "line": node.lineno})
            self.generic_visit(node)

    Visitor().visit(tree)
    out.append(res)

print(json.dumps(out))
`

/**
 * Regex fallback for Python when python interpreter is unavailable.
 */
function parsePythonFallback(relPath, code) {
  const lines = code.split(/\r?\n/)
  const result = {
    path: relPath,
    name: path.basename(relPath),
    ext: '.py',
    language: 'Python',
    parser: 'python-structural-fallback',
    linesCount: lines.length,
    sizeBytes: Buffer.byteLength(code, 'utf8'),
    imports: [],
    exports: [],
    classes: [],
    functions: [],
    routes: [],
    apiCalls: [],
    dbOperations: [],
    unresolved: [],
    parseError: null
  }

  let currentFn = null
  lines.forEach((rawLine, idx) => {
    const lineNum = idx + 1
    const trimmed = rawLine.trim()
    if (!trimmed || trimmed.startsWith('#')) return

    const imp = trimmed.match(/^(?:from\s+(\.{0,3}[a-zA-Z0-9_.]*)\s+import\s+([a-zA-Z0-9_,\s*]+)|import\s+([a-zA-Z0-9_.,\s]+))/)
    if (imp) {
      const source = (imp[1] || imp[3] || '').trim()
      const specs = (imp[2] || imp[3] || '').split(',').map((s) => {
        const clean = s.trim().split(/\s+as\s+/)
        return { local: (clean[1] || clean[0] || '').trim(), imported: (clean[0] || '').trim() }
      }).filter((s) => s.local)
      result.imports.push({ source, specifiers: specs, line: lineNum, isDynamic: false })
      return
    }

    const clsMatch = trimmed.match(/^class\s+([a-zA-Z_][a-zA-Z0-9_]*)(?:\(([^)]*)\))?:/)
    if (clsMatch) {
      result.classes.push({ name: clsMatch[1], superClass: clsMatch[2]?.split(',')[0]?.trim() || null, line: lineNum, endLine: lineNum, methods: [] })
      result.exports.push({ name: clsMatch[1], localName: clsMatch[1], type: 'class', line: lineNum })
      return
    }

    const routeMatch = trimmed.match(/^@(?:app|router|bp)\.(get|post|put|delete|patch|route)\(\s*["']([^"']+)["']/)
    if (routeMatch) {
      result.routes.push({
        method: routeMatch[1] === 'route' ? 'GET' : routeMatch[1].toUpperCase(),
        rawPath: routeMatch[2],
        normalizedPath: normalizeApiRoute(routeMatch[2]),
        handlerNames: [],
        line: lineNum,
        file: relPath
      })
      return
    }

    const fnMatch = trimmed.match(/^(?:async\s+)?def\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([^)]*)\)/)
    if (fnMatch) {
      currentFn = {
        name: fnMatch[1],
        shortName: fnMatch[1],
        kind: 'function',
        line: lineNum,
        endLine: lineNum,
        async: trimmed.startsWith('async '),
        params: fnMatch[2].split(',').map((p) => p.trim().split(':')[0].trim()).filter(Boolean),
        calls: [],
        branches: [],
        hasTryCatch: false,
        throwsErrors: false
      }
      result.functions.push(currentFn)
      result.exports.push({ name: fnMatch[1], localName: fnMatch[1], type: 'function', line: lineNum })
      const lastRoute = result.routes[result.routes.length - 1]
      if (lastRoute && lineNum - lastRoute.line <= 3 && lastRoute.handlerNames.length === 0) {
        lastRoute.handlerNames.push(fnMatch[1])
      }
      return
    }

    if (currentFn) {
      if (trimmed.startsWith('if ') || trimmed.startsWith('elif ')) currentFn.branches.push(trimmed.slice(0, 75))
      if (trimmed.startsWith('try:') || trimmed.startsWith('except')) currentFn.hasTryCatch = true
      if (trimmed.startsWith('raise ')) currentFn.throwsErrors = true
      const callMatches = trimmed.matchAll(/(?:([a-zA-Z_][a-zA-Z0-9_]*)\.)?([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/g)
      for (const cm of callMatches) {
        if (!['if', 'elif', 'while', 'for', 'return', 'print', 'len', 'str', 'int', 'dict', 'list'].includes(cm[2])) {
          currentFn.calls.push({ callee: cm[2], object: cm[1] || null, line: lineNum })
        }
      }
    }
  })

  return result
}

function parsePythonFilesBatch(pyEntries) {
  if (pyEntries.length === 0) return new Map()
  const outMap = new Map()

  try {
    const payload = JSON.stringify(pyEntries.map((e) => ({ relPath: e.relPath, fullPath: e.fullPath })))
    const proc = spawnSync('python', ['-c', PYTHON_AST_SCRIPT], {
      input: payload,
      encoding: 'utf8',
      timeout: 15000,
      maxBuffer: 15 * 1024 * 1024,
      shell: false,
      windowsHide: true
    })

    if (proc.status === 0 && proc.stdout) {
      const parsedArr = JSON.parse(proc.stdout.trim())
      for (const item of parsedArr) {
        const entry = pyEntries.find((e) => e.relPath === item.path)
        item.routes = (item.routes || []).map((r) => ({ ...r, normalizedPath: normalizeApiRoute(r.rawPath) }))
        outMap.set(item.path, {
          ...item,
          name: path.basename(item.path),
          ext: '.py',
          language: 'Python',
          parser: 'python-ast',
          sizeBytes: entry?.size || 0
        })
      }
      return outMap
    }
  } catch {
    // Fall back to pure-JS structural parser below
  }

  for (const e of pyEntries) {
    try {
      const code = fs.readFileSync(e.fullPath, 'utf8')
      outMap.set(e.relPath, parsePythonFallback(e.relPath, code))
    } catch {}
  }
  return outMap
}

/**
 * Structural static parser for Java, Go, Rust, PHP, Ruby, Kotlin, Swift, C/C#/C++.
 */
function parseStructuralLanguageFile(relPath, code, ext) {
  const language = STRUCTURAL_EXTS.get(ext) || LANGUAGE_NAMES[ext] || 'Code'
  const lines = code.split(/\r?\n/)
  const result = {
    path: relPath,
    name: path.basename(relPath),
    ext,
    language,
    parser: `${language.toLowerCase()}-structural`,
    linesCount: lines.length,
    sizeBytes: Buffer.byteLength(code, 'utf8'),
    imports: [],
    exports: [],
    classes: [],
    functions: [],
    routes: [],
    apiCalls: [],
    dbOperations: [],
    unresolved: [],
    parseError: null
  }

  let currentFn = null
  let pendingRoute = null

  lines.forEach((raw, idx) => {
    const lineNum = idx + 1
    const t = raw.trim()
    if (!t || t.startsWith('//') || t.startsWith('/*') || t.startsWith('*') || t.startsWith('#')) return

    // Imports
    if (ext === '.java' || ext === '.kt') {
      const m = t.match(/^import\s+(?:static\s+)?([a-zA-Z0-9_.*]+)\s*;?/)
      if (m) result.imports.push({ source: m[1], specifiers: [{ local: m[1].split('.').pop(), imported: m[1].split('.').pop() }], line: lineNum, isDynamic: false })
      const rm = t.match(/^@(GetMapping|PostMapping|PutMapping|DeleteMapping|PatchMapping|RequestMapping)\(\s*(?:value\s*=\s*)?["']([^"']+)["']/)
      if (rm) {
        const method = rm[1] === 'RequestMapping' ? 'GET' : rm[1].replace('Mapping', '').toUpperCase()
        pendingRoute = { method, rawPath: rm[2], normalizedPath: normalizeApiRoute(rm[2]), handlerNames: [], line: lineNum, file: relPath }
        result.routes.push(pendingRoute)
      }
      if (t.includes('Class.forName(')) {
        result.unresolved.push({ filePath: relPath, sourceSymbol: currentFn?.name || relPath, targetExpression: 'Class.forName(...)', relationshipType: 'imports', line: lineNum, reason: 'Java reflection cannot be statically resolved' })
      }
    } else if (ext === '.go') {
      const m = t.match(/^import\s+["']([^"']+)["']/) || (t.startsWith('"') && t.match(/^"([^"]+)"/) )
      if (m) result.imports.push({ source: m[1], specifiers: [{ local: m[1].split('/').pop(), imported: '*' }], line: lineNum, isDynamic: false })
      const gm = t.match(/\.(GET|POST|PUT|DELETE|PATCH|HandleFunc)\(\s*["']([^"']+)["']\s*,\s*([a-zA-Z0-9_.]+)/)
      if (gm) {
        result.routes.push({
          method: gm[1] === 'HandleFunc' ? 'GET' : gm[1],
          rawPath: gm[2],
          normalizedPath: normalizeApiRoute(gm[2]),
          handlerNames: [gm[3]],
          line: lineNum,
          file: relPath
        })
      }
    } else if (ext === '.rs') {
      const m = t.match(/^(?:pub\s+)?(?:use|mod)\s+([a-zA-Z0-9_:{}*,\s]+);/)
      if (m) result.imports.push({ source: m[1].trim(), specifiers: [], line: lineNum, isDynamic: false })
    } else if (ext === '.rb') {
      const m = t.match(/^(?:require|require_relative)\s+['"]([^'"]+)['"]/)
      if (m) result.imports.push({ source: m[1], specifiers: [], line: lineNum, isDynamic: false })
    } else if (ext === '.php') {
      const m = t.match(/^(?:use\s+([a-zA-Z0-9_\\]+)|(?:require|include)(?:_once)?\s*\(?['"]([^'"]+)['"]\)?)\s*;/)
      if (m) result.imports.push({ source: m[1] || m[2], specifiers: [], line: lineNum, isDynamic: false })
    } else if (ext === '.c' || ext === '.cpp' || ext === '.cc') {
      const m = t.match(/^#include\s+[<"]([^>"]+)[>"]/)
      if (m) result.imports.push({ source: m[1], specifiers: [], line: lineNum, isDynamic: false })
    } else if (ext === '.cs') {
      const m = t.match(/^using\s+([a-zA-Z0-9_.]+)\s*;/)
      if (m) result.imports.push({ source: m[1], specifiers: [], line: lineNum, isDynamic: false })
    }

    // Class / Struct
    const cls = t.match(/^(?:public|private|protected|export|open|abstract|final|\s)*(?:class|struct|interface|trait)\s+([A-Z][a-zA-Z0-9_]*)(?:\s*(?:extends|implements|:)\s*([A-Z][a-zA-Z0-9_]*))?/)
    if (cls) {
      result.classes.push({ name: cls[1], superClass: cls[2] || null, line: lineNum, endLine: lineNum, methods: [] })
      result.exports.push({ name: cls[1], localName: cls[1], type: 'class', line: lineNum })
    }

    // Function / Method declarations across languages
    let fnMatch = null
    if (ext === '.go') fnMatch = t.match(/^func\s+(?:\([^)]+\)\s*)?([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([^)]*)\)/)
    else if (ext === '.rs') fnMatch = t.match(/^(?:pub\s+)?(?:async\s+)?fn\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([^)]*)\)/)
    else if (ext === '.rb') fnMatch = t.match(/^def\s+([a-zA-Z_][a-zA-Z0-9_!?]*)(?:\(([^)]*)\))?/)
    else if (ext === '.php') fnMatch = t.match(/^(?:public|private|protected|static|\s)*function\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([^)]*)\)/)
    else if (ext === '.kt') fnMatch = t.match(/^(?:suspend\s+)?fun\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([^)]*)\)/)
    else if (ext === '.java' || ext === '.cs' || ext === '.cpp' || ext === '.c' || ext === '.cc') {
      fnMatch = t.match(/^(?:(?:public|private|protected|static|final|virtual|async|override|synchronized)\s+)+[a-zA-Z0-9_<>\[\]]+\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([^)]*)\)\s*(?:\{|throws|$)/)
    }

    if (fnMatch && !['if', 'for', 'while', 'switch', 'catch'].includes(fnMatch[1])) {
      currentFn = {
        name: fnMatch[1],
        shortName: fnMatch[1],
        kind: 'function',
        line: lineNum,
        endLine: lineNum,
        async: t.includes('async '),
        params: (fnMatch[2] || '').split(',').map((p) => p.trim()).filter(Boolean),
        calls: [],
        branches: [],
        hasTryCatch: false,
        throwsErrors: false
      }
      result.functions.push(currentFn)
      result.exports.push({ name: fnMatch[1], localName: fnMatch[1], type: 'function', line: lineNum })
      if (pendingRoute && pendingRoute.handlerNames.length === 0) {
        pendingRoute.handlerNames.push(fnMatch[1])
        pendingRoute = null
      }
      return
    }

    if (currentFn) {
      if (/^(?:if|else if|switch)\b/.test(t)) currentFn.branches.push(t.slice(0, 75))
      if (/^(?:try|catch|rescue)\b/.test(t)) currentFn.hasTryCatch = true
      if (/\b(?:throw|panic|raise)\b/.test(t)) currentFn.throwsErrors = true
      const calls = t.matchAll(/(?:([a-zA-Z_][a-zA-Z0-9_]*)\.)?([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/g)
      for (const cm of calls) {
        if (!['if', 'for', 'while', 'switch', 'catch', 'return', 'new', 'sizeof'].includes(cm[2])) {
          currentFn.calls.push({ callee: cm[2], object: cm[1] || null, line: lineNum })
        }
      }
    }
  })

  return result
}

/**
 * Resolves an import string to a file inside the repository, or returns null.
 */
function resolveRepoImport(importerRelPath, importSource, fileByRelPath, fileByLowerRel) {
  if (!importSource || typeof importSource !== 'string') return { kind: 'external', resolvedPath: null }

  const isJsRelative = importSource.startsWith('.') || importSource.startsWith('@/') || importSource.startsWith('~/')
  const isPyRelative = importSource.startsWith('.')

  if (isJsRelative) {
    const candidates = []
    if (importSource.startsWith('@/') || importSource.startsWith('~/')) {
      const sub = importSource.slice(2)
      candidates.push(`src/${sub}`, `frontend/src/${sub}`, sub)
    } else {
      const dir = path.posix.dirname(importerRelPath)
      const joined = path.posix.normalize(path.posix.join(dir, importSource))
      candidates.push(joined)
    }

    const exts = ['', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '/index.ts', '/index.tsx', '/index.js', '/index.jsx']
    for (const base of candidates) {
      for (const ext of exts) {
        const probe = base.replace(/\.(js|jsx|ts|tsx)$/, '') + ext
        if (fileByRelPath.has(probe)) return { kind: 'internal', resolvedPath: probe }
        if (fileByRelPath.has(base + ext)) return { kind: 'internal', resolvedPath: base + ext }
        const lowerHit = fileByLowerRel.get((base + ext).toLowerCase())
        if (lowerHit) return { kind: 'internal', resolvedPath: lowerHit }
      }
    }
    return { kind: 'unresolved_internal', resolvedPath: null }
  }

  // Python module import resolution (relative or intra-repo dotted package)
  if (importerRelPath.endsWith('.py') || importerRelPath.endsWith('.pyw')) {
    if (isPyRelative) {
      const dots = importSource.match(/^\.+/)?.[0].length || 1
      let dir = path.posix.dirname(importerRelPath)
      for (let i = 1; i < dots; i++) dir = path.posix.dirname(dir)
      const rest = importSource.slice(dots).replace(/\./g, '/')
      const base = rest ? path.posix.join(dir, rest) : dir
      for (const probe of [`${base}.py`, `${base}/__init__.py`]) {
        const norm = path.posix.normalize(probe)
        if (fileByRelPath.has(norm)) return { kind: 'internal', resolvedPath: norm }
      }
      return { kind: 'unresolved_internal', resolvedPath: null }
    }
    const dotted = importSource.replace(/\./g, '/')
    for (const prefix of ['', 'backend/', 'src/', 'app/']) {
      for (const probe of [`${prefix}${dotted}.py`, `${prefix}${dotted}/__init__.py`]) {
        if (fileByRelPath.has(probe)) return { kind: 'internal', resolvedPath: probe }
      }
    }
  }

  // Go / Ruby / PHP / Java internal file matching by suffix
  if (importSource.includes('/')) {
    const tail = importSource.split('/').slice(-2).join('/')
    for (const rel of fileByRelPath.keys()) {
      if (rel.endsWith(`${tail}.go`) || rel.endsWith(`${tail}.rb`) || rel.endsWith(`${tail}.php`)) {
        return { kind: 'internal', resolvedPath: rel }
      }
    }
  }

  return { kind: 'external', resolvedPath: null }
}

/**
 * Analyzes an entire repository directory into genuine AST nodes, edges,
 * unresolved relationships, and executable call-chain flows.
 */
export async function analyzeRepositoryCodeFlow(repo, userId, repoDir, options = {}) {
  if (!repo || !repoDir || !fs.existsSync(repoDir)) {
    const err = new Error(`Local repository files are unavailable for "${repo?.fullName || repo?.name || 'repository'}".`)
    err.code = 'REPO_FILES_UNAVAILABLE'
    err.status = 404
    throw err
  }

  const repoId = String(repo.id)
  const uId = String(userId || 'anonymous')
  const cacheKey = `${uId}:${repoId}`

  const { supported, unsupported } = discoverRepositoryFiles(repoDir)
  const revisionHash = computeRepoRevisionHash(repoDir, supported)

  if (!options.force && codeFlowCache.has(cacheKey)) {
    const cached = codeFlowCache.get(cacheKey)
    if (cached.revisionHash === revisionHash) {
      return { ...cached.data, cacheHit: true }
    }
  }

  const parsedFiles = []
  const parseErrors = []
  const pyEntries = []

  for (const entry of supported) {
    if (PYTHON_EXTS.has(entry.ext)) {
      pyEntries.push(entry)
      continue
    }
    try {
      const code = fs.readFileSync(entry.fullPath, 'utf8')
      const parsed = JS_TS_EXTS.has(entry.ext)
        ? parseJsTsFile(entry.relPath, code, entry.ext)
        : parseStructuralLanguageFile(entry.relPath, code, entry.ext)

      parsed.layer = inferLayerFromPath(entry.relPath, parsed)
      parsedFiles.push(parsed)
      if (parsed.parseError) parseErrors.push(parsed.parseError)
    } catch (err) {
      parseErrors.push({ filePath: entry.relPath, language: LANGUAGE_NAMES[entry.ext] || 'Unknown', line: 1, message: err.message })
    }
  }

  const pyParsedMap = parsePythonFilesBatch(pyEntries)
  for (const [, parsed] of pyParsedMap.entries()) {
    parsed.layer = inferLayerFromPath(parsed.path, parsed)
    parsedFiles.push(parsed)
    if (parsed.parseError) parseErrors.push(parsed.parseError)
  }

  // Build lookups
  const fileByRelPath = new Map()
  const fileByLowerRel = new Map()
  for (const f of parsedFiles) {
    fileByRelPath.set(f.path, f)
    fileByLowerRel.set(f.path.toLowerCase(), f.path)
  }

  const nodes = []
  const nodeMap = new Map()
  const edges = []
  const edgeSet = new Set()
  const unresolvedRelationships = []

  const addNode = (node) => {
    if (!nodeMap.has(node.id)) {
      nodeMap.set(node.id, node)
      nodes.push(node)
    }
    return nodeMap.get(node.id)
  }

  const addEdge = (edge) => {
    const key = `${edge.source}::${edge.relationshipType}::${edge.target}`
    if (!edgeSet.has(key)) {
      edgeSet.add(key)
      edges.push({ id: `edge_${edges.length + 1}`, ...edge })
    }
  }

  // Track functions & classes by file and by symbol name
  const functionsByFile = new Map() // relPath -> Map<shortName, fnNode>
  const exportedSymbolTargets = new Map() // `${relPath}:${exportName}` -> fnNode
  const classNodesByName = new Map() // className -> [classNode]

  // 1. Register File, Class, Function, and Route nodes
  for (const f of parsedFiles) {
    const fileNodeId = `file:${f.path}`
    addNode({
      id: fileNodeId,
      repositoryId: repoId,
      filePath: f.path,
      name: f.name,
      nodeType: 'file',
      layer: f.layer,
      language: f.language,
      line: 1,
      endLine: f.linesCount,
      parser: f.parser,
      exports: f.exports.map((e) => e.name),
      importsCount: f.imports.length,
      functionsCount: f.functions.length
    })

    const fnMap = new Map()
    functionsByFile.set(f.path, fnMap)

    for (const cls of f.classes) {
      const clsId = `class:${f.path}:${cls.name}:${cls.line}`
      const clsNode = addNode({
        id: clsId,
        repositoryId: repoId,
        filePath: f.path,
        name: cls.name,
        superClass: cls.superClass || null,
        nodeType: 'class',
        layer: f.layer,
        language: f.language,
        line: cls.line,
        endLine: cls.endLine
      })
      if (!classNodesByName.has(cls.name)) classNodesByName.set(cls.name, [])
      classNodesByName.get(cls.name).push(clsNode)
    }

    for (const fn of f.functions) {
      const fnId = `fn:${f.path}:${fn.name}:${fn.line}`
      const fnNode = addNode({
        id: fnId,
        repositoryId: repoId,
        filePath: f.path,
        name: fn.name,
        shortName: fn.shortName || fn.name,
        nodeType: 'function',
        layer: f.layer,
        language: f.language,
        line: fn.line,
        endLine: fn.endLine,
        params: fn.params || [],
        async: Boolean(fn.async),
        branches: fn.branches || [],
        hasTryCatch: Boolean(fn.hasTryCatch),
        throwsErrors: Boolean(fn.throwsErrors)
      })
      if (!fnMap.has(fn.shortName || fn.name)) fnMap.set(fn.shortName || fn.name, fnNode)
      fnMap.set(fn.name, fnNode)
    }

    // Map exports to function nodes where applicable
    for (const exp of f.exports) {
      const targetFn = fnMap.get(exp.localName) || fnMap.get(exp.name)
      if (targetFn) {
        exportedSymbolTargets.set(`${f.path}:${exp.name}`, targetFn)
      }
    }

    for (const r of f.routes) {
      const routeId = `route:${r.method}:${r.normalizedPath}:${f.path}:${r.line}`
      addNode({
        id: routeId,
        repositoryId: repoId,
        filePath: f.path,
        name: `${r.method} ${r.rawPath}`,
        method: r.method,
        rawPath: r.rawPath,
        normalizedPath: r.normalizedPath,
        nodeType: 'route',
        layer: 'route',
        language: f.language,
        line: r.line
      })

      addEdge({
        source: fileNodeId,
        target: routeId,
        relationshipType: 'exposes_route',
        detectionMethod: 'static',
        confidence: 'high',
        sourceFile: f.path,
        sourceLine: r.line,
        evidence: `${f.path}:${r.line} registers ${r.method} ${r.rawPath}`
      })
    }

    for (const unres of f.unresolved) {
      unresolvedRelationships.push(unres)
    }
  }

  // 2. Resolve Imports & Cross-File Symbols
  const fileImportsSymbolMap = new Map() // relPath -> Map<localSym, { targetFile, targetFnNode }>
  const fileInternalImports = new Map() // relPath -> [{ targetFile, line, source }]

  for (const f of parsedFiles) {
    const fileNodeId = `file:${f.path}`
    const localToTarget = new Map()
    const internalTargets = []

    for (const imp of f.imports) {
      const resolved = resolveRepoImport(f.path, imp.source, fileByRelPath, fileByLowerRel)
      if (resolved.kind === 'internal' && resolved.resolvedPath) {
        const targetFile = resolved.resolvedPath
        const targetNode = nodeMap.get(`file:${targetFile}`)
        internalTargets.push({ targetFile, line: imp.line, source: imp.source })

        addEdge({
          source: fileNodeId,
          target: `file:${targetFile}`,
          relationshipType: 'imports',
          detectionMethod: 'static',
          confidence: 'high',
          sourceFile: f.path,
          sourceLine: imp.line,
          evidence: `${f.path}:${imp.line} imports '${imp.source}'`
        })

        // Semantic architectural edge only when actual code imports cross layers
        if (f.layer === 'controller' && targetNode?.layer === 'service') {
          addEdge({
            source: fileNodeId,
            target: `file:${targetFile}`,
            relationshipType: 'controller_to_service',
            detectionMethod: 'static',
            confidence: 'high',
            sourceFile: f.path,
            sourceLine: imp.line,
            evidence: `${f.path}:${imp.line} imports service '${targetFile}'`
          })
        } else if (f.layer === 'service' && targetNode?.layer === 'model') {
          addEdge({
            source: fileNodeId,
            target: `file:${targetFile}`,
            relationshipType: 'service_to_model',
            detectionMethod: 'static',
            confidence: 'high',
            sourceFile: f.path,
            sourceLine: imp.line,
            evidence: `${f.path}:${imp.line} imports model '${targetFile}'`
          })
        }

        // Map imported specifiers to exported function nodes in targetFile
        const targetFns = functionsByFile.get(targetFile)
        for (const spec of imp.specifiers || []) {
          const fnHit =
            exportedSymbolTargets.get(`${targetFile}:${spec.imported}`) ||
            targetFns?.get(spec.imported) ||
            targetFns?.get(spec.local)
          if (spec.local && fnHit) {
            localToTarget.set(spec.local, { targetFile, targetFnNode: fnHit })
          }
        }
      } else if (resolved.kind === 'unresolved_internal') {
        unresolvedRelationships.push({
          filePath: f.path,
          sourceSymbol: f.name,
          targetExpression: imp.source,
          relationshipType: 'imports',
          line: imp.line,
          reason: `Relative/internal module '${imp.source}' could not be resolved on disk`
        })
      }
    }

    fileImportsSymbolMap.set(f.path, localToTarget)
    fileInternalImports.set(f.path, internalTargets)
  }

  // 3. Resolve Class Inheritance, Function Calls, Route Handlers, HTTP Calls & DB Ops
  const allRoutesNodes = nodes.filter((n) => n.nodeType === 'route')

  for (const f of parsedFiles) {
    const fileNodeId = `file:${f.path}`
    const localFns = functionsByFile.get(f.path) || new Map()
    const importedSyms = fileImportsSymbolMap.get(f.path) || new Map()

    // Class inheritance
    for (const cls of f.classes) {
      if (!cls.superClass) continue
      const clsId = `class:${f.path}:${cls.name}:${cls.line}`
      const candidates = classNodesByName.get(cls.superClass) || []
      const sameFileOrImported = candidates.find(
        (c) => c.filePath === f.path || (fileInternalImports.get(f.path) || []).some((i) => i.targetFile === c.filePath)
      )
      if (sameFileOrImported) {
        addEdge({
          source: clsId,
          target: sameFileOrImported.id,
          relationshipType: 'extends',
          detectionMethod: 'static',
          confidence: 'high',
          sourceFile: f.path,
          sourceLine: cls.line,
          evidence: `${cls.name} extends ${cls.superClass}`
        })
      } else {
        unresolvedRelationships.push({
          filePath: f.path,
          sourceSymbol: cls.name,
          targetExpression: cls.superClass,
          relationshipType: 'extends',
          line: cls.line,
          reason: `Base class '${cls.superClass}' is external or not found among parsed repository classes`
        })
      }
    }

    // Route -> Handler links
    for (const r of f.routes) {
      const routeId = `route:${r.method}:${r.normalizedPath}:${f.path}:${r.line}`
      for (const hName of r.handlerNames || []) {
        const clean = hName.split('.').pop()
        const targetFn = localFns.get(hName) || localFns.get(clean) || importedSyms.get(clean)?.targetFnNode
        if (targetFn) {
          addEdge({
            source: routeId,
            target: targetFn.id,
            relationshipType: 'handles_route',
            detectionMethod: 'static',
            confidence: 'high',
            sourceFile: f.path,
            sourceLine: r.line,
            evidence: `${f.path}:${r.line} binds ${r.method} ${r.rawPath} -> ${targetFn.name}`
          })
        } else {
          unresolvedRelationships.push({
            filePath: f.path,
            sourceSymbol: `${r.method} ${r.rawPath}`,
            targetExpression: hName,
            relationshipType: 'handles_route',
            line: r.line,
            reason: `Handler '${hName}' could not be statically resolved to a function definition`
          })
        }
      }
    }

    // Function -> Function Calls
    for (const fn of f.functions) {
      const callerId = `fn:${f.path}:${fn.name}:${fn.line}`
      for (const call of fn.calls || []) {
        let targetFn = null
        if (!call.object || call.object === 'this' || call.object === 'self') {
          targetFn = localFns.get(call.callee) || null
        }
        if (!targetFn && !call.object) {
          targetFn = importedSyms.get(call.callee)?.targetFnNode || null
        }
        if (!targetFn && call.object) {
          const importedObj = importedSyms.get(call.object)
          if (importedObj?.targetFile) {
            const targetFileFns = functionsByFile.get(importedObj.targetFile)
            targetFn = targetFileFns?.get(call.callee) || null
          }
        }

        if (targetFn && targetFn.id !== callerId) {
          addEdge({
            source: callerId,
            target: targetFn.id,
            relationshipType: 'calls',
            detectionMethod: 'static',
            confidence: 'high',
            sourceFile: f.path,
            sourceLine: call.line,
            evidence: `${f.path}:${call.line} ${fn.name}() calls ${targetFn.name}()`
          })
        }
      }
    }

    // Frontend HTTP API calls -> Backend Routes
    for (const call of f.apiCalls || []) {
      const callerNode = localFns.get(call.callerFunction) || nodeMap.get(fileNodeId)
      const matchingRoute = allRoutesNodes.find(
        (rn) =>
          (rn.method === call.method || rn.method === 'ALL') &&
          (rn.normalizedPath === call.normalizedPath ||
            rn.normalizedPath === call.normalizedPath.replace(/^\/api/, '') ||
            '/api' + rn.normalizedPath === call.normalizedPath)
      )

      if (matchingRoute) {
        const isExact = matchingRoute.rawPath === call.rawEndpoint && !call.isDynamic
        addEdge({
          source: callerNode.id,
          target: matchingRoute.id,
          relationshipType: 'http_request',
          detectionMethod: isExact ? 'static' : 'inferred',
          confidence: isExact ? 'high' : 'medium',
          sourceFile: f.path,
          sourceLine: call.line,
          evidence: `${f.path}:${call.line} invokes ${call.method} ${call.rawEndpoint} -> ${matchingRoute.filePath}:${matchingRoute.line}`
        })
      } else {
        unresolvedRelationships.push({
          filePath: f.path,
          sourceSymbol: call.callerFunction || f.name,
          targetExpression: `${call.method} ${call.rawEndpoint}`,
          relationshipType: 'http_request',
          line: call.line,
          reason: `No matching backend route handler found in repository for ${call.method} ${call.rawEndpoint}`
        })
      }
    }

    // Database Operations (created ONLY when detected in real code)
    for (const dbOp of f.dbOperations || []) {
      const colName = dbOp.collection || 'default'
      const dbId = `db:${dbOp.database}:${colName}`
      addNode({
        id: dbId,
        repositoryId: repoId,
        filePath: f.path,
        name: `${dbOp.database} (${colName})`,
        database: dbOp.database,
        collection: colName,
        nodeType: 'database',
        layer: 'database',
        language: f.language,
        line: dbOp.line
      })
      const callerNode = localFns.get(dbOp.callerFunction) || nodeMap.get(fileNodeId)
      addEdge({
        source: callerNode.id,
        target: dbId,
        relationshipType: 'db_operation',
        detectionMethod: 'static',
        confidence: 'high',
        sourceFile: f.path,
        sourceLine: dbOp.line,
        evidence: `${f.path}:${dbOp.line} ${dbOp.op}('${colName}')`
      })
    }
  }

  // 4. Build Real Execution Flows by Traversing Actual Parsed Edges (No Templates)
  const outgoingEdges = new Map()
  const incomingEdges = new Map()
  for (const e of edges) {
    if (!outgoingEdges.has(e.source)) outgoingEdges.set(e.source, [])
    outgoingEdges.get(e.source).push(e)
    if (!incomingEdges.has(e.target)) incomingEdges.set(e.target, [])
    incomingEdges.get(e.target).push(e)
  }

  const buildFlowStepsFromRoot = (rootNode) => {
    const visited = new Set([rootNode.id])
    const ordered = [{ node: rootNode, viaEdge: null }]
    const queue = [rootNode.id]

    while (queue.length > 0 && ordered.length < 12) {
      const currId = queue.shift()
      const nextEdges = (outgoingEdges.get(currId) || []).filter((e) =>
        ['http_request', 'handles_route', 'calls', 'controller_to_service', 'service_to_model', 'db_operation', 'exposes_route'].includes(e.relationshipType)
      )
      for (const edge of nextEdges) {
        if (visited.has(edge.target)) continue
        const targetNode = nodeMap.get(edge.target)
        if (!targetNode) continue
        visited.add(edge.target)
        ordered.push({ node: targetNode, viaEdge: edge })
        queue.push(edge.target)
        if (ordered.length >= 12) break
      }
    }

    return ordered.map(({ node: n, viaEdge }, idx) => {
      const out = outgoingEdges.get(n.id) || []
      const inc = incomingEdges.get(n.id) || []
      const relatedRoute = n.nodeType === 'route'
        ? n.name
        : (out.find((e) => nodeMap.get(e.target)?.nodeType === 'route')
          ? nodeMap.get(out.find((e) => nodeMap.get(e.target)?.nodeType === 'route').target).name
          : (inc.find((e) => nodeMap.get(e.source)?.nodeType === 'route')
            ? nodeMap.get(inc.find((e) => nodeMap.get(e.source)?.nodeType === 'route').source).name
            : 'N/A'))
      const relatedDb = n.nodeType === 'database'
        ? n.name
        : (out.find((e) => e.relationshipType === 'db_operation')
          ? nodeMap.get(out.find((e) => e.relationshipType === 'db_operation').target)?.name || 'N/A'
          : 'N/A')

      return {
        id: `${n.id}_step_${idx + 1}`,
        stepNumber: idx + 1,
        name: n.name,
        type: n.nodeType,
        category: n.layer || n.nodeType,
        filePath: n.filePath,
        line: n.line || 1,
        language: n.language,
        detectionMethod: viaEdge ? viaEdge.detectionMethod : 'static',
        evidence: viaEdge ? viaEdge.evidence : `${n.filePath}:${n.line || 1}`,
        params: Array.isArray(n.params) ? n.params : [],
        calls: out.map((e) => {
          const t = nodeMap.get(e.target)
          return t ? `${t.name} (${e.relationshipType})` : e.target
        }),
        calledBy: inc.map((e) => {
          const s = nodeMap.get(e.source)
          return s ? `${s.name} (${e.relationshipType})` : e.source
        }),
        apiEndpoint: relatedRoute,
        dbOperation: relatedDb,
        branchConditions: Array.isArray(n.branches) ? n.branches : [],
        errorHandling: n.hasTryCatch
          ? 'try/catch exception handling detected in AST'
          : (n.throwsErrors ? 'Explicit throw/raise detected in AST' : 'No local try/catch detected in AST'),
        summary: `${n.nodeType} in ${n.filePath}:${n.line || 1}${viaEdge ? ` (${viaEdge.relationshipType} · ${viaEdge.detectionMethod})` : ''}`,
        codeSnippet: extractSnippet(repoDir, n.filePath, n.line || 1)
      }
    })
  }

  const flows = []
  const seenFlowKeys = new Set()

  // Priority 1: Frontend HTTP calls or Backend Routes with actual handlers/chains
  const httpEdges = edges.filter((e) => e.relationshipType === 'http_request')
  for (const he of httpEdges) {
    if (flows.length >= 12) break
    const srcNode = nodeMap.get(he.source)
    const routeNode = nodeMap.get(he.target)
    if (!srcNode || !routeNode) continue
    const flowId = `flow_${srcNode.id}_${routeNode.id}`.replace(/[^a-zA-Z0-9_-]/g, '_')
    if (seenFlowKeys.has(flowId)) continue
    seenFlowKeys.add(flowId)
    const steps = buildFlowStepsFromRoot(srcNode)
    const dbStep = steps.find((s) => s.type === 'database')
    flows.push({
      id: flowId,
      title: `${routeNode.name} ← ${srcNode.name}`,
      repository: repo.fullName || repo.name,
      repositoryId: repoId,
      description: `Verified ${he.detectionMethod} trace from ${srcNode.filePath}:${srcNode.line} to ${routeNode.filePath}:${routeNode.line}.`,
      trigger: `${srcNode.name} at ${srcNode.filePath}:${srcNode.line}`,
      apiEndpoint: routeNode.name,
      databaseOperation: dbStep ? dbStep.name : 'None detected',
      detectionMethod: he.detectionMethod,
      totalSteps: steps.length,
      nodes: steps
    })
  }

  // Priority 2: Backend Route handlers not already covered
  let routeFlowsAdded = 0
  for (const routeNode of allRoutesNodes) {
    if (routeFlowsAdded >= 12 || flows.length >= 24) break
    const flowId = `flow_route_${routeNode.id}`.replace(/[^a-zA-Z0-9_-]/g, '_')
    if (seenFlowKeys.has(flowId)) continue
    const steps = buildFlowStepsFromRoot(routeNode)
    if (steps.length < 1) continue
    seenFlowKeys.add(flowId)
    routeFlowsAdded++
    const dbStep = steps.find((s) => s.type === 'database')
    flows.push({
      id: flowId,
      title: routeNode.name,
      repository: repo.fullName || repo.name,
      repositoryId: repoId,
      description: `Route definition at ${routeNode.filePath}:${routeNode.line} and its statically resolved handler chain.`,
      trigger: `HTTP ${routeNode.name}`,
      apiEndpoint: routeNode.name,
      databaseOperation: dbStep ? dbStep.name : 'None detected',
      detectionMethod: 'static',
      totalSteps: steps.length,
      nodes: steps
    })
  }

  // Priority 3: Top-level / entry functions that call other functions or DB ops
  const fnNodes = nodes.filter((n) => n.nodeType === 'function')
  const entryFunctions = fnNodes
    .filter((fn) => {
      const out = (outgoingEdges.get(fn.id) || []).filter((e) => ['calls', 'db_operation', 'http_request'].includes(e.relationshipType))
      const inc = (incomingEdges.get(fn.id) || []).filter((e) => e.relationshipType === 'calls')
      return out.length > 0 && inc.length === 0
    })
    .slice(0, 12)

  for (const fn of entryFunctions) {
    if (flows.length >= 30) break
    const flowId = `flow_fn_${fn.id}`.replace(/[^a-zA-Z0-9_-]/g, '_')
    if (seenFlowKeys.has(flowId)) continue
    seenFlowKeys.add(flowId)
    const steps = buildFlowStepsFromRoot(fn)
    const dbStep = steps.find((s) => s.type === 'database')
    flows.push({
      id: flowId,
      title: `${fn.name}()`,
      repository: repo.fullName || repo.name,
      repositoryId: repoId,
      description: `Call graph starting at ${fn.name}() in ${fn.filePath}:${fn.line}.`,
      trigger: `${fn.filePath}:${fn.line}`,
      apiEndpoint: 'N/A',
      databaseOperation: dbStep ? dbStep.name : 'None detected',
      detectionMethod: 'static',
      totalSteps: steps.length,
      nodes: steps
    })
  }

  // Priority 4: If repo has functions without cross-calls, expose real single-node function entries (no fake steps)
  if (flows.length === 0 && fnNodes.length > 0) {
    for (const fn of fnNodes.slice(0, 10)) {
      const flowId = `flow_sym_${fn.id}`.replace(/[^a-zA-Z0-9_-]/g, '_')
      const steps = buildFlowStepsFromRoot(fn)
      flows.push({
        id: flowId,
        title: `${fn.name}()`,
        repository: repo.fullName || repo.name,
        repositoryId: repoId,
        description: `Function ${fn.name}() parsed from ${fn.filePath}:${fn.line} (no outgoing intra-repo calls detected).`,
        trigger: `${fn.filePath}:${fn.line}`,
        apiEndpoint: 'N/A',
        databaseOperation: 'None detected',
        detectionMethod: 'static',
        totalSteps: steps.length,
        nodes: steps
      })
    }
  }

  const languageBreakdown = {}
  for (const f of parsedFiles) {
    languageBreakdown[f.language] = (languageBreakdown[f.language] || 0) + 1
  }

  const result = {
    repositoryId: repoId,
    repositoryName: repo.fullName || repo.name,
    revisionHash,
    analyzedAt: new Date().toISOString(),
    cacheHit: false,
    languages: languageBreakdown,
    nodes,
    edges,
    unresolvedRelationships,
    parseErrors,
    unsupportedFiles: unsupported,
    flows,
    files: parsedFiles.map((f) => ({
      path: f.path,
      name: f.name,
      language: f.language,
      parser: f.parser,
      layer: f.layer,
      linesCount: f.linesCount,
      functionsCount: f.functions.length,
      classesCount: f.classes.length,
      importsCount: f.imports.length,
      exportsCount: f.exports.length,
      routesCount: f.routes.length,
      apiCallsCount: f.apiCalls.length,
      dbOperationsCount: f.dbOperations.length,
      hasParseError: Boolean(f.parseError)
    })),
    summary: {
      totalFilesAnalyzed: parsedFiles.length,
      unsupportedFilesCount: unsupported.length,
      parseErrorsCount: parseErrors.length,
      totalNodes: nodes.length,
      totalEdges: edges.length,
      staticEdgesCount: edges.filter((e) => e.detectionMethod === 'static').length,
      inferredEdgesCount: edges.filter((e) => e.detectionMethod === 'inferred').length,
      unresolvedCount: unresolvedRelationships.length,
      functionsCount: fnNodes.length,
      classesCount: nodes.filter((n) => n.nodeType === 'class').length,
      routesCount: allRoutesNodes.length,
      dbTargetsCount: nodes.filter((n) => n.nodeType === 'database').length,
      flowsCount: flows.length
    }
  }

  codeFlowCache.set(cacheKey, { revisionHash, data: result })
  return result
}

export async function getCodeFlowOperations(repo, userId, repoDir) {
  const analysis = await analyzeRepositoryCodeFlow(repo, userId, repoDir)
  return analysis.flows || []
}

export async function getCodeFlowTrace(operationId, repo, userId, repoDir) {
  const analysis = await analyzeRepositoryCodeFlow(repo, userId, repoDir)
  const flows = analysis.flows || []
  if (flows.length === 0) return null
  const found = flows.find((f) => f.id === operationId)
  return found || null
}

function parsePythonCodeSnippet(filePath, code) {
  try {
    const payload = JSON.stringify([{ relPath: filePath, fullPath: filePath, code }])
    const proc = spawnSync('python', ['-c', PYTHON_AST_SCRIPT], {
      input: payload,
      encoding: 'utf8',
      timeout: 8000,
      maxBuffer: 5 * 1024 * 1024,
      shell: false,
      windowsHide: true
    })
    if (proc.status === 0 && proc.stdout) {
      const arr = JSON.parse(proc.stdout.trim())
      if (Array.isArray(arr) && arr[0]) {
        const item = arr[0]
        item.routes = (item.routes || []).map((r) => ({ ...r, normalizedPath: normalizeApiRoute(r.rawPath) }))
        return {
          ...item,
          name: path.basename(filePath),
          ext: '.py',
          language: 'Python',
          parser: 'python-ast',
          sizeBytes: Buffer.byteLength(code, 'utf8')
        }
      }
    }
  } catch {
    // Fall back to pure-JS structural parser
  }
  return parsePythonFallback(filePath, code)
}

/**
 * Real-time AST parser for single-file or snippet inspection in Code Flow.
 */
export function analyzeFileAST(code, filePath = 'snippet.ts') {
  if (!code || typeof code !== 'string') {
    return {
      filePath,
      functions: [],
      calls: [],
      imports: [],
      exports: [],
      classes: [],
      routes: [],
      unresolved: [],
      linesCount: 0
    }
  }

  const ext = path.extname(filePath).toLowerCase() || '.ts'
  const parsed = JS_TS_EXTS.has(ext)
    ? parseJsTsFile(filePath, code, ext)
    : (PYTHON_EXTS.has(ext)
      ? parsePythonCodeSnippet(filePath, code)
      : parseStructuralLanguageFile(filePath, code, ext))

  const calls = []
  const functions = (parsed.functions || []).map((fn) => {
    const callees = (fn.calls || []).map((c) => (c.object ? `${c.object}.${c.callee}` : c.callee))
    for (const c of fn.calls || []) {
      calls.push({
        caller: fn.name,
        callee: c.object ? `${c.object}.${c.callee}` : c.callee,
        line: c.line
      })
    }
    return {
      name: fn.name,
      line: fn.line,
      startLine: fn.line,
      endLine: fn.endLine || fn.line,
      params: fn.params || [],
      async: Boolean(fn.async),
      callees: Array.from(new Set(callees))
    }
  })

  return {
    filePath,
    language: parsed.language,
    parser: parsed.parser,
    functions,
    calls,
    imports: parsed.imports || [],
    exports: (parsed.exports || []).map((e) => (typeof e === 'string' ? e : e.name)),
    classes: parsed.classes || [],
    routes: parsed.routes || [],
    dbOperations: parsed.dbOperations || [],
    unresolved: parsed.unresolved || [],
    linesCount: parsed.linesCount || code.split(/\r?\n/).length,
    error: parsed.parseError?.message || null
  }
}
