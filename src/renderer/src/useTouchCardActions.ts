import { useEffect, useRef, useState, type HTMLAttributes } from 'react'

/** Reveal actions on the first touch; keep mouse and keyboard activation immediate. */
export default function useTouchCardActions<T extends HTMLElement>(
  enabled = true,
  immediateTarget?: string,
) {
  const ref = useRef<T>(null)
  const touchPointer = useRef(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const closeOutside = (event: PointerEvent): void => {
      if (event.target instanceof Node && !ref.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [open])

  const handlers: HTMLAttributes<T> & { 'data-touch-actions-open': true | undefined } = {
    'data-touch-actions-open': open || undefined,
    onPointerDownCapture: enabled
      ? (event) => {
          touchPointer.current = event.pointerType === 'touch'
        }
      : undefined,
    onClickCapture: enabled
      ? (event) => {
          if (event.detail === 0 || !touchPointer.current || open) return
          if (
            immediateTarget &&
            event.target instanceof Element &&
            event.target.closest(immediateTarget)
          )
            return
          // Synthesized hover can target an action on the tap that reveals it.
          event.preventDefault()
          event.stopPropagation()
          setOpen(true)
        }
      : undefined,
  }
  return { ref, handlers }
}
