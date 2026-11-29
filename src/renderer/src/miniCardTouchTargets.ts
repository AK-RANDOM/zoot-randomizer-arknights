import { useSyncExternalStore } from 'react'
import {
  loadRendererPersistence,
  updateRendererPersistence,
  RENDERER_PERSISTENCE_KEY,
  type MiniCardTouchTargets,
  type RendererPersistenceState,
} from './rendererPersistence'

const changeEvent = 'mini-card-touch-targets-changed'

export function readMiniCardTouchTargets(): MiniCardTouchTargets {
  return loadRendererPersistence().miniCardTouchTargets
}

export function setMiniCardTouchTargets(value: MiniCardTouchTargets): void {
  updateRendererPersistence((state) => ({
    ...state,
    miniCardTouchTargets: value,
    cardActionButtonHeight: value === 'minimum' ? 24 : value === 'enhanced' ? 44 : 35,
    cardActionButtonGap: value === 'default' ? 8 : 4,
  }))
  applyCardActionSettings()
  window.dispatchEvent(new Event(changeEvent))
}

type CardActionSettings = Pick<
  RendererPersistenceState,
  'cardActionButtonHeight' | 'cardActionButtonGap' | 'cardActionApplyToFullSize'
>

function applyCardActionSettings(): void {
  const state = loadRendererPersistence()
  const root = document.documentElement
  root.dataset.miniCardTouchTargets = state.miniCardTouchTargets
  root.dataset.cardActionsFullSize = String(state.cardActionApplyToFullSize)
  root.style.setProperty('--mini-action-target', `${state.cardActionButtonHeight}px`)
  root.style.setProperty('--mini-action-gap', `${state.cardActionButtonGap}px`)
}

export function setCardActionSettings(patch: Partial<CardActionSettings>): void {
  updateRendererPersistence((state) => ({ ...state, ...patch }))
  applyCardActionSettings()
  window.dispatchEvent(new Event(changeEvent))
}

function readCardActionSnapshot(): string {
  const state = loadRendererPersistence()
  return JSON.stringify({
    cardActionButtonHeight: state.cardActionButtonHeight,
    cardActionButtonGap: state.cardActionButtonGap,
    cardActionApplyToFullSize: state.cardActionApplyToFullSize,
  })
}

export function useCardActionSettings(): CardActionSettings {
  const snapshot = useSyncExternalStore(
    subscribe,
    readCardActionSnapshot,
    () => '{"cardActionButtonHeight":35,"cardActionButtonGap":8,"cardActionApplyToFullSize":false}',
  )
  return JSON.parse(snapshot) as CardActionSettings
}

/** Apply before rendering; storage events also synchronize the viewport preview. */
export function initializeMiniCardTouchTargets(): () => void {
  const apply = (): void => {
    applyCardActionSettings()
  }
  const onStorage = (event: StorageEvent): void => {
    if (event.key === RENDERER_PERSISTENCE_KEY || event.key === null) {
      apply()
      window.dispatchEvent(new Event(changeEvent))
    }
  }
  apply()
  window.addEventListener('storage', onStorage)
  return () => window.removeEventListener('storage', onStorage)
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(changeEvent, onChange)
  return () => window.removeEventListener(changeEvent, onChange)
}
