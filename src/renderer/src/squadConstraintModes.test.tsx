import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { createDefaultConstraints } from '../../shared/constraints'
import { squadBoundsAreSimple, toSimpleSquadBounds } from './squadConstraintModes'
import SimpleSquadConstraints from './SimpleSquadConstraints'

describe('Simple squad constraints', () => {
  it('recognizes unrestricted and allow/exclude configurations', () => {
    const constraints = createDefaultConstraints()
    expect(squadBoundsAreSimple(constraints)).toBe(true)
    constraints.rarity[6] = { min: 0, max: 0 }
    constraints.class.Guard = { min: 0, max: 0 }
    expect(squadBoundsAreSimple(constraints)).toBe(true)
  })

  it('shows numeric presets in Advanced mode, including aggregate limits', () => {
    const constraints = createDefaultConstraints()
    constraints.class.Guard = { min: 1, max: 12 }
    expect(squadBoundsAreSimple(constraints)).toBe(false)
    constraints.class = {}
    constraints.rarity[6] = { min: 0, max: 2 }
    expect(squadBoundsAreSimple(constraints)).toBe(false)
    constraints.rarity = {}
    constraints.rarityGroups.gte5 = { min: 0, max: 3 }
    expect(squadBoundsAreSimple(constraints)).toBe(false)
  })

  it('preserves exclusions and eligibility while clearing numeric composition limits', () => {
    const constraints = createDefaultConstraints()
    constraints.rarity = { 6: { min: 0, max: 2 }, 1: { min: 0, max: 0 } }
    constraints.class = { Guard: { min: 2, max: 4 }, Caster: { min: 0, max: 0 } }
    constraints.rarityGroups.gte5 = { min: 1, max: 3 }
    constraints.squadSize = 8
    constraints.subclass.excludedIds = ['pioneer']
    const original = structuredClone(constraints)
    const simple = toSimpleSquadBounds(constraints)
    expect(simple.rarity).toEqual({ 1: { min: 0, max: 0 } })
    expect(simple.class).toEqual({ Caster: { min: 0, max: 0 } })
    expect(simple.rarityGroups).toEqual({})
    expect(simple.squadSize).toBe(8)
    expect(simple.subclass.excludedIds).toEqual(['pioneer'])
    expect(squadBoundsAreSimple(simple)).toBe(true)
    expect(constraints).toEqual(original)
  })

  it('renders checkboxes reflecting allowed and excluded rarities and classes', () => {
    const constraints = createDefaultConstraints()
    constraints.rarity[6] = { min: 0, max: 0 }
    constraints.class.Guard = { min: 0, max: 0 }
    const html = renderToStaticMarkup(
      <SimpleSquadConstraints constraints={constraints} disabled={false} onSave={() => {}} />,
    )
    expect(html.match(/type="checkbox"/g)).toHaveLength(14)
    expect(html).toMatch(/aria-label="6★ operators"[^>]*\/>/)
    expect(html).not.toMatch(/aria-label="6★ operators"[^>]*checked/)
    expect(html).not.toMatch(/aria-label="Guard"[^>]*checked/)
    expect(html).toMatch(/aria-label="5★ operators"[^>]*checked/)
    expect(html).not.toContain('Aggregate rarity group')
  })
})
