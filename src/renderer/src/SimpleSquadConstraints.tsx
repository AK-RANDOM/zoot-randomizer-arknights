import { operatorClasses, operatorRarities, type OperatorClass } from '../../shared/operator'
import {
  resolveNumericConstraint,
  type NumericConstraint,
  type RandomizerConstraints,
} from '../../shared/constraints'
import ClassIcon from './ClassIcon'

export default function SimpleSquadConstraints({
  constraints,
  classLabels,
  disabled,
  onSave,
}: {
  constraints: RandomizerConstraints
  classLabels?: Partial<Record<OperatorClass, string>>
  disabled: boolean
  onSave: <K extends 'rarity' | 'class'>(
    field: K,
    key: keyof RandomizerConstraints[K],
    label: string,
    next: NumericConstraint,
  ) => void
}): React.JSX.Element {
  return (
    <div className="squad-simple-constraints">
      <fieldset className="constraint-group">
        <legend>Allowed rarities</legend>
        <div className="squad-simple-rarities">
          {[...operatorRarities].reverse().map((rarity) => (
            <label key={rarity} className="squad-simple-choice">
              <input
                type="checkbox"
                aria-label={`${rarity}★ operators`}
                disabled={disabled}
                checked={resolveNumericConstraint(constraints.rarity[rarity]).max > 0}
                onChange={(event) =>
                  onSave('rarity', rarity, `${rarity}★`, {
                    min: 0,
                    max: event.target.checked ? 12 : 0,
                  })
                }
              />
              <span className="bound-rarity-stars" style={{ color: `var(--rarity-${rarity})` }}>
                {'★'.repeat(rarity)}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="constraint-group">
        <legend>Allowed classes</legend>
        <div className="squad-simple-classes">
          {operatorClasses.map((operatorClass) => {
            const label = classLabels?.[operatorClass] ?? operatorClass
            return (
              <label key={operatorClass} className="squad-simple-choice">
                <input
                  type="checkbox"
                  aria-label={label}
                  disabled={disabled}
                  checked={resolveNumericConstraint(constraints.class[operatorClass]).max > 0}
                  onChange={(event) =>
                    onSave('class', operatorClass, label, {
                      min: 0,
                      max: event.target.checked ? 12 : 0,
                    })
                  }
                />
                <ClassIcon operatorClass={operatorClass} />
                <span>{label}</span>
              </label>
            )
          })}
        </div>
      </fieldset>
    </div>
  )
}
