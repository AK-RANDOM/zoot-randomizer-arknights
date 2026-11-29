import { afterEach, expect, it, vi } from 'vitest'
import { initializeCompactCardViewport } from './useCompactDispatchViewport'

afterEach(() => vi.unstubAllGlobals())

it('keeps React and CSS card mode synchronized and limits the preview override to Compact', () => {
  const media = Object.assign(new EventTarget(), { matches: true })
  const mobile = Object.assign(new EventTarget(), { matches: false })
  const previewWindow = Object.assign(new EventTarget(), {
    matchMedia: (query: string) => (query.includes('960') ? media : mobile),
  })
  const dataset: Record<string, string> = {}
  vi.stubGlobal('window', previewWindow)
  vi.stubGlobal('document', { documentElement: { dataset } })
  const cleanup = initializeCompactCardViewport()
  expect(dataset.compactCards).toBe('false')

  dataset.previewFullSizeCards = 'true'
  previewWindow.dispatchEvent(new Event('preview-card-style-change'))
  expect(dataset.compactCards).toBe('false')

  mobile.matches = true
  mobile.dispatchEvent(new Event('change'))
  expect(dataset.compactCards).toBe('true')

  mobile.matches = false
  mobile.dispatchEvent(new Event('change'))
  expect(dataset.compactCards).toBe('false')

  dataset.previewFullSizeCards = 'false'
  previewWindow.dispatchEvent(new Event('preview-card-style-change'))
  expect(dataset.compactCards).toBe('true')

  media.matches = false
  media.dispatchEvent(new Event('change'))
  expect(dataset.compactCards).toBe('false')
  cleanup()
})
