import { describe, expect, it } from 'vitest'
import { createDefaultConstraints } from '../../shared/constraints'
import type { Operator, OperatorClass, OperatorRarity } from '../../shared/operator'
import type { ImportedArknightsAccount } from '../../shared/arknightsAccount'
import {
  collapseAllPoolGroups,
  comparePoolGroups,
  comparePoolOperators,
  expandAllPoolGroups,
} from './PoolPanel'

function operator(
  id: string,
  name: string,
  rarity: OperatorRarity,
  operatorClass: OperatorClass,
  globalDate: string | null,
  globalYearGroup = 1,
): Operator {
  return {
    id,
    name,
    rarity,
    class: operatorClass,
    subclass: { id: 'test', name: 'Test' },
    faction: { main: null, affiliations: [] },
    availableOn: { cn: true, global: true },
    release: {
      cn: { date: globalDate, yearGroup: globalYearGroup },
      global: { date: globalDate, yearGroup: globalYearGroup },
    },
    acquisition: { family: 'standard', group: null },
    collaboration: null,
    alterGroup: null,
    mandatoryExclusivityGroup: null,
    imageFile: `operators/${id}.png`,
  }
}

describe('Pool view regressions', () => {
  const constraints = createDefaultConstraints()

  it('supports Default, Alphabetical, and Release Date operator sorting', () => {
    const operators = [
      operator('caster-six', 'Zulu', 6, 'Caster', '2023-03-01'),
      operator('vanguard-six', 'Bravo', 6, 'Vanguard', '2023-02-01'),
      operator('guard-five', 'Alpha', 5, 'Guard', '2023-01-01'),
    ]

    expect(
      [...operators]
        .sort((left, right) => comparePoolOperators(left, right, 'default', constraints))
        .map(({ id }) => id),
    ).toEqual(['vanguard-six', 'caster-six', 'guard-five'])

    expect(
      [...operators]
        .sort((left, right) => comparePoolOperators(left, right, 'alphabetical', constraints))
        .map(({ name }) => name),
    ).toEqual(['Alpha', 'Bravo', 'Zulu'])

    expect(
      [...operators]
        .sort((left, right) => comparePoolOperators(left, right, 'releaseDate', constraints))
        .map(({ id }) => id),
    ).toEqual(['guard-five', 'vanguard-six', 'caster-six'])
  })

  it('puts progression above rarity, then keeps existing tie-breakers and unowned operators last', () => {
    const operators = [
      operator('unleveled-six', 'Alpha', 6, 'Vanguard', '2020-01-01'),
      operator('elite-one', 'Bravo', 6, 'Vanguard', '2020-01-01'),
      operator('elite-two-low', 'Charlie', 4, 'Guard', '2020-01-01'),
      operator('elite-two-high', 'Delta', 4, 'Guard', '2020-01-01'),
      operator('elite-two-high-six', 'Echo', 6, 'Caster', '2020-01-01'),
      operator('unowned-six', 'Foxtrot', 6, 'Vanguard', '2020-01-01'),
    ]
    const account: ImportedArknightsAccount = {
      schemaVersion: 1,
      server: 'en',
      fetchedAt: '2026-12-07T00:00:00Z',
      ownedSkinIds: [],
      operators: [
        { operatorId: 'unleveled-six', elite: 0, level: 1 },
        { operatorId: 'elite-one', elite: 1, level: 80 },
        { operatorId: 'elite-two-low', elite: 2, level: 1 },
        { operatorId: 'elite-two-high', elite: 2, level: 60 },
        {
          operatorId: 'base-form',
          elite: 0,
          level: 1,
          forms: [{ formId: 'elite-two-high-six', elite: 2, level: 60 }],
        },
      ],
    }
    expect(
      [...operators]
        .sort((a, b) => comparePoolOperators(a, b, 'default', constraints, account))
        .map((o) => o.id),
    ).toEqual([
      'elite-two-high-six',
      'elite-two-high',
      'elite-two-low',
      'elite-one',
      'unleveled-six',
      'unowned-six',
    ])
    expect(
      [...operators]
        .sort((a, b) => comparePoolOperators(a, b, 'alphabetical', constraints, account))
        .map((o) => o.name),
    ).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot'])
  })

  it('orders grouped views in both ascending and descending directions', () => {
    const fourStar = operator('four', 'Four', 4, 'Guard', '2021-01-01', 2)
    const sixStar = operator('six', 'Six', 6, 'Guard', '2023-01-01', 4)
    const groups = [
      ['6★', [sixStar]],
      ['4★', [fourStar]],
    ] as const

    expect(
      [...groups]
        .sort((left, right) => comparePoolGroups(left, right, 'rarity', constraints, 'asc'))
        .map(([label]) => label),
    ).toEqual(['4★', '6★'])

    expect(
      [...groups]
        .sort((left, right) => comparePoolGroups(left, right, 'rarity', constraints, 'desc'))
        .map(([label]) => label),
    ).toEqual(['6★', '4★'])
  })

  it('collapses every current group and expands back to none collapsed', () => {
    const alpha = operator('alpha', 'Alpha', 6, 'Guard', '2023-01-01')
    const beta = operator('beta', 'Beta', 5, 'Caster', '2022-01-01')
    const groups = [
      ['Guard', [alpha]],
      ['Caster', [beta]],
    ] as const

    expect([...collapseAllPoolGroups(groups)]).toEqual(['Guard', 'Caster'])
    expect(expandAllPoolGroups().size).toBe(0)
  })
})
