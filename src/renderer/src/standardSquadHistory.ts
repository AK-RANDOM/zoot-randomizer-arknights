import type { RandomizerConstraints } from '../../shared/constraints'
import type { Operator } from '../../shared/operator'
import {
  historyClone,
  type HistoryContext,
  type StandardHistoryEntry,
} from '../../shared/squadHistory'

export interface StandardHistorySnapshot {
  members: readonly Operator[]
  constraints: RandomizerConstraints
  context: HistoryContext
  eligibleOperatorIds: string[]
  setupName: string
  chain: StandardHistoryEntry['chain']
  keptSlots: number[]
}

/** One mounted Standard session tracks a run; history never restores active gameplay. */
export class StandardSquadHistoryRecorder {
  private current: StandardHistoryEntry | null = null

  constructor(
    private readonly save: (entry: StandardHistoryEntry) => void,
    private readonly identify: () => string = () => crypto.randomUUID(),
    private readonly now: () => Date = () => new Date(),
  ) {}

  clear(): void {
    this.current = null
  }

  capture(snapshot: StandardHistorySnapshot, action: 'generate' | 'reroll' | 'edit'): void {
    if (action !== 'generate' && !this.current) return
    const previous = action === 'generate' ? null : this.current
    const time = this.now().toISOString()
    const entry: StandardHistoryEntry = historyClone({
      ...snapshot,
      members: snapshot.members.map(({ id, name, rarity, class: operatorClass }) => ({
        id,
        name,
        rarity,
        class: operatorClass,
      })),
      id: previous?.id ?? this.identify(),
      mode: 'standard',
      createdAt: previous?.createdAt ?? time,
      updatedAt: time < (previous?.updatedAt ?? time) ? previous!.updatedAt : time,
      rerollCount: (previous?.rerollCount ?? 0) + (action === 'reroll' ? 1 : 0),
      edited: (previous?.edited ?? false) || action === 'edit',
    })
    this.current = entry
    // Storage is optional (quota/private browsing). Generation must still succeed.
    try {
      this.save(historyClone(entry))
    } catch {
      /* Preserve the in-session run. */
    }
  }
}
