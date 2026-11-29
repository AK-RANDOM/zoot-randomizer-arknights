import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { initializeMiniCardTouchTargets } from './miniCardTouchTargets'
import { initializeCompactCardViewport } from './useCompactDispatchViewport'
import ViewportPreview, { isViewportPreview } from './ViewportPreview'
import { AppDialogProvider } from './AppDialogs'
import { browserApi } from './browserApi'
import './styles.css'
import './DraftPanel.css'
import './GarrisonSquadFeature.css'
import './GlobalPoolFeature.css'
import './StandardSquadFeature.css'
import './StandardSquadLayoutOverrides.css'
import './PresentationPreferences.css'
import './RendererTheme.css'
import './StrongholdTheme.css'
import './CompactDispatch.css'
import './OperatorCardLayout.css'
import './OperatorCardSurfaces.css'
import './ModeToolbar.css'
import './MiniOperatorCard.css'

const rootElement = document.getElementById('root')!
initializeCompactCardViewport()
initializeMiniCardTouchTargets()
// Same-origin preview frames use the host's desktop bridge in Electron.
if (isViewportPreview && window.parent !== window) window.desktop ??= window.parent.desktop
if (__WEB_BUILD__) window.desktop ??= browserApi

if (!window.desktop) {
  rootElement.textContent = 'The Windows app could not start. Close it and try again.'
} else {
  const app = (
    <AppDialogProvider>
      <App />
      <ViewportPreview />
    </AppDialogProvider>
  )
  createRoot(rootElement).render(<StrictMode>{app}</StrictMode>)
}
