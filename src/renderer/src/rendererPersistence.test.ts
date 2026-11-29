import { describe, expect, it, vi } from 'vitest'
import { STANDARD_DRAFT_RULEBOOK } from '../../shared/draftRulebook'
import {
  RENDERER_PERSISTENCE_KEY,
  loadRendererPersistence,
  migrateLegacyRendererPersistence,
  normalizeRendererPersistence,
  saveRendererPersistence,
  updateRendererPersistence,
  loadRendererOperatorPreferences,
  type RendererPersistenceState,
  type StorageLike,
} from './rendererPersistence'

class MemoryStorage implements StorageLike {
  readonly values = new Map<string, string>()
  getItem(key: string): string | null {
    return this.values.get(key) ?? null
  }
  setItem(key: string, value: string): void {
    this.values.set(key, value)
  }
}

function cloneStandard() {
  return JSON.parse(JSON.stringify(STANDARD_DRAFT_RULEBOOK)) as typeof STANDARD_DRAFT_RULEBOOK
}

describe('renderer persistence', () => {
  it('skips unchanged writes and returns editable update results', () => {
    const storage = new MemoryStorage()
    const initial = loadRendererPersistence(storage)
    saveRendererPersistence(initial, storage)
    const write = vi.spyOn(storage, 'setItem')
    saveRendererPersistence(loadRendererPersistence(storage), storage)
    const next = updateRendererPersistence((state) => ({ ...state, theme: 'stronghold' }), storage)
    expect(write).toHaveBeenCalledTimes(1)
    next.operatorPreferences.excludedOperatorIds.push('consumer-edit')
    expect(loadRendererPersistence(storage).operatorPreferences.excludedOperatorIds).toEqual([])
    updateRendererPersistence((state) => state, storage)
    expect(write).toHaveBeenCalledTimes(1)
  })
  it('shares browser reads until an external storage event invalidates the snapshot', () => {
    const storage = new MemoryStorage()
    const initial = loadRendererPersistence(new MemoryStorage())
    storage.setItem(RENDERER_PERSISTENCE_KEY, JSON.stringify(initial))
    const events = new EventTarget()
    vi.stubGlobal('window', {
      localStorage: storage,
      addEventListener: events.addEventListener.bind(events),
    })
    try {
      const getItem = vi.spyOn(storage, 'getItem')
      loadRendererOperatorPreferences()
      for (let index = 0; index < 100; index++) loadRendererOperatorPreferences()
      expect(getItem).toHaveBeenCalledTimes(1)
      storage.setItem(RENDERER_PERSISTENCE_KEY, JSON.stringify({ ...initial, theme: 'zoot' }))
      const changed = new Event('storage')
      Object.assign(changed, { key: RENDERER_PERSISTENCE_KEY, storageArea: storage })
      events.dispatchEvent(changed)
      expect(loadRendererPersistence().theme).toBe('zoot')
      expect(getItem).toHaveBeenCalledTimes(2)
      saveRendererPersistence({ ...initial, theme: 'stronghold' })
      expect(loadRendererPersistence().theme).toBe('stronghold')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('parses an unchanged storage snapshot once across repeated card preference reads', () => {
    const storage = new MemoryStorage()
    const initial = loadRendererPersistence(storage)
    // Simulate a newly opened page with existing storage, without a cached snapshot.
    const existing = new MemoryStorage()
    const serialized = JSON.stringify(initial)
    existing.setItem(RENDERER_PERSISTENCE_KEY, serialized)
    const parse = vi.spyOn(JSON, 'parse')
    try {
      const first = loadRendererOperatorPreferences(existing)
      for (let index = 0; index < 100; index++) {
        expect(loadRendererOperatorPreferences(existing)).toEqual(first)
      }
      expect(parse.mock.calls.filter(([json]) => json === serialized)).toHaveLength(1)
    } finally {
      parse.mockRestore()
    }
  })

  it('refreshes cached preferences on writes and external storage changes', () => {
    const storage = new MemoryStorage()
    const initial = loadRendererPersistence(storage)
    saveRendererPersistence({ ...initial, theme: 'stronghold' }, storage)
    expect(loadRendererPersistence(storage).theme).toBe('stronghold')
    storage.setItem(RENDERER_PERSISTENCE_KEY, JSON.stringify({ ...initial, theme: 'zoot' }))
    expect(loadRendererPersistence(storage).theme).toBe('zoot')
    expect(loadRendererPersistence(new MemoryStorage()).theme).toBe(initial.theme)
  })

  it('keeps cached preference reads independently editable', () => {
    const storage = new MemoryStorage()
    const preferences = loadRendererOperatorPreferences(storage)
    preferences.excludedOperatorIds.push('edited-by-consumer')
    expect(loadRendererOperatorPreferences(storage).excludedOperatorIds).toEqual([])
  })

  it('migrates fragmented legacy state into one versioned root', () => {
    const storage = new MemoryStorage()
    const imported = cloneStandard()
    imported.identifier.id = 'community:test'
    imported.identifier.name = 'Imported Test'
    storage.setItem('arknights-randomizer:selected-draft-rulebook:v1', imported.identifier.id)
    storage.setItem('arknights-randomizer:dismiss-bound-reset-warning', '1')
    storage.setItem('arknights-randomizer:operator-artwork:v1', 'e1')
    storage.setItem(
      'arknights-randomizer:race-filter:v1',
      JSON.stringify({ version: 1, excludedIds: ['race_a', 'race_a', '', 7, ' race_b '] }),
    )
    storage.setItem(
      'arknights-randomizer:draft-rulebooks:v1',
      JSON.stringify({
        version: 1,
        rulebooks: [
          imported,
          { ...imported, identifier: { ...imported.identifier, name: 'Duplicate' } },
          STANDARD_DRAFT_RULEBOOK,
          null,
        ],
      }),
    )
    storage.setItem(
      'arknights-randomizer:draft-rulebooks:imported:v1',
      JSON.stringify([imported.identifier.id]),
    )

    const migrated = migrateLegacyRendererPersistence(storage)
    expect(migrated.version).toBe(1)
    expect(migrated.selectedDraftRulebookId).toBe(imported.identifier.id)
    expect(migrated.dismissedWarnings).toContain('arknights-randomizer:dismiss-bound-reset-warning')
    expect(migrated.operatorArtwork).toBe('e1')
    expect(migrated.raceExcludedIds).toEqual(['race_a', 'race_b'])
    expect(migrated.rulebookLibrary).toHaveLength(1)
    expect(migrated.rulebookLibrary[0]).toMatchObject({ document: imported, origin: 'imported' })
  })

  it('ignores unsupported legacy envelopes', () => {
    const storage = new MemoryStorage()
    storage.setItem(
      'arknights-randomizer:race-filter:v1',
      JSON.stringify({
        version: 99,
        excludedIds: ['race_a'],
      }),
    )
    storage.setItem(
      'arknights-randomizer:draft-rulebooks:v1',
      JSON.stringify({
        version: 2,
        rulebooks: [cloneStandard()],
      }),
    )

    const migrated = migrateLegacyRendererPersistence(storage)
    expect(migrated.raceExcludedIds).toEqual([])
    expect(migrated.rulebookLibrary).toEqual([])
  })

  it('persists the migrated root on first load', () => {
    const storage = new MemoryStorage()
    const loaded = loadRendererPersistence(storage)
    expect(JSON.parse(storage.getItem(RENDERER_PERSISTENCE_KEY) ?? '{}')).toEqual(loaded)
  })

  it('defaults Draft action confirmations on and preserves an explicit permanent suppression', () => {
    const storage = new MemoryStorage()
    expect(loadRendererPersistence(storage).confirmDraftActions).toBe(true)

    const normalized = normalizeRendererPersistence({
      ...loadRendererPersistence(storage),
      confirmDraftActions: false,
    })
    expect(normalized.confirmDraftActions).toBe(false)
  })

  it('stores only structurally valid saved Garrisons and preserves stage order', () => {
    const normalized = normalizeRendererPersistence({
      ...loadRendererPersistence(new MemoryStorage()),
      garrisons: [
        {
          id: 'garrison:one',
          name: 'Annihilation',
          duplicateOperatorsAllowed: true,
          stages: [
            { id: 'stage:2', name: 'Second', operatorIds: ['char_b', 'char_b'] },
            { id: 'stage:1', name: 'First', operatorIds: ['char_a'] },
          ],
        },
        {
          id: 'garrison:bad',
          name: 'Broken',
          duplicateOperatorsAllowed: false,
          stages: [{ id: '', name: 'Invalid', operatorIds: [] }],
        },
      ],
    })

    expect(normalized.garrisons).toHaveLength(1)
    expect(normalized.garrisons[0]?.id).toBe('garrison:one')
    expect(normalized.garrisons[0]?.stages.map((stage) => stage.id)).toEqual(['stage:2', 'stage:1'])
    expect(normalized.garrisons[0]?.stages[0]?.operatorIds).toEqual(['char_b'])
  })

  it('migrates persisted schema v1 Rulebooks to the current schema', () => {
    const v1 = JSON.parse(JSON.stringify(STANDARD_DRAFT_RULEBOOK)) as Record<string, unknown>
    v1.schemaVersion = 1
    const identifier = v1.identifier as Record<string, unknown>
    identifier.id = 'local:v1'

    const normalized = normalizeRendererPersistence({
      ...loadRendererPersistence(new MemoryStorage()),
      rulebookLibrary: [
        {
          document: v1,
          origin: 'local',
          editor: { lastEditedAt: null },
        },
      ],
    })

    expect(normalized.rulebookLibrary).toHaveLength(1)
    expect(normalized.rulebookLibrary[0]?.document.schemaVersion).toBe(4)
    expect(normalized.rulebookLibrary[0]?.document.identifier.id).toBe('local:v1')
  })

  it('persists valid custom Draft pricing profiles and rejects invalid entries', () => {
    const normalized = normalizeRendererPersistence({
      ...loadRendererPersistence(new MemoryStorage()),
      pricingProfiles: [
        {
          schemaVersion: 1,
          id: 'local:pricing:test',
          name: 'Test Pricing',
          description: 'Custom pricing',
          createdAt: '2026-10-10T00:00:00.000Z',
          revision: '1',
          operatorCosts: { char_a: 7, char_b: 45 },
        },
        {
          schemaVersion: 1,
          id: 'local:pricing:invalid',
          name: 'Invalid',
          description: '',
          createdAt: '2026-10-10T00:00:00.000Z',
          revision: '1',
          operatorCosts: { char_bad: Number.NaN },
        },
      ],
    })

    expect(normalized.pricingProfiles).toHaveLength(1)
    expect(normalized.pricingProfiles[0]?.id).toBe('local:pricing:test')
    expect(normalized.pricingProfiles[0]?.operatorCosts.char_b).toBe(45)
  })

  it('keeps temporarily invalid Rulebook editor documents', () => {
    const invalid = cloneStandard()
    invalid.identifier.id = 'local:editing'
    invalid.identifier.name = ''
    const candidate: RendererPersistenceState = {
      ...loadRendererPersistence(new MemoryStorage()),
      rulebookLibrary: [
        {
          document: invalid,
          origin: 'local',
          editor: { lastEditedAt: '2026-10-05T00:00:00.000Z' },
        },
      ],
    }

    const normalized = normalizeRendererPersistence(candidate)
    expect(normalized.rulebookLibrary).toHaveLength(1)
    expect(normalized.rulebookLibrary[0]?.document.identifier.id).toBe('local:editing')
    expect(normalized.rulebookLibrary[0]?.document.identifier.name).toBe('')
  })

  it('rejects structurally corrupted Rulebook storage without conflating it with editor validity', () => {
    const corrupted = cloneStandard() as unknown as Record<string, unknown>
    corrupted.pool = { source: 'rulebook-pool' }
    const normalized = normalizeRendererPersistence({
      ...loadRendererPersistence(new MemoryStorage()),
      rulebookLibrary: [
        {
          document: corrupted,
          origin: 'local',
          editor: { lastEditedAt: null },
        },
      ],
    })
    expect(normalized.rulebookLibrary).toEqual([])
  })

  it('keeps Rulebook origin attached to the document record', () => {
    const local = cloneStandard()
    local.identifier.id = 'local:test'
    const imported = cloneStandard()
    imported.identifier.id = 'community:test'
    const normalized = normalizeRendererPersistence({
      ...loadRendererPersistence(new MemoryStorage()),
      rulebookLibrary: [
        { document: local, origin: 'local', editor: { lastEditedAt: null } },
        { document: imported, origin: 'imported', editor: { lastEditedAt: null } },
      ],
    })

    expect(
      normalized.rulebookLibrary.map(({ document, origin }) => [document.identifier.id, origin]),
    ).toEqual([
      ['local:test', 'local'],
      ['community:test', 'imported'],
    ])
  })
})
