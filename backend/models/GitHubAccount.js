/**
 * GitHubAccount model and encrypted credential store for SyncOps.
 *
 * Persists authenticated user GitHub OAuth / PAT credentials with AES-256-GCM
 * encryption via cryptoToken.js across:
 * 1. Firebase Firestore (`github_accounts` collection)
 * 2. Local encrypted disk cache (`.github_accounts_cache.json`)
 * 3. In-memory store
 *
 * Never exposes plaintext or encrypted tokens in API client responses.
 */

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { getDB, isFirestoreConnected } from '../config/firebase.js'
import { encryptToken, decryptToken, maskToken } from '../lib/cryptoToken.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendDir = path.resolve(__dirname, '..')
const DISK_CACHE_FILE = path.resolve(backendDir, '.github_accounts_cache.json')

export const GITHUB_ACCOUNTS_COLLECTION = 'github_accounts'

const _MEMORY_ACCOUNTS = new Map()

function readDiskAccounts() {
  try {
    if (fs.existsSync(DISK_CACHE_FILE)) {
      const raw = JSON.parse(fs.readFileSync(DISK_CACHE_FILE, 'utf8'))
      if (raw && typeof raw === 'object') return raw
    }
  } catch {}
  return {}
}

function writeDiskAccounts(obj) {
  try {
    fs.writeFileSync(DISK_CACHE_FILE, JSON.stringify(obj, null, 2), 'utf8')
  } catch (err) {
    console.warn('[GitHubAccount] Disk cache write notice:', err.message)
  }
}

export function getGitHubAccountsCollection() {
  const db = getDB()
  return db ? db.collection(GITHUB_ACCOUNTS_COLLECTION) : null
}

/**
 * Stores an encrypted GitHub access token for a specific authenticated user.
 */
export async function saveGitHubAccountToken(userId, { accessToken, login = null, scope = null, source = 'pat' } = {}) {
  if (!userId || !accessToken || typeof accessToken !== 'string' || !accessToken.trim()) {
    throw new Error('userId and a non-empty GitHub accessToken are required.')
  }

  const uId = String(userId)
  const encryptedToken = encryptToken(accessToken.trim())
  const now = new Date().toISOString()

  const record = {
    userId: uId,
    encryptedToken,
    tokenPreview: maskToken(accessToken.trim()),
    login: login || null,
    scope: scope || null,
    source,
    updatedAt: now
  }

  _MEMORY_ACCOUNTS.set(uId, record)

  const disk = readDiskAccounts()
  disk[uId] = record
  writeDiskAccounts(disk)

  const db = getDB()
  if (db && isFirestoreConnected()) {
    try {
      await db.collection(GITHUB_ACCOUNTS_COLLECTION).doc(uId).set(record, { merge: true })
    } catch (e) {
      console.warn('[GitHubAccount] Firestore save notice:', e.message)
    }
  }

  return {
    connected: true,
    login: record.login,
    scope: record.scope,
    source: record.source,
    tokenPreview: record.tokenPreview,
    updatedAt: record.updatedAt
  }
}

async function getRawGitHubAccountRecord(userId) {
  if (!userId) return null
  const uId = String(userId)

  if (_MEMORY_ACCOUNTS.has(uId)) {
    return _MEMORY_ACCOUNTS.get(uId)
  }

  const disk = readDiskAccounts()
  if (disk[uId]) {
    _MEMORY_ACCOUNTS.set(uId, disk[uId])
    return disk[uId]
  }

  const db = getDB()
  if (db && isFirestoreConnected()) {
    try {
      const doc = await db.collection(GITHUB_ACCOUNTS_COLLECTION).doc(uId).get()
      if (doc.exists) {
        const data = doc.data()
        _MEMORY_ACCOUNTS.set(uId, data)
        return data
      }
    } catch {}
  }

  return null
}

/**
 * Returns decrypted GitHub token for backend-only use. Never return to clients.
 */
export async function getGitHubTokenForUser(userId) {
  const rec = await getRawGitHubAccountRecord(userId)
  if (!rec?.encryptedToken) return null
  return decryptToken(rec.encryptedToken)
}

/**
 * Returns safe masked GitHub account connection status for frontend display.
 */
export async function getGitHubAccountStatus(userId) {
  const rec = await getRawGitHubAccountRecord(userId)
  if (!rec?.encryptedToken) {
    return { connected: false, login: null, tokenPreview: null, source: null }
  }
  return {
    connected: true,
    login: rec.login || null,
    scope: rec.scope || null,
    source: rec.source || 'pat',
    tokenPreview: rec.tokenPreview || '••••••••',
    updatedAt: rec.updatedAt || null
  }
}

/**
 * Disconnects / removes a user's stored GitHub token.
 */
export async function deleteGitHubAccountToken(userId) {
  if (!userId) return
  const uId = String(userId)
  _MEMORY_ACCOUNTS.delete(uId)

  const disk = readDiskAccounts()
  if (disk[uId]) {
    delete disk[uId]
    writeDiskAccounts(disk)
  }

  const db = getDB()
  if (db && isFirestoreConnected()) {
    try {
      await db.collection(GITHUB_ACCOUNTS_COLLECTION).doc(uId).delete()
    } catch {}
  }
}

export default {
  GITHUB_ACCOUNTS_COLLECTION,
  getGitHubAccountsCollection,
  saveGitHubAccountToken,
  getGitHubTokenForUser,
  getGitHubAccountStatus,
  deleteGitHubAccountToken
}
