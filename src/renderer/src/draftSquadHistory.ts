import type { DraftState, ResolvedDraftConfiguration } from '../../shared/draft'
import type { DraftRulebook } from '../../shared/draftRulebook'
import type { Operator } from '../../shared/operator'
import {
  historyClone,
  historyOperators,
  type DraftHistoryEntry,
  type HistoryContext,
} from '../../shared/squadHistory'

export interface DraftHistorySetup {
  context: HistoryContext
  rulebook: DraftRulebook
}

export class DraftSquadHistoryRecorder {
  private run: {
    id: string
    createdAt: string
    setup: DraftHistorySetup
    pool: readonly Operator[]
    configuration: ResolvedDraftConfiguration
    captured: boolean
  } | null = null

  constructor(
    private readonly save: (entry: DraftHistoryEntry) => void,
    private readonly identify: () => string = () => crypto.randomUUID(),
    private readonly now = () => new Date(),
  ) {}

  reset(): void {
    this.run = null
  }

  begin(
    setup: DraftHistorySetup | undefined,
    pool: readonly Operator[],
    configuration: ResolvedDraftConfiguration,
  ): void {
    this.run = setup
      ? historyClone({
          id: this.identify(),
          createdAt: this.now().toISOString(),
          setup,
          pool,
          configuration,
          captured: false,
        })
      : null
  }

  complete(state: DraftState): void {
    const run = this.run
    if (!run || run.captured || state.status !== 'complete') return
    const byId = new Map(run.pool.map((op) => [op.id, op]))
    const {
      targetSize,
      roundNumber,
      completedRounds,
      activeCapacity,
      overflowCapacity,
      capacityExpansionCount,
      forfeitedCapacityCount,
      points,
      capacityRulesEnabled,
      economyRulesEnabled,
      completionReason,
      history,
    } = state
    const entry: DraftHistoryEntry = historyClone({
      id: run.id,
      mode: 'draft',
      createdAt: run.createdAt,
      updatedAt: new Date(Math.max(this.now().getTime(), Date.parse(run.createdAt))).toISOString(),
      setupName: run.setup.rulebook.identifier.name,
      context: run.setup.context,
      rulebook: run.setup.rulebook,
      configuration: run.configuration,
      eligibleOperatorIds: run.pool.map((op) => op.id),
      members: historyOperators(state.draftedOperatorIds.map((id) => byId.get(id)!)),
      eventOperators: historyOperators(run.pool),
      finalState: {
        targetSize,
        roundNumber,
        completedRounds,
        activeCapacity,
        overflowCapacity,
        capacityExpansionCount,
        forfeitedCapacityCount,
        points,
        capacityRulesEnabled,
        economyRulesEnabled,
        completionReason,
        history,
      },
    })
    run.captured = true
    try {
      this.save(entry)
    } catch {
      /* History persistence must not interrupt gameplay. */
    }
  }
}
