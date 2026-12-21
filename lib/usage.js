/**
 * Pure parsing and calendar helpers for DeepSeek balance and usage responses.
 * No function in this module performs network I/O or handles credentials.
 */

export const BEIJING_OFFSET_SECONDS = 28800

/** A classified failure whose code is safe to send to the browser. */
export class StatusError extends Error {
  constructor(code) {
    super(code)
    this.name = 'StatusError'
    this.code = code
  }
}

export function statusErrorCode(error, fallback = 'internal') {
  return error instanceof StatusError ? error.code : fallback
}

function isObject(value) {
  return value !== null && typeof value === 'object'
}

/** Current Beijing calendar day and month boundaries as epoch seconds. */
export function beijingRange(now = new Date()) {
  const date = now instanceof Date ? now : new Date(now)
  if (!Number.isFinite(date.getTime())) throw new StatusError('internal')
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const pick = (type) => {
    const part = parts.find((item) => item.type === type)
    return part ? Number(part.value) : NaN
  }
  const year = pick('year')
  const month = pick('month')
  const day = pick('day')
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    throw new StatusError('internal')
  }
  const offsetMs = BEIJING_OFFSET_SECONDS * 1000
  const dayStartMs = Date.UTC(year, month - 1, day) - offsetMs
  const monthStartMs = Date.UTC(year, month - 1, 1) - offsetMs
  const nextMonthStartMs = Date.UTC(year, month, 1) - offsetMs
  const pad = (value) => String(value).padStart(2, '0')
  return {
    year,
    month,
    day,
    date: `${year}-${pad(month)}-${pad(day)}`,
    monthKey: `${year}-${pad(month)}`,
    dayStartSec: Math.floor(dayStartMs / 1000),
    dayEndSec: Math.floor((dayStartMs + 86400000) / 1000),
    monthStartSec: Math.floor(monthStartMs / 1000),
    nextMonthStartSec: Math.floor(nextMonthStartMs / 1000),
  }
}

/** Accept finite numbers and non-empty decimal strings, never NaN or Infinity. */
export function toNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (text === '') return null
  const number = Number(text)
  return Number.isFinite(number) ? number : null
}

function roundMoney(value) {
  return Math.round(value * 1e8) / 1e8
}

/** Unwrap `{ code, data: { biz_code, biz_data } }` and classify business failures. */
export function parseEnvelope(body) {
  if (!isObject(body)) throw new StatusError('protocol')
  const code = body.code
  if (code !== undefined && code !== null && code !== 0) {
    if (code === 40002 || code === 40003) throw new StatusError('auth')
    throw new StatusError('upstream')
  }
  const data = body.data
  if (!isObject(data)) throw new StatusError('protocol')
  const bizCode = data.biz_code
  if (bizCode !== undefined && bizCode !== null && bizCode !== 0) {
    if (bizCode === 40002 || bizCode === 40003) throw new StatusError('auth')
    throw new StatusError('upstream')
  }
  if (!Object.hasOwn(data, 'biz_data')) throw new StatusError('protocol')
  return data.biz_data
}

function sumWallets(rows) {
  if (rows === undefined || rows === null) return new Map()
  if (!Array.isArray(rows)) return null
  const totals = new Map()
  for (const row of rows) {
    if (!isObject(row) || typeof row.currency !== 'string') continue
    const currency = row.currency.trim().toUpperCase()
    const amount = toNumber(row.balance)
    if (currency === '' || amount === null) continue
    totals.set(currency, (totals.get(currency) ?? 0) + amount)
  }
  return totals
}

function totalCostOf(rows, currency) {
  if (!Array.isArray(rows)) return null
  let found = false
  let sum = 0
  for (const row of rows) {
    if (!isObject(row)) continue
    if (String(row.currency ?? '').trim().toUpperCase() !== currency) continue
    const amount = toNumber(row.amount)
    if (amount === null) continue
    found = true
    sum += amount
  }
  return found ? roundMoney(sum) : null
}

/**
 * Project `normal_wallets`, `bonus_wallets`, and `total_costs` from the
 * account summary. One funded currency is selected for the whole widget.
 */
export function parseSummary(biz) {
  if (!isObject(biz)) throw new StatusError('protocol')
  const hasNormal = Object.hasOwn(biz, 'normal_wallets')
  const hasBonus = Object.hasOwn(biz, 'bonus_wallets')
  if (!hasNormal && !hasBonus) throw new StatusError('protocol')
  const toppedUp = sumWallets(biz.normal_wallets)
  const bonus = sumWallets(biz.bonus_wallets)
  if (toppedUp === null || bonus === null) throw new StatusError('protocol')
  const currencies = new Set([...toppedUp.keys(), ...bonus.keys()])
  const totalOf = (currency) => (toppedUp.get(currency) ?? 0) + (bonus.get(currency) ?? 0)
  const ordered = ['CNY', 'USD']
  const currency = ordered.find((item) => currencies.has(item) && totalOf(item) > 0)
    ?? ordered.find((item) => currencies.has(item))
    ?? [...currencies][0]
    ?? 'CNY'
  return {
    currency,
    toppedUp: roundMoney(toppedUp.get(currency) ?? 0),
    bonus: roundMoney(bonus.get(currency) ?? 0),
    total: roundMoney(totalOf(currency)),
    totalCost: totalCostOf(biz.total_costs, currency),
  }
}

/** Series-bearing roots: a bare series root, an array, or entries under `data`. */
function seriesRoots(biz) {
  if (Array.isArray(biz)) return biz.filter(isObject)
  if (!isObject(biz)) return []
  if (Array.isArray(biz.series)) return [biz]
  if (Array.isArray(biz.data)) return biz.data.filter(isObject)
  return []
}

function tokensAndRequestsFromUsage(usage) {
  let cacheHit = 0
  let cacheMiss = 0
  let prompt = 0
  let response = 0
  let requests = 0
  if (!isObject(usage)) return { tokens: 0, requests: 0 }
  for (const [rawType, rawAmount] of Object.entries(usage)) {
    const type = String(rawType).toUpperCase()
    const amount = toNumber(rawAmount)
    if (amount === null) continue
    if (type === 'REQUEST') requests += amount
    else if (type === 'PROMPT_CACHE_HIT_TOKEN') cacheHit += amount
    else if (type === 'PROMPT_CACHE_MISS_TOKEN') cacheMiss += amount
    else if (type === 'PROMPT_TOKEN') prompt += amount
    else if (type === 'RESPONSE_TOKEN') response += amount
  }
  // PROMPT_TOKEN is a legacy aggregate. It would double-count cache buckets.
  const tokens = cacheHit + cacheMiss + response + (cacheHit + cacheMiss === 0 ? prompt : 0)
  return { tokens, requests }
}

/**
 * Project the timezone-aware `/usage/by_api_key/amount` response. Every
 * series bucket belongs to the month; buckets inside the Beijing-day range
 * also belong to today.
 */
export function parseByKeyAmount(biz, dayStartSec, dayEndSec) {
  const roots = seriesRoots(biz)
  if (roots.length === 0 || !roots.some((root) => Array.isArray(root.series))) {
    throw new StatusError('protocol')
  }
  let monthTokens = 0
  let monthRequests = 0
  let todayTokens = 0
  let todayRequests = 0
  for (const root of roots) {
    for (const series of Array.isArray(root.series) ? root.series : []) {
      if (!isObject(series)) continue
      for (const bucket of Array.isArray(series.buckets) ? series.buckets : []) {
        if (!isObject(bucket)) continue
        const totals = tokensAndRequestsFromUsage(bucket.usage)
        monthTokens += totals.tokens
        monthRequests += totals.requests
        const time = toNumber(bucket.time)
        if (time !== null && time >= dayStartSec && time < dayEndSec) {
          todayTokens += totals.tokens
          todayRequests += totals.requests
        }
      }
    }
  }
  return {
    month: { tokens: monthTokens, requests: monthRequests },
    today: { tokens: todayTokens, requests: todayRequests },
  }
}

/**
 * Project the timezone-aware `/usage/by_api_key/cost` response. Cost entries
 * may be grouped under `data` by currency, or supplied as a bare entry/array.
 */
export function parseByKeyCost(biz, dayStartSec, dayEndSec, preferredCurrency) {
  const roots = seriesRoots(biz)
  if (roots.length === 0) throw new StatusError('protocol')

  const totals = new Map()
  for (const entry of roots) {
    const currency = String(entry.currency ?? '').trim().toUpperCase() || 'CNY'
    if (!totals.has(currency)) totals.set(currency, { month: 0, today: 0 })
    const row = totals.get(currency)
    for (const series of Array.isArray(entry.series) ? entry.series : []) {
      if (!isObject(series)) continue
      for (const bucket of Array.isArray(series.buckets) ? series.buckets : []) {
        if (!isObject(bucket)) continue
        const amount = toNumber(bucket.cost)
        if (amount === null) continue
        row.month += amount
        const time = toNumber(bucket.time)
        if (time !== null && time >= dayStartSec && time < dayEndSec) row.today += amount
      }
    }
  }
  if (totals.size === 0) throw new StatusError('protocol')
  const wanted = String(preferredCurrency ?? '').trim().toUpperCase()
  const currency = totals.has(wanted) ? wanted : [...totals.keys()][0]
  const row = totals.get(currency)
  return { currency, month: roundMoney(row.month), today: roundMoney(row.today) }
}
