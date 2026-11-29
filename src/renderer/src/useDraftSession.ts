import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DraftSquadHistoryRecorder, type DraftHistorySetup } from './draftSquadHistory'
import { saveSquadHistoryEntry } from './rendererPersistence'
import type { Operator } from '../../shared/operator'
import {
  STANDARD_DRAFT_CONFIGURATION,
  applyDraftAction,
  createDraftPoolKey,
  draftPullDistributionLabel,
  resolveDraftConfiguration,
  startDraft,
  type DraftAction,
  type DraftConfigurationInput,
  type DraftState,
  type ResolvedDraftConfiguration,
} from '../../shared/draft'
import { draftCompletionMessage } from './draftSessionMessages'

export const DRAFT_SESSION_RESET_EVENT = 'arknights-randomizer:draft-session-reset'

interface UseDraftSessionOptions {
  pool: readonly Operator[]
  targetSize: number
  ready: boolean
  configuration?: DraftConfigurationInput
  sessionKey?: string
  historySetup?: DraftHistorySetup
  onMessage: (message: string) => void
  onError: (message: string | null) => void
}

export interface DraftSessionController {
  state: DraftState | null
  completedAt: Date | null
  configuration: ResolvedDraftConfiguration
  distributionLabel: string
  start: () => void
  finalize: () => void
  act: (action: DraftAction) => void
  pick: (operatorId: string) => void
  reset: (message?: string) => void
}

const RESET_MESSAGE =
  'Draft reset because the squad size, eligible pool, or Draft Rulebook changed.'

function actionMessage(action: DraftAction, after: DraftState, pool: readonly Operator[]): string {
  if (after.status === 'complete') return draftCompletionMessage(after)
  switch (action.type) {
    case 'pick': {
      const operator = pool.find((candidate) => candidate.id === action.operatorId)
      return `${operator?.name ?? 'Operator'} drafted. ${after.draftedOperatorIds.length} / ${after.targetSize} selected.`
    }
    case 'hold': {
      const operator = pool.find((candidate) => candidate.id === action.operatorId)
      return `${operator?.name ?? 'Operator'} moved to Hold. Round ${after.roundNumber} is ready.`
    }
    case 'release-hold':
      return 'Held operator released.'
    case 'forfeit':
      return `Round forfeited. ${after.points} point${after.points === 1 ? '' : 's'} available.`
    case 'reroll':
      return `Offer rerolled. Round ${after.roundNumber} remains active.`
    case 'slot-expansion':
      return `Active capacity expanded to ${after.activeCapacity}.`
  }
}

export default function useDraftSession({
  pool,
  targetSize,
  ready,
  configuration,
  sessionKey,
  historySetup,
  onMessage,
  onError,
}: UseDraftSessionOptions): DraftSessionController {
  const history = useRef<DraftSquadHistoryRecorder | null>(null)
  if (!history.current) history.current = new DraftSquadHistoryRecorder(saveSquadHistoryEntry)
  const [state, setState] = useState<DraftState | null>(null)
  const [completedAt, setCompletedAt] = useState<Date | null>(null)
  const [activeIdentity, setActiveIdentity] = useState<string | null>(null)
  const resolvedConfiguration = useMemo(
    () => resolveDraftConfiguration(configuration ?? STANDARD_DRAFT_CONFIGURATION),
    [configuration],
  )
  const engineOptions = useMemo(
    () => ({ configuration: resolvedConfiguration }),
    [resolvedConfiguration],
  )
  const poolKey = useMemo(() => createDraftPoolKey(pool, targetSize), [pool, targetSize])
  const identity = useMemo(
    () => `${poolKey}\n${sessionKey ?? JSON.stringify(resolvedConfiguration)}`,
    [poolKey, resolvedConfiguration, sessionKey],
  )

  const reset = useCallback(
    (message = RESET_MESSAGE): void => {
      history.current!.reset()
      setState(null)
      setCompletedAt(null)
      setActiveIdentity(null)
      onError(null)
      onMessage(message)
    },
    [onError, onMessage],
  )

  useEffect(() => {
    if (!state || activeIdentity === identity) return
    reset()
  }, [activeIdentity, identity, reset, state])

  useEffect(() => {
    const listener = (): void => reset()
    window.addEventListener(DRAFT_SESSION_RESET_EVENT, listener)
    return () => window.removeEventListener(DRAFT_SESSION_RESET_EVENT, listener)
  }, [reset])

  const start = useCallback((): void => {
    if (!ready) return
    onError(null)
    try {
      const next = startDraft(pool, targetSize, engineOptions)
      history.current!.begin(historySetup, pool, resolvedConfiguration)
      history.current!.complete(next)
      setState(next)
      setCompletedAt(next.status === 'complete' ? new Date() : null)
      setActiveIdentity(identity)
      onMessage(
        next.status === 'complete'
          ? draftCompletionMessage(next)
          : `Draft started. Pick 1 of ${next.offerSize} for a target roster of ${next.targetSize}.`,
      )
    } catch (reason) {
      onError(reason instanceof Error ? reason.message : String(reason))
    }
  }, [
    engineOptions,
    historySetup,
    resolvedConfiguration,
    identity,
    onError,
    onMessage,
    pool,
    ready,
    targetSize,
  ])

  const finalize = useCallback((): void => {
    if (!state || state.status !== 'active') return
    if (activeIdentity !== identity || state.poolKey !== poolKey) {
      reset()
      return
    }
    onError(null)
    const next: DraftState = {
      ...state,
      currentOfferIds: [],
      heldOperatorId: null,
      holdUpkeepCharges: 0,
      status: 'complete',
      completionReason: 'finalized',
    }
    setState(next)
    history.current!.complete(next)
    setCompletedAt(new Date())
    onMessage(draftCompletionMessage(next))
  }, [activeIdentity, identity, poolKey, reset, onError, onMessage, state])

  const act = useCallback(
    (action: DraftAction): void => {
      if (!state) return
      if (activeIdentity !== identity || state.poolKey !== poolKey) {
        reset()
        return
      }

      onError(null)
      try {
        const next = applyDraftAction(state, pool, action, engineOptions)
        history.current!.complete(next)
        setState(next)
        if (next.status === 'complete') setCompletedAt(new Date())
        onMessage(actionMessage(action, next, pool))
      } catch (reason) {
        onError(reason instanceof Error ? reason.message : String(reason))
      }
    },
    [activeIdentity, engineOptions, identity, onError, onMessage, pool, poolKey, reset, state],
  )

  const pick = useCallback(
    (operatorId: string): void => {
      act({ type: 'pick', operatorId })
    },
    [act],
  )

  return {
    state,
    completedAt,
    configuration: resolvedConfiguration,
    distributionLabel: draftPullDistributionLabel(resolvedConfiguration.pullDistribution),
    start,
    finalize,
    act,
    pick,
    reset,
  }
}
