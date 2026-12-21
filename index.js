/**
 * Host half of the DeepSeek usage HUD. It answers one authenticated, read-only
 * route with sanitized balance and usage totals. Account tokens and API keys
 * stay inside the Host process and are never returned to the browser.
 */
import { collectStatus } from './lib/collect.js'
import { statusErrorCode } from './lib/usage.js'

export const inject = ['webServer']

const STATUS_ROUTE = '/dsh-deepseek-usage/status'
const CACHE_TTL_MS = 10_000
const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
}

function jsonResponse(status, payload) {
  return new Response(JSON.stringify(payload), { status, headers: JSON_HEADERS })
}

function httpStatusFor(code) {
  if (code === 'no-account') return 503
  if (code === 'auth' || code === 'api-key-auth') return 401
  if (code === 'timeout') return 504
  if (code === 'network' || code === 'upstream' || code === 'protocol') return 502
  return 500
}

export function apply(ctx) {
  let cached = null
  let inFlight = null

  function load(force) {
    if (!force && cached !== null && Date.now() - cached.at < CACHE_TTL_MS) {
      return Promise.resolve(cached.payload)
    }
    if (inFlight !== null) return inFlight
    const account = ctx.get('deepseekAccount')
    const credentials = ctx.get('credentials')
    const request = collectStatus({ account, credentials })
      .then((payload) => {
        cached = { at: Date.now(), payload }
        return payload
      })
      .finally(() => {
        if (inFlight === request) inFlight = null
      })
    inFlight = request
    return request
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: STATUS_ROUTE,
    auth: 'required',
    resource: async (request) => {
      let force = false
      try {
        force = new URL(request.url).searchParams.get('refresh') === '1'
      } catch {
        force = false
      }
      try {
        return jsonResponse(200, await load(force))
      } catch (error) {
        const code = statusErrorCode(error, 'internal')
        if (code === 'internal') console.error('[deepseek-usage] status request failed')
        return jsonResponse(httpStatusFor(code), { ok: false, error: { code } })
      }
    },
  }), 'deepseek-usage: status route')
}
