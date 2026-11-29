import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import './ViewportPreview.css'
import CardActionSettings from './CardActionSettings'

const variants = [
  { label: 'Desktop', width: 1280 },
  { label: 'Compact', width: 960 },
  { label: 'Mobile', width: 760 },
  { label: 'Narrow', width: 520 },
]
const sliderMin = 320
const sliderMax = 2560
const breakpoints = [520, 760, 960]
const snapDistance = 24

export const isViewportPreview = new URLSearchParams(window.location.search).has('viewportPreview')

export default function ViewportPreview(): React.JSX.Element | null {
  const [open, setOpen] = useState(false)
  const [width, setWidth] = useState<number | null>(null)
  const [above, setAbove] = useState(false)
  const [fullSizeCards, setFullSizeCards] = useState(true)
  const frameRef = useRef<HTMLIFrameElement>(null)
  const keyboardResize = useRef(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [available, setAvailable] = useState({
    width: window.innerWidth,
    height: window.innerHeight,
  })

  const updatePreviewCards = (): void => {
    const frame = frameRef.current
    if (!frame?.contentDocument || !frame.contentWindow) return
    frame.contentDocument.documentElement.dataset.previewFullSizeCards = String(fullSizeCards)
    frame.contentWindow.dispatchEvent(new Event('preview-card-style-change'))
  }

  useEffect(updatePreviewCards, [fullSizeCards])

  useEffect(() => {
    const resize = (): void =>
      setAvailable({ width: window.innerWidth, height: window.innerHeight })
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])

  useEffect(() => {
    if (!open) return
    const escape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setOpen(false)
        setWidth(null)
      }
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [open])

  useEffect(() => {
    if (width === null) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [width])

  if (isViewportPreview) return null

  const targetWidth = (width ?? 1280) + (above ? 1 : 0)
  const scale = Math.min(1, Math.max(1, available.width - 24) / targetWidth)
  const height = Math.max(1, available.height - 240)
  const selectWidth = (next: number): void => {
    if (!previewUrl) {
      const url = new URL(window.location.href)
      url.searchParams.set('viewportPreview', '1')
      setPreviewUrl(url.href)
    }
    setWidth(next)
  }

  return createPortal(
    <>
      {previewUrl && (
        <div className="viewport-preview-stage" hidden={width === null}>
          <iframe
            ref={frameRef}
            onLoad={updatePreviewCards}
            title="App viewport preview"
            src={previewUrl}
            style={{ width: targetWidth, height: height / scale, transform: `scale(${scale})` }}
          />
        </div>
      )}
      <aside className="viewport-preview" aria-label="Viewport preview controls">
        {open && (
          <div className="viewport-preview-controls" id="viewport-preview-controls">
            <strong>Viewport preview</strong>
            <p>A separate app view. Width changes keep this preview running.</p>
            <div className="viewport-preview-widths">
              {variants.map((variant) => (
                <button
                  type="button"
                  key={variant.width}
                  aria-pressed={width === variant.width}
                  onClick={() => selectWidth(variant.width)}
                >
                  <span>{variant.label}</span>
                  <small>{variant.width}px</small>
                </button>
              ))}
            </div>
            <label htmlFor="viewport-preview-width">Width: {targetWidth}px</label>
            <div className="viewport-preview-slider-wrap">
              <input
                id="viewport-preview-width"
                className="viewport-preview-slider"
                type="range"
                min={sliderMin}
                max={sliderMax}
                step={1}
                value={targetWidth}
                aria-valuetext={`${targetWidth} pixels`}
                onPointerDown={() => {
                  keyboardResize.current = false
                }}
                onKeyDown={() => {
                  keyboardResize.current = true
                }}
                onChange={(event) => {
                  const next = Number(event.target.value)
                  const snap = breakpoints.find((point) => Math.abs(point - next) <= snapDistance)
                  setAbove(false)
                  selectWidth(!keyboardResize.current && snap !== undefined ? snap : next)
                }}
              />
              <div className="viewport-preview-slider-marks" aria-hidden="true">
                {breakpoints.map((point) => (
                  <span
                    key={point}
                    className={targetWidth === point ? 'is-active' : undefined}
                    style={{ left: `${((point - sliderMin) / (sliderMax - sliderMin)) * 100}%` }}
                  >
                    <small>{point}</small>
                  </span>
                ))}
              </div>
            </div>
            <CardActionSettings />
            <label>
              <input
                type="checkbox"
                checked={fullSizeCards}
                onChange={(event) => setFullSizeCards(event.target.checked)}
              />
              Full-size cards in Compact preview
            </label>
            <label>
              <input
                type="checkbox"
                checked={above}
                onChange={(event) => setAbove(event.target.checked)}
              />
              +1px (above breakpoint)
            </label>
            <output aria-live="polite">
              {width === null
                ? `Current window: ${available.width}px`
                : `${targetWidth}px · ${Math.round(scale * 100)}% scale`}
            </output>
            <button
              type="button"
              onClick={() => {
                setWidth(null)
                setOpen(false)
              }}
            >
              Return to app
            </button>
          </div>
        )}
        <button
          type="button"
          className="viewport-preview-toggle"
          aria-expanded={open}
          aria-controls="viewport-preview-controls"
          onClick={() => setOpen((value) => !value)}
        >
          {width === null ? 'Viewport' : `${targetWidth}px`} {open ? '▾' : '▴'}
        </button>
      </aside>
    </>,
    document.body,
  )
}
