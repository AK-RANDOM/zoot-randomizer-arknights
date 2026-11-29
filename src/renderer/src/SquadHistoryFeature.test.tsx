import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { applyDraftAction, startDraft } from '../../shared/draft'
import {
  historyOperators,
  type SquadHistoryEntry,
  type ISOpeningHistoryEntry,
} from '../../shared/squadHistory'
import { SquadHistoryBrowser } from './SquadHistoryFeature'
import { DraftHistoryTable } from './DraftSessionView'
import { historyTestPool, savedDraft } from './__tests__/squadHistoryFixtures'

vi.mock('./OperatorCard', () => ({
  default: ({ operator }: { operator: { name: string } }) => <span>{operator.name}</span>,
}))
vi.mock('./CompactOperatorAvatar', () => ({
  default: ({ operator }: { operator: { name: string } }) => <span>{operator.name}</span>,
}))
vi.mock('./SquadShareButton', () => ({
  default: ({ label }: { label: string }) => <button>{label}</button>,
}))

function entry(): SquadHistoryEntry {
  const active = startDraft(historyTestPool, 12)
  const picked = applyDraftAction(active, historyTestPool, {
    type: 'pick',
    operatorId: active.currentOfferIds[0],
  })
  return savedDraft({
    ...picked,
    status: 'complete',
    completionReason: 'finalized',
    currentOfferIds: [],
    heldOperatorId: null,
  })
}

describe('read-only history browser', () => {
  it('gives the live and saved Draft tables independent accessible headings', () => {
    const saved = entry()
    if (saved.mode !== 'draft') throw new Error('Expected Draft fixture')
    const html = renderToStaticMarkup(
      <>
        <DraftHistoryTable state={saved.finalState} operatorById={new Map()} />
        <DraftHistoryTable state={saved.finalState} operatorById={new Map()} />
      </>,
    )
    const ids = [...html.matchAll(/aria-labelledby="([^"]+)"/g)].map((match) => match[1])
    expect(ids).toHaveLength(2)
    expect(new Set(ids).size).toBe(2)
    for (const id of ids) expect(html).toContain(`id="${id}"`)
  })
  it('shows a useful empty state for each mode', () => {
    for (const mode of ['standard', 'draft', 'is-opening'] as const) {
      const html = renderToStaticMarkup(
        <SquadHistoryBrowser entries={[]} mode={mode} onModeChange={() => {}} operators={[]} />,
      )
      expect(html).toContain(
        mode === 'standard'
          ? 'Generate a Standard squad'
          : mode === 'draft'
            ? 'Finish or finalize a Draft'
            : 'Generate an IS Opening',
      )
      expect(html).not.toContain('Saved squad details')
    }
  })

  it('shows each squad with its own share button and no extra details', () => {
    const saved = entry()
    const html = renderToStaticMarkup(
      <SquadHistoryBrowser
        entries={[saved, { ...saved, id: 'older-run', updatedAt: '2026-11-28T00:00:00.000Z' }]}
        mode="draft"
        onModeChange={() => {}}
        operators={[]}
      />,
    )
    expect(html.match(/Share saved squad/g)).toHaveLength(2)
    expect(html).not.toContain('Draft configuration')
    expect(html).not.toContain('Rules used')
    expect(html).not.toContain('Draft History')
    expect(html).toContain(saved.members[0].name)
    expect(html).toContain('Share saved squad')
    expect(html).not.toContain('Start Draft')
    expect(html).not.toMatch(/<button[^>]*>Reroll/)
    expect(html).not.toContain('Restore')
  })

  it('does not display Draft entries in the Standard list', () => {
    const html = renderToStaticMarkup(
      <SquadHistoryBrowser
        entries={[entry()]}
        mode="standard"
        onModeChange={() => {}}
        operators={[]}
      />,
    )
    expect(html).toContain('Generate a Standard squad')
    expect(html).not.toContain('Saved squad details')
  })

  it('shows the squad and voucher set before operators, with Hope and no ascension', () => {
    const saved: ISOpeningHistoryEntry = {
      ...entry(),
      mode: 'is-opening',
      members: historyOperators(historyTestPool.slice(0, 3)),
      opening: {
        theme: 'IS2: Phantom',
        squad: 'Tactical Destruction Squad',
        squadIconUrl: 'rolled-squad.png',
        voucherSet: 'First Move',
        voucherSetIconUrl: 'voucher.png',
        startingHope: 8,
        difficultyLabel: 'Formal Investigation 13: Gaul Mantle (Reforged), 4–6★ +2 Hope',
      },
    }
    const render = () =>
      renderToStaticMarkup(
        <SquadHistoryBrowser
          entries={[saved]}
          mode="is-opening"
          onModeChange={() => {}}
          operators={[]}
        />,
      )
    const html = render()
    expect(html).toContain('src="rolled-squad.png"')
    expect(html).toContain('alt="Tactical Destruction Squad"')
    expect(html.indexOf('alt="Tactical Destruction Squad"')).toBeLessThan(
      html.indexOf('alt="First Move"'),
    )
    expect(html).toContain('src="voucher.png"')
    expect(html.indexOf('alt="First Move"')).toBeLessThan(html.indexOf(saved.members[0].name))
    expect(html).not.toContain('Formal Investigation')
    expect(html).not.toContain('Ascension modifier:')
    expect(html).toContain('8 starting hope')
    delete saved.opening.difficultyLabel
    expect(render()).not.toContain('Not recorded')
  })

  it('uses saved squad names when the current dataset changes', () => {
    const saved = entry()
    const html = renderToStaticMarkup(
      <SquadHistoryBrowser
        entries={[saved, { ...saved, id: 'older-run', updatedAt: '2026-11-28T00:00:00.000Z' }]}
        mode="draft"
        onModeChange={() => {}}
        operators={historyTestPool.map((operator) => ({
          ...operator,
          name: 'Changed upstream name',
        }))}
      />,
    )
    expect(html).toContain(saved.members[0].name)
    expect(html).not.toContain('Changed upstream name')
  })
})
