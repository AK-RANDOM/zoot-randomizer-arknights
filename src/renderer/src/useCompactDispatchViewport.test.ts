import { afterEach, expect, it, vi } from 'vitest'
import { initializeCompactCardViewport } from './useCompactDispatchViewport'

afterEach(() => vi.unstubAllGlobals())

it('uses full-size cards above 760px and keeps mobile CSS synchronized with React', () => {
  const media = Object.assign(new EventTarget(), { matches: false })
  const previewWindow = Object.assign(new EventTarget(), {
    matchMedia: vi.fn(() => media),
  })
  const dataset: Record<string, string> = {}
  vi.stubGlobal('window', previewWindow)
  vi.stubGlobal('document', { documentElement: { dataset } })
  const cleanup = initializeCompactCardViewport()
  expect(dataset.compactCards).toBe('false')

  expect(previewWindow.matchMedia).toHaveBeenCalledWith('(max-width: 760px)')
  media.matches = true
  media.dispatchEvent(new Event('change'))
  expect(dataset.compactCards).toBe('true')

  media.matches = false
  media.dispatchEvent(new Event('change'))
  expect(dataset.compactCards).toBe('false')
  cleanup()
})
