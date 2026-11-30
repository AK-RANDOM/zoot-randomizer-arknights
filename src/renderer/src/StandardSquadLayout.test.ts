import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (file: string): string => readFileSync(new URL(file, import.meta.url), 'utf8')
const feature = read('./StandardSquadFeature.tsx')
const layout = read('./StandardSquadFeature.css')
const toolbar = read('./ModeToolbar.css')
const card = read('./OperatorCard.css')
const random = read('./RandomOperatorCard.css')

describe('Standard Squad defaults', () => {
  it('keeps portrait framing and names in the card defaults', () => {
    expect(card).toContain('.operator-card--portrait::after')
    expect(card).toContain('height: var(--operator-card-rarity-strip, 3px)')
    expect(card).toContain('background: var(--rarity-border-color)')
    expect(card).toContain('-webkit-line-clamp: 2')
    expect(card).toContain('inset: -20% 0 auto')
    expect(card).not.toContain('.operator-card--framed')
  })

  it('shares placeholder geometry between constrained and unconstrained slots', () => {
    expect(random).toContain('background: var(--slot-rarity-strip, var(--line, #66666e))')
    expect(random).toContain('width: var(--slot-badge-size, 28px)')
    expect(random).toContain('--slot-badge-size: 18px')
    expect(random).not.toContain('!important')
    expect(random).not.toContain(
      '.random-operator-card.is-constrained .random-operator-card__caption',
    )
  })

  it('keeps exact-operator and Amiya constraints on the shared indicator', () => {
    expect(feature).toContain('<SlotClassConstraintIndicator')
    expect(read('./LockedSlotCard.tsx')).toContain('<SlotClassConstraintIndicator')
    expect(read('./LockedSlotCard.tsx')).toContain(
      "const AMIYA_CLASS_ORDER: readonly OperatorClass[] = ['Caster', 'Guard', 'Medic']",
    )
  })

  it('keeps preset controls and primary actions in the shared setup panel', () => {
    const start = feature.indexOf('<DispatchSetupPanel')
    const controls = feature.slice(start, feature.indexOf('</DispatchSetupPanel>', start))
    expect(controls).toContain('aria-label="Save as preset"')
    expect(controls).toContain('Clear')
    expect(controls).toContain('Randomize')
    expect(controls).toContain('disabled={rolling || squad.length === 0}')
    expect(toolbar).toContain('grid-template-columns: 64px minmax(180px, 250px) minmax(0, 1fr)')
    expect(read('./main.tsx')).not.toContain('StandardSquadLayoutOverrides.css')
  })

  it('keeps Reset inside the current-constraints box', () => {
    const start = feature.indexOf('<div className="current-constraint-summary"')
    const summary = feature.slice(start, feature.indexOf('{dataset && !validation.valid', start))
    expect(summary).toContain('Reset')
    expect(summary).toContain('disabled={!canResetConstraints}')
    expect(layout).toContain('.current-constraint-summary .danger-button')
  })

  it('centers the full-size Standard grid', () => {
    expect(layout).toContain('width: min(100%, 1080px)')
    expect(layout).toContain('margin-inline: auto')
  })
})
