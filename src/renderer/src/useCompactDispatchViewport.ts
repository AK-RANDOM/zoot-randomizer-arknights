import { useSyncExternalStore } from 'react'

const query = '(max-width: 760px)'
const changeEvent = 'compact-card-viewport-change'

/** Keep CSS and React card presentation on the same viewport decision. */
export function initializeCompactCardViewport(): () => void {
  const media = window.matchMedia(query)
  const update = (): void => {
    document.documentElement.dataset.compactCards = String(media.matches)
    window.dispatchEvent(new Event(changeEvent))
  }
  media.addEventListener('change', update)
  update()
  return () => {
    media.removeEventListener('change', update)
  }
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(changeEvent, onChange)
  return () => window.removeEventListener(changeEvent, onChange)
}

export default function useCompactDispatchViewport(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.compactCards === 'true',
    () => false,
  )
}
