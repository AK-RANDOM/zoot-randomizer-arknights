import { afterEach, expect, it, vi } from 'vitest'
import { observeNearViewport } from './viewportVisibility'

afterEach(() => vi.unstubAllGlobals())

it('shares viewport observation and releases all callbacks on disconnect', () => {
  let deliver!: (entries: { target: Element; isIntersecting: boolean }[]) => void
  const observe = vi.fn(),
    unobserve = vi.fn(),
    disconnect = vi.fn()
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: typeof deliver) {
        deliver = callback
      }
      observe = observe
      unobserve = unobserve
      disconnect = disconnect
    },
  )
  const element = {} as Element
  const first = vi.fn(),
    second = vi.fn()
  const stopFirst = observeNearViewport(element, first)
  const stopSecond = observeNearViewport(element, second)
  expect(observe).toHaveBeenCalledTimes(1)
  deliver([{ target: element, isIntersecting: true }])
  expect(first).toHaveBeenCalledWith(true)
  expect(second).toHaveBeenCalledWith(true)
  stopFirst()
  expect(unobserve).not.toHaveBeenCalled()
  stopSecond()
  expect(unobserve).toHaveBeenCalledWith(element)
  expect(disconnect).toHaveBeenCalledTimes(1)
})
