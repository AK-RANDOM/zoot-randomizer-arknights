import { expect, it } from 'vitest'
import {
  SIMPLE_WEIGHTED_DRAFT_RULEBOOK,
  ARKNIGHTS_HEADHUNTING_DRAFT_RULEBOOK,
  DEV_LAX_DRAFT_RULEBOOK,
  DEV_STRICT_DRAFT_RULEBOOK,
  STANDARD_DRAFT_RULEBOOK,
} from '../../shared/draftRulebook'
import { resolveDraftEngineConfiguration } from '../../shared/draft'
import { draftSetupSummary } from './draftSetupSummary'

it.each([
  [SIMPLE_WEIGHTED_DRAFT_RULEBOOK, 'No Economy, 4 offers, 6% 6★ rate'],
  [ARKNIGHTS_HEADHUNTING_DRAFT_RULEBOOK, '55 starting points, 5 offers, 2% 6★ rate'],
  [DEV_LAX_DRAFT_RULEBOOK, '70 starting points, 4 offers, 15% 6★ rate'],
  [DEV_STRICT_DRAFT_RULEBOOK, '45 starting points, 3 offers, 10% 6★ rate'],
] as const)('summarizes %s from the actual preset rules', (rulebook, expected) => {
  expect(draftSetupSummary(rulebook, [])).toBe(expected)
})

it('uses resolved configuration values instead of stale preset defaults', () => {
  const configuration = resolveDraftEngineConfiguration({
    configuration: {
      offerSize: 1,
      economyRules: { enabled: true, startingPoints: 1 },
      pullDistribution: { type: 'arknights' },
    },
  })
  expect(draftSetupSummary(STANDARD_DRAFT_RULEBOOK, [], configuration)).toBe(
    '1 starting point, 1 offer, 2% 6★ rate',
  )
})

it('labels equal-probability drafts as uniform regardless of pool composition', () => {
  expect(draftSetupSummary(STANDARD_DRAFT_RULEBOOK, [{ rarity: 6 }, { rarity: 5 }])).toBe(
    'No Economy, 3 offers, uniform rate',
  )
  expect(draftSetupSummary(STANDARD_DRAFT_RULEBOOK, [])).toBe('No Economy, 3 offers, uniform rate')
})
