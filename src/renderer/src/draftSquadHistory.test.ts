import { describe, expect, it, vi } from 'vitest'
import {
  applyDraftAction,
  startDraft,
  resolveDraftConfiguration,
  type DraftState,
} from '../../shared/draft'
import { historyClone } from '../../shared/squadHistory'
import { DraftSquadHistoryRecorder } from './draftSquadHistory'
import { StandardSquadHistoryRecorder } from './standardSquadHistory'
import {
  loadSquadHistory,
  saveSquadHistoryEntry,
  loadRendererPersistence,
  RENDERER_PERSISTENCE_KEY,
} from './rendererPersistence'
import {
  HistoryTestStorage,
  historyTestPool,
  historyTestSetup,
  standardTestSnapshot,
} from './__tests__/squadHistoryFixtures'
import { formatSquadShareText } from './squadShare'
import { historyOperatorMap, historyShareResult } from './squadHistoryPresentation'

function finishedDraft(): DraftState {
  let state = startDraft(historyTestPool, 2)
  while (state.status === 'active')
    state = applyDraftAction(state, historyTestPool, {
      type: 'pick',
      operatorId: state.currentOfferIds[0],
    })
  return state
}
function session() {
  const storage = new HistoryTestStorage()
  let counter = 0
  const recorder = new DraftSquadHistoryRecorder(
    (entry) => saveSquadHistoryEntry(entry, storage),
    () => `draft-${counter++}`,
    () => new Date(Date.UTC(2026, 10, 29, 0, 0, counter)),
  )
  return {
    storage,
    recorder,
    entries: () => loadSquadHistory(storage).entries.filter((entry) => entry.mode === 'draft'),
  }
}

describe('finalized Draft persistence', () => {
  it('records automatic completion exactly once, including the final engine action', () => {
    const { recorder, entries } = session()
    const state = finishedDraft()
    recorder.begin(historyTestSetup(), historyTestPool, resolveDraftConfiguration())
    recorder.complete(state)
    recorder.complete(historyClone(state))
    expect(entries()).toHaveLength(1)
    expect(entries()[0].members.map((op) => op.id)).toEqual(state.draftedOperatorIds)
    expect(entries()[0].finalState.history).toEqual(state.history)
    expect(entries()[0].finalState.completionReason).toBe('squad-size-reached')
  })

  it('keeps manually finalized partial and empty squads but never abandoned runs', () => {
    const { recorder, entries } = session()
    recorder.begin(historyTestSetup(), historyTestPool, resolveDraftConfiguration())
    const active = startDraft(historyTestPool, 12)
    recorder.complete(active)
    recorder.reset()
    expect(entries()).toEqual([])
    recorder.begin(historyTestSetup(), historyTestPool, resolveDraftConfiguration())
    recorder.complete({
      ...active,
      status: 'complete',
      completionReason: 'finalized',
      currentOfferIds: [],
      heldOperatorId: null,
    })
    expect(entries()[0].members).toEqual([])
    recorder.begin(historyTestSetup(), historyTestPool, resolveDraftConfiguration())
    const picked = applyDraftAction(active, historyTestPool, {
      type: 'pick',
      operatorId: active.currentOfferIds[0],
    })
    recorder.complete({
      ...picked,
      status: 'complete',
      completionReason: 'finalized',
      currentOfferIds: [],
      heldOperatorId: null,
    })
    expect(entries()).toHaveLength(2)
    expect(entries()[0].members).toHaveLength(1)
    expect(entries()[0].finalState.completionReason).toBe('finalized')
  })

  it('preserves terminal round limits and Overflow instead of deriving them from current rules', () => {
    const { recorder, entries } = session()
    const configuration = resolveDraftConfiguration({ maxRounds: 1 })
    recorder.begin(historyTestSetup(), historyTestPool, configuration)
    const active = startDraft(historyTestPool, 12, { configuration })
    const complete = applyDraftAction(
      active,
      historyTestPool,
      { type: 'pick', operatorId: active.currentOfferIds[0] },
      { configuration },
    )
    recorder.complete(complete)
    expect(entries()[0].finalState.completionReason).toBe('round-limit-reached')
    expect(entries()[0].configuration.maxRounds).toBe(1)
    const overflow = resolveDraftConfiguration({
      capacityRules: { enabled: true, startingActiveSlots: 1, maxActiveSlots: 2, overflowSlots: 1 },
    })
    recorder.begin(historyTestSetup(), historyTestPool, overflow)
    let state = startDraft(historyTestPool, 2, { configuration: overflow })
    while (state.status === 'active')
      state = applyDraftAction(
        state,
        historyTestPool,
        { type: 'pick', operatorId: state.currentOfferIds[0] },
        { configuration: overflow },
      )
    recorder.complete(state)
    const result = historyShareResult(entries()[0], historyTestPool)
    expect(result.members).toHaveLength(2)
    expect(result.overflowStart).toBe(1)
  })

  it('shares effective permanent capacity after Forfeit and keeps Overflow placement', () => {
    const { recorder, entries } = session()
    const configuration = resolveDraftConfiguration({
      capacityRules: { enabled: true, startingActiveSlots: 2, maxActiveSlots: 3, overflowSlots: 1 },
      actionRules: { forfeit: { enabled: true } },
    })
    recorder.begin(historyTestSetup(), historyTestPool, configuration)
    let state = startDraft(historyTestPool, 3, { configuration })
    state = applyDraftAction(state, historyTestPool, { type: 'forfeit' }, { configuration })
    for (let index = 0; index < 2 && state.status === 'active'; index++) {
      state = applyDraftAction(
        state,
        historyTestPool,
        { type: 'pick', operatorId: state.currentOfferIds[0] },
        { configuration },
      )
    }
    recorder.complete({ ...state, status: 'complete', completionReason: 'finalized' })
    expect(entries()[0].finalState.forfeitedCapacityCount).toBe(1)
    expect(historyShareResult(entries()[0], historyTestPool).overflowStart).toBe(1)
    expect(historyShareResult(entries()[0], historyTestPool).members).toHaveLength(2)
  })

  it('freezes the start-time Rulebook, configuration, metadata, and names', () => {
    const { recorder, entries } = session()
    const setup = historyTestSetup()
    const pool = historyClone(historyTestPool)
    const configuration = resolveDraftConfiguration()
    recorder.begin(setup, pool, configuration)
    const state = finishedDraft()
    setup.rulebook.identifier.name = 'Later renamed'
    setup.context.appVersion = 'later'
    configuration.offerSize = 7
    pool.forEach((op) => {
      op.name = 'Later name'
    })
    recorder.complete(state)
    state.history.length = 0
    expect(entries()[0].setupName).not.toBe('Later renamed')
    expect(entries()[0].configuration.offerSize).toBe(3)
    expect(entries()[0].context.appVersion).toBe('1.4.2')
    expect(entries()[0].members.every((op) => op.name.startsWith('Saved operator'))).toBe(true)
    expect(entries()[0].finalState.history.length).toBeGreaterThan(0)
  })

  it('retains 20 per mode and preserves Standard history across Draft writes and reloads', () => {
    const { recorder, entries, storage } = session()
    let standardId = 0
    const standard = new StandardSquadHistoryRecorder(
      (entry) => saveSquadHistoryEntry(entry, storage),
      () => `standard-${standardId++}`,
    )
    for (let i = 0; i < 23; i++) {
      standard.capture(standardTestSnapshot(), 'generate')
      recorder.begin(historyTestSetup(), historyTestPool, resolveDraftConfiguration())
      recorder.complete(finishedDraft())
    }
    expect(entries()).toHaveLength(20)
    expect(
      loadSquadHistory(storage).entries.filter((entry) => entry.mode === 'standard'),
    ).toHaveLength(20)
    expect(entries().at(-1)?.id).toBe('draft-3')
    const restarted = new DraftSquadHistoryRecorder((entry) =>
      saveSquadHistoryEntry(entry, storage),
    )
    restarted.complete(finishedDraft())
    expect(entries()).toHaveLength(20)
  })

  it('skips corrupt Draft payloads individually without losing valid entries', () => {
    const { recorder, storage, entries } = session()
    recorder.begin(historyTestSetup(), historyTestPool, resolveDraftConfiguration())
    recorder.complete(finishedDraft())
    const valid = entries()[0]
    const invalid = [
      {
        ...valid,
        id: 'bad-state',
        finalState: { ...valid.finalState, history: [{ type: 'offer', operatorIds: null }] },
      },
      { ...valid, id: 'bad-rulebook', rulebook: null },
      { ...valid, id: 'bad-config', configuration: { ...valid.configuration, economyRules: null } },
      { ...valid, id: 'bad-capacity', finalState: { ...valid.finalState, activeCapacity: -1 } },
    ]
    storage.setItem(
      RENDERER_PERSISTENCE_KEY,
      JSON.stringify({
        ...loadRendererPersistence(storage),
        squadHistory: { version: 1, entries: [...invalid, valid] },
      }),
    )
    expect(entries()).toEqual([valid])
  })

  it('shares stored names even when operators disappear or change in the current dataset', () => {
    const { recorder, entries } = session()
    recorder.begin(historyTestSetup(), historyTestPool, resolveDraftConfiguration())
    recorder.complete(finishedDraft())
    const entry = entries()[0]
    const current = historyTestPool.map((op) => ({ ...op, name: 'Renamed upstream' }))
    const result = historyShareResult(entry, current)
    expect(formatSquadShareText(result)).toContain(entry.members[0].name)
    expect(formatSquadShareText(result)).not.toContain('Renamed upstream')
    expect(historyOperatorMap(entry, []).get(entry.members[0].id)?.name).toBe(entry.members[0].name)
    expect(historyShareResult(entry, []).members.every((op) => op !== null)).toBe(true)
  })

  it('does not interrupt terminal gameplay if persistence is unavailable', () => {
    const save = vi.fn(() => {
      throw new Error('Storage unavailable')
    })
    const recorder = new DraftSquadHistoryRecorder(save)
    recorder.begin(historyTestSetup(), historyTestPool, resolveDraftConfiguration())
    expect(() => recorder.complete(finishedDraft())).not.toThrow()
    recorder.complete(finishedDraft())
    expect(save).toHaveBeenCalledTimes(1)
  })
})
