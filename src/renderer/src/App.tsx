import SquadHistoryFeature from './SquadHistoryFeature'
import { createHistoryContext } from '../../shared/squadHistory'
import { useAppDialogs } from './AppDialogs'
import { useCallback, useEffect, useMemo, useState } from 'react'
import DraftPanel from './DraftPanel'
import DraftConfirmationDialog from './DraftConfirmationDialog'
import RetainedDispatchPage from './RetainedDispatchPage'
import GarrisonSquadFeature from './GarrisonSquadFeature'
import {
  garrisonDispatchPool,
  type GarrisonDispatchRequest,
  type GarrisonDispatchControls,
} from './garrisonDispatch'
import ISOpeningFeature from './ISOpeningFeature'
import GlobalPoolFeature from './GlobalPoolFeature'
import useCuratePresentation from './useCuratePresentation'
import OptionsPanel from './OptionsPanel'
import StandardSquadFeature from './StandardSquadFeature'
import useOperatorDataset from './useOperatorDataset'
import { createDefaultConstraints, type RandomizerConstraints } from '../../shared/constraints'
import type { GameLocale, Operator, ReleaseServer } from '../../shared/operator'
import {
  accountProgressionRank,
  buildFinalOperatorPool,
  reconcileOperatorPreferences,
  type OperatorAppearanceChoice,
  type OperatorPreferences,
} from '../../shared/operatorPool'
import { releaseRangeIsValid, remapReleaseConstraintServer } from '../../shared/releaseBounds'
import { loadOperatorPreferences, saveOperatorPreferences } from './operatorPreferencesStorage'
import type { StoredSquadPreset } from '../../shared/presets'
import {
  dismissWarning,
  loadGenderExclusions,
  loadRaceExclusions,
  loadRendererPersistence,
  loadUserSquadPresets,
  saveUserSquadPresets,
  saveOperatorArtwork,
  updateRendererPersistence,
  warningIsDismissed,
  type AppTheme,
} from './rendererPersistence'
import { notifyOperatorAppearanceChanged, changeAppearanceRegion } from './operatorAppearance'
import { useImportedArknightsAccount } from './arknightsAccountState'
import { importedAccountOwnedOperatorIds } from '../../shared/arknightsAccountReconciliation'

const INVALID_RELEASE_RANGE_MESSAGE =
  'Invalid operator release range\n\nThe maximum release bound cannot be earlier than the minimum release bound.\nPlease adjust one of the release bounds.'
const DEFAULT_DRAFT_TARGET_SIZE = 12
const WINDOWS_DOWNLOAD_NOTICE = 'web-windows-download-banner'

type AppTab = 'squads' | 'setup' | 'options'
type SquadMode = 'standard' | 'garrison' | 'draft' | 'is-opening' | 'history'
type PendingNavigation = { tab: AppTab } | { mode: SquadMode }
interface GarrisonDispatchSession {
  request: GarrisonDispatchRequest
  constraints: RandomizerConstraints
  pool: Operator[]
}

function displayDate(value: string | null | undefined): string {
  if (!value) return 'unknown'
  const date = new Date(value)
  return Number.isNaN(date.valueOf()) ? 'unknown' : date.toLocaleDateString()
}

export default function App(): React.JSX.Element {
  const { showNotice, confirmAction } = useAppDialogs()
  const curatePresentation = useCuratePresentation()
  const [theme, setTheme] = useState(() => loadRendererPersistence().theme)
  const [operatorPreferences, setOperatorPreferences] = useState<OperatorPreferences>(() =>
    loadOperatorPreferences(),
  )
  const [constraints, setConstraints] = useState<RandomizerConstraints>(() => {
    const next = createDefaultConstraints()
    next.release.server = operatorPreferences.metadataRegion
    next.race = { excludedIds: loadRaceExclusions() }
    next.gender = { excludedIds: loadGenderExclusions() }
    return next
  })
  const [message, setMessage] = useState('Loading operator data…')
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<AppTab>('squads')
  const [squadMode, setSquadMode] = useState<SquadMode>('standard')
  const [poolRevision, setPoolRevision] = useState(0)
  const [draftActive, setDraftActive] = useState(false)
  const [garrisonDraftActive, setGarrisonDraftActive] = useState(false)
  const [draftRevision, setDraftRevision] = useState(0)
  const [garrisonManualEditing, setGarrisonManualEditing] = useState(false)
  const [garrisonManualEditRevision, setGarrisonManualEditRevision] = useState(0)
  const [pendingNavigation, setPendingNavigation] = useState<PendingNavigation | null>(null)
  const [garrisonDispatch, setGarrisonDispatch] = useState<GarrisonDispatchSession | null>(null)
  const [userPresets, setUserPresets] = useState<StoredSquadPreset[]>(loadUserSquadPresets)
  useEffect(() => {
    saveUserSquadPresets(userPresets)
  }, [userPresets])
  const [showWindowsDownloadNotice, setShowWindowsDownloadNotice] = useState(
    () => window.desktop.platform === 'browser' && !warningIsDismissed(WINDOWS_DOWNLOAD_NOTICE),
  )
  const markPoolChanged = useCallback(() => setPoolRevision((current) => current + 1), [])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  const changeTheme = (next: AppTheme): void => {
    setTheme(next)
    updateRendererPersistence((current) => ({ ...current, theme: next }))
  }

  useEffect(() => {
    saveOperatorPreferences(operatorPreferences)
  }, [operatorPreferences])

  const onOperatorsLoaded = useCallback((operators: readonly Operator[]) => {
    setOperatorPreferences((current) => reconcileOperatorPreferences(current, operators))
  }, [])

  const data = useOperatorDataset({
    gameLocale: operatorPreferences.gameLocale,
    onOperatorsLoaded,
    onMessage: setMessage,
    onError: setError,
  })

  const importedAccount = useImportedArknightsAccount()
  useEffect(() => {
    if (importedAccount !== null || operatorPreferences.accountFilterMode === 'ignore') return
    setOperatorPreferences((current) => ({ ...current, accountFilterMode: 'ignore' }))
    markPoolChanged()
    setMessage('Account filtering was disabled because imported account data was cleared.')
  }, [importedAccount, operatorPreferences.accountFilterMode, markPoolChanged])

  const finalOperatorPool = useMemo(
    () =>
      data.dataset
        ? buildFinalOperatorPool(
            data.dataset.operators,
            constraints,
            operatorPreferences.excludedOperatorIds,
            {
              snapshot: importedAccount,
              mode: operatorPreferences.accountFilterMode,
              minimum: operatorPreferences.accountProgressionMin,
              maximum: operatorPreferences.accountProgressionMax,
              includeCappedLowRarity: operatorPreferences.accountIncludeCappedLowRarity,
            },
          )
        : [],
    [
      constraints,
      data.dataset,
      operatorPreferences.excludedOperatorIds,
      operatorPreferences.accountFilterMode,
      operatorPreferences.accountProgressionMin,
      operatorPreferences.accountProgressionMax,
      operatorPreferences.accountIncludeCappedLowRarity,
      importedAccount,
    ],
  )

  const updateConstraints = useCallback(
    (update: (current: RandomizerConstraints) => RandomizerConstraints): void =>
      setConstraints(update),
    [],
  )
  const updateDispatchConstraints = useCallback(
    (update: (current: RandomizerConstraints) => RandomizerConstraints): void => {
      setGarrisonDispatch((current) =>
        current ? { ...current, constraints: update(current.constraints) } : null,
      )
    },
    [],
  )
  const dispatchAllowedIds = useMemo(
    () =>
      garrisonDispatch ? new Set(garrisonDispatch.pool.map((operator) => operator.id)) : undefined,
    [garrisonDispatch?.pool],
  )
  const startGarrisonDispatch = useCallback(
    (request: GarrisonDispatchRequest): void => {
      setGarrisonDispatch({
        request,
        constraints: structuredClone(constraints),
        pool: garrisonDispatchPool(finalOperatorPool, request.excludedOperatorIds),
      })
      setError(null)
      setSquadMode(request.mode)
    },
    [constraints, finalOperatorPool],
  )
  const cancelGarrisonDispatch = async (): Promise<void> => {
    if (!garrisonDispatch) return
    if (
      !(await confirmAction({
        title: 'Discard this Garrison squad attempt?',
        message: `Discard the unconfirmed squad for “${garrisonDispatch.request.stageName}”? The Garrison stage will stay unchanged.`,
      }))
    )
      return
    setGarrisonDispatch(null)
    setSquadMode('garrison')
    setError(null)
    setMessage('Squad generation discarded; the Garrison stage was not changed.')
  }
  const dispatchControls: GarrisonDispatchControls | undefined = garrisonDispatch
    ? {
        stageName: garrisonDispatch.request.stageName,
        onCancel: cancelGarrisonDispatch,
        onConfirm: (operatorIds) => {
          if (!garrisonDispatch.request.onConfirm(operatorIds)) return
          setGarrisonDispatch(null)
          setSquadMode('garrison')
          setError(null)
        },
      }
    : undefined
  const setMetadataRegion = (server: ReleaseServer): void => {
    if (!data.dataset || server === constraints.release.server) return
    const nextRelease = remapReleaseConstraintServer(
      constraints.release,
      server,
      data.dataset.operators,
    )
    if (!releaseRangeIsValid(nextRelease)) {
      showNotice(INVALID_RELEASE_RANGE_MESSAGE)
      return
    }
    const nextPreferences = changeAppearanceRegion(
      operatorPreferences,
      data.dataset.operators,
      server,
      importedAccount,
    )
    saveOperatorPreferences(nextPreferences)
    setOperatorPreferences(nextPreferences)
    notifyOperatorAppearanceChanged()
    setConstraints((current) => ({ ...current, release: nextRelease }))
    markPoolChanged()
    setMessage(`Metadata region changed to ${server === 'global' ? 'EN / Global' : 'CN'}.`)
  }
  const setGameLocale = (gameLocale: GameLocale): void =>
    setOperatorPreferences((current) => ({ ...current, gameLocale }))
  const setBulkAppearance = (choice: 'e1' | 'e2' | 'random' | 'account'): void => {
    if (!data.dataset) return
    if (choice === 'account' && !importedAccount) {
      setMessage('Import an Arknights account before syncing equipped outfits.')
      return
    }
    const ownedForAppearance = importedAccount
      ? new Set(importedAccountOwnedOperatorIds(importedAccount))
      : null
    const operatorAppearances =
      choice === 'account'
        ? {
            ...operatorPreferences.operatorAppearances,
            ...Object.fromEntries(
              data.dataset.operators
                .filter((operator) => ownedForAppearance?.has(operator.id))
                .map((operator) => [operator.id, 'account' as OperatorAppearanceChoice]),
            ),
          }
        : Object.fromEntries(
            data.dataset.operators.map((operator) => [
              operator.id,
              choice as OperatorAppearanceChoice,
            ]),
          )
    const nextPreferences: OperatorPreferences = {
      ...operatorPreferences,
      operatorAppearances,
      defaultAppearance: choice,
      appearanceRandomSeed:
        choice === 'random' ? Date.now() : operatorPreferences.appearanceRandomSeed,
    }
    saveOperatorPreferences(nextPreferences)
    setOperatorPreferences(nextPreferences)
    if (choice === 'e1' || choice === 'e2') saveOperatorArtwork(choice)
    notifyOperatorAppearanceChanged()
    setMessage(
      choice === 'random'
        ? 'Random appearances applied to all operators.'
        : choice === 'account'
          ? `${ownedForAppearance?.size ?? 0} imported operators now follow their equipped account outfits.`
          : `${choice.toUpperCase()} artwork applied to all operators.`,
    )
  }

  const leavingActiveDraft =
    activeTab === 'squads' &&
    squadMode === 'draft' &&
    (garrisonDispatch?.request.mode === 'draft' ? garrisonDraftActive : draftActive)
  const leavingGarrisonAttempt =
    activeTab === 'squads' &&
    garrisonDispatch !== null &&
    squadMode === garrisonDispatch.request.mode
  const leavingManualGarrison =
    activeTab === 'squads' && squadMode === 'garrison' && garrisonManualEditing
  const needsDiscardConfirmation =
    leavingActiveDraft || leavingGarrisonAttempt || leavingManualGarrison
  const confirmInterimExit = (): void => {
    if (!pendingNavigation) return
    if (leavingGarrisonAttempt) {
      setGarrisonDispatch(null)
      setGarrisonDraftActive(false)
    } else if (leavingManualGarrison) {
      setGarrisonManualEditRevision((current) => current + 1)
      setGarrisonManualEditing(false)
    } else {
      setDraftRevision((current) => current + 1)
      setDraftActive(false)
    }
    setError(null)
    if ('tab' in pendingNavigation) setActiveTab(pendingNavigation.tab)
    else setSquadMode(pendingNavigation.mode)
    setPendingNavigation(null)
  }
  const selectMainTab = (tab: AppTab): void => {
    if (tab === activeTab) return
    if (needsDiscardConfirmation) {
      setPendingNavigation({ tab })
      return
    }
    setError(null)
    setActiveTab(tab)
  }
  const selectSquadMode = (mode: SquadMode): void => {
    if (mode === squadMode) return
    if (needsDiscardConfirmation) {
      setPendingNavigation({ mode })
      return
    }
    setError(null)
    setSquadMode(mode)
  }

  return (
    <main className="app-shell">
      <header className="hero">
        <div>
          <p className="eyebrow">Arknights</p>
          <h1>ZOOT Squad Dispatcher</h1>
        </div>
        <div className="data-summary">
          <span>App v{__APP_VERSION__}</span>
          <span>{data.dataInfo?.operatorCount ?? '—'} operators</span>
          <span>Data {displayDate(data.dataInfo?.generatedAt)}</span>
          <span>{data.dataInfo?.origin === 'downloaded' ? 'Updated data' : 'Bundled data'}</span>
        </div>
      </header>

      {showWindowsDownloadNotice && (
        <aside className="windows-download-notice" aria-label="Windows app available">
          <p>
            <strong>Windows app available.</strong> Download the standalone app from Options.
          </p>
          <button
            className="secondary-button"
            type="button"
            onClick={() => {
              dismissWarning(WINDOWS_DOWNLOAD_NOTICE)
              setShowWindowsDownloadNotice(false)
            }}
          >
            Dismiss
          </button>
        </aside>
      )}

      <nav className="main-tabs" aria-label="Randomizer configuration">
        {(
          [
            ['squads', 'Dispatch'],
            ['setup', 'Setup'],
            ['options', 'Options'],
          ] as const
        ).map(([tab, label]) => (
          <button
            key={tab}
            type="button"
            className={activeTab === tab ? 'is-active' : ''}
            aria-selected={activeTab === tab}
            onClick={() => selectMainTab(tab)}
          >
            {label}
          </button>
        ))}
      </nav>

      {activeTab === 'squads' && (
        <nav className="squad-mode-tabs" aria-label="Squad construction mode">
          {(
            [
              ['standard', 'Standard'],
              ['draft', 'Draft'],
              ['garrison', 'Garrison'],
              ['is-opening', 'IS Opening'],
              ['history', 'History'],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              className={squadMode === mode ? 'is-active' : ''}
              aria-selected={squadMode === mode}
              onClick={() => selectSquadMode(mode)}
            >
              {label}
            </button>
          ))}
        </nav>
      )}

      <RetainedDispatchPage
        active={
          activeTab === 'squads' &&
          squadMode === 'standard' &&
          garrisonDispatch?.request.mode !== 'standard'
        }
      >
        <StandardSquadFeature
          userPresets={userPresets}
          setUserPresets={setUserPresets}
          dataset={data.dataset}
          constraints={constraints}
          historyPreferences={operatorPreferences}
          dataPackageId={data.dataInfo?.packageId}
          finalOperatorPool={finalOperatorPool}
          resetRevision={poolRevision + data.updateRevision}
          onConstraintsChange={updateConstraints}
          onMessage={setMessage}
          onError={setError}
        />
      </RetainedDispatchPage>

      <RetainedDispatchPage
        active={activeTab === 'squads' && squadMode === 'garrison'}
        suspendEffects={false}
      >
        <GarrisonSquadFeature
          active={activeTab === 'squads' && squadMode === 'garrison'}
          onManualEditChange={setGarrisonManualEditing}
          manualEditResetRevision={garrisonManualEditRevision}
          operators={data.dataset?.operators ?? []}
          eligibleOperators={finalOperatorPool}
          alterExclusivity={constraints.alterExclusivity}
          metadataRegion={operatorPreferences.metadataRegion}
          gameLocale={operatorPreferences.gameLocale}
          onMessage={setMessage}
          onDispatch={startGarrisonDispatch}
        />
      </RetainedDispatchPage>

      <RetainedDispatchPage active={activeTab === 'squads' && squadMode === 'history'}>
        <SquadHistoryFeature
          active={activeTab === 'squads' && squadMode === 'history'}
          operators={data.dataset?.operators ?? []}
        />
      </RetainedDispatchPage>

      <RetainedDispatchPage active={activeTab === 'squads' && squadMode === 'is-opening'}>
        <ISOpeningFeature
          key={operatorPreferences.metadataRegion}
          historyContext={
            data.dataset
              ? createHistoryContext(
                  data.dataset,
                  operatorPreferences,
                  __APP_VERSION__,
                  data.dataInfo?.packageId,
                )
              : null
          }
          operators={finalOperatorPool}
          metadataRegion={operatorPreferences.metadataRegion}
          alterExclusivity={constraints.alterExclusivity}
          ready={data.dataset !== null}
          onMessage={setMessage}
          onError={setError}
        />
      </RetainedDispatchPage>

      <RetainedDispatchPage
        active={
          activeTab === 'squads' &&
          squadMode === 'draft' &&
          garrisonDispatch?.request.mode !== 'draft'
        }
      >
        <DraftPanel
          key={draftRevision}
          onActiveDraftChange={setDraftActive}
          dataset={data.dataset}
          historyPreferences={operatorPreferences}
          dataPackageId={data.dataInfo?.packageId}
          operators={finalOperatorPool}
          targetSize={DEFAULT_DRAFT_TARGET_SIZE}
          ready={data.dataset !== null}
        />
      </RetainedDispatchPage>

      {garrisonDispatch && (
        <div hidden={activeTab !== 'squads' || squadMode !== garrisonDispatch.request.mode}>
          {garrisonDispatch.request.mode === 'standard' ? (
            <StandardSquadFeature
              userPresets={userPresets}
              setUserPresets={setUserPresets}
              dataset={data.dataset}
              constraints={garrisonDispatch.constraints}
              historyPreferences={operatorPreferences}
              dataPackageId={data.dataInfo?.packageId}
              finalOperatorPool={garrisonDispatch.pool}
              resetRevision={data.updateRevision}
              onConstraintsChange={updateDispatchConstraints}
              garrisonDispatch={dispatchControls}
              onMessage={setMessage}
              onError={setError}
            />
          ) : (
            <DraftPanel
              onActiveDraftChange={setGarrisonDraftActive}
              dataset={data.dataset}
              operators={garrisonDispatch.pool}
              allowedOperatorIds={dispatchAllowedIds}
              garrisonDispatch={dispatchControls}
              targetSize={DEFAULT_DRAFT_TARGET_SIZE}
              ready={data.dataset !== null}
            />
          )}
        </div>
      )}

      {activeTab === 'setup' && (
        <>
          <GlobalPoolFeature
            curatePresentation={curatePresentation}
            dataset={data.dataset}
            constraints={constraints}
            finalOperatorPool={finalOperatorPool}
            preferences={operatorPreferences}
            onConstraintsChange={updateConstraints}
            onPreferencesChange={(next) => {
              if (
                accountProgressionRank(next.accountProgressionMax) <
                accountProgressionRank(next.accountProgressionMin)
              ) {
                showNotice(
                  'Invalid account progression range\n\nEnd progression cannot be lower than Start progression.',
                )
                return
              }
              saveOperatorPreferences(next)
              setOperatorPreferences(next)
              notifyOperatorAppearanceChanged()
            }}
            onPoolChanged={markPoolChanged}
            onMessage={setMessage}
            onError={setError}
          />
        </>
      )}

      {activeTab === 'options' && (
        <OptionsPanel
          operatorData={data}
          preferences={operatorPreferences}
          theme={theme}
          onThemeChange={changeTheme}
          onMetadataRegionChange={setMetadataRegion}
          onGameLocaleChange={setGameLocale}
          onBulkAppearanceChange={setBulkAppearance}
        />
      )}

      {pendingNavigation && (
        <DraftConfirmationDialog
          copy={{
            title: leavingGarrisonAttempt
              ? 'Discard this Garrison squad attempt?'
              : leavingManualGarrison
                ? 'Discard Garrison squad edits?'
                : 'Abandon this Draft?',
            body: leavingGarrisonAttempt
              ? `Leaving this page will discard the unconfirmed squad for “${garrisonDispatch?.request.stageName}”. The Garrison stage will stay unchanged. Continue?`
              : leavingManualGarrison
                ? 'Leaving this page will discard the unconfirmed manual squad edits. The working Garrison will stay unchanged. Continue?'
                : 'A Draft round is currently in progress. Leaving this page will abandon the Draft. Continue?',
            confirmLabel:
              leavingActiveDraft && !leavingGarrisonAttempt ? 'Abandon & Leave' : 'Discard & Leave',
            suppressionLabel: '',
          }}
          allowSuppression={false}
          suppressSession={false}
          onSuppressSessionChange={() => {}}
          onCancel={() => setPendingNavigation(null)}
          onConfirm={confirmInterimExit}
        />
      )}

      <footer className="status-line">
        <span>{message}</span>
        {error && <span className="status-error">{error}</span>}
      </footer>
    </main>
  )
}
