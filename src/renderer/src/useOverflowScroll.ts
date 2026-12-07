import { useEffect, useRef } from 'react'
import { scheduleLayoutMeasurement } from './layoutMeasurements'
import { observeNearViewport } from './viewportVisibility'

export default function useOverflowScroll<Viewport extends HTMLElement>(
  value: string,
  enabled = true,
  axis: 'horizontal' | 'vertical' = 'horizontal',
) {
  const viewportRef = useRef<Viewport>(null)
  const textRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const viewport = viewportRef.current
    const text = textRef.current
    if (!enabled || !viewport || !text) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const pauseMs = 2500
    const pixelsPerSecond = 30
    let animation: Animation | undefined
    let distance = 0
    let visible = false

    const read = (): (() => void) | undefined => {
      const nextDistance = reducedMotion.matches
        ? 0
        : Math.max(
            0,
            axis === 'vertical'
              ? text.scrollHeight - viewport.clientHeight
              : text.scrollWidth - viewport.clientWidth,
          )
      if (nextDistance === distance) return
      return () => {
        distance = nextDistance
        animation?.cancel()
        if (distance === 0) return

        const travelMs = (distance / pixelsPerSecond) * 1000
        const duration = 2 * (pauseMs + travelMs)
        const transform = axis === 'vertical' ? 'translateY' : 'translateX'
        const start = `${transform}(0)`
        const end = `${transform}(-${distance}px)`
        animation = text.animate(
          [
            { transform: start, offset: 0 },
            { transform: start, offset: pauseMs / duration },
            { transform: end, offset: (pauseMs + travelMs) / duration },
            { transform: end, offset: (2 * pauseMs + travelMs) / duration },
            { transform: start, offset: 1 },
          ],
          { duration, easing: 'linear', iterations: Infinity },
        )
      }
    }

    let cancelMeasurement: (() => void) | undefined
    const measure = (): void => {
      if (!visible) return
      cancelMeasurement?.()
      cancelMeasurement = scheduleLayoutMeasurement(read)
    }
    const observer = new ResizeObserver(measure)
    const stopObserving = observeNearViewport(viewport, (nextVisible) => {
      if (visible === nextVisible) return
      visible = nextVisible
      if (visible) {
        observer.observe(viewport)
        observer.observe(text)
        measure()
      } else {
        observer.disconnect()
        cancelMeasurement?.()
        animation?.cancel()
        distance = 0
      }
    })

    reducedMotion.addEventListener('change', measure)
    document.fonts.addEventListener('loadingdone', measure)

    return () => {
      observer.disconnect()
      stopObserving()
      reducedMotion.removeEventListener('change', measure)
      document.fonts.removeEventListener('loadingdone', measure)
      cancelMeasurement?.()
      animation?.cancel()
    }
  }, [value, enabled, axis])

  return { viewportRef, textRef }
}
