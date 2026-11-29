import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ImportedArknightsAccount } from '../../shared/arknightsAccount'

const snapshot = (level: number): ImportedArknightsAccount => ({
  schemaVersion: 1,
  server: 'en',
  fetchedAt: '2026-11-30T00:00:00Z',
  operators: [{ operatorId: 'char_test', elite: 2, level }],
  ownedSkinIds: [],
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('manual imported account state', () => {
  it('publishes changed equipped operator and form skins even with the same account timestamp', async () => {
    vi.resetModules()
    vi.stubGlobal('window', {
      desktop: { platform: 'win32', getImportedArknightsAccount: async () => null },
    })
    const state = await import('./arknightsAccountState')
    const listener = vi.fn()
    const stop = state.subscribeImportedArknightsAccount(listener)
    await state.loadImportedArknightsAccount()
    const first = snapshot(90)
    first.operators[0].equippedSkinId = 'char_test#one'
    first.operators[0].forms = [
      { formId: 'char_form', level: 80, elite: 2, equippedSkinId: 'char_form#one' },
    ]
    state.notifyImportedArknightsAccountChanged(first)
    const next = structuredClone(first)
    next.operators[0].equippedSkinId = 'char_test#two'
    next.operators[0].forms![0].equippedSkinId = 'char_form#two'
    listener.mockClear()
    state.notifyImportedArknightsAccountChanged(next)
    expect(listener).toHaveBeenCalledTimes(1)
    expect(state.getCachedImportedArknightsAccount()).toEqual(next)
    stop()
  })
  it('loads once across subscribers and never polls or reloads on navigation', async () => {
    vi.resetModules()
    vi.useFakeTimers()
    const get = vi.fn(async () => snapshot(50))
    vi.stubGlobal('window', { desktop: { platform: 'win32', getImportedArknightsAccount: get } })
    const state = await import('./arknightsAccountState')
    const stop = state.subscribeImportedArknightsAccount(vi.fn())
    await state.loadImportedArknightsAccount()
    state.subscribeImportedArknightsAccount(vi.fn())()
    stop()
    const resumed = state.subscribeImportedArknightsAccount(vi.fn())
    await vi.advanceTimersByTimeAsync(60000)
    expect(get).toHaveBeenCalledTimes(1)
    expect(state.getCachedImportedArknightsAccount()).toEqual(snapshot(50))
    resumed()
  })

  it('does not let an old startup read overwrite manual sync or clear', async () => {
    vi.resetModules()
    let resolve!: (value: ImportedArknightsAccount | null) => void
    vi.stubGlobal('window', {
      desktop: {
        platform: 'win32',
        getImportedArknightsAccount: () =>
          new Promise<ImportedArknightsAccount | null>((accept) => {
            resolve = accept
          }),
      },
    })
    const state = await import('./arknightsAccountState')
    const pending = state.loadImportedArknightsAccount()
    state.notifyImportedArknightsAccountChanged(snapshot(90))
    resolve(snapshot(50))
    await pending
    expect(state.getCachedImportedArknightsAccount()).toEqual(snapshot(90))
    state.notifyImportedArknightsAccountChanged(null)
    expect(await state.loadImportedArknightsAccount()).toBeNull()
  })

  it('refreshes browser imports on another tab changing or clearing storage', async () => {
    vi.resetModules()
    const events = new EventTarget(),
      localStorage = {}
    const get = vi
      .fn()
      .mockResolvedValueOnce(snapshot(50))
      .mockResolvedValueOnce(snapshot(90))
      .mockResolvedValueOnce(null)
    vi.stubGlobal('window', {
      localStorage,
      desktop: { platform: 'browser', getImportedArknightsAccount: get },
      addEventListener: events.addEventListener.bind(events),
      removeEventListener: events.removeEventListener.bind(events),
    })
    const state = await import('./arknightsAccountState')
    const stop = state.subscribeImportedArknightsAccount(vi.fn())
    await state.loadImportedArknightsAccount()
    const changed = new Event('storage')
    Object.assign(changed, {
      key: 'arknights-randomizer:account-snapshot:v1',
      storageArea: localStorage,
    })
    events.dispatchEvent(changed)
    await Promise.resolve()
    await Promise.resolve()
    expect(state.getCachedImportedArknightsAccount()).toEqual(snapshot(90))
    const cleared = new Event('storage')
    Object.assign(cleared, { key: null, storageArea: localStorage })
    events.dispatchEvent(cleared)
    await Promise.resolve()
    await Promise.resolve()
    expect(state.getCachedImportedArknightsAccount()).toBeNull()
    stop()
    events.dispatchEvent(changed)
    expect(get).toHaveBeenCalledTimes(3)
  })
})
