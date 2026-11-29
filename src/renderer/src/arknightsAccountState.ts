import { useEffect, useState } from 'react'
import {
  ARKNIGHTS_ACCOUNT_STORAGE_KEY,
  type ImportedArknightsAccount,
} from '../../shared/arknightsAccount'

let cachedSnapshot: ImportedArknightsAccount | null | undefined
let loadingSnapshot: Promise<ImportedArknightsAccount | null> | null = null
let revision = 0
let stopStorageListener: (() => void) | undefined
const listeners = new Set<() => void>()

function publishSnapshot(snapshot: ImportedArknightsAccount | null): void {
  if (snapshot === cachedSnapshot) return
  cachedSnapshot = snapshot
  for (const listener of listeners) listener()
}

async function loadSnapshot(): Promise<ImportedArknightsAccount | null> {
  if (!loadingSnapshot) {
    const startedRevision = revision
    const request = window.desktop
      .getImportedArknightsAccount()
      .then((snapshot) => {
        if (startedRevision === revision) publishSnapshot(snapshot)
        return cachedSnapshot ?? null
      })
      .finally(() => {
        if (loadingSnapshot === request) loadingSnapshot = null
      })
    loadingSnapshot = request
  }
  return loadingSnapshot
}

export function loadImportedArknightsAccount(): Promise<ImportedArknightsAccount | null> {
  return cachedSnapshot === undefined ? loadSnapshot() : Promise.resolve(cachedSnapshot)
}

function observeBrowserAccount(): void {
  if (stopStorageListener || window.desktop.platform !== 'browser') return
  const changed = (event: StorageEvent): void => {
    if (
      (event.storageArea === window.localStorage || event.storageArea === null) &&
      (event.key === ARKNIGHTS_ACCOUNT_STORAGE_KEY || event.key === null)
    )
      notifyImportedArknightsAccountChanged()
  }
  window.addEventListener('storage', changed)
  stopStorageListener = () => window.removeEventListener('storage', changed)
}

export function getCachedImportedArknightsAccount(): ImportedArknightsAccount | null | undefined {
  return cachedSnapshot
}

export function subscribeImportedArknightsAccount(listener: () => void): () => void {
  listeners.add(listener)
  observeBrowserAccount()
  if (
    listeners.size === 1 &&
    window.desktop.platform === 'browser' &&
    cachedSnapshot !== undefined
  ) {
    // Another tab may have changed storage while this page had no subscribers.
    notifyImportedArknightsAccountChanged()
  }
  void loadImportedArknightsAccount().catch(() => undefined)
  return () => {
    listeners.delete(listener)
    if (!listeners.size) {
      stopStorageListener?.()
      stopStorageListener = undefined
    }
  }
}

export function notifyImportedArknightsAccountChanged(
  snapshot?: ImportedArknightsAccount | null,
): void {
  // A manual sync/clear or cross-tab change supersedes any older startup read.
  revision++
  loadingSnapshot = null
  if (snapshot === undefined) {
    void loadSnapshot().catch(() => undefined)
    return
  }
  publishSnapshot(snapshot)
}

export function useImportedArknightsAccount(): ImportedArknightsAccount | null | undefined {
  const [snapshot, setSnapshot] = useState<ImportedArknightsAccount | null | undefined>(
    cachedSnapshot,
  )

  useEffect(() => {
    const refresh = (): void => setSnapshot(cachedSnapshot)
    const unsubscribe = subscribeImportedArknightsAccount(refresh)
    refresh()
    return unsubscribe
  }, [])

  return snapshot
}
