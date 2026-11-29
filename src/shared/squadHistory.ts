import {
  createDefaultConstraints,
  validateConstraintShape,
  type RandomizerConstraints,
} from './constraints'
import { operatorClasses, operatorRarities, type Operator, type OperatorDataset } from './operator'
import type { OperatorPreferences } from './operatorPool'
import type { DraftState, ResolvedDraftConfiguration } from './draft/types'
import { STANDARD_DRAFT_CONFIGURATION, validateDraftConfiguration } from './draft/config'
import { validateDraftRulebook, type DraftRulebook } from './draftRulebook'

export const SQUAD_HISTORY_VERSION = 1 as const
export const SQUAD_HISTORY_LIMIT = 20
export type SquadHistoryMode = 'standard' | 'draft' | 'is-opening'

export interface HistoryOperator {
  id: string
  name: string
  rarity: Operator['rarity']
  class: Operator['class']
}

export interface HistoryContext {
  appVersion: string
  data: Pick<OperatorDataset, 'schemaVersion' | 'generatedAt' | 'sources'> & {
    packageId: string | null
    dataPipelineVersion: number | null
  }
  eligibility: Pick<
    OperatorPreferences,
    | 'accountFilterMode'
    | 'accountProgressionMin'
    | 'accountProgressionMax'
    | 'accountIncludeCappedLowRarity'
    | 'excludedOperatorIds'
    | 'gameLocale'
  > & { metadataRegion?: OperatorPreferences['metadataRegion'] }
}

export interface SquadHistoryEntryBase {
  id: string
  mode: SquadHistoryMode
  createdAt: string
  updatedAt: string
  members: HistoryOperator[]
  context: HistoryContext
  eligibleOperatorIds: string[]
  setupName: string
}

export interface StandardHistoryEntry extends SquadHistoryEntryBase {
  mode: 'standard'
  constraints: RandomizerConstraints
  rerollCount: number
  edited: boolean
  /** Keep protection at the time of the latest result, not live toggle state. */
  keptSlots: number[]
  chain: { enabled: boolean; exhaustedOperatorIds: string[] }
}

export interface DraftHistoryEntry extends SquadHistoryEntryBase {
  mode: 'draft'
  rulebook: DraftRulebook
  configuration: ResolvedDraftConfiguration
  /** Frozen pool identity labels used by rules, offers, and actions. */
  eventOperators: HistoryOperator[]
  finalState: Pick<
    DraftState,
    | 'targetSize'
    | 'roundNumber'
    | 'completedRounds'
    | 'activeCapacity'
    | 'overflowCapacity'
    | 'capacityExpansionCount'
    | 'forfeitedCapacityCount'
    | 'points'
    | 'capacityRulesEnabled'
    | 'economyRulesEnabled'
    | 'completionReason'
    | 'history'
  >
}

export interface ISOpeningHistoryEntry extends SquadHistoryEntryBase {
  mode: 'is-opening'
  opening: {
    theme: string
    squad: string
    squadIconUrl: string
    voucherSet: string
    voucherSetIconUrl: string
    startingHope: number
    /** Absent only on entries saved before difficulty was recorded. */
    difficultyLabel?: string
  }
}

export type SquadHistoryEntry = StandardHistoryEntry | DraftHistoryEntry | ISOpeningHistoryEntry
export interface SquadHistory {
  version: typeof SQUAD_HISTORY_VERSION
  entries: SquadHistoryEntry[]
}

export function historyClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
function text(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}
function ids(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(text) && new Set(value).size === value.length
}
function integer(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0
}
function timestamp(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value
  )
}

/** Check required filter structure before using the domain's semantic validator. */
function constraintsValid(value: unknown): value is RandomizerConstraints {
  if (!record(value)) return false
  const defaults = createDefaultConstraints()
  const matches = (candidate: unknown, template: unknown): boolean => {
    if (template === null) return candidate === null || integer(candidate)
    if (Array.isArray(template)) return Array.isArray(candidate) && candidate.every(text)
    if (record(template))
      return (
        record(candidate) &&
        Object.entries(template).every(([key, field]) => matches(candidate[key], field))
      )
    return typeof candidate === typeof template
  }
  for (const key of ['release', 'acquisition', 'collaboration', 'subclass', 'faction'] as const) {
    if (!matches(value[key], defaults[key])) return false
  }
  if (!['cn', 'global'].includes((value.release as RandomizerConstraints['release']).server))
    return false
  const release = value.release as Record<string, unknown>
  if (
    release.ignoreBoundsForLowRarity !== undefined &&
    typeof release.ignoreBoundsForLowRarity !== 'boolean'
  )
    return false
  const collaboration = value.collaboration as Record<string, unknown>
  if (
    !record(collaboration.sources) ||
    !Object.values(collaboration.sources).every((v) => typeof v === 'boolean')
  )
    return false
  if (typeof value.alterExclusivity !== 'boolean') return false
  for (const key of ['race', 'gender'] as const) {
    if (value[key] !== undefined && !matches(value[key], defaults[key])) return false
  }
  for (const key of ['rarity', 'rarityGroups', 'class'] as const) {
    if (
      !record(value[key]) ||
      !Object.values(value[key]).every((v) => record(v) && integer(v.min) && integer(v.max))
    )
      return false
  }
  try {
    return validateConstraintShape(value as unknown as RandomizerConstraints).length === 0
  } catch {
    return false
  }
}

function contextValid(value: unknown): value is HistoryContext {
  if (
    !record(value) ||
    !text(value.appVersion) ||
    !record(value.data) ||
    !record(value.eligibility)
  )
    return false
  const { data, eligibility } = value
  const progression = (v: unknown): boolean =>
    record(v) &&
    [0, 1, 2].includes(v.elite as number) &&
    integer(v.level) &&
    v.level >= 1 &&
    v.level <= 90
  return (
    integer(data.schemaVersion) &&
    (data.dataPipelineVersion === null || integer(data.dataPipelineVersion)) &&
    (data.generatedAt === null || timestamp(data.generatedAt)) &&
    (data.packageId === null || text(data.packageId)) &&
    record(data.sources) &&
    Object.values(data.sources).every((v) => v === null || typeof v === 'string') &&
    ['ignore', 'owned', 'progression'].includes(eligibility.accountFilterMode as string) &&
    progression(eligibility.accountProgressionMin) &&
    progression(eligibility.accountProgressionMax) &&
    typeof eligibility.accountIncludeCappedLowRarity === 'boolean' &&
    ids(eligibility.excludedOperatorIds) &&
    ['en', 'jp', 'kr', 'tw', 'cn'].includes(eligibility.gameLocale as string) &&
    (eligibility.metadataRegion === undefined ||
      ['cn', 'global'].includes(eligibility.metadataRegion as string))
  )
}

function entryValid(value: unknown): value is SquadHistoryEntry {
  if (
    !record(value) ||
    !text(value.id) ||
    !text(value.setupName) ||
    !timestamp(value.createdAt) ||
    !timestamp(value.updatedAt) ||
    value.updatedAt < value.createdAt ||
    !contextValid(value.context) ||
    !ids(value.eligibleOperatorIds) ||
    !operatorsValid(value.members) ||
    !value.members.every((member) => (value.eligibleOperatorIds as string[]).includes(member.id))
  )
    return false
  if (value.mode === 'draft') return draftEntryValid(value)
  if (value.mode === 'is-opening') {
    const opening = value.opening
    return (
      value.members.length === 3 &&
      record(opening) &&
      ['theme', 'squad', 'voucherSet'].every((key) => text(opening[key])) &&
      ['squadIconUrl', 'voucherSetIconUrl'].every((key) => typeof opening[key] === 'string') &&
      integer(opening.startingHope) &&
      (opening.difficultyLabel === undefined || text(opening.difficultyLabel))
    )
  }
  if (
    value.mode !== 'standard' ||
    !constraintsValid(value.constraints) ||
    !integer(value.rerollCount) ||
    typeof value.edited !== 'boolean' ||
    !Array.isArray(value.keptSlots) ||
    new Set(value.keptSlots).size !== value.keptSlots.length ||
    !record(value.chain) ||
    typeof value.chain.enabled !== 'boolean' ||
    !ids(value.chain.exhaustedOperatorIds) ||
    !Array.isArray(value.members) ||
    value.members.length !== value.constraints.squadSize
  )
    return false
  const members = value.members
  const eligible = value.eligibleOperatorIds
  return (
    value.keptSlots.every((index) => integer(index) && index < members.length) &&
    members.every(
      (v) =>
        record(v) &&
        text(v.id) &&
        text(v.name) &&
        operatorRarities.includes(v.rarity as Operator['rarity']) &&
        operatorClasses.includes(v.class as Operator['class']),
    ) &&
    new Set(members.map((v) => v.id)).size === members.length &&
    members.every((v) => eligible.includes(v.id)) &&
    value.chain.exhaustedOperatorIds.every(
      (id) => eligible.includes(id) && !members.some((v) => v.id === id),
    ) &&
    (value.chain.enabled || value.chain.exhaustedOperatorIds.length === 0)
  )
}

function operatorsValid(value: unknown): value is HistoryOperator[] {
  return (
    Array.isArray(value) &&
    value.every(
      (v) =>
        record(v) &&
        text(v.id) &&
        text(v.name) &&
        operatorRarities.includes(v.rarity as Operator['rarity']) &&
        operatorClasses.includes(v.class as Operator['class']),
    ) &&
    new Set(value.map((v) => v.id)).size === value.length
  )
}

function draftEntryValid(value: Record<string, unknown>): boolean {
  const state = value.finalState
  if (!record(state) || !operatorsValid(value.eventOperators) || !record(value.configuration))
    return false
  if (
    !integer(state.targetSize) ||
    state.targetSize < 1 ||
    state.targetSize > 12 ||
    (value.members as HistoryOperator[]).length > state.targetSize ||
    ![
      'squad-size-reached',
      'pool-exhausted',
      'capacity-exhausted',
      'round-limit-reached',
      'no-valid-move',
      'finalized',
    ].includes(state.completionReason as string) ||
    typeof state.capacityRulesEnabled !== 'boolean' ||
    typeof state.economyRulesEnabled !== 'boolean' ||
    typeof state.points !== 'number' ||
    !Number.isFinite(state.points) ||
    ![
      'roundNumber',
      'completedRounds',
      'activeCapacity',
      'overflowCapacity',
      'capacityExpansionCount',
      'forfeitedCapacityCount',
    ].every((key) => integer(state[key]))
  )
    return false
  const eligible = value.eligibleOperatorIds as string[]
  const operators = [...value.eventOperators, ...(value.members as HistoryOperator[])]
  const known = new Set(operators.map((op) => op.id))
  if (!operators.every((op) => eligible.includes(op.id)) || !Array.isArray(state.history))
    return false
  const actions = ['pick', 'forfeit', 'hold', 'release-hold', 'reroll', 'slot-expansion']
  if (
    !state.history.every(
      (event) =>
        record(event) &&
        integer(event.roundNumber) &&
        event.roundNumber >= 1 &&
        (event.type === 'offer'
          ? ids(event.operatorIds) &&
            event.operatorIds.every((id) => known.has(id)) &&
            ['initial', 'round-start', 'reroll'].includes(event.source as string)
          : event.type === 'action' &&
            actions.includes(event.action as string) &&
            (event.operatorId === null ||
              (typeof event.operatorId === 'string' && known.has(event.operatorId)))),
    )
  )
    return false
  // Require the resolved configuration shape; never silently fill missing historical rules.
  const matches = (candidate: unknown, template: unknown): boolean => {
    if (template === null) return candidate === null || integer(candidate)
    if (Array.isArray(template)) return Array.isArray(candidate)
    if (record(template))
      return (
        record(candidate) &&
        Object.entries(template).every(([key, field]) => matches(candidate[key], field))
      )
    return (
      typeof candidate === typeof template &&
      (typeof candidate !== 'number' || Number.isFinite(candidate))
    )
  }
  if (!matches(value.configuration, STANDARD_DRAFT_CONFIGURATION)) return false
  try {
    if (!validateDraftRulebook(value.rulebook).valid) return false
    const configuration = value.configuration as unknown as ResolvedDraftConfiguration
    const rulebook = value.rulebook as DraftRulebook
    if (
      !validateDraftRulebook({
        ...rulebook,
        generalRules: {
          ...rulebook.generalRules,
          pullDistribution: configuration.pullDistribution,
        },
      }).valid
    )
      return false
    for (const map of [
      configuration.economyRules.rarityCosts,
      configuration.economyRules.operatorCostOverrides,
    ]) {
      if (
        !record(map) ||
        !Object.values(map).every((v) => typeof v === 'number' && Number.isFinite(v))
      )
        return false
    }
    validateDraftConfiguration(configuration)
    return true
  } catch {
    return false
  }
}

export function historyOperators(operators: readonly Operator[]): HistoryOperator[] {
  return operators.map(({ id, name, rarity, class: operatorClass }) => ({
    id,
    name,
    rarity,
    class: operatorClass,
  }))
}

export function createHistoryContext(
  dataset: OperatorDataset,
  preferences: OperatorPreferences,
  appVersion: string,
  packageId?: string,
): HistoryContext {
  const {
    accountFilterMode,
    accountProgressionMin,
    accountProgressionMax,
    accountIncludeCappedLowRarity,
    excludedOperatorIds,
    gameLocale,
    metadataRegion,
  } = preferences
  return historyClone({
    appVersion,
    data: {
      schemaVersion: dataset.schemaVersion,
      generatedAt: dataset.generatedAt,
      sources: dataset.sources,
      dataPipelineVersion: dataset.dataPipelineVersion ?? null,
      packageId: packageId ?? null,
    },
    eligibility: {
      accountFilterMode,
      accountProgressionMin,
      accountProgressionMax,
      accountIncludeCappedLowRarity,
      excludedOperatorIds,
      gameLocale,
      metadataRegion,
    },
  })
}

export function normalizeSquadHistory(value: unknown): SquadHistory {
  const empty: SquadHistory = { version: SQUAD_HISTORY_VERSION, entries: [] }
  if (!record(value) || value.version !== SQUAD_HISTORY_VERSION || !Array.isArray(value.entries))
    return empty
  return {
    version: SQUAD_HISTORY_VERSION,
    entries: historyClone(selectHistoryEntries(value.entries.filter(entryValid))),
  }
}

function selectHistoryEntries(entries: SquadHistoryEntry[]): SquadHistoryEntry[] {
  const seen = new Set<string>()
  const counts = new Map<SquadHistoryMode, number>()
  return entries
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .filter((entry) => {
      const count = counts.get(entry.mode) ?? 0
      if (seen.has(entry.id) || count >= SQUAD_HISTORY_LIMIT) return false
      seen.add(entry.id)
      counts.set(entry.mode, count + 1)
      return true
    })
}

/**
 * For private, already-normalized snapshots. Unchanged entries stay immutable
 * and can retain their serialized representation; the incoming entry is always
 * validated and detached from its caller. Use upsertSquadHistory for raw input.
 */
export function upsertNormalizedSquadHistory(
  history: SquadHistory,
  entry: SquadHistoryEntry,
): SquadHistory {
  const incoming = normalizeSquadHistory({ version: SQUAD_HISTORY_VERSION, entries: [entry] })
  return {
    version: SQUAD_HISTORY_VERSION,
    entries: selectHistoryEntries([
      ...incoming.entries,
      ...history.entries.filter((current) => current.id !== entry.id),
    ]),
  }
}

export function upsertSquadHistory(history: SquadHistory, entry: SquadHistoryEntry): SquadHistory {
  return normalizeSquadHistory({
    version: SQUAD_HISTORY_VERSION,
    entries: [entry, ...history.entries.filter((current) => current.id !== entry.id)],
  })
}
