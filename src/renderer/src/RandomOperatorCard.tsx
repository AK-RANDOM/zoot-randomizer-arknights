import useTouchCardActions from './useTouchCardActions'
import type { CSSProperties } from 'react'
import type { OperatorRarity } from '../../shared/operator'
import type { SlotConstraint } from '../../shared/constraints'
import './RandomOperatorCard.css'
import { slotConstraintGradient } from './SlotConstraintFrame'
import useOverflowScroll from './useOverflowScroll'
import useCompactDispatchViewport from './useCompactDispatchViewport'

function constrainedCardStyle(rarities: readonly OperatorRarity[]): CSSProperties {
  return { '--slot-rarity-strip': slotConstraintGradient(rarities, 90) } as CSSProperties
}

function RandomOperatorCardContent(): React.JSX.Element {
  const compact = useCompactDispatchViewport()
  const label = compact ? 'Random Op.' : 'Random Operator'
  const { viewportRef, textRef } = useOverflowScroll<HTMLDivElement>(label)
  return (
    <>
      <div className="random-operator-card__art" aria-hidden="true" />
      <div className="operator-card__caption random-operator-card__caption">
        <div ref={viewportRef} className="operator-card__name-viewport">
          <strong>
            <span ref={textRef} className="operator-card__name-text">
              {label}
            </span>
          </strong>
        </div>
      </div>
    </>
  )
}

export default function RandomOperatorCard({
  slot,
  constraint,
  constrained,
  onModify,
  onReset,
}: {
  slot: number
  constraint: SlotConstraint
  constrained: boolean
  onModify: () => void
  onReset: () => void
}): React.JSX.Element {
  const { ref: cardRef, handlers: touchActions } = useTouchCardActions<HTMLDivElement>()

  return (
    <div
      ref={cardRef}
      className={`slot-config-card standard-slot-action-card random-operator-card${constrained ? ' is-constrained' : ''}`}
      style={constrained ? constrainedCardStyle(constraint.rarities) : undefined}
      aria-label={`Squad slot ${slot} constraint`}
      {...touchActions}
    >
      <span className="slot-config-number">{slot}</span>
      <RandomOperatorCardContent />
      <div className="standard-slot-actions-overlay" aria-label={`Actions for squad slot ${slot}`}>
        <div className="draft-operator-actions">
          <button
            type="button"
            className="draft-operator-action draft-operator-action--pick"
            aria-label={`Modify squad slot ${slot}`}
            onClick={onModify}
          >
            Modify
          </button>
          {constrained && (
            <button
              type="button"
              className="draft-operator-action draft-operator-action--hold-cost"
              onClick={onReset}
            >
              Reset
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
