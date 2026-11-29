import {
  resolveDraftEngineConfiguration,
  type ResolvedDraftConfiguration,
} from '../../shared/draft'
import type { DraftRulebook } from '../../shared/draftRulebook'
import { ARKNIGHTS_BUCKET_RATES } from '../../shared/draftDistribution'
import type { Operator } from '../../shared/operator'

const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 })

/** Summarize preset base odds, rather than the changing odds from pity or depleted pools. */
export function draftSetupSummary(
  rulebook: DraftRulebook,
  operators: readonly Pick<Operator, 'rarity'>[],
  configuration?: ResolvedDraftConfiguration,
): string {
  const config =
    configuration ?? resolveDraftEngineConfiguration({ configuration: rulebook.generalRules })
  const distribution = config.pullDistribution
  const economy = config.economyRules.enabled
    ? `${config.economyRules.startingPoints} starting ${config.economyRules.startingPoints === 1 ? 'point' : 'points'}`
    : 'No Economy'
  const prefix = `${economy}, ${config.offerSize} ${config.offerSize === 1 ? 'offer' : 'offers'}`
  if (distribution.type === 'equal') return `${prefix}, uniform rate`
  let sixStarRate: number
  if (distribution.type === 'arknights') {
    sixStarRate =
      ARKNIGHTS_BUCKET_RATES['6'] / Object.values(ARKNIGHTS_BUCKET_RATES).reduce((a, b) => a + b, 0)
  } else {
    const buckets = distribution.buckets.filter((bucket) => bucket.rarities.length > 0)
    const total = buckets.reduce((sum, bucket) => sum + bucket.weight, 0)
    const sixWeight = buckets.reduce((sum, bucket) => {
      if (!bucket.rarities.includes(6)) return sum
      if (bucket.rarities.length === 1) return sum + bucket.weight
      const pool = operators.filter((operator) => bucket.rarities.includes(operator.rarity))
      return (
        sum +
        (pool.length
          ? (bucket.weight * pool.filter((operator) => operator.rarity === 6).length) / pool.length
          : 0)
      )
    }, 0)
    sixStarRate = total > 0 ? sixWeight / total : 0
  }
  return `${prefix}, ${percent.format(sixStarRate)} 6★ rate`
}
