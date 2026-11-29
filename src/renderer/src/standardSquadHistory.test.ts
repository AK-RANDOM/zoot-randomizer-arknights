import { describe, expect, it, vi } from 'vitest'
import { createDefaultConstraints } from '../../shared/constraints'
import { createDefaultOperatorPreferences } from '../../shared/operatorPool'
import type { Operator } from '../../shared/operator'
import { createSquadRerollPlanner, generateSquad, rollSquadReroll } from '../../shared/randomizer'
import {
  historyClone,
  normalizeSquadHistory,
  type StandardHistoryEntry,
} from '../../shared/squadHistory'
import {
  RENDERER_PERSISTENCE_KEY,
  loadRendererPersistence,
  loadSquadHistory,
  saveSquadHistoryEntry,
  updateRendererPersistence,
  type StorageLike,
} from './rendererPersistence'
import { StandardSquadHistoryRecorder, type StandardHistorySnapshot } from './standardSquadHistory'

class MemoryStorage implements StorageLike {
  values = new Map<string, string>()
  getItem(key: string): string | null {
    return this.values.get(key) ?? null
  }
  setItem(key: string, value: string): void {
    this.values.set(key, value)
  }
}

function operator(id: string): Operator {
  return {
    id,
    name: `Name ${id}`,
    rarity: 4,
    class: 'Guard',
    subclass: { id: 'fighter', name: 'Fighter' },
    faction: { main: null, affiliations: [] },
    availableOn: { cn: true, global: true },
    release: { cn: { date: null, yearGroup: null }, global: { date: null, yearGroup: null } },
    acquisition: { family: 'standard', group: null },
    collaboration: null,
    alterGroup: null,
    mandatoryExclusivityGroup: null,
    imageFile: `${id}.png`,
  }
}

function snapshot(): StandardHistorySnapshot {
  const constraints = createDefaultConstraints()
  constraints.squadSize = 2
  const preferences = createDefaultOperatorPreferences()
  return {
    members: [operator('a'), operator('b')],
    constraints,
    setupName: 'Test preset',
    eligibleOperatorIds: ['a', 'b', 'c', 'd', 'e', 'f'],
    chain: { enabled: false, exhaustedOperatorIds: [] },
    keptSlots: [],
    context: {
      appVersion: '1.4.2',
      data: {
        schemaVersion: 6,
        generatedAt: null,
        sources: {
          gamedataCnCommit: 'cn',
          gamedataEnCommit: 'en',
          resourcesCommit: null,
          releaseMetadataCommit: null,
        },
        packageId: 'sha256:test',
        dataPipelineVersion: 10,
      },
      eligibility: {
        accountFilterMode: preferences.accountFilterMode,
        accountProgressionMin: preferences.accountProgressionMin,
        accountProgressionMax: preferences.accountProgressionMax,
        accountIncludeCappedLowRarity: preferences.accountIncludeCappedLowRarity,
        excludedOperatorIds: [],
        gameLocale: 'en',
      },
    },
  }
}

function session(storage = new MemoryStorage()) {
  let id = 0
  let time = 0
  const recorder = new StandardSquadHistoryRecorder(
    (entry) => saveSquadHistoryEntry(entry, storage),
    () => `run-${++id}`,
    () => new Date(Date.UTC(2026, 10, 29, 0, 0, time++)),
  )
  return {
    storage,
    recorder,
    entries: () => loadSquadHistory(storage).entries.filter((entry) => entry.mode === 'standard'),
  }
}

describe('persistent Standard history', () => {
  it('records real generation and groups both single-slot and batch rerolls', () => {
    const { recorder, entries } = session()
    const input = snapshot()
    const pool = input.eligibleOperatorIds.map(operator)
    input.members = generateSquad(pool, input.constraints, () => 0.4)
    recorder.capture(input, 'generate')
    const first = entries()[0]
    for (const targets of [[0], [0, 1]]) {
      const plan = createSquadRerollPlanner(input.constraints, input.members, pool, []).plan(
        targets,
      )!
      expect(plan).not.toBeNull()
      input.members = rollSquadReroll(plan, () => 0.6)
      recorder.capture(input, 'reroll')
    }
    expect(entries()).toHaveLength(1)
    expect(entries()[0]).toMatchObject({ id: first.id, createdAt: first.createdAt, rerollCount: 2 })
    expect(entries()[0].updatedAt).not.toBe(first.updatedAt)
    expect(entries()[0].members.map((op) => op.id)).toEqual(input.members.map((op) => op.id))
    expect(entries()[0].constraints.slots.every((slot) => !slot.operatorId)).toBe(true)
    recorder.capture(input, 'generate')
    expect(entries().map((entry) => entry.rerollCount)).toEqual([0, 2])
  })

  it('freezes operators, source metadata, effective pool, and settings as played', () => {
    const { recorder, entries } = session()
    const input = snapshot()
    recorder.capture(input, 'generate')
    const original = entries()[0]
    input.members[0].name = 'Changed name'
    input.constraints.slots[0].classes.push('Medic')
    input.context.data.sources.gamedataEnCommit = 'new-data'
    input.context.eligibility.accountProgressionMin.level = 30
    input.eligibleOperatorIds.pop()
    input.setupName = 'Renamed preset'
    expect(entries()[0]).toEqual(original)
    // A consumer cannot mutate the loaded snapshot or require the installed dataset.
    entries()[0].members[0].name = 'Mutated loaded entry'
    expect(entries()[0].members[0].name).toBe('Name a')
  })

  it('captures Keep protection only with a successful result and leaves failed rolls untouched', () => {
    const { recorder, entries } = session()
    const input = snapshot()
    recorder.capture(input, 'generate')
    const original = entries()[0]
    input.keptSlots = [1]
    expect(entries()[0].keptSlots).toEqual([])
    expect(() => {
      const next = generateSquad([], input.constraints)
      recorder.capture({ ...input, members: next }, 'generate')
    }).toThrow()
    expect(entries()).toEqual([original])
    input.members = [operator('c'), operator('b')]
    recorder.capture(input, 'reroll')
    expect(entries()[0].keptSlots).toEqual([1])
    expect(entries()[0].rerollCount).toBe(1)
  })

  it('retains only the 20 newest runs by creation time, without counting rerolls', () => {
    const { recorder, entries } = session()
    for (let i = 0; i < 23; i++) {
      recorder.capture(snapshot(), 'generate')
      recorder.capture(snapshot(), 'reroll')
    }
    expect(entries()).toHaveLength(20)
    expect(entries()[0].id).toBe('run-23')
    expect(entries().at(-1)?.id).toBe('run-4')
    expect(entries().every((entry) => entry.rerollCount === 1)).toBe(true)
  })

  it('clearing and remounting leave stored results intact without restoring an active run', () => {
    const { recorder, storage, entries } = session()
    recorder.capture(snapshot(), 'generate')
    recorder.clear()
    recorder.capture(snapshot(), 'reroll')
    expect(entries()).toHaveLength(1)
    const restarted = new StandardSquadHistoryRecorder((entry) =>
      saveSquadHistoryEntry(entry, storage),
    )
    restarted.capture(snapshot(), 'edit')
    expect(entries()).toHaveLength(1)
    recorder.capture(snapshot(), 'generate')
    expect(entries()).toHaveLength(2)
  })

  it('preserves Chain exhaustion alongside the latest result', () => {
    const { recorder, entries } = session()
    const input = snapshot()
    input.chain.enabled = true
    recorder.capture(input, 'generate')
    input.members = [operator('c'), operator('d')]
    input.chain.exhaustedOperatorIds = ['a', 'b']
    recorder.capture(input, 'reroll')
    expect(entries()[0].chain).toEqual({ enabled: true, exhaustedOperatorIds: ['a', 'b'] })
    expect(entries()[0].eligibleOperatorIds).toEqual(snapshot().eligibleOperatorIds)
  })

  it('supports marking edits on tracked results without creating another run', () => {
    const { recorder, entries } = session()
    recorder.capture(snapshot(), 'generate')
    const input = snapshot()
    input.members = [operator('c'), operator('b')]
    recorder.capture(input, 'edit')
    expect(entries()).toHaveLength(1)
    expect(entries()[0]).toMatchObject({ edited: true, rerollCount: 0 })
  })

  it('does not let unavailable persistence break generation or lose run grouping', () => {
    const save = vi.fn<(entry: StandardHistoryEntry) => void>().mockImplementationOnce(() => {
      throw new Error('Quota exceeded')
    })
    const recorder = new StandardSquadHistoryRecorder(save)
    expect(() => recorder.capture(snapshot(), 'generate')).not.toThrow()
    recorder.capture(snapshot(), 'reroll')
    expect(save.mock.calls[1][0]).toMatchObject({ id: save.mock.calls[0][0].id, rerollCount: 1 })
  })
})

describe('history validation and persistence compatibility', () => {
  it('defaults existing renderer data to empty history and preserves unrelated settings', () => {
    const storage = new MemoryStorage()
    const old = loadRendererPersistence(storage)
    const legacy = { ...old }
    Reflect.deleteProperty(legacy, 'squadHistory')
    storage.setItem(RENDERER_PERSISTENCE_KEY, JSON.stringify({ ...legacy, theme: 'stronghold' }))
    expect(loadSquadHistory(storage)).toEqual({ version: 1, entries: [] })
    const { recorder } = session(storage)
    recorder.capture(snapshot(), 'generate')
    expect(loadRendererPersistence(storage).theme).toBe('stronghold')
    updateRendererPersistence((state) => ({ ...state, theme: 'zoot' }), storage)
    expect(loadSquadHistory(storage).entries).toHaveLength(1)
  })

  it('skips malformed entries individually, deduplicates IDs, and rejects unknown versions', () => {
    const { recorder, entries, storage } = session()
    recorder.capture(snapshot(), 'generate')
    const valid = entries()[0]
    const corrupt: unknown[] = [
      null,
      { ...valid, mode: 'future' },
      { ...valid, updatedAt: 'bad' },
      { ...valid, constraints: { ...valid.constraints, release: null } },
      { ...valid, members: [valid.members[0], valid.members[0]] },
      { ...valid, context: { ...valid.context, data: null } },
      { ...valid, rerollCount: -1 },
      { ...valid, eligibleOperatorIds: [] },
      { ...valid, chain: { enabled: true, exhaustedOperatorIds: ['a'] } },
    ]
    const root = loadRendererPersistence(storage)
    storage.setItem(
      RENDERER_PERSISTENCE_KEY,
      JSON.stringify({
        ...root,
        squadHistory: { version: 1, entries: [...corrupt, valid, historyClone(valid)] },
      }),
    )
    expect(loadSquadHistory(storage).entries).toEqual([valid])
    expect(normalizeSquadHistory({ version: 2, entries: [valid] }).entries).toEqual([])
  })
})
