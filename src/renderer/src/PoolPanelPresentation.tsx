import { promotionAvatarId } from '../../shared/portraits'
import useTouchCardActions from './useTouchCardActions'
import { useEffect, useState } from 'react'
import { operatorClasses, type Operator } from '../../shared/operator'
import { releaseGroupLabel } from '../../shared/releaseBounds'
import type { ImportedArknightsAccount } from '../../shared/arknightsAccount'
import { importedAccountOperatorState } from '../../shared/arknightsAccountReconciliation'
import { resolveAppearanceChoice } from './operatorAppearance'
import MiniOperatorCard from './MiniOperatorCard'
import OperatorEliteLevel, { UnownedOperatorIndicator } from './OperatorEliteLevel'
import useArtworkVisibility from './useArtworkVisibility'

function PoolAvatar({ operator, choice, randomSeed, accountAppearance, metadataRegion }) {
  const { ref, ready } = useArtworkVisibility<HTMLImageElement | HTMLSpanElement>()
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const resolved = resolveAppearanceChoice(
    operator,
    choice,
    randomSeed,
    accountAppearance,
    metadataRegion,
  )
  useEffect(() => {
    if (!ready) return
    let active = true
    setImageUrl(null)
    let request
    if (resolved.startsWith('skin:')) {
      const skinId = resolved.slice(5)
      const skin = operator.skins?.find((candidate) => candidate.id === skinId)
      request =
        skin?.isDefault && skin.avatarId
          ? window.desktop.getOperatorAvatarAsset(skin.avatarId)
          : window.desktop.getOperatorSkinAvatar(operator.id, skinId)
    } else {
      const promotionArt = resolved === 'e2' ? 'e2' : 'e1'
      const avatarId = promotionAvatarId(operator, promotionArt)
      request = avatarId
        ? window.desktop.getOperatorAvatarAsset(avatarId)
        : window.desktop.getOperatorPromotionAvatar(operator.id, promotionArt)
    }
    void request
      .then((next) => {
        if (active) setImageUrl(next)
      })
      .catch(() => {
        if (active) setImageUrl(null)
      })
    return () => {
      active = false
    }
  }, [operator, resolved, ready])
  return imageUrl ? (
    <img ref={ref} className="pool-avatar" src={imageUrl} alt="" draggable={false} />
  ) : (
    <span ref={ref} className="pool-avatar pool-avatar--fallback" aria-hidden="true">
      {operator.name.slice(0, 1)}
    </span>
  )
}
function acquisitionLabel(operator) {
  switch (operator.acquisition.family) {
    case 'limited':
      return 'Limited'
    case 'standard':
      return 'Standard'
    case 'welfare':
      return 'Welfare'
    default:
      return 'Unknown'
  }
}
function mainFactionLabel(operator, dataset) {
  const chain = operator.faction.primary ?? (operator.faction.main ? [operator.faction.main] : [])
  const labels = chain.map((id) => dataset.factionLabels[id] ?? id)
  if (labels.length === 0) return 'Unaffiliated'
  if (labels.length === 1) return labels[0]
  return `${labels[0]} (${labels.at(-1)})`
}
function accountStateLabel(operator, importedAccount: ImportedArknightsAccount | null | undefined) {
  if (!importedAccount) return 'Not Owned'
  const state = importedAccountOperatorState(importedAccount, operator.id)
  return state ? `E${state.elite}` : 'Not Owned'
}
function groupLabel(
  operator,
  groupBy,
  dataset,
  constraints,
  importedAccount: ImportedArknightsAccount | null | undefined = null,
) {
  switch (groupBy) {
    case 'class':
      return dataset.classLabels?.[operator.class] ?? operator.class
    case 'rarity':
      return `${operator.rarity}★`
    case 'releaseYear': {
      const year = operator.release[constraints.release.server].yearGroup
      return year === null ? 'Unknown release group' : releaseGroupLabel(year)
    }
    case 'mainFaction':
      return mainFactionLabel(operator, dataset)
    case 'acquisition':
      return acquisitionLabel(operator)
    case 'accountState':
      return accountStateLabel(operator, importedAccount)
    case 'none':
      return 'All operators'
  }
}
export function compareDefaultOperators(
  left: Operator,
  right: Operator,
  importedAccount: ImportedArknightsAccount | null = null,
): number {
  if (importedAccount) {
    const leftProgress = importedAccountOperatorState(importedAccount, left.id)
    const rightProgress = importedAccountOperatorState(importedAccount, right.id)
    const eliteDifference = (rightProgress?.elite ?? -1) - (leftProgress?.elite ?? -1)
    if (eliteDifference !== 0) return eliteDifference
    const levelDifference = (rightProgress?.level ?? 0) - (leftProgress?.level ?? 0)
    if (levelDifference !== 0) return levelDifference
  }
  if (left.rarity !== right.rarity) return right.rarity - left.rarity
  const classDifference = operatorClasses.indexOf(left.class) - operatorClasses.indexOf(right.class)
  if (classDifference !== 0) return classDifference
  return left.name.localeCompare(right.name)
}
function comparePoolOperators(
  left,
  right,
  sort,
  constraints,
  importedAccount: ImportedArknightsAccount | null = null,
) {
  if (sort === 'default') return compareDefaultOperators(left, right, importedAccount)
  if (sort === 'alphabetical') return left.name.localeCompare(right.name)
  if (sort === 'releaseDate') {
    const leftDate = left.release[constraints.release.server].date
    const rightDate = right.release[constraints.release.server].date
    if (leftDate && rightDate && leftDate !== rightDate) return leftDate.localeCompare(rightDate)
    if (leftDate && !rightDate) return -1
    if (!leftDate && rightDate) return 1
  }
  return compareDefaultOperators(left, right)
}
function groupOrderValue(label, operators, groupBy, constraints) {
  if (groupBy === 'class') return operatorClasses.indexOf(operators[0]?.class)
  if (groupBy === 'rarity') return operators[0]?.rarity ?? 0
  if (groupBy === 'releaseYear') {
    return operators[0]?.release[constraints.release.server].yearGroup ?? Number.MAX_SAFE_INTEGER
  }
  if (groupBy === 'accountState') {
    return { E0: 0, E1: 1, E2: 2, 'Not Owned': 3 }[label] ?? Number.MAX_SAFE_INTEGER
  }
  return label.toLocaleLowerCase()
}
function comparePoolGroups(leftEntry, rightEntry, groupBy, constraints, direction) {
  const [leftLabel, leftOperators] = leftEntry
  const [rightLabel, rightOperators] = rightEntry
  const left = groupOrderValue(leftLabel, leftOperators, groupBy, constraints)
  const right = groupOrderValue(rightLabel, rightOperators, groupBy, constraints)
  const comparison =
    typeof left === 'number' && typeof right === 'number'
      ? left - right
      : String(left).localeCompare(String(right), void 0, { numeric: true })
  return direction === 'asc' ? comparison : -comparison
}
function collapseAllPoolGroups(groups) {
  return new Set<string>(groups.map(([label]) => label))
}
function expandAllPoolGroups() {
  return new Set<string>()
}
function OperatorEntry({
  operator,
  included,
  appearanceChoice,
  appearanceRandomSeed,
  accountAppearance,
  importedAccount,
  showAccountProgression,
  metadataRegion,
  appearanceName,
  onToggle,
  onAppearance,
}) {
  const { ref: entryRef, handlers: touchActions } = useTouchCardActions<HTMLDivElement>()

  const stateLabel = included ? 'Included' : 'Excluded'
  const progression =
    showAccountProgression && importedAccount
      ? importedAccountOperatorState(importedAccount, operator.id)
      : null
  const commonProps = {
    type: 'button' as const,
    'aria-pressed': included,
    'aria-label': `${operator.name}, ${stateLabel}`,
    title: `${operator.name} — ${stateLabel}`,
    onClick: onToggle,
    'data-rarity': operator.rarity,
  }
  const avatar = (
    <PoolAvatar
      operator={operator}
      choice={appearanceChoice}
      randomSeed={appearanceRandomSeed}
      accountAppearance={accountAppearance}
      metadataRegion={metadataRegion}
    />
  )
  return (
    <div ref={entryRef} className="pool-entry-shell pool-entry-shell--imageGrid" {...touchActions}>
      <button
        {...commonProps}
        className={`pool-entry pool-entry--image mini-operator-card-host${included ? '' : ' is-excluded'}`}
      >
        <MiniOperatorCard operator={operator} artwork={avatar} />
        {showAccountProgression && importedAccount && (
          <span className={`operator-card__account-progression${progression ? '' : ' is-unowned'}`}>
            {progression ? (
              <OperatorEliteLevel elite={progression.elite} level={progression.level} />
            ) : (
              <UnownedOperatorIndicator iconOnly />
            )}
          </span>
        )}
      </button>
      <div className="pool-card-actions">
        <button
          type="button"
          className="draft-operator-action draft-operator-action--pick"
          onClick={onToggle}
          aria-label={`Toggle ${operator.name}`}
          aria-pressed={included}
        >
          Toggle
        </button>
        <button
          type="button"
          className="pool-outfits-button draft-operator-action"
          onClick={onAppearance}
          aria-label={`Choose artwork for ${operator.name}`}
          title={`${operator.name} artwork: ${appearanceName}`}
        >
          Outfits
        </button>
      </div>
    </div>
  )
}

export {
  accountStateLabel,
  collapseAllPoolGroups,
  comparePoolGroups,
  comparePoolOperators,
  expandAllPoolGroups,
  OperatorEntry,
  groupLabel,
}
