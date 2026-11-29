import type { Operator } from '../../shared/operator'
import { useOperatorAppearanceAvatar } from './operatorAppearance'
import useArtworkVisibility from './useArtworkVisibility'

export default function CompactOperatorAvatar({
  operator,
}: {
  operator: Operator
}): React.JSX.Element {
  const { ref, ready } = useArtworkVisibility<HTMLSpanElement>()
  const { imageUrl } = useOperatorAppearanceAvatar(operator, undefined, ready)

  return (
    <span
      ref={ref}
      className="release-representative draft-history__operator-icon"
      data-rarity={operator.rarity}
      title={`${operator.name} — ${operator.rarity}★`}
      aria-label={`${operator.name}, ${operator.rarity} star`}
    >
      {imageUrl ? (
        <img src={imageUrl} alt="" draggable={false} />
      ) : (
        <span aria-hidden="true">{operator.name.slice(0, 1)}</span>
      )}
    </span>
  )
}
