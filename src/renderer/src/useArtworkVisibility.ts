import { useCallback, useEffect, useRef, useState } from 'react'
import { observeNearViewport } from './viewportVisibility'

/** Start artwork near the viewport once; keep it ready when scrolling back. */
export default function useArtworkVisibility<ElementType extends HTMLElement>() {
  const ref = useRef<ElementType>(null)
  const attach = useCallback((element: ElementType | null) => {
    ref.current = element
  }, [])
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (ready || !ref.current) return
    return observeNearViewport(ref.current, (visible) => {
      if (visible) setReady(true)
    })
  }, [ready])
  return { ref: attach, ready }
}
