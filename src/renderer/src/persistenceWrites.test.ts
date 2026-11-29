import { afterEach, describe, expect, it, vi } from 'vitest'
import { applyDraftAction, startDraft } from '../../shared/draft'
import {
  historyClone,
  normalizeSquadHistory,
  upsertNormalizedSquadHistory,
  upsertSquadHistory,
  type SquadHistoryEntry,
  type StandardHistoryEntry,
} from '../../shared/squadHistory'
import {
  createDefaultRendererPersistenceState,
  loadRendererPersistence,
  loadSquadHistory,
  normalizeRendererPersistence,
  RENDERER_PERSISTENCE_KEY,
  saveAppTheme,
  saveRendererPersistence,
  saveSquadHistoryEntry,
} from './rendererPersistence'
import { StandardSquadHistoryRecorder } from './standardSquadHistory'
import {
  HistoryTestStorage,
  historyTestPool,
  historyTestSetup,
  savedDraft,
  standardTestSnapshot,
} from './__tests__/squadHistoryFixtures'

function standard(id: string, minute = 0): StandardHistoryEntry {
  let result!: StandardHistoryEntry
  new StandardSquadHistoryRecorder(
    (entry) => {
      result = entry
    },
    () => id,
    () => new Date(Date.UTC(2026, 10, 30, 0, minute)),
  ).capture(standardTestSnapshot(), 'generate')
  return result
}

function fullHistory(): SquadHistoryEntry[] {
  let draft = startDraft(historyTestPool, 2, { random: () => 0.4 })
  while (draft.status === 'active')
    draft = applyDraftAction(draft, historyTestPool, {
      type: 'pick',
      operatorId: draft.currentOfferIds[0],
    })
  const draftEntry = savedDraft(draft)
  return Array.from({ length: 20 }, (_, index) => {
    const createdAt = new Date(Date.UTC(2026, 10, 29, 0, index)).toISOString()
    return [
      { ...standard('old-standard-' + index), createdAt, updatedAt: createdAt },
      { ...historyClone(draftEntry), id: 'old-draft-' + index, createdAt, updatedAt: createdAt },
      {
        id: 'old-is-' + index,
        mode: 'is-opening' as const,
        createdAt,
        updatedAt: createdAt,
        setupName: 'Opening',
        context: historyTestSetup().context,
        eligibleOperatorIds: historyTestPool.map((op) => op.id),
        members: historyTestPool.slice(0, 3).map(({ id, name, rarity, class: operatorClass }) => ({
          id,
          name,
          rarity,
          class: operatorClass,
        })),
        opening: {
          theme: 'IS',
          squad: 'Squad',
          squadIconUrl: '',
          voucherSet: 'Vouchers',
          voucherSetIconUrl: '',
          startingHope: 6,
        },
      },
    ]
  }).flat()
}

function seeded() {
  const storage = new HistoryTestStorage()
  saveRendererPersistence(
    {
      ...createDefaultRendererPersistenceState(),
      squadHistory: { version: 1, entries: fullHistory() },
    },
    storage,
  )
  expect(loadSquadHistory(storage).entries).toHaveLength(60)
  return storage
}

afterEach(() => vi.unstubAllGlobals())

describe('incremental atomic persistence writes', () => {
  it('writes a complete, immediately readable root while preserving caps, ordering and all other modes', () => {
    const storage = seeded(),
      before = loadRendererPersistence(storage),
      entry = standard('new-result')
    const set = vi.spyOn(storage, 'setItem')
    saveSquadHistoryEntry(entry, storage)
    expect(set).toHaveBeenCalledTimes(1)
    expect(set.mock.calls[0][0]).toBe(RENDERER_PERSISTENCE_KEY)
    const durable = JSON.parse(storage.getItem(RENDERER_PERSISTENCE_KEY)!)
    expect(durable).toEqual(
      normalizeRendererPersistence({
        ...before,
        squadHistory: upsertSquadHistory(before.squadHistory, entry),
      }),
    )
    expect(durable.squadHistory.entries[0].id).toBe(entry.id)
    const reopened = new HistoryTestStorage()
    reopened.setItem(RENDERER_PERSISTENCE_KEY, storage.getItem(RENDERER_PERSISTENCE_KEY)!)
    expect(loadRendererPersistence(reopened)).toEqual(durable)
    saveSquadHistoryEntry(entry, storage)
    expect(set).toHaveBeenCalledTimes(1)
  })

  it('does not reserialize unchanged history entries or the whole root for a result/settings update', () => {
    const storage = seeded()
    const stringify = vi.spyOn(JSON, 'stringify')
    try {
      saveSquadHistoryEntry(standard('new-result'), storage)
      saveAppTheme('stronghold', storage)
      expect(
        stringify.mock.calls.some(
          ([value]) =>
            value &&
            typeof value === 'object' &&
            'id' in value &&
            String(value.id).startsWith('old-'),
        ),
      ).toBe(false)
      expect(
        stringify.mock.calls.some(
          ([value]) =>
            value && typeof value === 'object' && 'squadHistory' in value && 'garrisons' in value,
        ),
      ).toBe(false)
    } finally {
      stringify.mockRestore()
    }
    expect(loadSquadHistory(storage).entries).toHaveLength(60)
  })

  it('keeps input objects and public read snapshots independently editable', () => {
    const storage = seeded(),
      entry = standard('new-result')
    const name = entry.members[0].name
    saveSquadHistoryEntry(entry, storage)
    entry.members[0].name = 'Caller mutation'
    const publicCopy = loadSquadHistory(storage)
    publicCopy.entries[0].members[0].name = 'Reader mutation'
    saveAppTheme('zoot', storage)
    expect(
      JSON.parse(storage.getItem(RENDERER_PERSISTENCE_KEY)!).squadHistory.entries[0].members[0]
        .name,
    ).toBe(name)
  })

  it('rebases and revalidates external changes before saving even when the browser storage event is queued', () => {
    const storage = seeded(),
      events = new EventTarget()
    vi.stubGlobal('window', {
      localStorage: storage,
      addEventListener: events.addEventListener.bind(events),
    })
    loadRendererPersistence()
    const external = JSON.parse(storage.getItem(RENDERER_PERSISTENCE_KEY)!)
    external.operatorPreferences.gameLocale = 'jp'
    const draft = external.squadHistory.entries.find((e: SquadHistoryEntry) => e.mode === 'draft')
    draft.finalState.history.push({
      type: 'action',
      roundNumber: 0,
      action: 'pick',
      operatorId: 'unknown',
    })
    storage.setItem(RENDERER_PERSISTENCE_KEY, JSON.stringify(external))
    saveAppTheme('stronghold')
    const durable = JSON.parse(storage.getItem(RENDERER_PERSISTENCE_KEY)!)
    expect(durable.operatorPreferences.gameLocale).toBe('jp')
    expect(durable.theme).toBe('stronghold')
    expect(durable.squadHistory.entries.some((e: SquadHistoryEntry) => e.id === draft.id)).toBe(
      false,
    )
  })

  it('rejects invalid incoming entries without trusting their identity', () => {
    const storage = seeded(),
      entry = standard('invalid')
    entry.members[0].id = 'not-in-eligible-pool'
    saveSquadHistoryEntry(entry, storage)
    expect(loadSquadHistory(storage).entries.some((e) => e.id === entry.id)).toBe(false)
    expect(loadSquadHistory(storage).entries).toHaveLength(60)
  })

  it('retains the last durable snapshot and read cache if storage rejects a write', () => {
    const storage = seeded(),
      durable = storage.getItem(RENDERER_PERSISTENCE_KEY)
    const write = vi.spyOn(storage, 'setItem').mockImplementation(() => {
      throw Error('Quota exceeded')
    })
    expect(() => saveSquadHistoryEntry(standard('failed-result'), storage)).not.toThrow()
    expect(storage.getItem(RENDERER_PERSISTENCE_KEY)).toBe(durable)
    expect(loadSquadHistory(storage).entries.some((e) => e.id === 'failed-result')).toBe(false)
    write.mockRestore()
    saveSquadHistoryEntry(standard('successful-result'), storage)
    expect(loadSquadHistory(storage).entries[0].id).toBe('successful-result')
  })

  it('matches defensive history normalization for updates, tied timestamps, mode changes and rejected replacements', () => {
    let current = normalizeSquadHistory({ version: 1, entries: fullHistory() })
    const changed = standard('old-standard-2')
    const moved = {
      ...historyClone(current.entries.find((e) => e.mode === 'draft')!),
      id: 'old-standard-3',
    }
    const invalid = { ...standard('old-standard-4'), createdAt: 'invalid' }
    for (const entry of [standard('added'), changed, moved, invalid]) {
      const expected = upsertSquadHistory(current, entry)
      const before = historyClone(current)
      const next = upsertNormalizedSquadHistory(current, entry)
      expect(next).toEqual(expected)
      expect(current).toEqual(before)
      current = next
    }
  })
})
