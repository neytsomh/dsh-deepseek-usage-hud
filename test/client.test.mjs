import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('client module registers one overlay entry with complete zh/en dictionaries', async () => {
  let registration = null
  globalThis.window = {
    __ModuleLoader__: { load(definition) { registration = definition } },
    localStorage: { getItem() { return null }, setItem() {} },
  }
  await import('../client.js')
  assert.ok(registration)
  assert.equal(registration.id, 'dsh-deepseek-usage-hud')

  const React = {
    createElement() { return null },
    useState() {},
    useEffect() {},
    useRef() {},
    useCallback() {},
    useSyncExternalStore() {},
  }
  const ReactDOM = { createPortal(node) { return node } }
  const plugin = registration.factory((specifier) => {
    if (specifier === 'react') return React
    if (specifier === 'react-dom') return ReactDOM
    throw new Error('unexpected require ' + specifier)
  })
  assert.deepEqual(plugin.inject, ['slots', 'locale'])

  const dictionaries = new Map()
  const registrations = []
  const ctx = {
    locale: {
      register(ns, lang, dict) {
        dictionaries.set(lang, dict)
        return () => {}
      },
      bind() { return (key) => key },
    },
    slots: {
      inject(owner, callback) { callback() },
      register(options) {
        registrations.push(options)
        return () => {}
      },
    },
    effect(callback) { callback() },
  }
  plugin.apply(ctx)

  assert.equal(registrations.length, 1)
  assert.equal(registrations[0].name, 'shell.overlay')
  assert.equal(registrations[0].id, 'deepseek-usage-hud')

  const zh = dictionaries.get('zh')
  const en = dictionaries.get('en')
  assert.ok(zh && en)
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort())

  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  const usedKeys = new Set(Array.from(source.matchAll(/\bt\('([^']+)'\)/g), (match) => match[1]))
  assert.ok(usedKeys.has('pop.auto'))
  for (const key of usedKeys) {
    assert.ok(Object.hasOwn(zh, key), 'missing zh locale key: ' + key)
    assert.ok(Object.hasOwn(en, key), 'missing en locale key: ' + key)
  }
})
