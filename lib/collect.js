/**
 * Host-side collection for the DeepSeek usage HUD. The account session and API
 * key stay in this process; the browser only receives sanitized totals, safe
 * links, and classified error codes.
 */
import {
  BEIJING_OFFSET_SECONDS,
  StatusError,
  beijingRange,
  parseByKeyAmount,
  parseByKeyCost,
  parseEnvelope,
  parseSummary,
  statusErrorCode,
  toNumber,
} from './usage.js'

const API_BALANCE_URL = 'https://api.deepseek.com/user/balance'
const API_KEY_REF = 'DEEPSEEK_API_KEY'
const REQUEST_TIMEOUT_MS = 15_000
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

function isObject(value) {
  return value !== null && typeof value === 'object'
}

async function fetchJson(fetchImpl, url, headers) {
  let response
  try {
    response = await fetchImpl(url, {
      method: 'GET',
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
  } catch (error) {
    if (error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      throw new StatusError('timeout')
    }
    throw new StatusError('network')
  }
  if (!response.ok) {
    try { await response.body?.cancel() } catch { /* ignore */ }
    if (response.status === 401 || response.status === 403) throw new StatusError('auth')
    throw new StatusError('upstream')
  }
  let text
  try {
    text = await response.text()
  } catch (error) {
    if (error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      throw new StatusError('timeout')
    }
    throw new StatusError('network')
  }
  if (text === '') throw new StatusError('protocol')
  try {
    return JSON.parse(text)
  } catch {
    throw new StatusError('protocol')
  }
}

function safeLink(value) {
  if (typeof value !== 'string' || value === '') return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    return null
  }
}

function safeLinks(links, origin) {
  return {
    usage: safeLink(links?.usageUrl) ?? (origin ? `${origin}/usage` : null),
    topUp: safeLink(links?.topUpUrl) ?? (origin ? `${origin}/top_up` : null),
  }
}

/**
 * The Platform expects its five client identity headers beside the Host-only
 * account token. Values mirror the account service's own Platform requests.
 */
function platformClientHeaders(session) {
  const headers = {}
  if (isObject(session.requestHeaders)) {
    for (const [key, value] of Object.entries(session.requestHeaders)) {
      if (typeof value === 'string') headers[key] = value
    }
  }
  const version = String(process.env.DSH_CLIENT_VERSION || process.env.DSH_VERSION || '0.3.0')
  const desktop = process.env.DSH_PROFILE === 'desktop'
  const platform = desktop
    ? process.platform === 'win32' ? 'desktop-win'
      : process.platform === 'darwin' ? 'desktop-mac' : 'desktop-linux'
    : 'web'
  let wireLocale = 'zh_CN'
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale || ''
    if (locale !== '' && !locale.toLowerCase().startsWith('zh')) wireLocale = 'en_US'
  } catch { /* keep zh_CN */ }
  Object.assign(headers, {
    'x-client-bundle-id': '',
    'x-client-platform': platform,
    'x-client-version': version,
    'x-client-locale': wireLocale,
    'x-client-timezone-offset': String(-new Date().getTimezoneOffset() * 60),
  })
  return headers
}

/** Choose funded CNY, funded USD, present CNY, present USD, then the first row. */
function chooseBalanceInfo(infos) {
  if (!Array.isArray(infos)) return null
  const rows = []
  for (const info of infos) {
    if (!isObject(info) || typeof info.currency !== 'string' || info.currency.trim() === '') continue
    const total = toNumber(info.total_balance)
    const bonus = toNumber(info.granted_balance)
    const toppedUp = toNumber(info.topped_up_balance)
    if (total === null || bonus === null || toppedUp === null) continue
    rows.push({ currency: info.currency.trim().toUpperCase(), total, bonus, toppedUp })
  }
  if (rows.length === 0) return null
  const funded = rows.filter((row) => row.total > 0)
  const ordered = ['CNY', 'USD']
  return ordered.map((currency) => funded.find((row) => row.currency === currency)).find(Boolean)
    ?? ordered.map((currency) => rows.find((row) => row.currency === currency)).find(Boolean)
    ?? funded[0]
    ?? rows[0]
}

async function collectAccount(account, fetchImpl, now) {
  let state
  try {
    state = await account.getState()
  } catch {
    throw new StatusError('internal')
  }
  if (!state || state.status !== 'credential-stored') return null
  if (typeof account.getPlatformSession !== 'function') throw new StatusError('internal')

  let session
  try {
    session = await account.getPlatformSession()
  } catch {
    throw new StatusError('auth')
  }
  if (!isObject(session) || typeof session.token !== 'string' || session.token === '' || typeof session.origin !== 'string') {
    throw new StatusError('auth')
  }
  let origin
  try {
    const parsed = new URL(session.origin)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new Error('protocol')
    origin = parsed.origin
  } catch {
    throw new StatusError('internal')
  }

  const range = beijingRange(now)
  const query = `?start=${range.monthStartSec}&end=${range.nextMonthStartSec}&tz=${BEIJING_OFFSET_SECONDS}`
  const headers = {
    ...platformClientHeaders(session),
    accept: 'application/json',
    origin,
    referer: `${origin}/usage`,
    'user-agent': USER_AGENT,
    'x-dsh-auth-token': session.token,
  }
  const [summaryResult, amountResult, costResult] = await Promise.allSettled([
    fetchJson(fetchImpl, `${origin}/api/v0/users/get_user_summary`, headers),
    fetchJson(fetchImpl, `${origin}/api/v0/usage/by_api_key/amount${query}`, headers),
    fetchJson(fetchImpl, `${origin}/api/v0/usage/by_api_key/cost${query}`, headers),
  ])
  if (summaryResult.status === 'rejected') throw summaryResult.reason

  const summary = parseSummary(parseEnvelope(summaryResult.value))
  const payload = {
    ok: true,
    source: 'account',
    updatedAt: now.toISOString(),
    month: range.monthKey,
    balance: {
      currency: summary.currency,
      toppedUp: summary.toppedUp,
      bonus: summary.bonus,
      total: summary.total,
    },
    spend: {
      currency: summary.currency,
      total: summary.totalCost,
      today: null,
      month: null,
    },
    usage: null,
    usageError: null,
    links: safeLinks(state.links, origin),
  }

  try {
    if (amountResult.status === 'rejected') throw amountResult.reason
    if (costResult.status === 'rejected') throw costResult.reason
    const usage = parseByKeyAmount(
      parseEnvelope(amountResult.value),
      range.dayStartSec,
      range.dayEndSec,
    )
    const cost = parseByKeyCost(
      parseEnvelope(costResult.value),
      range.dayStartSec,
      range.dayEndSec,
      summary.currency,
    )
    payload.usage = usage
    payload.spend.currency = cost.currency
    payload.spend.today = cost.today
    payload.spend.month = cost.month
    if (cost.currency !== summary.currency) payload.spend.total = null
  } catch (error) {
    // Balance and total spend remain useful when the private usage endpoints fail.
    payload.usageError = statusErrorCode(error, 'unknown')
  }
  return payload
}

async function collectApiKey(credentials, fetchImpl, now) {
  if (!credentials || typeof credentials.resolve !== 'function') return null
  let credential
  try {
    credential = await credentials.resolve(API_KEY_REF)
  } catch {
    return null
  }
  if (!credential || typeof credential.value !== 'string' || credential.value.trim() === '') return null

  let body
  try {
    body = await fetchJson(fetchImpl, API_BALANCE_URL, {
      accept: 'application/json',
      authorization: `Bearer ${credential.value.trim()}`,
    })
  } catch (error) {
    if (error instanceof StatusError && error.code === 'auth') throw new StatusError('api-key-auth')
    throw error
  }
  if (!isObject(body) || !Array.isArray(body.balance_infos)) throw new StatusError('protocol')
  const balance = chooseBalanceInfo(body.balance_infos)
  if (balance === null) throw new StatusError('protocol')
  return {
    ok: true,
    source: 'api-key',
    updatedAt: now.toISOString(),
    month: null,
    balance,
    spend: null,
    usage: null,
    usageError: 'no-account',
    links: null,
  }
}

/**
 * Collect one complete status payload. A signed-in DSH DeepSeek account is
 * preferred; a configured API key supplies balance-only data when signed out.
 */
export async function collectStatus({ account, credentials, fetchImpl = fetch, now = new Date() } = {}) {
  if (account) {
    const result = await collectAccount(account, fetchImpl, now)
    if (result !== null) return result
  }
  const fallback = await collectApiKey(credentials, fetchImpl, now)
  if (fallback !== null) return fallback
  throw new StatusError('no-account')
}
