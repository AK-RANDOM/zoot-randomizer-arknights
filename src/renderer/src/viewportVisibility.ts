const callbacks = new Map<Element, Set<(visible: boolean) => void>>()
let observer: IntersectionObserver | undefined

/** Share one observer; keep a small preload margin without measuring offscreen cards. */
export function observeNearViewport(
  element: Element,
  changed: (visible: boolean) => void,
): () => void {
  if (typeof IntersectionObserver === 'undefined') {
    changed(true)
    return () => undefined
  }
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        for (const callback of callbacks.get(entry.target) ?? []) callback(entry.isIntersecting)
      }
    },
    { rootMargin: '200px' },
  )
  let listeners = callbacks.get(element)
  if (!listeners) {
    listeners = new Set()
    callbacks.set(element, listeners)
    observer.observe(element)
  }
  listeners.add(changed)
  return () => {
    listeners.delete(changed)
    if (!listeners.size) {
      observer?.unobserve(element)
      callbacks.delete(element)
    }
    if (!callbacks.size) {
      observer?.disconnect()
      observer = undefined
    }
  }
}
