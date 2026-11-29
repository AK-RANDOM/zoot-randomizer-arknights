import type { Operator } from '../../shared/operator'
import type { HistoryOperator, SquadHistoryEntry } from '../../shared/squadHistory'
import type { SquadShareResult } from './squadShare'
import { resolveDraftCapacityPresentation } from './draftPresentation'
import { IS_TEMPORARY_OPERATORS } from '../../shared/isOpeningTemporaryOperators'

/** Gameplay labels are frozen; current metadata is used only for artwork. */
export function resolveHistoryOperator(saved: HistoryOperator, current?: Operator): Operator {
  return current
    ? { ...current, ...saved }
    : {
        ...saved,
        subclass: { id: '', name: 'Unavailable in current data' },
        faction: { main: null, affiliations: [] },
        availableOn: { cn: false, global: false },
        release: { cn: { date: null, yearGroup: null }, global: { date: null, yearGroup: null } },
        acquisition: { family: 'standard', group: null },
        collaboration: null,
        alterGroup: null,
        mandatoryExclusivityGroup: null,
        imageFile: '',
      }
}

export function historyOperatorMap(
  entry: SquadHistoryEntry,
  operators: readonly Operator[],
): Map<string, Operator> {
  const current = new Map([...IS_TEMPORARY_OPERATORS, ...operators].map((op) => [op.id, op]))
  const saved = entry.mode === 'draft' ? [...entry.eventOperators, ...entry.members] : entry.members
  return new Map(saved.map((op) => [op.id, resolveHistoryOperator(op, current.get(op.id))]))
}

export function historyShareResult(
  entry: SquadHistoryEntry,
  operators: readonly Operator[],
): SquadShareResult {
  const byId = historyOperatorMap(entry, operators)
  return {
    mode:
      entry.mode === 'standard'
        ? 'Standard Mode'
        : entry.mode === 'draft'
          ? 'Draft Mode'
          : 'IS Opening',
    generatedAt: new Date(entry.updatedAt),
    members: entry.members.map((op) => byId.get(op.id)!),
    opening: entry.mode === 'is-opening' ? entry.opening : undefined,
    overflowStart:
      entry.mode === 'draft'
        ? resolveDraftCapacityPresentation(entry.finalState).effectivePermanent
        : undefined,
  }
}
