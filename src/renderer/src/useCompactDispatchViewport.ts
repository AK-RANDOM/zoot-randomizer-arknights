import { useSyncExternalStore } from 'react'

const query = '(max-width: 960px)'
const changeEvent = 'compact-card-viewport-change'

/** Keep CSS and React card presentation on the same viewport decision. */
export function initializeCompactCardViewport(): () => void {
  const media = window.matchMedia(query)
  const mobile = window.matchMedia('(max-width: 760px)')
  const update = (): void => {
    // Compact uses portraits by default; the preview can opt back into mini cards.
    const forceFullSize = document.documentElement.dataset.previewFullSizeCards !== 'false'
    document.documentElement.dataset.compactCards = String(
      media.matches && !(forceFullSize && !mobile.matches),
    )
    window.dispatchEvent(new Event(changeEvent))
  }
  media.addEventListener('change', update)
  mobile.addEventListener('change', update)
  window.addEventListener('preview-card-style-change', update)
  update()
  return () => {
    media.removeEventListener('change', update)
    mobile.removeEventListener('change', update)
    window.removeEventListener('preview-card-style-change', update)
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
