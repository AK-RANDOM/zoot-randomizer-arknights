import {
  numericConstraintIsDefault,
  resolveNumericConstraint,
  type RandomizerConstraints,
  type NumericConstraint,
} from '../../shared/constraints'

export function squadBoundsAreSimple(constraints: RandomizerConstraints): boolean {
  return (
    [constraints.rarity, constraints.class].every((bounds) =>
      Object.values(bounds).every((value) => {
        const { min, max } = resolveNumericConstraint(value)
        return min === 0 && (max === 0 || max === 12)
      }),
    ) && Object.values(constraints.rarityGroups).every(numericConstraintIsDefault)
  )
}

export function toSimpleSquadBounds(constraints: RandomizerConstraints): RandomizerConstraints {
  const exclusions = <K extends string | number>(
    bounds: Partial<Record<K, { min: number; max: number }>>,
  ) =>
    Object.fromEntries(
      Object.entries(bounds)
        .filter(
          ([, value]) => resolveNumericConstraint(value as NumericConstraint | undefined).max === 0,
        )
        .map(([key]) => [key, { min: 0, max: 0 }]),
    )
  return {
    ...constraints,
    rarity: exclusions(constraints.rarity),
    class: exclusions(constraints.class),
    rarityGroups: {},
  }
}
