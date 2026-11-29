import { afterEach, expect, it, vi } from 'vitest'
import {
  initializeMiniCardTouchTargets,
  readMiniCardTouchTargets,
  setMiniCardTouchTargets,
  setCardActionSettings,
} from './miniCardTouchTargets'
import {
  normalizeRendererPersistence,
  RENDERER_PERSISTENCE_KEY,
  updateRendererPersistence,
} from './rendererPersistence'

afterEach(() => vi.unstubAllGlobals())

it('defaults missing or invalid touch-target preferences to 35px buttons and an 8px gap', () => {
  for (const value of [undefined, 'invalid', 24]) {
    expect(
      normalizeRendererPersistence({ version: 1, miniCardTouchTargets: value })
        .miniCardTouchTargets,
    ).toBe('default')
    const settings = normalizeRendererPersistence({ version: 1, miniCardTouchTargets: value })
    expect(settings.cardActionButtonHeight).toBe(35)
    expect(settings.cardActionButtonGap).toBe(8)
  }
  expect(
    normalizeRendererPersistence({ version: 1, miniCardTouchTargets: 'minimum' })
      .miniCardTouchTargets,
  ).toBe('minimum')
})

it('persists the selected size and synchronizes CSS after another frame changes it', () => {
  const values = new Map<string, string>()
  const localStorage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value)
    },
  }
  const previewWindow = Object.assign(new EventTarget(), { localStorage })
  const dataset: Record<string, string> = {}
  const properties = new Map<string, string>()
  vi.stubGlobal('window', previewWindow)
  vi.stubGlobal('document', {
    documentElement: {
      dataset,
      style: { setProperty: (key: string, value: string) => properties.set(key, value) },
    },
  })
  const cleanup = initializeMiniCardTouchTargets()
  expect(dataset.miniCardTouchTargets).toBe('default')
  expect(properties.get('--mini-action-target')).toBe('35px')
  expect(properties.get('--mini-action-gap')).toBe('8px')
  setMiniCardTouchTargets('minimum')
  expect(dataset.miniCardTouchTargets).toBe('minimum')
  expect(readMiniCardTouchTargets()).toBe('minimum')
  expect(properties.get('--mini-action-target')).toBe('24px')
  setCardActionSettings({
    cardActionButtonHeight: 48,
    cardActionButtonGap: 8,
    cardActionApplyToFullSize: true,
  })
  expect(properties.get('--mini-action-target')).toBe('48px')
  expect(properties.get('--mini-action-gap')).toBe('8px')
  expect(dataset.cardActionsFullSize).toBe('true')

  setMiniCardTouchTargets('enhanced')
  expect(properties.get('--mini-action-target')).toBe('44px')
  expect(properties.get('--mini-action-gap')).toBe('4px')
  expect(dataset.cardActionsFullSize).toBe('true')

  updateRendererPersistence((state) => ({ ...state, miniCardTouchTargets: 'enhanced' }))
  previewWindow.dispatchEvent(
    Object.assign(new Event('storage'), { key: RENDERER_PERSISTENCE_KEY }),
  )
  expect(dataset.miniCardTouchTargets).toBe('enhanced')
  expect(readMiniCardTouchTargets()).toBe('enhanced')
  cleanup()
})

it('normalizes custom button dimensions and migrates the previous minimum preset', () => {
  const migrated = normalizeRendererPersistence({ version: 1, miniCardTouchTargets: 'minimum' })
  expect(migrated.cardActionButtonHeight).toBe(24)
  expect(migrated.cardActionButtonGap).toBe(4)
  expect(migrated.cardActionApplyToFullSize).toBe(false)
  const clamped = normalizeRendererPersistence({
    version: 1,
    cardActionButtonHeight: 100,
    cardActionButtonGap: -5,
    cardActionApplyToFullSize: true,
  })
  expect(clamped.cardActionButtonHeight).toBe(64)
  expect(clamped.cardActionButtonGap).toBe(0)
  expect(clamped.cardActionApplyToFullSize).toBe(true)
})
