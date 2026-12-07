import DispatchSetupPanel from './DispatchSetupPanel'
import { useEffect, useId, useRef, useState } from 'react'
import ClearSquadButton from './ClearSquadButton'
import { ISOpeningSquadHistoryRecorder } from './isOpeningSquadHistory'
import { saveSquadHistoryEntry } from './rendererPersistence'
import type { HistoryContext } from '../../shared/squadHistory'
import {
  operatorClasses,
  type Operator,
  type OperatorClass,
  type ReleaseServer,
} from '../../shared/operator'
import {
  generateISOpening,
  randomizeISOpening,
  randomChoice,
  isOpeningThemesForRegion,
  isThemeAvatarUrl,
  IS_RANDOM_VOUCHER_SET_ID,
  IS_VOUCHER_CLASSES,
  IS_OPENING_STRATEGIES,
  isOpeningDifficultyLabel,
  isOpeningDifficultyLevels,
  isOpeningSelectionCosts,
  isOpeningBaseHopeCost,
  isOpeningConflicts,
  isSquadArtUrl,
  isVoucherArtUrl,
  isVoucherSetArtUrl,
  type ISOpeningResult,
  type ISOpeningStrategy,
} from '../../shared/isOpening'
import {
  isOpeningPool,
  matchesISVoucher,
  isISTemporaryOperator,
  matchesISRecruitmentClass,
} from '../../shared/isOpeningTemporaryOperators'
import OperatorCard from './OperatorCard'
import OperatorSelector, { type OperatorSelectorOption } from './OperatorSelector'
import ClassIcon from './ClassIcon'
import ClassPickerOption from './ClassPickerOption'
import useOverflowScroll from './useOverflowScroll'
import EventSelectorDropdown from './EventSelectorDropdown'
import SquadShareButton from './SquadShareButton'
import './ISOpeningFeature.css'

const lockIcon = new URL('./assets/draft/locked-slot-icon.png', import.meta.url).href
const hopeIcon = new URL('./assets/hope.webp', import.meta.url).href

const strategyDescriptions: Record<ISOpeningStrategy, string> = {
  'true-random': 'Every valid opening has an equal chance, within the available Hope.',
  'prioritize-squad':
    'Picks the highest affordable rarity associated with the squad, then fills the other slots randomly.',
  'prioritize-six': 'Picks a random affordable 6★, then fills the other slots randomly.',
  'exhaust-hope': 'Maximizes total Hope spending.',
}

function GameArt({ src, alt }: { src: string; alt: string }): React.JSX.Element {
  const [failed, setFailed] = useState(false)
  return failed ? (
    <span className="is-opening__art-unavailable">Artwork unavailable</span>
  ) : (
    <img src={src} alt={alt} draggable={false} onError={() => setFailed(true)} />
  )
}

function KeepButton({
  label,
  kept,
  onClick,
}: {
  label: string
  kept: boolean
  onClick: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      className="draft-operator-action"
      aria-label={`Keep ${label}`}
      aria-pressed={kept}
      onClick={onClick}
    >
      {kept && <img className="is-opening__padlock" src={lockIcon} alt="" />}Keep
    </button>
  )
}

export default function ISOpeningFeature({
  operators,
  historyContext,
  metadataRegion,
  alterExclusivity,
  ready,
  onMessage,
  onError,
}: {
  operators: readonly Operator[]
  historyContext?: HistoryContext | null
  metadataRegion: ReleaseServer
  alterExclusivity: boolean
  ready: boolean
  onMessage: (message: string) => void
  onError: (message: string | null) => void
}): React.JSX.Element {
  const themes = isOpeningThemesForRegion(metadataRegion)
  const [themeId, setThemeId] = useState(themes[0].id)
  const theme = themes.find((value) => value.id === themeId)!
  const leader = theme.squads.find((value) => value.name === 'Leader Squad') ?? theme.squads[0]
  const [squadId, setSquadId] = useState(leader.id)
  const [voucherSetId, setVoucherSetId] = useState(IS_RANDOM_VOUCHER_SET_ID)
  const [voucherChoices, setVoucherChoices] = useState<(OperatorClass | '')[]>(['', '', ''])
  const [strategy, setStrategy] = useState<ISOpeningStrategy>('true-random')
  const strategyHelpId = useId()
  const selectedStrategy = IS_OPENING_STRATEGIES.find((value) => value.id === strategy)!
  const [startingHope, setStartingHope] = useState(6)
  const [hopeInput, setHopeInput] = useState('6')
  const [upscaleZeroHope, setUpscaleZeroHope] = useState(false)
  const [difficultyLevel, setDifficultyLevel] = useState(0)
  const [selected, setSelected] = useState<(Operator | null)[]>([null, null, null])
  const [keptSlots, setKeptSlots] = useState([false, false, false])
  const [keptSquad, setKeptSquad] = useState(false)
  const [keptVouchers, setKeptVouchers] = useState(false)
  const [revision, setRevision] = useState(0)
  const [generatedAt, setGeneratedAt] = useState<Date | null>(null)
  const history = useRef<ISOpeningSquadHistoryRecorder | null>(null)
  if (!history.current) history.current = new ISOpeningSquadHistoryRecorder(saveSquadHistoryEntry)
  const [picker, setPicker] = useState<{ kind: 'class' | 'operator'; slot: number } | null>(null)
  const squad = theme.squads.find((value) => value.id === squadId) ?? leader
  const squadDescription = useOverflowScroll<HTMLParagraphElement>(
    squad.description,
    true,
    'vertical',
  )
  const pool = isOpeningPool(operators)
  const current = selected.map((op) =>
    op && pool.some((candidate) => candidate.id === op.id) ? op : null,
  )
  const randomVouchers = voucherSetId === IS_RANDOM_VOUCHER_SET_ID
  const classes = randomVouchers ? voucherChoices : IS_VOUCHER_CLASSES[voucherSetId]
  const canRandomize = ready && classes.every(Boolean)
  const canRandomizeAll = ready && (!randomVouchers || !keptVouchers || canRandomize)
  const costs = isOpeningSelectionCosts(current, theme, squad, voucherSetId, difficultyLevel)
  const spent = costs.reduce((sum, cost) => sum + cost, 0)
  const budget = startingHope + squad.hopeBonus
  const keptOperatorIds = current.map((op, index) => (keptSlots[index] ? (op?.id ?? null) : null))
  const fixedOperatorIds = keptOperatorIds

  useEffect(() => setHopeInput(String(startingHope)), [startingHope])

  useEffect(() => {
    if (!picker) return
    const close = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setPicker(null)
    }
    document.addEventListener('keydown', close)
    return () => document.removeEventListener('keydown', close)
  }, [picker])

  const clearOpening = (): void => {
    history.current!.clear()
    setGeneratedAt(null)
    setSelected([null, null, null])
    setKeptSlots([false, false, false])
    setSquadId(leader.id)
    setKeptSquad(false)
    setVoucherSetId(IS_RANDOM_VOUCHER_SET_ID)
    setVoucherChoices(['', '', ''])
    onError(null)
  }
  const changeBudget = (hope: number, difficulty: number): void => {
    const preserved = current.map((op, index) => (fixedOperatorIds[index] ? op : null))
    if (
      isOpeningSelectionCosts(preserved, theme, squad, voucherSetId, difficulty).reduce(
        (sum, cost) => sum + cost,
        0,
      ) >
      hope + squad.hopeBonus
    ) {
      onError('Kept operators exceed the new Hope budget. Release Keep or clear a slot first.')
      return
    }
    setStartingHope(hope)
    setDifficultyLevel(difficulty)
    setSelected(preserved)
    onError(null)
  }
  const reportError = (error: unknown): void =>
    onError(error instanceof Error ? error.message : String(error))
  const captureOpening = (
    members: (Operator | null)[],
    action: 'generate' | 'update',
    resultSquadId = squad.id,
    resultVoucherSetId = voucherSetId,
  ): void => {
    if (!historyContext || members.some((op) => !op)) return
    const resultSquad = theme.squads.find((value) => value.id === resultSquadId)!
    history.current!.capture(
      {
        members: members as Operator[],
        context: historyContext,
        eligibleOperatorIds: pool.map((op) => op.id),
        opening: {
          theme: `IS${theme.number}: ${theme.name}`,
          squad: resultSquad.name,
          squadIconUrl: isSquadArtUrl(resultSquad),
          voucherSet: theme.voucherSets.find((set) => set.id === resultVoucherSetId)!.name,
          voucherSetIconUrl: isVoucherSetArtUrl(resultVoucherSetId),
          startingHope,
          difficultyLabel: isOpeningDifficultyLabel(themeId, difficultyLevel),
        },
      },
      action,
    )
  }
  const showResult = (
    result: ISOpeningResult,
    resultSquadId = squad.id,
    resultVoucherSetId = voucherSetId,
  ): void => {
    captureOpening(result.operators, 'generate', resultSquadId, resultVoucherSetId)
    setGeneratedAt(new Date())
    setSelected(result.operators)
    setRevision((value) => value + 1)
    onError(null)
    onMessage(`${theme.name}: opening randomized.`)
  }
  const randomizeOperators = (): void => {
    try {
      showResult(
        generateISOpening({
          operators,
          squad,
          voucherSetId,
          strategy,
          upscaleZeroHope,
          alterExclusivity,
          themeId,
          startingHope,
          difficultyLevel,
          voucherClasses: classes.filter((c) => c !== ''),
          fixedOperatorIds,
        }),
      )
    } catch (error) {
      reportError(error)
    }
  }
  const selectionReason = (op: Operator, slot: number): string | undefined => {
    const others = current.filter(
      (value, index): value is Operator => index !== slot && value !== null,
    )
    if (isOpeningConflicts(op, others, alterExclusivity))
      return 'Already selected or conflicts with another operator'
    const next = current.map((value, index) => (index === slot ? op : value))
    if (
      isOpeningSelectionCosts(next, theme, squad, voucherSetId, difficultyLevel).reduce(
        (sum, cost) => sum + cost,
        0,
      ) > budget
    )
      return 'Not enough Hope'
    return undefined
  }
  const selectOperator = (op: Operator, slot: number, keep = false): void => {
    captureOpening(
      current.map((value, index) => (index === slot ? op : value)),
      'update',
    )
    setKeptSlots((slots) => slots.map((value, index) => (index === slot ? keep : value)))
    setGeneratedAt(new Date())
    setSelected(current.map((value, index) => (index === slot ? op : value)))
    setRevision((value) => value + 1)
    onError(null)
  }
  const clearOperator = (slot: number, clearVoucher = false): void => {
    setSelected(current.map((op, index) => (index === slot ? null : op)))
    setKeptSlots((slots) => slots.map((value, index) => (index === slot ? false : value)))
    if (clearVoucher)
      setVoucherChoices((values) => values.map((value, index) => (index === slot ? '' : value)))
    onError(null)
    onMessage(`Slot ${slot + 1} cleared.`)
  }
  const rerollOperator = (slot: number): void => {
    try {
      if (current.every(Boolean)) {
        const result = generateISOpening({
          operators,
          squad,
          voucherSetId,
          strategy,
          upscaleZeroHope,
          alterExclusivity,
          themeId,
          startingHope,
          difficultyLevel,
          voucherClasses: classes.filter((c) => c !== ''),
          fixedOperatorIds: current.map((op, index) => (index === slot ? null : op!.id)),
          excludedOperatorIdsBySlot: current.map((op, index) => (index === slot ? op!.id : null)),
        })
        selectOperator(result.operators[slot], slot)
        return
      }
      const candidates = pool.filter(
        (op) =>
          op.id !== current[slot]?.id &&
          classes[slot] &&
          matchesISVoucher(op, classes[slot] as OperatorClass) &&
          !selectionReason(op, slot),
      )
      const preferred = candidates.filter(
        (op) =>
          squad.classes.some((operatorClass) => matchesISRecruitmentClass(op, operatorClass)) &&
          (!squad.subclasses || squad.subclasses.includes(op.subclass.id)),
      )
      let choices = candidates
      const prioritized =
        strategy === 'prioritize-squad'
          ? preferred
          : strategy === 'prioritize-six'
            ? candidates.filter((op) => op.rarity >= 5)
            : []
      if (prioritized.length) {
        const rarity = Math.max(...prioritized.map((op) => op.rarity))
        choices = prioritized.filter((op) => op.rarity === rarity)
      }
      const pricesFor = (op: Operator): number[] =>
        isOpeningSelectionCosts(
          current.map((value, index) => (index === slot ? op : value)),
          theme,
          squad,
          voucherSetId,
          difficultyLevel,
        )
      if (strategy === 'exhaust-hope') {
        const maximum = Math.max(...choices.map((op) => pricesFor(op).reduce((a, b) => a + b, 0)))
        choices = choices.filter((op) => pricesFor(op).reduce((a, b) => a + b, 0) === maximum)
      }
      let choice = randomChoice(choices)
      if (upscaleZeroHope && isOpeningBaseHopeCost(choice, theme) === 0) {
        const originalCosts = pricesFor(choice)
        let free = candidates.filter(
          (op) =>
            isOpeningBaseHopeCost(op, theme) === 0 &&
            pricesFor(op).every((cost, index) => index === slot || cost === originalCosts[index]),
        )
        const regular = free.filter((op) => !isISTemporaryOperator(op))
        if (regular.length) free = regular
        const rarity = Math.max(...free.map((op) => op.rarity))
        choice = randomChoice(free.filter((op) => op.rarity === rarity))
      }
      selectOperator(choice, slot)
    } catch {
      onError('No other operator fits this voucher and the remaining Hope.')
    }
  }
  const chooseSquad = (id: string, clearUnkept = false): boolean => {
    if (id === squad.id) return true
    const next = theme.squads.find((s) => s.id === id)!
    const preserved = current.map((op, index) => (clearUnkept && !keptSlots[index] ? null : op))
    if (
      isOpeningSelectionCosts(preserved, theme, next, voucherSetId, difficultyLevel).reduce(
        (sum, cost) => sum + cost,
        0,
      ) >
      startingHope + next.hopeBonus
    ) {
      onError(
        clearUnkept
          ? 'Kept operators exceed this squad’s Hope. Release Keep or increase Hope.'
          : 'Selected operators exceed this squad’s Hope. Reroll an operator or increase Hope.',
      )
      return false
    }
    setSquadId(id)
    setSelected(preserved)
    onError(null)
    return true
  }
  const chooseVouchers = (id: string): boolean => {
    const nextClasses = id === IS_RANDOM_VOUCHER_SET_ID ? voucherChoices : IS_VOUCHER_CLASSES[id]
    if (
      current.some(
        (op, index) =>
          op &&
          keptSlots[index] &&
          (!nextClasses[index] || !matchesISVoucher(op, nextClasses[index])),
      )
    ) {
      onError('This voucher set does not match the kept operators. Release their Keep first.')
      return false
    }
    const preserved = current.map((op, index) =>
      op && nextClasses[index] && matchesISVoucher(op, nextClasses[index]) ? op : null,
    )
    if (
      isOpeningSelectionCosts(preserved, theme, squad, id, difficultyLevel).reduce(
        (sum, cost) => sum + cost,
        0,
      ) > budget
    ) {
      onError('Selected operators exceed this voucher set’s Hope. Reroll an operator first.')
      return false
    }
    setVoucherSetId(id)
    setSelected(preserved)
    onError(null)
    return true
  }
  const operatorOptions: OperatorSelectorOption[] =
    picker?.kind === 'operator'
      ? pool
          .filter(
            (op) =>
              classes[picker.slot] && matchesISVoucher(op, classes[picker.slot] as OperatorClass),
          )
          .sort((a, b) => b.rarity - a.rarity || a.name.localeCompare(b.name))
          .map((op) => {
            const disabledReason = selectionReason(op, picker.slot)
            return {
              key: op.id,
              label: op.name,
              operator: op,
              aliases: [
                op.subclass.name,
                ...(isISTemporaryOperator(op)
                  ? ['Temporary', op.rarity === 3 ? 'Reserve' : 'Elite']
                  : []),
              ],
              disabled: Boolean(disabledReason),
              disabledReason,
            }
          })
      : []

  return (
    <section className="panel squad-panel is-opening" aria-label="IS Opening">
      <DispatchSetupPanel
        mode="is-opening"
        summary={
          <>
            <strong>
              IS{theme.number}: {theme.name}
            </strong>
            <span>
              {isOpeningDifficultyLabel(themeId, difficultyLevel)} · {startingHope} Hope ·{' '}
              {selectedStrategy.name}
              {upscaleZeroHope ? ' · Upscale on' : ''}
            </span>
          </>
        }
        actions={
          <div className="mode-primary-actions is-opening__toolbar-actions">
            <button
              type="button"
              className="randomize-button"
              disabled={!canRandomizeAll}
              onClick={() => {
                try {
                  const next = randomizeISOpening({
                    operators,
                    themeId,
                    startingHope,
                    difficultyLevel,
                    strategy,
                    upscaleZeroHope,
                    alterExclusivity,
                    keptSquadId: keptSquad ? squad.id : undefined,
                    keptVoucherSetId: keptVouchers ? voucherSetId : undefined,
                    voucherClasses: voucherChoices.filter((c) => c !== ''),
                    fixedOperatorIds: keptOperatorIds,
                  })
                  setSquadId(next.squadId)
                  setVoucherSetId(next.voucherSetId)
                  showResult(next.result, next.squadId, next.voucherSetId)
                } catch (error) {
                  reportError(error)
                }
              }}
            >
              Randomize All
            </button>
            <SquadShareButton
              result={
                generatedAt && current.every(Boolean)
                  ? {
                      mode: 'IS Opening',
                      generatedAt,
                      members: current,
                      opening: {
                        theme: `IS${theme.number}: ${theme.name}`,
                        squad: squad.name,
                        squadIconUrl: isSquadArtUrl(squad),
                        voucherSet: theme.voucherSets.find((set) => set.id === voucherSetId)!.name,
                        voucherSetIconUrl: isVoucherSetArtUrl(voucherSetId),
                        startingHope,
                      },
                    }
                  : null
              }
            />
          </div>
        }
        secondaryActions={
          <ClearSquadButton
            label="Clear opening"
            disabled={
              !current.some(Boolean) &&
              randomVouchers &&
              !(randomVouchers && voucherChoices.some(Boolean)) &&
              squad.id === leader.id &&
              !keptSquad
            }
            onClick={() => {
              clearOpening()
              onMessage('Opening cleared.')
            }}
          />
        }
        submenu={
          <>
            <div className="is-opening__submenu">
              <div className="is-opening__hope-summary" role="group" aria-label="Opening Hope">
                <div className="is-opening__hope-total">
                  <img className="is-opening__hope-icon" src={hopeIcon} alt="" />
                  <div aria-live="polite">
                    <strong>Hope: {budget - spent}</strong>
                    {squad.hopeBonus > 0 && <small>Includes +{squad.hopeBonus} from squad</small>}
                  </div>
                </div>
                <div className="is-opening__hope-control" role="group" aria-label="Starting Hope">
                  <span>Starting Hope</span>
                  <div className="is-opening__hope-stepper">
                    <button
                      className="secondary-button"
                      type="button"
                      aria-label="Decrease starting Hope"
                      disabled={startingHope <= 4}
                      onClick={() => changeBudget(startingHope - 1, difficultyLevel)}
                    >
                      −
                    </button>
                    <input
                      type="number"
                      aria-label="Starting Hope value"
                      min={4}
                      max={12}
                      step={1}
                      value={hopeInput}
                      onChange={(event) => {
                        setHopeInput(event.target.value)
                        const hope = event.target.valueAsNumber
                        if (Number.isInteger(hope) && hope >= 4 && hope <= 12)
                          changeBudget(hope, difficultyLevel)
                      }}
                      onBlur={() => setHopeInput(String(startingHope))}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') event.currentTarget.blur()
                      }}
                    />
                    <button
                      className="secondary-button"
                      type="button"
                      aria-label="Increase starting Hope"
                      disabled={startingHope >= 12}
                      onClick={() => changeBudget(startingHope + 1, difficultyLevel)}
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
              <div
                className="is-opening__generation-options"
                role="group"
                aria-label="Generation options"
              >
                <div className="is-opening__strategy-control">
                  <label className="field is-opening__strategy">
                    <span>Strategy</span>
                    <select
                      value={strategy}
                      onChange={(event) => setStrategy(event.target.value as ISOpeningStrategy)}
                    >
                      {IS_OPENING_STRATEGIES.map((value) => (
                        <option key={value.id} value={value.id}>
                          {value.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <span className="is-opening__strategy-help">
                    <button
                      type="button"
                      aria-label={`About ${selectedStrategy.name}`}
                      aria-describedby={strategyHelpId}
                    >
                      ?
                    </button>
                    <span
                      id={strategyHelpId}
                      role="tooltip"
                      className="is-opening__strategy-tooltip"
                    >
                      <strong>{selectedStrategy.name}</strong>
                      <span>{strategyDescriptions[strategy]}</span>
                    </span>
                  </span>
                </div>
                <label className="is-opening__upscale">
                  <input
                    type="checkbox"
                    checked={upscaleZeroHope}
                    onChange={(event) => setUpscaleZeroHope(event.target.checked)}
                  />
                  <span>Upscale 0 Hope options</span>
                </label>
              </div>
            </div>
          </>
        }
      >
        <div className="preset-toolbar is-opening__toolbar">
          <span className="preset-toolbar-label">Theme</span>
          <div className="preset-select is-opening__theme">
            <EventSelectorDropdown
              label="Theme"
              showLabel={false}
              value={themeId}
              options={themes.map((value) => ({
                id: value.id,
                name: `IS${value.number}: ${value.name}`,
                representative: null,
                imageUrl: isThemeAvatarUrl(value),
                imageKind: 'avatar',
              }))}
              onChange={(id) => {
                const next = themes.find((value) => value.id === id)!
                clearOpening()
                setThemeId(next.id)
                setSquadId(
                  next.squads.find((value) => value.name === 'Leader Squad')?.id ??
                    next.squads[0].id,
                )
                setVoucherSetId(IS_RANDOM_VOUCHER_SET_ID)
                setVoucherChoices(['', '', ''])
                setDifficultyLevel(0)
                setKeptSquad(false)
                setKeptVouchers(false)
                setPicker(null)
                return true
              }}
            />
          </div>
          <label className="field is-opening__difficulty">
            <span className="mode-toolbar-secondary-label">Difficulty</span>
            <select
              aria-label="Difficulty Level"
              value={difficultyLevel}
              onChange={(event) => {
                changeBudget(startingHope, Number(event.target.value))
              }}
            >
              {isOpeningDifficultyLevels(themeId).map((level) => (
                <option key={level} value={level}>
                  {isOpeningDifficultyLabel(themeId, level)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </DispatchSetupPanel>

      <div className="is-opening__columns">
        <div className="is-opening__squad" role="group" aria-label="Squad setup">
          <EventSelectorDropdown
            label="Squad"
            value={squad.id}
            groups={['Class Squads', 'Non-Class Squads']}
            options={[...theme.squads]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((value) => ({
                id: value.id,
                name: value.name,
                representative: null,
                imageUrl: isSquadArtUrl(value),
                group: value.classes.length ? 'Class Squads' : 'Non-Class Squads',
              }))}
            onChange={(id) => {
              return chooseSquad(id, true)
            }}
          />
          <div className="is-opening__squad-details">
            <div className="is-opening__squad-art">
              <GameArt key={squad.id} src={isSquadArtUrl(squad)} alt={squad.name} />
            </div>
            <p
              ref={squadDescription.viewportRef}
              className="is-opening__squad-description"
              tabIndex={0}
            >
              <span ref={squadDescription.textRef}>{squad.description}</span>
            </p>
          </div>
          <div className="draft-operator-actions is-opening__choice-actions is-opening__control-box">
            <KeepButton
              label="squad"
              kept={keptSquad}
              onClick={() => setKeptSquad((value) => !value)}
            />
            <button
              className="draft-operator-action draft-operator-action--pick"
              type="button"
              aria-label="Reroll squad"
              disabled={!ready || keptSquad}
              onClick={() => {
                const candidates = theme.squads.filter(
                  (s) =>
                    s.id !== squad.id &&
                    isOpeningSelectionCosts(
                      current,
                      theme,
                      s,
                      voucherSetId,
                      difficultyLevel,
                    ).reduce((sum, cost) => sum + cost, 0) <=
                      startingHope + s.hopeBonus,
                )
                if (candidates.length) chooseSquad(randomChoice(candidates).id)
                else onError('No other squad fits the kept operators and Hope.')
              }}
            >
              Reroll
            </button>
          </div>
        </div>
        <div className="is-opening__recruitment">
          <div className="is-opening__voucher-toolbar">
            <div className="is-opening__voucher-picker">
              <EventSelectorDropdown
                label="Voucher set"
                value={voucherSetId}
                options={theme.voucherSets.map((set) => ({
                  id: set.id,
                  name: set.name,
                  representative: null,
                  imageUrl: isVoucherSetArtUrl(set.id),
                }))}
                onChange={chooseVouchers}
              />
            </div>
            <div className="draft-operator-actions is-opening__choice-actions">
              <KeepButton
                label="voucher set"
                kept={keptVouchers}
                onClick={() => setKeptVouchers((value) => !value)}
              />
              <button
                className="draft-operator-action draft-operator-action--pick"
                type="button"
                aria-label="Reroll voucher set"
                disabled={!ready || keptVouchers}
                onClick={() => {
                  const candidates = theme.voucherSets.filter(
                    (set) =>
                      set.id !== voucherSetId &&
                      set.id !== IS_RANDOM_VOUCHER_SET_ID &&
                      current.every(
                        (op, i) =>
                          !op ||
                          !keptSlots[i] ||
                          matchesISVoucher(op, IS_VOUCHER_CLASSES[set.id][i]),
                      ),
                  )
                  if (candidates.length) chooseVouchers(randomChoice(candidates).id)
                  else onError('No other voucher set matches the kept operators.')
                }}
              >
                Reroll
              </button>
            </div>
          </div>
          <div className="is-opening__recruitment-details">
            <div
              className="squad-grid is-opening__operators"
              aria-label="Opening operators"
              aria-live="polite"
            >
              {Array.from({ length: 3 }, (_, index) => {
                const op = current[index]
                const operatorClass = classes[index] || undefined
                const actions = (
                  <div className="draft-operator-actions is-opening__card-actions">
                    {op && (
                      <>
                        <button
                          className="draft-operator-action draft-operator-action--pick"
                          type="button"
                          aria-label={`Reroll operator ${index + 1}`}
                          disabled={!ready || keptSlots[index]}
                          onClick={() => rerollOperator(index)}
                        >
                          Reroll
                        </button>
                        <KeepButton
                          label={`operator ${index + 1}`}
                          kept={keptSlots[index]}
                          onClick={() =>
                            setKeptSlots((values) =>
                              values.map((value, i) => (i === index ? !value : value)),
                            )
                          }
                        />
                      </>
                    )}
                    {op ? (
                      <button
                        className="draft-operator-action danger-button"
                        type="button"
                        aria-label={`Clear operator for slot ${index + 1}`}
                        disabled={keptSlots[index]}
                        onClick={() => clearOperator(index)}
                      >
                        Clear
                      </button>
                    ) : (
                      operatorClass && (
                        <button
                          className="draft-operator-action"
                          type="button"
                          aria-label={`Pick operator for slot ${index + 1}`}
                          disabled={!ready || keptSlots[index]}
                          onClick={() => setPicker({ kind: 'operator', slot: index })}
                        >
                          Pick
                        </button>
                      )
                    )}
                    {randomVouchers && !op && (
                      <button
                        className={`draft-operator-action ${operatorClass ? 'danger-button' : 'is-opening__voucher-action'}`}
                        type="button"
                        aria-label={`${operatorClass ? 'Clear voucher' : 'Voucher'} for slot ${index + 1}`}
                        disabled={keptSlots[index]}
                        onClick={() =>
                          operatorClass
                            ? clearOperator(index, true)
                            : setPicker({ kind: 'class', slot: index })
                        }
                      >
                        {operatorClass ? 'Clear' : 'Voucher'}
                      </button>
                    )}
                  </div>
                )
                return (
                  <div className="squad-slot" key={index}>
                    {op ? (
                      <OperatorCard
                        operator={op}
                        showPersonalProgression={!isISTemporaryOperator(op)}
                        animationKey={revision}
                        overlay={actions}
                        topRightAdornment={
                          <span className="draft-operator-economy-cluster is-opening__card-badges">
                            {keptSlots[index] && (
                              <span
                                className="draft-operator-price draft-operator-price--neutral"
                                title="Kept"
                              >
                                <img className="is-opening__padlock" src={lockIcon} alt="Kept" />
                              </span>
                            )}
                            <span
                              className={`draft-operator-price draft-operator-price--${costs[index] ? 'cost' : 'neutral'}`}
                              aria-label={`${costs[index]} Hope`}
                              title={`${costs[index]} Hope`}
                            >
                              {costs[index]}
                            </span>
                          </span>
                        }
                      />
                    ) : (
                      <div
                        className="slot-config-card standard-slot-action-card is-opening__voucher-card operator-card operator-card--portrait operator-card--framed"
                        tabIndex={0}
                        aria-label={`Slot ${index + 1}: ${operatorClass ?? 'Choose voucher'}`}
                      >
                        <div className="is-opening__voucher-image">
                          <GameArt
                            key={`${themeId}:${operatorClass}`}
                            src={isVoucherArtUrl(themeId, operatorClass)}
                            alt={`${operatorClass ?? 'Recruitment'} voucher`}
                          />
                        </div>
                        {operatorClass ? (
                          <ClassIcon
                            operatorClass={operatorClass}
                            className="operator-card__class-icon"
                          />
                        ) : (
                          <span className="operator-card__class-icon">{index + 1}</span>
                        )}
                        <div className="operator-card__caption">
                          <div className="operator-card__name-viewport">
                            <strong>
                              <span className="operator-card__name-text">
                                {operatorClass ?? 'Choose voucher'}
                              </span>
                            </strong>
                          </div>
                        </div>
                        <div className="standard-slot-actions-overlay">{actions}</div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
          <div className="is-opening__squad-actions is-opening__control-box">
            <button
              className="randomize-button"
              type="button"
              disabled={!canRandomize}
              onClick={randomizeOperators}
            >
              Randomize
            </button>
          </div>
        </div>
      </div>
      {picker && (
        <div
          className="slot-editor-backdrop"
          role="presentation"
          onMouseDown={() => setPicker(null)}
        >
          <div
            className="slot-editor garrison-operator-picker"
            role="dialog"
            aria-modal="true"
            aria-labelledby="is-opening-picker-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="slot-editor-heading">
              <div>
                <p className="eyebrow">
                  SLOT {picker.slot + 1} · {classes[picker.slot] || 'RECRUITMENT'}
                </p>
                <h3 id="is-opening-picker-title">
                  {picker.kind === 'class' ? 'Select Class Voucher' : 'Add Operator'}
                </h3>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Close operator picker"
                onClick={() => setPicker(null)}
              >
                ×
              </button>
            </div>
            {picker.kind === 'class' ? (
              <div className="slot-editor-section is-opening__class-picker">
                {operatorClasses.map((value) => (
                  <ClassPickerOption
                    className="operator-selector-option is-opening__class-option"
                    key={value}
                    operatorClass={value}
                    aria-label={value}
                    type="button"
                    onClick={() => {
                      setVoucherChoices((values) =>
                        values.map((c, i) => (i === picker.slot ? value : c)),
                      )
                      setSelected(current.map((op, i) => (i === picker.slot ? null : op)))
                      setKeptSlots((slots) =>
                        slots.map((value, i) => (i === picker.slot ? false : value)),
                      )
                      setPicker(null)
                      onError(null)
                    }}
                  />
                ))}
              </div>
            ) : (
              <div className="slot-editor-section garrison-operator-picker-search">
                <OperatorSelector
                  allowShowAll
                  options={operatorOptions}
                  valueKey={null}
                  includeInternalId={false}
                  placeholder="Search eligible operators..."
                  onSelect={(option) => {
                    if (!option || option.disabled) return
                    selectOperator(option.operator, picker.slot, true)
                    setPicker(null)
                  }}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
