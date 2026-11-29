import type { Operator } from '../../shared/operator'
import {
  historyClone,
  historyOperators,
  type HistoryContext,
  type ISOpeningHistoryEntry,
} from '../../shared/squadHistory'

export interface ISOpeningHistorySnapshot {
  members: readonly Operator[]
  context: HistoryContext
  eligibleOperatorIds: string[]
  opening: ISOpeningHistoryEntry['opening']
}

/** Full rolls start a saved opening; slot edits update that result. */
export class ISOpeningSquadHistoryRecorder {
  private current: ISOpeningHistoryEntry | null = null

  constructor(
    private readonly save: (entry: ISOpeningHistoryEntry) => void,
    private readonly identify: () => string = () => crypto.randomUUID(),
    private readonly now: () => Date = () => new Date(),
  ) {}

  clear(): void {
    this.current = null
  }

  capture(snapshot: ISOpeningHistorySnapshot, action: 'generate' | 'update'): void {
    if (snapshot.members.length !== 3) return
    const previous = action === 'generate' ? null : this.current
    const time = this.now().toISOString()
    const entry: ISOpeningHistoryEntry = historyClone({
      ...snapshot,
      members: historyOperators(snapshot.members),
      id: previous?.id ?? this.identify(),
      mode: 'is-opening',
      setupName: snapshot.opening.theme,
      createdAt: previous?.createdAt ?? time,
      updatedAt: time < (previous?.updatedAt ?? time) ? previous!.updatedAt : time,
    })
    this.current = entry
    try {
      this.save(historyClone(entry))
    } catch {
      /* History storage must not interrupt play. */
    }
  }
}
