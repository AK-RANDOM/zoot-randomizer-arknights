import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import RandomOperatorCard from './RandomOperatorCard'

it.each([false, true])(
  'renders an explicit Modify action for constrained=%s without nesting buttons',
  (constrained) => {
    const html = renderToStaticMarkup(
      createElement(RandomOperatorCard, {
        slot: 1,
        constraint: { rarities: [], classes: [] },
        constrained,
        onModify: () => {},
        onReset: () => {},
      }),
    )
    expect(html).toContain('standard-slot-action-card')
    expect(html).toContain('standard-slot-actions-overlay')
    expect(html).toContain('aria-label="Modify squad slot 1"')
    expect(html).toContain('Modify</button>')
    expect(html.match(/<button\b/g)).toHaveLength(constrained ? 2 : 1)
    expect(html).toMatch(/^<div\b/)
    expect(html.includes('Reset</button>')).toBe(constrained)
  },
)
describe('Standard placeholder card alignment', () => {
  const css = readFileSync(new URL('./RandomOperatorCard.css', import.meta.url), 'utf8')
  const sharedCss = readFileSync(new URL('./PresentationPreferences.css', import.meta.url), 'utf8')

  it('uses the same caption inset for constrained and unconstrained placeholders', () => {
    expect(css).toContain('.random-operator-card__caption {')
    expect(sharedCss).toContain('.operator-card--portrait .operator-card__caption,')
    expect(sharedCss).toContain('.random-operator-card__caption,')
    expect(sharedCss).toContain('right: 10px')
    expect(sharedCss).toContain('bottom: 10px')
    expect(sharedCss).toContain('left: 10px')
    expect(css).not.toContain('.random-operator-card.is-constrained .random-operator-card__caption')
  })

  it('anchors Unavailable text to the disabled card box itself', () => {
    const disabledStart = css.indexOf('.squad-grid .disabled-slot {')
    const disabledEnd = css.indexOf('}', disabledStart)
    const disabledRule = css.slice(disabledStart, disabledEnd)

    expect(disabledStart).toBeGreaterThanOrEqual(0)
    expect(disabledRule).toContain('position: relative')
  })
})
