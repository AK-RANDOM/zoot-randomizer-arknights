import { createDefaultConstraints } from '../../../shared/constraints'
import { STANDARD_DRAFT_RULEBOOK } from '../../../shared/draftRulebook'
import { resolveDraftConfiguration, type DraftState } from '../../../shared/draft'
import type { Operator, OperatorDataset } from '../../../shared/operator'
import { createDefaultOperatorPreferences } from '../../../shared/operatorPool'
import {
  createHistoryContext,
  historyClone,
  type DraftHistoryEntry,
} from '../../../shared/squadHistory'
import type { StorageLike } from '../rendererPersistence'
import type { StandardHistorySnapshot } from '../standardSquadHistory'
import { DraftSquadHistoryRecorder } from '../draftSquadHistory'

export class HistoryTestStorage implements StorageLike {
  private values = new Map<string, string>()
  getItem(key: string): string | null {
    return this.values.get(key) ?? null
  }
  setItem(key: string, value: string): void {
    this.values.set(key, value)
  }
}

export const historyTestPool: Operator[] = Array.from({ length: 8 }, (_, index) => ({
  id: `char_test_${index}`,
  name: `Saved operator ${index}`,
  class: 'Guard',
  rarity: 4,
  subclass: { id: 'fighter', name: 'Fighter' },
  faction: { main: null, affiliations: [] },
  availableOn: { cn: true, global: true },
  release: { cn: { date: null, yearGroup: null }, global: { date: null, yearGroup: null } },
  acquisition: { family: 'standard', group: null },
  collaboration: null,
  alterGroup: null,
  mandatoryExclusivityGroup: null,
  imageFile: '',
}))
export const historyTestDataset: OperatorDataset = {
  schemaVersion: 6,
  generatedAt: null,
  factionLabels: {},
  operators: historyTestPool,
  sources: {
    gamedataCnCommit: 'cn',
    gamedataEnCommit: 'en',
    resourcesCommit: null,
    releaseMetadataCommit: null,
  },
}
export function historyTestSetup() {
  return {
    context: createHistoryContext(historyTestDataset, createDefaultOperatorPreferences(), '1.4.2'),
    rulebook: historyClone(STANDARD_DRAFT_RULEBOOK),
  }
}
export function standardTestSnapshot(): StandardHistorySnapshot {
  return {
    members: historyTestPool.slice(0, 2),
    constraints: { ...createDefaultConstraints(), squadSize: 2 },
    context: historyTestSetup().context,
    eligibleOperatorIds: historyTestPool.map((op) => op.id),
    setupName: 'Saved Standard setup',
    chain: { enabled: false, exhaustedOperatorIds: [] },
    keptSlots: [],
  }
}
export function savedDraft(state: DraftState): DraftHistoryEntry {
  let entry: DraftHistoryEntry | undefined
  const recorder = new DraftSquadHistoryRecorder(
    (value) => {
      entry = value
    },
    () => 'draft-fixture',
    () => new Date('2026-11-29T00:00:00.000Z'),
  )
  recorder.begin(historyTestSetup(), historyTestPool, resolveDraftConfiguration())
  recorder.complete(state)
  return entry!
}
