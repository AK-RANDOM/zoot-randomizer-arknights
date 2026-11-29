import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Operator } from '../../shared/operator'
import ClassIcon from './ClassIcon'
import { FactionIcon } from './FilterAssetIcon'
import { useOperatorAppearanceAvatar, useOperatorAppearanceImage } from './operatorAppearance'
import useCompactDispatchViewport from './useCompactDispatchViewport'
import { useImportedArknightsAccount } from './arknightsAccountState'
import { importedAccountOperatorState } from '../../shared/arknightsAccountReconciliation'
import { loadOperatorPreferences } from './operatorPreferencesStorage'
import MiniOperatorCard from './MiniOperatorCard'
import useWrappedOperatorName from './useWrappedOperatorName'
import OperatorEliteLevel, { UnownedOperatorIndicator } from './OperatorEliteLevel'
import './OperatorCard.css'

export interface OperatorCardInteractionLine {
  id: string
  label: string
  modifier: string
}

export interface OperatorCardInteractionDetails {
  baselineCost: number
  minimumCost: number
  maximumCost: number
  currentCost?: number
  interactions: readonly OperatorCardInteractionLine[]
}

interface OperatorCardProps {
  responsiveCompact?: boolean
  operator: Operator
  interactionDetails?: OperatorCardInteractionDetails
  variant?: 'standard' | 'draft-compact'
  topRightAdornment?: ReactNode
  overlay?: ReactNode
  animationKey?: string | number
  replayOnRandomize?: boolean
  showPersonalProgression?: boolean
  scrollName?: boolean
}

export default function OperatorCard(props: OperatorCardProps): React.JSX.Element {
  const smallViewport = useCompactDispatchViewport()
  return props.responsiveCompact && smallViewport ? (
    <CompactOperatorCard {...props} />
  ) : (
    <PortraitOperatorCard {...props} />
  )
}

function CompactOperatorCard(props: OperatorCardProps): React.JSX.Element {
  const avatar = useOperatorAppearanceAvatar(props.operator)
  return (
    <OperatorCardBody
      {...props}
      compact
      artwork={{ ...avatar, usingPortrait: false, loading: avatar.imageUrl === null }}
    />
  )
}

function PortraitOperatorCard(props: OperatorCardProps): React.JSX.Element {
  const artwork = useOperatorAppearanceImage(props.operator)
  return <OperatorCardBody {...props} artwork={artwork} />
}

function OperatorCardBody({
  artwork,
  compact = false,
  operator,
  interactionDetails,
  variant = 'standard',
  topRightAdornment,
  overlay,
  animationKey = 0,
  replayOnRandomize = true,
  showPersonalProgression = true,
  scrollName = true,
}: OperatorCardProps & {
  artwork: ReturnType<typeof useOperatorAppearanceImage>
  compact?: boolean
}): React.JSX.Element {
  const { imageUrl, usingPortrait, loading, choice: artworkPreference } = artwork
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null)
  const importedAccount = useImportedArknightsAccount() ?? null
  const preferences = loadOperatorPreferences()
  const showAccountProgression =
    showPersonalProgression && preferences.showAccountProgression && importedAccount !== null
  const progression = showAccountProgression
    ? importedAccountOperatorState(importedAccount, operator.id)
    : null
  const progressionLabel = showAccountProgression
    ? progression
      ? `E${progression.elite} L${progression.level}`
      : 'Not Owned'
    : null
  const [randomizeReplayKey, setRandomizeReplayKey] = useState(0)
  const cardRef = useRef<HTMLElement | null>(null)
  const touchPointer = useRef(false)
  const [touchActionsOpen, setTouchActionsOpen] = useState(false)
  const interactionIndicatorRef = useRef<HTMLButtonElement | null>(null)
  const nameViewportRef = useRef<HTMLDivElement>(null)
  const nameTextRef = useRef<HTMLSpanElement>(null)
  useWrappedOperatorName(nameViewportRef, nameTextRef, operator.name, !compact)
  const [tooltipPosition, setTooltipPosition] = useState<{
    top?: number
    bottom?: number
    right: number
  } | null>(null)

  useEffect(() => {
    if (!touchActionsOpen) return
    const dismissOutsideCard = (event: PointerEvent): void => {
      if (event.target instanceof Node && !cardRef.current?.contains(event.target)) {
        setTouchActionsOpen(false)
      }
    }
    document.addEventListener('pointerdown', dismissOutsideCard)
    return () => document.removeEventListener('pointerdown', dismissOutsideCard)
  }, [touchActionsOpen])

  useEffect(() => {
    if (!replayOnRandomize) return
    const replayAnimation = (event: MouseEvent): void => {
      const target = event.target
      if (!(target instanceof Element)) return
      const button = target.closest('.squad-panel .randomize-button')
      const squadPanel = cardRef.current?.closest('.squad-panel')
      if (!button || !squadPanel || button.closest('.squad-panel') !== squadPanel) return
      setRandomizeReplayKey((current) => current + 1)
    }
    document.addEventListener('click', replayAnimation)
    return () => document.removeEventListener('click', replayAnimation)
  }, [replayOnRandomize])

  const hasInteractions = (interactionDetails?.interactions.length ?? 0) > 0
  const showInteractionTooltip = (): void => {
    const indicator = interactionIndicatorRef.current
    if (!indicator) return
    const rect = indicator.getBoundingClientRect()
    const tooltipWidth = Math.min(360, Math.max(0, window.innerWidth - 32))
    const maximumRight = Math.max(16, window.innerWidth - tooltipWidth - 16)
    const right = Math.min(Math.max(16, window.innerWidth - rect.right), maximumRight)
    if (rect.top > window.innerHeight / 2) {
      setTooltipPosition({ bottom: Math.max(16, window.innerHeight - rect.top + 6), right })
    } else {
      setTooltipPosition({ top: Math.max(16, rect.bottom + 6), right })
    }
  }

  const artworkImage =
    imageUrl && imageUrl !== failedImageUrl ? (
      <img
        key={`${operator.id}:${artworkPreference}:${usingPortrait ? 'portrait' : 'avatar'}:${animationKey}:${randomizeReplayKey}`}
        className={usingPortrait ? 'is-portrait' : 'is-avatar-fallback'}
        src={imageUrl}
        alt=""
        draggable={false}
        onError={() => setFailedImageUrl(imageUrl)}
      />
    ) : (
      <span className={compact ? undefined : 'operator-card__fallback'} aria-hidden="true">
        {operator.name.slice(0, 1)}
      </span>
    )
  const progressionBadge = progressionLabel && (
    <span className={`operator-card__account-progression${progression ? '' : ' is-unowned'}`}>
      {progression ? (
        <OperatorEliteLevel elite={progression.elite} level={progression.level} />
      ) : (
        <UnownedOperatorIndicator />
      )}
    </span>
  )

  return (
    <article
      ref={cardRef}
      className={`operator-card operator-card--portrait${variant === 'draft-compact' ? ' operator-card--draft-compact' : ''}${compact ? ' operator-card--mini mini-operator-card-host' : ''}${!compact ? ' operator-card--framed' : ''}`}
      data-rarity={operator.rarity}
      data-artwork={artworkPreference}
      data-artwork-loading={loading || undefined}
      data-touch-actions-open={touchActionsOpen || undefined}
      title={`${operator.name} — selected artwork`}
      onPointerDownCapture={
        overlay
          ? (event) => {
              touchPointer.current = event.pointerType === 'touch'
            }
          : undefined
      }
      onClickCapture={
        overlay
          ? (event) => {
              if (event.detail === 0 || !touchPointer.current || touchActionsOpen) return
              if (
                event.target instanceof Element &&
                event.target.closest('.operator-card__interaction-control')
              )
                return
              // A synthesized hover can target an action on the same tap that reveals it.
              event.preventDefault()
              event.stopPropagation()
              setTouchActionsOpen(true)
            }
          : undefined
      }
    >
      {compact ? (
        <MiniOperatorCard operator={operator} scrollName={scrollName} artwork={artworkImage} />
      ) : (
        <>
          <div className="operator-card__art">
            {operator.faction.main && (
              <FactionIcon id={operator.faction.main} className="operator-card__faction-logo" />
            )}
            {artworkImage}
          </div>
          <ClassIcon
            operatorClass={operator.class}
            variant={compact ? 'simple' : 'regular'}
            className="operator-card__class-icon"
          />
        </>
      )}

      {topRightAdornment && (
        <div className="operator-card__top-right-adornment">{topRightAdornment}</div>
      )}

      {hasInteractions && interactionDetails && (
        <>
          <div className="operator-card__interaction-control">
            <button
              ref={interactionIndicatorRef}
              type="button"
              className="operator-card__interaction-indicator"
              aria-label={`Interactions affecting ${operator.name}`}
              onMouseEnter={showInteractionTooltip}
              onMouseLeave={() => setTooltipPosition(null)}
              onFocus={showInteractionTooltip}
              onBlur={() => setTooltipPosition(null)}
            >
              ↔
            </button>
          </div>
          {tooltipPosition &&
            createPortal(
              <div
                className="operator-card__interaction-tooltip"
                role="tooltip"
                style={{
                  top: tooltipPosition.top,
                  bottom: tooltipPosition.bottom,
                  right: tooltipPosition.right,
                }}
              >
                <strong>{operator.name}</strong>
                <dl>
                  <div>
                    <dt>Baseline Cost</dt>
                    <dd>{interactionDetails.baselineCost}</dd>
                  </div>
                  <div>
                    <dt>Minimum Possible Cost</dt>
                    <dd>{interactionDetails.minimumCost}</dd>
                  </div>
                  <div>
                    <dt>Maximum Possible Cost</dt>
                    <dd>{interactionDetails.maximumCost}</dd>
                  </div>
                  {interactionDetails.currentCost !== undefined && (
                    <div>
                      <dt>Current Cost</dt>
                      <dd>{interactionDetails.currentCost}</dd>
                    </div>
                  )}
                </dl>
                <div className="operator-card__interaction-list">
                  <span>Interactions affecting this operator:</span>
                  <ul>
                    {interactionDetails.interactions.map((interaction) => (
                      <li key={interaction.id}>
                        <span>{interaction.label}</span>
                        <strong>{interaction.modifier}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>,
              document.body,
            )}
        </>
      )}

      {overlay && <div className="operator-card__overlay">{overlay}</div>}

      {compact ? (
        progressionBadge
      ) : (
        <div className="operator-card__caption">
          {progressionBadge}
          <span className="operator-card__rarity" aria-label={`${operator.rarity} star`}>
            {'★'.repeat(operator.rarity)}
          </span>
          <div ref={nameViewportRef} className="operator-card__name-viewport">
            <strong>
              <span ref={nameTextRef} className="operator-card__name-text">
                {operator.name}
              </span>
            </strong>
          </div>
        </div>
      )}
    </article>
  )
}
