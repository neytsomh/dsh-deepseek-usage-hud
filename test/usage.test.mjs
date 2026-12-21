import test from 'node:test'
import assert from 'node:assert/strict'

import {
  beijingRange,
  parseByKeyAmount,
  parseByKeyCost,
  parseEnvelope,
  parseSummary,
} from '../lib/usage.js'
import { collectStatus } from '../lib/collect.js'

const SECRET_TOKEN = 'secret-account-token-must-not-leak'
const SECRET_API_KEY = 'sk-secret-api-key-must-not-leak'

function summaryEnvelope() {
  return {
    code: 0,
    data: {
      biz_code: 0,
      biz_data: {
        normal_wallets: [
          { currency: 'CNY', balance: '80.00' },
          { currency: 'USD', balance: '0.00' },
        ],
        bonus_wallets: [{ currency: 'CNY', balance: '4.59' }],
        total_costs: [{ currency: 'CNY', amount: '136.82' }],
      },
    },
  }
}

function amountEnvelope() {
  return {
    code: 0,
    data: {
      biz_code: 0,
      biz_data: {
        series: [{
          buckets: [
            {
              time: 1797784800,
              usage: {
                PROMPT_CACHE_HIT_TOKEN: 1000,
                PROMPT_CACHE_MISS_TOKEN: 200,
                RESPONSE_TOKEN: 50,
                REQUEST: 2,
              },
            },
            {
              time: 1797782399,
              usage: {
                PROMPT_CACHE_HIT_TOKEN: 3000,
                PROMPT_CACHE_MISS_TOKEN: 400,
                RESPONSE_TOKEN: 100,
                REQUEST: 3,
              },
            },
          ],
        }],
      },
    },
  }
}

function costEnvelope() {
  return {
    code: 0,
    data: {
      biz_code: 0,
      biz_data: {
        data: [
          {
            currency: 'CNY',
            series: [{
              buckets: [
                { time: 1797784800, cost: '1.25' },
                { time: 1797782399, cost: '2.50' },
              ],
            }],
          },
          {
            currency: 'USD',
            series: [{ buckets: [{ time: 1797784800, cost: '9.99' }] }],
          },
        ],
      },
    },
  }
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

test('Beijing range crosses the UTC day and month at 16:00 UTC', () => {
  const range = beijingRange(new Date('2026-12-20T16:30:00.000Z'))
  assert.equal(range.date, '2026-12-21')
  assert.equal(range.monthKey, '2026-12')
  assert.equal(range.dayStartSec, Date.UTC(2026, 11, 20, 16, 0, 0) / 1000)
  assert.equal(range.dayEndSec, Date.UTC(2026, 11, 21, 16, 0, 0) / 1000)
  assert.equal(range.monthStartSec, Date.UTC(2026, 10, 30, 16, 0, 0) / 1000)
  assert.equal(range.nextMonthStartSec, Date.UTC(2026, 11, 31, 16, 0, 0) / 1000)
})

test('summary selects funded CNY and sums top-up, bonus, and total cost', () => {
  const summary = parseSummary(parseEnvelope(summaryEnvelope()))
  assert.deepEqual(summary, {
    currency: 'CNY',
    toppedUp: 80,
    bonus: 4.59,
    total: 84.59,
    totalCost: 136.82,
  })
})

test('envelope business code 40003 is classified as an auth failure', () => {
  assert.throws(
    () => parseEnvelope({ code: 0, data: { biz_code: 40003, biz_data: {} } }),
    (error) => error.code === 'auth',
  )
  assert.throws(() => parseEnvelope({ code: 0, data: {} }), (error) => error.code === 'protocol')
})

test('by-key amount separates today from the rest of the month', () => {
  const usage = parseByKeyAmount({ series: [{ buckets: [
    { time: 999, usage: { PROMPT_CACHE_HIT_TOKEN: 100, PROMPT_CACHE_MISS_TOKEN: 50, RESPONSE_TOKEN: 20, REQUEST: 2 } },
    { time: 1000, usage: { PROMPT_CACHE_HIT_TOKEN: 10, PROMPT_CACHE_MISS_TOKEN: 5, RESPONSE_TOKEN: 2, REQUEST: 1 } },
    { time: 1999, usage: { PROMPT_TOKEN: 200, RESPONSE_TOKEN: 30, REQUEST: 1 } },
    { time: 2000, usage: { PROMPT_TOKEN: 500, RESPONSE_TOKEN: 50, REQUEST: 4 } },
  ] }] }, 1000, 2000)
  assert.deepEqual(usage, {
    month: { tokens: 967, requests: 8 },
    today: { tokens: 247, requests: 2 },
  })
})

test('by-key amount also accepts the data-grouped response shape', () => {
  const usage = parseByKeyAmount({
    data: [{
      series: [{ buckets: [{ time: 1500, usage: { PROMPT_CACHE_MISS_TOKEN: 10, RESPONSE_TOKEN: 5, REQUEST: 1 } }] }],
    }],
  }, 1000, 2000)
  assert.deepEqual(usage, {
    month: { tokens: 15, requests: 1 },
    today: { tokens: 15, requests: 1 },
  })
})

test('by-key cost selects the wallet currency and sums timezone boundaries', () => {
  const cost = parseByKeyCost({
    data: [
      { currency: 'CNY', series: [{ buckets: [
        { time: 999, cost: '1.25' },
        { time: 1000, cost: '2.50' },
        { time: 2000, cost: '9.99' },
      ] }] },
      { currency: 'USD', series: [{ buckets: [{ time: 1000, cost: '100' }] }] },
    ],
  }, 1000, 2000, 'CNY')
  assert.deepEqual(cost, { currency: 'CNY', month: 13.74, today: 2.5 })
})

function accountFixture(overrides = {}) {
  return {
    async getState() {
      return {
        status: 'credential-stored',
        links: {
          usageUrl: 'https://platform.deepseek.com/usage',
          topUpUrl: 'https://platform.deepseek.com/top_up',
        },
      }
    },
    async getPlatformSession() {
      return {
        origin: 'https://platform.deepseek.com',
        token: SECRET_TOKEN,
        requestHeaders: { cookie: 'deployment-cookie' },
      }
    },
    ...overrides,
  }
}

async function collectWith(account, fetchImpl, credentials) {
  return collectStatus({
    account,
    credentials,
    fetchImpl,
    now: new Date('2026-12-21T04:00:00.000Z'),
  })
}

test('account collection returns balance, spend, and tokens without leaking the token', async () => {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push({ url, init })
    if (url.endsWith('/api/v0/users/get_user_summary')) return jsonResponse(summaryEnvelope())
    if (url.includes('/api/v0/usage/by_api_key/amount')) return jsonResponse(amountEnvelope())
    if (url.includes('/api/v0/usage/by_api_key/cost')) return jsonResponse(costEnvelope())
    throw new Error('unexpected URL ' + url)
  }
  const payload = await collectWith(accountFixture(), fetchImpl)
  assert.equal(payload.ok, true)
  assert.equal(payload.source, 'account')
  assert.equal(payload.month, '2026-12')
  assert.deepEqual(payload.balance, { currency: 'CNY', toppedUp: 80, bonus: 4.59, total: 84.59 })
  assert.deepEqual(payload.spend, { currency: 'CNY', total: 136.82, today: 1.25, month: 3.75 })
  assert.deepEqual(payload.usage, {
    month: { tokens: 4750, requests: 5 },
    today: { tokens: 1250, requests: 2 },
  })
  assert.equal(payload.usageError, null)
  assert.equal(payload.links.usage, 'https://platform.deepseek.com/usage')
  assert.equal(JSON.stringify(payload).includes(SECRET_TOKEN), false)
  assert.equal(JSON.stringify(payload).includes('deployment-cookie'), false)

  assert.equal(calls.length, 3)
  for (const call of calls) {
    assert.equal(call.init.headers['x-dsh-auth-token'], SECRET_TOKEN)
    assert.equal(call.init.headers['x-client-locale'], 'zh_CN')
    assert.ok(typeof call.init.headers['x-client-version'] === 'string'
      && call.init.headers['x-client-version'].length > 0)
    assert.ok(['web', 'desktop-win', 'desktop-mac', 'desktop-linux']
      .includes(call.init.headers['x-client-platform']))
    assert.equal(call.init.headers.redirect, undefined)
    assert.equal(call.init.redirect, 'error')
  }
  const amountCall = calls.find((call) => call.url.includes('/amount'))
  const url = new URL(amountCall.url)
  assert.equal(url.origin, 'https://platform.deepseek.com')
  assert.equal(url.searchParams.get('tz'), '28800')
  assert.equal(url.searchParams.get('start'), String(Date.UTC(2026, 10, 30, 16, 0, 0) / 1000))
  assert.equal(url.searchParams.get('end'), String(Date.UTC(2026, 11, 31, 16, 0, 0) / 1000))
})

test('a usage endpoint failure keeps the balance and total spend', async () => {
  const fetchImpl = async (url) => {
    if (url.endsWith('/api/v0/users/get_user_summary')) return jsonResponse(summaryEnvelope())
    if (url.includes('/api/v0/usage/by_api_key/amount')) return jsonResponse(amountEnvelope())
    if (url.includes('/api/v0/usage/by_api_key/cost')) return jsonResponse({ error: 'bad gateway' }, 502)
    throw new Error('unexpected URL ' + url)
  }
  const payload = await collectWith(accountFixture(), fetchImpl)
  assert.equal(payload.source, 'account')
  assert.equal(payload.balance.total, 84.59)
  assert.equal(payload.spend.total, 136.82)
  assert.equal(payload.spend.today, null)
  assert.equal(payload.spend.month, null)
  assert.equal(payload.usage, null)
  assert.equal(payload.usageError, 'upstream')
})

test('an API key provides balance-only data when no account is signed in', async () => {
  const calls = []
  const credentials = {
    async resolve(ref) {
      assert.equal(ref, 'DEEPSEEK_API_KEY')
      return { value: SECRET_API_KEY, source: 'stored' }
    },
  }
  const fetchImpl = async (url, init) => {
    calls.push({ url, init })
    return jsonResponse({
      is_available: true,
      balance_infos: [{
        currency: 'CNY',
        total_balance: '84.59',
        granted_balance: '4.59',
        topped_up_balance: '80.00',
      }],
    })
  }
  const payload = await collectWith(undefined, fetchImpl, credentials)
  assert.equal(payload.source, 'api-key')
  assert.deepEqual(payload.balance, { currency: 'CNY', total: 84.59, bonus: 4.59, toppedUp: 80 })
  assert.equal(payload.spend, null)
  assert.equal(payload.usage, null)
  assert.equal(payload.usageError, 'no-account')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, 'https://api.deepseek.com/user/balance')
  assert.equal(calls[0].init.headers.authorization, 'Bearer ' + SECRET_API_KEY)
  assert.equal(JSON.stringify(payload).includes(SECRET_API_KEY), false)
})

test('a stored account with an expired session is reported as auth, not API-key fallback', async () => {
  const account = accountFixture({
    async getPlatformSession() { throw new Error('session unavailable') },
  })
  const credentials = { async resolve() { throw new Error('must not fall back') } }
  await assert.rejects(collectWith(account, async () => { throw new Error('must not fetch') }, credentials),
    (error) => error.code === 'auth')
})

test('signed-out with no API key reports no-account', async () => {
  const account = accountFixture({ async getState() { return { status: 'signed-out' } } })
  const credentials = { async resolve() { return undefined } }
  await assert.rejects(collectWith(account, async () => { throw new Error('must not fetch') }, credentials),
    (error) => error.code === 'no-account')
})
