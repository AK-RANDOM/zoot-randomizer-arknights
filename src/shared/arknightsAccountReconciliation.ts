import type {
  ImportedArknightsAccount,
  ImportedOperatorFormProgress,
  ImportedOperatorProgress,
} from './arknightsAccount'
import type { OperatorDataset } from './operator'

export type ReconciledArknightsSkinAppearance = 'default' | `skin:${string}`

export interface ReconciledArknightsSkinIdentity {
  skinId: string
  operatorId: string
  appearance: ReconciledArknightsSkinAppearance
}

export interface ImportedAccountOperatorState {
  operatorId: string
  level: number
  elite: 0 | 1 | 2
  equippedSkinId?: string
  source: 'operator' | 'form'
}

function sortedUnique(values: Iterable<string>): string[] {
  return [...new Set(values)].sort()
}

export function importedAccountOwnedOperatorIds(snapshot: ImportedArknightsAccount): string[] {
  const ids: string[] = []
  for (const progress of snapshot.operators) {
    ids.push(progress.operatorId)
    for (const form of progress.forms ?? []) ids.push(form.formId)
  }
  return sortedUnique(ids)
}

function stateFromOperator(progress: ImportedOperatorProgress): ImportedAccountOperatorState {
  return {
    operatorId: progress.operatorId,
    level: progress.level,
    elite: progress.elite,
    equippedSkinId: progress.equippedSkinId,
    source: 'operator',
  }
}

function stateFromForm(form: ImportedOperatorFormProgress): ImportedAccountOperatorState {
  return {
    operatorId: form.formId,
    level: form.level,
    elite: form.elite,
    equippedSkinId: form.equippedSkinId,
    source: 'form',
  }
}

export function importedAccountOperatorState(
  snapshot: ImportedArknightsAccount,
  operatorId: string,
): ImportedAccountOperatorState | null {
  for (const progress of snapshot.operators) {
    const matchingForm = progress.forms?.find((form) => form.formId === operatorId)
    if (matchingForm) return stateFromForm(matchingForm)
    if (progress.operatorId === operatorId) return stateFromOperator(progress)
  }
  return null
}

export function importedAccountEquippedSkinId(
  snapshot: ImportedArknightsAccount,
  operatorId: string,
): string | null {
  return importedAccountOperatorState(snapshot, operatorId)?.equippedSkinId ?? null
}

export function importedAccountOwnsSkin(
  snapshot: ImportedArknightsAccount,
  skinId: string,
): boolean {
  return snapshot.ownedSkinIds.includes(skinId)
}

function buildSkinIdentityIndex(
  dataset: OperatorDataset,
): ReadonlyMap<string, ReconciledArknightsSkinIdentity> {
  const identities = new Map<string, ReconciledArknightsSkinIdentity>()

  for (const operator of dataset.operators) {
    for (const art of operator.defaultArts ?? []) {
      if (!identities.has(art.id)) {
        identities.set(art.id, {
          skinId: art.id,
          operatorId: operator.id,
          appearance: 'default',
        })
      }
    }
    for (const skin of operator.skins ?? []) {
      if (!identities.has(skin.id)) {
        identities.set(skin.id, {
          skinId: skin.id,
          operatorId: operator.id,
          appearance: skin.isDefault ? 'default' : `skin:${skin.id}`,
        })
      }
    }
  }

  return identities
}

export function resolveArknightsSkinIdentity(
  dataset: OperatorDataset,
  skinId: string,
): ReconciledArknightsSkinIdentity | null {
  return buildSkinIdentityIndex(dataset).get(skinId) ?? null
}
