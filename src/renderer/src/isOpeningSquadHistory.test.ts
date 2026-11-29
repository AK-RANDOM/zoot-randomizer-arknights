import { describe, expect, it } from 'vitest'
import { IS_TEMPORARY_OPERATORS } from '../../shared/isOpeningTemporaryOperators'
import { historyClone, type ISOpeningHistoryEntry } from '../../shared/squadHistory'
import {
  ISOpeningSquadHistoryRecorder,
  type ISOpeningHistorySnapshot,
} from './isOpeningSquadHistory'
import { loadSquadHistory, saveSquadHistoryEntry } from './rendererPersistence'
import {
  HistoryTestStorage,
  historyTestPool,
  historyTestSetup,
  standardTestSnapshot,
} from './__tests__/squadHistoryFixtures'
import { StandardSquadHistoryRecorder } from './standardSquadHistory'
import { historyShareResult } from './squadHistoryPresentation'
import { formatSquadShareText, squadShareImageSlots } from './squadShare'

function snapshot(): ISOpeningHistorySnapshot {
  const members = [...historyTestPool.slice(0, 2), IS_TEMPORARY_OPERATORS[0]]
  return {
    members,
    context: historyTestSetup().context,
    eligibleOperatorIds: members.map((op) => op.id),
    opening: {
      theme: 'IS2: Phantom',
      squad: 'Leader Squad',
      squadIconUrl: 'squad.png',
      voucherSet: 'First Move',
      voucherSetIconUrl: 'voucher.png',
      startingHope: 6,
      difficultyLabel: 'Formal Investigation 13: Gaul Mantle (Reforged), 4–6★ +2 Hope',
    },
  }
}

function session() {
  const storage = new HistoryTestStorage()
  let sequence = 0
  const recorder = new ISOpeningSquadHistoryRecorder(
    (entry) => saveSquadHistoryEntry(entry, storage),
    () => `opening-${sequence++}`,
    () => new Date(Date.UTC(2026, 10, 29, 0, 0, sequence)),
  )
  return {
    storage,
    recorder,
    entries: () => loadSquadHistory(storage).entries.filter((entry) => entry.mode === 'is-opening'),
  }
}

describe('IS Opening persistent history', () => {
  it('saves complete openings across reloads, including temporary recruits and frozen share context', () => {
    const { recorder, entries } = session()
    const input = snapshot()
    recorder.capture(input, 'generate')
    input.opening.squad = 'Changed later'
    input.opening.difficultyLabel = 'Changed later'
    const result = historyShareResult(entries()[0], [])
    expect(result.mode).toBe('IS Opening')
    expect(result.members.map((op) => op?.name)).toEqual(snapshot().members.map((op) => op.name))
    expect(result.members[2]?.imageFile).toBe(IS_TEMPORARY_OPERATORS[0].imageFile)
    expect(formatSquadShareText(result)).toContain('Leader Squad')
    expect(formatSquadShareText(result)).toContain('6 starting Hope')
    expect(entries()[0].opening.difficultyLabel).toBe(snapshot().opening.difficultyLabel)
    expect(squadShareImageSlots(result)).toHaveLength(3)
  })

  it('groups slot changes into a run, starts a new run for full rolls, and preserves history after Clear', () => {
    const { recorder, entries } = session()
    recorder.capture(snapshot(), 'generate')
    const id = entries()[0].id
    const next = snapshot()
    next.members = [...historyTestPool.slice(2, 4), IS_TEMPORARY_OPERATORS[1]]
    next.eligibleOperatorIds = next.members.map((op) => op.id)
    recorder.capture(next, 'update')
    expect(entries()).toHaveLength(1)
    expect(entries()[0].id).toBe(id)
    expect(entries()[0].members.map((op) => op.id)).toEqual(next.eligibleOperatorIds)
    recorder.clear()
    expect(entries()).toHaveLength(1)
    recorder.capture(snapshot(), 'generate')
    expect(entries()).toHaveLength(2)
    expect(entries()[0].id).not.toBe(id)
  })

  it('keeps 20 openings independently of Standard history and ignores malformed entries', () => {
    const { recorder, entries, storage } = session()
    for (let i = 0; i < 25; i++) recorder.capture(snapshot(), 'generate')
    new StandardSquadHistoryRecorder(
      (entry) => saveSquadHistoryEntry(entry, storage),
      () => 'standard',
    ).capture(standardTestSnapshot(), 'generate')
    expect(entries()).toHaveLength(20)
    expect(entries().some((entry) => entry.id === 'opening-0')).toBe(false)
    expect(loadSquadHistory(storage).entries).toHaveLength(21)
    const malformed = historyClone(entries()[0]) as ISOpeningHistoryEntry
    malformed.id = 'bad-opening'
    malformed.opening.startingHope = -1
    saveSquadHistoryEntry(malformed, storage)
    expect(entries()).toHaveLength(20)
    expect(entries().some((entry) => entry.id === 'bad-opening')).toBe(false)
  })

  it('does not record incomplete results and tolerates unavailable storage', () => {
    const { recorder, entries } = session()
    recorder.capture({ ...snapshot(), members: historyTestPool.slice(0, 2) }, 'generate')
    expect(entries()).toEqual([])
    expect(() =>
      new ISOpeningSquadHistoryRecorder(() => {
        throw Error('quota')
      }).capture(snapshot(), 'generate'),
    ).not.toThrow()
  })

  it('preserves older entries without inventing a difficulty and rejects invalid difficulty labels', () => {
    const { recorder, entries, storage } = session()
    const legacy = snapshot()
    delete legacy.opening.difficultyLabel
    recorder.capture(legacy, 'generate')
    expect(entries()).toHaveLength(1)
    expect(entries()[0].opening.difficultyLabel).toBeUndefined()
    const malformed = historyClone(entries()[0])
    malformed.id = 'invalid-difficulty'
    malformed.opening.difficultyLabel = ''
    saveSquadHistoryEntry(malformed, storage)
    expect(entries()).toHaveLength(1)
  })
})
